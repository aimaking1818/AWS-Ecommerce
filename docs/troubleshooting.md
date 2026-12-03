# Troubleshooting

| Symptom | First checks |
|---|---|
| Docker CLI works but the server is unavailable | Start Docker Desktop. Check its WSL 2 engine and run `docker info` after it is ready. |
| Build fails on certificate trust | Keep TLS verification enabled. If a trusted proxy terminates TLS, supply its CA with a BuildKit secret named `npm_ca` through an untracked Compose build override. The Dockerfiles use it only during npm installation. |
| Build or container creation reports no space | Check `docker system df` and host disk usage. Identify disposable build cache and old build images before removing them. Preserve project volumes. |
| Compose blocks on the one-time job | Check `docker compose ps -a` and `docker compose logs migrate`. Fix database settings, admin seed inputs, or migration errors before restarting dependent services. |
| Frontend starts but is unhealthy | Check Nginx logs and its loopback probe. If port 8080 is reserved, change `FRONTEND_PORT`. |
| Refreshing an order URL fails | Check Nginx's frontend fallback. An unknown API route should return JSON 404, and a direct React route should return the app shell. |
| Worker status is healthy but an order stays pending | Check worker logs, order ID, retry status, and database readiness. The worker probe checks PostgreSQL access. An actual order verifies processing. |
| Docker password change has no effect | Check whether the named volume already contains a PostgreSQL data directory. The official image uses initialization variables only for an empty data directory. |
| Terraform cannot authenticate | Use the named account profile. Sign in with AWS CLI v2 and check STS identity before retrying. |
| Terraform cannot query AZs | Check the intended region, `ec2:DescribeAvailabilityZones`, and organization or permission boundary restrictions. |
| Terraform shows a replacement | Inspect which argument requires replacement and compare it to the reviewed state. Stop and resolve any unexpected change before approval. |
| AWS API cannot get a secret or artifact | Check the private route through NAT or an appropriate endpoint, then the caller role, exact ARN or S3 object prefix, and applicable resource policy. |
| Future RDS connection fails | Check the private client path, endpoint DNS, port 5432, source and destination security groups, certificate bundle, and restricted database login. |

### Verified fixes in this workspace

The managed Docker builder required its trusted proxy CA during npm installation. Rootless VFS filled its disk while creating containers after the first build. Reusing one backend image, consolidating image layers, and cleaning the task's temporary build cache recovered space without removing the database volume. The final backend image made runtime files readable to its non-root user. The frontend loopback health probe disables the environment's HTTP proxy, and the worker has a database health check so Compose can wait for it. The Compose test used port 18080 because port 8080 is reserved in this cloud environment.

## Batch 3

| Symptom | Check |
|---|---|
| Private EC2 absent from SSM | NAT route, instance profile, AL2023 SSM Agent and VPC DNS. |
| Bootstrap cannot download the release | S3 gateway route, immutable release key, instance role and checksum in cloud-init logs. |
| `/health` passes but `/ready` fails | RDS security groups, hostname and CA, secret JSON, schema migration and runtime grants. |
| Targets show unused or unhealthy | Listener target group reference, ALB-to-app security group rule, NACL and port 3000. |
| Checkout returns 503 | Verify the order processing stage and `enable_checkout` flag. |
| Order stays pending | Check dispatch timestamps and queue mapping, then use the reviewed reconciliation procedure. |
| Orders reach DLQ | Inspect message IDs and Lambda logs, repair the cause, and redrive only the affected queue. |
| Notification is missing | Check SNS subscription confirmation and topic permissions. Compare logs with `aws_notified_at`. |
| CloudFront returns 502 | Check origin DNS and the ALB certificate hostname, expiry and HTTPS protocol. |
| CloudFront S3 access returns 403 | Verify OAC, distribution ARN in the bucket policy, object key and upload. |

## Final operations runbook

| Symptom | Diagnose and resolve | Prevention |
|---|---|---|
| EC2 never appeared | Read `aws autoscaling describe-scaling-activities`; check instance quotas, subnet IP space and AMI/instance architecture. Correct the reviewed launch inputs. | Verify AMI and capacity before applying. |
| User data or Docker failed | Through SSM check `journalctl -u cloudcommerce`, `cloud-init status --long` and `docker ps -a`. Resolve package, checksum or service errors and promote corrected artifacts. | Test pinned releases locally. |
| AccessDenied or artifact download | Verify `aws sts get-caller-identity`, requested S3 key, expected account, IAM grants and endpoint routes. Restore only the missing project scope. | Keep role and artifact prefix boundaries explicit. |
| Private EC2 cannot reach SSM or the internet | Check `describe-route-tables`, NAT state, DNS, security-group egress and SSM Agent. | Validate AZ and route configuration. |
| ALB 502/503 or unhealthy targets | Use `aws elbv2 describe-target-health`, read reason codes and test private `/health` and `/ready`. Recheck container port and SG flow. | Gate refresh with per-target readiness smoke. |
| CloudFront 403/504 or frontend API failure | Verify behavior path, origin header policy, origin DNS/TLS, distribution status and ALB metrics. Check browser network tab for API status. | Test edge paths with synthetic users before publishing. |
| Backend 500 | Filter logs by request ID, check error code, deployment SHA and RDS readiness. Restore the known good artifact if the release caused the error. | Keep integration tests and comparable deploy smoke. |
| RDS timeout, authentication or connection pressure | Inspect SG paths, `/ready`, the correct TLS hostname and secret identifier. Compare `DatabaseConnections` and PostgreSQL `pg_stat_activity`. Fix grants or reduce pool/concurrency after review. | Leave capacity for admin and migrations. |
| Queue backlog, Lambda timeout or DLQ | Compare queue age, visibility and Lambda duration/throttles. Query order IDs, verify RDS access and correct the cause before targeted redrive. | Retain DLQ evidence and test idempotency locally. |
| SNS or CloudWatch missing | Check subscription status, alarm history, log streams, agent service and scoped publishing IAM. Avoid manual queue receive during diagnosis. | Confirm approved endpoints and test log routing after rollout. |
| Terraform lock or replacement | Check operator activity and lineage; review `terraform show` for ForceNew inputs. Pause before force-unlock, replacement or destroy. | Use protected state locking and saved-plan reviews. |
| OIDC rejected | Verify issuer and audience, environment subject, branch policy and role ARN. Check STS identity before touching release buckets. | Preserve exact trust claims and use protected environments. |
| ASG refresh failed | Run `describe-instance-refreshes`, compare previous numeric template and inspect candidate health. Follow rollback procedure. | Keep an immutable release version and compatible schema. |
| Unexpected cost | Check regional EC2/NAT/ALB/RDS hours, public IPv4, logs, metrics, transfers and retained snapshots. Inventory resources before requesting cleanup. | Set reviewed budget notifications and a demo teardown window. |
