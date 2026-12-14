import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { loadServerEnv, type ServerEnv } from "@ewn/config";
import { ROLE_PERMISSIONS, canViewFullPhone } from "@ewn/permissions";
import { maskPhone, normalizePhoneE164 } from "@ewn/validation";
import { db } from "../db";
import {
  agentPuAssignments,
  elections,
  pollingUnitAgents,
  pollingUnits,
  smsInboundLogs,
  users,
} from "../db/schema";
import { writeAudit } from "../lib/audit";
import type { RequestActor } from "../lib/auth-context";
import { createSmsAdapter, type SmsAdapter, type SmsSendResult } from "../lib/sms/adapter";
import { parseSmsCommand, type ParsedSmsCommand } from "../lib/sms/parser";
import { checkSmsRateLimit } from "../lib/sms/rate-limit";
import {
  agentCheckIn,
  agentLogCheckpoint,
  agentReportIncident,
  agentSendMessage,
  agentSubmitResult,
} from "./agents.service";

export interface ProcessInboundSmsInput {
  fromPhone: string;
  text: string;
  provider?: string;
  providerMessageId?: string | null;
  isSimulated?: boolean;
  sendReply?: boolean;
  actorForAudit?: RequestActor;
  adapter?: SmsAdapter;
  env?: ServerEnv;
}

export interface ProcessInboundSmsOutcome {
  accepted: boolean;
  logId: string;
  status:
    | "PROCESSED"
    | "MALFORMED"
    | "INVALID_PHONE"
    | "RATE_LIMITED"
    | "UNKNOWN_AGENT"
    | "AGENT_INACTIVE"
    | "UNAUTHORIZED_PU"
    | "FAILED";
  senderPhoneE164: string | null;
  command: string | null;
  parsed?: ParsedSmsCommand;
  matchedAgentId: string | null;
  matchedAgentCode: string | null;
  pollingUnitCode: string | null;
  replyText: string;
  outboundDelivery: SmsSendResult | null;
  isSimulated: boolean;
  details?: Record<string, unknown>;
}

function normCode(value: string): string {
  return value.trim().toUpperCase();
}

