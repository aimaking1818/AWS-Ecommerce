# Batch 3 AWS deployment guide

```mermaid
flowchart TD
  Customer -->|HTTPS| CloudFront
  CloudFront -->|OAC| Frontend[Private frontend S3]
  CloudFront -->|OAC /images/*| Assets[Private image S3]
  CloudFront -->|TLS and private origin header| ALB[Public application load balancer]
  ALB --> ASG[Private EC2 Auto Scaling]
  ASG -->|TLS| RDS[(Private RDS PostgreSQL)]
  ASG --> SQS[Standard order queue]
  SQS --> Lambda[Private Lambda]
  SQS --> DLQ[Dead-letter queue]
  Lambda -->|TLS| RDS
  Lambda --> SNS[Administrator SNS]
  SSM --> ASG
  Artifacts[Private artifact S3] --> ASG
  Secrets[Secrets Manager] --> ASG
  Secrets --> Lambda
```

1. Authenticate through the local credential chain using profile `cloudcommerce`. Run `aws sts get-caller-identity --profile cloudcommerce --region ap-south-1` and compare the account to the independently confirmed `expected_account_id`. Inspect the selected Terraform state and existing resources before planning. Keep state, plans and origin verification in restricted storage.
2. Follow the [Batch 2 Terraform guide](terraform-guide.md). Verify VPC, six subnets, security groups, S3 buckets, roles, Secrets Manager and RDS in the recorded state. Review the prerequisite and NAT plan with prices and account identity. Apply a saved plan only after explicit approval. Stop if the plan indicates unexpected replacement or destruction.
3. Build the pinned Git commit with `scripts/aws/build-release.sh /path/to/release-output`. Upload the image and Lambda package with `scripts/aws/upload-release.sh ACCOUNT ARTIFACT_BUCKET RELEASE OUTPUT_DIR` only after approving the target account and deployment. Capture the Lambda S3 VersionId and both checksums from the release manifest. Initialize database roles and runtime secrets, then migrate through [the private operator path](ec2-deployment.md).
4. Review a compute-only plan with `enable_compute=true`, the release checksum, the approved AL2023 AMI and protected origin verification input. Verify SSM, instance addresses, the versioned container, RDS readiness and ALB target health. Test the API from the application node using synthetic data.
5. Review the Phase 8 plan with `enable_order_processing=true` and the versioned Lambda package details. Leave the event mapping and checkout disabled initially. Verify network and IAM with an approved isolated synthetic order, then enable the mapping in a reviewed plan. Exercise duplicate messages, insufficient stock, a transient database failure and controlled DLQ redrive. Verify SNS only after the administrator confirms the subscription. Enable checkout separately after reviewing test results.
6. Set up origin DNS and its certificate or obtain separate synthetic HTTP lab approval. Review the CloudFront plan with `enable_cloudfront=true`. Upload the built frontend, wait for distribution deployment, and verify routing, origin restrictions, cache policies and the synthetic customer journey before publishing the URL.

Use `terraform fmt -check -recursive`, `terraform validate` and `terraform test` in `infrastructure/terraform` before generating the real plan. Use `terraform plan -out=reviewed.tfplan` and an authorized operator's protected review of `terraform show reviewed.tfplan` for each stage. Replan if input or state changes. The repository contains no AWS apply automation.

## Cleanup

Inventory AWS resources, data retention requirements and final snapshot choices. Review a saved cleanup plan before any destruction. Stop incoming traffic and disable checkout and the mapping. Preserve queued messages, DLQ evidence, required bucket versions and database backups. Remove CloudFront and origin policy references, then compute and order resources. Empty versioned S3 buckets only after separate authorization. RDS deletion protection must be changed in a prior reviewed operation before a final deletion plan with a unique final snapshot name. Review retained snapshots, logs, secrets pending deletion and NAT/public IP allocations for ongoing cost.
