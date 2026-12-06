# CloudCommerce completion report

Live demo evidence recorded on 6 December 2026 in AWS Mumbai (`ap-south-1`). The demonstration uses synthetic records.

| Area | Status | Result |
|---|---|---|
| Storefront | **Verified** | The homepage, product detail and catalogue API returned HTTP 200. The operator confirmed registration, sign-in and cart updates. Checkout is disabled on the live demo. |
| Releases | **Verified** | The current frontend came from `16d89aa`. The backend release reported by Terraform was `ba0bc41`. GitHub published the frontend archive to S3 and refreshed CloudFront. A rollback republished the prior archive and restored the current archive. Live checks passed after both operations. |
| Networking and compute | **Verified** | The deployment spans two Availability Zones with public ALB subnets and private application and database subnets. CloudFront sends API traffic to the ALB and private EC2 Auto Scaling group. The latest check found one healthy target. One NAT gateway provides egress and a gateway endpoint provides regional S3 access. |
| Database | **Verified** | Private encrypted PostgreSQL was available with three days of backup retention. The latest restorable point reported was 6 December 2026 at 12:36:14 UTC. Application readiness confirmed database and schema access. |
| Order pipeline | **Verified** | A synthetic order passed through the backend, SQS, Lambda and PostgreSQL, with SNS publication recorded. A separate duplicate-delivery test deducted stock once. The order queue has a DLQ and the Lambda event mapping was enabled. |
| Security | **Implemented** | The Terraform design uses scoped security groups, CloudFront origin access control for private S3, an origin verification header, scoped application roles and Secrets Manager. The demo uses viewer HTTPS and an approved HTTP origin connection from CloudFront to the ALB. |
| DevOps | **Verified in scope** | Docker build, CI tests, Terraform validation and mocked plans passed. Reviewed applies created the AWS infrastructure. GitHub used OIDC and deployed the frontend. The operator set `DEPLOYMENTS_ENABLED=false` after testing. |
| Monitoring | **Implemented and deployed** | CloudWatch dashboard and 18 alarms were created. Terraform defines application and Lambda log groups. The infrastructure SNS topic and policy were applied. Alert email delivery, a live dashboard screenshot and budget notifications remain unverified. |
| Cost | **Estimated** | The single-instance planning scenario is USD 0.13–0.18/hour or USD 95–130/month before substantial traffic, tax or credits. Account billing remains unverified. |
| Portfolio | **Implemented** | The repository contains architecture diagrams, local storefront and administrator screenshots, setup and deployment instructions, troubleshooting, recovery exercises, interview preparation and three resume formats. |

## Evidence and open verification

- The frontend workflow completed in 2 minutes 18 seconds including CI. Both rollback archives use the same storefront source. Rollback duration was not recorded. [Frontend run](https://github.com/aimaking1818/AWS-Ecommerce/actions/runs/47648304776)
- CI and AWS sign-in passed. The backend and Lambda GitHub deployments and an ASG instance refresh remain **not tested** live. [CI run](https://github.com/aimaking1818/AWS-Ecommerce/actions/runs/47648291116) · [OIDC run](https://github.com/aimaking1818/AWS-Ecommerce/actions/runs/47645908308)
- Local tests covered administrator access, cart and order ownership, inventory contention, retries and a separate PostgreSQL restore. Loopback load tests returned 140 HTTP 200 responses. Live load, ASG scaling, EC2 failure, DLQ redrive, detailed origin boundary checks and an isolated RDS restore remain **not tested**. The reported backup time does not measure recovery time or recovery point objectives. [Test report](test-report.md) · [Recovery exercises](recovery.md)
- Terraform state remains in the operator’s CloudShell with protected backups. A dedicated S3 state bucket and state migration are **awaiting approval**. [Remote state procedure](terraform-state.md)
- The lab uses a single-AZ database and one active target was observed. Demonstrating availability through instance failure requires a second healthy target and an approved failure exercise. [Architecture](architecture-diagrams.md)

## Costs and handoff

EC2, EBS, ALB, NAT, public IPv4, RDS, S3 versions, CloudWatch logs and Secrets Manager can incur charges while the demo is idle. Queue, Lambda, SNS and CloudFront usage can add charges. Preserve approved evidence and the latest state before reviewing cleanup. A portfolio walkthrough can use Docker Compose and the recorded AWS evidence outside a live demo window. [Cost worksheet](cost-management.md) · [Cleanup guide](cleanup-guide.md)

Use the [troubleshooting guide](troubleshooting.md), [interview preparation](interview-preparation.md) and [resume variants](resume.md) for the portfolio handoff.
