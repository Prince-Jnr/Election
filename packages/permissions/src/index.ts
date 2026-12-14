import type { RoleName } from "@ewn/contracts";

/**
 * Canonical permission catalogue. Server-enforced on every request;
 * shared so web, Android, iOS and API render identical views.
 * Frontend checks are UX only — backend re-checks everything.
 */
export const PERMISSIONS = [
  // platform administration
  "system:admin",
  "system:health",
  "integrations:manage",
  "audit:read",
  "roles:manage",
  "users:manage",
  // elections
  "elections:read",
  "elections:create",
  "elections:update",
  "elections:archive",
  "elections:delete",
  "elections:publish",
  "contests:manage",
  "candidates:manage",
  "parties:manage",
  // geography
  "geography:read",
  "geography:manage",
  "geography:import",
  // observers
  "observers:read",
  "observers:manage",
  "observers:assign",
  "observers:self_read",
  "assignments:read",
  "assignments:manage",
  // polling unit agents (separate from observers)
  "agents:read",
  "agents:manage",
  "agents:assign",
  "agents:self_read",
  "agents:checkin",
  "agents:checkpoint",
  "agents:message",
  "agents:message_reply",
  "agents:panic",
  "sms:simulate",
  // results
  "results:read",
  "results:submit",
  "results:review",
  "results:approve",
  "results:publish",
  "results:correct",
  "results:read_own",
  // verification
  "verification:read",
  "verification:review",
  "verification:assign",
  // incidents
  "incidents:read",
  "incidents:create",
  "incidents:review",
  "incidents:escalate",
  "incidents:publish",
  // evidence
  "evidence:upload",
  "evidence:read",
  "evidence:manage",
  // analytics & reports
  "analytics:read",
  "reports:read",
  "reports:export",
  // notifications
  "notifications:read",
  "notifications:send",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL: readonly Permission[] = PERMISSIONS;

/** Role → permission matrix. Geographic scope is applied on top server-side. */
export const ROLE_PERMISSIONS: Record<RoleName, readonly Permission[]> = {
  PLATFORM_OWNER: ALL,
  TECHNICAL_ADMINISTRATOR: ALL,
  NATIONAL_COORDINATOR: [
    "system:health",
    "audit:read",
    "elections:read",
    "elections:create",
    "elections:update",
    "elections:publish",
    "contests:manage",
    "candidates:manage",
    "parties:manage",
    "geography:read",
    "geography:manage",
    "geography:import",
    "observers:read",
    "observers:manage",
    "observers:assign",
    "assignments:read",
    "assignments:manage",
    "agents:read",
    "agents:manage",
    "agents:assign",
    "agents:message_reply",
    "sms:simulate",
    "results:read",
    "results:review",
    "results:approve",
    "results:publish",
    "results:correct",
    "verification:read",
    "verification:review",
    "verification:assign",
    "incidents:read",
    "incidents:review",
    "incidents:escalate",
    "incidents:publish",
    "evidence:read",
    "evidence:manage",
    "analytics:read",
    "reports:read",
    "reports:export",
    "notifications:read",
    "notifications:send",
  ],
  STATE_COORDINATOR: [
    "elections:read",
    "geography:read",
    "observers:read",
    "observers:manage",
    "observers:assign",
    "assignments:read",
    "assignments:manage",
    "agents:read",
    "agents:manage",
    "agents:assign",
    "agents:message_reply",
    "results:read",
    "results:review",
    "results:approve",
    "verification:read",
    "verification:review",
    "incidents:read",
    "incidents:review",
    "incidents:escalate",
    "evidence:read",
    "analytics:read",
    "reports:read",
    "reports:export",
    "notifications:read",
    "notifications:send",
  ],
  LGA_COORDINATOR: [
    "elections:read",
    "geography:read",
    "observers:read",
    "observers:assign",
    "assignments:read",
    "assignments:manage",
    "agents:read",
    "agents:assign",
    "agents:message_reply",
    "results:read",
    "results:review",
    "verification:read",
    "incidents:read",
    "incidents:review",
    "evidence:read",
    "analytics:read",
    "reports:read",
    "notifications:read",
  ],
  VERIFICATION_OFFICER: [
    "elections:read",
    "geography:read",
    "agents:read",
    "agents:message_reply",
    "results:read",
    "results:review",
    "results:approve",
    "results:correct",
    "verification:read",
    "verification:review",
    "verification:assign",
    "incidents:read",
    "incidents:review",
    "evidence:read",
    "analytics:read",
    "reports:read",
    "notifications:read",
  ],
  OBSERVER: [
    "elections:read",
    "geography:read",
    "observers:self_read",
    "assignments:read",
    "results:submit",
    "results:read_own",
    "incidents:create",
    "incidents:read",
    "evidence:upload",
    "evidence:read",
    "notifications:read",
  ],
  POLLING_UNIT_AGENT: [
    "elections:read",
    "geography:read",
    "agents:self_read",
    "agents:checkin",
    "agents:checkpoint",
    "agents:message",
    "agents:panic",
    "results:submit",
    "results:read_own",
    "incidents:create",
    "incidents:read",
    "evidence:upload",
    "evidence:read",
    "notifications:read",
  ],
  ANALYST: [
    "elections:read",
    "geography:read",
    "agents:read",
    "results:read",
    "analytics:read",
    "reports:read",
    "reports:export",
    "incidents:read",
    "notifications:read",
  ],
  READ_ONLY_INSTITUTIONAL_VIEWER: [
    "elections:read",
    "geography:read",
    "results:read",
    "analytics:read",
    "reports:read",
    "incidents:read",
    "notifications:read",
  ],
};

export interface GeographicScope {
  level: "COUNTRY" | "STATE" | "LGA" | "WARD" | "POLLING_UNIT";
  stateId?: string | null;
  lgaId?: string | null;
  wardId?: string | null;
  pollingUnitId?: string | null;
}

export interface Actor {
  id: string;
  roles: RoleName[];
  permissions: Permission[] | string[];
  geographicScopes: GeographicScope[];
}

export function hasPermission(actor: { roles: readonly RoleName[]; permissions: readonly string[] }, permission: Permission): boolean {
  if (actor.roles.includes("PLATFORM_OWNER") || actor.roles.includes("TECHNICAL_ADMINISTRATOR")) return true;
  if (actor.permissions.includes(permission)) return true;
  return actor.roles.some((r) => ROLE_PERMISSIONS[r]?.includes(permission));
}

/** Expand roles + custom grants into an effective permission set. */
export function effectivePermissions(roles: RoleName[], custom: string[] = []): Permission[] {
  const set = new Set<Permission>(custom.filter((c): c is Permission => (PERMISSIONS as readonly string[]).includes(c)));
  for (const r of roles) for (const p of ROLE_PERMISSIONS[r] ?? []) set.add(p);
  return [...set].sort();
}

export interface GeoTarget {
  stateId?: string | null;
  lgaId?: string | null;
  wardId?: string | null;
  pollingUnitId?: string | null;
}

/**
 * Geographic authorization. An actor with no scopes sees everything
 * (national roles); scoped actors are restricted to matching subtrees.
 * Server-side only — never trust client checks.
 */
export function canViewFullPhone(roles: readonly RoleName[]): boolean {
  return roles.some((r) =>
    ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR", "STATE_COORDINATOR", "LGA_COORDINATOR"].includes(r),
  );
}

export function isWithinGeographicScope(actor: { roles: readonly RoleName[]; geographicScopes: readonly GeographicScope[] }, target: GeoTarget): boolean {
  if (actor.roles.includes("PLATFORM_OWNER") || actor.roles.includes("TECHNICAL_ADMINISTRATOR")) return true;
  if (actor.roles.includes("NATIONAL_COORDINATOR") || actor.roles.includes("ANALYST") || actor.roles.includes("READ_ONLY_INSTITUTIONAL_VIEWER") || actor.roles.includes("VERIFICATION_OFFICER")) {
    if (actor.geographicScopes.length === 0) return true;
  }
  const scopes = actor.geographicScopes;
  if (scopes.length === 0) return true;
  return scopes.some((s) => {
    if (s.level === "COUNTRY") return true;
    if (s.level === "STATE") return !!s.stateId && s.stateId === target.stateId;
    if (s.level === "LGA") return !!s.lgaId && s.lgaId === target.lgaId;
    if (s.level === "WARD") return !!s.wardId && s.wardId === target.wardId;
    if (s.level === "POLLING_UNIT") return !!s.pollingUnitId && s.pollingUnitId === target.pollingUnitId;
    return false;
  });
}
