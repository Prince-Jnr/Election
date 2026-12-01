# Architecture

## Principles
- **One shared backend, one authoritative database.** All three clients call the same versioned `/api/v1` API; the server is the single source of truth and re-enforces authorization on every request.
- **Shared contracts.** `@ewn/contracts` (TS types + Zod), `@ewn/validation`, `@ewn/domain`, `@ewn/permissions`, `@ewn/api-client`. Frontend checks are UX only.
- **Don't share rendering.** Shared tokens/business logic/API contracts; separate React DOM (web) vs React Native (mobile) UI.
- **Result integrity.** Non-destructive validation, immutable versions, transactional boundaries, outbox, idempotency.
- **Offline-first field operations.** Native SQLite + queue + idempotent sync.

## Layers
1. **Clients:** web (Next.js), mobile (Expo RN Android + iOS).
2. **Edge:** HTTPS, secure headers, CORS, rate limiting.
3. **API:** Express + Zod validation + auth (JWT/session) + RBAC + geographic scope + audit + outbox + WebSocket hub.
4. **Domain services:** `results`, `observations`, `incidents`, `checkins` (shared by `/results`, `/observations`, `/incidents`, `/sync`).
5. **Data:** Drizzle ORM → PostgreSQL + PostGIS. ~60 normalized tables, FKs, indexes, unique constraints.
6. **Worker:** drains `outbox_events`, runs aggregation/jobs.
7. **Storage:** private evidence object storage; short-lived signed URLs; access logs.

## Result workflow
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
See `packages/domain/src/result-state-machine.ts`.

## Realtime
WebSocket `/api/v1/realtime` (auth via `?token=`, public read-only on `public*` channels) + polling fallback; reconnect; `outbox_events` reliable delivery; clients refresh authoritative data after reconnect.

## Geography
PostGIS `geometry(Point,4326)`, `MultiPolygon`. Country→State→LGA→Ward→Polling Unit→Constituency. GeoJSON for MapLibre. **No invented official boundaries**; demo geography labelled. Geographic authorization server-side.

## Security
See [SECURITY.md](SECURITY.md), [THREAT_MODEL.md](THREAT_MODEL.md), [PERMISSIONS.md](PERMISSIONS.md).
