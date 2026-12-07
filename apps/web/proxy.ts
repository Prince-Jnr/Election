import { NextRequest, NextResponse } from "next/server";
import {
  isValidAccessToken,
  REFRESH_COOKIE,
  refreshSessionTokens,
  SESSION_COOKIE,
  setSessionCookies,
  type SessionTokenPair,
} from "@/lib/session";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/brand/") ||
    pathname === "/favicon.ico" ||
    /\.[^/]+$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  let refreshedTokens: SessionTokenPair | null = null;
  let authenticated = token ? await isValidAccessToken(token) : false;
  if (!authenticated) {
    const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
    if (refreshToken) {
      refreshedTokens = await refreshSessionTokens(refreshToken);
      authenticated = refreshedTokens !== null;
    }
  }

  let response: NextResponse;
  if (pathname === "/auth") {
    response = authenticated
      ? NextResponse.redirect(new URL("/admin", request.url))
      : NextResponse.next();
  } else {
    response = authenticated
      ? NextResponse.next()
      : NextResponse.redirect(new URL("/auth", request.url));
  }
  if (refreshedTokens) setSessionCookies(response, refreshedTokens);
  return response;
}

export const config = {
  matcher: ["/((?!api/|_next/|favicon\\.ico$|brand/|.*\\..*).*)"],
};
