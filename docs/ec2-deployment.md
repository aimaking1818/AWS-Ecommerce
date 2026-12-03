# EC2 deployment

The launch template starts an approved x86_64 Amazon Linux 2023 AMI in a private application subnet. Bootstrap installs Docker, starts Systems Manager, downloads the pinned release from the S3 gateway endpoint, verifies the SHA-256, imports the image and installs a systemd service. The container has host networking and runs as a non-root user. IMDSv2 has a hop limit of one and the application security group accepts port 3000 from the ALB security group. The instance profile can retrieve only its runtime secrets and the releases it needs.

```mermaid
flowchart LR
  S3[Private artifact bucket] -->|Pinned image via S3 endpoint| EC2[Private EC2 and systemd]
  Operator --> SSM[Systems Manager] --> EC2
  EC2 -->|HTTPS via NAT| SM[Secrets Manager]
  EC2 -->|PostgreSQL over validated TLS| RDS[(Private RDS)]
  EC2 --> Logs[CloudWatch backend logs]
```

Use an AL2023 AMI whose root device is `/dev/xvda` and which includes AWS CLI v2 and SSM Agent. The NAT route provides egress for AL2023 repositories, Secrets Manager, SSM, SQS and CloudWatch Logs. RDS accepts PostgreSQL only from the existing database client security groups. The API pool defaults to ten connections per instance. Lambda uses a separate pool of one connection per execution environment.

## One-time initialization

Use a private SSM-managed operator instance with the application security group for database access and an isolated, time-limited instance profile. Authorize access to the specific RDS master secret, migrator secret, optional synthetic administrator seed secret, and immutable release. The ordinary application instance profile has no master or migrator secret access. Any proposed operator instance and IAM role belong in the deployment approval.

Through Session Manager, retrieve the master credential into the client's environment without printing it, then connect with `psql` and `sslmode=verify-full` using the regional AWS RDS CA and the AWS RDS DNS endpoint. Run [bootstrap-roles.sql](../database/rds/bootstrap-roles.sql) once and use interactive password changes for `cc_migrator` and `cc_runtime`. Store each credential as a separate Secrets Manager JSON object with `username` and `password`. Set the application JWT secret to a single high-entropy plaintext value shared by the API instances. Use the existing Batch 2 secret containers for runtime credentials and JWT.

Load the checksum-verified image on the operator instance. Put identifiers and configuration in an operator-only env file, including `AWS_REGION`, `DB_HOST`, `DB_NAME`, `DB_SSL_CA_FILE=/app/rds-ca.pem`, and `MIGRATION_SECRET_ARN`. For a synthetic administrator, optionally add `ADMIN_SECRET_ARN` referencing a JSON object with `email` and `password`. Supply the secret values through Secrets Manager's approved console or CLI workflow.

```sh
docker run --rm --network host --env-file /opt/cloudcommerce/migrate.env \
  "cloudcommerce-backend:$RELEASE" node backend/src/aws/start.js migrate
docker run --rm --network host --env-file /opt/cloudcommerce/migrate.env \
  "cloudcommerce-backend:$RELEASE" node backend/src/aws/start.js seed
```

Run [grant-runtime.sql](../database/rds/grant-runtime.sql) as the migrator on the same private path. Test the restricted runtime role, remove the temporary provisioning permissions and retire the operator host if it was created for setup. Migrations use a DB advisory lock and execute once per release, outside ASG startup.

## SSM inspection

From the private application node, run `systemctl status cloudcommerce`, `journalctl -u cloudcommerce -n 100`, `docker ps`, and `curl --fail http://127.0.0.1:3000/ready`. Check cloud-init output under `/var/log/cloud-init-output.log` for release downloads, package installs and checksum problems. CloudWatch receives container logs. After verifying another healthy target or accepting single-instance downtime, run `sudo systemctl restart cloudcommerce` and confirm readiness again.
