# MuleTrace Production Deployment

This is the provider-neutral production runbook for the existing Docker Compose
deployment. It does not create cloud resources or publish images. Production
launch is not verified until the commands and health checks below have run on
the selected host.

## Architecture

```mermaid
flowchart LR
    Browser -->|HTTPS 443| Proxy[Host Nginx]
    Proxy -->|/ static assets: 127.0.0.1:8081| Frontend[Frontend Nginx container on 8080]
    Proxy -->|/api and live check: 127.0.0.1:18000| API[FastAPI container]
    Proxy -.->|readiness restricted to loopback| API
    API --> PostgreSQL[(PostgreSQL 16)]
    API --> Redis[(Redis 7)]
    Worker[Celery worker] --> PostgreSQL
    Worker --> Redis
    Beat[Celery Beat] --> Redis
    Migrate[One-shot Alembic migration] --> PostgreSQL
```

One host Nginx process terminates TLS and routes the browser's same-origin
requests. The React SPA is served by a small, unprivileged Nginx container;
`/api/` is proxied to FastAPI. Nginx applies SPA fallback for client routes.
PostgreSQL, Redis, API, worker, and Beat are not published to public interfaces.
Only the frontend (`127.0.0.1:8081` to container port 8080) and API
(`127.0.0.1:18000` to container port 8000) have loopback host bindings so host
Nginx can reach them. They attach to a separate edge bridge because Docker
does not publish ports from the internal-only network. Port 8081 avoids the
separate Outbox application on host port 8080. PostgreSQL and Redis use
separate production volumes, never the development volumes.

| Service | Image | Container | Host port / storage |
| --- | --- | --- | --- |
| Frontend | `muletrace/frontend:<tag>` built from `frontend/Dockerfile` | `muletrace-prod-frontend` | `127.0.0.1:8081` → container port 8080 |
| API | `muletrace/backend:<tag>` built from `backend/Dockerfile` | `muletrace-prod-api` | `127.0.0.1:18000` → container port 8000 |
| PostgreSQL | `postgres:16.16-alpine3.24` | `muletrace-prod-postgres` | `muletrace_prod_postgres_data`, no host port |
| Redis | `redis:7.4.12-alpine3.22` | `muletrace-prod-redis` | `muletrace_prod_redis_data`, no host port |
| Celery worker | `muletrace/backend:<tag>` | `muletrace-prod-worker` | Internal network only |
| Celery Beat | `muletrace/backend:<tag>` | `muletrace-prod-beat` | Internal network only |
| Migration job | `muletrace/backend:<tag>` | `muletrace-prod-migrate` | One-shot, internal network only |
| Internal Compose network | — | `muletrace_prod_network` | PostgreSQL, Redis, API, worker, Beat, migration |
| Edge Compose network | — | `muletrace_prod_edge_network` | API and frontend host-loopback publication |

The Compose project is `muletrace`. Host Nginx listens on ports 80 and 443.
Keep both host-published application ports bound to `127.0.0.1`; do not publish
PostgreSQL or Redis.

## Prerequisites and release protection

- A supported Linux host with Docker Engine and the Docker Compose v2 plugin.
- Python 3.12 is used in the backend image; the frontend build uses Node 24.
- A DNS name, host Nginx, and a TLS certificate issued for the name. The
  repository uses `muletrace.example.com` placeholders only.
- Adequate host memory and disk for PostgreSQL, analysis jobs, and backups.
- A separately protected backup location and an approved `age` recipient.
- A release tag that uniquely identifies the source commit. Never retag an
  image after deployment.

GitHub Actions runs CI on pushes and pull requests. The manual
`.github/workflows/release-package.yml` workflow is gated by the GitHub
`release` environment and produces a source deployment bundle after fresh
backend and frontend image builds. Configure required reviewers and branch
rules for that environment in GitHub repository settings before using it.
The workflow creates an artifact only; it does not push images or deploy.

No cloud provider, production hostname, or deployment credentials are selected
in this repository. Select the host/provider and establish its access controls,
firewall, DNS, certificate renewal, monitoring, and backup destination before
launch.