function compactCode(value: string): string {
  return value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

async function logInbound(row: {
  provider: string;
  providerMessageId?: string | null;
  senderPhoneE164: string;
  rawText: string;
  parsedCommand?: string | null;
  parsedPayload?: Record<string, unknown> | null;
  matchedAgentId?: string | null;
  status: string;
  errorReason?: string | null;
  replyText: string;
  isSimulated: boolean;
}): Promise<string> {
  const [inserted] = await db
    .insert(smsInboundLogs)
    .values({
      provider: row.provider,
      providerMessageId: row.providerMessageId ?? null,
      senderPhoneE164: row.senderPhoneE164,
      rawText: row.rawText,
      parsedCommand: row.parsedCommand ?? null,
      parsedPayload: row.parsedPayload ?? null,
      matchedAgentId: row.matchedAgentId ?? null,
      status: row.status,
      errorReason: row.errorReason ?? null,
      replyText: row.replyText,
      isSimulated: row.isSimulated,
    })
    .returning({ id: smsInboundLogs.id });
  return inserted!.id;
}

export async function processInboundSms(
  input: ProcessInboundSmsInput,
): Promise<ProcessInboundSmsOutcome> {
  const env = input.env ?? loadServerEnv();
  const adapter = input.adapter ?? createSmsAdapter(env);
  const provider = input.provider ?? adapter.providerName;
  const isSimulated = Boolean(input.isSimulated);
  const shouldSendReply = Boolean(input.sendReply);

  const maybeSendReply = async (toPhone: string | null, reply: string): Promise<SmsSendResult | null> => {
    if (!shouldSendReply || !toPhone) return null;
    return adapter.sendSms({ to: toPhone, message: reply });
  };

  if (input.providerMessageId) {
    const [previous] = await db
      .select()
      .from(smsInboundLogs)
      .where(
        and(
          eq(smsInboundLogs.provider, provider),
          eq(smsInboundLogs.providerMessageId, input.providerMessageId),
        ),
      )
      .limit(1);
    if (previous) {
      const knownStatuses = [
        "PROCESSED",
        "MALFORMED",
        "INVALID_PHONE",
        "RATE_LIMITED",
        "UNKNOWN_AGENT",
        "AGENT_INACTIVE",
        "UNAUTHORIZED_PU",
        "FAILED",
      ] as const;
      const status = knownStatuses.find((candidate) => candidate === previous.status) ?? "FAILED";
      return {
        accepted: status === "PROCESSED",
        logId: previous.id,
        status,
        senderPhoneE164: normalizePhoneE164(previous.senderPhoneE164),
        command: previous.parsedCommand,
        matchedAgentId: previous.matchedAgentId,
        matchedAgentCode: null,
        pollingUnitCode:
          previous.parsedPayload &&
          typeof previous.parsedPayload === "object" &&
          "puCode" in previous.parsedPayload &&
          typeof previous.parsedPayload.puCode === "string"
            ? previous.parsedPayload.puCode
            : null,
        replyText: previous.replyText ?? "SEMS: This SMS was already processed.",
        outboundDelivery: null,
        isSimulated: previous.isSimulated,
        details: { duplicateDelivery: true },
      };
    }
  }

  // 1. Validate & normalize sender phone
  const phoneE164 = normalizePhoneE164(input.fromPhone ?? "");
  if (!phoneE164) {
    const replyText = "Invalid sender phone format.";
    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: String(input.fromPhone ?? "").slice(0, 32) || "INVALID",
      rawText: String(input.text ?? ""),
      status: "INVALID_PHONE",
      errorReason: "Unrecognized phone number format",
      replyText,
      isSimulated,
    });
    return {
      accepted: false,
      logId,
      status: "INVALID_PHONE",
      senderPhoneE164: null,
      command: null,
      matchedAgentId: null,
      matchedAgentCode: null,
      pollingUnitCode: null,
      replyText,
      outboundDelivery: null,
      isSimulated,
    };
  }

  // 2. Per-number sliding-window rate limiting
  const rate = checkSmsRateLimit(phoneE164, {
    max: env.smsRateLimitMax,
    windowMs: env.smsRateLimitWindowMs,
  });
  if (!rate.allowed) {
    const waitSec = Math.ceil(rate.resetAfterMs / 1000);
    const replyText = `SEMS rate limit exceeded. Wait ${waitSec}s before sending another SMS.`;
    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: phoneE164,
      rawText: input.text,
      status: "RATE_LIMITED",
      errorReason: `Exceeded ${env.smsRateLimitMax} messages per ${env.smsRateLimitWindowMs}ms`,
      replyText,
      isSimulated,
    });
    return {
      accepted: false,
      logId,
      status: "RATE_LIMITED",
      senderPhoneE164: phoneE164,
      command: null,
      matchedAgentId: null,
      matchedAgentCode: null,
      pollingUnitCode: null,
      replyText,
      outboundDelivery: null,
      isSimulated,
    };
  }

  // 3. Parse structured SMS command safely
  const parsed = parseSmsCommand(input.text);
  if (!parsed.ok) {
    const replyText = `SEMS error: ${parsed.error}`;
    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: phoneE164,
      rawText: input.text,
      parsedCommand: parsed.command,
      status: "MALFORMED",
      errorReason: parsed.error,
      replyText,
      isSimulated,
    });
    const outboundDelivery = await maybeSendReply(phoneE164, replyText);
    return {
      accepted: false,
      logId,
      status: "MALFORMED",
      senderPhoneE164: phoneE164,
      command: parsed.command,
      parsed,
      matchedAgentId: null,
      matchedAgentCode: null,
      pollingUnitCode: null,
      replyText,
      outboundDelivery,
      isSimulated,
    };
  }

  // 4. Match sender phone to a registered agent
  const [agent] = await db
    .select()
    .from(pollingUnitAgents)
    .where(and(eq(pollingUnitAgents.phoneE164, phoneE164), isNull(pollingUnitAgents.deletedAt)))
    .limit(1);

  if (!agent) {
    const replyText = "SEMS error: Sender phone number is not registered as an agent.";
    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: phoneE164,
      rawText: input.text,
      parsedCommand: parsed.command,
      parsedPayload: parsed as unknown as Record<string, unknown>,
      status: "UNKNOWN_AGENT",
      errorReason: "No polling unit agent registered with this phone",
      replyText,
      isSimulated,
    });
    const outboundDelivery = await maybeSendReply(phoneE164, replyText);
    return {
      accepted: false,
      logId,
      status: "UNKNOWN_AGENT",
      senderPhoneE164: phoneE164,
      command: parsed.command,
      parsed,
      matchedAgentId: null,
      matchedAgentCode: null,
      pollingUnitCode: parsed.puCode,
      replyText,
      outboundDelivery,
      isSimulated,
    };
  }

  if (agent.status !== "ACTIVE") {
    const replyText = `SEMS error: Agent ${agent.agentCode} is ${agent.status.toLowerCase()}. Contact control room.`;
    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: phoneE164,
      rawText: input.text,
      parsedCommand: parsed.command,
      parsedPayload: parsed as unknown as Record<string, unknown>,
      matchedAgentId: agent.id,
      status: "AGENT_INACTIVE",
      errorReason: `Agent status is ${agent.status}`,
      replyText,
      isSimulated,
    });
    const outboundDelivery = await maybeSendReply(phoneE164, replyText);
    return {
      accepted: false,
      logId,
      status: "AGENT_INACTIVE",
      senderPhoneE164: phoneE164,
      command: parsed.command,
      parsed,
      matchedAgentId: agent.id,
      matchedAgentCode: agent.agentCode,
      pollingUnitCode: parsed.puCode,
      replyText,
      outboundDelivery,
      isSimulated,
    };
  }

  // 5. Match agent's ACTIVE polling unit assignment by PU code (prefers ACTIVE election)
  const assignments = await db
    .select({
      assignmentId: agentPuAssignments.id,
      electionId: agentPuAssignments.electionId,
      electionStatus: elections.status,
      pollingUnitId: agentPuAssignments.pollingUnitId,
      contestId: agentPuAssignments.contestId,
      puCode: pollingUnits.code,
      puName: pollingUnits.name,
    })
    .from(agentPuAssignments)
    .innerJoin(pollingUnits, eq(pollingUnits.id, agentPuAssignments.pollingUnitId))
    .innerJoin(elections, eq(elections.id, agentPuAssignments.electionId))
    .where(and(eq(agentPuAssignments.agentId, agent.id), eq(agentPuAssignments.status, "ACTIVE")));

  const targetUpper = normCode(parsed.puCode);
  const targetCompact = compactCode(parsed.puCode);
  const matching = assignments.filter(
    (a) => normCode(a.puCode) === targetUpper || compactCode(a.puCode) === targetCompact,
  );
  const assignment = matching.find((m) => m.electionStatus === "ACTIVE") ?? matching[0];

  if (!assignment) {
    const replyText = `SEMS error: Agent ${agent.agentCode} is not assigned to polling unit ${parsed.puCode}.`;
    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: phoneE164,
      rawText: input.text,
      parsedCommand: parsed.command,
      parsedPayload: parsed as unknown as Record<string, unknown>,
      matchedAgentId: agent.id,
      status: "UNAUTHORIZED_PU",
      errorReason: `Agent has no active assignment for PU ${parsed.puCode}`,
      replyText,
      isSimulated,
    });
    const outboundDelivery = await maybeSendReply(phoneE164, replyText);
    return {
      accepted: false,
      logId,
      status: "UNAUTHORIZED_PU",
      senderPhoneE164: phoneE164,
      command: parsed.command,
      parsed,
      matchedAgentId: agent.id,
      matchedAgentCode: agent.agentCode,
      pollingUnitCode: parsed.puCode,
      replyText,
      outboundDelivery,
      isSimulated,
    };
  }

  const [agentUser] = await db.select().from(users).where(eq(users.id, agent.userId)).limit(1);
  if (!agentUser) {
    const replyText = "SEMS error: Linked agent user account unavailable.";
    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: phoneE164,
      rawText: input.text,
      parsedCommand: parsed.command,
      parsedPayload: parsed as unknown as Record<string, unknown>,
      matchedAgentId: agent.id,
      status: "FAILED",
      errorReason: "Missing user record for agent",
      replyText,
      isSimulated,
    });
    return {
      accepted: false,
      logId,
      status: "FAILED",
      senderPhoneE164: phoneE164,
      command: parsed.command,
      parsed,
      matchedAgentId: agent.id,
      matchedAgentCode: agent.agentCode,
      pollingUnitCode: assignment.puCode,
      replyText,
      outboundDelivery: null,
      isSimulated,
    };
  }

  const agentActor: RequestActor = {
    id: agentUser.id,
    roles: ["POLLING_UNIT_AGENT"],
    permissions: [...ROLE_PERMISSIONS.POLLING_UNIT_AGENT],
    geographicScopes: [],
    observerId: null,
    agentId: agent.id,
    sessionId: `sms:${provider}`,
  };

  // 6. Execute into existing Agent / Verification / Incident / Control Room pipelines
  try {
    let replyText = "";
    let details: Record<string, unknown> = {};

    if (parsed.command === "CHK") {
      if (parsed.action === "CHECKPOINT" && parsed.checkpointType) {
        const res = await agentLogCheckpoint(agentActor, {
          clientId: randomUUID(),
          checkpointType: parsed.checkpointType,
          electionId: assignment.electionId,
          pollingUnitId: assignment.pollingUnitId,
          notes: "Reported via SMS fallback",
          channel: "SMS",
        });
        replyText = `SEMS confirmed: ${parsed.checkpointType.replace(/_/g, " ")} logged for PU ${assignment.puCode}.`;
        details = { checkpointId: res.checkpoint?.id, checkpointType: parsed.checkpointType };
      } else {
        const type = parsed.action === "CHECK_OUT" ? "CHECK_OUT" : "CHECK_IN";
        const res = await agentCheckIn(agentActor, {
          clientId: randomUUID(),
          type,
          electionId: assignment.electionId,
          pollingUnitId: assignment.pollingUnitId,
          channel: "SMS",
        });
        replyText = `SEMS confirmed: ${type === "CHECK_OUT" ? "Check-out" : "Check-in"} recorded for PU ${assignment.puCode}.`;
        details = { checkInId: res.checkIn?.id, type };
      }
    } else if (parsed.command === "RES") {
      const validVotes = parsed.partyVotes.reduce((sum, pv) => sum + pv.votes, 0);
      const totalBallotsCast = validVotes + parsed.invalidVotes;
      const accreditedVoters = parsed.accreditedVoters ?? totalBallotsCast;
      const res = await agentSubmitResult(agentActor, {
        clientId: randomUUID(),
        electionId: assignment.electionId,
        contestId: assignment.contestId ?? undefined,
        pollingUnitId: assignment.pollingUnitId,
        registeredVoters: parsed.registeredVoters,
        accreditedVoters,
        totalBallotsCast,
        validVotes,
        invalidVotes: parsed.invalidVotes,
        rejectedBallots: parsed.rejectedBallots,
        partyVotes: parsed.partyVotes,
        observerNotes: isSimulated ? "[SIMULATED SMS RESULT SUBMISSION]" : "Submitted via SMS fallback",
        source: "SMS",
      });
      const resultStatus = res.arithmeticOk ? "UNDER_REVIEW" : "VALIDATION_FAILED";
      replyText = `SEMS confirmed: Result received for PU ${assignment.puCode} (${validVotes} valid votes, status ${resultStatus}). Queued for verification.`;
      details = { resultId: res.id, resultStatus, validVotes, totalBallotsCast };
    } else if (parsed.command === "INC") {
      const res = await agentReportIncident(agentActor, {
        clientId: randomUUID(),
        electionId: assignment.electionId,
        pollingUnitId: assignment.pollingUnitId,
        category: parsed.category,
        severity: parsed.severity,
        title: `SMS ${parsed.category.replace(/_/g, " ")} — ${assignment.puCode}`,
        description: isSimulated ? `[SIMULATED SMS] ${parsed.description}` : parsed.description,
        isUrgent: parsed.severity === "HIGH" || parsed.severity === "CRITICAL",
        isPanic: parsed.isPanic,
        source: "SMS",
      });
      replyText = `SEMS confirmed: Incident (${parsed.category}) logged for PU ${assignment.puCode}. Control room alerted.`;
      details = { incidentId: res.id, severity: parsed.severity, isPanic: parsed.isPanic };
    } else {
      const res = await agentSendMessage(agentActor, {
        clientId: randomUUID(),
        electionId: assignment.electionId,
        pollingUnitId: assignment.pollingUnitId,
        body: isSimulated ? `[SIMULATED SMS] ${parsed.body}` : parsed.body,
        quickStatus: parsed.isPanic ? "PANIC" : "SMS_UPDATE",
        isUrgent: parsed.isPanic,
        isPanic: parsed.isPanic,
        channel: "SMS",
      });
      replyText = parsed.isPanic
        ? `SEMS URGENT: Panic alert escalated for PU ${assignment.puCode}. Help notified.`
        : `SEMS confirmed: Update message received for PU ${assignment.puCode}.`;
      details = { messageId: res.message?.id, isPanic: parsed.isPanic };
    }

    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: phoneE164,
      rawText: input.text,
      parsedCommand: parsed.command,
      parsedPayload: parsed as unknown as Record<string, unknown>,
      matchedAgentId: agent.id,
      status: "PROCESSED",
      replyText,
      isSimulated,
    });

    if (input.actorForAudit) {
      await writeAudit({
        actor: input.actorForAudit,
        action: isSimulated ? "sms.simulated" : "sms.processed",
        targetType: "sms_inbound_log",
        targetId: logId,
        metadata: {
          command: parsed.command,
          agentId: agent.id,
          pollingUnitCode: assignment.puCode,
          isSimulated,
        },
      });
    }

    const outboundDelivery = await maybeSendReply(phoneE164, replyText);

    return {
      accepted: true,
      logId,
      status: "PROCESSED",
      senderPhoneE164: phoneE164,
      command: parsed.command,
      parsed,
      matchedAgentId: agent.id,
      matchedAgentCode: agent.agentCode,
      pollingUnitCode: assignment.puCode,
      replyText,
      outboundDelivery,
      isSimulated,
      details,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Failed to process SMS command";
    const replyText = `SEMS error: ${errMsg}`;
    const logId = await logInbound({
      provider,
      providerMessageId: input.providerMessageId,
      senderPhoneE164: phoneE164,
      rawText: input.text,
      parsedCommand: parsed.command,
      parsedPayload: parsed as unknown as Record<string, unknown>,
      matchedAgentId: agent.id,
      status: "FAILED",
      errorReason: errMsg,
      replyText,
      isSimulated,
    });
    const outboundDelivery = await maybeSendReply(phoneE164, replyText);
    return {
      accepted: false,
      logId,
      status: "FAILED",
      senderPhoneE164: phoneE164,
      command: parsed.command,
      parsed,
      matchedAgentId: agent.id,
      matchedAgentCode: agent.agentCode,
      pollingUnitCode: assignment.puCode,
      replyText,
      outboundDelivery,
      isSimulated,
    };
  }
}

