# CloudCommerce

CloudCommerce is an electronics storefront and order-processing demo for AWS Cloud Engineer, DevOps, and Cloud Support interviews. It models a common retail problem. Checkout must return promptly even when inventory processing is delayed, and retries must preserve accurate stock.

The application offers 32 demonstration products across seven categories, database-backed customer accounts and carts, simulated cash-on-delivery checkout, and live order tracking. Administrators maintain products and inventory, monitor order outcomes, and view sales from PostgreSQL.

The Mumbai AWS demo verified the storefront, customer registration and cart, and private order processing. Live checkout is disabled. Docker Compose supports the complete synthetic checkout and administrator walkthrough. GitHub Actions deployed the frontend through AWS OIDC, and the archived release rollback and restoration passed. [Completion report](docs/completion-report.md)

## AWS architecture

```mermaid
flowchart LR
  Browser -->|HTTPS| CloudFront
  CloudFront -->|Origin access control| Web[Private S3 storefront and assets]
  CloudFront -->|API requests, restricted HTTP origin in demo| ALB[Application Load Balancer]
  ALB --> EC2[Private EC2 Auto Scaling group]
  EC2 -->|TLS| RDS[(Private PostgreSQL)]
  EC2 --> SQS[Order queue]
  SQS --> Lambda[Order processor]
  SQS --> DLQ[Dead-letter queue]
  Lambda -->|TLS| RDS
  Lambda --> SNS[Order notifications]
  GitHub[GitHub Actions] -->|OIDC| Releases[Versioned releases in S3]
  EC2 --> CW[CloudWatch]
  Lambda --> CW
```

## Local architecture

```mermaid
flowchart LR
  Browser["React browser"] -->|"HTTP :5173"| Vite["Vite development server"]
  Vite -->|"Proxy /api/* to :3000"| Express["Express REST API"]
  Express -->|"pg :5432"| DB["PostgreSQL"]
  Worker["Separate Node.js worker"] -->|"Claim pending orders"| DB
  Worker --> Processor["Shared transaction processor"]
  Processor -->|"Inventory and order state"| DB
  Worker --> Logs["JSON logs and simulated notification"]
```

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS, React Router, Lucide, Recharts, Fetch |
| API | Node.js, Express, JWT, scrypt, Zod, Helmet, CORS, rate limiting |
| Database | PostgreSQL, pg, SQL migrations, seeded demo catalogue |
| Worker | Node.js in a separate process, PostgreSQL-backed retries, reusable processor |

The [architecture guide](docs/architecture.md) contains frontend, backend, database, processing, and future AWS diagrams. The [verification report](docs/verification.md) records what was tested.

## Start with Docker Compose

Install Docker Desktop with the WSL 2 engine on Windows. Copy `.env.example` to `.env`, set a local database password and JWT signing secret, and optionally set the administrator seed inputs.

```powershell
Copy-Item .env.example .env
notepad .env
docker compose config --quiet
docker compose up --build -d
docker compose ps -a
```

