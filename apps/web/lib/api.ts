import { apiPrefix } from "@ewn/contracts";

export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000").replace(/\/$/, "");
export const API = `${API_BASE}${apiPrefix}`;

const SERVER_API_BASE = (
  process.env.API_INTERNAL_URL ??
  process.env.NEXT_PUBLIC_API_BASE_URL ??
  "http://localhost:4000"
).replace(/\/$/, "");
const SERVER_API = `${SERVER_API_BASE}${apiPrefix}`;

/** Server-side fetch with Next cache controls (supports internal container URL via API_INTERNAL_URL). */
export async function apiFetch<T>(path: string, init?: RequestInit & { token?: string; revalidate?: number }): Promise<T | null> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) };
  if (init?.token) headers["Authorization"] = `Bearer ${init.token}`;
  const base = typeof window === "undefined" ? SERVER_API : API;
  try {
    const res = await fetch(`${base}${path}`, {
      ...init,
      headers,
      next: init?.revalidate !== undefined ? { revalidate: init.revalidate } : undefined,
      cache: init?.revalidate ? undefined : "no-store",
    });
    const json = await res.json();
    if (!res.ok || json.ok === false) return null;
    return json.data as T;
  } catch {
    return null;
  }
}

export const MONITORED_DISCLAIMER = "Monitored information — not an official electoral declaration. Unreported polling units are not counted as zero.";
