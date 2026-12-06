# Architecture diagrams

The diagrams describe the deployed AWS demo and its local development stack. GitHub has verified frontend deployments. Infrastructure state is held in CloudShell, and S3 state migration and the live EC2, queue and RDS recovery exercises are awaiting approval. [Completion report](completion-report.md)

| View | Diagram |
|---|---|
| Complete AWS architecture | [Deployment guide](aws-deployment-guide.md) |
| Three-tier networking | [VPC architecture](vpc-architecture.md) and diagram below |
| Public/private communication | Diagram below |
| Load balancing and Auto Scaling | [Load balancer](load-balancer.md) |
| RDS connectivity | [EC2 deployment and database initialization](ec2-deployment.md) |
| Private S3 and CloudFront | [CloudFront](cloudfront.md) |
| SQS and Lambda | [Order processing sequence](sqs-and-lambda.md) |
| IAM and Secrets Manager | Diagram below |
| CloudWatch and SNS | [Monitoring](monitoring.md) |
| GitHub Actions | [CI/CD](ci-cd.md) |
| Terraform provisioning | Diagram below |
| Failure and recovery | Diagram below |
| Local Docker stack | [Docker guide](docker-guide.md) |

## Three-tier VPC

```mermaid
flowchart TD
  Internet --> IGW[Internet gateway]
  subgraph VPC[CloudCommerce across two AZs]
    subgraph Public[Two public subnets]
      ALB[Internet-facing ALB]
      NAT[One NAT in the lab]
    end
    subgraph App[Two private application subnets]
      ASG[Private EC2 ASG]
      Lambda[Private Lambda ENIs]
    end
    subgraph DB[Two private database subnets]
      RDS[(Private single-AZ RDS)]
    end
    IGW --> ALB
    ALB --> ASG
    ASG --> RDS
    Lambda --> RDS
    ASG --> NAT
    Lambda --> NAT
    NAT --> IGW
  end
```

## Public and private communication

```mermaid
flowchart LR
  Edge[CloudFront origin traffic] -->|Restricted HTTP, approved prefix and header| ALB[Public ALB]
  ALB -->|App SG, port 3000| EC2[Private API]
  EC2 -->|TLS, port 5432| RDS[(Private RDS)]
  EC2 -->|Artifact traffic| Endpoint[S3 gateway endpoint]
  EC2 -->|HTTPS service traffic| NAT[Outbound NAT]
  Operator --> SSM --> EC2
```

## IAM and Secrets Manager

```mermaid
flowchart LR
  GitHub[Approved GitHub environment] --> STS --> Deploy[Application deployment role]
  Deploy --> Releases[S3 releases and deployment APIs]
  EC2[EC2 instance role] --> DBSecret[Runtime DB credential]
  EC2 --> JWT[Shared JWT secret]
  Lambda[Lambda role] --> DBSecret
  Operator[Private temporary migration operator] --> Master[RDS administrative secret]
```

## Terraform provisioning

```mermaid
flowchart LR
  Source[Terraform source and locked provider] --> Validate[Offline validation and mocks]
  Inputs[Approved inputs and verified identity] --> Plan[Account-backed saved plan]
  Validate --> Plan
  Plan --> Review[Cost and change review]
  Review --> Apply[Operator-approved apply]
  Apply --> AWS
  Apply --> State[Protected CloudShell state and backups]
  State -.-> Remote[Optional S3 state and locking pending approval]
```

## Failure and recovery

```mermaid
flowchart LR
  FailedNode[Unhealthy EC2] --> ASG[ASG replacement]
  ASG --> Verify[ALB health and SSM readiness]
  Queue[SQS transient failure] --> Retry[Retry and partial batch response]
  Retry --> DLQ[DLQ after receive limit]
  DLQ --> Review[Operator repair and redrive]
  Release[Failed release] --> Rollback[Prior version and smoke checks]
  Database[RDS recovery exercise] --> PrivateRestore[Approved isolated restore]
```
