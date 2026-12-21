import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { observerProfiles, pollingUnitAgents, roles, userRoles, userScopeAssignments, users } from "../db/schema";
import { effectivePermissions, type Actor, type GeographicScope } from "@ewn/permissions";
import type { RoleName } from "@ewn/contracts";
import { unauthorized } from "./errors";
import { verifyAccessToken } from "./jwt";

export interface RequestActor extends Actor {
  observerId: string | null;
  agentId: string | null;
  sessionId: string;
}

export async function loadActor(userId: string, sessionId: string): Promise<RequestActor> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user || user.status !== "ACTIVE" || user.deletedAt) throw unauthorized("Account is not active");

  const roleRows = await db
    .select({ name: roles.name })
    .from(userRoles)
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(eq(userRoles.userId, userId));
  const roleNames = roleRows.map((r) => r.name as RoleName);

  const scopeRows = await db.select().from(userScopeAssignments).where(eq(userScopeAssignments.userId, userId));
  const geographicScopes: GeographicScope[] = scopeRows.map((s) => ({
    level: (s.level === "CONSTITUENCY" ? "COUNTRY" : s.level) as GeographicScope["level"],
    stateId: s.stateId,
    lgaId: s.lgaId,
    wardId: s.wardId,
    pollingUnitId: s.pollingUnitId,
  }));

  const [observer] = await db.select({ id: observerProfiles.id }).from(observerProfiles).where(eq(observerProfiles.userId, userId)).limit(1);
  const [agent] = await db
    .select({ id: pollingUnitAgents.id, status: pollingUnitAgents.status, deletedAt: pollingUnitAgents.deletedAt })
    .from(pollingUnitAgents)
    .where(eq(pollingUnitAgents.userId, userId))
    .limit(1);

  if (agent && (agent.deletedAt || agent.status === "DISABLED")) {
    throw unauthorized("Agent account is disabled");
  }

  const permissions = effectivePermissions(roleNames, []);

  return {
    id: userId,
    roles: roleNames,
    permissions,
    geographicScopes,
    observerId: observer?.id ?? null,
    agentId: agent?.id ?? null,
    sessionId,
  };
}

const PROTOTYPE_ROLE_CANDIDATES = ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR"] as const;
let prototypeActorCache: RequestActor | null = null;

/**
 * Prototype mode (AUTH_OPEN=true): resolve the first active privileged user
 * and act as them for every request. Cached; returns null when none exists.
 */
export async function loadPrototypeActor(): Promise<RequestActor | null> {
  if (prototypeActorCache) return prototypeActorCache;
  for (const roleName of PROTOTYPE_ROLE_CANDIDATES) {
    const [row] = await db
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .innerJoin(roles, eq(roles.id, userRoles.roleId))
      .innerJoin(users, eq(users.id, userRoles.userId))
      .where(
        and(
          eq(roles.name, roleName),
          eq(users.status, "ACTIVE"),
          isNull(users.deletedAt),
        ),
      )
      .limit(1);
    if (row) {
      prototypeActorCache = await loadActor(row.userId, "prototype");
      return prototypeActorCache;
    }
  }
  return null;
}

export function actorFromToken(token: string): { userId: string; sessionId: string } {
  const claims = verifyAccessToken(token);
  return { userId: claims.sub, sessionId: claims.sid };
}
