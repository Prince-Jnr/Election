# API reference

Base: `/api/v1`. Envelope: `{ ok:true, data }` | `{ ok:false, error:{ code, message, details?, requestId? } }`. Pagination `{items,total,page,pageSize,totalPages}`. Direct API clients use `Authorization: Bearer <accessToken>` and receive token pairs. The web app's same-origin proxy stores access and refresh tokens in HttpOnly, SameSite=Lax cookies (Secure in production) and omits tokens from browser-visible JSON. Rate-limited. Correct HTTP status codes. OpenAPI-style listing below (illustrative).

## System
- `GET /system/health` · `GET /system/ready` · `GET /system/version`

## Auth
- `POST /auth/login` `{email,password,mfaToken?,deviceName?,devicePlatform?}` → token pair + user (`expiresInSeconds`, `refreshExpiresInSeconds`)
- `POST /auth/refresh` `{refreshToken}` → rotated pair; refresh lifetime is returned as `refreshExpiresInSeconds`
- `POST /auth/logout`
- `POST /auth/sessions/:id/revoke` · `GET /auth/sessions`
- `GET /auth/me`
- `POST /auth/observers/:id/activate`

## Elections
- `GET /elections` · `GET /elections/:id` · `GET /elections/slug/:slug`
- `POST /elections` (elections:create) · `PATCH /elections/:id` · `POST /elections/:id/status` · `POST /elections/:id/archive`
- `GET /elections/:id/contests` · `POST /elections/:id/contests`
- `GET /elections/:id/parties` · `POST /elections/parties`
- `POST /elections/candidates` · `GET /elections/contests/:contestId/candidates` · `POST /elections/contests/:contestId/candidates`

## Geography
- `GET /geography/states` · `/geography/states/:id` · `/geography/states/:id/lgas` · `/geography/lgas/:id/wards` · `/geography/wards/:id/polling-units` · `/geography/polling-units/:id`
- `GET /geography/search?q=` · `GET /geography/boundaries?level=STATE|LGA|WARD` · `GET /geography/polling-units.geojson`
- `POST /geography/import` (geography:import; CSV validation + import history)

## Observers
- `GET /observers` · `GET /observers/me` · `GET /observers/me/assignments`
- `POST /observers/assignments` (observers:assign + geo scope)
- `POST /observers/assignments/:id/status` · `POST /observers/check-in` (idempotent clientId)
- `POST /observers/me/training` · `POST /observers/bulk-import`

## Observations
- `POST /observations` (idempotent clientId) · `GET /observations`

## Results
- `POST /results` (idempotent `clientId`; **non-destructive arithmetic validation; never silently changes values; observer must be assigned**)
- `GET /results/:id` · `GET /results/:id/versions` · `GET /results/queue/pending`

## Verification
- `POST /verification/results/:id/decision` `{decision:APPROVED|REJECTED|FLAGGED|ESCALATED|CORRECTION_REQUESTED, comments}` (reason required for negative; audited; new immutable version)
- `POST /verification/results/:id/publish` (results:publish; VERIFIED only; arithmetic must be ok; never silently overwrites)
- `GET /verification/queue` · `GET /verification/results/:id/history`

## Incidents
- `POST /incidents` (idempotent; **always allegation; not auto-published**) · `GET /incidents` · `GET /incidents/:id`
- `POST /incidents/:id/review` · `POST /incidents/:id/escalate` · `POST /incidents/:id/publish` (publication separate; claim status retained)

## Evidence
- `POST /evidence/upload` (validated type/size; SHA-256; private) · `POST /evidence/:id/url` (short-lived signed; access logged) · `GET /evidence/raw` (signed) · `GET /evidence` · `POST /evidence/:id/redact`
- Evidence private by default; **publication of a result does not publish evidence**.

## Analytics & reports
- `GET /analytics/dashboard` · `GET /analytics/incidents` · `GET /analytics/export/results.csv`
- **Coverage counts reporting units; unreported units NOT zero.** Access enforced. CSV (PDF/Excel in production).

## Notifications
- `GET /notifications` · `GET /notifications/unread-count` · `POST /notifications/:id/read` · `GET/PUT /notifications/preferences`
- `POST /notifications/devices` · `GET /notifications/devices` · `DELETE /notifications/devices/:id` · `POST /notifications/announce`
- **No sensitive evidence/PII in push.** No 'delivered' without provider confirmation.

## Sync (mobile offline)
- `POST /sync` `{deviceId, items:[{kind,payload}...]}` kinds RESULT|OBSERVATION|INCIDENT|CHECK_IN. **Idempotent `clientId`; replays duplicate=true; not re-applied; receipts; failures recorded; never marked synced before ack.**
- `GET /sync/history`

## Admin
- `GET /admin/audit` · `GET /admin/roles` · `GET /admin/permissions` · `GET /admin/roles/matrix`
- `POST /admin/users/:id/roles` · `POST /admin/users/:id/suspend` · `GET /admin/users` · `GET /admin/security-events`

## Public (anonymous; only approved)
- `GET /public/elections` · `GET /public/elections/:slug` · `GET /public/elections/:id/results` · `GET /public/elections/:id/contests`
- `GET /public/candidates/:id` · `GET /public/parties` · `GET /public/parties/:id` · `GET /public/incidents`
- **PUBLISHED only; missing units not zero; no restricted data; claim status labelled; monitored vs official.**

## Realtime
`WS /api/v1/realtime?token=<access>`. Subscribe `{action:"subscribe",channel}`. Channels e.g. `public:election:<id>`, `election:<id>`, `public:incidents`. Public subs public-only. Re-fetch on reconnect.
