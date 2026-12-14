import { Router } from "express";
import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import {
  agentActivateSchema,
  agentAssignSchema,
  agentCheckInSchema,
  agentCheckpointSchema,
  agentCreateSchema,
  agentIncidentSchema,
  agentMessageSchema,
  agentReplySchema,
  agentResultSubmissionSchema,
  agentUpdateSchema,
} from "@ewn/contracts";
import { db } from "../db";
import {
  agentCheckins,
  agentCheckpoints,
  agentMessages,
  agentPuAssignments,
  candidateContestAssignments,
  candidates,
  contests,
  elections,
  incidents,
  politicalParties,
  pollingUnitAgents,
  pollingUnits,
  resultSubmissions,
} from "../db/schema";
import { asyncHandler, authenticate, created, ok, rateLimit, requireGeoAccess, requirePermission } from "../lib/http";
import { badRequest, notFound } from "../lib/errors";
import { writeAudit } from "../lib/audit";
import {
  activateAgentAccount,
  agentCheckIn,
  agentLogCheckpoint,
  agentReportIncident,
  agentSendMessage,
  agentSubmitResult,
  assignAgentToPollingUnit,
  createAgentByStaff,
  formatAgentPii,
  getControlRoomOverview,
  parseCsvRecords,
  requireActiveAgentAssignment,
  staffReplyToAgent,
  updateAgentByStaff,
} from "../services/agents.service";

export const agentsRouter = Router();

// Public invite activation for staff-created INVITED agents
agentsRouter.post(
  "/activate",
  rateLimit({ windowMs: 60_000, max: 15, keyPrefix: "agent-activate" }),
  asyncHandler(async (req, res) => {
    const body = agentActivateSchema.parse(req.body);
    ok(res, await activateAgentAccount(body.phone, body.agentCode, body.password));
  }),
);

// ---------- Agent self & field routes (POLLING_UNIT_AGENT) ----------
agentsRouter.get(
  "/me",
  authenticate,
  requirePermission("agents:self_read"),
  asyncHandler(async (req, res) => {
    if (!req.actor.agentId) throw notFound("Agent profile not found");
    const [agent] = await db.select().from(pollingUnitAgents).where(eq(pollingUnitAgents.id, req.actor.agentId)).limit(1);
    if (!agent || agent.deletedAt) throw notFound("Agent profile not found");

    const assignments = await db
      .select({
        assignment: agentPuAssignments,
        electionName: elections.name,
        electionStatus: elections.status,
        puName: pollingUnits.name,
        puCode: pollingUnits.code,
        registeredVoters: pollingUnits.registeredVoters,
      })
      .from(agentPuAssignments)
      .innerJoin(elections, eq(elections.id, agentPuAssignments.electionId))
      .innerJoin(pollingUnits, eq(pollingUnits.id, agentPuAssignments.pollingUnitId))
      .where(and(eq(agentPuAssignments.agentId, agent.id), eq(agentPuAssignments.status, "ACTIVE")));

    const enriched = await Promise.all(
      assignments.map(async (row) => {
        const contestRows = await db
          .select()
          .from(contests)
          .where(eq(contests.electionId, row.assignment.electionId))
          .limit(10);
        const primaryContestId = row.assignment.contestId ?? contestRows[0]?.id ?? null;
        const ballotOptions = primaryContestId
          ? await db
              .select({
                candidateId: candidateContestAssignments.candidateId,
                candidateName: candidates.fullName,
                partyId: politicalParties.id,
                partyName: politicalParties.name,
                partyAbbreviation: politicalParties.abbreviation,
                partyColor: politicalParties.color,
              })
              .from(candidateContestAssignments)
              .innerJoin(candidates, eq(candidates.id, candidateContestAssignments.candidateId))
              .leftJoin(politicalParties, eq(politicalParties.id, candidateContestAssignments.partyId))
              .where(eq(candidateContestAssignments.contestId, primaryContestId))
          : [];
        return {
          ...row.assignment,
          electionName: row.electionName,
          electionStatus: row.electionStatus,
          pollingUnit: {
            id: row.assignment.pollingUnitId,
            name: row.puName,
            code: row.puCode,
            registeredVoters: row.registeredVoters,
          },
          contests: contestRows,
          ballotOptions,
        };
      }),
    );

    const checkins = await db
      .select()
      .from(agentCheckins)
      .where(eq(agentCheckins.agentId, agent.id))
      .orderBy(desc(agentCheckins.occurredAt))
      .limit(10);

    const checkpoints = await db
      .select()
      .from(agentCheckpoints)
      .where(eq(agentCheckpoints.agentId, agent.id))
      .orderBy(desc(agentCheckpoints.occurredAt))
      .limit(20);

    ok(res, {
      agent: formatAgentPii(agent, req.actor),
      assignments: enriched,
      recentCheckins: checkins,
      recentCheckpoints: checkpoints,
    });
  }),
);

