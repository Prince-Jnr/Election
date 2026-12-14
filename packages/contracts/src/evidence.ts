import { z } from "zod";
import { evidenceTypeSchema } from "./enums";

export const evidenceUploadSchema = z.object({
  electionId: z.string().uuid().optional(),
  type: evidenceTypeSchema.default("IMAGE"),
  mimeType: z.string().max(120),
  fileName: z.string().max(255),
  byteSize: z.number().int().min(1).max(50_000_000),
  sha256: z.string().length(64).optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  capturedAt: z.string().datetime().optional(),
  exifCapturedAt: z.string().datetime().optional(),
  description: z.string().max(2000).optional(),
});
export type EvidenceUploadInput = z.infer<typeof evidenceUploadSchema>;

export const allowedEvidenceMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/ogg",
  "audio/webm",
  "audio/wav",
  "video/mp4",
  "video/quicktime",
  "application/pdf",
  "text/plain",
  "text/csv",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;

export const maxEvidenceBytes = 25_000_000;
