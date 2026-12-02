import { NextRequest, NextResponse } from "next/server";
import { getServerApi } from "@/lib/api";

const FORWARD_HEADERS = [
  "authorization",
  "content-type",
  "accept",
  "x-request-id",
  "x-forwarded-for",
];

async function forward(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const targetUrl = `${getServerApi()}/${path.join("/")}${req.nextUrl.search}`;

  const headers = new Headers();
  for (const name of FORWARD_HEADERS) {
    const val = req.headers.get(name);
    if (val) headers.set(name, val);
  }

  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const body = hasBody ? await req.arrayBuffer() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body,
      cache: "no-store",
    });

    const outHeaders = new Headers();
    const ct = upstream.headers.get("content-type");
    if (ct) outHeaders.set("content-type", ct);
    const cd = upstream.headers.get("content-disposition");
    if (cd) outHeaders.set("content-disposition", cd);

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: outHeaders,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: { message: "Backend API unreachable from web proxy" } },
      { status: 502 },
    );
  }
}

export const GET = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = forward;
export const HEAD = forward;
