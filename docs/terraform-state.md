# Remote Terraform state

The current root defaults to local state. Before migration, obtain approval for a dedicated private, versioned, encrypted S3 bucket and the operator identity. Enable public-access blocking and enforce TLS. Keep the state bucket separate from the application buckets and protect it from routine application cleanup. Use Terraform 1.14.7 and S3 lock files. DynamoDB is unnecessary for this configuration.

Grant the infrastructure operator ListBucket limited to the state prefix, GetObject/PutObject on the state object, and GetObject/PutObject/DeleteObject on the matching `.tflock` object. If using a customer-managed KMS key, separately authorize its encrypt/decrypt usage. The GitHub application deployment role has no state access. Restrict state history and exact saved plans because both can contain the CloudFront origin header and environment metadata.

1. Verify the AWS account, back up existing state securely, identify its lineage and pause all infrastructure and deployment activity.
2. Populate a private copy of `infrastructure/state/backend.s3.tfbackend.example`. Copy `backend.tf.example` into the Terraform root as `backend.local.tf`.
3. After approving the migration, run `terraform init -migrate-state -backend-config=/protected/path/cloudcommerce.s3.tfbackend` interactively. Verify state lineage, resource count, S3 versioning and plan output.
4. Preserve locked snapshots and avoid force unlocking unless the lock is proven stale and the operator authorizes it. Keep the bucket when deleting application infrastructure.
