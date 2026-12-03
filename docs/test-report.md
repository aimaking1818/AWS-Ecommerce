# Batch 4 test report

Executed 3 December 2026 in the CloudCommerce local workspace. Local data was synthetic. AWS controls were checked against Terraform configuration and mocked providers.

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

The initial browser run had stale UI selectors from an earlier build. Evidence was captured using selectors matching the current interface. The project has no verified public website URL, deployed release identifiers or live AWS billing report.
