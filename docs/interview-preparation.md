# CloudCommerce interview questions

1. **What is the difference between the image and a container?** The backend image holds runtime files, Node, and production dependencies. The API and worker containers are separate running instances of that image with different commands.
2. **Why use a multi-stage frontend build?** Vite compiles with Node and npm in the build stage. The final Nginx stage serves only generated static files and its own configuration.
3. **How does Compose decide when the API can start?** PostgreSQL must pass its health check and the one-time migration job must exit successfully before the API and worker start.
4. **Why does the worker reuse the backend image?** Both processes use the same pg driver, logging, configuration, and database code. The Compose command selects the worker entry point.
5. **Where does a running Compose store keep order data?** PostgreSQL stores it in a named volume, mounted at the container's data directory. A normal restart keeps the same data.
6. **How would you stop the project while preserving data?** Use `docker compose down`. The volumes option would delete the named database volume.
7. **How does Nginx handle a React deep link?** It falls back to `index.html` for frontend paths. The API location forwards the backend's JSON response and original status.
8. **What is reachable from the Docker host?** The Compose file publishes only Nginx to a loopback port. PostgreSQL and the worker communicate over the internal network.
9. **What does an API health check tell you?** `/health` confirms the API process can respond. `/ready` also confirms the database connection and expected schema are available.
10. **How did you verify durability?** Stopped the worker, submitted checkout through Nginx, restarted PostgreSQL, then started the worker and confirmed the same order with one stock deduction.
11. **Why is the VPC CIDR a /16?** It provides an address space in which Terraform derives six /24 subnets with clear tier separation.
12. **Why place subnets across two AZs?** Future ALB and application resources can use both AZs. The database subnet group provides placement options, even with a single running database instance.
13. **What makes the public subnets public?** Their route table has a default IPv4 route to the attached Internet Gateway. The route table association links the path to each subnet.
14. **Why disable public IP assignment on all subnets?** Future resources must explicitly select how they receive public addresses. Private API and database resources stay on private addresses.
15. **What does a NAT Gateway do here?** One optional public zonal NAT would translate outbound IPv4 traffic from private application subnets using its Elastic IP.
16. **How does an Internet Gateway differ from NAT?** The IGW attaches the VPC to the public internet. The NAT Gateway gives private clients a source address for outbound internet traffic.
17. **What fails if the single NAT AZ is unreachable?** Application clients in both AZs can lose NAT egress. VPC-local PostgreSQL and the S3 gateway route are separate paths.
18. **Why is there no default route in the database subnets?** Database clients are inside the VPC. The VPC-local route suffices for TCP 5432.
19. **What does the S3 gateway endpoint save?** It installs a regional S3 prefix route in the application tables. Artifact downloads can avoid NAT traffic, subject to IAM and bucket policies.
20. **How do security groups and network ACLs differ?** Security groups are stateful and attach to resource interfaces. ACLs apply at the subnet boundary and must allow return traffic explicitly if customized.
21. **How would an ALB reach the API?** Port 3000 on the app security group accepts the ALB security group as its source. Later phases add the origin-facing rule and ALB.
22. **How would you diagnose future database timeouts?** Verify RDS status, DNS and TLS from an authorized private client, and the app-to-DB security group rule. Check login credentials only once transport works.
23. **What is the purpose of an RDS subnet group?** It gives RDS eligible private DB subnets across two AZs. A Single-AZ instance uses one placement.
24. **How does Multi-AZ change the RDS design?** It adds standby capacity and managed failover, with extra instance and storage charges. The development design uses one primary.
25. **Why use a separate migration role?** The migrator owns and updates schema objects. The runtime can perform application operations while being denied schema creation.
26. **Why create three S3 buckets?** The frontend, product images, and release archive have different consumers, policies, and lifecycle needs. The EC2 role reads only release objects.
27. **How are the S3 buckets kept private?** The plan enforces Block Public Access, bucket-owner ownership, encryption, versioning, and TLS-only requests. CloudFront access will be granted through OAC later.
28. **What is an IAM role versus a policy?** A role can be assumed by a trusted service. Its policies authorize actions. The EC2 instance profile exposes the trusted EC2 role to the future host.
29. **Who can read the master database secret?** An approved bootstrap operator can be granted access. CloudCommerce runtime roles read the restricted app secret and, for EC2, the JWT signing secret.
30. **Why are actual secret values initialized outside Terraform?** A value managed by Terraform may appear in state and saved plans. Secret containers can be created with metadata and values written separately through an authorized operation.
31. **What does Terraform state store?** It maps configuration addresses to real resource identities and tracks attributes Terraform needs. Protect it locally even when outputs contain metadata only.
32. **How are a Terraform plan and apply different?** The plan computes changes for review. Applying an approved saved plan sends mutation requests. Offline mock plans cannot validate IAM rights or current AWS state.
33. **How do you prevent using the wrong AWS account?** Verify STS identity, set the expected account ID, and use the provider's allowed account guard for the named profile.
34. **What costs should you check first?** NAT and its Elastic IP can cost more than the small RDS instance. Then check RDS compute, storage, backups, Secrets Manager, and retained S3 versions.
35. **What did Batch 2 verification actually cover?** CloudCommerce was exercised in Docker with real local PostgreSQL. Terraform plan tests used a simulated AWS provider, so private AWS connectivity and resource verification require the later approved deployment.

