# Local verification

Verified on 3 December 2026 with Node.js 24.22.3, npm 11.19.1, native PostgreSQL 17.12, and headless Chromium in the selected Linux workspace. PostgreSQL ran on loopback with separate development and test databases. The development server and browser exercised the real API. Use the root README for PowerShell setup.

| Check | Observed result |
|---|---|
| Dependency setup | Installed npm workspaces and generated the lockfile |
| Production build | `npm run build` generated `frontend/dist` with a separate chart chunk |
| Startup and database | `npm run db:migrate` and `npm run db:seed` succeeded twice. `npm run dev` started the API, web server, and worker. |
| Health and readiness | Both endpoints returned HTTP 200 against the configured database. An isolated API pointed at an unused database port returned health 200, readiness 503, and catalogue 503 with a request ID. |
| Backend suite | `npm test` passed 11 tests including the parent suite. It covered seeded catalogue retrieval, filters, registration, login, roles, ownership, product and cart operations, server pricing, pending checkout, order replay, duplicate worker processing, last-unit contention, worker restart, bounded retries, and real dashboard totals. |
| Retry failure injection | The test database deliberately raised SQLSTATE `40001` during an order status update. Stock deductions rolled back, attempts were recorded, and the fifth failure left the order pending for investigation. The test advanced the retry schedule to avoid waiting through the full backoff. |
| Desktop Chromium | Searched and filtered, opened product detail, registered, updated cart quantities, checked out, observed a pending API response, and watched the page poll to confirmed. Verified customer access denial and signed in as the seed admin. Loaded sales charts and order filters, created a product, changed its stock, and retired it. |
| Mobile Chromium | Rendered the homepage at 390 px, verified document width, and navigated through the mobile menu. |
| Production dependency audit | `npm audit --omit=dev` reported zero known vulnerabilities for the locked graph at the time of the check. |

Two setup issues were fixed during verification. The first npm install could not write to the default home-directory cache, so the workspace used a writable temporary cache. The initial browser test timed out locating the category control by label. Explicit names for the select controls resolved it, and the complete desktop and mobile run passed on retry.

The PowerShell instructions were checked against the repository commands. They were not executed on a Windows machine. Browser automation covered Chromium and did not include other engines or a full accessibility audit. AWS and Docker deployment were outside the approved phases.

## Batch 2 verification

- Rebuilt the existing Vite app and reran the PostgreSQL integration suite. All 11 tests passed before containerization.
- Built frontend and backend images with Docker Engine 29.9.2 and Compose 2.40.3. Configuration validation and health-gated Compose startup passed. PostgreSQL, Nginx, the backend, and the worker were healthy and the migration job exited successfully.
- Verified through Nginx that a frontend deep link returns the app and an unknown API route returns JSON 404. Verified registration, login, cart, and repeat checkout through the API. A pending order survived a database restart and the restarted worker confirmed it with one stock deduction.
- Repeated desktop and mobile Chromium checks on the containerized stack. Customer polling, the admin chart, order filters, and product and inventory changes passed.
- Ran the RDS bootstrap and grants against a separate local PostgreSQL database. The migrator ran the schema and seed. The restricted role passed readiness, registration, cart, order creation, and order processing and was denied schema creation.
- Ran Terraform 1.14.7 formatting, initialization, validation, and three mocked plans with AWS provider 6.35.1. All three passed after correcting an invalid default bucket suffix. Fresh-state previews showed 32 additions for networking, 36 with NAT, and 63 with Phase 6 enabled and NAT disabled. Each preview had zero changes and deletions.
- AWS CLI reported that the requested `cloudcommerce` profile was absent. Real AZ selection, AWS quotas and IAM permissions, an account-backed plan, resource creation, and remote RDS migration and connectivity remain unverified. The AWS CLI check did not return an account identity.

## Batch 3 verification

- Vite production build passed. Docker Engine 29.9.2 and Compose 2.40.3 built and started the frontend, API, local order worker and PostgreSQL. Startup migrations and seed completed. Nginx served the product-detail deep link and catalogue, and preserved a JSON API 404. The first image build hit the cloud workspace's npm proxy CA issue. Retrying with the existing BuildKit CA secret passed.
- Migrations and synthetic seed succeeded in a disposable PostgreSQL 17 container. All 12 Node test results passed, including the existing checkout, idempotency, oversell, restart and rollback cases. The new AWS adapter test used real PostgreSQL with simulated SQS and SNS transports. It verified recovery after a definitive send failure, partial batch failures, notification retry after a committed order and one inventory deduction under duplicate delivery.
- Terraform 1.14.7 formatted and validated the configuration against the locked AWS provider. All seven mock plans passed, including Batch 2 compatibility, private compute, the staged queue mapping, HTTPS CloudFront and rejection of an unapproved HTTP origin.
- The selected workspace did not contain an AWS CLI executable, a configured local AWS credential file or Terraform state. AWS account identity and deployed resources require verification through the authorized credential chain. No EC2 version, SSM registration, RDS readiness, ALB target health, Lambda invocation, DLQ redrive, SNS subscription or CloudFront URL has been verified in AWS. No AWS apply or destroy ran. The release scripts need the official Mumbai RDS CA bundle, the versioned artifact bucket and deployment credentials on the release host.
