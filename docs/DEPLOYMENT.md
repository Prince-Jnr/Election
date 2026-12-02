# Deployment

## Containers
`docker-compose.yml`: PostgreSQL+PostGIS (`db`), API (`server/Dockerfile`), worker (`apps/worker/Dockerfile`), web (`apps/web/Dockerfile`), optional Redis. Build images; run `pnpm db:migrate` and `ADMIN_EMAIL=... ADMIN_PASSWORD=... pnpm db:bootstrap`.

## API
Node 22; install with `pnpm install --prod=false` (so `tsx` is present) and run `pnpm --filter @ewn/server start` (after `pnpm --filter @ewn/server typecheck`). Required in production: `DATABASE_URL`, strong `JWT_SECRET` (`openssl rand -hex 32`), `CORS_ORIGINS`, `PUBLIC_BASE_URL`, `STORAGE_DRIVER=local` (with persistent volume; S3 adapter not yet installed), `REALTIME_ENABLED`. HTTPS behind reverse proxy. Health `/api/v1/system/health`, readiness `/api/v1/system/ready`. **Migrations:** `pnpm db:migrate`. **Bootstrap:** `pnpm db:bootstrap`. **Dev seed (non-prod only):** `pnpm db:seed`.

## Worker
`pnpm --filter @ewn/worker build && start`. Drains outbox; horizontal scaling safe (`SKIP LOCKED`).

## Web
`pnpm --filter @ewn/web build && start`. Set `NEXT_PUBLIC_API_BASE_URL` (browser API URL) and optionally `API_INTERNAL_URL` (container/private SSR URL). Node 22. Static + dynamic.

### Vercel
This is a pnpm monorepo, and Next.js is declared in `apps/web/package.json`. In the Vercel project settings, set **Root Directory** to `apps/web` and use the **Next.js** framework preset. Keep the pnpm lockfile at the repository root and allow the build to access files outside the root directory so the app can resolve its shared `@ewn/*` workspace packages. Leave the install and build commands at their detected defaults unless you have a reason to override them.

Set `NEXT_PUBLIC_API_BASE_URL` in the Vercel project's environment variables to the deployed API's public base URL. The API server must be deployed separately.

## Mobile
EAS Build/Submit or native. `EXPO_PUBLIC_API_BASE_URL`. Native push keys. See mobile docs.

## Managed options
Managed PostgreSQL+PostGIS, S3, Redis, managed realtime. Environment-specific config; no secrets in repo.
