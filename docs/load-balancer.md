# Application Load Balancer

The internet-facing ALB occupies both public subnets. Its security group admits the AWS-managed CloudFront origin-facing prefix list on the selected origin port. Requests also need the deployment-specific header to match the forwarding rule. Other requests that reach the listener receive HTTP 403. Keep the verification value in protected Terraform inputs and protect saved plans and state, which hold the value.

```mermaid
flowchart LR
  CF[CloudFront] -->|Prefix list and origin header| ALB[Public ALB]
  ALB -->|Port 3000 and /health| TG[Instance target group]
  TG --> A[Private instance A]
  TG --> B[Private instance B when scaled]
```

The target group checks `/health` to determine whether the API process can respond. `/ready` verifies shared database connectivity and schema availability. Use `/ready` through SSM as a release smoke test before opening customer traffic. Using a database-dependent health endpoint for replacement could churn healthy instances during an RDS outage. The target group drains deregistered targets for 30 seconds. Use the [AWS ALB origin guidance](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/restrict-access-to-load-balancer.html) for the origin protection design and rotating the header through overlapping old and new values during deployment.
