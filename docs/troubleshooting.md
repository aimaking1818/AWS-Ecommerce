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