## Batch 3 questions

| # | Question | CloudCommerce answer |
|---:|---|---|
| 1 | Where are the EC2 instances? | Private application subnets in two AZs, without public IP addresses. |
| 2 | How do you access a private instance? | SSM Session Manager uses the instance profile and outbound HTTPS. |
| 3 | How does a new instance get the right release? | A versioned launch template downloads the Git SHA-keyed image and verifies its checksum. |
| 4 | Why use a container and systemd together? | The image pins the runtime and systemd restarts the service after failures and reboots. |
| 5 | What is the S3 endpoint for? | Route S3 artifact traffic privately without NAT processing. |
| 6 | Which traffic uses NAT? | AL2023 package downloads, SSM, Secrets Manager, SQS, SNS and Logs traffic from the private tiers. |
| 7 | What is a single NAT gateway's failure mode? | Failure of that gateway or AZ disrupts private outbound access. |
| 8 | How do the API and Lambda authenticate to AWS? | The instance profile and Lambda execution role supply temporary credentials. |
| 9 | Where do API database credentials live? | A scoped Secrets Manager secret for the restricted PostgreSQL role. |
| 10 | What does the RDS CA do? | It authenticates the AWS-issued server certificate and hostname for PostgreSQL. |
| 11 | Why separate migration and runtime credentials? | The migrator owns schema changes. Runtime grants cover only application database operations. |
| 12 | How are simultaneous migrations avoided? | A one-time private operator operation with a PostgreSQL advisory lock. |
| 13 | What is the role of the ALB? | It forwards verified origin requests only to eligible instance targets. |
| 14 | How is the ALB protected? | CloudFront's managed origin-facing prefix list and a secret listener condition. |
| 15 | How do liveness and readiness differ? | Liveness probes the HTTP process. Readiness probes database access and schema availability. |
| 16 | What happens when a target is deregistered? | The target group allows existing connections to drain for up to 30 seconds. |
| 17 | What does the ASG do on instance failure? | ELB health checks feed replacement after the bootstrap grace period. |
| 18 | How does CPU scaling work? | The target-tracking policy aims for 60% average CPU within the ASG's capacity bounds. |
| 19 | Is development mode highly available? | Development starts with one instance, a single NAT gateway and single-AZ RDS. |
| 20 | How is an application release rolled back? | Restore the previous immutable release and launch template after checking schema compatibility. |
| 21 | Why use SQS between checkout and processing? | It buffers bursts and decouples the API commit from inventory work. |
| 22 | Is the standard queue exactly once? | Standard SQS may deliver messages more than once. The database transaction makes the business operation idempotent. |
| 23 | What prevents duplicate orders? | Customer-scoped idempotency keys and an atomic checkout transaction. |
| 24 | What prevents double inventory deduction? | The worker locks the order and bypasses stock changes when its status is already terminal. |
| 25 | What prevents concurrent overselling? | Inventory rows are locked in a consistent order and stock deductions are guarded inside the transaction. |
| 26 | How does SQS retry an infrastructure failure? | The failed record becomes visible after its visibility timeout and redrives to the DLQ at the receive limit. |
| 27 | Why configure partial batch responses? | Successful records can be removed without reprocessing the whole batch. |
| 28 | Why is visibility longer than Lambda timeout? | It accommodates invocation, batching and throttling before another delivery. |
| 29 | How is a dropped publish recovered? | The order retains dispatch intent. Reconciliation retries definitive failures and an operator reviews uncertain claims. |
| 30 | How is processing after a database commit distinguished from notification delivery? | SNS runs after commit. A later retry sees the terminal order and attempts only the outstanding notification. |
| 31 | Why limit Lambda concurrency? | It bounds simultaneous database access while preserving capacity for the API. |
| 32 | What belongs in the queue or notification? | Identifiers, timestamps, event type or terminal status. The application keeps personal data in RDS. |
| 33 | How does SNS email activation work? | An authorized administrator confirms the subscription before receiving emails. |
| 34 | Why keep the frontend and product buckets private? | OAC authorizes the specific CloudFront distribution without granting public S3 access. |
| 35 | How does CloudFront handle a React deep link? | A viewer-request function rewrites extensionless paths on the static behavior. |
| 36 | Why disable API caching? | Authenticated and personalized responses must be fetched for each request. |
| 37 | How do API errors survive CloudFront? | The API behavior goes to the ALB without a global error-to-index rewrite. |
| 38 | Which ACM regions matter? | A custom CloudFront viewer certificate belongs in us-east-1 and the Mumbai ALB certificate in ap-south-1. |
| 39 | What still bills after synthetic traffic stops? | EC2, EBS, ALB, NAT, public IPs, RDS, retained storage and secrets can accrue idle costs. |
| 40 | Why do mocked plans precede live deployment? | They verify declared configuration. The account-backed plan and live tests verify permissions, availability and actual service behavior. |

