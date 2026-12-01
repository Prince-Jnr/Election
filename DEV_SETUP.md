# SEMS — Web Development Setup & Project Categorization

## Folder Categorization

```
Election/
├── server/                 # BACKEND — Express API (/api/v1), Drizzle ORM, Auth, RBAC, WebSockets
│   ├── src/
│   │   ├── db/             # PostgreSQL + PostGIS schema
│   │   ├── modules/        # REST routers (auth, elections, geography, observers, results, admin, public)
│   │   ├── services/       # Business logic & transactional writes
│   │   ├── realtime/       # WebSocket hub
│   │   └── lib/            # Security, JWT, audit, errors, storage
│   └── scripts/            # migrate.ts, bootstrap.ts (clean setup), seed.ts (optional dev)
│
├── apps/
│   ├── web/                # FRONTEND (Web) — Next.js 16 App Router + Tailwind + shadcn/ui
│   │   ├── app/            # Public pages (/), Auth (/auth), Observer (/observer), Admin (/admin/*)
│   │   ├── components/     # UI primitives, public header/footer, admin shell, MapLibre map
│   │   ├── lib/            # API fetch & mutation helpers (api.ts, admin-api.ts)
│   │   └── public/         # Static assets & MapLibre worker (maplibre-gl-worker.mjs)
│   ├── worker/             # BACKGROUND WORKER — Outbox drain & aggregation
│   └── mobile/             # MOBILE — Native Android & iOS (Expo SDK 58 + SQLite offline)
│
├── packages/               # SHARED PACKAGES (used by both Backend & Frontend)
│   ├── contracts/          # Zod schemas & shared API types
│   ├── validation/         # Shared form & CSV validation
│   ├── domain/             # Shared arithmetic & result state machine
│   ├── permissions/        # RBAC role matrix & geographic scope helpers
│   ├── api-client/         # Typed HTTP client
│   ├── ui-tokens/          # Brand colors & design tokens
│   └── config/             # Environment loader (reads root .env automatically)
│
└── drizzle/                # PostgreSQL + PostGIS SQL migrations
```

## Quick Commands

### 1. Database (one-time)
```fish
# Start PostgreSQL + PostGIS (Podman)
podman start ewn-db
# (First time only: podman run -d --name ewn-db -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=election_watch -p 5432:5432 -v ewn-pgdata:/var/lib/postgresql/data docker.io/postgis/postgis:16-3.4)

pnpm db:migrate
env ADMIN_EMAIL="you@yourdomain.org" ADMIN_NAME="Your Name" ADMIN_PASSWORD="YourPassword123!" pnpm db:bootstrap
```

### 2. Run Backend + Frontend
Run **both** in one terminal:
```fish
pnpm dev:web
```
Or run separately:
```fish
pnpm backend:dev    # API on http://localhost:4000
pnpm frontend:dev   # Web on http://localhost:3000 (or 3001 if 3000 is busy)
```

### 3. Quality Checks (Zero-Error Verification)
```fish
pnpm backend:typecheck
pnpm backend:test
pnpm frontend:typecheck
pnpm frontend:lint
pnpm frontend:build
```
