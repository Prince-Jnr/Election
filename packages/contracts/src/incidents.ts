import { z } from "zod";
import { incidentCategorySchema, incidentSeveritySchema, incidentStatusSchema } from "./enums";

export const incidentSchema = z.object({
  clientId: z.string().uuid(),
  electionId: z.string().uuid(),
  category: incidentCategorySchema,
  severity: incidentSeveritySchema.default("MEDIUM"),
  title: z.string().min(3).max(300),
  description: z.string().min(5).max(8000),
  occurredAt: z.string().datetime().optional(),
  stateId: z.string().uuid().optional(),
  lgaId: z.string().uuid().optional(),
  wardId: z.string().uuid().optional(),
  pollingUnitId: z.string().uuid().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  evidenceIds: z.array(z.string().uuid()).optional(),
  isPublic: z.boolean().default(false),
  isUrgent: z.boolean().default(false),
  isPanic: z.boolean().default(false),
  source: z.enum(["WEB", "ANDROID", "IOS", "OFFLINE_SYNC", "SMS"]).default("WEB"),
});
export type IncidentInput = z.infer<typeof incidentSchema>;

export const incidentReviewSchema = z.object({
  status: incidentStatusSchema.optional(),
  claimStatus: z.enum(["ALLEGATION", "UNVERIFIED", "VERIFIED", "DISMISSED"]).optional(),
  notes: z.string().max(4000).optional(),
  isPublic: z.boolean().optional(),
});
