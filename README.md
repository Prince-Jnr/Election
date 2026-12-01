# SEMS

National Electoral Monitoring, Intelligence and Live Results Platform.

> **Monitored vs Official.** Monitored results are distinct from official electoral declarations; unreported polling units are never counted as zero. See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).

## Visual identity
Royal blue `#155EEF`, white `#FFFFFF`, midnight navy `#06142F`. Hybrid appearance: **dark administration**, **light public portal**, **field-friendly mobile**. Shared design tokens in `packages/ui-tokens`. No blockchain.

## Architecture
Unified multi-platform application on **one shared backend + one authoritative PostgreSQL (+ PostGIS) database**. pnpm monorepo.

```
apps/
  web/      Next.js 16 App Router · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · MapLibre · ECharts
  mobile/   React Native · Expo SDK 58 · Expo Router · TypeScript · native Android + native iOS
  worker/   background jobs · transactional outbox drain · aggregation
server/     shared versioned REST API /api/v1 · Express · Drizzle ORM · JWT + sessions · RBAC + geo scope · WebSockets
packages/
  contracts/      shared TypeScript types + Zod schemas · API envelope
  validation/     shared validation
  domain/         shared business logic (result arithmetic, state machine, formatting)
  permissions/    roles · permissions matrix · geographic authorization
  api-client/     typed client used by web + Android + iOS
  ui-tokens/      design tokens
  config/         env parsing
drizzle/    generated PostgreSQL migrations (PostGIS)
docs/       architecture · API · security · offline · mobile · deployment · testing · ...
docker-compose.yml
```

See **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## Requirements
- Node.js ≥ 22, pnpm ≥ 9
- PostgreSQL ≥ 15 with PostGIS (dev: local cluster or Docker)
- For Android builds: JDK 17 + Android SDK (or EAS Build cloud)
- For iOS builds: macOS + Xcode + CocoaPods (or EAS Build cloud; simulator instructions in docs)

## Quick start (local)
```bash
pnpm install

# 1. database
docker compose up -d db                 # OR use a local PostgreSQL+PostGIS
cp .env.example .env                    # set DATABASE_URL

# 2. migrate + bootstrap roles/permissions and initial Platform Owner (clean database, no fake data)
pnpm db:migrate
ADMIN_EMAIL=admin@yourdomain.org ADMIN_PASSWORD='YourStrongPassword!' pnpm db:bootstrap

# Optional (dev only): populate sample data
# pnpm db:seed

# 3. shared backend  (http://localhost:4000/api/v1)
pnpm server:dev

# 4. worker (outbox + aggregation)   [optional]
pnpm --filter @ewn/worker dev

# 5. web public portal + administration  (http://localhost:3000)
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000 pnpm web:dev

# 6. native mobile (Expo)
pnpm mobile:start                       # scan QR / press a (Android) / i (iOS)
```

## Adding your own data
After running `pnpm db:bootstrap` and signing in at `/auth`:
1. **Geography (`/admin/geography`)**: Add States, LGAs, Wards, and Polling Units manually or bulk-import via CSV (`code,name,...`).
2. **Parties & Candidates (`/admin/parties`, `/admin/candidates`)**: Create political parties (with colours/abbreviations) and candidates.
3. **Elections (`/admin/elections`)**: Create elections, set dates and status (`DRAFT` → `PREPARATION` → `SCHEDULED` → `ACTIVE`).
4. **Observers & Assignments (`/admin/observers`, `/admin/assignments`)**: Register or bulk-import observers, activate accounts, and assign them to polling units.
5. **Verification & Publication (`/admin/verification`)**: Review submitted results, inspect arithmetic checks and evidence, approve, and publish to the public portal.

> For development-only sample data, `pnpm db:seed` creates dev accounts (`owner@demo.ewn.ng` / `DemoPass123!`). Never run `db:seed` in production.

## Core guarantees
- **Result integrity:** submitted figures are never silently modified; non-destructive arithmetic validation; immutable version history; corrections create new versions; published results never silently overwritten.
- **Missing ≠ zero:** unreported polling units are not counted as zero votes; coverage reported separately.
- **Human verification:** automated checks → review queue → human approve/reject/flag/escalate/correct → publication; every decision audited.
- **Allegations ≠ facts:** incidents are labelled allegation vs verified; never auto-published.
- **Offline-first mobile:** Expo SQLite local DB; local drafts; persistent submission queue; unique client-generated IDs; server-enforced idempotency; foreground sync; never marked synchronized before server acknowledgement; conflict handling; sync history; survives restarts. Background sync is best-effort subject to OS limits — no promise of uninterrupted background synchronization.
- **Security:** scrypt password hashing; JWT access + rotated refresh; secure sessions; session/device revocation; RBAC + geographic authorization server-side; login throttling + lockout; rate limiting; secure headers; XSS/SQLi safe; private evidence storage + short-lived signed URLs; access logs; audit trail; no shared admins; no unaudited privilege escalation. MFA support for privileged users. Mobile: Expo SecureStore (Keychain/Keystore); biometric unlock supplements (never replaces) server authorization.
- **Realtime:** WebSockets + polling fallback; reconnect; transactional outbox; public channels carry only approved info; clients re-fetch authoritative data after reconnect.

## Native mobile
See **[docs/MOBILE_BUILD.md](docs/MOBILE_BUILD.md)**, **[docs/ANDROID_RELEASE.md](docs/ANDROID_RELEASE.md)**, **[docs/IOS_RELEASE.md](docs/IOS_RELEASE.md)**, **[docs/OFFLINE_ARCHITECTURE.md](docs/OFFLINE_ARCHITECTURE.md)**.
Native projects are generated with `expo prebuild` (`apps/mobile/android`, `apps/mobile/ios`). **An APK/AAB or iOS binary is only produced by an actual build; see docs for exact commands and requirements.**

## API
Versioned `/api/v1`. Standard envelope `{ ok, data } | { ok:false, error }`. See **[docs/API.md](docs/API.md)**. Typed client `@ewn/api-client`.

## Testing
```bash
pnpm test            # unit + integration (Vitest); E2E DB test requires DATABASE_URL
pnpm --filter @ewn/web build
pnpm --filter @ewn/mobile typecheck
```
See **[docs/TESTING.md](docs/TESTING.md)**.

## Docs index
Architecture · Installation · Environment · Database · API · Permissions matrix · Offline architecture · Mobile build · Android release · iOS release · Deployment · Security · Backup & recovery · Testing · Known limitations · Threat model.
