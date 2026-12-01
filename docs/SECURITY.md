# Security

OWASP-aligned. **No certification claimed without independent validation.**

## Authentication
- **Password hashing:** scrypt (N=16384,r=8,p=1, random salt, timing-safe compare).
- **JWT access tokens** (short TTL, issuer/audience) + **rotated refresh tokens**; refresh token stored **hashed** (SHA-256); server session records; **session revocation**; refresh rotation.
- **Login throttling** + temporary lockout after repeated failures; rate limiting (login/global; Redis in production).
- **MFA support** for privileged users (`mfaEnabled`, `mfaToken`); secret stored server-side, never returned.
- **Account suspension**; no shared administrator accounts; no hidden backdoors.
- **auth_events** + **security_events**.

## Authorization
- **Server-enforced RBAC** (9 roles + custom permissions). **Geographic authorization** server-side. Observer results require active assignment. Publication separate. **No unaudited privilege escalation**; only Platform Owner grants Platform Owner; role grants audited.
- Public APIs expose only published/approved; **no restricted data**.

## Web/API hardening
- Secure headers (HSTS, X-Content-Type-Options, X-Frame-Options DENY, Referrer-Policy, Permissions-Policy). CORS allowlist. **XSS** safe (React escaping; no raw HTML). **SQL injection** safe (Drizzle parameterized; `sql` templates parameterized). **CSRF**: token-header auth + SameSite; no ambient cookies. **Zod** input validation. Safe serialization. Request IDs. **HTTPS** in production. Secrets via env; `.env.example` has no real secrets; **JWT_SECRET required in production**.
- **Encryption in transit** (TLS) + at rest where supported (Postgres/OS/S3). 

## Evidence
- **Private object storage**; not public URLs; **short-lived HMAC-signed** time-limited URLs; access control; **access logs**; **SHA-256 evidence hash**; MIME/size validation; **redaction**; retention; scan status; **publication of result ≠ publication of evidence**.

## Mobile
- **Expo SecureStore** (Keychain/Keystore). **Secure logout** + **session revocation**. **Device registration + revocation**. **Biometric unlock supplements, never replaces, server authorization.** Local sensitive-data protection. No tokens in plain storage. Push has no sensitive payloads. Background sync OS-limited.

## Audit
Append-only `audit_events`, `administrative_actions`, `publication_events`, `auth_events`, `security_events`, `evidence_access_logs`, `retention_events`. Sensitive actions recorded.

## Backup & recovery
See [BACKUP_RECOVERY.md](BACKUP_RECOVERY.md).
