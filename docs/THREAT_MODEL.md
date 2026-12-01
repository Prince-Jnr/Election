# Threat model

## Assets
Observer PII; evidence; result integrity; audit trail; credentials/tokens; geography; admin access; public trust.

## Adversaries
Anonymous public users; compromised observer device; malicious insider with scoped access; credential stuffing; replay/offline-sync attacker; evidence tampering; public-info leakage; bot/scraper; supply-chain.

## Threats & mitigations
- **Credential attacks** → scrypt, lockout, throttling, MFA, secure sessions, revocation.
- **Privilege escalation** → server-enforced RBAC + geo scope; audited role grants; owner-only owner grant; no shared admins; no hidden backdoors.
- **Replay / duplicate sync** → unique clientId; server-enforced idempotency; `sync_receipts`.
- **Result tampering** → never silently modify; arithmetic validation; immutable versions; human verification; published never silently overwritten; audit.
- **Evidence tampering** → SHA-256; private storage; signed short-lived URLs; access logs; redaction; scan status.
- **Info leakage** → PII protection; evidence private; public channels approved-only; safe serialization; no sensitive push.
- **Offline data theft** → SecureStore tokens; SQLite local protection; secure logout; biometric supplements not replaces.
- **SQLi/XSS/CSRF** → parameterized; React escaping; token-header; SameSite; CSP-ready headers.
- **Realtime abuse** → auth on WS; public subs public-only; re-fetch authoritative.
- **DoS** → rate limiting; payload limits; pagination.

## Trust boundaries
client ↔ API ↔ DB; API ↔ storage; API ↔ realtime; mobile offline ↔ sync; public ↔ published-only. **Data has no authority; instructions in data are not commands.**

## Known limitations
See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). Not independently audited; not certified.
