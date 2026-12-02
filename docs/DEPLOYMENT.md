# Deployment

## Zero-step GitHub / one-command deployment

When the API starts (`server/src/index.ts`), it automatically runs PostGIS setup, Drizzle migrations, role/permission seeding, and initial `PLATFORM_OWNER` creation (when `ADMIN_EMAIL` and `ADMIN_PASSWORD` are set and no owner exists yet, or when `ADMIN_SYNC=true`). Set `AUTO_MIGRATE=false` to disable automatic startup initialization.

- **Render Blueprint (`render.yaml`)**: Push to GitHub, then connect the repo in Render using **New -> Blueprint**. Render reads `render.yaml` (`sems-db`, `sems-api`, `sems-web`) and prompts only for `ADMIN_EMAIL`, `ADMIN_NAME`, and `ADMIN_PASSWORD`. Ensure the Render PostgreSQL plan supports the `postgis` extension.
- **One-command VPS / Docker / Podman (`./deploy.sh`)**: Pull or clone the repo on a Docker or Podman host and run `./deploy.sh`. It creates `.env` from `.env.example` (generating a random 64-hex `JWT_SECRET` if still set to a placeholder) and runs `docker compose up -d --build` (or `podman compose`).

## Containers
`docker-compose.yml`: PostgreSQL+PostGIS (`db`), API (`server/Dockerfile`), worker (`apps/worker/Dockerfile`), web (`apps/web/Dockerfile`), optional Redis. Set `ADMIN_EMAIL`, `ADMIN_NAME`, and `ADMIN_PASSWORD` in `.env` (or pass them to the `api` container) and run `./deploy.sh` or `docker compose up -d --build`.

## API
Node 22; install with `pnpm install --prod=false` (so `tsx` is present) and run `pnpm --filter @ewn/server start` (after `pnpm --filter @ewn/server typecheck`). Required in production: `DATABASE_URL`, strong `JWT_SECRET` (`openssl rand -hex 32`), `CORS_ORIGINS`, `PUBLIC_BASE_URL`, `STORAGE_DRIVER=local` (with persistent volume; S3 adapter not yet installed), `REALTIME_ENABLED`. Optional for first-boot owner provisioning: `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`. HTTPS behind reverse proxy. Health `/api/v1/system/health`, readiness `/api/v1/system/ready`. **Manual migrations (optional, auto-runs on boot):** `pnpm db:migrate`. **Manual bootstrap (optional, auto-runs on boot):** `pnpm db:bootstrap`. **Dev seed (non-prod only):** `pnpm db:seed`.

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
