import { and, eq, inArray } from "drizzle-orm";
import { type IncidentInput } from "@ewn/contracts";
import { db } from "../db";
import {
  agentPuAssignments,
  evidenceLinks,
  incidents,
  incidentVersions,
  notifications,
  pollingUnits,
  roles,
  submissionAnomalyFlags,
  userRoles,
} from "../db/schema";
import { forbidden } from "../lib/errors";
import { emitOutbox } from "../lib/outbox";
import { writeAudit } from "../lib/audit";
import { hub } from "../realtime/hub";
import type { RequestActor } from "../lib/auth-context";
import { detectSubmissionAnomalies, getPollingUnitCoords } from "./anomaly.service";

export async function notifyControlRoomStaff(title: string, body: string, data: Record<string, unknown>): Promise<void> {
  const staffRows = await db
    .selectDistinct({ userId: userRoles.userId })
    .from(userRoles)
    .innerJoin(roles, eq(roles.id, userRoles.roleId))
    .where(inArray(roles.name, ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR", "VERIFICATION_OFFICER"]));
  if (!staffRows.length) return;
  await db.insert(notifications).values(
    staffRows.map((s) => ({
      userId: s.userId,
      type: "SECURITY_ALERT" as const,
      title,
      body,
      data,
    })),
  );
}

export async function createIncident(actor: RequestActor, input: IncidentInput): Promise<{ id: string; duplicate: boolean }> {
  const [dup] = await db.select().from(incidents).where(eq(incidents.clientId, input.clientId)).limit(1);
  if (dup) return { id: dup.id, duplicate: true };

  const isAdminStaff = actor.roles.some((r) =>
    ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR", "STATE_COORDINATOR", "LGA_COORDINATOR"].includes(r),
  );

  let resolvedStateId = input.stateId ?? null;
  let resolvedLgaId = input.lgaId ?? null;
  let resolvedWardId = input.wardId ?? null;

  if (actor.roles.includes("POLLING_UNIT_AGENT") && !isAdminStaff) {
    if (!actor.agentId) throw forbidden("Polling unit agent profile required");
    if (!input.pollingUnitId) throw forbidden("Polling unit is required for agent incident reports");
    const [assigned] = await db
      .select()
      .from(agentPuAssignments)
      .where(
        and(
          eq(agentPuAssignments.agentId, actor.agentId),
          eq(agentPuAssignments.electionId, input.electionId),
          eq(agentPuAssignments.pollingUnitId, input.pollingUnitId),
          eq(agentPuAssignments.status, "ACTIVE"),
        ),
      )
      .limit(1);
    if (!assigned) throw forbidden("Agent is not assigned to this polling unit for this election");
  }

  if (input.pollingUnitId && (!resolvedStateId || !resolvedLgaId || !resolvedWardId)) {
    const [pu] = await db.select().from(pollingUnits).where(eq(pollingUnits.id, input.pollingUnitId)).limit(1);
    if (pu) {
      resolvedStateId = resolvedStateId ?? pu.stateId;
      resolvedLgaId = resolvedLgaId ?? pu.lgaId;
      resolvedWardId = resolvedWardId ?? pu.wardId;
    }
  }

  const isPanic = Boolean(input.isPanic);
  const isUrgent = Boolean(input.isUrgent || isPanic);
  const severity = isPanic ? "CRITICAL" : input.severity;

  const [row] = await db
    .insert(incidents)
    .values({
      clientId: input.clientId,
      electionId: input.electionId,
      category: input.category,
      severity,
      title: input.title,
      description: input.description,
      reportedByUserId: actor.id,
      observerId: actor.observerId,
      agentId: actor.agentId,
      stateId: resolvedStateId,
      lgaId: resolvedLgaId,
      wardId: resolvedWardId,
      pollingUnitId: input.pollingUnitId ?? null,
      location: input.latitude != null && input.longitude != null ? { x: input.longitude, y: input.latitude } : null,
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : null,
      isUrgent,
      isPanic,
      isPublic: false,
      claimStatus: "ALLEGATION",
      source: input.source,
    })
    .returning();
  if (!row) throw new Error("insert failed");

  if (input.evidenceIds?.length) {
    for (const evidenceId of input.evidenceIds) {
      await db.insert(evidenceLinks).values({ evidenceId, targetType: "INCIDENT", targetId: row.id }).onConflictDoNothing();
    }
  }

  if (input.pollingUnitId && input.latitude != null && input.longitude != null) {
    const puCoords = await getPollingUnitCoords(input.pollingUnitId);
    const { anomalies } = detectSubmissionAnomalies({
      puCoords,
      submittedCoords: { lat: input.latitude, lng: input.longitude },
      submittedAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
    });
    if (anomalies.length > 0) {
      await db.insert(submissionAnomalyFlags).values(
        anomalies.map((a) => ({
          targetType: "INCIDENT",
          targetId: row.id,
          electionId: input.electionId,
          pollingUnitId: input.pollingUnitId ?? null,
          agentId: actor.agentId,
          flagType: a.flagType,
          severity: a.severity,
          details: { message: a.message, ...a.details },
        })),
      );
    }
  }

  if (isPanic) {
    await db.insert(submissionAnomalyFlags).values({
      targetType: "INCIDENT",
      targetId: row.id,
      electionId: input.electionId,
      pollingUnitId: input.pollingUnitId ?? null,
      agentId: actor.agentId,
      flagType: "PANIC_ALERT",
      severity: "CRITICAL",
      details: { message: `Panic incident flagged: ${input.title}` },
    });
    await notifyControlRoomStaff("PANIC ALERT: Incident reported", input.title, {
      incidentId: row.id,
      electionId: input.electionId,
      pollingUnitId: input.pollingUnitId ?? null,
      agentId: actor.agentId,
    });
  }

  await db.insert(incidentVersions).values({ incidentId: row.id, version: 1, snapshot: row as unknown as object });
  await writeAudit({ actor, action: isPanic ? "incident.panic_created" : "incident.created", targetType: "incident", targetId: row.id });
  await emitOutbox({
    aggregateType: "incident",
    aggregateId: row.id,
    eventType: isPanic ? "agent.panic" : "incident.created",
    payload: { id: row.id, electionId: input.electionId, pollingUnitId: input.pollingUnitId ?? null, agentId: actor.agentId, isUrgent, isPanic },
  });
  hub.broadcast("admin:control-room", {
    type: isPanic ? "agent.panic" : "incident.created",
    data: { id: row.id, title: row.title, severity: row.severity, pollingUnitId: row.pollingUnitId, agentId: actor.agentId, isUrgent, isPanic },
    at: new Date().toISOString(),
  });
  return { id: row.id, duplicate: false };
}
