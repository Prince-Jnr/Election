import { z } from "zod";

export const roleNameSchema = z.enum([
  "PLATFORM_OWNER",
  "TECHNICAL_ADMINISTRATOR",
  "NATIONAL_COORDINATOR",
  "STATE_COORDINATOR",
  "LGA_COORDINATOR",
  "VERIFICATION_OFFICER",
  "OBSERVER",
  "ANALYST",
  "READ_ONLY_INSTITUTIONAL_VIEWER",
]);
export type RoleName = z.infer<typeof roleNameSchema>;

export const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(200),
  mfaToken: z.string().optional(),
  deviceName: z.string().max(120).optional(),
  devicePlatform: z.enum(["WEB", "ANDROID", "IOS", "UNKNOWN"]).optional(),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerObserverSchema = z.object({
  fullName: z.string().min(2).max(200),
  email: z.string().email().max(255),
  phone: z.string().max(32).optional(),
  password: z.string().min(8).max(200),
  organization: z.string().max(200).optional(),
  stateId: z.string().uuid().optional(),
  lgaId: z.string().uuid().optional(),
});
export type RegisterObserverInput = z.infer<typeof registerObserverSchema>;

export const sessionUserSchema = z.object({
  id: z.string().uuid(),
  email: z.string(),
  fullName: z.string(),
  roles: z.array(roleNameSchema),
  permissions: z.array(z.string()),
  observerId: z.string().uuid().nullable(),
  geographicScopes: z.array(
    z.object({
      level: z.string(),
      stateId: z.string().uuid().nullable(),
      lgaId: z.string().uuid().nullable(),
      wardId: z.string().uuid().nullable(),
      pollingUnitId: z.string().uuid().nullable(),
    }),
  ),
  mfaEnabled: z.boolean(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const authTokenPairSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
  tokenType: z.literal("Bearer"),
  expiresInSeconds: z.number(),
  user: sessionUserSchema,
});
export type AuthTokenPair = z.infer<typeof authTokenPairSchema>;

export const refreshSchema = z.object({ refreshToken: z.string().min(10) });
