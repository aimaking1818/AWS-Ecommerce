# Resume project

**CloudCommerce – Scalable E-Commerce and Automated Order Processing Platform on AWS**

## Short version

- Deployed a three-tier AWS e-commerce lab with Terraform, private EC2 and RDS PostgreSQL, an Application Load Balancer, CloudFront and private S3 origins.
- Verified SQS and Lambda order processing, including one inventory deduction on duplicate delivery. Deployed the frontend through GitHub OIDC and verified rollback and restoration.

## Standard version

- Designed a two-AZ VPC with public load-balancer subnets, private application and database subnets, scoped security groups and SSM access.
- Deployed private EC2 and RDS, versioned build artifacts, and an HTTPS CloudFront viewer endpoint for the storefront and API.
- Integrated SQS, Lambda and SNS with PostgreSQL checkout, durable dispatch state, atomic inventory updates and duplicate-delivery handling.
- Verified GitHub Actions CI, OIDC frontend deployment and rollback. Configured 18 CloudWatch alarms and a dashboard, and documented recovery procedures.

## Detailed description

CloudCommerce is a portfolio implementation of a retail API, React storefront and asynchronous order system. It addresses short-lived compute failure, duplicate event delivery and private customer data by combining an AWS three-tier topology with scoped service roles and PostgreSQL transactions. Reusable Terraform stages define cloud resources, monitoring and deployment trust. GitHub Actions checks code and provides manually gated release paths. Local tests cover authentication boundaries, duplicate messages, stock contention and rollback on transaction failure. Recovery runbooks cover EC2 replacement, queue redrive, RDS restores and application rollback.

Adapt these bullets to the tasks you personally performed and can demonstrate. Describe AI assistance honestly. Claim live deployment, availability, savings and performance improvements only after documenting actual evidence.