agentsRouter.post(
  "/check-in",
  authenticate,
  requirePermission("agents:checkin"),
  asyncHandler(async (req, res) => {
    const body = agentCheckInSchema.parse(req.body);
    const out = await agentCheckIn(req.actor, body);
    if (out.duplicate) return ok(res, out);
    created(res, out);
  }),
);

agentsRouter.post(
  "/checkpoints",
  authenticate,
  requirePermission("agents:checkpoint"),
  asyncHandler(async (req, res) => {
    const body = agentCheckpointSchema.parse(req.body);
    const out = await agentLogCheckpoint(req.actor, body);
    if (out.duplicate) return ok(res, out);
    created(res, out);
  }),
);

agentsRouter.post(
  "/results",
  authenticate,
  requirePermission("results:submit"),
  asyncHandler(async (req, res) => {
    const body = agentResultSubmissionSchema.parse(req.body);
    const out = await agentSubmitResult(req.actor, body);
    if (out.duplicate) return ok(res, out);
    created(res, out);
  }),
);

agentsRouter.post(
  "/incidents",
  authenticate,
  requirePermission("incidents:create"),
  asyncHandler(async (req, res) => {
    const body = agentIncidentSchema.parse(req.body);
    const out = await agentReportIncident(req.actor, body);
    if (out.duplicate) return ok(res, out);
    created(res, out);
  }),
);

agentsRouter.get(
  "/messages",
  authenticate,
  requirePermission("agents:message"),
  asyncHandler(async (req, res) => {
    const { agent } = await requireActiveAgentAssignment(req.actor.agentId).catch(() => {
      if (!req.actor.agentId) throw badRequest("Agent profile required");
      return { agent: { id: req.actor.agentId }, assignment: null };
    });
    const rows = await db
      .select()
      .from(agentMessages)
      .where(eq(agentMessages.agentId, agent.id))
      .orderBy(desc(agentMessages.createdAt))
      .limit(100);
    ok(res, rows);
  }),
);

agentsRouter.post(
  "/messages",
  authenticate,
  requirePermission("agents:message"),
  asyncHandler(async (req, res) => {
    const body = agentMessageSchema.parse(req.body);
    const out = await agentSendMessage(req.actor, body);
    if (out.duplicate) return ok(res, out);
    created(res, out);
  }),
);

agentsRouter.post(
  "/panic",
  authenticate,
  requirePermission("agents:panic"),
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        clientId: z.string().uuid().optional(),
        electionId: z.string().uuid().optional(),
        pollingUnitId: z.string().uuid().optional(),
        body: z.string().min(1).max(2000).default("URGENT PANIC ALERT from polling unit"),
      })
      .parse(req.body ?? {});
    const out = await agentSendMessage(req.actor, {
      clientId: body.clientId,
      electionId: body.electionId,
      pollingUnitId: body.pollingUnitId,
      body: body.body,
      quickStatus: "PANIC",
      isUrgent: true,
      isPanic: true,
      channel: "WEB",
    });
    created(res, out);
  }),
);

// ---------- Control room / admin routes ----------
agentsRouter.get(
  "/control-room/overview",
  authenticate,
  requirePermission("agents:read"),
  asyncHandler(async (req, res) => {
    const electionId = req.query.electionId ? String(req.query.electionId) : null;
    ok(res, await getControlRoomOverview(req.actor, electionId));
  }),
);

