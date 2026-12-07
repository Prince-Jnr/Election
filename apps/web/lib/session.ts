import { NextResponse } from "next/server";
import { getServerApi } from "./api";

export const SESSION_COOKIE = "sems_access_token";
export const REFRESH_COOKIE = "sems_refresh_token";

export interface SessionTokenPair {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  refreshExpiresInSeconds: number;
  user: Record<string, unknown>;
}

const pendingRefreshes = new Map<string, Promise<SessionTokenPair | null>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSessionTokenPair(value: unknown): SessionTokenPair | null {
  if (!isRecord(value) || !isRecord(value.user)) return null;
  const { accessToken, refreshToken, expiresInSeconds, refreshExpiresInSeconds } = value;
  if (
    typeof accessToken !== "string" ||
    typeof refreshToken !== "string" ||
    typeof expiresInSeconds !== "number" ||
    !Number.isFinite(expiresInSeconds) ||
    expiresInSeconds <= 0 ||
    typeof refreshExpiresInSeconds !== "number" ||
    !Number.isFinite(refreshExpiresInSeconds) ||
    refreshExpiresInSeconds <= 0
  ) {
    return null;
  }
  return { accessToken, refreshToken, expiresInSeconds, refreshExpiresInSeconds, user: value.user };
}

export function setSessionCookies(response: NextResponse, tokens: SessionTokenPair): void {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
  };
  response.cookies.set(SESSION_COOKIE, tokens.accessToken, {
    ...options,
    maxAge: tokens.expiresInSeconds,
  });
  response.cookies.set(REFRESH_COOKIE, tokens.refreshToken, {
    ...options,
    maxAge: tokens.refreshExpiresInSeconds,
  });
}

export function clearSessionCookies(response: NextResponse): void {
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  };
  response.cookies.set(SESSION_COOKIE, "", options);
  response.cookies.set(REFRESH_COOKIE, "", options);
}

export async function isValidAccessToken(token: string): Promise<boolean> {
  try {
    const response = await fetch(`${getServerApi()}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!response.ok) return false;
    const json = await response.json();
    return json?.ok === true && typeof json?.data?.id === "string";
  } catch {
    return false;
  }
}

async function requestRefresh(refreshToken: string): Promise<SessionTokenPair | null> {
  try {
    const response = await fetch(`${getServerApi()}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    if (!response.ok) {
      if (response.status !== 401) {
        console.error("Auth refresh failed", { status: response.status });
      }
      return null;
    }
    const json = await response.json();
    const tokens = json?.ok === true ? parseSessionTokenPair(json.data) : null;
    if (!tokens) console.error("Auth refresh returned an invalid token response");
    return tokens;
  } catch (error) {
    console.error("Auth refresh request failed", error);
    return null;
  }
}

export async function refreshSessionTokens(refreshToken: string): Promise<SessionTokenPair | null> {
  const existing = pendingRefreshes.get(refreshToken);
  if (existing) return existing;

  const pending = requestRefresh(refreshToken);
  pendingRefreshes.set(refreshToken, pending);
  try {
    return await pending;
  } finally {
    if (pendingRefreshes.get(refreshToken) === pending) pendingRefreshes.delete(refreshToken);
  }
}
