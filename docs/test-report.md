# Batch 4 test report

## Live AWS verification

Recorded for the `ap-south-1` demo on 6 December 2026. The live demo uses synthetic data.

| Area | Expected result | Actual result and evidence |
|---|---|---|
| Storefront baseline | The homepage, product detail deep link and catalogue API respond successfully | **Verified.** CloudShell returned HTTP 200 for `/`, `/products/1` and `/api/products`. |
| Customer journey | A demo customer can register, sign in and update the cart | **Verified.** The operator confirmed the browser flow. Checkout is disabled on the live demo. |
| Private backend | The API is ready and the ALB target is healthy | **Verified.** The EC2 health check returned `ready`, the catalogue request succeeded and the ALB reported the target as `healthy`. |
| RDS backup availability | The encrypted private database is available and exposes a point-in-time recovery timestamp | **Verified.** RDS reported `available`, `PubliclyAccessible=false`, `StorageEncrypted=true`, three days of retention and a latest restorable time of 6 December 2026 at 12:36:14 UTC. A live restore was not performed. |
| Order processing | An order reaches the worker through SQS and duplicate delivery deducts stock only once | **Verified.** The direct Lambda test invoked the worker twice and confirmed one stock deduction. The queued smoke test confirmed `backend → SQS → Lambda → PostgreSQL`, with an SNS publish recorded. |
| GitHub Actions | CI passes and GitHub assumes the AWS deployment role using OIDC | **Verified.** [Application CI](https://github.com/aimaking1818/AWS-Ecommerce/actions/runs/47648291116) and [AWS sign-in](https://github.com/aimaking1818/AWS-Ecommerce/actions/runs/47645908308) succeeded. |
| Frontend deployment | A GitHub release publishes to S3, refreshes CloudFront and passes the live checks | **Verified.** The initial run uploaded the files and failed invalidation because a distribution ID included a leading tab. The workflow now normalizes and validates the ID before upload. The [replacement run](https://github.com/aimaking1818/AWS-Ecommerce/actions/runs/47648304776) succeeded in 2 minutes 18 seconds from creation to completion, including CI. |
| Frontend rollback | An archived release can be republished, checked and switched back to the current release | **Verified.** CloudShell reported distinct S3 index versions after rollback and restoration. The product page and catalogue API passed after both publishes. The two archives use the same storefront source. Rollback duration was not recorded. |
| CloudWatch | The dashboard and alarm configuration are present | **Verified.** Phase 10 created the infrastructure dashboard and reported 18 alarms. Alert delivery and budget notifications have not been tested. |
| Live recovery and load | Measure live capacity, failure recovery, DLQ behavior and RDS recovery | **Not tested.** Live load, EC2 failure, ASG scaling, live retry and DLQ redrive, and a separate RDS recovery exercise require their approved test scopes. |
| Backend and Lambda GitHub deployments | GitHub promotes the backend release and Lambda package successfully | **Not tested through GitHub Actions.** Both components were deployed and tested in AWS during the earlier infrastructure phases. |

## Local verification

Executed 3 December 2026 in the CloudCommerce local workspace. Local data was synthetic. AWS controls were checked against Terraform configuration and mocked providers at the time of this run.

| Area | Expected result | Actual result and evidence |
|---|---|---|
| App and PostgreSQL | Migrate and seed, authorize users, process orders and preserve inventory on retries | **Passed.** 12 Node test results, including the integration suite and AWS adapter test with simulated SQS/SNS. |
| Browser | Render storefront, product detail and mobile layout; show a confirmed synthetic order in admin | **Passed.** Chromium verified routes and captured [storefront](screenshots/storefront.png), [mobile](screenshots/mobile.png) and [admin](screenshots/admin.png) screenshots. A synthetic checkout confirmed through the local worker. |
| Security | Administrator authorization, cart/order ownership and input validation | **Passed locally.** Included in PostgreSQL integration tests. Lint, production dependency audit and common secret-signature history scan passed. |
| Build and tooling | Build production frontend and backend image; validate workflows | **Passed.** Vite build, Docker backend image build and actionlint validation. Docker build used the cloud proxy CA via an existing BuildKit secret. |
| Terraform | Preserve prior plans and validate opt-in monitoring, budget, and exact OIDC trust | **Passed.** 10 mock plan tests, Terraform formatting and provider validation. Initial mock failures exposed heterogeneous policy types and disabled-resource indexing; the corrected plans passed. |
| Read-only load | Requests complete successfully under a bounded loopback workload | **Passed.** 140 HTTP 200 responses across three runs. See measurements below. |
| SQS and Lambda retry | A failed record retries independently; duplicate events do not deduct stock twice | **Passed locally with simulated transports.** Live SQS retry and DLQ redrive await a provisioned AWS environment and test approval. |
| Backup and restore | Restore a synthetic database and match key counts | **Passed locally.** PostgreSQL dump restored into a separate database. Original and restored both had 32 products, 32 inventory rows and 2 migrations. RDS snapshot restore and RTO/RPO remain untested. |
| Auto Scaling and EC2 failure | Live ASG replaces an approved synthetic failure and the ALB keeps serving | **Blocked.** Requires provisioned infrastructure, approved second instance and explicit disruptive-test scope. |
| Security boundaries in AWS | Deny unauthorized ALB/S3 access, verify certificates, IAM and origin controls | **Not tested live.** Configuration reviewed; see the security review. |
| Deployment and rollback | GitHub dispatches a reviewed release, verifies live services and restores the previous version | **Not tested live.** Local workflow validation only. OIDC, AWS promotion and GitHub checks need publication and environment approval. |
| Monitoring and budgets | Receive approved alert emails and observe real CloudWatch metrics and cost data | **Not tested live.** Dashboard/alarms are declared. Subscription, agent, dashboard screenshot and spend evidence await approval and provisioning. |

## Local load results

Each run lasted ten seconds against loopback and mixed health, catalogue and product detail GET requests. The script paces requests to stay within the app's local rate limit. Virtual-user levels do not represent sustained AWS throughput or autoscaling behavior.

| Virtual users | Requests | Errors | p50 | p95 |
|---:|---:|---:|---:|---:|
| 10 | 40 | 0 | 4.63 ms | 56.07 ms |
| 25 | 50 | 0 | 4.23 ms | 66.75 ms |
| 50 | 50 | 0 | 3.88 ms | 25.08 ms |

The initial browser run used selectors from an earlier build. The screenshots were captured after updating the selectors to match the current interface. Live AWS billing remains unverified.