## Configuration and secrets

Copy the template and edit only non-secret production settings:

```sh
cp .env.production.example .env.production
mkdir -m 700 -p .secrets/production
```

Create four independent values using your organization's secret-generation
tool. Each database/cache password must have at least 24 varied characters,
the JWT key at least 48 varied characters, and the metrics token at least 32.
For example, on a host with OpenSSL:

```sh
umask 077
openssl rand -base64 48 > .secrets/production/postgres_password
openssl rand -base64 48 > .secrets/production/redis_password
openssl rand -base64 64 > .secrets/production/jwt_secret_key
openssl rand -base64 48 > .secrets/production/metrics_token
chmod 600 .secrets/production/*
```

Review the generated values locally without printing them into a terminal log.
Use different values for each environment. The template references secret
files only; it contains no credentials. `.secrets/` and `.env.production` are
ignored by Git. Keep a protected copy of the secret material separately from
database backups so recovery is possible.

Replace all example hostnames in `.env.production` and
`deploy/nginx/muletrace.conf.template` with the selected DNS name. For the
same-origin layout, set `TRUSTED_HOSTS` and `HEALTHCHECK_HOST` to that hostname,
`CORS_ORIGINS` to its HTTPS origin, and leave `VITE_API_BASE_URL=/`. If the
proxy is on the same host, `PROXY_HEADERS_ENABLED=True` and
`FORWARDED_ALLOW_IPS=127.0.0.1` trust only that local proxy. Keep
`DEBUG=False`, `LOG_LEVEL=INFO`, and metrics token protected.

The compromised local development PostgreSQL password was rotated on
2026-11-24 after a DPAPI CurrentUser backup was created. The backup was
restored successfully in an isolated, network-disabled, temporary PostgreSQL
instance; its schema, row counts, and Alembic revision matched the source. The
new application credential authenticated and the previous credential was
rejected. This same-profile workstation backup is not an off-host production
recovery plan. Do not reuse development credentials in production; create
unique production secrets and configure a separate protected backup destination.

The production template currently uses PostgreSQL `DATABASE_SSLMODE=disable`
only for traffic inside the private Compose bridge. If using an external
database, require certificate-verified TLS and supply its CA configuration
through the provider's supported secure mechanism.

## Build and start

Run from the repository root. `config --quiet` validates Compose interpolation;
it does not prove the services can start. Build fresh images from the checked
out source using an immutable tag:

```sh
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml config --quiet
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml build --pull --no-cache api-prod worker-prod beat-prod migrate-prod frontend-prod
```

Start PostgreSQL and Redis and wait for both to be healthy:

```sh
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml up -d postgres-prod redis-prod
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml ps
```

Run the additive migration as an explicit release step. Then start the API,
worker, Beat, and frontend:

```sh
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml --profile migrations run --rm migrate-prod
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml up -d api-prod worker-prod beat-prod frontend-prod
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml ps
```

Check service health and local endpoints without displaying environment
variables or secret files:

```sh
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml ps
curl --fail http://127.0.0.1:8081/health/live
curl --fail http://127.0.0.1:18000/health/live
curl --fail http://127.0.0.1:18000/health/ready
```

The API readiness endpoint checks PostgreSQL and Redis and returns dependency
details only as a generic status. Keep it private at the reverse proxy. The
frontend and API health checks run inside their containers; worker health uses
Celery ping, and Beat checks its scheduler process. Inspect logs with
`docker compose ... logs --tail=100 api-prod worker-prod beat-prod frontend-prod`
without using `--env` or printing secret files.

Compose assigns production storage names `muletrace_prod_postgres_data` and
`muletrace_prod_redis_data`. Routine image builds and `up -d` retain these
volumes. Do not run `docker compose down -v`, `docker volume rm`, or commands
that point at the development Compose file during production maintenance.
Before any planned host migration, take and verify an encrypted backup.

