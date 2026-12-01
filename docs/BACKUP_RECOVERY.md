# Backup & recovery

## PostgreSQL
- **Logical backups:** `pg_dump -Fc` scheduled; **WAL archiving** + **PITR**; **retention** policy; encrypted offsite. Test restores.
- Restore: `pg_restore`; verify PostGIS extension; run migrations to target version; verify counts.
- Demo reset: `pnpm db:reset` (drop/recreate + migrate + seed) — **non-production only**.

## Evidence object storage
- Versioning; cross-region replication; encrypted; retention/`retention_events`; backup policy; restricted access.

## Mobile
- Local data is a cache + pending queue; server is source of truth; on restore, re-sync pending (idempotent). No guaranteed background sync.

## RPO/RTO
Define per environment. Runbooks + incident response. Audit logs retained per policy.

## Secrets
Rotate JWT_SECRET + DB credentials + storage keys; session revocation on rotation. Never commit secrets.
