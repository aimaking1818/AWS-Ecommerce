# Run CloudCommerce with Docker Compose

Install Docker Desktop on Windows, enable its WSL 2 engine, and wait for it to report that the engine is running. In PowerShell, confirm both the client and server respond.

```powershell
docker --version
docker compose version
docker info
```

From the repository root, copy `.env.example` to `.env` and open it in a local editor. Fill in `DB_PASSWORD` and a random signing secret of at least 32 characters. This PowerShell command generates a signing secret.

```powershell
$bytes = New-Object byte[] 32
$rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[Convert]::ToBase64String($bytes)
$rng.Dispose()
```

Optionally set `ADMIN_EMAIL` and a unique `ADMIN_PASSWORD` of at least 12 characters for the demonstration admin. The one-shot database job receives the seed inputs. Clear them from `.env` after seeding and recreate the job on the next start. Compose uses the `postgres` service name as the database host, even if `DB_HOST` is set to a local address for native development.

```powershell
docker compose config --quiet
docker compose up --build -d
docker compose ps -a
docker compose logs migrate
Invoke-RestMethod http://localhost:8080/health
Invoke-RestMethod http://localhost:8080/ready
```

Open `http://localhost:8080`. Set `FRONTEND_PORT` in `.env` to use another free loopback port. The application runs entirely in containers. The Windows host only needs Docker Desktop and the source checkout.

## Images and startup

```mermaid
flowchart LR
  Node["Node build stage + npm lockfile"] --> Dist["Vite dist"]
  Dist --> Nginx["Nginx final frontend image"]
  Browser["Browser :8080"] --> Nginx
  Nginx -->|"/api/*, /health, /ready"| API["Backend image · Express :3000"]
  Migration["One-shot migration and demo seed"] -->|"Successful exit before API and worker start"| API
  DB["Healthy PostgreSQL"] --> Migration
  Migration --> Worker["Same backend image · worker command"]
```

Vite needs Node during compilation. The final frontend image contains only Nginx, its configuration, and the compiled static assets. Nginx rewrites frontend routes to `index.html` and forwards API status codes and JSON separately. The backend image installs only its production npm dependencies, runs as the image's `node` user, and handles termination signals. The worker uses the image with a separate command, and the migration job has its own one-time startup command.

```mermaid
flowchart LR
  Host["Host loopback :8080"] --> NG
  subgraph Web["Compose web network"]
    NG["Frontend Nginx"]
    API["Backend :3000"]
  end
  subgraph Data["Internal Compose data network"]
    PG["PostgreSQL :5432"]
    W["Order worker"]
    M["Migrate and seed"]
  end
  NG --> API
  API --> PG
  W --> PG
  M --> PG
  PG --> V[("Named volume postgres-data")]
```

Only Nginx publishes a host port. To inspect the database, use `docker compose exec postgres psql -U cloudcommerce -d cloudcommerce` and substitute the configured user and database if changed. The local PostgreSQL bootstrap account owns the demo database. For RDS, use the separate migration and runtime roles described in the database guide.

## Stop, restart, and inspect

```powershell
docker compose logs -f
docker compose logs backend
docker compose logs order-worker
docker compose restart
docker compose down
```

A successful `migrate` container normally shows `Exited (0)`. To verify worker recovery, stop only the worker, submit an order, and start it again with `docker compose start order-worker`. The queued order stays in PostgreSQL. `docker compose down` retains the named database volume. The `-v` flag deletes the project volume and its order history. Use it only after explicitly deciding to discard or back up the data.

When changing PostgreSQL initialization settings, remember that the official image applies them to a new data directory. Changing the Compose password alone does not rotate the login stored in an existing volume. Use an authorized database password change and then update the local configuration.
