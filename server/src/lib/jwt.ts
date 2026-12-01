import { randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { loadServerEnv } from "@ewn/config";

const env = loadServerEnv();
const SECRET = env.jwtSecret;

export interface AccessTokenClaims {
  sub: string; // user id
  email: string;
  roles: string[];
  permissions: string[];
  sid: string; // session id
}

export function signAccessToken(claims: AccessTokenClaims, ttlSeconds = env.jwtAccessTtlSeconds): string {
  return jwt.sign(claims, SECRET, { expiresIn: ttlSeconds, issuer: "election-watch-nigeria", audience: "ewn-api" });
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  return jwt.verify(token, SECRET, { issuer: "election-watch-nigeria", audience: "ewn-api" }) as AccessTokenClaims;
}

export function generateOpaqueToken(bytes = 48): string {
  return randomBytes(bytes).toString("base64url");
}