## Architecture, operations and recovery scenarios

| # | Question | CloudCommerce answer |
|---:|---|---|
| 41 | How does the VPC CIDR relate to subnet CIDRs? | Terraform derives non-overlapping subnet CIDRs from the VPC block. Check overlap against connected networks before changing the VPC. |
| 42 | What makes the ALB subnets public? | Their route table sends default traffic to the internet gateway. An instance still needs a public address to use that path directly. |
| 43 | Why separate private application subnets from database subnets? | The application tier needs outbound AWS access. The database tier only needs private connectivity with explicitly authorized clients. |
| 44 | How can an HTTPS request reach a private API? | CloudFront reaches the public ALB, which proxies internally to EC2 on port 3000. |
| 45 | What does a stateful security group change? | Response traffic to an allowed connection can return without a symmetric rule for the ephemeral port. |
| 46 | How would an overly restrictive network ACL manifest? | Health checks or database connections could time out despite correct security groups. Check stateless return traffic. |
| 47 | Why use security groups as references? | Access follows tier membership when instances change IP addresses. |
| 48 | Why keep public SSH closed? | SSM provides managed access over outbound HTTPS and avoids a publicly exposed SSH listener. |
| 49 | How do you diagnose a missing SSM managed node? | Check agent status, role attachment, VPC DNS and NAT reachability to SSM. |
| 50 | Why require IMDSv2? | Token-based metadata requests reduce exposure of the EC2 role credentials to unintended requests. |
| 51 | How do scopes differ for plan and release roles? | The Terraform operator owns infrastructure and state. The GitHub role owns explicit application deployment operations. |
| 52 | Why does the database enforce TLS? | It protects credentials and data on the internal path. Verify the exact RDS hostname with the official AWS CA. |
| 53 | What does RDS storage encryption protect? | Database storage and encrypted snapshots at rest. It does not encrypt a client connection. |
| 54 | How does an operator investigate stalled migrations? | Check database connectivity and advisory locks, and compare the schema migration table with the reviewed release. |
| 55 | Why can migrations break rollback? | Old code may require columns or semantics changed by the new schema. Use an expand-and-contract sequence. |
| 56 | How do you choose connection pool size? | Budget EC2 pools at maximum fleet size, Lambda pools under reserved concurrency, and admin/migration headroom. |
| 57 | Which RDS metrics diagnose a connection storm? | DatabaseConnections, FreeableMemory and CPU. Compare with Lambda concurrency and app scale. |
| 58 | What is RPO? | The amount of data that can be lost in a recovery. Measure against known transaction timestamps after restoring a copy. |
| 59 | What is RTO? | Time to restore the required service, including verification. Start the clock at the agreed incident point. |
| 60 | Why verify restores into a separate database? | It preserves the live endpoint and lets you compare counts, order state and permissions safely. |
| 61 | What protects S3 against an accidental public policy? | Block Public Access, owner-enforced object ownership and a CloudFront policy tied to the distribution ARN. |
| 62 | How does S3 object versioning help rollback? | A release VersionId identifies the exact prior object even if its key has multiple versions. |
| 63 | Why publish the frontend index last? | It must only reference bundle objects that already exist in the origin bucket. |
| 64 | What should a deployment invalidate? | Mutable HTML and changed mutable images. Content-hashed bundles need no global invalidation. |
| 65 | How is the CloudFront origin header protected? | It is sent only to the ALB, checked by a listener rule and restricted in Terraform inputs, state and plan access. |
| 66 | Why does direct ALB access fail? | The security group restricts sources and the listener rejects a missing or invalid origin verification header. |
| 67 | Why is a CloudFront 502 different from API 502? | A CloudFront 502 can indicate origin TLS/DNS errors even when the app is healthy. Correlate edge and origin evidence. |
| 68 | Why not use the RDS master login for the API? | It would give the application schema and administrative rights it does not need. |
| 69 | What does Secrets Manager provide to EC2? | The restricted database credential and a JWT signing secret shared across backend instances. |
| 70 | How do you avoid JWT inconsistency during rollout? | Keep all instances on the same approved signing value and plan coordinated credential changes. |
| 71 | How are API clients prevented from reading a different customer's order? | Authenticated order queries filter by both order ID and the current customer's ID. |
| 72 | What happens when an idempotency key is reused with new shipping details? | The API rejects the conflicting replay instead of creating another purchase. |
| 73 | What makes insufficient inventory a business outcome? | The worker commits REJECTED with a reason. Infrastructure retries apply to processing failures, not stock rejection. |
| 74 | What makes an SQS dispatch ambiguous? | The service may accept the send while the API times out. The database retains the claim until evidence resolves it. |
| 75 | Why set a DLQ lifetime longer than the source queue? | It keeps failed messages available for investigation after they leave the source queue. |
| 76 | Why might Lambda Errors undercount SQS record failures? | A partial batch response can succeed at the invocation level while individual records are retried. |
| 77 | What does a rising oldest-message metric indicate? | A backlog risk even if short-term message counts look modest. Check throttles and database response time. |
| 78 | What happens if SNS succeeds before the notification marker commits? | A retry may republish the notification. Inventory remains protected by terminal order status. |
| 79 | Why use a separate infrastructure SNS topic? | Order notifications and infrastructure incidents have different owners and subscription controls. |
| 80 | How do Logs Insights fields support correlation? | The request ID locates the API entry; the order ID and correlation ID connect it to worker events. |
| 81 | Why start Insights queries with a small time window? | It reduces scanning cost and returns targeted evidence faster. |
| 82 | What can EC2 basic metrics tell you without an agent? | CPU and status checks. Host memory and filesystem usage require agent collection. |
| 83 | Why monitor ELB and target 5xx separately? | ELB errors indicate problems generating or forwarding responses; target 5xx come from the application tier. |
| 84 | Why use two of three alarm windows? | Sustained signals can page without alerting on a single short-lived spike. |
| 85 | Should every missing metric trigger an alert? | No. Missing target health can indicate a serious issue, while sparse error counters are common without errors. |
| 86 | Why use seven-day log retention for the lab? | It bounds retention cost while retaining recent evidence. Adjust before incident or compliance requirements change. |
| 87 | What is the difference between actual and forecast budget thresholds? | Actual uses billed cost so far; forecast estimates the period's total from available history. |
| 88 | Why might spending continue after a budget alert? | Notifications can lag, and the budget has no automatic service-stop action. |
| 89 | What drives cost when this app has no traffic? | Continuous instance, load balancer, NAT, database, public IPv4 and storage charges. |
| 90 | Which costs persist after deleting application resources? | Retained backup snapshots, versioned S3 content, logs and other separately retained resources can continue billing. |
| 91 | Why pin application releases to a Git SHA? | Operators can link artifacts to source and identify a reviewed rollback candidate. |
| 92 | What is Terraform's state lock protecting? | It serializes state writes so concurrent operators don't overwrite each other's changes. |
| 93 | Why keep downloaded plans private? | They can contain protected origin settings and infrastructure details even when console fields are masked. |
| 94 | What should you do when Terraform proposes replacement? | Identify the attribute triggering replacement, quantify impact and pause for plan review. |
| 95 | Why run CI with an isolated PostgreSQL service? | It exercises SQL behavior against real PostgreSQL without needing live credentials or customer data. |
| 96 | What purpose does GitHub OIDC audience validation serve? | It ensures AWS exchanges a token intended for STS rather than a token issued for another service. |
| 97 | What does the OIDC subject restrict? | It matches the exact repository and deployment environment. The environment must separately restrict main and reviewers. |
| 98 | Why gate deployments manually? | Operators can review artifact, schema and account readiness before a live change. |
| 99 | How do you stop an app promotion from fighting Terraform? | Use a shared operating window and assign ownership of the active deployment pointer to the application release process. |
| 100 | What can a local load test prove? | It provides measured latency and error evidence for that run. It cannot establish autoscaling, production capacity or availability. |

