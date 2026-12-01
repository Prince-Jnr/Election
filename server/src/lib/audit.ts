import { db } from "../db";
import { auditEvents } from "../db/schema";
import type { Actor } from "@ewn/permissions";

export interface AuditInput {
  actor?: Actor | null;
  action: string;
  targetType?: string;
  targetId?: string;
  ip?: string;
  userAgent?: string;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
}

/** Append-only audit trail. Never blocks the business action. */
export async function writeAudit(input: AuditInput): Promise<void> {
  try {
    await db.insert(auditEvents).values({
      actorId: input.actor?.id ?? null,
      actorRole: input.actor?.roles?.[0] ?? null,
      action: input.action,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      before: input.before ?? null,
      after: input.after ?? null,
      metadata: input.metadata ?? {},
    });
  } catch {
    // auditing must not crash the request path
  }
}