Open [http://localhost:8080](http://localhost:8080). The Nginx service is the only published port. It serves the frontend and forwards API, health, and readiness requests. The migration job seeds the demo and exits before backend and worker startup. The named PostgreSQL volume persists after `docker compose down`. See the [Docker guide](docs/docker-guide.md) for startup, credentials, and local cleanup.

## Native Windows setup with PowerShell

Install a supported Node.js LTS release (22.12 or newer), npm, Git, and PostgreSQL 17 or a newer supported release. The PostgreSQL Windows installer can run PostgreSQL as a local service and includes `psql`. Use SQL Shell if `psql` is absent from PowerShell's PATH. The application requires PostgreSQL listening locally on port `5432` by default.

As the local PostgreSQL administrator, run the following through `psql -U postgres`. The second command prompts you for a password.

```sql
CREATE ROLE cloudcommerce LOGIN;
\password cloudcommerce
CREATE DATABASE cloudcommerce OWNER cloudcommerce;
```

In the repository root:

```powershell
npm ci
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
notepad .env
```

Set `DB_PASSWORD` to the local database role password and `JWT_SECRET` to the generated value. For an administrator account, temporarily set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters in the local file. Example email format is `admin@example.test`. Quote values in `.env` if they contain characters such as `#`.

```powershell
npm run db:migrate
npm run db:seed
npm run dev
```

Migrations are tracked and run under an advisory lock. The seed adds missing demo products and preserves existing stock. An existing admin can be reseeded to update that account's name and password. An existing customer email is rejected for admin seeding. Clear the `ADMIN_*` values from `.env` after seeding.

The root script starts all three Node.js processes and stops them on Ctrl+C. For separate terminals, use `npm run web`, `npm run api`, and `npm run worker`. Start PostgreSQL before any of these commands.

| Service | Local address |
|---|---|
| Storefront | [http://localhost:5173](http://localhost:5173) |
| Admin | [http://localhost:5173/admin](http://localhost:5173/admin) |
| API | [http://localhost:3000](http://localhost:3000) |
| PostgreSQL | `127.0.0.1:5432`, database and user `cloudcommerce` by default |

### Environment variables

| Variable | Purpose |
|---|---|
| `HOST`, `PORT` | API bind address and port. The local defaults are `127.0.0.1` and `3000`. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | PostgreSQL connection |
| `JWT_SECRET` | Signing secret of at least 32 characters, shared by API instances that should accept each other's tokens |
| `NODE_ENV` | `development`, `test`, or `production` |
| `CORS_ORIGIN` | Comma-separated list of browser origins for direct cross-origin API calls |
| `ORDER_PROCESSING_MODE` | `local` runs the worker. `disabled` makes the worker exit. |
| `ORDER_WORKER_INTERVAL_MS` | Local poll interval, defaults to 2000 ms |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | Optional administrator seed inputs, used only by the seed command |
| `DB_SSL_CA_FILE` | Optional CA bundle path for certificate-verified PostgreSQL TLS |
| `API_PROXY_TARGET` | Optional Vite process environment variable. Default is `http://127.0.0.1:3000`. |
| `TRUST_PROXY_HOPS` | Optional Express setting, default 0. Set from the verified proxy topology when deploying. |
| `CLOUDCOMMERCE_ENV_FILE` | Optional path override for the backend, worker, tests, and database scripts |

Set process env overrides before starting a command. For example, if you change the API port to 3100, set `$env:API_PROXY_TARGET = 'http://127.0.0.1:3100'` in PowerShell before starting Vite.

## Run a demo

1. Register a customer, search for **Auralis Pocket Buds**, and add one to the bag.
2. Check out with a synthetic Indian shipping address. The API returns `PENDING` and the order page polls until `CONFIRMED` or `REJECTED`.
3. Sign in with the admin account and open **Admin**. Check the order, confirmed sales, and updated stock. Use the Products tab to create, edit, or retire catalogue items. Use Inventory to set stock, and Orders to review outcomes and identify exhausted processing attempts.
4. To demonstrate recovery, run the API and frontend separately with the worker stopped. Place an order and observe `PENDING`. Start `npm run worker` and watch it process the stored order.

Product photos are local generated demonstration assets. Representative images are shared by products in the same category. Product names and shipping information for demos should be synthetic.

## API surface

| Request | Access and use |
|---|---|
| `GET /health`, `GET /ready` | Process liveness and PostgreSQL/schema readiness |
| `POST /api/auth/register`, `POST /api/auth/login` | Public account creation and sign-in |
| `GET /api/auth/me` | Authenticated user profile |
| `GET /api/products`, `GET /api/products/:id` | Public active catalogue. Supports `q`, `category`, `minPrice`, `maxPrice`, `sort`, and `limit`. |
| `POST /api/products`, `PUT /api/products/:id`, `DELETE /api/products/:id` | Admin product management. Delete retires the product from the catalogue. |
| `GET /api/cart`, `POST /api/cart`, `PUT /api/cart/:itemId`, `DELETE /api/cart/:itemId` | Authenticated, customer-owned cart |
| `POST /api/orders` | Authenticated checkout with a shipping address and `Idempotency-Key`. Returns 201 for a new order and 200 for a replay. |
| `GET /api/orders`, `GET /api/orders/:id` | Authenticated, customer-owned order history and details |
| `GET /api/admin/dashboard`, `GET /api/admin/orders`, `GET /api/admin/inventory`, `PUT /api/admin/inventory/:productId` | Administrator statistics, order review, and stock management |

Authenticated calls use `Authorization: Bearer <token>`. Errors return an `error` and a `requestId`. The browser uses relative API paths and the API computes totals from database prices. Login tokens are held in tab session storage for the local demo.

## Build and test

```powershell
npm run build
Invoke-RestMethod http://localhost:3000/health
Invoke-RestMethod http://localhost:3000/ready
```

The Vite production files are in `frontend/dist`. To run integration tests, create a dedicated database through `psql`:

```sql
CREATE DATABASE cloudcommerce_test OWNER cloudcommerce;
```

Copy `.env` to `.env.test`. Set `DB_NAME=cloudcommerce_test` and `NODE_ENV=test`, then set a dedicated test admin email and password. The suite changes test data and briefly installs a fault-injection trigger in the test database.

```powershell
$env:CLOUDCOMMERCE_ENV_FILE = (Join-Path (Get-Location) '.env.test')
npm run db:migrate
npm run db:seed
npm test
Remove-Item Env:CLOUDCOMMERCE_ENV_FILE
```

## Troubleshooting

| Symptom | Check |
|---|---|
| Frontend reports the service is unavailable | Check `/health`, check the Vite proxy target, and check for another process on ports 5173 or 3000. |
| Health passes and readiness returns 503 | Start PostgreSQL, check host/port and role credentials, then run `npm run db:migrate`. |
| API returns 401 or 403 | Sign in again after token expiry. Use the seeded admin account for admin routes. |
| Order remains pending | Check the worker is running in `local` mode and reads the same database as the API. Find `order.created`, `order.processed`, or `order.processing_failed` by order ID or correlation ID. |
| Order needs review | Check the Orders view for an exhausted retry and use the error code and correlation ID in worker logs to investigate before remediating. |
| Inventory save returns 409 | Another update changed the stock. Review the refreshed quantity before saving. |

## Folder structure

```text
frontend/                  React application, API client, and local artwork
backend/src/               Express config, database access, middleware, routes,
                           controllers, and services
backend/tests/             PostgreSQL and API integration suite
database/migrations/       Versioned PostgreSQL schema
database/seeds/            Product catalogue seed data
shared/order-processing/  Transactional processor reusable from another adapter
workers/local-order-worker/  PostgreSQL polling, retry state, and logs
scripts/                   Database migration and seed commands
infrastructure/terraform/  Staged AWS networking, storage, database and IAM
docker-compose.yml          Local containers, networks and data volume
docs/                      Architecture, verification and operations
```

## Scope and limitations

The local payment option is a simulated cash-on-delivery flow. Confirmed sales on the dashboard represent confirmed order totals. Notifications are simulated log entries, and a crash after the database commit can prevent that log from being emitted. The API's rate limits are per process. The local readiness probe reports API database readiness, and worker health is visible through its own logs and order outcomes. The development storefront uses synthetic data and local assets.

## AWS Batch 2

The [VPC guide](docs/vpc-architecture.md), [Terraform guide](docs/terraform-guide.md), [RDS and S3 guide](docs/database-and-storage.md), and [IAM and secrets guide](docs/iam-and-security.md) describe the networking and data tiers. Plan future changes against the approved account and the current state. Review the [Mumbai cost worksheet](docs/cost-management.md) before applying.

## AWS application, orders and delivery

The Terraform stages add private EC2 instances with Auto Scaling and a CloudFront-restricted ALB, SQS/Lambda/SNS order processing, and an HTTPS CloudFront distribution serving private S3 assets. Live deployment requires verified AWS identity, account-backed plans and explicit approval for chargeable changes. Start with the [deployment guide](docs/aws-deployment-guide.md), [order recovery procedures](docs/order-processing.md) and [verification log](docs/verification.md).

## Portfolio and verification

CloudCommerce uses React/Vite, Express, PostgreSQL, Docker Compose, Terraform and GitHub Actions. The AWS design routes HTTPS from CloudFront to private S3 content and an ALB-protected, private EC2 Auto Scaling fleet. Orders use RDS, SQS, Lambda and SNS. CloudWatch dashboards, alarms and AWS Budgets are opt-in.

- [Complete architecture and diagram index](docs/architecture-diagrams.md)
- [AWS deployment](docs/aws-deployment-guide.md) and [cleanup](docs/cleanup-guide.md)
- [CI/CD, OIDC and rollback](docs/ci-cd.md)
- [Operational monitoring](docs/monitoring.md) and [security review](docs/security-review.md)
- [Test report](docs/test-report.md), [recovery exercises](docs/recovery.md) and [cost worksheet](docs/cost-management.md)
- [Interview preparation](docs/interview-preparation.md) and [resume variants](docs/resume.md)

The [test report](docs/test-report.md) records the live and local evidence. The demo uses one active backend target, one NAT gateway and single-AZ RDS. Live load, an EC2 failure exercise, an RDS restore and actual AWS billing remain unverified. Future work includes end-to-origin HTTPS, measured recovery and tighter deployment-role separation.

### Local application screenshots

The administrator view contains a synthetic order that was submitted and confirmed by the local worker.

![CloudCommerce desktop storefront](docs/screenshots/storefront.png)

![CloudCommerce administrator dashboard](docs/screenshots/admin.png)

[Mobile storefront screenshot](docs/screenshots/mobile.png)
