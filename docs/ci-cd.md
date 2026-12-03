# GitHub Actions and releases

```mermaid
flowchart LR
  PR[Pull request or main push] --> CI[Lint, PostgreSQL, app tests, image and scan]
  PR --> TF[Terraform fmt, validate and mock plans]
  Main[Manual dispatch on main] --> CI
  CI --> Gate[Protected cloudcommerce-deploy environment]
  Gate --> OIDC[Scoped temporary AWS role]
  OIDC --> S3[Versioned release artifacts]
  S3 --> Frontend[Publish assets, invalidate edge, verify]
  S3 --> ASG[Promote launch template and verify targets]
  S3 --> Lambda[Update source version and verify hash]
```

Deployment jobs require the repository variable `DEPLOYMENTS_ENABLED=true`, a manual main-branch dispatch and the AWS deployment environment. Verify that repository plan and access controls support protected environments and required reviewers before enablement. Restrict the environment to the main branch, allow only designated reviewers and protect workflow changes through review. GitHub OIDC must match both `sts.amazonaws.com` and the exact repository environment subject. Configure `AWS_ACCOUNT_ID`, `AWS_DEPLOY_ROLE_ARN` and the relevant bucket, target group, ASG, SSM smoke document, Lambda and distribution variables from reviewed Terraform outputs. The CI workflow requires no AWS credentials. All application deployment jobs use the same concurrency group.

Terraform owns infrastructure and the launch template's default infrastructure configuration. An operator-approved workflow builds an immutable artifact and creates a numeric launch-template version from that default, changing only the image SHA and checksum. Auto Scaling promotes that version during a refresh. Terraform ignores the ASG's active numeric version and Lambda's deployed code pointer. After Terraform changes bootstrap settings, plan a new backend promotion to put those settings into service. Stage Lambda changes through the matching application workflow. Avoid concurrent manual Terraform operations and application deployment. The Terraform workflow checks formatting and mocked plans. Authorized real plans stay with the infrastructure operator and are reviewed separately.

Before backend promotion, use the private migration path for compatible schema changes and confirm schema readiness in the dispatch input. The workflow waits for instance refresh, target health, and private health/readiness/catalogue smoke checks over SSM. Live deployment credentials, IAM authorization and environment protection still need validation in the selected account. Workflows use maintained actions with version tags; review and pin action revisions under the repository's dependency policy before enabling deployments.

Frontend assets keep old hashed versions. Create a release record before updating current index, and invalidate mutable edge paths. For rollback, retrieve the previous frontend archive from the release prefix, run the checked publisher in the approved account, and repeat invalidation and smoke checks. For backend rollback, review the previous numeric launch-template version and its database compatibility. Cancel a stuck refresh only with approval, then start a refresh using the previous numeric version and verify every target through SSM. Auto Scaling auto rollback can restore the previous configuration on a failed refresh; a successful refresh followed by failed smoke requires operator intervention.

For Lambda rollback, specify the previous `orders.zip` S3 key and VersionId through an authorized `UpdateFunctionCode` operation, wait for the update and compare `CodeSha256`. The workflow checks deployed code identity but synthetic queue smoke and DLQ manipulation require separate approval. Preserve message schema compatibility across versions and reconcile ambiguous dispatches after recovery.