The default resource budgets are 2 GiB for PostgreSQL, 512 MiB for Redis with
384 MiB Redis `maxmemory` and `noeviction`, 2 GiB for the API, 4 GiB for the
worker, and 512 MiB each for Beat and the frontend. These are starting limits,
not capacity-tested sizing. Adjust `POSTGRES_MEMORY_LIMIT`,
`REDIS_MEMORY_LIMIT`, `REDIS_MAXMEMORY`, and application `mem_limit` values for
the host, while leaving headroom for the OS, Docker, and backups. Pool defaults
are five connections plus two overflow per process; calculate the total across
API and Celery processes against the database's connection limit.

## Nginx and HTTPS

Install the host proxy template after setting the domain and certificate paths:

```sh
sudo cp deploy/nginx/muletrace.conf.template /etc/nginx/sites-available/muletrace
sudo ln -s /etc/nginx/sites-available/muletrace /etc/nginx/sites-enabled/muletrace
sudo nginx -t
sudo systemctl reload nginx
```

Provision and renew certificates using the selected host's approved ACME or
certificate-management process before enabling the TLS server. The template
redirects HTTP to HTTPS, sets forwarded headers, limits uploads to 12 MiB,
proxies `/api/` and the public liveness check to the API, denies public access
to `/health/ready`, and routes the SPA to the frontend container. Confirm the
chosen domain and the actual proxy source IP before enabling forwarded-header
trust. Only add WebSocket proxying if a future feature requires it.

Verify from the host and an external network:

```sh
curl --fail https://muletrace.example.com/health/live
curl --fail https://muletrace.example.com/
```

The external readiness request should be denied. Test it from loopback on the
host if the operator needs a readiness check through Nginx.

## Backups and recovery

The backup script at `deploy/scripts/backup-postgres.sh` makes a PostgreSQL
custom-format dump, validates its archive table, encrypts it with `age`, writes
a SHA-256 sidecar, and refuses to overwrite a same-name backup. It needs Docker,
`age`, `sha256sum`, and the variables `MULETRACE_BACKUP_DIR`,
`MULETRACE_ENV_FILE`, and `MULETRACE_BACKUP_AGE_RECIPIENT`. It never writes an
unencrypted archive into the final backup directory. The temporary plaintext
file is removed by a trap; use encrypted host storage because temporary data
may still be recoverable from the underlying filesystem.

For daily Linux backups, install the systemd service and timer from
`deploy/systemd/`. Create the protected backup directory before enabling the
unit, and create `/etc/muletrace/backup.env` owned by the backup operator with
mode `0600`. It should contain only paths and the public `age` recipient, for
example:

```ini
MULETRACE_BACKUP_DIR=/var/backups/muletrace
MULETRACE_ENV_FILE=/opt/muletrace/.env.production
MULETRACE_BACKUP_AGE_RECIPIENT=age1replace_with_approved_public_recipient
```

Then install and enable the timer:

```sh
sudo install -d -o muletrace -g muletrace -m 700 /var/backups/muletrace
sudo install -o root -g root -m 644 deploy/systemd/muletrace-backup.service /etc/systemd/system/
sudo install -o root -g root -m 644 deploy/systemd/muletrace-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now muletrace-backup.timer
systemctl list-timers muletrace-backup.timer
```

The service runs as the dedicated `muletrace` user in the `docker` group so it
can execute Compose. Membership in the Docker group grants broad host control;
use a dedicated host and restrict access to that account. Store the `age`
private identity outside the host and backups. Establish the organization's
backup retention period and off-host replication destination before launch;
the timer intentionally does not delete old backups automatically.

Check the backup and sidecar:

```sh
sha256sum --check /var/backups/muletrace/muletrace-YYYYMMDDTHHMMSSZ.dump.age.sha256
age --decrypt --identity /secure/off-host/backup-identity.txt --output /secure/restore-test/muletrace.dump /var/backups/muletrace/muletrace-YYYYMMDDTHHMMSSZ.dump.age
pg_restore --list /secure/restore-test/muletrace.dump
```

