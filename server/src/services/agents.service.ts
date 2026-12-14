import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type {
  AgentAssignInput,
  AgentCheckInInput,
  AgentCheckpointInput,
  AgentCreateInput,
  AgentIncidentInput,
  AgentMessageInput,
  AgentReplyInput,
  AgentResultSubmissionInput,
  AgentUpdateInput,
} from "@ewn/contracts";
import { canViewFullPhone } from "@ewn/permissions";
import { maskPhone, normalizePhoneE164 } from "@ewn/validation";
import { db } from "../db";
import {
  agentCheckins,
  agentCheckpoints,
  agentMessages,
  agentPuAssignments,
  candidateContestAssignments,
  contests,
  elections,
  incidents,
  notifications,
  politicalParties,
  pollingUnitAgents,
  pollingUnits,
  resultSubmissions,
  roles,
  submissionAnomalyFlags,
  syncReceipts,
  userProfiles,
  userRoles,
  users,
} from "../db/schema";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors";
import { hashPassword } from "../lib/password";
import { writeAudit } from "../lib/audit";
import { emitOutbox } from "../lib/outbox";
import { hub } from "../realtime/hub";
import type { RequestActor } from "../lib/auth-context";
import { detectSubmissionAnomalies, getPollingUnitCoords } from "./anomaly.service";
import { createIncident, notifyControlRoomStaff } from "./incidents.service";
import { createResultSubmission } from "./results.service";

export function formatAgentPii(
  agent: typeof pollingUnitAgents.$inferSelect,
  actor: Pick<RequestActor, "roles">,
) {
  const showFull = canViewFullPhone(actor.roles);
  return {
    id: agent.id,
    userId: agent.userId,
    agentCode: agent.agentCode,
    fullName: agent.fullName,
    phone: showFull ? agent.phoneE164 : maskPhone(agent.phoneE164),
    phoneMasked: maskPhone(agent.phoneE164),
    status: agent.status,
    createdByUserId: agent.createdByUserId,
    invitedAt: agent.invitedAt,
    activatedAt: agent.activatedAt,
    disabledAt: agent.disabledAt,
    lastCheckinAt: agent.lastCheckinAt,
    lastSeenAt: agent.lastSeenAt,
    notes: agent.notes,
    createdAt: agent.createdAt,
    updatedAt: agent.updatedAt,
  };
}

export async function requireActiveAgentAssignment(
  agentId: string | null,
  electionId?: string,
  pollingUnitId?: string,
) {
  if (!agentId) throw forbidden("Polling unit agent profile required");
  const [agent] = await db.select().from(pollingUnitAgents).where(eq(pollingUnitAgents.id, agentId)).limit(1);
  if (!agent || agent.deletedAt) throw forbidden("Agent account not found");
  if (agent.status !== "ACTIVE") throw forbidden(`Agent account is ${agent.status.toLowerCase()}`);

  const assignments = await db
    .select()
    .from(agentPuAssignments)
    .where(and(eq(agentPuAssignments.agentId, agentId), eq(agentPuAssignments.status, "ACTIVE")));

  if (assignments.length === 0) {
    throw forbidden("No active polling unit assignment found for this agent");
  }

  let match: typeof agentPuAssignments.$inferSelect | undefined;
  if (electionId && pollingUnitId) {
    match = assignments.find((a) => a.electionId === electionId && a.pollingUnitId === pollingUnitId);
  } else if (electionId) {
    match = assignments.find((a) => a.electionId === electionId);
  } else if (pollingUnitId) {
    match = assignments.find((a) => a.pollingUnitId === pollingUnitId);
  } else if (assignments.length === 1) {
    match = assignments[0];
  } else {
    throw badRequest("Specify electionId or pollingUnitId when multiple active assignments exist");
  }

  if (!match) {
    throw forbidden("Agent is only permitted to act for their assigned polling unit in the assigned election");
  }

  return { agent, assignment: match };
}

