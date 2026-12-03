# CloudFront and HTTPS

```mermaid
flowchart LR
  Viewer -->|HTTPS| Edge[CloudFront]
  Edge -->|OAC signed requests| Frontend[Private frontend S3]
  Edge -->|/images/* OAC signed requests| Images[Private product images S3]
  Edge -->|/api and /api/* uncached| ALB
  ALB --> EC2 --> RDS[(Private PostgreSQL)]
```

The frontend uses relative API paths. Default behavior serves the frontend bundle and rewrites extensionless React Router paths to `index.html`. The image behavior routes to the separate product assets bucket. S3 Bucket Owner Enforced and Block Public Access stay active. The OAC signs requests and a bucket policy allows only the configured distribution ARN. CloudFront's API behaviors forward authorization, cookies and queries with the AWS managed AllViewerExceptHostHeader policy. Caching is disabled and API errors retain their HTTP status and body.

Use the default CloudFront viewer hostname or supply an approved domain and an ACM certificate in `us-east-1`. Create a DNS alias or CNAME through the approved DNS provider when using a custom viewer domain. For CloudFront-to-ALB HTTPS, configure a distinct public DNS name mapping to the ALB and its matching ACM certificate in `ap-south-1`. Configure the origin DNS before enabling CloudFront. HTTP to the ALB requires the explicit synthetic-lab opt-in, even with viewer HTTPS. An HTTPS ALB still terminates TLS and forwards HTTP to the private instance; internal target TLS is outside this configuration. See [AWS origin protection guidance](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/restrict-access-to-load-balancer.html).

Upload only the built output with `scripts/aws/deploy-frontend.sh`. It publishes hashed assets before `index.html`. The `/images/` content comes from the existing repository demo images. For a release requiring immediate visibility, review whether invalidating `/index.html` and changed image paths is necessary. Test a product detail deep link, a known image, protected 401/403 responses, unknown API 404, authenticated requests as distinct synthetic customers, direct S3 denial and direct ALB denial.
