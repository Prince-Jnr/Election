import { z } from "zod";
import { incidentCategorySchema, incidentSeveritySchema } from "./enums";

export const agentStatusSchema = z.enum(["INVITED", "ACTIVE", "DISABLED"]);
export type AgentStatus = z.infer<typeof agentStatusSchema>;

export const agentCheckpointTypeSchema = z.enum([
  "ARRIVAL",
  "MATERIALS_ARRIVED",
  "ACCREDITATION_STARTED",
  "VOTING_STARTED",
  "VOTING_CLOSED",
  "COUNTING_STARTED",
  "COUNTING_ENDED",
]);
export type AgentCheckpointType = z.infer<typeof agentCheckpointTypeSchema>;

export const agentMessageDirectionSchema = z.enum(["INBOUND", "OUTBOUND"]);
export type AgentMessageDirection = z.infer<typeof agentMessageDirectionSchema>;

export const agentChannelSchema = z.enum(["WEB", "MOBILE", "OFFLINE_SYNC", "SMS"]);
export type AgentChannel = z.infer<typeof agentChannelSchema>;

export const submissionAnomalyTypeSchema = z.enum([
  "GPS_FAR_FROM_PU",
  "DUPLICATE_PU_RESULT",
  "CONFLICTING_PU_RESULT",
  "PHOTO_TIMESTAMP_MISMATCH",
  "PANIC_ALERT",
]);
export type SubmissionAnomalyType = z.infer<typeof submissionAnomalyTypeSchema>;

export const agentCreateSchema = z.object({
  fullName: z.string().min(2).max(200),
  phone: z.string().min(6).max(32),
  email: z.string().email().max(255).optional(),
  password: z.string().min(8).max(200).optional(),
  status: agentStatusSchema.optional(),
  electionId: z.string().uuid().optional(),
  pollingUnitId: z.string().uuid().optional(),
  contestId: z.string().uuid().optional(),
  notes: z.string().max(2000).optional(),
});
export type AgentCreateInput = z.infer<typeof agentCreateSchema>;

export const agentUpdateSchema = z.object({
  fullName: z.string().min(2).max(200).optional(),
  phone: z.string().min(6).max(32).optional(),
  status: agentStatusSchema.optional(),
  notes: z.string().max(2000).nullable().optional(),
});
export type AgentUpdateInput = z.infer<typeof agentUpdateSchema>;

export const agentAssignSchema = z.object({
  electionId: z.string().uuid(),
  pollingUnitId: z.string().uuid(),
  contestId: z.string().uuid().optional(),
  notes: z.string().max(2000).optional(),
});
export type AgentAssignInput = z.infer<typeof agentAssignSchema>;

export const agentActivateSchema = z.object({
  phone: z.string().min(6).max(32),
  agentCode: z.string().min(4).max(32),
  password: z.string().min(8).max(200),
});
export type AgentActivateInput = z.infer<typeof agentActivateSchema>;

export const agentCheckInSchema = z.object({
  clientId: z.string().uuid(),
  type: z.enum(["CHECK_IN", "CHECK_OUT"]).default("CHECK_IN"),
  electionId: z.string().uuid().optional(),
  pollingUnitId: z.string().uuid().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  gpsAccuracyMeters: z.number().min(0).max(100_000).optional(),
  occurredAt: z.string().datetime().optional(),
  channel: agentChannelSchema.default("WEB"),
});
export type AgentCheckInInput = z.infer<typeof agentCheckInSchema>;

export const agentCheckpointSchema = z.object({
  clientId: z.string().uuid(),
  checkpointType: agentCheckpointTypeSchema,
  electionId: z.string().uuid().optional(),
  pollingUnitId: z.string().uuid().optional(),
  notes: z.string().max(2000).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  occurredAt: z.string().datetime().optional(),
  channel: agentChannelSchema.default("WEB"),
});
export type AgentCheckpointInput = z.infer<typeof agentCheckpointSchema>;

export const agentPartyVoteSchema = z.object({
  candidateId: z.string().uuid().optional(),
  partyId: z.string().uuid().optional(),
  partyAbbreviation: z.string().min(1).max(32).optional(),
  votes: z.number().int().min(0).max(10_000_000),
});
export type AgentPartyVoteInput = z.infer<typeof agentPartyVoteSchema>;

export const agentResultSubmissionSchema = z.object({
  clientId: z.string().uuid(),
  electionId: z.string().uuid().optional(),
  contestId: z.string().uuid().optional(),
  pollingUnitId: z.string().uuid().optional(),
  registeredVoters: z.number().int().min(0).optional(),
  accreditedVoters: z.number().int().min(0),
  totalBallotsCast: z.number().int().min(0),
  validVotes: z.number().int().min(0),
  invalidVotes: z.number().int().min(0),
  rejectedBallots: z.number().int().min(0).default(0),
  partyVotes: z.array(agentPartyVoteSchema).min(1),
  observerNotes: z.string().max(4000).optional(),
  evidenceIds: z.array(z.string().uuid()).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  submittedAt: z.string().datetime().optional(),
  source: z.enum(["WEB", "ANDROID", "IOS", "OFFLINE_SYNC", "SMS"]).default("WEB"),
});
export type AgentResultSubmissionInput = z.infer<typeof agentResultSubmissionSchema>;

export const agentIncidentSchema = z.object({
  clientId: z.string().uuid(),
  electionId: z.string().uuid().optional(),
  pollingUnitId: z.string().uuid().optional(),
  category: incidentCategorySchema,
  severity: incidentSeveritySchema.default("MEDIUM"),
  title: z.string().min(3).max(300),
  description: z.string().min(5).max(8000),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  occurredAt: z.string().datetime().optional(),
  evidenceIds: z.array(z.string().uuid()).optional(),
  isUrgent: z.boolean().default(false),
  isPanic: z.boolean().default(false),
  source: z.enum(["WEB", "ANDROID", "IOS", "OFFLINE_SYNC", "SMS"]).default("WEB"),
});
export type AgentIncidentInput = z.infer<typeof agentIncidentSchema>;

export const agentMessageSchema = z.object({
  clientId: z.string().uuid().optional(),
  electionId: z.string().uuid().optional(),
  pollingUnitId: z.string().uuid().optional(),
  body: z.string().min(1).max(4000),
  quickStatus: z.string().max(64).optional(),
  isUrgent: z.boolean().default(false),
  isPanic: z.boolean().default(false),
  channel: agentChannelSchema.default("WEB"),
});
export type AgentMessageInput = z.infer<typeof agentMessageSchema>;

export const agentReplySchema = z.object({
  body: z.string().min(1).max(4000),
  electionId: z.string().uuid().optional(),
  channel: agentChannelSchema.default("WEB"),
});
export type AgentReplyInput = z.infer<typeof agentReplySchema>;

export const smsSimulatorSchema = z.object({
  fromPhone: z.string().min(6).max(32),
  text: z.string().min(1).max(1000),
  provider: z.string().min(2).max(32).optional(),
  sendReply: z.boolean().default(false),
});
export type SmsSimulatorInput = z.infer<typeof smsSimulatorSchema>;
