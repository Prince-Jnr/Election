import { apiPrefix } from "@ewn/contracts";

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/$/, "");
  if (!trimmed || trimmed === "same-origin" || trimmed === "/") return "";
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed;
  if (trimmed.startsWith("localhost") || trimmed.startsWith("127.0.0.1") || /^[^/.]+:\d+$/.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

const rawPublic = process.env.NEXT_PUBLIC_API_BASE_URL;
export const API_BASE = rawPublic !== undefined ? normalizeUrl(rawPublic) : "http://localhost:4000";
export const API = `${API_BASE}${apiPrefix}`;

export function getServerApi(): string {
  const internal = process.env.API_INTERNAL_URL;
  const fallbackPublic =
    rawPublic && rawPublic !== "same-origin" && rawPublic !== "/" ? rawPublic : undefined;
  const base = normalizeUrl(internal || fallbackPublic || "http://localhost:4000") || "http://localhost:4000";
  return `${base}${apiPrefix}`;
}

/** Server-side fetch with Next cache controls (supports internal container URL via API_INTERNAL_URL). */
export async function apiFetch<T>(path: string, init?: RequestInit & { token?: string; revalidate?: number }): Promise<T | null> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(init?.headers as Record<string, string> | undefined) };
  if (init?.token) headers["Authorization"] = `Bearer ${init.token}`;
  const base = typeof window === "undefined" ? getServerApi() : API;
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
