# Security review

| Area | Configuration or local evidence | Live verification |
|---|---|---|
| Network | Private EC2/RDS, no inbound SSH, security-group-scoped RDS, CloudFront prefix list and header on ALB | Check instance attributes, SG rules, direct ALB denial and private routing after apply |
| Storage | S3 Block Public Access, CloudFront OAC, SQS server-side encryption, encrypted EBS and RDS volumes | Inspect settings and attempt a read using an unauthenticated client against an approved synthetic object |
| Transport and secrets | Validated RDS TLS bundle, IMDSv2, runtime IAM role and separate DB/JWT payloads, account guard and OIDC trust | Confirm AWS-issued CA, verify certificate hostname and check role behavior |
| Application | PostgreSQL-backed role and order ownership tests, input validation and hashed passwords | Repeat against synthetic users in the approved environment |
| State | Local plans and values ignored by Git; dedicated S3 backend template uses encryption and locking | Approve migration, verify bucket controls and enforce isolation |
| GitHub | PR CI has read-only permissions; deployment credentials require protected environment | Verify branch rule, required reviewers, role policy and account before activation |

Prioritize end-to-origin TLS and use only a synthetic lab for an explicitly approved HTTP origin. Protect saved plans and state because they can contain the verification header. The deployment role uses a project-owned, read-only SSM smoke document. Review further deployment-role separation for a shared account. Confirm notifications go to approved identities. The repository history scan checks common high-confidence signatures without printing matching content. It is not a full secret-detection or penetration-testing assessment.
