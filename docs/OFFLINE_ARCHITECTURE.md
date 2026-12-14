# Offline architecture (mobile)

## Persistence
Expo **SQLite** (`expo-sqlite`) on Android and iOS. Tables include `kv`, `assignments`, `reference_data`, `local_drafts`, `submission_queue`, `evidence_local`, and `sync_history`. Data survives app restarts; SQLite uses WAL mode.

The mobile-first web agent portal uses browser **IndexedDB** for its queued submissions, evidence blobs, cached agent assignment, and inbox. Agent queues are isolated by the signed-in agent user; a different account cannot sync another agent's stored reports.

## Field workflow
1. **Download assignments** (cached offline). Cache reference data (elections, contests, candidates, polling units).
2. **Offline field activity.** Polling-unit agents can queue GPS check-ins/check-outs, all polling-day checkpoints, party-by-party results, incidents, quick statuses, messages, and urgent alerts. Vote counts are not silently changed; arithmetic is checked before submission.
3. **Evidence capture.** Native camera/photo picker and microphone voice notes; web camera/file picker for photos and audio. Evidence is stored with its queued item, uploaded before the report, and linked by evidence ID.
4. **Save locally → enqueue.** Native items persist in `submission_queue`; web items persist in IndexedDB. Every submission has a client-generated UUID. Agent queue items are associated with the agent user ID and retained after acknowledgement for local status history.
5. **Synchronize.** Native clients submit batches to `POST /api/v1/sync`; the web client syncs the same contract. Check-ins, checkpoints, and messages use their agent sync kinds; results and incidents use the existing verification and incident pipelines. **Server-enforced idempotency** on `clientId`; replays return `duplicate=true` and are not re-applied. Failed items retain their original payload and remain retryable. Items are never marked synchronized before server acknowledgement.

## Sync states
SAVED_LOCALLY · WAITING_TO_SYNCHRONIZE · SYNCHRONIZING · RECEIVED_BY_SERVER · UNDER_REVIEW · APPROVED · REJECTED · FAILED.

## Background synchronization
Native clients register an Expo Background Task with a 15-minute minimum interval. The OS may defer or skip runs, and iOS may substantially lengthen the interval; Expo Go does not provide production background execution. A network-reconnect listener and foreground/manual sync are also available. Web clients sync on reconnect and when the agent portal opens; browsers do not guarantee background execution. Server acknowledgements remain authoritative, and uninterrupted synchronization is not promised.

## Conflict handling
Idempotent `clientId`; server is authoritative; arithmetic re-validated server-side; corrections create new versions; nothing silently overwritten; failed items retryable; duplicates detected.

## Device security
Tokens in **Expo SecureStore** (iOS Keychain / Android Keystore). Secure logout clears secrets + revokes session. Device registration + revocation. **Biometric unlock supplements, never replaces, server-side authorization.** Local sensitive data protected. Push payloads carry no sensitive evidence/PII.
