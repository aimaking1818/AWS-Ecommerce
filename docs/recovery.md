# Controlled recovery exercises

Agree on the exact account and tags, test window, rate, cost ceiling, owners, abort thresholds and restoration steps before touching a live environment. Use synthetic users, orders and inventory only.

| Exercise | Evidence and stop condition | Recovery |
|---|---|---|
| Scale/EC2 replacement | With two healthy targets approved, record ASG capacity and latency. Simulate the loss of one approved instance only during the window. Stop if healthy capacity drops below one or error budget is exhausted. | Wait for replacement and target readiness, then restore the original development capacities in a reviewed operation. |
| SQS retry and DLQ | Use a dedicated synthetic order. Record receives, partial failures, visibility timeout and DLQ depth. | Remove injected cause, verify affected message, authorize targeted redrive and check that stock changed once. |
| RDS recovery | Record approved snapshot identity and restore timestamps in a separate private instance with a unique identifier. Compare expected row counts and order state. | Document measured RTO and RPO from the exercise. Keep live endpoint untouched and obtain approval before deleting the restore. |
| Release and rollback | Record current version, publish a synthetic release, then restore prior version and rerun smoke probes. | Follow the backend, frontend and Lambda instructions in [CI/CD](ci-cd.md). Confirm schema compatibility and preserve failed-release logs. |
| CloudFront and IAM boundaries | Use synthetic accounts and test denied direct origins, order ownership and protected administrator routes. | Stop if an unauthorized path is observed. Correct the specific policy and retest in the same scope. |

Use the [AWS deployment guide](aws-deployment-guide.md#cleanup) for ordered cleanup. Record retained snapshots and S3 versions, CloudWatch logs, budgets, SNS subscriptions, Secrets Manager pending deletions and any remaining public IPv4/NAT allocations. State and audit history may need independent retention. Clean up only with explicit approval.
