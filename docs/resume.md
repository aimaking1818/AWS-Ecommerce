# Resume project

**CloudCommerce – Scalable E-Commerce and Automated Order Processing Platform on AWS**

## Short version

- Implemented Terraform for a three-tier AWS e-commerce lab with private networking, EC2 Auto Scaling, an application load balancer, RDS PostgreSQL and CloudFront.
- Built SQS/Lambda order processing, CloudWatch and SNS alert configuration, and GitHub Actions release workflows. Validated infrastructure with mocked plans and tested order idempotency against PostgreSQL.

## Standard version

- Designed a two-AZ VPC with public load-balancer subnets, private application and database subnets, scoped security groups and SSM access.
- Implemented private EC2 and RDS deployment configuration, versioned build artifacts, and HTTPS CloudFront routing to private S3 buckets and the API origin.
- Integrated SQS, Lambda and SNS with PostgreSQL checkout, durable dispatch state, atomic inventory updates and duplicate-delivery handling.
- Added GitHub Actions CI and OIDC deployment workflows, CloudWatch alarms, and rollback runbooks. Verified local tests and mocked plans. Live AWS exercises await provisioning approval.

## Detailed description

CloudCommerce is a portfolio implementation of a retail API, React storefront and asynchronous order system. It addresses short-lived compute failure, duplicate event delivery and private customer data by combining an AWS three-tier topology with scoped service roles and PostgreSQL transactions. Reusable Terraform stages define cloud resources, monitoring and deployment trust. GitHub Actions checks code and provides manually gated release paths. Local tests cover authentication boundaries, duplicate messages, stock contention and rollback on transaction failure. Recovery runbooks cover EC2 replacement, queue redrive, RDS restores and application rollback.

Adapt these bullets to the tasks you personally performed and can demonstrate. Describe AI assistance honestly. Claim live deployment, availability, savings and performance improvements only after documenting actual evidence.
