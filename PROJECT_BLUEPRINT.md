# SEMS / Election Watch Nigeria — Complete Project Blueprint

> **What this document is.** A from-scratch dossier of this codebase. It records *everything* a person
> needs to understand, rebuild, or clone a project like **SEMS** (a national electoral-monitoring,
> verification and live-results platform): what it is, why it is built this way, the exact stack,
> the full folder/file map, the complete database schema, every API endpoint, the permission model,
> the result-verification workflow, the offline-sync protocol, the realtime system, the web app, the
> native mobile apps, the background worker, security, deployment, testing, environment variables,
> design system, known limitations, and an ordered "how to rebuild it" plan.
>
> Facts below were read directly from the source tree (not just its docs). Where the project's own
> docs claim something and the code does something slightly different, that discrepancy is called out
> explicitly in the **"Docs vs. code"** notes. Nothing here is invented; everything simulated inside
> the app itself is labelled as such in-app.

---

## 0. TL;DR — one-paragraph summary

**SEMS** (package name `election-watch-nigeria`, workspace scope `@ewn`, server `@ewn/server`,
service name `sems-api`, banner "Sandlip Electoral Monitoring System", marketed as **"SEMS — National
Electoral Monitoring, Intelligence and Live Results Platform"**) is a **pnpm monorepo** containing
**one shared TypeScript backend** (Express 4 + **Drizzle ORM** + **PostgreSQL 15+/16 + PostGIS**,
JWT + DB sessions, RBAC + geographic scoping, WebSockets, transactional outbox, rate limiting,
audit trail, private evidence storage, **versioned REST API at `/api/v1`**) and **three clients**:
a **Next.js 16 / React 19 web app** (public transparent portal + dark admin command center + observer
portal + auth, Tailwind v4 + shadcn/ui + MapLibre maps + ECharts dependency), a **native
Android + iOS app** (**Expo SDK 58 / React Native 0.88 / Expo Router**, **offline-first with Expo
SQLite**, secure token storage, camera, biometric, push, persistent idempotent sync queue), and a
**background worker** (drains the `outbox_events` table `FOR UPDATE SKIP LOCKED`, triggers
aggregation, marks events processed, horizontally scalable). Shared **TypeScript packages**
(`@ewn/contracts`, `@ewn/validation`, `@ewn/domain`, `@ewn/permissions`, `@ewn/api-client`,
`@ewn/ui-tokens`, `@ewn/config`) keep types, Zod schemas, arithmetic/result-state-machine logic,
the 9-role permission matrix + geographic-authorization algorithm, a typed HTTP client, design
tokens and env parsing **identical across web, mobile, and server**. The domain is **electoral
monitoring for Nigeria** (36 states + FCT; Country→State→LGA→Ward→Polling-Unit→Constituency;
INEC-style presidential/legislative/local elections; observers; political parties; candidates;
**result sheets**; **incidents**; **evidence**; **notifications**). The platform's defining
guarantees are about **data integrity and honesty**: submitted figures are *never silently
modified*; arithmetic is validated *non-destructively*; results are *immutable-versioned*;
**human verification precedes publication**; publication is *separate and audited* and *never
silently overwrites*; **"missing ≠ zero"** (unreported polling units are not counted as zero and
coverage is reported separately); **monitored ≠ official**; **allegations ≠ verified facts**
(incidents are *never* auto-published); **evidence is private** (publication of a result ≠
publication of evidence); **everything sensitive is audited**; mobile sync is **idempotent**
(unique client-generated UUIDs; server-enforced `clientId` idempotency; replays return
`duplicate=true` and are not re-applied; *never marked synchronized before server acknowledgement*;
originals preserved; conflicts surface; failed items retryable). It is explicitly a
**"presentation-ready demonstration build with production-oriented architecture"**, **not certified
for national deployment**, all seed data is **simulated and labelled**, no official boundaries are
invented, no external integrations are fabricated, and no independent security audit is claimed.

---

## 1. What the project is, and who it is for

### 1.1 Purpose
SEMS lets **election observers** (field monitors), **coordinators** (national/state/LGA),
**verification officers**, **analysts**, and **platform administrators** collect, verify, and
publish election data in one trustworthy pipeline, while exposing **only safe, published
information** to the **public**. It targets the full electoral-monitoring cycle:

```
field observation / result capture  →  automated arithmetic check  →  human verification
→  publication (separate, audited)  →  live public results + realtime + analytics
```

It is built for **Nigeria** specifically (Nigerian phone normalization `+234`, `en-NG` locale,
`Africa/Lagos` timezone default, the 36 states + Federal Capital Territory, Nigerian party names in
the demo seed such as APC/PDP/LP/NNPP/APGA/SDP/Accord/ADC, `INEC` referenced as the official body
it does *not* replace, app id `ng.ewn.electionwatch`, package scope `@ewn` = Election Watch
Nigeria) **but the schema is country-agnostic** — any country's geography can be imported.

### 1.2 Names & branding
- **Product name: SEMS.** Headline "National Electoral Monitoring, Intelligence and Live Results
  Platform." Mobile `name`/`slug`: `SEMS`/`sems`. App display title `SEMS`. Footer "© SEMS".
- Server banner says "SEMS (Sandlip Electoral Monitoring System)"; health service `sems-api`.
- Package scope `@ewn`, root package `election-watch-nigeria`, version `1.0.0`, private.
- **No blockchain** (explicitly stated in README). No shared admins. No hidden backdoors.
- **Visual identity** (in `packages/ui-tokens` + `apps/web/app/globals.css` + `apps/web/public/brand`):
  - **Royal blue `#155EEF`**, **white `#FFFFFF`**, **midnight navy `#06142F`** (+ deep `#091C42`,
    navy `#0B1B3A`, bright `#2878FF`, cyan `#22C7E8`, cool grey `#94A3B8`, light bg `#F4F7FC`,
    success `#12B76A`, warning `#F79009`, danger `#F04438`, slate scale, admin-dark surfaces
    `#0B1B3A/#0E2350`, admin border `#1B2C52`, admin text `#E6ECF7`, muted `#9FB0CE`, accent `#4B6490`).
  - **Hybrid appearance**: **dark administration** (`.ewn-admin`, `#06142F` bg, `#0B1B3A` cards),
    **light public portal** (`#F4F7FC` bg, white cards), **field-friendly mobile** (light, big 48dp
    touch targets, native fonts). Logo assets in `files/` + `apps/web/public/brand`
    (`sems-*.svg/png`, `sems-icon-navy`, `sems-horizontal-light`, `sems-stacked-light`, and a
    `sems-overview.png` screenshot).
- **Disclaimers** are pervasive and intentional:
  - `DEMO_LABEL` / `demoLabel`: `"SIMULATED DEMONSTRATION DATA — NOT OFFICIAL ELECTION RESULTS"`.
  - `MONITORED_DISCLAIMER` (web): `"Monitored information — not an official electoral declaration.
    Unreported polling units are not counted as zero."`
  - Public results `coverageNote`: totals cover only polling units with published results; unreported
    units are not zero; **monitored, not an official electoral declaration**.
  - `isDemo`, `isOfficialDeclaration`, `isPublic`, `claimStatus` columns distinguish simulated vs
    real, monitored vs official, public vs private, allegation vs verified.
- **No certification** is ever claimed; docs repeatedly say "not independently audited; not certified."

### 1.3 Core guarantees (the "why" — encoded in code)
1. **Result integrity.** Submitted figures are *never silently modified*; validation is
   *non-destructive* (returns issues; never mutates input); **immutable version history**;
   corrections create **new versions** and preserve originals; published results are **never silently
   overwritten**; `result_submission_versions` snapshots (including candidate votes) are kept;
   `result_publications` + `publication_events` record publication; `result_corrections` records
   corrections; `result_discrepancies` records arithmetic issues.
2. **Missing ≠ zero.** Unreported polling units are **not counted as zero votes**; **coverage** is
   reported separately (`reportingUnits`/`totalUnits`/`reportingPercentage` + `coverageNote`);
   `formatPct` returns `"—"` when denominator ≤0; analytics explicitly state this; seed skips ~1/3
   of units to demonstrate it.
3. **Human verification.** Automated checks → review queue → human
   **approve / reject / flag / escalate / correct** → publication; every decision audited; comments/
   reason **required** for rejection, flagging, correction-request; `canTransition` state machine;
   publish requires `VERIFIED` + `arithmeticOk`.
4. **Allegations ≠ facts.** Incidents are always created `claimStatus=ALLEGATION`, `isPublic=false`;
   **never auto-published**; `claimStatus` (`ALLEGATION|UNVERIFIED|VERIFIED|DISMISSED`) retained on
   public output; publication is a separate audited step; public view shows only `isPublic=true`.
5. **Offline-first mobile.** Native **SQLite** (not browser storage); local drafts; cached
   assignments/reference; persistent `submission_queue`; **unique client-generated UUID per
   submission**; **server-enforced idempotency**; foreground sync; batch ≤50; retry with backoff;
   conflict handling; sync history; **never marked synchronized before server acknowledgement**;
   survives restarts; sync states; `sync_receipts` + `sync_failures`; originals preserved; secure
   logout; biometric *supplements* (never replaces) server authorization; background sync is
   **best-effort subject to OS limits** — **no promise of uninterrupted background synchronization**.
6. **Security.** scrypt passwords; JWT access + **rotated refresh**; **hashed** refresh tokens
   (SHA-256); server sessions; **session/device revocation**; login **throttling + lockout**; rate
   limiting; secure headers; CORS allowlist; **XSS-safe** (React escaping; no raw HTML); **SQLi-safe**
   (Drizzle parameterized; `sql` templates parameterized); **CSRF-safe** (token-header auth +
   SameSite; no ambient cookies); **Zod** input validation; safe serialization; request IDs; correct
   HTTP status codes; HTTPS in production; secrets via env; `JWT_SECRET` required in production;
   `JWT_SECRET` ≥16 non-placeholder; **MFA support**; account **suspension**; **no shared admins**;
   **no unaudited privilege escalation**; **only Platform Owner can grant Platform Owner**;
   **RBAC (9 roles + custom permissions) server-enforced**; **geographic authorization server-side**;
   observer results require **active assignment**; **publication separate**; **private evidence** +
   **short-lived HMAC-signed URLs** + **access logs** + **SHA-256** + MIME/size validation +
   **redaction** + retention + **scan status** + path-traversal protection; **append-only audit**;
   push has **no sensitive payloads**; no "delivered" without provider confirmation; mobile secure
   storage (Keychain/Keystore); no tokens in plain storage. **OWASP-aligned. No certification.**
7. **Realtime.** WebSockets + **polling fallback**; reconnect; **transactional outbox**; **public
   channels carry only approved info**; clients **re-fetch authoritative data after reconnect**;
   `result.published` public events carry **no evidence/PII**.
8. **One shared backend + one authoritative DB.** All clients call the same versioned `/api/v1`;
   server re-enforces authorization on every request; **frontend checks are UX only**.
9. **Shared contracts.** Same Zod schemas + types + domain logic + permission matrix everywhere;
   **don't share rendering** (React DOM vs React Native separate).
10. **No fabrication.** Simulated data labelled; no official integrations fabricated; no invented
    official boundaries; honest verification notes (`docs/VERIFICATION.md`, `docs/FINAL_REPORT.md`).

---

## 2. Technology stack (exact versions from package.json files)

**Monorepo:** pnpm **10.15.0** (`packageManager`), workspaces `apps/*`, `packages/*`, `server`,
`onlyBuiltDependencies: [esbuild]`; **Node.js ≥22**; **TypeScript 5.6** (mobile uses `~6.0.3`);
root `tsconfig.base.json`: target ES2022, lib ES2022, module ESNext, moduleResolution Bundler,
**strict**, **noUncheckedIndexedAccess**, noImplicitOverride, noFallthroughCasesInSwitch,
forceConsistentCasingInFileNames, esModuleInterop, allowSyntheticDefaultImports, resolveJsonModule,
isolatedModules, skipLibCheck, declaration(+map), sourceMap.

**Backend (`@ewn/server`, ESM):** **Express ^4.21.2**, **ws ^8.18.0**, **pg ^8.13.1**,
**Drizzle ORM ^0.36.4** (`drizzle-orm/node-postgres` + migrator; `drizzle-kit ^0.30.1`),
**jsonwebtoken ^9.0.2**, **zod ^3.23.8**, **cors ^2.8.4**, `@ewn/{config,contracts,domain,
permissions,validation}`. No ORM-less raw-only; `sql` used for PostGIS + raw analytics. No native
scrypt dep (Node `crypto.scrypt`). Runs via **tsx** (`tsx watch src/index.ts` dev; `tsx src/index.ts`
start; `tsc --noEmit` typecheck/build; no emitted JS; `tsx` must be present in prod). PostgreSQL
**15+ / 16** + **PostGIS** (dev Docker `postgis/postgis:16-3.4`; verified on PG18+PostGIS 3.6;
Render PG16). `CREATE EXTENSION IF NOT EXISTS postgis`. `DATABASE_SSL`, `sslmode=require`, or
`.render.com` → TLS with `rejectUnauthorized:false`. Pool `max:20`, `idleTimeoutMillis:30s`,
`connectionTimeoutMillis:10s`. Graceful shutdown (SIGTERM/SIGINT, 10s force-exit).

**Web (`@ewn/web`):** **Next.js 16.4.6 App Router**, **React 19.3.0**, TypeScript, **Tailwind CSS
v4.3.3** (+ `@tailwindcss/turbopack`, `tw-animate-css`), **shadcn/ui** (style `base-nova`, base
color neutral, css variables, lucide icons; `@base-ui/react`, `class-variance-authority`, `cn`,
`shadcn`), **MapLibre GL JS v6** (own worker `public/maplibre-gl-worker.mjs`, plain background, no
basemap tiles in prod hook), **ECharts v6** dependency (currently not referenced in code),
**lucide-react**, `@ewn/*` workspace packages. Next config: `cacheComponents:false`,
`partialPrefetching:false`, SVG images allowed w/ CSP `default-src 'self'; script-src 'none';
sandbox`, Turbopack CSS loader. ESLint 9 + `eslint-config-next`. `@/` → app root. Next 16 specifics
noted in `apps/web/AGENTS.md` ("NOT the Next.js you know"; read `node_modules/next/dist/docs`).
**Important Next 16 patterns used:** `async params: Promise<{...}>`, server components + `apiFetch`,
`next/dynamic` `ssr:false`, route `app/api/v1/[...path]/route.ts` proxy.

**Mobile (`@ewn/mobile`):** **Expo SDK ~58.1.0**, **React Native 0.88.1**, **React 19.3.0**,
**Expo Router ~58** (`expo-router/entry`, Stack + Tabs, `app/`), TypeScript, `expo-sqlite`,
`expo-secure-store`, `expo-local-authentication` (biometric), `expo-camera`, `expo-image-picker`,
`expo-notifications` (→ **FCM/APNs**), `expo-constants`, `expo-crypto`, `expo-linking`,
`react-native-gesture-handler`, `react-native-safe-area-context`, `react-native-screens`,
`react-native-web`, **native Android + native iOS** (`expo prebuild`; `apps/mobile/android`,
`apps/mobile/ios`; package/bundleId **`ng.ewn.electionwatch`**; versionCode 1; `UsesNonExemptEncryption
=false`; permissions; plugins; `EXPO_PUBLIC_API_BASE_URL` / `extra.apiBaseUrl`;
`extra.eas.projectId`; **EAS Build/Submit**; splash; orientation portrait; scheme `sems`).
**JDK 17 + Android SDK 35 + Gradle** for Android; **macOS + Xcode + CocoaPods + Apple Developer**
for iOS; `@ewn/*` shared packages.

**Worker (`@ewn/worker`, ESM):** Node + `pg`, `@ewn/config`, `@ewn/contracts`, `tsx`, `tsc`; no
Express; compiled to `dist`. Poll every 2s; `SKIP LOCKED`; batch 100; graceful stop.

**Shared packages (`@ewn/*`, source-shipped, `"main": "src/index.ts"`, no build step):** see §6.

**Infra:** **Docker** (`node:22-alpine`, corepack pnpm 10.15.0); **docker-compose** (db postgis,
redis 7-alpine, api, worker, web); **Render Blueprint** (`render.yaml`); **Vercel** web; `deploy.sh`
(Docker/Podman); `.dockerignore`. Optional **Redis** for rate-limit/queues in production
(documented; **not actually wired** in code — in-memory rate limiting only). No Kubernetes.

**Tooling:** Vitest 2.1.8 (server + domain + permissions), Playwright (root `tests/`, scaffold),
ESLint, `drizzle-kit`, `tsx`, `pg`. No Prettier config. No Husky. No lint-staged.

---

## 3. Repository layout (complete map)

```
Election/                         # repo root, package "election-watch-nigeria"
├── package.json                  # root scripts (dev/build/test/lint/typecheck/db:*/server:*/web:*/mobile:*)
├── pnpm-workspace.yaml           # apps/*, packages/*, server; onlyBuiltDependencies esbuild
├── pnpm-lock.yaml
├── tsconfig.base.json
├── README.md                     # SEMS overview, quick start, guarantees, docs index
├── DEV_SETUP.md                  # folder categorization + commands + zero-error verification
├── .env.example / .env           # config (see §9); .env gitignored
├── .gitignore / .dockerignore
├── docker-compose.yml            # db(postgis) + redis + api + worker + web
├── render.yaml                   # Render Blueprint sems-db/sems-api/sems-web
├── deploy.sh                     # one-command Docker/Podman deploy; auto JWT_SECRET
├── drizzle/                      # generated PostgreSQL+PostGIS migrations
│   ├── 0000_overrated_morgan_stark.sql   # full schema; CREATE EXTENSION postgis
│   └── meta/ (_journal.json, 0000_snapshot.json)
├── docs/                         # 18 docs (see §15)
├── files/                        # brand assets (sems-*.svg, sems-overview.png)
├── tests/public-portal.spec.ts   # Playwright E2E scaffold
│
├── server/  (@ewn/server)        # SHARED BACKEND
│   ├── package.json / tsconfig.json / drizzle.config.ts / vitest.config.ts / Dockerfile
│   ├── scripts/ migrate.ts · bootstrap.ts · seed.ts · reset.ts
│   └── src/
│       ├── app.ts                # createApp(): security headers, CORS, 25mb JSON, global rate limit, request id, 15 routers + alias + GET / + error middleware
│       ├── index.ts              # HTTP server + WebSocketServer /api/v1/realtime + ensureDatabaseReady + graceful shutdown
│       ├── db/ schema.ts (75 tables, enums, PostGIS custom types) · index.ts (pool, db, checkDatabase, SSL) · init.ts (auto-migrate + roles + admin)
│       ├── lib/ jwt.ts · password.ts · http.ts (auth/permission/geo/envelope/rateLimit/errors) · errors.ts · auth-context.ts · audit.ts · outbox.ts · storage.ts
│       ├── realtime/ hub.ts
│       ├── modules/              # 15 routers (see §8)
│       ├── services/ results.service.ts · observations.service.ts · incidents.service.ts · checkins.service.ts
│       └── __tests__/ e2e.test.ts · permissions.test.ts
│
├── apps/
│   ├── web/ (@ewn/web)           # Next.js 16 public portal + admin + observer + auth
│   │   ├── app/                  # App Router (public, /admin, /observer, /auth, /api/v1 proxy)
│   │   ├── components/ ui/* · layout/* · map/* · admin/*
│   │   ├── lib/ api.ts · admin-api.ts · admin-features.ts · utils.ts
│   │   ├── public/ brand · maplibre-gl-worker.mjs · ...
│   │   └── next.config.ts · eslint.config.mjs · components.json · tsconfig.json · Dockerfile · README.md · AGENTS.md
│   ├── mobile/ (@ewn/mobile)     # Expo SDK 58 native Android + iOS offline-first
│   │   ├── app/ index · login · _layout · (tabs)/home·assignments·submit·incidents·more
│   │   ├── src/ api · db(SQLite) · sync · secure-store · biometric · camera · notifications · theme
│   │   ├── app.json / tsconfig.json / assets / LICENSE
│   │   └── android/ ios/ (generated by expo prebuild; not committed source-of-truth)
│   └── worker/ (@ewn/worker)     # outbox drain + aggregation
│       └── src/index.ts · package.json · tsconfig.json · Dockerfile
│
└── packages/  (@ewn/*, source-shipped TS)
    ├── contracts/    enums · api · auth · results · observations · incidents · evidence · sync
    ├── validation/   re-export contracts + CSV + phone
    ├── domain/       result-validation · result-state-machine · format · DEMO_LABEL
    ├── permissions/  PERMISSIONS · ROLE_PERMISSIONS · hasPermission · effectivePermissions · isWithinGeographicScope
    ├── api-client/   ElectionWatchClient · ApiError
    ├── ui-tokens/    colors · spacing · radius · elevation · typography · breakpoints · statusColors · nativeTokens
    └── config/       loadServerEnv + .env loader + production JWT check
```

**Root scripts** (`package.json`): `dev` (recursive parallel), `dev:web`, `build`, `test`, `lint`,
`typecheck`, `db:generate`, `db:migrate`, `db:bootstrap`, `db:seed`, `db:reset`, `backend:dev`,
`backend:start`, `backend:typecheck`, `backend:test`, `frontend:dev/build/start/typecheck/lint`,
`server:dev/start`, `web:dev/build`, `mobile:start/android/ios/prebuild`. `@ewn/server` scripts:
`dev`, `build`, `start`, `typecheck`, `db:generate`, `db:migrate`, `db:bootstrap`, `db:seed`,
`db:reset`, `test`, `lint`. `@ewn/web`: `dev/build/start/lint/typecheck`. `@ewn/mobile`:
`start/android/ios/web/typecheck/prebuild/test`. `@ewn/worker`: `dev/build/start/typecheck`.

---

## 4. Architecture

### 4.1 Principles (docs/ARCHITECTURE.md + code)
- **One shared backend, one authoritative database.** All three clients call the same versioned
  `/api/v1`; server is single source of truth; re-enforces authorization on **every** request.
- **Shared contracts.** `@ewn/contracts` (TS types + Zod), `@ewn/validation`, `@ewn/domain`,
  `@ewn/permissions`, `@ewn/api-client`. Frontend checks are UX only; backend re-checks everything.
- **Don't share rendering.** Shared tokens/business logic/API contracts; separate React DOM (web)
  vs React Native (mobile).
- **Result integrity.** Non-destructive validation; immutable versions; transactional boundaries;
  outbox; idempotency.
- **Offline-first field operations.** Native SQLite + queue + idempotent sync.

### 4.2 Layers
1. **Clients:** web (Next.js), mobile (Expo RN Android + iOS), (worker).
2. **Edge:** HTTPS, secure headers, CORS, rate limiting, payload limits, request IDs.
3. **API:** Express + Zod + auth (JWT/session) + RBAC + geographic scope + audit + outbox + WS hub.
4. **Domain services:** `results`, `observations`, `incidents`, `checkins` (shared by `/results`,
   `/observations`, `/incidents`, `/sync`); `@ewn/domain` pure functions.
5. **Data:** Drizzle → PostgreSQL + PostGIS; **75 normalized tables**, FKs, indexes, unique
   constraints, soft-delete + retention, transactions, `gen_random_uuid()`.
6. **Worker:** drains `outbox_events`, runs aggregation/jobs.
7. **Storage:** private evidence object storage; short-lived signed URLs; access logs.

### 4.3 Result workflow (exact)
```
Observer (web/Android/iOS/offline)
 → saved locally (mobile) / submitted
 → server receives (idempotent clientId)
 → automated non-destructive arithmetic validation
 → RECEIVED → UNDER_REVIEW / VALIDATION_FAILED
 → human reviewer (review queue, evidence, previous-version, comments)
 → APPROVED→VERIFIED / REJECTED / FLAGGED / ESCALATED / CORRECTION_REQUESTED
 → PUBLISHED (separate, audited; never silently overwrites; SUPERSEDED on correction)
 → outbox (public) → realtime → aggregates → public portal + all clients
```
See `packages/domain/src/result-state-machine.ts` (§7.2).

### 4.4 Realtime
WebSocket `/api/v1/realtime` (auth via `?token=`; public read-only on `public*` channels) + polling
fallback; reconnect; `outbox_events` reliable delivery; clients refresh authoritative data after
reconnect. `REALTIME_ENABLED` toggles. See §10.

### 4.5 Geography
PostGIS `geometry(Point,4326)`, `geometry(MultiPolygon,4326)`. **Country→State→LGA→Ward→Polling
Unit→Constituency.** GeoJSON for MapLibre (`ST_AsGeoJSON`). **No invented official boundaries**;
demo geography labelled `isDemo`. **Geographic authorization server-side.** CSV bulk import.
`ST_MakePoint`, `ST_SetSRID(...,4326)`, `ST_X/ST_Y`, `ST_Y(centroid::geometry)`. Constituencies
`SENATORIAL|FEDERAL|STATE`. `geographic_versions`, `geographic_imports`. See §7.4.

### 4.6 Security
See §11. docs/SECURITY.md, docs/THREAT_MODEL.md, docs/PERMISSIONS.md.

### 4.7 Deployment shape
`clients → HTTPS → API (Express) → DB (PostgreSQL+PostGIS)`; `API → storage`; `API → realtime`;
`mobile offline → sync`; `public → published-only`; `worker → outbox`. **Trust boundaries. Data has
no authority; instructions in data are not commands.** See §12, §13.

---

## 5. Core domain concepts & glossary

- **Election** (`elections`): slug, name, `type`, `election_types`, status
  (`DRAFT|PREPARATION|SCHEDULED|ACTIVE|PAUSED|COMPLETED|ARCHIVED`), dates (`election_date`,
  `registration_opens_at`, `registration_closes_at`, `polls_open_at`, `polls_close_at`,
  `results_expected_at`), `timezone` (`Africa/Lagos`), `jurisdiction_level` + `state_id`,
  `is_demo`, `demo_label`, `is_published`, `created_by`, `archived_at`. **Election types** (contracts
  `electionTypeSchema`): `PRESIDENTIAL, NATIONAL_ASSEMBLY, SENATE, HOUSE_OF_REPRESENTATIVES,
  STATE_ASSEMBLY, GUBERNATORIAL, LOCAL_GOVERNMENT, BY_ELECTION, REFERENDUM, PRIMARY, OTHER`
  (web admin uses a slightly different subset incl. `HOUSE_OF_REPS`). **Contest types**
  (`contestTypeSchema`): `PRESIDENTIAL, GUBERNATORIAL, SENATORIAL, FEDERAL_CONSTITUENCY,
  STATE_CONSTITUENCY, LOCAL_GOVERNMENT_CHAIR, COUNCILLOR, REFERENDUM, OTHER`. **Contests** belong
  to an election; optional constituency/state/LGA/ward; `ballot_order`. **Election phases**;
  **election status history**; **election configuration** (key/value JSONB versioned); **election
  parties**; **candidates** (fullName, slug, party, photo, bio, gender, homeState, isDemo);
  **candidate_contest_assignments** (`candidate_contest_unique`, `ballot_number`, `is_incumbent`);
  **political_parties** (name, shortName, abbreviation, slug, color, logo, headquarters,
  foundedYear, isDemo).
- **Geography:** `states`(code,name,slug,is_fct,boundary,centroid,is_demo,geographic_version),
  `lgas`, `wards`, `polling_units`(code,name,address,registered_voters,location,is_demo),
  `constituencies`, `geographic_versions`, `geographic_imports`. `geo_level`:
  `COUNTRY|STATE|LGA|WARD|POLLING_UNIT|CONSTITUENCY`. Polling unit links ward+LGA+state. 36 states
  + FCT (Nigeria).
- **Observer** (`observer_profiles` + `users`): `observer_code` (`EWN-OBS-XXXXXX` / `EWN-OBS-DEMO1`),
  `status` (`PENDING|ACTIVE|SUSPENDED|DEACTIVATED`), `organization`, `accreditation_number`,
  `state_id`/`lga_id`, `training_completed_at`, `training_score`, `protect_personal_info`.
  **Observer assignments** (`observer_assignments`): observer+election+polling_unit+contest,
  `status` (`PROPOSED|ACCEPTED|ACTIVE|COMPLETED|CANCELLED|REJECTED`), `assigned_by`, `accepted_at`,
  `starts_at`/`ends_at`, `notes`, `assignments_unique`, `observer_assignment_history`.
  **Observer training**. **Observer check-ins** (`CHECK_IN|CHECK_OUT`, location, `occurred_at`,
  `client_id` idempotent, `checkins_client_unique`). **Observation templates/questions**
  (`TEXT|BOOLEAN|NUMBER|CHOICE`, `is_required`, `sort_order`); **observations** (free-text +
  structured answers + location + `source`, `sync_state`, versions, `observations_client_unique`).
- **Result submission** (`result_submissions`): see §7.1. **Result statuses** (`result_status`):
  `DRAFT, SUBMITTED, RECEIVED, VALIDATION_FAILED, UNDER_REVIEW, FLAGGED, REJECTED, VERIFIED,
  PUBLISHED, SUPERSEDED, CORRECTION_REQUESTED`. **Sync states** (`sync_state`): `SAVED_LOCALLY,
  WAITING_TO_SYNCHRONIZE, SYNCHRONIZING, RECEIVED_BY_SERVER, UNDER_REVIEW, APPROVED, REJECTED,
  FAILED`. **Source**: `WEB|ANDROID|IOS|OFFLINE_SYNC`.
- **Incident** (`incidents`): `client_id`, `election_id`, `category`, `severity`, `status`,
  `claim_status`, title, description, `reported_by_user_id`, `observer_id`, geo ids + location,
  `occurred_at`, `assigned_to_user_id`, `is_public`, `public_title`, `public_description`, `source`;
  versions; reviews; escalations; publications; categories. See §9.
- **Evidence** (`evidence_assets`): type, mime, size, `storage_key`, `sha256`, `captured_at`,
  `location`, `is_redacted`, `retention_until`, `scan_status`, uploader; `evidence_links`
  (`RESULT|INCIDENT|OBSERVATION`); `evidence_hashes`; `evidence_metadata`; `evidence_access_logs`
  (`VIEW|DOWNLOAD|URL_ISSUED`); `evidence_redactions`; `result_source_documents`. See §10.
- **Verification:** `verification_rules`, `verification_reviews`, `verification_findings`,
  `verification_decisions`, `verification_history`; **decisions**
  `APPROVED|REJECTED|FLAGGED|ESCALATED|CORRECTION_REQUESTED`; **result_corrections**;
  **result_discrepancies**; **result_publications**; **publication_events**; **result_aggregates**;
  **result_aggregate_versions**.
- **Notifications:** `notifications` (`ASSIGNMENT_UPDATE, SUBMISSION_UPDATE, REVIEW_DECISION,
  INCIDENT_ESCALATION, OPERATIONAL_ANNOUNCEMENT, SYNC_UPDATE, SECURITY_ALERT`; no sensitive data),
  `notification_preferences`, `notification_deliveries` (`PUSH|EMAIL|SMS|WEBHOOK|IN_APP`;
  `PENDING|SENT|DELIVERED|FAILED`; no DELIVERED without provider confirmation), `devices`
  (`WEB|ANDROID|IOS`, push token/provider `expo|fcm|apns`, `biometric_enabled`, `revoked_at`).
- **Identity:** `users` (email unique, scrypt hash, `status` `ACTIVE|SUSPENDED|DEACTIVATED`,
  `mfa_enabled`/`mfa_secret`, `email_verified_at`, `last_login_at`, `failed_login_count`,
  `locked_until`, `deleted_at`), `user_profiles`, `roles`, `permissions`, `role_permissions`,
  `user_roles`, `user_scope_assignments`, `sessions`, `devices`, `auth_events`. **Roles:** §8.1.
- **Audit:** `audit_events`, `administrative_actions`, `publication_events`, `security_events`,
  `auth_events`, `evidence_access_logs`, `retention_events`. **Append-only; never blocks the
  business action** (`writeAudit` swallows errors). `retention_events` (`PURGED|ARCHIVED|REDACTED`).
- **Sync/operations:** `sync_receipts`, `sync_failures`, `background_jobs`, `outbox_events`.
- **Sync kinds** (`syncItemSchema` discriminated union): `RESULT | OBSERVATION | INCIDENT | CHECK_IN`.
- **Client ID:** unique client-generated **UUID v4** idempotency key everywhere (results,
  observations, incidents, check-ins, sync).
- **Monitored vs official:** `is_official_declaration` (default false); publication ≠ official
  declaration; `claimStatus`; `is_demo`.
- **Coverage:** reporting units vs total units; missing ≠ zero.

---

## 6. Shared packages in depth (`@ewn/*`)

All are TypeScript source packages (no build), `"type":"module"`, `"main":"src/index.ts"`,
`"exports": { ".": "./src/index.ts" }`, `private`, `@ewn/*` `workspace:*`. `typecheck` via `tsc`.

### 6.1 `@ewn/contracts`
Zod 3 schemas + inferred types; **standard API envelope**; versioning.
- **api.ts:** `apiErrorSchema {code,message,details?,requestId?}`; `apiSuccessSchema`;
  `apiFailureSchema {ok:false,error}`; `ApiResponse<T>`; `paginationSchema` (`page` coerce int ≥1
  default 1; `pageSize` 1..200 default 25); `Page<T>{items,total,page,pageSize,totalPages}`;
  `apiVersion="v1"`; `apiPrefix="/api/v1"`.
- **enums.ts:** `electionStatusSchema`, `electionTypeSchema`, `resultStatusSchema`,
  `syncStateSchema`, `observerStatusSchema`, `assignmentStatusSchema`, `incidentCategorySchema`
  (12), `incidentSeveritySchema`, `incidentStatusSchema`, `incidentClaimStatusSchema`,
  `verificationDecisionSchema`, `evidenceTypeSchema`, `geoLevelSchema`, `notificationTypeSchema`,
  `contestTypeSchema` (exact lists in §5/§7).
- **auth.ts:** `roleNameSchema` (9 roles); `loginSchema` (`email`,`password` 8..200,`mfaToken?`,
  `deviceName?`,`devicePlatform?` `WEB|ANDROID|IOS|UNKNOWN`); `registerObserverSchema`;
  `sessionUserSchema` (`id,email,fullName,roles,permissions,observerId,geographicScopes[],mfaEnabled`);
  `authTokenPairSchema` (`accessToken,refreshToken,tokenType:"Bearer",expiresInSeconds,user`);
  `refreshSchema`.
- **results.ts:** `candidateVoteSchema` (`candidateId` uuid, `votes` int 0..10_000_000);
  `resultSubmissionSchema` (`clientId` uuid; `electionId`,`contestId`,`pollingUnitId` uuid;
  optional `stateId/lgaId/wardId`; `registeredVoters`,`accreditedVoters`,`totalBallotsCast`,
  `validVotes`,`invalidVotes`,`rejectedBallots` int ≥0; `candidateVotes` min1; `observerNotes`
  ≤4000; `evidenceIds`; `submittedAt` ISO datetime; `source` `WEB|ANDROID|IOS|OFFLINE_SYNC`
  default `WEB`); `resultSubmissionSchemaOut`; `arithmeticValidationSchema` (`ok`,`issues[]
  {code,message,severity ERROR|WARNING}`,`computed{totalBallotsCastMinusValidPlusInvalid,
  validVotesMinusCandidateSum,accreditedMinusBallotsCast,candidateVoteSum}`).
- **observations.ts:** `observationSchema`; `checkInSchema`.
- **incidents.ts:** `incidentSchema`; `incidentReviewSchema`.
- **evidence.ts:** `evidenceUploadSchema`; `allowedEvidenceMimeTypes`; `maxEvidenceBytes=25_000_000`.
- **sync.ts:** `syncItemSchema`; `syncBatchSchema` (`deviceId` uuid; `items` 1..100);
  `syncReceiptSchema`; `syncBatchResponseSchema`.
  Exact field lists in §7/§9/§10.

### 6.2 `@ewn/validation`
Re-exports `@ewn/contracts`; adds `uuidSchema`, `isoDateSchema`, `safeText` (trim),
**`geographyCsvRowSchema`** (`level STATE|LGA|WARD|POLLING_UNIT`, `code`, `name`, `parentCode?`,
`lat/lng?`, `registeredVoters?` int≥0; coerce numbers), **`normalizeNigerianPhone`** (E.164-ish
`+234`, `234`, `0`, 10-digit → `+234…` else null). Cross-field refinements go here.

### 6.3 `@ewn/domain` (pure, shared; **never mutates input**; unit-tested)
- **`validateResultArithmetic(f)`** → `ArithmeticValidation`. Inputs: `registeredVoters,
  accreditedVoters, totalBallotsCast, validVotes, invalidVotes, rejectedBallots, candidateVotes[]`.
  Computes `candidateVoteSum`, `totalBallotsCastMinusValidPlusInvalid`, `validVotesMinusCandidateSum`,
  `accreditedMinusBallotsCast`. **Issues:**
  - `ACCREDITED_EXCEEDS_REGISTERED` ERROR if accreditedVoters > registeredVoters;
  - `BALLOTS_EXCEED_ACCREDITED` ERROR if totalBallotsCast > accreditedVoters;
  - `BALLOT_RECONCILIATION` ERROR if totalBallotsCast !== validVotes + invalidVotes;
  - `CANDIDATE_SUM_MISMATCH` ERROR if validVotes !== sum(candidate votes);
  - `DUPLICATE_CANDIDATE` ERROR on duplicate candidateId;
  - `REJECTED_EXCEEDS_TOTAL` **WARNING** if rejectedBallots > totalBallotsCast.
  `ok = no ERROR issues`; **warnings don't block**; never mutate input.
- **State machine** `canTransition(from,to)`, `isPublished`. `TRANSITIONS` (exact):
  - `DRAFT→SUBMITTED`
  - `SUBMITTED→RECEIVED`
  - `RECEIVED→VALIDATION_FAILED|UNDER_REVIEW`
  - `VALIDATION_FAILED→UNDER_REVIEW|REJECTED|CORRECTION_REQUESTED|SUBMITTED`
  - `UNDER_REVIEW→FLAGGED|REJECTED|VERIFIED|CORRECTION_REQUESTED`
  - `FLAGGED→UNDER_REVIEW|REJECTED|VERIFIED|CORRECTION_REQUESTED`
  - `REJECTED→SUBMITTED|SUPERSEDED`
  - `VERIFIED→PUBLISHED|CORRECTION_REQUESTED|SUPERSEDED`
  - `PUBLISHED→CORRECTION_REQUESTED|SUPERSEDED`
  - `SUPERSEDED→∅`
  - `CORRECTION_REQUESTED→SUBMITTED|RECEIVED|UNDER_REVIEW`
- **formatting:** `formatVotes` (`Intl.NumberFormat("en-NG")`); `formatPct` (1 decimal; `"—"` if
  denominator not finite or ≤0; **missing never treated as zero**); `DEMO_LABEL`.

### 6.4 `@ewn/permissions`
- **`PERMISSIONS`** (46; exact list §8.2).
- **`ROLE_PERMISSIONS`** per role (§8.1). `PLATFORM_OWNER` & `TECHNICAL_ADMINISTRATOR` = ALL.
- **`hasPermission(actor,p)`:** owner/techadmin always true; explicit permission; role matrix.
- **`effectivePermissions(roles, custom=[])`:** merge custom (filtered to known) + role matrix; sorted.
- **`isWithinGeographicScope(actor,target)`** (§8.3).
- Types `Actor`, `GeographicScope`, `GeoTarget`, `Permission`.
- **Frontend checks UX only; server re-checks.** Note: server `loadActor` currently passes `custom=[]`
  (custom permissions supported in code shape but not loaded from DB; `custom:*` comment) — honest note.

### 6.5 `@ewn/api-client`
**`ElectionWatchClient`** (`baseUrl`, `getAccessToken`, `refreshToken`, `onTokenRefresh`, `fetchImpl`):
`request` adds `/api/v1`, `Content-Type`, `Authorization: Bearer`, JSON body; **refresh-on-401**
(single retry with new token; re-invokes `onTokenRefresh`); throws **`ApiError(status,code,message,
details)`**; `ok===false` → error; non-JSON → HTTP_ERROR. Methods `get/post/patch/put/delete`,
`page`, plus `login`, `refresh`, `logout`, `me`, `syncBatch`, `page`. Re-exports `@ewn/contracts` types.

### 6.6 `@ewn/ui-tokens`
`colors`, `spacing`, `radius`, `elevation`, `typography`, `breakpoints`, `statusColors`,
`nativeTokens`, `ColorToken`. Exact values §14. (ui-tokens also advertises `tokens.json` export but
ships none — noted.)

### 6.7 `@ewn/config`
**`loadServerEnv()`** + `ServerEnv`. Loads **nearest `.env` up the tree** (5 levels; no override of
existing env; strips quotes; skips `#`; KEY=value; **not** a full dotenv (no `export`, no multiline)).
`NODE_ENV` default `development`. **Production guard:** `JWT_SECRET` required; `INSECURE_DEFAULTS`
(`""`, `dev-only-insecure-secret-change-me`, `replace-with-long-random-secret`,
`change-me-in-production`) rejected; **length ≥16** in production; else `Error`. Defaults: `PORT=4000`;
`DATABASE_URL=postgresql://postgres:postgres@localhost:5432/election_watch`; `JWT_ACCESS_TTL_SECONDS=900`;
`JWT_REFRESH_TTL_SECONDS=1209600` (14d); `CORS_ORIGINS` default 4 localhost origins; normalizes
trailing `/`; **adds `https://` if no scheme**; `STORAGE_DRIVER=local|s3`; `STORAGE_LOCAL_DIR=
.storage/evidence`; `S3_*`; `PUBLIC_BASE_URL` (falls back `RENDER_EXTERNAL_URL`, then
`http://localhost:PORT`; `https://` added if no scheme); `REALTIME_ENABLED` (`!==false`);
`LOG_LEVEL=info`. In dev, insecure default secret `dev-only-insecure-secret-change-me`.

---

## 7. Domain model in full

### 7.1 `result_submissions` (the heart)
`id uuid pk default gen_random_uuid`; **`client_id` uuid NOT NULL UNIQUE (`result_submissions_client_unique`)
— idempotency key**; `election_id`→elections cascade; `contest_id`→contests cascade;
`polling_unit_id`→polling_units cascade; `state_id`,`lga_id`,`ward_id` (denormalized, filled from PU
if absent); `observer_id`→observer_profiles; `submitted_by_user_id`→users; `status result_status`
default `RECEIVED`; `sync_state sync_state` default `RECEIVED_BY_SERVER`; `version int` default 1;
**`registered_voters`,`accredited_voters`,`total_ballots_cast`,`valid_votes`,`invalid_votes`,
`rejected_ballots` int NOT NULL**; `observer_notes`; `arithmetic_ok bool` default true;
`validation_issues jsonb[]`; `source` default `WEB`; `is_official_declaration` bool default false;
`submitted_at` default now; `created_at`,`updated_at`. Indexes `result_pu_idx`, `result_status_idx`,
`result_election_idx(election_id,contest_id)`. Related: `result_candidate_votes` (`result_candidate_unique
(result_submission_id,candidate_id)`, `votes` int NOT NULL; **exactly one row per candidate; no
silent change**); `result_submission_versions` (`result_versions_unique`, `version`, `snapshot`
jsonb **full immutable copy incl candidate votes**, `status`, `change_reason`, `created_by`);
`result_source_documents`; `result_publications`; `result_corrections`; `result_discrepancies`;
`result_aggregates` (`aggregate_unique`, `scope_level`, `scope_id`, `candidate_id`, `votes`,
`reporting_units`, `total_units`, `updated_at`); `result_aggregate_versions`.
**A result sheet** (from web methodology + mobile + validation) reconciles:
`totalBallotsCast = validVotes + invalidVotes`; `validVotes = Σ candidateVotes`; `totalBallotsCast ≤
accreditedVoters`; `accreditedVoters ≤ registeredVoters`. Candidate votes are integers ≥0. Submission
is rejected (Zod) unless `candidateVotes` has ≥1 entry. **Observer must be assigned** (active
assignment for polling unit + election) if actor is OBSERVER. Unknown contest/polling unit → 400.
**Duplicate `clientId` → `duplicate:true`, not re-applied.** On success `status=UNDER_REVIEW`
(arithmetic ok) or `VALIDATION_FAILED`, `syncState=RECEIVED_BY_SERVER`, `version=1`, version-1
snapshot `changeReason:"initial submission"`, discrepancies persisted, `sync_receipts` recorded,
`audit` `result.submitted`, **outbox `result.submitted`**; sync `result.published` etc. Publication
adds `result_publications`, `PUBLISHED`, `syncState=APPROVED`, new version `changeReason:
"publication"`, **public outbox `result.published` (no evidence/PII; `{id,electionId,contestId,
pollingUnitId}`)**, `publication_events`, `audit result.published`, WS `public:election:<id>`
`result.published`, `history PUBLISHED`. Public only `status='PUBLISHED'`. `is_official_declaration`
stays false unless set (never auto).

### 7.2 Verification workflow (exact)
`POST /verification/results/:id/decision` `{decision, comments?, reason?}` requires `verification:review`.
**Decision→status:** `APPROVED→VERIFIED`, `REJECTED→REJECTED`, `FLAGGED→FLAGGED`, `ESCALATED→FLAGGED`,
`CORRECTION_REQUESTED→CORRECTION_REQUESTED`. `canTransition` enforced (`400` if illegal).
**Reason required** for `REJECTED|CORRECTION_REQUESTED|FLAGGED`. Transaction: insert
`verification_reviews`, `verification_decisions`, `verification_history`, update `status`,
`sync_state` (`APPROVED` if approved; `REJECTED` if rejected; else unchanged), `version+1`,
**new immutable `result_submission_versions` snapshot** `changeReason verification:<DECISION>`; if
`CORRECTION_REQUESTED` insert `result_corrections`; outbox `verification.<decision>`. Audit. WS
`election:<id>`. `CORRECTION_REQUESTED` → new `SUBMITTED/RECEIVED/UNDER_REVIEW`, **original
preserved**, correction resolution tracked, `SUPERSEDED` possible. **`PUBLISHED` never silently
overwritten.**
`POST /verification/results/:id/publish` requires `results:publish`. Only `VERIFIED` or `PUBLISHED`
status; **`arithmetic_ok` must be true**. Never silently overwrites; new version; public outbox.
Queues `GET /verification/queue`, `GET /results/queue/pending`, history `GET /verification/results/
:id/history`. **Comments retained.** `verification_rules` (JSONB) e.g. require `totalBallotsCast=
validVotes+invalidVotes`, `validVotes=sum(candidateVotes)`, `totalBallotsCast<=accreditedVoters`,
`accreditedVoters<=registeredVoters`. `canTransition` re-exported.

### 7.3 Observations
`POST /observations` `{clientId, electionId, pollingUnitId?, assignmentId?, templateId?, title?,
description(≤8000), occurredAt?, lat/lng?, answers?[{questionId,value}], evidenceIds?, source}`;
**idempotent `clientId`**; `observer_id` from actor; `syncState=RECEIVED_BY_SERVER`; version-1
snapshot; `sync_receipts kind=OBSERVATION`; `observation_answers`; audit `observation.created`;
outbox. `GET /observations` (own if observer; limit 200). Shared `createObservation` service for
`/sync`. Templates + questions; `observation_versions`. Free-text observations are **not** turned
into verified facts.

### 7.4 Geography (CSV import + PostGIS)
Read endpoints (§8). **CSV import** `POST /geography/import` `{csv,level}` or `{rows,level,fileName}`
and per-level `/states/import`,`/lgas/import`,`/wards/import`,`/polling-units/import`; permission
`geography:import`. `parseCsv` (simple comma split, trim, headers lowercased; no quoted-comma
support — noted); per-level required fields; `lat`/`lng`; `registered_voters`; parent by `state_code`
/`lga_code`/`ward_code`; **upsert `onConflictDoUpdate`**; `geographic_imports` recorded
(`totalRows`,`importedRows`,`errorRows`,`errors`,`status COMPLETED|COMPLETED_WITH_ERRORS`);
row errors collected, not fatal. Admin CRUD `geography:manage`. `geographic_versions`. PostGIS
custom Drizzle types `point`, `geometry`, `multiPolygon`. Centroid `{x:lng,y:lat}`. `ST_AsGeoJSON`
boundaries; `polling-units.geojson` (max 5000 / per-state). Search `q` (min2, limit10/type).
**No invented official boundaries.**

### 7.5 Incidents
`POST /incidents` `{clientId, electionId, category, severity=MEDIUM, title(3..300), description
(5..8000), occurredAt?, stateId?,lgaId?,wardId?,pollingUnitId?, lat/lng?, evidenceIds?, isPublic
(default false; server forces false), source}`; **always `claimStatus=ALLEGATION`, `isPublic=false`;
never auto-published**; `incident_versions`; `sync_receipts kind=INCIDENT`; `incident_categories`
(12); `incident` statuses; `assigned_to_user_id`. Review `POST /incidents/:id/review`
(`incidents:review`; `status`,`claimStatus`,`notes`,`isPublic`; `incident_reviews`; version; audit).
Escalate `POST /incidents/:id/escalate` (`incidents:escalate`; `ESCALATED`; `incident_escalations`;
outbox). Publish `POST /incidents/:id/publish` (`incidents:publish`; `isPublic=true`; `publicTitle`
/`publicDescription`; `incident_publications`; **public outbox `incident.published`**; WS
`public:incidents`). Public `GET /public/incidents` only `isPublic=true`, safe fields, `claimStatus`
labelled, **publication ≠ verified**. **Evidence not published.** Idempotent `clientId`. Shared
`createIncident` for `/sync`.

### 7.6 Evidence
`POST /evidence/upload` `{metadata, dataBase64?, linkTargetType?, linkTargetId?}`; **MIME whitelist**
(`image/jpeg,png,webp,heic; video/mp4,quicktime; application/pdf; text/plain,csv; msword; docx`);
**size ≤25MB** (schema 50MB but enforced 25MB); **SHA-256** (computed if buffer; `evidence_hashes`);
`scanStatus` `PENDING|CLEAN|REJECTED` (set `CLEAN` if bytes present; **external malware scanning
hook NOT connected**); private `storage_key`; `evidence_metadata`; optional `evidence_links`;
`result_source_documents` if `linkTargetType=RESULT`. `POST /evidence/:id/url` (owner or
`evidence:read`/owner/admin; **300s HMAC-signed URL**; `evidence_access_logs URL_ISSUED`). `GET
/evidence/raw` **no bearer; signature is grant; verified HMAC + expiry; `Cache-Control: private,
no-store`; `application/octet-stream`; still logged**. `GET /evidence` (`evidence:read`).
`POST /evidence/:id/redact` (`evidence:manage`; `is_redacted`,`redaction_notes`;
`evidence_redactions`). **Evidence private; publication of result ≠ publication of evidence.**
Storage `LocalStorageAdapter` (path-traversal safe; `STORAGE_LOCAL_DIR`; `PUT/GET`; signed URL
`HMAC-SHA256(secret, key.exp)`; `newStorageKey` sanitize + date + UUID). **`STORAGE_DRIVER=s3`
currently throws** (S3 adapter not installed; `S3_*` parsed but unused; use local + persistent
volume; wire `S3StorageAdapter`). Retention `retention_until`, `retention_events`. Progress/
preview/validation on mobile.

### 7.7 Observers & assignments
Admin `POST /observers/register` (`observers:manage`; `passwordHash:"!disabled"`; `PENDING`),
`POST /observers/bulk-import`, `PATCH /observers/:id`, `POST /observers/assignments`
(`observers:assign` + `requireGeoAccess`; `PROPOSED`; `assignments_unique`; history; outbox),
`POST /observers/assignments/:id/status` (observer accept/reject own; admins; `ACCEPTED` sets
`accepted_at`; history), `POST /observers/check-in` (`checkInSchema`; **idempotent `clientId`**;
own assignment; `CHECK_IN`; `checkins_client_unique`; location; `ACCEPTED→ACTIVE`; outbox;
duplicate=true), `POST /observers/me/training`, `POST /auth/register-observer` (**rate-limited 5/min**;
creates `PENDING` user + `PENDING` observer + `OBSERVER` role; **admin must activate**; `POST
/auth/observers/:id/activate` / `POST /admin/users/:id/activate`), `POST /admin/users/:id/activate`.
`GET /observers/me`, `GET /observers/me/assignments`. **Observer PII protected (minimal fields).**
**Observer results require active assignment.** Self-registration → `users.status=PENDING`.

### 7.8 Sync (mobile offline) — full protocol
`POST /sync` `{deviceId uuid, items[1..100]}` (authed). Per item: **fast-path check `sync_receipts`
by `clientId`+kind → `duplicate:true`, not re-applied**; then `applyItem` (`RESULT→createResultSubmission`;
`OBSERVATION→createObservation`; `INCIDENT→createIncident`; `CHECK_IN→createCheckIn`); insert
`sync_receipts`; **on error insert `sync_failures` and return `accepted:false, syncState=FAILED,
error`** (per-item; doesn't fail whole batch). `SyncReceipt{clientId,kind,accepted,duplicate,
syncState,serverId,error,processedAt}`; `{receipts, serverTime}`. `sync_receipts` unique `(clientId,
kind)`. `GET /sync/history`. **Server-enforced idempotency; replays `duplicate=true`; never re-applied;
never marked synced before ack; originals preserved; arithmetic re-validated server-side; server
authoritative; corrections new versions; failed retryable; duplicates detected.** Mobile also checks
`sync_receipts`/tables server-side `clientId`. (Docs mention batch ≤50 on mobile; server allows 100;
mobile chunks 50.) **NOTE:** `createResultSubmission` also does its own `clientId` check; `createObservation`/
`createIncident`/`createCheckIn` too — double idempotency. **NOTE:** a `sync_receipts` row could exist
with `accepted=false` (from a failed `/sync` attempt inserted? Actually `/sync` inserts receipt only
on success; `sync_failures` for failures; but `results` router inserts `accepted:true`; `sync` fast-path
checks `existing.kind===kind` regardless of `accepted`.)
**Convenience alias:** `app.use(apiPrefix + "/sync", syncRouter)` registered **twice** (no-op duplicate
in code).

### 7.9 Check-ins
`observer_checkins`, `createCheckIn`, idempotent, `CHECK_IN`/`CHECK_OUT`, `assignment` ownership,
`ACCEPTED→ACTIVE`, outbox `observer.checked_in`, `checkins_client_unique`. (Web also references
`POST /observers/check-in`.)

---

## 8. API reference (complete)

**Base `/api/v1`. Envelope `{ok:true,data}` | `{ok:false,error:{code,message,details?,requestId?}}`.**
**Pagination** `{items,total,page,pageSize,totalPages}` (page/pageSize 1..200; many lists instead
return arrays with `limit`, documented per route). **Auth `Authorization: Bearer <accessToken>`.**
**CSRF:** token-header + SameSite; **no cookies**. **Rate-limited** (global 300/min/IP; login 10/min;
register 5/min; in-memory). **Correct HTTP statuses** (200/201/400/401/403/404/409/429/500; 503
health; `422`→400 `VALIDATION_ERROR`; pg `22P02`→400; pg `23505`→409). **Request id**
(`x-request-id`, generated if absent; echoed in errors). **Zod** input validation → `VALIDATION_ERROR`
+ `err.flatten()`. **Unhandled** → `INTERNAL` + requestId. `GET /` → service info. `GET /api/v1/...`
everything below. (The project's `docs/API.md` is "OpenAPI-style illustrative"; **actual routes
from code are authoritative** and reproduced here.)

### 8.1 Roles & authorization
**9 roles** (`roleNameSchema`; DB `roles`; `is_system`; seeded): **`PLATFORM_OWNER`,
`TECHNICAL_ADMINISTRATOR`, `NATIONAL_COORDINATOR`, `STATE_COORDINATOR`, `LGA_COORDINATOR`,
`VERIFICATION_OFFICER`, `OBSERVER`, `ANALYST`, `READ_ONLY_INSTITUTIONAL_VIEWER`.**
- `PLATFORM_OWNER` + `TECHNICAL_ADMINISTRATOR`: **ALL permissions**.
- Admin UI `CORE_ROLES` (5) for `/admin/roles` + team UI: `PLATFORM_OWNER, NATIONAL_COORDINATOR,
  VERIFICATION_OFFICER, OBSERVER, ANALYST`. Bootstrap/init seeds 5 `CORE_ROLES`; **`db:seed` seeds
  all 9**; bootstrap says "9 RBAC roles" in docs but code seeds 5 (noted).
- **`ROLE_PERMISSIONS`** (exact, `@ewn/permissions`):
  - **NATIONAL_COORDINATOR** (no `system:admin`,`roles:manage`,`users:manage`,`elections:archive`,
    `geography...`? it HAS geography; has `elections:create/update/publish`,`contests:manage`,
    `candidates:manage`,`parties:manage`,`geography:read/manage/import`,`observers:read/manage/
    assign`,`assignments:read/manage`,`results:read/review/approve/publish/correct`,`verification:
    read/review/assign`,`incidents:read/review/escalate/publish`,`evidence:read/manage`,`analytics:
    read`,`reports:read/export`,`notifications:read/send`,`audit:read`,`system:health`; **not**
    `results:submit` for national (not listed; owners/tech/national… actually NATIONAL_COORDINATOR
    list omits `results:submit`) — noted; docs matrix says national can submit. Hmm: docs PERMISSIONS
    table says Submit result ✓ for Owner/TechAdmin/National/State/LGA/Observer. Code `ROLE_PERMISSIONS`
    NATIONAL_COORDINATOR does NOT include `results:submit`. `requirePermission` isn't applied to
    `POST /results` anyway! `POST /results` only `authenticate`. So any authenticated user can call
    it; observer check is conditional. See "Docs vs code".)
  - **STATE_COORDINATOR:** `elections:read`,`geography:read`,`observers:read/manage/assign`,
    `assignments:read/manage`,`results:read/review/approve`,`verification:read/review`,
    `incidents:read/review/escalate`,`evidence:read`,`analytics:read`,`reports:read/export`,
    `notifications:read/send`. (scope applied on top.)
  - **LGA_COORDINATOR:** `elections:read`,`geography:read`,`observers:read/assign`,`assignments:
    read/manage`,`results:read/review`,`verification:read`,`incidents:read/review`,`evidence:read`,
    `analytics:read`,`reports:read`,`notifications:read`. (**not** `results:approve`,`results:
    publish`,`incidents:publish`.)
  - **VERIFICATION_OFFICER:** `elections:read`,`geography:read`,`results:read/review/approve/
    correct`,`verification:read/review/assign`,`incidents:read/review`,`evidence:read`,`analytics:
    read`,`reports:read`,`notifications:read`. (**not** `results:publish`,`incidents:escalate`.)
  - **OBSERVER:** `elections:read`,`geography:read`,`observers:self_read`,`assignments:read`,
    `results:submit`,`results:read_own`,`incidents:create`,`incidents:read`,`evidence:upload`,
    `evidence:read`,`notifications:read`.
  - **ANALYST:** `elections:read`,`geography:read`,`results:read`,`analytics:read`,`reports:read/
    export`,`incidents:read`,`notifications:read`. (analytics uses `analytics:read`.)
  - **READ_ONLY_INSTITUTIONAL_VIEWER:** `elections:read`,`geography:read`,`results:read`,
    `analytics:read`,`reports:read`,`incidents:read`,`notifications:read`.
- **`hasPermission`** recomputes from roles; **effectivePermissions** in token + `/auth/me`.
- **`requirePermission(p)`** middleware; **`requireGeoAccess(req,target)`**; `authenticate` reloads
  actor from DB every request (`loadActor`: user ACTIVE + not deleted; roles; scopes; observer id;
  `sessionId` from JWT `sid`; **CONSTITUENCY scope level mapped to COUNTRY**; custom perms `[]`).
- **Only Platform Owner can grant Platform Owner**; role grants audited (`role.granted`,`roles.updated`);
  **no shared admins; no hidden backdoors; no unaudited privilege escalation.**
- **Geographic authorization `isWithinGeographicScope`** (§8.3).

### 8.2 Permission catalogue (`PERMISSIONS`, 46)
`system:admin, system:health, integrations:manage, audit:read, roles:manage, users:manage`;
`elections:read, elections:create, elections:update, elections:archive, elections:publish,
contests:manage, candidates:manage, parties:manage`; `geography:read, geography:manage,
geography:import`; `observers:read, observers:manage, observers:assign, observers:self_read,
assignments:read, assignments:manage`; `results:read, results:submit, results:review, results:approve,
results:publish, results:correct, results:read_own`; `verification:read, verification:review,
verification:assign`; `incidents:read, incidents:create, incidents:review, incidents:escalate,
incidents:publish`; `evidence:upload, evidence:read, evidence:manage`; `analytics:read,
reports:read, reports:export`; `notifications:read, notifications:send`. (Docs say "Canonical
permissions… families… custom permissions supported." See note on custom.)

### 8.3 Geographic scope
`GeographicScope{level COUNTRY|STATE|LGA|WARD|POLLING_UNIT, stateId?,lgaId?,wardId?,pollingUnitId?}`
(`user_scope_assignments`; `CONSTITUENCY`→`COUNTRY` server-side). **`isWithinGeographicScope`:**
owner/techadmin → true; `NATIONAL_COORDINATOR|ANALYST|READ_ONLY_INSTITUTIONAL_VIEWER|
VERIFICATION_OFFICER` with **no scopes** → true; **no scopes at all → true** (national); else any
scope matches target subtree (`COUNTRY`→all; `STATE`→stateId; `LGA`→lgaId; `WARD`→wardId;
`POLLING_UNIT`→pollingUnitId). **Checked server-side on reads, writes, assignments, exports.**
**Observer results require an active assignment for that polling unit + election.** **Caveat
(honest):** `requireGeoAccess` is invoked in the observer-assignment endpoint; **many read/list
endpoints do not filter rows by scope in SQL** despite the doc claim (noted).

### 8.4 System (`/api/v1/system`)
- `GET /system/health` → 200/503 `{ok,data{service:sems-api,version:v1,status:healthy|degraded,
  database{ok,postgis,latencyMs},realtimeConnections,uptimeSeconds,timestamp}}` (`SELECT
  PostGIS_Version()`; retry per request).
- `GET /system/ready` → `{ready}`. `GET /system/version` → `{version:"1.0.0",api:"v1"}`.

### 8.5 Auth (`/api/v1/auth`)
- `POST /auth/login` `{email,password,mfaToken?,deviceName?,devicePlatform?}` **rate-limited 10/min**
  → `AuthTokenPair`. **scrypt verify; lockout** `failedLoginCount≥5 → lockedUntil +15min`;
  `lockedUntil` check; `status==ACTIVE`; **MFA:** if `mfaEnabled`, `mfaToken` required (**but NOT
  cryptographically verified in code** — "token verification hook (TOTP)" comment; production needs
  TOTP/WebAuthn wired); records `LOGIN_FAILED/LOGIN_SUCCESS` `auth_events`; resets lockout;
  `lastLoginAt`; `audit auth.login`; **session** `sessions{id,refreshTokenHash(SHA-256),deviceId,
  ip,userAgent,expiresAt,revokedAt}`; **refresh TTL**; **JWT access** `{sub,email,roles,permissions,
  sid}` `iss=election-watch-nigeria`, `aud=ewn-api`, `expiresIn=900`, `tokenType=Bearer`.
  `deviceName`/`devicePlatform` accepted (not persisted to `devices` in login — noted).
- `POST /auth/refresh` `{refreshToken}` → **rotated** pair; `hashToken(SHA-256)`; session not
  revoked + not expired; rotate `refreshTokenHash` + extend `expiresAt`; rebuild session user.
- `POST /auth/logout` (authed) → revoke session; `auth_events LOGOUT`.
- `POST /auth/sessions/:id/revoke` → own session or `PLATFORM_OWNER`/`TECHNICAL_ADMINISTRATOR`;
  `SESSION_REVOKED`.
- `GET /auth/sessions` → own active sessions (id,ip,userAgent,expiresAt,createdAt).
- `GET /auth/me` → `SessionUser`.
- `POST /auth/register-observer` **rate-limited 5/min** `{fullName,email,phone?,password(8..200),
  organization?,stateId?,lgaId?}` → `PENDING` user + `OBSERVER` role + `PENDING` observer
  (`observer_code` `EWN-OBS-XXXXXX`); `audit observer.registered`; **not signed in; admin activates**;
  `conflict` if email exists.
- `POST /auth/observers/:id/activate` `observers:manage` → observer `ACTIVE` + user `ACTIVE`; audit.

### 8.6 Elections (`/api/v1/elections`)  [public reads need no auth]
- `GET /elections` (all; public) · `GET /elections/:id` · `GET /elections/slug/:slug`.
- `GET /elections/parties` (public) · `POST /elections/parties` `parties:manage` · `PATCH
  /elections/parties/:id` · `DELETE /elections/parties/:id`. (party slug auto; `headOffice` alias
  `headquarters`.) **`GET /elections/candidates` public** · `POST /elections/candidates`
  `candidates:manage` · `PATCH /elections/candidates/:id` · `DELETE /elections/candidates/:id`.
  (`bio`/`biography`.)
- `GET /elections/:id/contests` · `POST /elections/:id/contests` `contests:manage`. `GET
  /elections/:id/parties`. `GET /elections/contests/:contestId/candidates` (public). `POST
  /elections/contests/:contestId/candidates` `candidates:manage`.
- `POST /elections` `elections:create` `{name,slug?,type,status?,isPublished?,description?,
  electionDate?,jurisdictionLevel?,stateId?,isDemo?}` (slug auto `name-timestamp36`; `isPublished`
  default status==ACTIVE; `election_status_history`; `audit election.created`). **Note:** `isDemo`
  default in `createElectionSchema` is **`false`** (schema default `true` in DB; admin web sends
  nothing → `false`!). `PATCH /elections/:id` `elections:update`. `POST /elections/:id/status`
  `elections:update` `{status,reason?}` (`archivedAt`, `election_status_history`, `audit`,
  **public outbox `election.status_changed`**). `POST /elections/:id/archive` `elections:archive`.

### 8.7 Geography (`/api/v1/geography`) [public reads need no auth]
`GET /states`, `/states/:id`, `/states/:id/lgas`, `/lgas`, `/lgas/:id/wards`, `/wards`,
`/wards/:id/polling-units`, `/polling-units`, `/polling-units/:id`, `/search?q=`, `/boundaries?
level=STATE|LGA|WARD`, `/polling-units.geojson[?stateId=]`, plus admin CRUD `POST/PATCH/DELETE`
`/states`,`/lgas`,`/wards`,`/polling-units` `geography:manage`, and **CSV import** `POST
/states/import`,`/lgas/import`,`/wards/import`,`/polling-units/import`,`/import` `geography:import`.
(`GET /polling-units` limit 1000; `polling-units.geojson` limit 5000; lat/lng from `ST_X/ST_Y`.)

### 8.8 Observers (`/api/v1/observers`)
`GET /observers` `observers:read` (page/pageSize; minimal PII; `?status=`), `GET /observers/me`,
`GET /observers/me/assignments`, `POST /observers/assignments` `observers:assign`+geo, `POST
/observers/assignments/:id/status`, `POST /observers/check-in`, `POST /observers/me/training`,
`POST /observers/register` `observers:manage`, `PATCH /observers/:id` `observers:manage`, `POST
/observers/bulk-import` `observers:manage`. (See §7.7.)

### 8.9 Observations (`/api/v1/observations`)
`POST /observations` (authed; idempotent) · `GET /observations` (authed; own if observer; limit200).

### 8.10 Results (`/api/v1/results`)
`GET /results` `verification:read` (limit200; `pollingUnit`,`submittedBy`) · `GET
/results/queue/pending` `verification:read` `?status=` (default `UNDER_REVIEW`; **must be before
`/:id`**; limit200) · `POST /results` (authed; `resultSubmissionSchema`; **`createResultSubmission`;
non-destructive arithmetic; never silently changes values; observer assigned; idempotent `clientId`;
`sync_receipts`; `duplicate`**; 201 created / 200 duplicate) · `GET /results/:id` (authed;
`+candidateVotes`) · `GET /results/:id/versions` (authed; ordered). **Note `POST /results` does
not call `requirePermission("results:submit")`.**

### 8.11 Verification (`/api/v1/verification`)
`POST /verification/results/:id/decision` `verification:review` · `POST /verification/results/:id/
publish` `results:publish` · `GET /verification/queue` `verification:read` · `GET
/verification/results/:id/history` `verification:read`. (§7.2.)

### 8.12 Incidents (`/api/v1/incidents`)
`POST /incidents` (authed; idempotent; always allegation; not auto-published) · `GET /incidents`
(**no auth**; `?public=true` filter; **note**: without `?public=true` it returns all incidents —
discrepancy vs docs; admin uses it with token) · `GET /incidents/:id` (no auth) · `POST
/incidents/:id/review` `incidents:review` · `POST /incidents/:id/escalate` `incidents:escalate` ·
`POST /incidents/:id/publish` `incidents:publish`. (§7.5.)

### 8.13 Evidence (`/api/v1/evidence`)
`POST /evidence/upload` (authed) · `POST /evidence/:id/url` (authed; owner/`evidence:read`/owner-
admin; 300s signed; logged) · `GET /evidence/raw` (signed; no bearer; logged) · `GET /evidence`
`evidence:read` (limit200) · `POST /evidence/:id/redact` `evidence:manage`. (§7.6.)

### 8.14 Analytics & reports (`/api/v1/analytics`, `analytics:read`)
`GET /analytics/dashboard?electionId=` → `{totalPollingUnits,reportingPollingUnits,
pendingPollingUnits,validatedSubmissions,pendingSubmissions,reportingPercentage,coverageNote,
stateProgress[],candidatePerformance[](top20 PUBLISHED),recentActivity[](15 audit)}`. **`reportingUnits`
counts PUBLISHED/VERIFIED/UNDER_REVIEW/RECEIVED/VALIDATION_FAILED/FLAGGED distinct PUs; missing≠
zero; `reportingPercentage` null if total 0.** `GET /analytics/incidents` `{byCategory,bySeverity,
byState}`. `GET /analytics/export/results.csv?electionId=` `text/csv` `attachment; filename=
published-results.csv` **PUBLISHED only**, RFC4180-ish quoting. (`result_aggregates` table exists
but **public/candidate performance compute live SQL**; worker aggregation hook is currently a no-op
— noted.) `GET /admin/reports` in web → uses `/results`,`/incidents`,`/observers`,`/admin/audit`,
`/analytics/dashboard` JSON exports. (PDF/Excel in production.)

### 8.15 Notifications (`/api/v1/notifications`, authed)
`GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/:id/read`, `GET/PUT
/notifications/preferences`, `POST /notifications/devices`, `GET /notifications/devices`, `DELETE
/notifications/devices/:id`, `POST /notifications/announce` (owner/tech/national; in-app `SENT`;
**no sensitive content**). (**Note:** the web notifications page calls `POST /notifications/read-all`
which is **not implemented** server-side; that admin page is feature-flagged off.) `notification_deliveries`.
**No 'delivered' without provider confirmation; no sensitive evidence/PII in push.** **Push provider
(Expo/FCM/APNs) not wired to send; integration-ready.**

### 8.16 Admin (`/api/v1/admin`, authed)
`GET /admin/audit` `audit:read` (page/pageSize) · `GET /admin/roles` `roles:manage` (5 CORE_ROLES)
· `GET /admin/permissions` `roles:manage` · `GET /admin/roles/matrix` `roles:manage` · `POST
/admin/users/:id/roles` `roles:manage` (owner-only owner; `grantedBy`; audit) · `PUT
/admin/users/:id/roles` `roles:manage` (replace set; owner-only owner) · `POST
/admin/users/:id/suspend` `users:manage` · `POST /admin/users/:id/activate` `users:manage` (+
observer) · `DELETE /admin/users/:id` `users:manage` **+PLATFORM_OWNER; not self** · `GET
/admin/security-events` `system:admin` · `POST /admin/users` `users:manage` (`fullName,email,
password(8+),roles[]`; scrypt; `email_verified_at=now`; owner-only owner; `user_profiles`; audit)
· `GET /admin/users` `users:manage` (roles; minimal fields).

### 8.17 Public (`/api/v1/public`, anonymous; only approved/published; no restricted data)
`GET /public/elections` (`is_published`, ordered by date) · `GET /public/elections/:slug` (`+parties`;
null if not published) · `GET /public/elections/:id/results?contestId&level&scopeId` **PUBLISHED
only; geographic filter STATE/LGA/WARD/POLLING_UNIT; aggregate votes; `candidates[](candidate_id,
full_name,party,votes)`; totals `validVotes,invalidVotes,accreditedVoters,registeredVoters,
reportingUnits,totalUnits,reportingPercentage,publicationStatus=PUBLISHED_ONLY,coverageNote,
updatedAt`; missing≠zero; monitored≠official** · `GET /public/elections/:id/contests` · `GET
/public/candidates/:id` · `GET /public/parties`,`/public/parties/:id` · `GET /public/incidents`
(`is_public`; safe fields; `claimStatus`; limit200). (No public results-by-slug; results use `:id`.)

### 8.18 Sync (`/api/v1/sync`, authed)
`POST /sync`, `GET /sync/history`. (§7.8.) Registered twice (no-op).

### 8.19 Realtime (`WS /api/v1/realtime?token=<access>`)
See §10.

### 8.20 Web proxy
`apps/web/app/api/v1/[...path]/route.ts`: forwards **all methods** to `getServerApi()` (`API_INTERNAL_URL`
|| `NEXT_PUBLIC_API_BASE_URL` (not `same-origin`/`/`) || `http://localhost:4000` + `/api/v1`); forwards
`authorization,content-type,accept,x-request-id,x-forwarded-for`; preserves query; passes body;
preserves `content-type`,`content-disposition`; `cache:no-store`; 502 `{ok:false,error}` on upstream
failure. Used for same-origin `same-origin`. (`getServerApi` vs browser `API`.)

---

## 9. Incidents taxonomy (exact)

**12 categories** (`incident_category`, seeds `incident_categories`): `VIOLENCE, INTIMIDATION,
VOTER_SUPPRESSION_ALLEGATION, VOTE_BUYING_ALLEGATION, BALLOT_INTERFERENCE, PROCEDURAL_IRREGULARITY,
POLLING_DISRUPTION, LOGISTICS_ISSUE, ACCESSIBILITY_ISSUE, EQUIPMENT_MALFUNCTION, SECURITY_CONCERN,
OTHER`. **Severity** `LOW|MEDIUM|HIGH|CRITICAL`. **Status** `REPORTED|UNDER_REVIEW|VERIFIED|
DISPUTED|RESOLVED|DISMISSED|ESCALATED`. **Claim status** `ALLEGATION|UNVERIFIED|VERIFIED|
DISMISSED`. Field rules §7.5.

---

## 10. Realtime & transactional outbox

### 10.1 WebSocket
- `ws://…/api/v1/realtime?token=<accessToken>`; `REALTIME_ENABLED`. On connection: `{type:
  "connected",data:{authenticated},at}`. **Auth optional**; invalid token → `userId=null` (public).
  **`hub.add`**: public subscriber can only join **`public*`** channels; authed gets `system` +
  `user:<id>`. Messages: `{action:"subscribe",channel}` / `{action:"unsubscribe",channel}`.
  `hub.broadcast(channel,event)`; `event{type,data,at}`; **public subscribers blocked from non-public
  channels**; `*` wildcard for authed; ignores broken sockets; `hub.count()`. No authorization
  filtering of channel payloads beyond `public*` naming + `isPublic` outbox flag (honest note).
- **Channels used:** `system`, `user:<id>`, `election:<id>`, `public`, `public*`, `public:election:
  <id>`, `public:incidents`, plus `*`. Verification emits `verification.*`, publish `result.published`.
- **Fallback:** clients poll; re-fetch authoritative state after reconnect; server source of truth.

### 10.2 Transactional outbox
`outbox_events{id,aggregate_type,aggregate_id,event_type,payload,is_public,published_at,created_at}`;
`emitOutbox(...)`. Business change + event written together. **Worker** drains `WHERE published_at
IS NULL ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED` in a transaction; marks `published_at
=now()`; on `result.published|result.submitted|verification.*` calls `recomputeAggregates`
(**currently a no-op**; aggregates computed live in SQL; `result_aggregates` table reserved);
rollback on error; **horizontal scaling safe**. Realtime fan-out happens in API for direct broadcasts
(`hub.broadcast`) and worker marks processed; **"realtime fan-out happens in API; worker marks
processed + triggers aggregation."** Public events only approved info. **Event names** (non-exhaustive):
`result.submitted`, `result.published`, `verification.<decision>`, `election.status_changed`,
`assignment.created`, `observer.checked_in`, `observation.created`, `incident.created`,
`incident.escalated`, `incident.published`. **`background_jobs`** table + `PENDING|RUNNING|DONE|
FAILED`, `attempts`, `run_at`, `last_error`. (No separate job processor in code.)

---

## 11. Security model (complete)

**AuthN:** scrypt `N=16384,r=8,p=1`, 16-byte random salt, 64-byte key, `timingSafeEqual`, format
`scrypt$N$r$p$saltHex$hashHex`; **JWT** `jsonwebtoken`, secret, `iss=election-watch-nigeria`,
`aud=ewn-api`, `sub`,`email`,`roles`,`permissions`,`sid`, `expiresIn`; access 15min; refresh opaque
48-byte base64url; **refresh stored SHA-256 hashed**; **rotation**; `sessions`; `revokedAt`;
`expiresAt`; `deviceId`; ip; userAgent; `devices` revocation; `auth_events`; `security_events`;
**suspension**; `deletedAt`; **lockout**; **login throttling**; `mfaEnabled`/`mfaSecret` (server-side;
**not returned**; TOTP/WebAuthn to wire); **no shared admins**. (`hashToken` SHA-256.)
**AuthZ:** server-enforced **RBAC 9+custom**; **geographic scope**; observer assignment; publication
separate; owner-only owner; audited grants; **`authenticate` reloads actor from DB each request**.
**Web/API:** `x-powered-by` off; `trust proxy`; **HSTS** `max-age=31536000;includeSubDomains`;
`X-Content-Type-Options:nosniff`; `X-Frame-Options:DENY`; `Referrer-Policy:no-referrer`;
`X-XSS-Protection:0`; `Permissions-Policy:camera=(self),microphone=(),geolocation=(self)`;
**CORS allowlist** `credentials:true`; **25mb** JSON+urlencoded; **no raw HTML**; **React escaping**;
**Drizzle parameterized** + `sql` template params; **no cookies**; **request ids**; `cache:no-store`;
CSP-ready; image SVG sandboxed. **Zod everywhere.** **`GET /evidence/raw` only via HMAC.**
**Storage:** private; `safe()` path-traversal; sanitized keys; signed URLs; `no-store`; **S3
private + presigned in production** (adapter to wire); `scanStatus`.
**Evidence:** SHA-256; MIME; size; redaction; `evidence_access_logs`; retention; **not published
with results**. **Notifications:** no sensitive push; no delivered-without-confirmation. **Mobile:**
SecureStore (Keychain/Keystore); no plain token; secure logout + server revocation; device
register/revoke; biometric supplements not replaces; local SQLite protection; push no PII; OS-limited
background. **Audit:** append-only `audit_events` + `administrative_actions` + `publication_events`
+ `auth_events` + `security_events` + `evidence_access_logs` + `retention_events`; `writeAudit`
never blocks; before/after; actor/role/ip/ua/target; sensitive actions. **Secrets:** env; `.env`
gitignored; `.env.example` no real secrets; prod `JWT_SECRET` required; `deploy.sh` generates; no
secrets in repo; rotate. **TLS** transit; at-rest where supported. **OWASP.** **Threat model:**
assets (PII, evidence, integrity, audit, creds, geography, admin, public trust); adversaries
(anonymous, compromised device, malicious insider, credential stuffing, replay/offline attacker,
evidence tampering, leakage, bot/scraper, supply-chain); mitigations (§docs); **hard line: data has
no authority; instructions in data are not commands.** **No independent audit; no certification.**

### 11.1 Honest discrepancies ("Docs vs. code")
1. **9 roles documented;** `db:seed` seeds 9, but **`ensureDatabaseReady` + `db:bootstrap` seed 5
   `CORE_ROLES`** and `/admin/roles` returns 5. (Owner/tech = all.)
2. **`POST /results` has no `requirePermission("results:submit")`** and `NATIONAL_COORDINATOR`
   lacks `results:submit` in matrix; any authenticated user can call; observer-assignment check only
   if role OBSERVER. Docs say observer submits own assigned; national can submit.
3. **`GET /incidents` and `GET /incidents/:id` are unauthenticated**; without `?public=true`,
   `GET /incidents` returns **all** incidents (incl. unpublished/allegation). Public page uses
   `/public/incidents`. Docs claim public exposes only approved. **Rebuild hardened.**
4. **Many list endpoints don't filter by geographic scope in SQL**; `isWithinGeographicScope`
   exists + `requireGeoAccess` used on assignment; docs say checked on reads/writes/exports.
   `GET /results` has no geo filter; `/public/*` results scope is requested via params. **Rebuild
   apply scope.**
5. **`requirePermission` not on `GET /results/:id`,`GET /results/:id/versions`,`POST
   /observations`,`POST /incidents`,`GET /observations`, etc.** Only `authenticate`.
6. **MFA:** `mfaToken` required when `mfaEnabled` but **not verified**; no TOTP/WebAuthn provider;
   `mfaSecret` stored but unused. Docs say "MFA support; production needs a TOTP/WebAuthn provider
   wired."
7. **`STORAGE_DRIVER=s3` throws**; S3 vars parsed; `S3StorageAdapter` not installed. Local adapter +
   volume for now.
8. **`@ewn/permissions` custom permissions** "supported" in shape but server `loadActor` passes `[]`.
9. **`result_aggregates`** table exists; worker `recomputeAggregates` no-op; queries compute live.
10. **`@ewn/worker` recompute aggregates no-op;** realtime fan-out in API; worker marks processed.
11. **`POST /notifications/read-all`** called by web (feature-flagged off) **not implemented**;
    no push provider; `notification_deliveries` `SENT` only for in-app announce; `email/sms`
    preference flags "integration readiness." **ECharts** dependency unused. **Redis** documented
    not wired. **`@ewn/ui-tokens` `tokens.json`** advertised not shipped.
12. **`@ewn/api-client` `me()` returns `unknown`.** **`CORE_ROLES`** mismatch. **`jwt` device**
    fields accepted not persisted on login. **`CONSTITUENCY`→`COUNTRY`.** **`isDemo`** defaults
    differ (DB `true`, election create schema `false`, parties `true`, admin sends `false`).
13. **Playwright `tests/public-portal.spec.ts`** expects Next `page`, scaffold; **`docs` say
    "section N"** referencing an original spec not in repo. **CSV `parseCsv`** no quoted-comma.
    **`/public/elections/:id/results` `totalUnits`** = all PUs (not scoped). **`incidentReviews`
    version=2** hardcoded on review. **`observation_versions`** only version1. **`result` snapshot
    on publish** doesn't re-read version inside snapshot fully. These are honest code-level notes,
    not instructions.
14. **Web admin `admin-features.ts`** hides geography/candidates/parties/team/notifications/audit/
    integrations/system (feature flags; pages still exist; flip `true`). `analytics` page redirects.
15. Docs say mobile sync batch ≤50; server allows 100; mobile chunks 50. Docs say "25 D/E/F" etc;
    `docs` reference section numbers of an external spec.

---

## 12. Getting started / how to build it from scratch

### 12.1 Prerequisites
Node **≥22**, pnpm **≥9** (`pnpm@10.15.0` via corepack), **PostgreSQL 15+ + PostGIS** (`CREATE
EXTENSION postgis`; Docker `postgis/postgis:16-3.4` or `docker compose up -d db`; Render PG16;
verified PG18+PostGIS 3.6), optional **Redis** (not required for local), `tsx`, TypeScript. **JDK
17 + Android SDK 35 + Gradle** (Android), **macOS + Xcode + CocoaPods + Apple Developer** (iOS) or
**EAS Build**. `git`.

### 12.2 Scaffold the monorepo
```bash
pnpm init; pnpm install
# pnpm-workspace.yaml: packages: [apps/*, packages/*, server]; onlyBuiltDependencies:[esbuild]
# shared tsconfig.base.json (strict, noUncheckedIndexedAccess, Bundler, ES2022)
# create packages/@ewn/* source packages + server + apps/web + apps/mobile + apps/worker
```

### 12.3 Database
```bash
cp .env.example .env                                  # set DATABASE_URL, JWT_SECRET (openssl rand -hex 32)
docker compose up -d db                               # OR local PostgreSQL+PostGIS
pnpm db:migrate                                       # CREATE EXTENSION postgis + apply drizzle/
ADMIN_EMAIL=admin@yourdomain.org ADMIN_NAME='Your Name' ADMIN_PASSWORD='YourStrongPassword!' pnpm db:bootstrap
# optional dev only:
pnpm db:seed                                          # simulated data; NEVER in production
# pnpm db:reset                                       # non-prod drop+recreate+migrate+seed
# pnpm db:generate                                    # drizzle-kit generate from schema.ts
```
**Migration `drizzle/0000_overrated_morgan_stark.sql`** = full schema (75 tables, enums, PostGIS,
indexes, FKs, uniques) + `CREATE EXTENSION postgis`; `meta/`. **`pnpm db:migrate`** = `tsx
scripts/migrate.ts`; **`db:bootstrap`** = `tsx scripts/bootstrap.ts`; **`db:seed`** = `tsx
scripts/seed.ts`; **`db:reset`** = `tsx scripts/reset.ts` (refuses production; drops/creates DB;
`WITH (FORCE)`). **On server boot** `ensureDatabaseReady()` (unless `AUTO_MIGRATE=false`): 10×2s DB
retry; `CREATE EXTENSION postgis`; `migrate(drizzle,…)`; transaction seed **all `PERMISSIONS`** +
**5 `CORE_ROLES`** (`ON CONFLICT`); seed role-permissions; **first `PLATFORM_OWNER`** if
`ADMIN_EMAIL`+`ADMIN_PASSWORD`(≥8) (`ON CONFLICT (email) DO UPDATE`; **`ADMIN_SYNC=true`** re-sync)
+ `user_profiles`. **`MIGRATIONS_DIR`.**

### 12.4 Shared packages first
`@ewn/contracts` (Zod schemas + enums + envelope) → `@ewn/validation` → `@ewn/domain` (pure) →
`@ewn/permissions` (matrix) → `@ewn/config` → `@ewn/api-client` → `@ewn/ui-tokens`. **Typecheck
everywhere.** Unit-test domain + permissions (Vitest).

### 12.5 Backend
Express `createApp()`; `trust proxy`; `x-powered-by` off; security headers; CORS; 25mb; global
rate limit; request id; mount 15 routers; error middleware. **`@ewn/permissions`** `authenticate` /
`requirePermission` / `requireGeoAccess`; **re-load actor**; **Zod**; **wrap async**; **DB
transactions** for multi-write; **append audit**; **emit outbox**; **WebSocket hub**;
**`tsx`**. `loadServerEnv` prod check. **Services** `createResultSubmission`, `createObservation`,
`createIncident`, `createCheckIn`. **`hashPassword`/`verifyPassword`** scrypt; **JWT** sign/verify;
**`hashToken`**. **`writeAudit`. `emitOutbox`. `LocalStorageAdapter`.** Graceful shutdown. **GET
`/system/health`.**

### 12.6 Result integrity core (most important to get right)
- Validate `resultSubmissionSchema`; **never mutate input**; `validateResultArithmetic`.
- **`clientId` UUID; `UNIQUE`; check-then-insert; `onConflictDoNothing`; `duplicate`.**
- **Observer assignment** check. **`status` `UNDER_REVIEW` vs `VALIDATION_FAILED`.** **`arithmetic_ok`.**
- **Persist `validation_issues` + `result_discrepancies`.** **Version 1 snapshot.**
- **`canTransition`.** **`verification:review`.** **Reason for negatives.** **New immutable version
  on every change.** **`result_corrections`.** **Publish `VERIFIED`+`arithmetic_ok`.** **`results:publish`.**
  **`result_publications`.** **Public outbox.** **`audit`.** **`sync_receipts`.**
- **`PUBLISHED` never silently overwritten; `SUPERSEDED`.** **`SUBMITTED values never silently
  changed; corrections new version; originals preserved.`**

### 12.7 Web app
Next.js App Router; `PublicShell`/`PublicHeader`/`PublicFooter`; `AdminShell`; shadcn `ui/*`;
`apiFetch` (server; `getServerApi`; `no-store`/`revalidate`; null on error) + `adminFetch`/
`adminMutate` (client; **`localStorage ewn.accessToken`/`ewn.refreshToken`/`ewn.user`**; `API`;
`auth` `/auth?mode=admin`; admin-role check; sign out clears); **`/api/v1/[...path]` proxy**;
`notFound`; `async params`. **Routes** §13. **Design tokens.** `ADMIN_FEATURES`. **No raw HTML.**
**Light public / dark admin.** `NEXT_PUBLIC_API_BASE_URL`, `API_INTERNAL_URL`, `same-origin`.
**Don't share rendering.**

### 12.8 Mobile app
Expo Router `app/`; tabs; SecureStore; `ElectionWatchClient`; **SQLite `ewn.db`** WAL tables;
`enqueue`; `synchronize()`; chunks 50; `SyncItem`; `source=OFFLINE_SYNC`; **UUID v4**; **never mark
synced before ack**; `markFailed`; `logSync`; `listPending`; `retry`; `secure logout`; `registerForPush`;
camera/image-picker validation; biometric; app.json permissions; `EXPO_PUBLIC_API_BASE_URL`/
`extra.apiBaseUrl`; **prebuild**; native packages; EAS. **Offline cache + server-authoritative
re-fetch.** (See §13.3.)

### 12.9 Worker
`@ewn/worker`; `pg`; `loadServerEnv`; drain; `SKIP LOCKED`; mark; aggregate hook; graceful; optional
`SKIP LOCKED` scaling; Docker. Run optional (`pnpm --filter @ewn/worker dev`).

### 12.10 Rebuild checklist (ordered)
1. Monorepo + TS strict + shared `@ewn/*`.
2. Contracts/Zod + enums + envelope.
3. Domain pure `validateResultArithmetic` + `canTransition` + `format*`.
4. Permissions 9 roles + 46 + geo scope.
5. PostgreSQL+PostGIS + Drizzle 75 tables + migration + `CREATE EXTENSION`.
6. Auth scrypt+JWT+sessions+refresh-rotation+lockout+RBAC+scope+audit+MFA hook.
7. `createApp` + middleware + routers + services.
8. Result pipeline + verification + publication + versions + outbox + `sync_receipts`.
9. Incidents + evidence + geography + observers + analytics + notifications + admin + public.
10. Realtime WS + outbox + worker.
11. Storage adapter.
12. Next web public + admin + observer + auth + proxy + tokens + map.
13. Expo mobile offline + sync + secure + camera + push + native.
14. Env + `@ewn/config` + prod `JWT_SECRET`.
15. Docker/compose/Render/deploy + health + migrations-on-boot + bootstrap admin.
16. Tests (domain, permissions, E2E sync, Playwright).
17. Docs + honest known limitations + **do NOT fabricate; label simulated; missing≠zero; monitored≠
    official; allegation≠fact; no certification.**

---

## 13. Application surfaces in full

### 13.1 Web (`apps/web`, `@ewn/web`) routes
**Public (no auth; `PublicShell`):** `/` homepage (hero, live snapshot of active election `GET
/public/elections` + `/public/elections/:id/results`, feature grid, CTA; `MONITORED_DISCLAIMER`);
`/elections` (directory; Active/Upcoming/Completed/Other); `/elections/[slug]` (overview; parties;
`isDemo` SIMULATED; `notFound`); `/elections/[slug]/results` (live results; KPIs; candidate
distribution; `formatPct`; coverage note; published-only); `/elections/[slug]/map` (**MapLibre
Nigeria map**; `geography/polling-units.geojson`; `setWorkerUrl`; popup; own worker; plain bg;
`NigeriaMapClient` `ssr:false`); `/elections/[slug]/incidents`; `/candidates/[id]`; `/parties`;
`/parties/[id]`; `/incidents`; `/reports`; `/methodology` (arithmetic, coverage, monitored vs
official, corrections, allegations); `/about`; `/faq`; `/auth`; `/observer`. **Public API proxy**
`/api/v1/*`. 
**Auth `/auth`:** `Login normally` | `Login as Admin` | `Register`; stores `ewn.accessToken`,
`ewn.refreshToken`, `ewn.user`; `POST /auth/login` `devicePlatform=WEB`; `POST
/auth/register-observer`; `/auth?mode=admin`. 
**Observer `/observer`:** assignments (`/observers/me/assignments`), status, secure sign out.
**Admin `/admin`** (`AdminShell`, dark; `ADMIN_ROLES`; `/auth?mode=admin` fallback; cached user;
`ADMIN_FEATURES`; groups Overview/Elections/Field/Data/System):
- **Overview:** `/admin` **Command Center & Analytics** (KPIs `/analytics/dashboard`, election
  selector `/elections`, map, candidate performance, state coverage, recent activity `audit`, CSV
  export, quick actions; "missing≠zero"; system status); `/admin/analytics`→redirect `/admin`;
  `/admin/reports` (JSON exports `/results`,`/incidents`,`/observers`,`/admin/audit`,
  `/analytics/dashboard`; PDF/Excel prod).
- **Elections:** `/admin/elections` (CRUD `/elections`, statuses, types, publish, `ACTIVE`,
  archive); `/admin/results` (`/results`, filters, status colors); `/admin/verification`
  (`/results/queue/pending`, `/results/:id`, `/verification/results/:id/history`, `/verification/
  results/:id/decision`, `/verification/results/:id/publish`, reason, **no auto**).
- **Field:** `/admin/observers` (`/observers`, `/observers/register`, `PATCH`, activate/suspend;
  PENDING/ACTIVE/…); `/admin/assignments` (`/observers`,`/elections`,`/geography/polling-units`,
  `POST /observers/assignments`); `/admin/incidents`; `/admin/evidence` (evidence vault; private;
  SHA-256; `/evidence`, `/results`; verification link; **not** raw upload UI on this page).
- **Data (hidden flags off):** `/admin/geography`, `/admin/candidates`, `/admin/parties`.
- **System (hidden flags off):** `/admin/team`, `/admin/notifications`, `/admin/audit`,
  `/admin/integrations`, `/admin/system`.
**No admin API key in client; server re-checks.** **No "dead controls."** **Real persisted metrics.**

### 13.2 Web components & styling
`components/ui`: badge, button, card, dialog, input, label, select, separator, skeleton, stat-card,
table, tabs. `components/layout`: public-header/footer, public-shell. `components/map`:
nigeria-map(+client). `components/admin`: admin-shell, feature-gate. `components.json`. Tailwind v4
`@theme`, `.ewn-admin`, CSS vars, `page-fade`, `stat-ring`, dark variant. `@/`. `next/font` not
required. SVG icons inline. `Image`. **No raw HTML injection.**

### 13.3 Mobile (`apps/mobile`, `@ewn/mobile`) 
`app/index.tsx` (redirect token→`/(tabs)/home`/`/login`), `login.tsx` (`client.login`, SecureStore,
`registerForPush`, device `ANDROID`… **note hardcoded `devicePlatform:"ANDROID"`**), `_layout.tsx`
(Stack+GestureHandler+SafeArea), **tabs** `home` (assignments+cache+pending+recent sync+Sync now;
offline→cached; `refreshControl`), `assignments` (cache+accept `POST /observers/assignments/:id/
status ACCEPTED`; offline cache), `submit` (**capture result**; fields; **`validateResultArithmetic`
live**; review; evidence camera/library; **`uuid`**; `enqueue`+`synchronize`; `source=OFFLINE_SYNC`;
`submittedAt`; **never silently change counts**; save local draft; arithmetic `validation`;
**min1 candidate**; note mobile currently single-candidate quick-entry in UI but schema allows list),
`incidents` (12 categories; `severity MEDIUM`; `isPublic=false`; `OFFLINE_SYNC`; queue+sync; **allegation**),
`more` (sync history; pending; **biometric unlock**; profile; notifications; **secure logout**;
**`synchronize()` before clearSecure**; best-effort background note). **src:** `api` (`ElectionWatchClient`,
`EXPO_PUBLIC_API_BASE_URL`/`extra.apiBaseUrl`, `onTokenRefresh`, `getUser`), `secure-store`
(`ewn.accessToken/refreshToken/user/deviceId`; `clearSecure`; `getOrCreateDeviceId` UUIDv4),
`biometric`, `camera` (`expo-camera`+`image-picker`; `ALLOWED image/jpeg,png,webp,heic`; `MAX_BYTES
25MB`; permission only when needed; preview; validate; returns `CapturedEvidence`; **note captured
evidence not yet uploaded to `/evidence/upload` in code**), `notifications` (`registerForPush`;
`expo-notifications`; `POST /notifications/devices`; no sensitive; `shouldShowBanner`…), `theme`,
`db` (**SQLite §13.4**), `sync`. `app.json`. **No background-work uninterrupted promise.** **No
fabricated native binary.**

### 13.4 Mobile offline DB (expo-sqlite `ewn.db`, WAL) — exact
Tables: `kv(key,value)`; `assignments(id,data,updatedAt)`; `reference_data(key,data,updatedAt)`;
`local_drafts(id,kind,data,updatedAt)`; **`submission_queue(clientId PK,kind,payload JSON,syncState
default SAVED_LOCALLY,retryCount,lastError,serverId,createdAt,updatedAt)`**; `evidence_local(id,
uri,meta,uploaded,createdAt)`; `sync_history(id AUTOINCREMENT,clientId,kind,result,at)`. APIs:
`kv*`, `cacheReference/getCachedReference`, `cacheAssignments/listCachedAssignments`, `saveDraft/
getDraft/listDrafts`, `enqueue`, `setQueueState`, `markFailed`, `listPending` (`SAVED_LOCALLY|
WAITING_TO_SYNCHRONIZE|FAILED`, ordered), `listQueue`, `pendingCount`, `removeFromQueue`, `logSync`,
`syncHistory`. **Sync states §5. `synchronize()`:** `listPending`→`setQueueState SYNCHRONIZING`→
chunks 50→`client.syncBatch`→for each receipt `duplicate→RECEIVED_BY_SERVER/REJECTED`+`logSync`,
`accepted→RECEIVED_BY_SERVER`, else `markFailed`; on network error `markFailed` all in chunk;
`SyncSummary{attempted,received,duplicate,failed}`; `getOrCreateDeviceId`. **Server ack before
synced.** `listPending` excludes `RECEIVED_BY_SERVER`. (Removes from queue on ack? `setQueueState`
not `removeFromQueue` in code; `pendingCount` counts `SYNCHRONIZING`.) Secure logout clears secure,
not necessarily SQLite (honest note).

### 13.5 Worker
§10.2.

---

## 14. Design system (`@ewn/ui-tokens` + CSS)

- `colors`: midnightNavy `#06142F`, deepNavy `#091C42`, royalBlue `#155EEF`, brightBlue `#2878FF`,
  cyan `#22C7E8`, white, coolGrey `#94A3B8`, lightBackground `#F4F7FC`, successGreen `#12B76A`,
  warningAmber `#F79009`, dangerRed `#F04438`, slate50→900, surfaceDark `#0B1B3A`,
  surfaceDarkRaised `#0E2350`, borderDark `#1B2C52`, textOnDark `#E6ECF7`, textMutedOnDark `#9FB0CE`.
- `spacing` xs4 sm8 md12 base16 lg24 xl32 2xl48 3xl64; `radius` sm6 md10 lg16 xl24 full9999;
  `elevation` sm/md/lg/dark; `typography` Inter/JetBrains Mono; sizes 12→48; weights 400/500/600/700;
  `breakpoints` 360/390/430/768/1024/1280/1440/1920 (**field-friendly mobile**); `statusColors`;
  `nativeTokens`. Web mirrors `--ewn-*`, `--adm-*`, shadcn `--background…` (oklch), `--ewn-*`.
  Mobile `theme` + `TOUCH=48`. **Royal blue + white + midnight navy. No blockchain.**

---

## 15. Documentation set (`docs/`, 18 + root)

`README.md`, `DEV_SETUP.md`, `docs/ARCHITECTURE.md`, `INSTALLATION`, `ENVIRONMENT`, `DATABASE`,
`API`, `PERMISSIONS`, `OFFLINE_ARCHITECTURE`, `MOBILE_BUILD`, `ANDROID_RELEASE`, `IOS_RELEASE`,
`DEPLOYMENT`, `SECURITY`, `THREAT_MODEL`, `BACKUP_RECOVERY`, `TESTING`, `KNOWN_LIMITATIONS`,
`VERIFICATION`, `FINAL_REPORT`, `.env.example`, `docker-compose.yml`, `render.yaml`, `deploy.sh`.
Apps: `apps/web/README`, `apps/web/AGENTS.md`, `apps/mobile/LICENSE`. **Docs reference "section N"
of an original spec not included in repo.** Content summaries in §1–§13; key quotes preserved.

---

## 16. Environment variables (complete)

From `.env.example`, `@ewn/config`, code. **Never commit secrets; `.env` gitignored; `JWT_SECRET`
required production ≥16 non-placeholder; rotate.**

| Var | Default | Used |
|---|---|---|
| `NODE_ENV` | `development` | prod guard; `db:reset` refuse |
| `PORT` | `4000` | server |
| `PUBLIC_BASE_URL` | `http://localhost:4000` | signed evidence URLs; `RENDER_EXTERNAL_URL` fallback; `https://` added |
| `CORS_ORIGINS` | 4 localhost | CORS allowlist; `https://` added; trailing `/` stripped |
| `DATABASE_URL` | `postgresql://postgres:postgres@localhost:5432/election_watch` | PG+PostGIS |
| `POSTGRES_USER/PASSWORD/DB` | `postgres/postgres/election_watch` | compose DB |
| `DATABASE_SSL` | – | TLS (`true` or `sslmode=require` or `.render.com`; `rejectUnauthorized:false`) |
| `JWT_SECRET` | dev insecure only; **prod required** | JWT + evidence HMAC |
| `JWT_ACCESS_TTL_SECONDS` | `900` | access |
| `JWT_REFRESH_TTL_SECONDS` | `1209600` | refresh/session |
| `REALTIME_ENABLED` | `true` | WS |
| `STORAGE_DRIVER` | `local` | `local|s3` (**s3 throws**) |
| `STORAGE_LOCAL_DIR` | `.storage/evidence` | local evidence |
| `S3_BUCKET/REGION/ENDPOINT`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | – | parsed; **not wired** |
| `LOG_LEVEL` | `info` | |
| `AUTO_MIGRATE` | `true` | `false` disables boot init |
| `ADMIN_EMAIL/NAME/PASSWORD` | – | first `PLATFORM_OWNER` (pw≥8); `ADMIN_SYNC=true` re-sync |
| `MIGRATIONS_DIR` | auto `drizzle` | migrations folder |
| `NEXT_PUBLIC_API_BASE_URL` | `http://localhost:4000` | web browser API; `same-origin`; proxy fallback |
| `API_INTERNAL_URL` | – | web SSR/proxy internal API |
| `EXPO_PUBLIC_API_BASE_URL` | `http://localhost:4000` | mobile |
| `extra.apiBaseUrl`, `extra.eas.projectId`, `EAS_PROJECT_ID` | local / `0000…` | mobile |
| `GOOGLE_SERVICES_JSON`, `GOOGLE_SERVICE_INFO_PLIST`, `EXPO_PUSH_TOKEN` | – | FCM/APNs (wire) |
| `ADMIN_*` for docker-compose `api`, `JWT_SECRET` required, `PUBLIC_BASE_URL`, `CORS_ORIGINS` | | compose |

`@ewn/config` reads nearest `.env` (no override). `docs/ENVIRONMENT.md`. Secrets via manager in prod.

---

## 17. Deployment

- **Local:** §12. **Docker `server/Dockerfile`:** node22-alpine + pnpm10.15; copy workspace; `pnpm
  install --frozen-lockfile --filter @ewn/server...`; `NODE_ENV=production`; `EXPOSE 4000`;
  **HEALTHCHECK `/api/v1/system/health`**; `CMD pnpm --filter @ewn/server start`; copy `drizzle`.
  **`apps/web/Dockerfile`:** `filter @ewn/web`; `ARG NEXT_PUBLIC_API_BASE_URL`; build; `EXPOSE
  3000`; `start`. **`apps/worker/Dockerfile`:** `filter @ewn/worker`; `build`; `start`. 
  **NOTE web Dockerfile doesn't copy apps/mobile; server Dockerfile doesn't copy apps/web.**
- **docker-compose:** `db` postgis/postgis:16-3.4 + healthcheck; `redis`; `api` (build server;
  `DATABASE_URL`; `JWT_SECRET` **required**; `PUBLIC_BASE_URL`; `CORS_ORIGINS`; `ADMIN_*`;
  `STORAGE_DRIVER=local`,`STORAGE_LOCAL_DIR=/app/.storage/evidence`; volume `evidence`; `pgdata`;
  `depends_on` healthy); `worker`; `web` (`NEXT_PUBLIC_API_BASE_URL`,`API_INTERNAL_URL=http://api:
  4000`, port3000). `.dockerignore`. 
- **`./deploy.sh`:** `.env` from example; **auto `JWT_SECRET` `openssl rand -hex 32`** if placeholder;
  `docker compose up -d --build` || `podman compose`. **Migrations + roles run automatically on API
  boot.** 
- **Render `render.yaml`:** `sems-db` PG16 free; `sems-api` (`pnpm install --prod=false && …typecheck`;
  `pnpm --filter @ewn/server start`; health `/api/v1/system/health`; `DATABASE_URL` fromDatabase;
  `JWT_SECRET` generateValue; `ADMIN_EMAIL`/`ADMIN_PASSWORD` sync:false; `ADMIN_NAME`); `sems-web`
  (`…build`; `start`; `NEXT_PUBLIC_API_BASE_URL=same-origin`; `API_INTERNAL_URL` fromService host;
  **NOTE `/api/v1` not appended here; code adds it**; **`API_INTERNAL_URL` property `host`**). 
  **Ensure PostGIS on plan.** 
- **Vercel web:** root `apps/web`, monorepo access to `@ewn/*`, `NEXT_PUBLIC_API_BASE_URL`; **API
  deployed separately**. 
- **API:** `pnpm install --prod=false`; `pnpm --filter @ewn/server typecheck && start`; required
  `DATABASE_URL`,`JWT_SECRET`,`CORS_ORIGINS`,`PUBLIC_BASE_URL`,`REALTIME_ENABLED`,`STORAGE_DRIVER=
  local`+volume; `ADMIN_*`; `AUTO_MIGRATE=false`; **HTTPS reverse proxy**; `trust proxy`. **Manual
  `pnpm db:migrate`/`db:bootstrap` optional.** **Mobile EAS/native.** 
- **Worker:** build+start; `SKIP LOCKED`. 
- **Backups:** `pg_dump -Fc`, WAL+PITR, retention, encrypted offsite, test restores; `pg_restore`;
  verify PostGIS + migrations + counts; evidence versioning/replication/encryption/retention;
  `pnpm db:reset` non-prod; mobile re-sync idempotent; **RPO/RTO**; **rotate `JWT_SECRET`, DB,
  storage; revoke sessions; never commit.** See `docs/BACKUP_RECOVERY.md`. 
- **Known prod needs:** `JWT_SECRET`, real PostGIS, **S3 adapter**, **MFA TOTP/WebAuthn**, **push
  provider**, **webhook/email/SMS**, **malware scan**, **basemap tiles**, **Redis**, **realtime
  managed**, no demo data, real boundaries, **independent audit**. (honest.)

---

## 18. Testing & verification

**Vitest** (`server`, `@ewn/domain`; `pnpm test` recursive; `pnpm --filter @ewn/server test`;
`pnpm --filter @ewn/domain test`). **server `vitest.config.ts`** `node`, `src/**/*.test.ts`,
`tests/**/*.test.ts`. 
- **`permissions.test.ts`** (RBAC + geo: observer submit not publish; verifier approve; read-only
  not; owner all; national unscoped; state; LGA).
- **`e2e.test.ts`** **skipped unless `RUN_E2E=1` + `DATABASE_URL`**; real migrated+seeded PG;
  `createApp().listen(0)`; **observer sync submit → duplicate replay (`duplicate=true`, not
  re-applied) → admin queue → `APPROVED` → `PUBLISHED` → public `/public/elections/:id/results` →
  history ≥2**; 30s. 
- **`@ewn/domain` `result-validation.test.ts`** (reconciled pass; `BALLOT_RECONCILIATION`;
  `CANDIDATE_SUM_MISMATCH`; `ACCREDITED_EXCEEDS_REGISTERED`; `DUPLICATE_CANDIDATE`; **no mutation**;
  `canTransition` `VERIFIED→PUBLISHED`, `PUBLISHED→SUBMITTED` false, `PUBLISHED→CORRECTION_REQUESTED`
  true). 
**Web:** `next build`, `tsc`, `eslint`. **Playwright** `tests/public-portal.spec.ts` (public
homepage + `/elections`; `/admin`→`/auth?mode=admin`; scaffold; needs web+API+DB). **Mobile:** `tsc`;
`expo prebuild`; RN Testing Library + Detox/Maestro scaffolding; offline tests (disconnect→capture→
restart→reconnect→sync→ack; no duplicates); **`test` echoes ok.** **Quality:** `pnpm typecheck`;
`pnpm build`; `pnpm test`; `pnpm lint`. **`docs/VERIFICATION.md` + `FINAL_REPORT.md` honest
status:** Web `next build`✅; backend `tsc`✅; migration✅; seed✅; health/PostGIS✅; tests✅; mobile
`tsc`✅ + `expo prebuild`→native✅; **Android APK/AAB only if `assembleRelease/bundleRelease`
succeeds in JDK17+SDK+signing; NOT claimed here; iOS NOT built (no macOS/Xcode); no app-store
submissions; no fabricated external integrations; no independent audit; no certification.** 
**Acceptance mapping** "section 25 A–H; no dead controls." **`docs/KNOWN_LIMITATIONS.md`.**

---

## 19. Known limitations & honesty (docs + observed)

(Exact `docs/KNOWN_LIMITATIONS.md` + `docs/VERIFICATION.md`, plus §11.1.) 
- **Presentation-ready demonstration build, production-oriented architecture; NOT certified for
  national election deployment.** 
- **All election data simulated + labelled**; no real candidates/results/authorized datasets; demo
  geography labelled; **no invented official administrative boundaries**; connect authoritative
  boundary datasets before production; `isDemo`. 
- **No official integrations fabricated**; email/SMS/webhook/official-result feeds integration-ready
  not connected; **push provider config required**; `scanStatus` malware hook not externally
  connected; **S3 not installed**; **MFA TOTP/WebAuthn not wired**; **ECharts unused**; **Redis
  not wired**; **background_jobs not processed**; **result_aggregates not materialized**. 
- **Monitored ≠ official; publication ≠ official declaration; missing≠zero.** 
- **Mobile background sync best-effort OS-limited; no uninterrupted background synchronization;
  foreground always available; server source of truth.** 
- **Realtime WS + polling fallback; production may use managed realtime.** 
- **Charting ECharts; MapLibre needs production basemap tile source; currently boundary/point overlay
  on plain background.** 
- **Local evidence adapter for dev; production private S3-compatible + presigned; scan hook.** 
- **Android binary requires JDK17+SDK35+signing+Play; iOS macOS+Xcode+Apple; no app-store
  submissions; no binaries claimed unless actually built.** 
- **No independent security audit / no certification / no claim of production readiness.** 
- **No `CSRF` cookie issue (no cookies); no hidden backdoors; no shared admins.** 
- Also observed code-level notes §11.1. **Background mobile sync OS-limited.** **Docs say ~60 tables;
  code has 75.** **Docs say 8 parties seed; code 8; 5 candidates; 111 PUs vs code 3×37=111!** (36
  states+FCT=37; 3 PUs each = **111**; docs `VERIFICATION` says 111; `FINAL_REPORT` says "111"? It
  says seeded results…; `DATABASE` says 111; seed logs `samplePollingUnits.length=111`.) **9 roles
  seed=9 in `db:seed`.** **8 parties.** **5 simulated candidates.** **`demo-presidential-2026`.**
  **9 dev users `DemoPass123!`.** **`owner@demo.ewn.ng`.** **37 states/FCT** (docs say 36+FCT;
  `VERIFICATION` says 37; `DATABASE` says 36+FCT=37; `FINAL_REPORT` says 37). (honest count note.)

---

## 20. How to rebuild "same or similar" — concrete build guide

**If cloning exactly:** copy monorepo; `pnpm install`; PostgreSQL+PostGIS; `.env`; `pnpm db:migrate`;
`pnpm db:bootstrap` (or rely on `AUTO_MIGRATE`); `pnpm server:dev`; `pnpm web:dev`; optional
`pnpm --filter @ewn/worker dev`; `pnpm mobile:start`; `pnpm db:seed` (dev only). Use `docs/`. 
**If rebuilding similarly:** 
1. Choose **shared TS monorepo**; **one backend + one PostGIS DB**; **same-origin versioned `/api/v1`**;
   **single envelope**; **Zod shared**. 
2. Re-implement **`@ewn/domain`** `validateResultArithmetic` + `canTransition` + `formatPct` (§6.3/§7.2)
   and **unit-test**. 
3. Re-implement **9-role RBAC + 46 permissions + geo scope** (§8) server-side. 
4. Re-create **75-table schema** (or your subset) with **idempotency `client_id` uniques**,
   **version snapshots**, **audit/outbox/sync tables**, **PostGIS** (§7). 
5. Re-create **auth** scrypt+JWT+refresh-rotation+sessions+lockout+suspension+**audit**+(**MFA**)
   (§11). 
6. Re-create **result pipeline** + **human verification** + **publication** + **immutable versions**
   + **corrections** + **"never silently modify"** + **"missing≠zero"** + **"monitored≠official"**
   (§7.1/§7.2). 
7. Re-create **offline sync** exactly (§7.8 + §13.4): SQLite + queue + **UUID** + `POST /sync` +
   `sync_receipts` + `duplicate` + `sync_failures` + **never synced before ack** + retry +
   re-fetch + **server authoritative**. 
8. Re-create **incidents** (§7.5/§9), **evidence** (§7.6 + signed storage §11), **geography** (§7.4),
   **observers** (§7.7), **analytics** (§8.14), **notifications** (§8.15), **admin** (§8.16),
   **public** (§8.17). 
9. Re-create **WebSocket + outbox + worker** (§10). 
10. Re-create **Next.js web** public+admin+observer+**proxy** + tokens (§13.1/§14). 
11. Re-create **Expo native offline** (§13.3/§13.4). 
12. Re-create **config/env** + prod `JWT_SECRET` (§16). 
13. Re-create **Docker/compose/Render/deploy + migrations-on-boot + bootstrap + health** (§17). 
14. Re-create **tests** (§18). 
15. **Keep honesty:** label simulated; don't invent boundaries/integrations; no certification; document
    limitations; **never fabricate a "done"/"synced"/"verified"; missing≠zero; allegation≠fact;
    published-only public; evidence private; no silent overwrite.**

### 20.1 Rebuild hardened (fix observed gaps §11.1)
Require `results:submit`; authenticate `/incidents` + filter `?public`; filter by `isWithinGeographicScope`;
scope public totals; verify MFA TOTP; wire S3; seed all 9 + `@ewn/permissions` custom; implement
`notifications/read-all`; materialize `result_aggregates` + `retention_events` + `background_jobs`;
process `notification_deliveries`; basemap; Redis; scan evidence; restrict WS channel authZ; scope
`GET /results`; scope `totalUnits`; restrict `GET /incidents`. Still keep all guarantees.

---

## 21. Naming, identifiers & conventions

- **Packages** `@ewn/*`; apps `@ewn/web`,`@ewn/mobile`,`@ewn/worker`; server `@ewn/server`; root
  `election-watch-nigeria`; **SEMS** product; `sems-api`; `ng.ewn.electionwatch`.
- **IDs:** UUID v4 (`gen_random_uuid()`, client UUIDv4); `client_id` idempotency; `sync_receipts
  (clientId,kind)`; slugs (`lowercase [a-z0-9-]`); `observer_code`; `storage_key`.
- **DB naming:** snake_case tables/cols; `created_at`,`updated_at`,`deleted_at`; `is_*`,`*_id`;
  enums snake; `jsonb`. **Drizzle TS camelCase.** `ON DELETE CASCADE/SET NULL` per table. `now()`.
- **Enums** exact lists §5/§7/§9. **Source** `WEB|ANDROID|IOS|OFFLINE_SYNC`. 
- **Statuses** exact §5/§7/§9. 
- **Time:** `timestamp with time zone`, `Africa/Lagos`, ISO-8601 UTC on wire, `en-NG` display.
- **Money/none.** **Votes int.** `formatVotes`. `formatPct`. 
- **API:** `/api/v1`, `ok`,`data`,`error{code,message,details,requestId}`, `x-request-id`, `Bearer`,
  `page/pageSize`, Zod `VALIDATION_ERROR`, correct status. 
- **JWT:** `sub,email,roles,permissions,sid`, `iss`, `aud`, `expiresIn`. 
- **Storage keys:** `evidence/YYYY-MM-DD/UUID-safe-name`. 
- **Disclaimers strings** §1.2. 
- **Brand tokens** §14. **Role/permission strings** §8. **Incident strings** §9. 
- **Mobile DB** §13.4; `ewn.db`; keys; `ewn.accessToken`… 

---

## 22. Build-from-scratch minimal file skeleton (reference)

```
package.json / pnpm-workspace.yaml / tsconfig.base.json / .env(.example) / drizzle.config.ts
packages/config/src/index.ts            # loadServerEnv
packages/contracts/src/{api,enums,auth,results,observations,incidents,evidence,sync,index}.ts
packages/validation/src/index.ts
packages/domain/src/{result-validation,result-state-machine,format,index}.ts
packages/permissions/src/index.ts
packages/api-client/src/index.ts
packages/ui-tokens/src/index.ts
server/src/{app,index}.ts
server/src/db/{schema,index,init}.ts
server/src/lib/{jwt,password,http,errors,auth-context,audit,outbox,storage}.ts
server/src/realtime/hub.ts
server/src/modules/*.router.ts         # 15
server/src/services/*.service.ts       # 4
server/scripts/{migrate,bootstrap,seed,reset}.ts
drizzle/0000_*.sql
apps/web/app/**  apps/web/components/** apps/web/lib/** apps/web/app/api/v1/[...path]/route.ts
apps/mobile/app/** apps/mobile/src/** apps/mobile/app.json
apps/worker/src/index.ts
docker-compose.yml server/Dockerfile apps/web/Dockerfile apps/worker/Dockerfile render.yaml deploy.sh
docs/** tests/**
```

---

## 23. Source-of-truth pointers

- **Schema:** `server/src/db/schema.ts`; **migration:** `drizzle/0000_overrated_morgan_stark.sql`.
- **Result rules:** `packages/domain/src/result-validation.ts` + `result-state-machine.ts`; contracts
  `results.ts`; server `services/results.service.ts`; `modules/verification.router.ts`.
- **Permissions:** `packages/permissions/src/index.ts`; `docs/PERMISSIONS.md`.
- **API:** `server/src/modules/*.router.ts`; `docs/API.md`; contracts; api-client.
- **Auth:** `modules/auth.router.ts`; `lib/{jwt,password,http,auth-context}.ts`.
- **Offline:** `apps/mobile/src/{db,sync,secure-store,api}.ts`; `server/src/modules/sync.router.ts`;
  `services/*`; `packages/contracts/sync.ts`; `docs/OFFLINE_ARCHITECTURE.md`.
- **Realtime:** `server/src/realtime/hub.ts`; `server/src/index.ts`; `lib/outbox.ts`;
  `apps/worker/src/index.ts`.
- **Evidence:** `modules/evidence.router.ts`; `lib/storage.ts`; `contracts/evidence.ts`.
- **Incidents:** `modules/incidents.router.ts`; `services/incidents.service.ts`; `contracts/incidents.ts`.
- **Analytics:** `modules/analytics.router.ts`. **Notifications:** `modules/notifications.router.ts`.
- **Admin:** `modules/admin.router.ts`. **Public:** `modules/public.router.ts`. **System:**
  `modules/system.router.ts`. **Geography:** `modules/geography.router.ts`. **Observers:**
  `modules/observers.router.ts`. **Elections:** `modules/elections.router.ts`.
- **Web:** `apps/web/**`; `lib/api.ts`,`admin-api.ts`,`admin-features.ts`; `components/**`; proxy.
- **Mobile:** `apps/mobile/**`. **Worker:** `apps/worker/src/index.ts`. **Packages:** `packages/**`.
- **DB boot:** `server/src/db/init.ts`; **scripts:** `server/scripts/*`; **migrate:** `scripts/
  migrate.ts`; **bootstrap:** `scripts/bootstrap.ts`; **seed:** `scripts/seed.ts`.
- **Deploy:** `docker-compose.yml`, `Dockerfile`s, `render.yaml`, `deploy.sh`, `.env.example`.
- **Docs:** `docs/*`, `README.md`, `DEV_SETUP.md`. **Tests:** `server/src/__tests__/*`,
  `packages/domain/test/*`, `tests/*`, `server/__tests__`.

---

## 24. Final honesty note

Everything above describes **this actual repository**. Where a feature is *documented* but not fully
implemented in code (§11.1), or where the project itself says data is simulated / not certified /
not audited / integrations not connected (§19), that is stated. **Do not** infer official results,
real candidates, official boundaries, real observer PII, fabricated audits, app-store submissions,
native binaries, or connected push/email/SMS/webhook/S3/MFA integrations. SEMS's whole design is to
**never present unverified or missing data as fact** — rebuild it that way.

*End of blueprint.*
