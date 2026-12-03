# CloudCommerce architecture

## Frontend architecture

```mermaid
flowchart LR
  Browser["Browser"] --> Router["React Router"]
  Router --> Pages["Catalogue, checkout, orders, admin"]
  Router --> Guards["Session and role guards"]
  Pages --> Session["Auth and cart context"]
  Pages --> Client["Central Fetch API client"]
  Session --> Client
  Client -->|Relative /api/*| Proxy["Vite proxy or future CloudFront behaviour"]
  Proxy --> API["Express"]
```

The frontend contains no hardcoded dashboard metrics. The public catalogue and authenticated pages use the same API client. The order detail page polls while the order is pending and stops at confirmation or rejection.

## Backend architecture

```mermaid
flowchart LR
  API["Express routes"] --> Middleware["Request ID, headers, rate limits, auth and roles"]
  Middleware --> Controllers["Validation and HTTP controllers"]
  Controllers --> Services["Auth, products, cart, orders, admin"]
  Services --> DB["pg pool and parameterized SQL"]
  DB --> PG["PostgreSQL"]
  Middleware --> Errors["Centralized error responses and JSON logs"]
```

Each protected request verifies the JWT and reads the current user and role from PostgreSQL. Cart writes and checkout serialize on the customer row. The API snapshots server prices and quantities in one SQL query, stores the order and items in a transaction, and clears the cart. A unique customer and idempotency key pair prevents duplicate creation across API instances.

## Database relationships

```mermaid
erDiagram
  USERS ||--o{ CART_ITEMS : owns
  USERS ||--o{ ORDERS : places
  CATEGORIES ||--o{ PRODUCTS : groups
  PRODUCTS ||--|| INVENTORY : tracks
  PRODUCTS ||--o{ CART_ITEMS : references
  PRODUCTS ||--o{ ORDER_ITEMS : references
  ORDERS ||--|{ ORDER_ITEMS : contains
```

Prices use PostgreSQL `NUMERIC` with two decimal places. Order items preserve the original name, price, and quantity. Constraints enforce unique customer emails and product entries in a customer's cart, positive quantities, and nonnegative stock. Partial and compound indexes support pending work and order histories.

## Local processing workflow

```mermaid
sequenceDiagram
  actor Buyer
  participant API as Express API
  participant DB as PostgreSQL
  participant W as Local worker
  Buyer->>API: Place order with idempotency key
  API->>DB: Commit pending order, line items, and cart cleanup
  API-->>Buyer: 201 with PENDING
  W->>DB: Lock eligible order with SKIP LOCKED
  W->>DB: Lock inventory rows and check quantities
  alt Sufficient inventory
    W->>DB: Deduct stock and commit CONFIRMED
  else Insufficient inventory or retired product
    W->>DB: Commit REJECTED without deductions
  else Temporary SQL failure
    W->>DB: Roll back deductions and record next retry
  end
  W->>W: Log outcome after commit
  Buyer->>API: Poll order detail
  API-->>Buyer: Current database status
```

Multiple workers can safely run at once. Worker claims use row locks and `SKIP LOCKED`. The shared processor locks inventory in a consistent order and checks the order status before deductions. It commits the stock change and terminal status together. If a connection is lost mid-transaction, PostgreSQL rolls back when the connection ends and the worker retries access with capped backoff.

Retryable processing failures have up to five attempts. Backoff is 1, 2, 4, and 8 seconds before the next eligible poll. Errors classified as permanent by SQLSTATE can end earlier. Exhausted orders retain `PENDING` with `processing_exhausted_at` populated so admins can distinguish them from business rejections. The worker skips those orders. Simulated notification logs include correlation and order IDs and are emitted after processing commits.

## Future AWS deployment

```mermaid
flowchart LR
  Browser["Browser"] -->|HTTPS| Edge["CloudFront"]
  Edge -->|"Static files with OAC"| S3["Private S3 frontend and assets"]
  Edge -->|"/api/* without caching"| ALB["Application Load Balancer"]
  ALB -->|"API and /ready checks"| EC2["EC2 API in private subnets"]
  EC2 --> RDS["Private RDS PostgreSQL"]
  EC2 -->|"Publish after DB commit"| SQS["SQS Standard queue"]
  SQS --> Lambda["Lambda order consumer"]
  SQS --> DLQ["Dead-letter queue"]
  Lambda --> RDS
  Lambda --> SNS["SNS administrator notification"]
  EC2 --> Secrets["Secrets Manager"]
  Lambda --> Secrets
  EC2 --> CW["CloudWatch Logs and alarms"]
  Lambda --> CW
```

| Deployment concern | Implementation required in a later phase |
|---|---|
| Static content | Run `npm run build` and upload `frontend/dist` to private S3. Serve it through CloudFront with OAC and frontend-only deep-link rewriting. Forward authorization and query strings for `/api/*` and disable API caching. |
| API compute | Package Express and its runtime dependencies. Run on EC2 with a private bind configuration reachable from the ALB, and scope the application security group to traffic from the ALB. Set the trusted proxy topology before relying on forwarded client IPs. |
| Database | Create the runtime role and enable certificate-verified TLS to RDS. Run the migrations once through a controlled operation with private access. Import data only if needed. Use separate migration and runtime credentials in AWS. |
| Queue and consumer | Publish order and correlation IDs after database commit. Reconcile pending rows that failed to publish. Use the shared processor inside the Lambda adapter's database transaction, cap consumer concurrency, and configure retries, partial batch responses, and a DLQ. Track notification delivery separately from inventory processing. |
| Secrets | Use scoped IAM and obtain runtime credentials and the shared JWT secret from Secrets Manager. Keep credential values out of logs and the build. |
| Health | Configure ALB targets on port 3000 and poll `/ready` with a compatible timeout. Use `/health` to diagnose process liveness independently. Monitor the order backlog through queue and worker metrics. |
| Logging | Collect JSON logs in CloudWatch with explicit retention. Use request, order, and correlation IDs to follow a checkout across processes. Alarm on API readiness failures, Lambda errors, and orders that accumulate in the DLQ. |

The local stack uses native PostgreSQL and Node.js. The AWS diagram is the deployment target and its components are pending future approvals.
