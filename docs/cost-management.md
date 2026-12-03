# Mumbai cost estimates

Planning estimate for Mumbai (`ap-south-1`), reviewed 3 December 2026. Figures are in USD before tax, credits, and data transfer. Monthly calculations use 730 hours. The AWS pricing pages describe the billable dimensions. The regional RDS, S3 and NAT figures below come from published AWS Price List data as reproduced in the linked references. Direct retrieval of the regional price-list file was unavailable in the workspace. Confirm these rates and any account-specific terms in AWS Pricing Calculator when reviewing an authenticated plan.

| Component | Basis | 730-hour example |
|---|---|---:|
| VPC, subnets, route tables, security groups, Internet Gateway, S3 gateway endpoint, and IAM roles | No separate recurring resource charge in this configuration | $0.00 |
| Single-AZ RDS PostgreSQL `db.t4g.micro` | $0.021 per running hour | $15.33 |
| RDS gp3 | 20 GiB × approximately $0.131/GiB-month | $2.62 |
| RDS backups and snapshots | Approx. $0.095/GiB-month for billable usage beyond the applicable backup allowance | $0.95 for 10 additional billable GiB |
| S3 Standard | Approx. $0.025/GB-month plus requests. Budget about $0.005 per 1,000 writes and $0.0004 per 1,000 reads. | $0.034 for 1 GB stored, 1,000 writes, and 10,000 reads |
| Secrets Manager | $0.40 per secret-month and $0.05 per 10,000 API calls | $1.20 for the two app secrets and an RDS-managed master secret, before requests |
| Optional zonal NAT Gateway | $0.056/hour and $0.056/GB processed | $40.88 before traffic |
| One optional Elastic IP | $0.005/hour while allocated, including an in-use address | $3.65 |

- **Network-only default.** NAT and the Elastic IP are disabled. The Phase 5 configuration has about **$0 in recurring resource fees** under these assumptions.
- **Phase 6 with RDS and no NAT.** About **$19.18/month** or **$0.026/hour equivalent** including the stated small S3 scenario. RDS runs at $0.021/hour. Storage and secrets accrue separately.
- **Phase 6 with NAT.** About **$63.71/month** or **$0.087/hour equivalent** at the same RDS and S3 usage, before NAT traffic, excess backups, and cross-AZ or internet transfer.

For a short portfolio demonstration, leave RDS, NAT, and unused secret containers disabled until the corresponding run. Keep the S3 gateway endpoint enabled to avoid sending regional S3 traffic through NAT. A stopped RDS instance continues to accrue storage and backup costs and can restart automatically after seven days. Retained S3 object versions, backups, snapshots, and Elastic IPs can generate charges while the application is idle. Review the account's Budget actual and forecast alerts in advance. Budgets alerts are notifications, not a universal spending cap. Review cleanup against the resources actually in state and verify the remaining retained data and addresses.

- [AWS VPC pricing](https://aws.amazon.com/vpc/pricing/) · [AWS S3 gateway endpoint documentation](https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html)
- [AWS RDS PostgreSQL pricing](https://aws.amazon.com/rds/postgresql/pricing/) · [Mumbai RDS regional rate references](https://wowsql.com/blog/aws-rds-mumbai-vs-baas)
- [AWS S3 pricing](https://aws.amazon.com/s3/pricing/) · [Mumbai regional S3 storage rates](https://clowdey.ai/aws-bill/s3/timedstorage-bytehrs/)
- [AWS Secrets Manager pricing](https://aws.amazon.com/secrets-manager/pricing/) · [Mumbai zonal NAT rate reference](https://fixedmark.com/blog/nat-gateway-hidden-costs)
- [AWS Pricing Calculator](https://calculator.aws/) · [AWS Budgets](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)

## Batch 3 planning worksheet

For 730 hours per month, a single-instance Mumbai lab is roughly **USD 95–130/month** before taxes, credits and substantial traffic, or about **USD 0.13–0.18/hour** as a blended budgeting estimate. This range is illustrative. Verify the selected account's current offers and regional prices before approval. This environment could not fetch the AWS regional price feed.

| Cost component | Illustrative monthly allowance | Idle exposure |
|---|---:|---|
| One On-Demand Linux t3.micro and 16 GiB gp3 | $10–13 | Instance hours and EBS storage |
| ALB plus two public IPv4 addresses | $25–33 | ALB hours and IPv4 hours; LCU usage adds cost |
| One NAT gateway and Elastic IP | $37–47 | NAT gateway and public IPv4 hours; processed GB adds cost |
| Single-AZ RDS and gp3 storage | $20–32 | Database hours, storage, snapshots and excess backups |
| S3, CloudFront, Secrets Manager, CloudWatch | $3–5 for light synthetic usage | Storage, secrets and log retention; requests and transfers vary |
| Lambda, SQS and SNS | Usage-based | Plan per invocation duration, queue operations and notifications |

Multiply instance hours and EBS by the expected fleet size, including refresh surge. Add NAT processing, cross-AZ transfer, ALB LCU, CloudFront traffic, S3 requests, Lambda duration, SQS retries, SNS email and retained backups based on the load profile. An S3 gateway endpoint carries S3 traffic without the NAT data processing charge. A single NAT route reduces fixed costs but depends on its AZ and can add cross-AZ transfer. Compare a NAT gateway with the per-AZ hourly and per-GB cost of SSM, ssmmessages, Secrets Manager, SQS and CloudWatch Logs interface endpoints plus access to OS repositories.

Use [AWS Pricing Calculator](https://calculator.aws/), [EC2](https://aws.amazon.com/ec2/pricing/on-demand/), [ALB](https://aws.amazon.com/elasticloadbalancing/pricing/), [VPC](https://aws.amazon.com/vpc/pricing/), [RDS](https://aws.amazon.com/rds/postgresql/pricing/), [CloudFront](https://aws.amazon.com/cloudfront/pricing/), [Lambda](https://aws.amazon.com/lambda/pricing/), [SQS](https://aws.amazon.com/sqs/pricing/), [SNS](https://aws.amazon.com/sns/pricing/), and [Secrets Manager](https://aws.amazon.com/secrets-manager/pricing/) for the dated estimate at review.

## Monitoring, budgets and demo costs

The Batch 3 worksheet estimates a small continuously running Mumbai lab at **USD 0.13–0.18/h** or **USD 95–130/month** before substantial usage. A four-hour demonstration at that baseline is about **USD 0.52–0.72** of runtime, before monitoring, requests, retained storage and taxes. If left running, idle costs continue for compute, RDS, ALB, NAT, public IPv4, EBS and retained data. These are illustrative estimates carried forward from the worksheet, not a current price quote or actual bill. Review current [CloudWatch pricing](https://aws.amazon.com/cloudwatch/pricing/) and [AWS Budgets pricing](https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/) along with the regional service prices before provisioning.

A budget is created only when an approved positive amount and destination are supplied. It is account-wide and can therefore include charges from other workloads. Notifications at 50%, 80% and 100% track actual cost. The 100% forecast notification estimates month-end spending and depends on sufficient billing history. AWS billing notifications can lag incurred charges. Alerts do not stop services. No budget actions are configured.

Keep ASG at one instance for routine lab work, avoid surplus gp3 or large instances, limit log retention, and enable host metrics only when needed. Compare one NAT's hourly/transfer costs with interface endpoints before changing egress architecture. Retain only approved release versions, backups and snapshots under the cleanup plan.