export async function listSmsInboundLogs(actor: RequestActor, limit = 50) {
  const showFull = canViewFullPhone(actor.roles);
  const rows = await db
    .select({
      id: smsInboundLogs.id,
      provider: smsInboundLogs.provider,
      providerMessageId: smsInboundLogs.providerMessageId,
      senderPhoneE164: smsInboundLogs.senderPhoneE164,
      rawText: smsInboundLogs.rawText,
      parsedCommand: smsInboundLogs.parsedCommand,
      parsedPayload: smsInboundLogs.parsedPayload,
      matchedAgentId: smsInboundLogs.matchedAgentId,
      agentName: pollingUnitAgents.fullName,
      agentCode: pollingUnitAgents.agentCode,
      status: smsInboundLogs.status,
      errorReason: smsInboundLogs.errorReason,
      replyText: smsInboundLogs.replyText,
      isSimulated: smsInboundLogs.isSimulated,
      createdAt: smsInboundLogs.createdAt,
    })
    .from(smsInboundLogs)
    .leftJoin(pollingUnitAgents, eq(pollingUnitAgents.id, smsInboundLogs.matchedAgentId))
    .orderBy(desc(smsInboundLogs.createdAt))
    .limit(Math.min(Math.max(1, limit), 200));

  return rows.map((r) => ({
    ...r,
    senderPhone: showFull ? r.senderPhoneE164 : maskPhone(r.senderPhoneE164) ?? "***",
    senderPhoneMasked: maskPhone(r.senderPhoneE164) ?? "***",
    senderPhoneE164: undefined,
  }));
}
