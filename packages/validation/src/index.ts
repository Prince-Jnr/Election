import { z } from "zod";

/** Re-export shared schemas; add cross-field refinements here. */
export * from "@ewn/contracts";

export const uuidSchema = z.string().uuid();
export const isoDateSchema = z.string().datetime();
export const safeText = (max: number) => z.string().max(max).transform((s) => s.trim());

/** CSV row for geography bulk import (section 9). */
export const geographyCsvRowSchema = z.object({
  level: z.enum(["STATE", "LGA", "WARD", "POLLING_UNIT"]),
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(200),
  parentCode: z.string().max(64).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  registeredVoters: z.coerce.number().int().min(0).optional(),
});

/** Nigeria-focused phone normalization (E.164-ish). */
export function normalizeNigerianPhone(input: string): string | null {
  const digits = input.replace(/[^\d+]/g, "");
  if (/^\+234\d{10}$/.test(digits)) return digits;
  if (/^234\d{10}$/.test(digits)) return `+${digits}`;
  if (/^0\d{10}$/.test(digits)) return `+234${digits.slice(1)}`;
  if (/^\d{10}$/.test(digits)) return `+234${digits}`;
  return null;
}
