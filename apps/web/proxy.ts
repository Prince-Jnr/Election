// Demo mode: bypass all authentication - go directly to admin
import { NextRequest, NextResponse } from "next/server";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  
  // For demo: redirect all non-asset requests to admin dashboard
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/_next/") ||
    pathname.startsWith("/brand/") ||
    pathname === "/favicon.ico" ||
    /\.[^/]+$/.test(pathname)
  ) {
    return NextResponse.next();
  }

  // Demo mode: skip authentication, go directly to admin
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return NextResponse.next();
  }

  // For all other pages (including / and /auth), redirect to admin dashboard
  return NextResponse.redirect(new URL("/admin", request.url));
}

export const config = {
  matcher: ["/((?!api/|_next/|favicon\\.ico$|brand/|.*\\..*).*)"],
};
