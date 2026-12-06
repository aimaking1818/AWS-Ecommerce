# AWS demo cleanup

Cleanup takes the live demo offline and can permanently remove data. Use a saved, reviewed plan after explicit approval for deletion and any retained snapshots. Confirm the AWS account and region before reviewing the live inventory.

## Preserve evidence and state

1. Set `DEPLOYMENTS_ENABLED=false` and confirm release jobs have finished. Confirm checkout is disabled and document the disposition of pending orders and DLQ messages.
2. Save approved release identifiers, test results, logs and screenshots. Remove credentials, account identifiers, origin headers and customer data from portfolio copies.
3. Confirm the Terraform working directory and take a protected copy of the latest state. Preserve the source revision and inputs needed to recreate the plan. Restrict access to state and plans. Compare `terraform state list` with the account inventory. [State handling](terraform-state.md)
4. Agree on which snapshots, logs and S3 versions to retain. Choose a unique name for an approved final RDS snapshot and check its retention cost.

## Review the cleanup order

| Stage | Checks |
|---|---|
| CloudFront and S3 | Disable and remove the distribution in dependency order, then release origin access and bucket-policy references. Inventory object versions and delete markers. Remove approved versions only after preserving needed copies. |
| Compute and networking | Review ALB, listener, target group, ASG and launch template removal. Confirm EC2 termination and check retained EBS volumes. Remove unused NAT gateways, then check for releasable Elastic IPs and other public IPv4 allocations. |
| Messaging and monitoring | Preserve necessary order and DLQ evidence. Review Lambda mappings and functions, queues, topics, subscriptions, dashboards, alarms and any log groups to retain. |
| Database and secrets | Distinguish the original RDS instance from any temporary restore. Review disabling deletion protection as a separate operation before a database deletion plan. Verify the final snapshot, retained backups and approved project secrets. |
| State and billing | Reconcile state with the account inventory after cleanup. Review retained snapshots, S3 versions, EBS, Secrets Manager, logs, NAT and IPv4 charges. Preserve the state backend until all managed resources have been accounted for. |

Generate a review-only plan with `terraform plan -destroy -out=reviewed-cleanup.tfplan` and inspect it with `terraform show reviewed-cleanup.tfplan`. Review each change and retained item. Replan after state or inputs change. Apply a cleanup plan only after separate explicit approval. [Deployment guide](aws-deployment-guide.md)

## Lower-cost portfolio demo

Use Docker Compose for checkout, order tracking and the administrator view, paired with the existing AWS evidence and GitHub runs. For an approved AWS demonstration window, use the smallest reviewed development configuration with synthetic data. Check the AWS bill before and after cleanup and budget for any data retained between demos. [Docker guide](docker-guide.md) · [Cost worksheet](cost-management.md)
