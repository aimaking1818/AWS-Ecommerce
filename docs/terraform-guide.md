# Terraform workflow and approval

Work from `infrastructure/terraform`. The root module uses local state, the AWS provider lockfile, and an account guard through `allowed_account_ids`. Keep state and saved plans on a private machine or in an approved protected location. The lockfile belongs in version control.

## Sign in and verify the target

Install Terraform and AWS CLI v2. If the named profile is absent and your AWS organization uses IAM Identity Center, configure short-lived credentials locally.

```powershell
aws --version
terraform version
aws configure sso --profile cloudcommerce
aws sso login --profile cloudcommerce
aws sts get-caller-identity --profile cloudcommerce --region ap-south-1
```

Check the returned account and role ARN before planning. Copy `terraform.tfvars.example` to `terraform.tfvars` and set `expected_account_id` to the independently verified intended account. The provider targets `ap-south-1` and refuses another account. STS establishes identity. It does not test create permissions. Use a scoped infrastructure role approved for this sandbox.

Before planning fresh infrastructure, check for existing matching resources using read-only calls. For example, use `aws ec2 describe-vpcs --filters Name=tag:Name,Values=cloudcommerce-vpc-dev --profile cloudcommerce --region ap-south-1`. If the project already exists, review its state and propose reuse or targeted imports before considering a replacement. Confirm the chosen RDS class and engine are orderable with `aws rds describe-orderable-db-instance-options --engine postgres --db-instance-class db.t4g.micro --query "OrderableDBInstanceOptions[?starts_with(EngineVersion, '17.')].[EngineVersion,StorageType]" --profile cloudcommerce --region ap-south-1`.

A fresh plan needs authorization to describe AZs. A plan against existing resources needs the corresponding tag and configuration reads for refreshed resources. Provisioning also needs the narrowly scoped EC2 networking, RDS, S3, IAM role and instance profile, and Secrets Manager create or tag actions for whichever flags are enabled. An IAM administrator may need to allow service-linked role creation for RDS in a fresh account. Record the exact denied action if AWS rejects a request. Never switch to an unintended profile to avoid a denial.

## Validate, then review the saved plan

```powershell
terraform fmt -recursive -check
terraform init
terraform validate
terraform test
terraform plan -out=cloudcommerce-network.tfplan
terraform show cloudcommerce-network.tfplan
```

Offline tests use a mocked provider. They check the default network, the optional NAT topology, and the full Batch 2 design without authenticating to AWS. An account-backed plan is still required for provisioning approval. Review resource additions, changes and deletions, verified AWS identity, region, and pricing. Stop the review on unexpected destruction or replacement.

Keep Phase 6 flags off for the Phase 5 review. After an approved network plan is applied and verified, toggle only the Phase 6 groups needed for the next separately reviewed plan. Leave `enable_rds` false until the database is needed. Changing an enabled flag to false in infrastructure already under management requests its removal. Review any such change as destructive.

Only after separate approval, apply the exact saved plan and verify with `terraform output` plus read-only AWS CLI calls. Replan if state changed after approval. Use `describe-vpcs`, `describe-subnets`, `describe-route-tables`, `describe-internet-gateways`, `describe-vpc-endpoints`, and `describe-security-groups` for networking. For Phase 6, inspect RDS instance and subnet-group properties, S3 access blocks and encryption/versioning, IAM role metadata, and Secrets Manager `describe-secret`. Use the project IDs from Terraform outputs and the same approved profile and region. Verification of secret metadata does not require retrieving secret values.

## Cleanup

Locally, `docker compose down` preserves its database volume. AWS cleanup needs a separately reviewed removal plan. For RDS, back up any needed data, plan the deletion-protection change, check the final snapshot identifier is available, and confirm retention costs. S3 buckets have `force_destroy = false`; reviewers must explicitly handle any retained versions and delete markers before removing buckets. Verify deletion or retention of automated backups, snapshots, secret containers, Elastic IPs, and NAT after the approved cleanup. Keep the state and plan until that verification is complete.
