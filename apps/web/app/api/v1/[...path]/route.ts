import { NextRequest, NextResponse } from "next/server";
import { getServerApi } from "@/lib/api";
import {
  clearSessionCookies,
  parseSessionTokenPair,
  REFRESH_COOKIE,
  refreshSessionTokens,
  SESSION_COOKIE,
  setSessionCookies,
  type SessionTokenPair,
} from "@/lib/session";

const FORWARD_HEADERS = [
  "authorization",
  "content-type",
  "accept",
  "x-request-id",
  "x-forwarded-for",
];

async function forward(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const route = path.join("/");
  const targetUrl = `${getServerApi()}/${path.join("/")}${req.nextUrl.search}`;

  if (req.method === "POST" && route === "auth/refresh") {
    const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
    const tokens = refreshToken ? await refreshSessionTokens(refreshToken) : null;
    if (!tokens) {
      const response = NextResponse.json(
        { ok: false, error: { message: "Invalid or expired session" } },
        { status: 401 },
      );
      clearSessionCookies(response);
      return response;
    }
    const response = NextResponse.json({ ok: true, data: { user: tokens.user } });
    setSessionCookies(response, tokens);
    return response;
  }

  const headers = new Headers();
  for (const name of FORWARD_HEADERS) {
    const val = req.headers.get(name);
    if (val) headers.set(name, val);
  }
  const sessionToken = req.cookies.get(SESSION_COOKIE)?.value;
  if (!headers.has("authorization") && sessionToken) {
    headers.set("authorization", `Bearer ${sessionToken}`);
  }

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const body = hasBody ? await req.arrayBuffer() : undefined;
  let refreshedTokens: SessionTokenPair | null = null;

  try {
    let upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      cache: "no-store",
    });
    const refreshToken = req.cookies.get(REFRESH_COOKIE)?.value;
    if (
      upstream.status === 401 &&
      refreshToken &&
      route !== "auth/login"
    ) {
      refreshedTokens = await refreshSessionTokens(refreshToken);
      if (refreshedTokens) {
        headers.set("authorization", `Bearer ${refreshedTokens.accessToken}`);
        upstream = await fetch(targetUrl, {
          method: req.method,
          headers,
          body,
          cache: "no-store",
        });
      }
    }

    const outHeaders = new Headers();
    const ct = upstream.headers.get("content-type");
    if (ct) outHeaders.set("content-type", ct);
    const cd = upstream.headers.get("content-disposition");
    if (cd) outHeaders.set("content-disposition", cd);

    if (req.method === "POST" && route === "auth/login" && upstream.ok) {
      const json = await upstream.json();
      const tokens = json?.ok === true ? parseSessionTokenPair(json.data) : null;
      if (!tokens) {
        return NextResponse.json(
          { ok: false, error: { message: "Invalid login response from authentication service" } },
          { status: 502 },
        );
      }

      const response = NextResponse.json(
        { ok: true, data: { user: tokens.user } },
        { status: upstream.status, headers: outHeaders },
      );
      setSessionCookies(response, tokens);
      return response;
    }

    const response = new NextResponse(upstream.body, {
      status: upstream.status,
      headers: outHeaders,
    });
    if (refreshedTokens) setSessionCookies(response, refreshedTokens);
    if (req.method === "POST" && route === "auth/logout") clearSessionCookies(response);
    return response;
  } catch {
    const response = NextResponse.json(
      { ok: false, error: { message: "Backend API unreachable from web proxy" } },
      { status: 502 },
    );
    if (req.method === "POST" && route === "auth/logout") clearSessionCookies(response);
    return response;
  }
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = forward;
export const HEAD = forward;
