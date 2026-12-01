import { z } from "zod";

export const observationSchema = z.object({
  clientId: z.string().uuid(),
  electionId: z.string().uuid(),
  pollingUnitId: z.string().uuid().optional(),
  assignmentId: z.string().uuid().optional(),
  templateId: z.string().uuid().optional(),
  title: z.string().max(200).optional(),
  description: z.string().max(8000),
  occurredAt: z.string().datetime().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  answers: z.array(z.object({ questionId: z.string().uuid(), value: z.unknown() })).optional(),
  evidenceIds: z.array(z.string().uuid()).optional(),
  source: z.enum(["WEB", "ANDROID", "IOS", "OFFLINE_SYNC"]).default("WEB"),
});
export type ObservationInput = z.infer<typeof observationSchema>;

export const checkInSchema = z.object({
  assignmentId: z.string().uuid(),
  pollingUnitId: z.string().uuid(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  clientId: z.string().uuid(),
});