## Interview walkthroughs

**30 seconds.** CloudCommerce is an electronics storefront with PostgreSQL-backed checkout and asynchronous orders. I can demonstrate the local transaction behavior and explain the Terraform design for a private AWS application tier, queue-driven processing, CloudFront delivery and operational controls. The AWS environment still needs approved provisioning and live verification.

**Two minutes.** Start with viewer HTTPS and the separate S3 and API behaviors in CloudFront. Follow API traffic through the origin-restricted ALB to EC2 and RDS. Explain each subnet and security group. Then trace checkout from a database transaction through SQS, Lambda inventory processing and SNS. End with the GitHub workflow, OIDC trust, CloudWatch signals and one remaining risk such as the single NAT or single-AZ database.

**Five-minute demo.** Spend minute one on the architecture. In minute two show the local customer flow and synthetic checkout. In minute three show the order state in the administrator view and explain the duplicate-delivery test. In minute four review Terraform mock results, private networking and the alert configuration. In minute five show the deployment and rollback procedures, what passed locally, and what live testing would verify.

**Contribution and AI assistance.** Describe which changes you personally configured, reviewed, ran and diagnosed. AI-assisted source generation helped implement and document the demo. Do not imply you manually wrote every file. In an interview, point to the source-controlled configuration and verified test output, distinguish work you performed directly, and explain how you would approve and validate the AWS environment.

**Infrastructure walkthrough.** Identify the two public, two application and two database subnet records, then show route-table associations and tier-to-tier security rules. Explain the pinned, checksum-checked release and how the instance role obtains AWS credentials. Follow the database TLS and restricted roles through processing. Finish with the public edge, OIDC subjects, state locking, alarms, budgets and cleanup boundaries.