agentsRouter.get(
  "/messages/inbox",
  authenticate,
  requirePermission("agents:read"),
  asyncHandler(async (req, res) => {
    const panicOnly = req.query.panicOnly === "true";
    const unackOnly = req.query.unacknowledgedOnly === "true";
    const rows = await db
      .select({
        message: agentMessages,
        agentName: pollingUnitAgents.fullName,
        agentCode: pollingUnitAgents.agentCode,
        phoneE164: pollingUnitAgents.phoneE164,
        puCode: pollingUnits.code,
        puName: pollingUnits.name,
      })
      .from(agentMessages)
      .innerJoin(pollingUnitAgents, eq(pollingUnitAgents.id, agentMessages.agentId))
      .leftJoin(pollingUnits, eq(pollingUnits.id, agentMessages.pollingUnitId))
      .orderBy(desc(agentMessages.createdAt))
      .limit(200);

    const filtered = rows.filter((r) => {
      if (panicOnly && !r.message.isPanic) return false;
      if (unackOnly && r.message.acknowledgedAt) return false;
      return true;
    });

    ok(
      res,
      filtered.map((r) => ({
        ...r.message,
        agentName: r.agentName,
        agentCode: r.agentCode,
        pollingUnitCode: r.puCode,
        pollingUnitName: r.puName,
      })),
    );
  }),
);

agentsRouter.post(
  "/messages/:messageId/acknowledge",
  authenticate,
  requirePermission("agents:message_reply"),
  asyncHandler(async (req, res) => {
    const id = req.params.messageId!;
    const [row] = await db
      .update(agentMessages)
      .set({ acknowledgedByUserId: req.actor.id, acknowledgedAt: new Date() })
      .where(eq(agentMessages.id, id))
      .returning();
    if (!row) throw notFound("Message not found");
    await writeAudit({ actor: req.actor, action: "agent.message_acknowledged", targetType: "agent_message", targetId: id });
    ok(res, row);
  }),
);

agentsRouter.get(
  "/",
  authenticate,
  requirePermission("agents:read"),
  asyncHandler(async (req, res) => {
    const status = req.query.status ? String(req.query.status) : undefined;
    const rows = await db
      .select()
      .from(pollingUnitAgents)
      .where(
        status
          ? and(isNull(pollingUnitAgents.deletedAt), eq(pollingUnitAgents.status, status as "ACTIVE"))
          : isNull(pollingUnitAgents.deletedAt),
      )
      .orderBy(desc(pollingUnitAgents.createdAt))
      .limit(300);

    const assignments = await db
      .select({
        assignment: agentPuAssignments,
        puCode: pollingUnits.code,
        puName: pollingUnits.name,
        electionName: elections.name,
      })
      .from(agentPuAssignments)
      .innerJoin(pollingUnits, eq(pollingUnits.id, agentPuAssignments.pollingUnitId))
      .innerJoin(elections, eq(elections.id, agentPuAssignments.electionId))
      .where(eq(agentPuAssignments.status, "ACTIVE"));

    const byAgent = new Map<string, (typeof assignments)[number][]>();
    for (const a of assignments) {
      const list = byAgent.get(a.assignment.agentId) ?? [];
      list.push(a);
      byAgent.set(a.assignment.agentId, list);
    }

    ok(
      res,
      rows.map((a) => ({
        ...formatAgentPii(a, req.actor),
        assignments: (byAgent.get(a.id) ?? []).map((x) => ({
          ...x.assignment,
          pollingUnitCode: x.puCode,
          pollingUnitName: x.puName,
          electionName: x.electionName,
        })),
      })),
    );
  }),
);

agentsRouter.post(
  "/",
  authenticate,
  requirePermission("agents:manage"),
  asyncHandler(async (req, res) => {
    const body = agentCreateSchema.parse(req.body);
    if (body.pollingUnitId) {
      const [pu] = await db.select().from(pollingUnits).where(eq(pollingUnits.id, body.pollingUnitId)).limit(1);
      if (pu) requireGeoAccess(req, { stateId: pu.stateId, lgaId: pu.lgaId, wardId: pu.wardId, pollingUnitId: pu.id });
    }
    created(res, await createAgentByStaff(req.actor, body));
  }),
);