export async function createAgentByStaff(actor: RequestActor, input: AgentCreateInput) {
  const phoneE164 = normalizePhoneE164(input.phone);
  if (!phoneE164) throw badRequest("Invalid phone number format. Use E.164 (e.g. +2348012345678) or Nigerian 11-digit format.");
  const phoneLast4 = phoneE164.slice(-4);

  const [existingPhone] = await db
    .select({ id: pollingUnitAgents.id })
    .from(pollingUnitAgents)
    .where(eq(pollingUnitAgents.phoneE164, phoneE164))
    .limit(1);
  if (existingPhone) throw conflict("An agent with this phone number already exists");

  const [roleRow] = await db.select().from(roles).where(eq(roles.name, "POLLING_UNIT_AGENT")).limit(1);
  if (!roleRow) throw badRequest("POLLING_UNIT_AGENT role is not seeded");

  const email = input.email ? input.email.trim().toLowerCase() : `agent+${randomUUID()}@agents.sems.local`;
  const [existingEmail] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
  if (existingEmail) throw conflict("A user with this email already exists");

  const status = input.status ?? (input.password ? "ACTIVE" : "INVITED");
  const passwordHash = input.password ? await hashPassword(input.password) : `!invited-${randomUUID()}`;
  const agentCode = `SEMS-AGT-${randomUUID().replace(/-/g, "").slice(0, 6).toUpperCase()}`;

  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email,
        passwordHash,
        fullName: input.fullName.trim(),
        phone: phoneE164,
        status: status === "DISABLED" ? "SUSPENDED" : "ACTIVE",
        emailVerifiedAt: input.password ? new Date() : null,
      })
      .returning();
    if (!user) throw new Error("Failed to create agent user");

    await tx.insert(userProfiles).values({ userId: user.id }).onConflictDoNothing();
    await tx.insert(userRoles).values({ userId: user.id, roleId: roleRow.id, grantedBy: actor.id }).onConflictDoNothing();

    const [agent] = await tx
      .insert(pollingUnitAgents)
      .values({
        userId: user.id,
        agentCode,
        fullName: input.fullName.trim(),
        phoneE164,
        phoneLast4,
        status,
        createdByUserId: actor.id,
        activatedAt: status === "ACTIVE" ? new Date() : null,
        disabledAt: status === "DISABLED" ? new Date() : null,
        notes: input.notes ?? null,
      })
      .returning();
    if (!agent) throw new Error("Failed to create agent profile");

    let assignment: typeof agentPuAssignments.$inferSelect | null = null;
    if (input.electionId && input.pollingUnitId) {
      const [pu] = await tx.select().from(pollingUnits).where(eq(pollingUnits.id, input.pollingUnitId)).limit(1);
      if (!pu) throw badRequest("Unknown polling unit");
      const [el] = await tx.select().from(elections).where(eq(elections.id, input.electionId)).limit(1);
      if (!el) throw badRequest("Unknown election");
      const [assigned] = await tx
        .insert(agentPuAssignments)
        .values({
          agentId: agent.id,
          electionId: input.electionId,
          pollingUnitId: input.pollingUnitId,
          contestId: input.contestId ?? null,
          assignedByUserId: actor.id,
          status: "ACTIVE",
        })
        .returning();
      assignment = assigned ?? null;
    }

    return { user, agent, assignment };
  });

  await writeAudit({
    actor,
    action: "agent.created",
    targetType: "polling_unit_agent",
    targetId: created.agent.id,
    after: { agentCode, status, electionId: input.electionId ?? null, pollingUnitId: input.pollingUnitId ?? null },
  });
  await emitOutbox({
    aggregateType: "agent",
    aggregateId: created.agent.id,
    eventType: "agent.created",
    payload: { agentId: created.agent.id, agentCode, status },
  });

  return {
    agent: formatAgentPii(created.agent, actor),
    assignment: created.assignment,
  };
}

export async function assignAgentToPollingUnit(actor: RequestActor, agentId: string, input: AgentAssignInput) {
  const [agent] = await db.select().from(pollingUnitAgents).where(eq(pollingUnitAgents.id, agentId)).limit(1);
  if (!agent || agent.deletedAt) throw notFound("Agent not found");

  const [pu] = await db.select().from(pollingUnits).where(eq(pollingUnits.id, input.pollingUnitId)).limit(1);
  if (!pu) throw badRequest("Unknown polling unit");

  const [election] = await db.select().from(elections).where(eq(elections.id, input.electionId)).limit(1);
  if (!election) throw badRequest("Unknown election");

  const [row] = await db
    .insert(agentPuAssignments)
    .values({
      agentId,
      electionId: input.electionId,
      pollingUnitId: input.pollingUnitId,
      contestId: input.contestId ?? null,
      assignedByUserId: actor.id,
      status: "ACTIVE",
      notes: input.notes ?? null,
    })
    .onConflictDoUpdate({
      target: [agentPuAssignments.agentId, agentPuAssignments.electionId],
      set: {
        pollingUnitId: input.pollingUnitId,
        contestId: input.contestId ?? null,
        assignedByUserId: actor.id,
        status: "ACTIVE",
        notes: input.notes ?? null,
        updatedAt: new Date(),
      },
    })
    .returning();

  await writeAudit({
    actor,
    action: "agent.assigned",
    targetType: "agent_pu_assignment",
    targetId: row!.id,
    after: { agentId, electionId: input.electionId, pollingUnitId: input.pollingUnitId },
  });
  await emitOutbox({
    aggregateType: "agent_assignment",
    aggregateId: row!.id,
    eventType: "agent.assigned",
    payload: { agentId, electionId: input.electionId, pollingUnitId: input.pollingUnitId },
  });
  hub.broadcast("admin:control-room", {
    type: "agent.assigned",
    data: { agentId, electionId: input.electionId, pollingUnitId: input.pollingUnitId, puCode: pu.code },
    at: new Date().toISOString(),
  });
  return { assignment: row, pollingUnit: pu };
}