Perform restore drills on a separate isolated PostgreSQL instance or disposable
test host, never against the production database or development volumes. After
decryption and archive inspection, restore to a newly created empty test
database with:

```sh
pg_restore --no-owner --no-privileges --exit-on-error --dbname "$RESTORE_TEST_DATABASE_URL" /secure/restore-test/muletrace.dump
```

Run migration-state checks, verify representative schema and row counts, and
exercise a readiness check against that test deployment. Record the backup
checksum, restore duration, validation results, and recovery point. A successful
backup command alone is not proof of recoverability. The development DPAPI
backup was restored and validated on 2026-11-24. The empty production-rehearsal
pre-migration archive was inspected but has not had a separate restore drill;
neither archive is an off-host production recovery plan.

## Monitoring and troubleshooting

- Alert on API liveness/readiness failures, elevated 5xx/429s, database pool
  exhaustion, PostgreSQL and Redis disk/memory pressure, worker health, failed
  analysis jobs, host disk exhaustion, and missed backup timers.
- Scrape `/metrics` only from a private monitoring path and send the required
  metrics token through the approved secret manager. Metrics are
  process-local; scrape each API process.
- Review JSON service logs with request correlation IDs. Avoid logging request
  bodies, authorization headers, environment dumps, or SQL parameters.
- Check Compose health with `docker compose ... ps` and inspect a bounded log
  tail. Verify the latest backup checksum and periodically complete a restore
  drill.
- If readiness fails, check PostgreSQL and Redis container health first, then
  API logs and connection-pool saturation. Do not expose connection strings or
  secret files in issue reports.
- Redis is the Celery broker and rate-limit store. Keep its password enabled,
  persistence volume attached, and memory policy at `noeviction`; alert before
  the memory limit is reached.

## Rollback and migration limits

1. Stop rollout if health checks fail; retain the current volumes and logs.
2. Restore the previous immutable backend and frontend image tag using the
   exact source release bundle.
3. Run the previous application only if it is compatible with the current
   schema. Alembic downgrade is not an automatic rollback strategy.
4. If the schema is incompatible, recover into an isolated database first,
   validate it, and use the organization's approved recovery plan. Do not
   overwrite the live data volume during an untested rollback.

Migrations are additive and run as an explicit one-shot service. Take a
verified pre-release backup before a schema change. Review each migration's
locking and data-volume impact before production use. Application image
rollback and database rollback are different operations.

## Launch checklist and current limits

- [ ] Choose production host/provider and configure firewall, DNS, monitoring,
      host hardening, and certificate renewal.
- [ ] Rotate development database credentials and verify the rotation;
      generate separate production passwords and signing keys.
- [ ] Replace every example hostname, configure `.env.production`, and review
      the reverse-proxy trust boundary.
- [ ] Configure protected GitHub `release` environment reviewers and branch
      protection; build and inspect a commit-traceable package.
- [ ] Run Compose config validation and fresh image builds on the release
      source; verify the Compose volume names before startup.
- [ ] Start services, run Alembic migration, verify all service health, frontend
      SPA routes, authenticated API calls, and external HTTPS.
- [ ] Enable encrypted off-host backups and complete an isolated restore drill.
- [ ] Confirm database connection, memory, disk, and backup retention budgets.

The 2026-11-24 local Phase 19 rehearsal used fresh MuleTrace backend and
frontend images with isolated `muletrace_prod_*` database volumes. PostgreSQL,
Redis, API, Celery worker, Beat, and frontend health checks passed; the database
is at Alembic head `e7f192c4a60d` with no detected schema drift. The rehearsal
frontend is bound to `127.0.0.1:8081` and the API to `127.0.0.1:18000`; port
8080 remains assigned to the separate Outbox application. The development
backup restore drill validated all 23 public tables, their row counts, and the
source Alembic revision in an isolated network-disabled PostgreSQL instance.

This is a loopback-only rehearsal, not a public production launch. A real
hostname and certificate, a protected off-host backup/restore plan, production
monitoring, and explicit public-deployment approval are still required before
internet exposure. No unrelated Docker resources or existing database volumes
were removed or recreated.