agentsRouter.post(
  "/bulk-import",
  authenticate,
  requirePermission("agents:manage"),
  asyncHandler(async (req, res) => {
    const rawRows: Record<string, unknown>[] = Array.isArray(req.body?.rows)
      ? req.body.rows
      : typeof req.body?.csv === "string"
        ? parseCsvRecords(req.body.csv)
        : [];
    const defaultElectionId = req.body?.electionId ? String(req.body.electionId) : undefined;

    let imported = 0;
    const errors: { row: number; message: string }[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const raw = rawRows[i]!;
      try {
        const parsed = z
          .object({
            fullName: z.string().min(2),
            phone: z.string().min(6),
            email: z.string().email().optional().or(z.literal("")),
            password: z.string().min(8).optional().or(z.literal("")),
            electionId: z.string().uuid().optional().or(z.literal("")),
            pollingUnitId: z.string().uuid().optional().or(z.literal("")),
            pollingUnitCode: z.string().optional().or(z.literal("")),
            notes: z.string().optional(),
          })
          .parse(raw);

        let puId = parsed.pollingUnitId || undefined;
        if (!puId && parsed.pollingUnitCode) {
          const [pu] = await db
            .select({ id: pollingUnits.id })
            .from(pollingUnits)
            .where(eq(pollingUnits.code, parsed.pollingUnitCode.trim()))
            .limit(1);
          if (!pu) throw new Error(`Unknown pollingUnitCode: ${parsed.pollingUnitCode}`);
          puId = pu.id;
        }

        await createAgentByStaff(req.actor, {
          fullName: parsed.fullName,
          phone: parsed.phone,
          email: parsed.email || undefined,
          password: parsed.password || undefined,
          electionId: (parsed.electionId || defaultElectionId) || undefined,
          pollingUnitId: puId,
          notes: parsed.notes || undefined,
        });
        imported++;
      } catch (e) {
        errors.push({ row: i + 1, message: e instanceof Error ? e.message : "invalid row" });
      }
    }

    ok(res, { imported, errorRows: errors.length, errors });
  }),
);

agentsRouter.get(
  "/:id",
  authenticate,
  requirePermission("agents:read"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const [agent] = await db.select().from(pollingUnitAgents).where(eq(pollingUnitAgents.id, id)).limit(1);
    if (!agent || agent.deletedAt) throw notFound("Agent not found");

    const assignments = await db.select().from(agentPuAssignments).where(eq(agentPuAssignments.agentId, id));
    const checkins = await db.select().from(agentCheckins).where(eq(agentCheckins.agentId, id)).orderBy(desc(agentCheckins.occurredAt)).limit(25);
    const checkpoints = await db.select().from(agentCheckpoints).where(eq(agentCheckpoints.agentId, id)).orderBy(desc(agentCheckpoints.occurredAt)).limit(25);
    const messages = await db.select().from(agentMessages).where(eq(agentMessages.agentId, id)).orderBy(desc(agentMessages.createdAt)).limit(50);
    const results = await db.select().from(resultSubmissions).where(eq(resultSubmissions.agentId, id)).orderBy(desc(resultSubmissions.createdAt)).limit(20);
    const agentIncidents = await db.select().from(incidents).where(eq(incidents.agentId, id)).orderBy(desc(incidents.createdAt)).limit(20);

    ok(res, {
      agent: formatAgentPii(agent, req.actor),
      assignments,
      checkins,
      checkpoints,
      messages,
      results,
      incidents: agentIncidents,
    });
  }),
);

agentsRouter.patch(
  "/:id",
  authenticate,
  requirePermission("agents:manage"),
  asyncHandler(async (req, res) => {
    const body = agentUpdateSchema.parse(req.body);
    ok(res, await updateAgentByStaff(req.actor, req.params.id!, body));
  }),
);

agentsRouter.post(
  "/:id/assign",
  authenticate,
  requirePermission("agents:assign"),
  asyncHandler(async (req, res) => {
    const body = agentAssignSchema.parse(req.body);
    const [pu] = await db.select().from(pollingUnits).where(eq(pollingUnits.id, body.pollingUnitId)).limit(1);
    if (pu) requireGeoAccess(req, { stateId: pu.stateId, lgaId: pu.lgaId, wardId: pu.wardId, pollingUnitId: pu.id });
    ok(res, await assignAgentToPollingUnit(req.actor, req.params.id!, body));
  }),
);

agentsRouter.post(
  "/:id/messages",
  authenticate,
  requirePermission("agents:message_reply"),
  asyncHandler(async (req, res) => {
    const body = agentReplySchema.parse(req.body);
    created(res, await staffReplyToAgent(req.actor, req.params.id!, body));
  }),
);
