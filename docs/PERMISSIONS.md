# Permissions matrix

9 roles. Permissions are **server-enforced**; frontend checks are UX only. Geographic scope applied on top. Custom permissions supported. No shared admins. No hidden backdoors. All sensitive actions audited. Only Platform Owner can grant Platform Owner.

## Roles
PLATFORM_OWNER, TECHNICAL_ADMINISTRATOR, NATIONAL_COORDINATOR, STATE_COORDINATOR, LGA_COORDINATOR, VERIFICATION_OFFICER, OBSERVER, ANALYST, READ_ONLY_INSTITUTIONAL_VIEWER.

## Canonical permissions
See `packages/permissions/src/index.ts` (`PERMISSIONS`, `ROLE_PERMISSIONS`). Families: system, roles/users, elections, contests, candidates, parties, geography, observers, assignments, results, verification, incidents, evidence, analytics, reports, notifications.

## Selected matrix
| Action | Owner/TechAdmin | National | State | LGA | Verification | Observer | Analyst | Read-only |
|---|---|---|---|---|---|---|---|---|
| Manage elections | ✓ | ✓ | – | – | – | – | – | – |
| Manage geography | ✓ | ✓ | (scope) | (scope) | – | – | – | – |
| Manage observers | ✓ | ✓ | (scope) | (scope) | – | – | – | – |
| Assign polling units | ✓ | ✓ | (scope) | (scope) | – | – | – | – |
| Submit result | ✓ | ✓ | ✓ | ✓ | – | ✓* | – | – |
| Review result | ✓ | ✓ | (scope) | (scope) | ✓ | – | – | – |
| Approve result | ✓ | ✓ | (scope) | – | ✓ | – | – | – |
| Publish result | ✓ | ✓ | (scope) | – | – | – | – | – |
| Correct result | ✓ | ✓ | (scope) | – | ✓ | – | – | – |
| Review incidents | ✓ | ✓ | (scope) | (scope) | ✓ | – | – | – |
| Publish incident | ✓ | ✓ | – | – | – | – | – | – |
| Manage roles/users | ✓ | – | – | – | – | – | – | – |
| View audit | ✓ | (limited) | – | – | – | – | – | – |
| Export reports | ✓ | ✓ | (scope) | (scope) | ✓ | – | ✓ | – |

\* Observer submits only for own assigned polling units (server-checked). (scope) = restricted to assigned geography. Public endpoints require no auth and expose only published/approved data.

## Geographic authorization
`isWithinGeographicScope(actor, target)`. Unscoped national actors see all; STATE/LGA/WARD/POLLING_UNIT scoped actors restricted to subtree. Checked server-side on reads, writes, assignments, exports. Observer results require an active assignment for that polling unit.
