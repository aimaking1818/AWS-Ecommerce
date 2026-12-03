# RDS and S3

```mermaid
flowchart LR
  App["Phase 7 private EC2"]
  Lambda["Future VPC Lambda"]
  subgraph PrivateDB["RDS subnet group spans both private DB subnets"]
    A["DB subnet 1"]
    B["DB subnet 2"]
    RDS["Single-AZ PostgreSQL 17 primary in one subnet"]
  end
  App -->|"TLS :5432 via DB SG"| RDS
  Lambda -->|"TLS :5432 via DB SG"| RDS
  A --- RDS
  B -.->|"Placement option, not a running standby"| RDS
```

The optional RDS module defines an encrypted PostgreSQL 17 `db.t4g.micro`, 20 GiB gp3 by default, and three days of automated backup retention. The instance is private on port 5432 and has a database subnet group across two AZs. Single-AZ runs one primary. Multi-AZ would add standby capacity and managed failover at additional cost. Major upgrades and immediate maintenance changes are disabled by default. Backup and maintenance windows are expressed in UTC. Deletion protection is on, a final snapshot is required, and automated backups are retained on deletion. Choose a new final snapshot suffix if a prior snapshot already uses the name.

## Controlled database bootstrap in Phase 7

Use an authorized client on a private EC2 instance via Systems Manager or another approved private path. Confirm DNS, port 5432, the security groups, and the AWS RDS certificate bundle first. The master secret is managed by RDS and is for bootstrap only. The API role should have no access to it.

1. Connect to the dedicated `cloudcommerce` database as the RDS master with certificate and hostname validation. Run `database/rds/bootstrap-roles.sql` once. Assign passwords through an interactive `psql` password prompt such as `\password cc_migrator` and `\password cc_runtime`. Use protected secret-handling procedures and avoid pasting the passwords into shell command arguments.
2. Connect as `cc_migrator`. Run `npm run db:migrate` once from the approved private host, then run `database/rds/grant-runtime.sql` as the migrator. If this is a demo database, run `npm run db:seed` separately with approved demo inputs.
3. Configure the API to use `cc_runtime`. Set `DB_HOST` to the Terraform hostname output, `DB_PORT=5432`, and `DB_SSL_CA_FILE` to the trusted AWS RDS CA bundle. Node's `pg` client verifies the certificate and hostname using that bundle. Use the RDS DNS name for verification. The runtime role can access application tables and sequences without owning the schema.
4. Verify `/ready` and run a synthetic order through the approved deployment. Review grants on later schema changes. Keep the migration credentials out of the EC2 application role.

This bootstrap was exercised on local PostgreSQL with separate migration and runtime logins. Private AWS connectivity and RDS certificate validation await Phase 7. For a connectivity problem, check DNS resolution from inside the VPC, PostgreSQL TLS trust, the subnet/security groups, and the actual database role before changing a security rule. [AWS RDS TLS certificates](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/UsingWithRDS.SSL.html)

## Private object storage

```mermaid
flowchart LR
  Build["Local Vite build"] -.-> Frontend["Private frontend bucket"]
  Images["Local product images"] -.-> Assets["Private asset bucket"]
  Package["Local release archive"] -.-> Artifacts["Private versioned artifact bucket"]
  Frontend -.->|"Future OAC"| CF["Future CloudFront"]
  Assets -.->|"Future OAC"| CF
  Artifacts -.->|"releases/* read via IAM"| EC2["Future EC2 via S3 gateway endpoint"]
```

All buckets use owner-enforced ownership, complete Block Public Access, SSE-S3, versioning, and a TLS-only bucket policy. The artifact lifecycle expires noncurrent versions older than 30 days after preserving the three newest noncurrent versions, and aborts incomplete uploads after seven days. Current versions remain billable. Future CloudFront OAC will grant scoped access to the frontend and asset buckets. There is no website endpoint. With a 403, check the exact bucket/prefix, role permission, bucket policy, and endpoint route before changing access controls.

The frontend build is available locally in `frontend/dist`. `artifacts/backend-local.tar.gz` contains runtime source, npm manifests and lockfile, SQL, and the reusable processor. It excludes credentials, installed packages, and the local worker entrypoint. Rebuild and package with these PowerShell commands.

```powershell
npm run build
New-Item -ItemType Directory -Force artifacts | Out-Null
tar -czf artifacts/backend-local.tar.gz package.json package-lock.json backend/package.json backend/src frontend/package.json database scripts/db.js shared
Get-FileHash artifacts/backend-local.tar.gz -Algorithm SHA256
```

A later deployment will publish a versioned archive under `releases/` and install backend dependencies with `npm ci --omit=dev --workspace @cloudcommerce/backend`. No AWS artifact uploads have been performed.
