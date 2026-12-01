# MuleTrace Production Operations

Use the [production deployment runbook](PRODUCTION_DEPLOYMENT.md) for the full
architecture, secret setup, fresh image builds, migrations, TLS, backup and
restore procedures, launch checklist, and current deployment blockers.

## Isolated Compose resources

| Resource | Name | Ports / storage |
| --- | --- | --- |
| Compose project | `muletrace` | Production-only project name |
| Frontend image/container | `muletrace/frontend:<release-tag>` / `muletrace-prod-frontend` | `127.0.0.1:8081:8080` |
| API image/container | `muletrace/backend:<release-tag>` / `muletrace-prod-api` | `127.0.0.1:18000:8000` |
| PostgreSQL | `postgres:16.16-alpine3.24` / `muletrace-prod-postgres` | `muletrace_prod_postgres_data`, no host port |
| Redis | `redis:7.4.12-alpine3.22` / `muletrace-prod-redis` | `muletrace_prod_redis_data`, no host port |
| Celery worker / Beat | `muletrace-prod-worker`, `muletrace-prod-beat` | Internal network only |
| Migration job | `muletrace-prod-migrate` | One-shot, internal network only |
| Internal network | `muletrace_prod_network` | PostgreSQL, Redis, API, worker, Beat, and migrations |
| Edge network | `muletrace_prod_edge_network` | API and frontend; enables the approved loopback host ports |
| TLS reverse proxy | Host Nginx | Public ports 80 and 443 |

The development stack remains on `muletrace-postgres`, `muletrace-redis`,
`muletrace_network`, `mule-trace_postgres_data`, and `mule-trace_redis_data`.
Production Compose mounts only `muletrace_prod_*` volumes. Normal builds and
restarts preserve them. Never use `docker compose down -v` during routine
operations.

## Safe release commands

Commands run from the repository root. Configure `.env.production` and
`.secrets/production/*` as described in the runbook. The application images
must be built fresh from the MuleTrace source:

```sh
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml config --quiet
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml build --pull --no-cache api-prod worker-prod beat-prod migrate-prod frontend-prod
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml up -d postgres-prod redis-prod
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml --profile migrations run --rm migrate-prod
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml up -d api-prod worker-prod beat-prod frontend-prod
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml ps
```

The migration is a separate release step. Review its locks and expected
duration before running it against a large database. Do not downgrade
automatically during rollback.

## Health, logs, and metrics

```sh
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml ps
docker compose --project-name muletrace --env-file .env.production -f docker-compose.prod.yml logs --tail=100 api-prod worker-prod beat-prod frontend-prod
curl --fail http://127.0.0.1:8081/health/live
curl --fail http://127.0.0.1:18000/health/live
curl --fail http://127.0.0.1:18000/health/ready
```

The frontend and API bind to loopback for host Nginx. PostgreSQL and Redis
remain on the internal network with no host ports. Readiness checks PostgreSQL
and Redis. The worker health check uses Celery ping; Beat health checks its
process. The external Nginx template denies public access to
`/health/ready`. Keep `/metrics` behind private monitoring access and provide
its token through the configured secret file. Metrics are process-local and
must be scraped from each API process.

Logs are structured and carry request IDs. Do not dump environment variables,
secret files, authorization headers, request bodies, or database connection
strings while troubleshooting. Monitor database connections, PostgreSQL and
Redis memory/disk, Redis persistence, Celery availability, job failures, host
disk space, and backup timer status.

## Backup and recovery

Use `deploy/scripts/backup-postgres.sh` and the optional daily systemd timer in
`deploy/systemd/` to create encrypted PostgreSQL archives with a SHA-256
sidecar. Configure retention and off-host replication according to the
organization's policy; the timer does not prune backups. Restore only to an
isolated test PostgreSQL instance and record schema, row-count, and application
validation. See the [backup and recovery procedure](PRODUCTION_DEPLOYMENT.md#backups-and-recovery).

## Development and CI

The development Compose file and its persistent volumes are separate. From
`backend/`, use `pytest -q`, `ruff check .`,
`python -m compileall -q app alembic run.py tests`, `alembic upgrade head`,
and `alembic check`. Frontend checks run from `frontend/` with
`npm test -- --reporter=dot`, `npm run build`, and `npm audit --audit-level=high`.
GitHub CI also validates the production Compose configuration and builds fresh
backend and frontend images. The manual release workflow produces a
commit-traceable source bundle after a protected `release` environment gate;
it does not deploy or publish images.
