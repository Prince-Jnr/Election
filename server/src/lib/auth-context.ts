import { eq } from "drizzle-orm";
import { db } from "../db";
import { observerProfiles, roles, userRoles, userScopeAssignments, users } from "../db/schema";
import { effectivePermissions, type Actor, type GeographicScope } from "@ewn/permissions";
import type { RoleName } from "@ewn/contracts";
import { unauthorized } from "./errors";
import { verifyAccessToken } from "./jwt";

export interface RequestActor extends Actor {
  observerId: string | null;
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

  // custom permissions granted directly are stored in roles table permission "custom:*"; kept simple here
  const permissions = effectivePermissions(roleNames, []);

  return {
    id: userId,
    roles: roleNames,
    permissions,
    geographicScopes,
    observerId: observer?.id ?? null,
    sessionId,
  };
}

export function actorFromToken(token: string): { userId: string; sessionId: string } {
  const claims = verifyAccessToken(token);
  return { userId: claims.sub, sessionId: claims.sid };
}