export async function updateAgentByStaff(actor: RequestActor, agentId: string, input: AgentUpdateInput) {
  const [prev] = await db.select().from(pollingUnitAgents).where(eq(pollingUnitAgents.id, agentId)).limit(1);
  if (!prev || prev.deletedAt) throw notFound("Agent not found");

  const patch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.fullName !== undefined) patch.fullName = input.fullName.trim();
  if (input.notes !== undefined) patch.notes = input.notes;
  if (input.phone !== undefined) {
    const phoneE164 = normalizePhoneE164(input.phone);
    if (!phoneE164) throw badRequest("Invalid phone number");
    patch.phoneE164 = phoneE164;
    patch.phoneLast4 = phoneE164.slice(-4);
  }
  if (input.status !== undefined) {
    patch.status = input.status;
    if (input.status === "ACTIVE" && !prev.activatedAt) patch.activatedAt = new Date();
    if (input.status === "DISABLED") patch.disabledAt = new Date();
  }

  const [updated] = await db.update(pollingUnitAgents).set(patch).where(eq(pollingUnitAgents.id, agentId)).returning();
  if (!updated) throw notFound("Agent not found");

  const userPatch: Record<string, unknown> = { updatedAt: new Date() };
  if (input.fullName !== undefined) userPatch.fullName = input.fullName.trim();
  if (patch.phoneE164) userPatch.phone = patch.phoneE164;
  if (input.status !== undefined) {
    userPatch.status = input.status === "DISABLED" ? "SUSPENDED" : "ACTIVE";
  }
  await db.update(users).set(userPatch).where(eq(users.id, updated.userId));

  await writeAudit({
    actor,
    action: "agent.updated",
    targetType: "polling_unit_agent",
    targetId: agentId,
    before: { status: prev.status },
    after: { status: updated.status },
  });
  return formatAgentPii(updated, actor);
}

export async function activateAgentAccount(phoneRaw: string, agentCodeRaw: string, password: string) {
  const phoneE164 = normalizePhoneE164(phoneRaw);
  if (!phoneE164) throw badRequest("Invalid phone number");
  const code = agentCodeRaw.trim().toUpperCase();

  const [agent] = await db
    .select()
    .from(pollingUnitAgents)
    .where(and(eq(pollingUnitAgents.phoneE164, phoneE164), eq(pollingUnitAgents.agentCode, code)))
    .limit(1);
  if (!agent || agent.deletedAt) throw notFound("No matching invited agent found");
  if (agent.status === "DISABLED") throw forbidden("Agent account is disabled");

  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await tx
      .update(users)
      .set({ passwordHash, status: "ACTIVE", emailVerifiedAt: new Date(), updatedAt: new Date() })
      .where(eq(users.id, agent.userId));
    await tx
      .update(pollingUnitAgents)
      .set({ status: "ACTIVE", activatedAt: agent.activatedAt ?? new Date(), updatedAt: new Date() })
      .where(eq(pollingUnitAgents.id, agent.id));
  });

  await writeAudit({
    actor: { id: agent.userId, roles: ["POLLING_UNIT_AGENT"], permissions: [], geographicScopes: [] },
    action: "agent.activated",
    targetType: "polling_unit_agent",
    targetId: agent.id,
  });
  return { activated: true, agentCode: agent.agentCode };
}

