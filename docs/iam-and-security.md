# IAM and Secrets Manager

```mermaid
flowchart LR
  EC2["Future EC2 instance"] --> Profile["Instance profile"]
  Profile --> API["EC2 runtime role"]
  API -->|"GetObject on releases/*"| S3["Artifact bucket"]
  API -->|"SSM managed instance policy"| SSM["Systems Manager"]
  Lambda["Future Lambda function"] --> LRole["Lambda execution role"]
  GitHub["Future GitHub Actions"] -.->|"OIDC identity scoped to repo and environment"| Deploy["Phase 11 deploy role"]
```

The EC2 role trusts only the EC2 service. Its instance profile makes the role available to the future host. The scoped S3 read policy covers deployment objects under `releases/`. The Lambda role trusts the Lambda service. Scoped secret policies attach when both the IAM and application secret groups are enabled. CloudWatch log permissions, SQS send or consume, SNS publish, and required Lambda ENI actions are added in the phases that create or name those resources. GitHub deployment trust is deferred until the repository and protected branch or environment are known. The deploy role will use OIDC temporary credentials scoped by audience and subject.

```mermaid
flowchart LR
  RDS["RDS managed password"] --> Master["RDS master secret"]
  Bootstrap["Approved database bootstrap role"] --> Master
  Operator["Authorized secret initializer"] --> Db["Restricted application DB secret"]
  Operator --> Jwt["JWT signing secret"]
  API["Future EC2 role"] --> Db
  API --> Jwt
  Worker["Future Lambda role"] --> Db
```

Terraform creates secret metadata only. During the private deployment, an authorized operator initializes the DB secret with the restricted role's username and password, and initializes the JWT secret with a strong random value. Use an approved interface or a protected input file with temporary permissions. Keep values out of command arguments, transcripts, Git, and Terraform state. Arrange future rotation before changing a live application credential. The application bootstrap will use the AWS SDK credential provider chain with a role and fetch the permitted secrets by ARN. Local Docker continues to use its local environment.

If a request fails with AccessDenied, verify the caller's actual role, the action, and the resource ARN, including the Secrets Manager ARN suffix. Check the role policy, permissions boundary, and AWS Organizations restrictions before modifying anything. Runtime roles cannot read the RDS master secret. IAM roles themselves do not incur a recurring fee. Secrets storage/API use, logging, and supporting networking can incur charges.
