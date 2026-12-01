# Deployment

## Containers
`docker-compose.yml`: PostgreSQL+PostGIS, API (`server`), worker, web, optional Redis. Build images; run migrations; seed non-prod.

## API
Node 22; `pnpm --filter @ewn/server build && start`. Env: `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGINS`, `STORAGE_*`, `S3_*`, `REALTIME_ENABLED`. HTTPS. Run behind reverse proxy. Health `/api/v1/system/health`, readiness `/api/v1/system/ready`. **Migrations:** `pnpm db:migrate`. **Seeds (non-prod):** `pnpm db:seed`.

## Worker
`pnpm --filter @ewn/worker build && start`. Drains outbox; horizontal scaling safe (`SKIP LOCKED`).

## Web
`pnpm --filter @ewn/web build && start`. `NEXT_PUBLIC_API_BASE_URL`. Node 22. Static + dynamic.

## Mobile
EAS Build/Submit or native. `EXPO_PUBLIC_API_BASE_URL`. Native push keys. See mobile docs.

## Managed options
Managed PostgreSQL+PostGIS, S3, Redis, managed realtime. Environment-specific config; no secrets in repo.
