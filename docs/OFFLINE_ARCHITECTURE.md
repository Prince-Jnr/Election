# Offline architecture (mobile)

## Native persistence — NOT browser storage
Expo **SQLite** (`expo-sqlite`) on both Android & iOS. Tables: `kv`, `assignments`, `reference_data`, `local_drafts`, `submission_queue`, `evidence_local`, `sync_history`. **Not IndexedDB/Dexie.** Data survives app restarts. WAL mode.

## Field workflow
1. **Download assignments** (cached offline). Cache reference data (elections, contests, candidates, polling units).
2. **Offline observation / result entry / incident / check-in.** Local drafts; **never silently change entered vote counts**; review before sending.
3. **Evidence capture** native camera + image picker; preview; file validation; local copy; association.
4. **Save locally → enqueue** `submission_queue`. **Unique client-generated UUID** per submission.
5. **Synchronize (foreground).** Batch ≤50 to `POST /api/v1/sync`. **Server-enforced idempotency** on `clientId`; replays `duplicate=true`, not re-applied. Retry with backoff. **Conflict handling**; server rejections → FAILED + surfaced; original preserved. **Never mark synchronized before server acknowledgement.** Sync history. Server ack → RECEIVED_BY_SERVER → UNDER_REVIEW → APPROVED/REJECTED.

## Sync states
SAVED_LOCALLY · WAITING_TO_SYNCHRONIZE · SYNCHRONIZING · RECEIVED_BY_SERVER · UNDER_REVIEW · APPROVED · REJECTED · FAILED.

## Background synchronization
Best-effort. **Android:** WorkManager-style deferral; OS may delay. **iOS:** `BGTaskScheduler`; OS decides timing; no uninterrupted background sync. **Foreground synchronization always available**; manual "Sync now". We never promise uninterrupted background synchronization. On reconnect, re-fetch authoritative state; server remains source of truth.

## Conflict handling
Idempotent `clientId`; server is authoritative; arithmetic re-validated server-side; corrections create new versions; nothing silently overwritten; failed items retryable; duplicates detected.

## Device security
Tokens in **Expo SecureStore** (iOS Keychain / Android Keystore). Secure logout clears secrets + revokes session. Device registration + revocation. **Biometric unlock supplements, never replaces, server-side authorization.** Local sensitive data protected. Push payloads carry no sensitive evidence/PII.