export async function agentCheckIn(actor: RequestActor, input: AgentCheckInInput) {
  const [dup] = await db.select().from(agentCheckins).where(eq(agentCheckins.clientId, input.clientId)).limit(1);
  if (dup) return { duplicate: true, checkIn: dup };

  const { agent, assignment } = await requireActiveAgentAssignment(actor.agentId, input.electionId, input.pollingUnitId);
  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
  const puCoords = await getPollingUnitCoords(assignment.pollingUnitId);
  const submittedCoords =
    input.latitude != null && input.longitude != null ? { lat: input.latitude, lng: input.longitude } : null;

  const { distanceFromPuMeters, anomalies } = detectSubmissionAnomalies({
    puCoords,
    submittedCoords,
    submittedAt: occurredAt,
  });
  const isSuspiciousGps = anomalies.some((a) => a.flagType === "GPS_FAR_FROM_PU");

  const [row] = await db
    .insert(agentCheckins)
    .values({
      clientId: input.clientId,
      agentId: agent.id,
      electionId: assignment.electionId,
      pollingUnitId: assignment.pollingUnitId,
      assignmentId: assignment.id,
      type: input.type,
      location: submittedCoords ? { x: submittedCoords.lng, y: submittedCoords.lat } : null,
      gpsAccuracyMeters: input.gpsAccuracyMeters ?? null,
      distanceFromPuMeters,
      isSuspiciousGps,
      channel: input.channel,
      occurredAt,
    })
    .returning();

  await db
    .update(pollingUnitAgents)
    .set({
      lastCheckinAt: input.type === "CHECK_IN" ? occurredAt : agent.lastCheckinAt,
      lastSeenAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(pollingUnitAgents.id, agent.id));

  if (anomalies.length > 0 && row) {
    await db.insert(submissionAnomalyFlags).values(
      anomalies.map((a) => ({
        targetType: "CHECKIN",
        targetId: row.id,
        electionId: assignment.electionId,
        pollingUnitId: assignment.pollingUnitId,
        agentId: agent.id,
        flagType: a.flagType,
        severity: a.severity,
        details: { message: a.message, ...a.details },
      })),
    );
  }

  await db
    .insert(syncReceipts)
    .values({
      clientId: input.clientId,
      kind: "AGENT_CHECK_IN",
      userId: actor.id,
      accepted: true,
      duplicate: false,
      serverId: row!.id,
      syncState: "RECEIVED_BY_SERVER",
    })
    .onConflictDoNothing();

  await writeAudit({
    actor,
    action: input.type === "CHECK_IN" ? "agent.checked_in" : "agent.checked_out",
    targetType: "agent_checkin",
    targetId: row!.id,
    metadata: { pollingUnitId: assignment.pollingUnitId, distanceFromPuMeters, isSuspiciousGps, channel: input.channel },
  });
  await emitOutbox({
    aggregateType: "agent_checkin",
    aggregateId: row!.id,
    eventType: input.type === "CHECK_IN" ? "agent.checked_in" : "agent.checked_out",
    payload: {
      id: row!.id,
      agentId: agent.id,
      electionId: assignment.electionId,
      pollingUnitId: assignment.pollingUnitId,
      isSuspiciousGps,
    },
  });
  hub.broadcast("admin:control-room", {
    type: input.type === "CHECK_IN" ? "agent.checked_in" : "agent.checked_out",
    data: {
      id: row!.id,
      agentId: agent.id,
      agentName: agent.fullName,
      electionId: assignment.electionId,
      pollingUnitId: assignment.pollingUnitId,
      isSuspiciousGps,
      channel: input.channel,
    },
    at: new Date().toISOString(),
  });

  return { duplicate: false, checkIn: row, distanceFromPuMeters, isSuspiciousGps };
}

export async function agentLogCheckpoint(actor: RequestActor, input: AgentCheckpointInput) {
  const [dup] = await db.select().from(agentCheckpoints).where(eq(agentCheckpoints.clientId, input.clientId)).limit(1);
  if (dup) return { duplicate: true, checkpoint: dup };

  const { agent, assignment } = await requireActiveAgentAssignment(actor.agentId, input.electionId, input.pollingUnitId);
  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
  const puCoords = await getPollingUnitCoords(assignment.pollingUnitId);
  const submittedCoords =
    input.latitude != null && input.longitude != null ? { lat: input.latitude, lng: input.longitude } : null;

  const { distanceFromPuMeters, anomalies } = detectSubmissionAnomalies({
    puCoords,
    submittedCoords,
    submittedAt: occurredAt,
  });
  const isSuspiciousGps = anomalies.some((a) => a.flagType === "GPS_FAR_FROM_PU");

  const [row] = await db
    .insert(agentCheckpoints)
    .values({
      clientId: input.clientId,
      agentId: agent.id,
      electionId: assignment.electionId,
      pollingUnitId: assignment.pollingUnitId,
      checkpointType: input.checkpointType,
      notes: input.notes ?? null,
      location: submittedCoords ? { x: submittedCoords.lng, y: submittedCoords.lat } : null,
      distanceFromPuMeters,
      isSuspiciousGps,
      channel: input.channel,
      occurredAt,
    })
    .returning();

  await db.update(pollingUnitAgents).set({ lastSeenAt: new Date(), updatedAt: new Date() }).where(eq(pollingUnitAgents.id, agent.id));

  if (anomalies.length > 0 && row) {
    await db.insert(submissionAnomalyFlags).values(
      anomalies.map((a) => ({
        targetType: "CHECKPOINT",
        targetId: row.id,
        electionId: assignment.electionId,
        pollingUnitId: assignment.pollingUnitId,
        agentId: agent.id,
        flagType: a.flagType,
        severity: a.severity,
        details: { message: a.message, ...a.details },
      })),
    );
  }

  await db
    .insert(syncReceipts)
    .values({
      clientId: input.clientId,
      kind: "AGENT_CHECKPOINT",
      userId: actor.id,
      accepted: true,
      duplicate: false,
      serverId: row!.id,
      syncState: "RECEIVED_BY_SERVER",
    })
    .onConflictDoNothing();

  await writeAudit({
    actor,
    action: "agent.checkpoint_logged",
    targetType: "agent_checkpoint",
    targetId: row!.id,
    metadata: { checkpointType: input.checkpointType, pollingUnitId: assignment.pollingUnitId, isSuspiciousGps },
  });
  await emitOutbox({
    aggregateType: "agent_checkpoint",
    aggregateId: row!.id,
    eventType: "agent.checkpoint",
    payload: {
      id: row!.id,
      agentId: agent.id,
      electionId: assignment.electionId,
      pollingUnitId: assignment.pollingUnitId,
      checkpointType: input.checkpointType,
    },
  });
  hub.broadcast("admin:control-room", {
    type: "agent.checkpoint",
    data: {
      id: row!.id,
      agentId: agent.id,
      agentName: agent.fullName,
      electionId: assignment.electionId,
      pollingUnitId: assignment.pollingUnitId,
      checkpointType: input.checkpointType,
    },
    at: new Date().toISOString(),
  });

  return { duplicate: false, checkpoint: row, distanceFromPuMeters, isSuspiciousGps };
}

export async function agentSubmitResult(actor: RequestActor, input: AgentResultSubmissionInput) {
  const { assignment } = await requireActiveAgentAssignment(actor.agentId, input.electionId, input.pollingUnitId);

  let contestId = input.contestId ?? assignment.contestId ?? null;
  if (!contestId) {
    const [firstContest] = await db
      .select({ id: contests.id })
      .from(contests)
      .where(eq(contests.electionId, assignment.electionId))
      .limit(1);
    contestId = firstContest?.id ?? null;
  }
  if (!contestId) throw badRequest("No contest found for this election");

  const [pu] = await db.select().from(pollingUnits).where(eq(pollingUnits.id, assignment.pollingUnitId)).limit(1);
  if (!pu) throw badRequest("Assigned polling unit not found");

  // Map party-by-party or candidate entries to contest candidateId rows
  const contestCandidates = await db
    .select({
      candidateId: candidateContestAssignments.candidateId,
      partyId: candidateContestAssignments.partyId,
      abbreviation: politicalParties.abbreviation,
      shortName: politicalParties.shortName,
      partyName: politicalParties.name,
    })
    .from(candidateContestAssignments)
    .leftJoin(politicalParties, eq(politicalParties.id, candidateContestAssignments.partyId))
    .where(eq(candidateContestAssignments.contestId, contestId));

  const candidateVotes = input.partyVotes.map((pv) => {
    if (pv.candidateId) {
      const ok = contestCandidates.some((c) => c.candidateId === pv.candidateId);
      if (!ok) throw badRequest(`Candidate ${pv.candidateId} is not assigned to this contest`);
      return { candidateId: pv.candidateId, votes: pv.votes };
    }
    if (pv.partyId) {
      const found = contestCandidates.find((c) => c.partyId === pv.partyId);
      if (!found) throw badRequest(`No candidate mapped for party ${pv.partyId} in this contest`);
      return { candidateId: found.candidateId, votes: pv.votes };
    }
    if (pv.partyAbbreviation) {
      const target = pv.partyAbbreviation.trim().toUpperCase();
      const found = contestCandidates.find(
        (c) =>
          c.abbreviation?.trim().toUpperCase() === target ||
          c.shortName?.trim().toUpperCase() === target ||
          c.partyName?.trim().toUpperCase() === target,
      );
      if (!found) throw badRequest(`Unknown party code '${pv.partyAbbreviation}' for this contest`);
      return { candidateId: found.candidateId, votes: pv.votes };
    }
    throw badRequest("Each partyVotes item must supply candidateId, partyId, or partyAbbreviation");
  });

  const outcome = await createResultSubmission(actor, {
    clientId: input.clientId,
    electionId: assignment.electionId,
    contestId,
    pollingUnitId: assignment.pollingUnitId,
    stateId: pu.stateId,
    lgaId: pu.lgaId,
    wardId: pu.wardId,
    registeredVoters: input.registeredVoters ?? pu.registeredVoters,
    accreditedVoters: input.accreditedVoters,
    totalBallotsCast: input.totalBallotsCast,
    validVotes: input.validVotes,
    invalidVotes: input.invalidVotes,
    rejectedBallots: input.rejectedBallots ?? 0,
    candidateVotes,
    observerNotes: input.observerNotes,
    evidenceIds: input.evidenceIds,
    latitude: input.latitude,
    longitude: input.longitude,
    submittedAt: input.submittedAt,
    source: input.source,
  });

  if (!outcome.duplicate) {
    await db
      .insert(syncReceipts)
      .values({
        clientId: input.clientId,
        kind: "RESULT",
        userId: actor.id,
        accepted: true,
        duplicate: false,
        serverId: outcome.id,
        syncState: "RECEIVED_BY_SERVER",
      })
      .onConflictDoNothing();
    await db.update(pollingUnitAgents).set({ lastSeenAt: new Date(), updatedAt: new Date() }).where(eq(pollingUnitAgents.id, assignment.agentId));
  }

  return outcome;
}

export async function agentReportIncident(actor: RequestActor, input: AgentIncidentInput) {
  const { assignment } = await requireActiveAgentAssignment(actor.agentId, input.electionId, input.pollingUnitId);
  const outcome = await createIncident(actor, {
    clientId: input.clientId,
    electionId: assignment.electionId,
    pollingUnitId: assignment.pollingUnitId,
    category: input.category,
    severity: input.severity,
    title: input.title,
    description: input.description,
    latitude: input.latitude,
    longitude: input.longitude,
    occurredAt: input.occurredAt,
    evidenceIds: input.evidenceIds,
    isPublic: false,
    isUrgent: input.isUrgent,
    isPanic: input.isPanic,
    source: input.source,
  });
  if (!outcome.duplicate) {
    await db
      .insert(syncReceipts)
      .values({
        clientId: input.clientId,
        kind: "INCIDENT",
        userId: actor.id,
        accepted: true,
        duplicate: false,
        serverId: outcome.id,
        syncState: "RECEIVED_BY_SERVER",
      })
      .onConflictDoNothing();
    await db.update(pollingUnitAgents).set({ lastSeenAt: new Date(), updatedAt: new Date() }).where(eq(pollingUnitAgents.id, assignment.agentId));
  }
  return outcome;
}

export async function agentSendMessage(actor: RequestActor, input: AgentMessageInput) {
  if (input.clientId) {
    const [dup] = await db.select().from(agentMessages).where(eq(agentMessages.clientId, input.clientId)).limit(1);
    if (dup) return { duplicate: true, message: dup };
  }

  const { agent, assignment } = await requireActiveAgentAssignment(actor.agentId, input.electionId, input.pollingUnitId);
  const isPanic = Boolean(input.isPanic);
  const isUrgent = Boolean(input.isUrgent || isPanic);

  const [row] = await db
    .insert(agentMessages)
    .values({
      clientId: input.clientId ?? null,
      agentId: agent.id,
      electionId: assignment.electionId,
      pollingUnitId: assignment.pollingUnitId,
      direction: "INBOUND",
      channel: input.channel,
      senderUserId: actor.id,
      body: input.body.trim(),
      quickStatus: input.quickStatus ?? null,
      isUrgent,
      isPanic,
      deliveryStatus: "RECEIVED",
    })
    .returning();

  await db.update(pollingUnitAgents).set({ lastSeenAt: new Date(), updatedAt: new Date() }).where(eq(pollingUnitAgents.id, agent.id));

  if (isPanic && row) {
    await db.insert(submissionAnomalyFlags).values({
      targetType: "MESSAGE",
      targetId: row.id,
      electionId: assignment.electionId,
      pollingUnitId: assignment.pollingUnitId,
      agentId: agent.id,
      flagType: "PANIC_ALERT",
      severity: "CRITICAL",
      details: { message: `Agent panic alert: ${row.body}` },
    });
    await notifyControlRoomStaff(
      `PANIC ALERT from ${agent.fullName}`,
      row.body,
      { messageId: row.id, agentId: agent.id, pollingUnitId: assignment.pollingUnitId, electionId: assignment.electionId },
    );
  }

  if (input.clientId && row) {
    await db
      .insert(syncReceipts)
      .values({
        clientId: input.clientId,
        kind: "AGENT_MESSAGE",
        userId: actor.id,
        accepted: true,
        duplicate: false,
        serverId: row.id,
        syncState: "RECEIVED_BY_SERVER",
      })
      .onConflictDoNothing();
  }

  await writeAudit({
    actor,
    action: isPanic ? "agent.panic_alert" : "agent.message_sent",
    targetType: "agent_message",
    targetId: row!.id,
    metadata: { pollingUnitId: assignment.pollingUnitId, quickStatus: input.quickStatus ?? null, isUrgent, isPanic },
  });
  await emitOutbox({
    aggregateType: "agent_message",
    aggregateId: row!.id,
    eventType: isPanic ? "agent.panic" : "agent.message",
    payload: { id: row!.id, agentId: agent.id, pollingUnitId: assignment.pollingUnitId, isUrgent, isPanic },
  });
  hub.broadcast("admin:control-room", {
    type: isPanic ? "agent.panic" : "agent.message",
    data: {
      id: row!.id,
      agentId: agent.id,
      agentName: agent.fullName,
      pollingUnitId: assignment.pollingUnitId,
      electionId: assignment.electionId,
      body: row!.body,
      quickStatus: row!.quickStatus,
      isUrgent,
      isPanic,
    },
    at: new Date().toISOString(),
  });

  return { duplicate: false, message: row };
}

export async function staffReplyToAgent(actor: RequestActor, agentId: string, input: AgentReplyInput) {
  const [agent] = await db.select().from(pollingUnitAgents).where(eq(pollingUnitAgents.id, agentId)).limit(1);
  if (!agent || agent.deletedAt) throw notFound("Agent not found");

  let electionId = input.electionId ?? null;
  let pollingUnitId: string | null = null;
  if (!electionId) {
    const [activeAssign] = await db
      .select()
      .from(agentPuAssignments)
      .where(and(eq(agentPuAssignments.agentId, agentId), eq(agentPuAssignments.status, "ACTIVE")))
      .orderBy(desc(agentPuAssignments.createdAt))
      .limit(1);
    electionId = activeAssign?.electionId ?? null;
    pollingUnitId = activeAssign?.pollingUnitId ?? null;
  } else {
    const [activeAssign] = await db
      .select()
      .from(agentPuAssignments)
      .where(and(eq(agentPuAssignments.agentId, agentId), eq(agentPuAssignments.electionId, electionId)))
      .limit(1);
    pollingUnitId = activeAssign?.pollingUnitId ?? null;
  }

  if (!electionId) {
    const [anyEl] = await db.select({ id: elections.id }).from(elections).limit(1);
    electionId = anyEl?.id ?? null;
  }
  if (!electionId) throw badRequest("No election found to attach reply");

  const [row] = await db
    .insert(agentMessages)
    .values({
      agentId,
      electionId,
      pollingUnitId,
      direction: "OUTBOUND",
      channel: input.channel,
      senderUserId: actor.id,
      body: input.body.trim(),
      deliveryStatus: "SENT",
    })
    .returning();

  await db.insert(notifications).values({
    userId: agent.userId,
    type: "OPERATIONAL_ANNOUNCEMENT",
    title: "Control room message",
    body: row!.body,
    data: { messageId: row!.id, agentId, pollingUnitId },
  });

  await writeAudit({
    actor,
    action: "agent.reply_sent",
    targetType: "agent_message",
    targetId: row!.id,
    metadata: { agentId, channel: input.channel },
  });
  hub.broadcast(`user:${agent.userId}`, {
    type: "agent.message_reply",
    data: { id: row!.id, body: row!.body, createdAt: row!.createdAt },
    at: new Date().toISOString(),
  });
  hub.broadcast("admin:control-room", {
    type: "agent.reply_sent",
    data: { id: row!.id, agentId, body: row!.body },
    at: new Date().toISOString(),
  });
  return row;
}

export async function getControlRoomOverview(actor: RequestActor, electionIdParam?: string | null) {
  let electionId = electionIdParam ?? null;
  if (!electionId) {
    const [activeEl] = await db
      .select({ id: elections.id })
      .from(elections)
      .orderBy(desc(elections.createdAt))
      .limit(1);
    electionId = activeEl?.id ?? null;
  }

  const allAgents = await db
    .select()
    .from(pollingUnitAgents)
    .where(isNull(pollingUnitAgents.deletedAt))
    .orderBy(desc(pollingUnitAgents.createdAt))
    .limit(500);

  const agentById = new Map(allAgents.map((a) => [a.id, a]));

  const assignments = electionId
    ? await db
        .select()
        .from(agentPuAssignments)
        .where(and(eq(agentPuAssignments.electionId, electionId), eq(agentPuAssignments.status, "ACTIVE")))
    : await db.select().from(agentPuAssignments).where(eq(agentPuAssignments.status, "ACTIVE"));

  const puRows = await db.execute(
    sql`SELECT id, name, code, state_id, lga_id, ward_id, ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng FROM polling_units LIMIT 1000`,
  );
  const pus = puRows.rows as {
    id: string;
    name: string;
    code: string;
    state_id: string;
    lga_id: string;
    ward_id: string;
    lat: number | null;
    lng: number | null;
  }[];

  const checkins = electionId
    ? await db.select().from(agentCheckins).where(eq(agentCheckins.electionId, electionId)).orderBy(desc(agentCheckins.occurredAt)).limit(200)
    : await db.select().from(agentCheckins).orderBy(desc(agentCheckins.occurredAt)).limit(200);

  const checkpoints = electionId
    ? await db.select().from(agentCheckpoints).where(eq(agentCheckpoints.electionId, electionId)).orderBy(desc(agentCheckpoints.occurredAt)).limit(300)
    : await db.select().from(agentCheckpoints).orderBy(desc(agentCheckpoints.occurredAt)).limit(300);

  const results = electionId
    ? await db.select().from(resultSubmissions).where(eq(resultSubmissions.electionId, electionId)).orderBy(desc(resultSubmissions.createdAt)).limit(200)
    : await db.select().from(resultSubmissions).orderBy(desc(resultSubmissions.createdAt)).limit(200);

  const incidentRows = electionId
    ? await db.select().from(incidents).where(eq(incidents.electionId, electionId)).orderBy(desc(incidents.createdAt)).limit(200)
    : await db.select().from(incidents).orderBy(desc(incidents.createdAt)).limit(200);

  const messageRows = electionId
    ? await db.select().from(agentMessages).where(eq(agentMessages.electionId, electionId)).orderBy(desc(agentMessages.createdAt)).limit(200)
    : await db.select().from(agentMessages).orderBy(desc(agentMessages.createdAt)).limit(200);

  // Derive per-PU operational status for map & overview:
  // INCIDENT > RESULT_RECEIVED > COUNTING > VOTING > CHECKED_IN > NO_AGENT
  const assignedPuSet = new Set(assignments.map((a) => a.pollingUnitId));
  const latestCheckinByPu = new Map<string, (typeof checkins)[number]>();
  for (const c of checkins) {
    if (!latestCheckinByPu.has(c.pollingUnitId)) latestCheckinByPu.set(c.pollingUnitId, c);
  }
  const checkpointsByPu = new Map<string, Set<string>>();
  for (const cp of checkpoints) {
    const s = checkpointsByPu.get(cp.pollingUnitId) ?? new Set<string>();
    s.add(cp.checkpointType);
    checkpointsByPu.set(cp.pollingUnitId, s);
  }
  const resultPuSet = new Set(results.map((r) => r.pollingUnitId));
  const openIncidentPuSet = new Set(
    incidentRows.filter((i) => i.pollingUnitId && i.status !== "RESOLVED" && i.status !== "DISMISSED").map((i) => i.pollingUnitId!),
  );

  const puStatuses = pus.map((pu) => {
    const hasAgent = assignedPuSet.has(pu.id);
    const lc = latestCheckinByPu.get(pu.id);
    const checkedIn = lc?.type === "CHECK_IN";
    const cps = checkpointsByPu.get(pu.id);
    let puStatus: "NO_AGENT" | "CHECKED_IN" | "VOTING" | "COUNTING" | "RESULT_RECEIVED" | "INCIDENT" = "NO_AGENT";
    if (openIncidentPuSet.has(pu.id)) puStatus = "INCIDENT";
    else if (resultPuSet.has(pu.id)) puStatus = "RESULT_RECEIVED";
    else if (cps?.has("COUNTING_STARTED") || cps?.has("COUNTING_ENDED")) puStatus = "COUNTING";
    else if (cps?.has("VOTING_STARTED") || cps?.has("VOTING_CLOSED") || cps?.has("ACCREDITATION_STARTED")) puStatus = "VOTING";
    else if (checkedIn || hasAgent) puStatus = checkedIn ? "CHECKED_IN" : "CHECKED_IN";
    if (!hasAgent && !openIncidentPuSet.has(pu.id) && !resultPuSet.has(pu.id) && !checkedIn) puStatus = "NO_AGENT";

    return {
      pollingUnitId: pu.id,
      code: pu.code,
      name: pu.name,
      lat: pu.lat,
      lng: pu.lng,
      hasAgent,
      checkedIn,
      status: puStatus,
    };
  });

  const puById = new Map(pus.map((p) => [p.id, p]));
  const liveFeed = [
    ...checkins.slice(0, 20).map((c) => ({
      id: `checkin-${c.id}`,
      kind: c.type,
      agentId: c.agentId,
      agentName: agentById.get(c.agentId)?.fullName ?? "Agent",
      pollingUnitCode: puById.get(c.pollingUnitId)?.code ?? null,
      summary: `${c.type === "CHECK_IN" ? "Checked in" : "Checked out"}${c.isSuspiciousGps ? " (GPS far from PU)" : ""}`,
      isUrgent: c.isSuspiciousGps,
      at: c.occurredAt,
    })),
    ...checkpoints.slice(0, 20).map((cp) => ({
      id: `checkpoint-${cp.id}`,
      kind: "CHECKPOINT",
      agentId: cp.agentId,
      agentName: agentById.get(cp.agentId)?.fullName ?? "Agent",
      pollingUnitCode: puById.get(cp.pollingUnitId)?.code ?? null,
      summary: cp.checkpointType.replace(/_/g, " ").toLowerCase(),
      isUrgent: cp.isSuspiciousGps,
      at: cp.occurredAt,
    })),
    ...results.slice(0, 20).map((r) => ({
      id: `result-${r.id}`,
      kind: "RESULT",
      agentId: r.agentId,
      agentName: (r.agentId ? agentById.get(r.agentId)?.fullName : null) ?? "Field submitter",
      pollingUnitCode: puById.get(r.pollingUnitId)?.code ?? null,
      summary: `Result submitted (${r.totalBallotsCast} ballots cast · ${r.status})`,
      isUrgent: r.isFlaggedSuspicious || !r.arithmeticOk,
      at: r.submittedAt,
    })),
    ...incidentRows.slice(0, 20).map((inc) => ({
      id: `incident-${inc.id}`,
      kind: inc.isPanic ? "PANIC" : "INCIDENT",
      agentId: inc.agentId,
      agentName: (inc.agentId ? agentById.get(inc.agentId)?.fullName : null) ?? "Reporter",
      pollingUnitCode: inc.pollingUnitId ? puById.get(inc.pollingUnitId)?.code ?? null : null,
      summary: `${inc.severity}: ${inc.title}`,
      isUrgent: inc.isUrgent || inc.isPanic || inc.severity === "CRITICAL",
      at: inc.createdAt,
    })),
    ...messageRows.slice(0, 20).map((m) => ({
      id: `msg-${m.id}`,
      kind: m.isPanic ? "PANIC" : "MESSAGE",
      agentId: m.agentId,
      agentName: agentById.get(m.agentId)?.fullName ?? "Agent",
      pollingUnitCode: m.pollingUnitId ? puById.get(m.pollingUnitId)?.code ?? null : null,
      summary: m.body,
      isUrgent: m.isUrgent || m.isPanic,
      at: m.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
    .slice(0, 50);

  const checkedInAgentIds = new Set<string>();
  const latestByAgent = new Map<string, (typeof checkins)[number]>();
  for (const c of checkins) {
    if (!latestByAgent.has(c.agentId)) latestByAgent.set(c.agentId, c);
  }
  for (const [aid, lc] of latestByAgent) {
    if (lc.type === "CHECK_IN") checkedInAgentIds.add(aid);
  }

  return {
    electionId,
    kpis: {
      pusWithAgent: assignedPuSet.size,
      checkedIn: checkedInAgentIds.size,
      resultsReceived: results.length,
      openIncidents: incidentRows.filter((i) => i.status !== "RESOLVED" && i.status !== "DISMISSED").length,
      activePanicAlerts: messageRows.filter((m) => m.isPanic && !m.acknowledgedAt).length,
    },
    puStatuses,
    liveFeed,
    agents: allAgents.map((a) => formatAgentPii(a, actor)),
  };
}

export function parseCsvRecords(csvText: string): Record<string, string>[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === "\"") {
        if (inQuotes && line[i + 1] === "\"") {
          cur += "\"";
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = splitLine(lines[0]!).map((h) => h.replace(/^"|"$/g, "").trim());
  return lines.slice(1).map((line) => {
    const cols = splitLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (cols[idx] ?? "").replace(/^"|"$/g, "").trim();
    });
    return obj;
  });
}

void inArray;
