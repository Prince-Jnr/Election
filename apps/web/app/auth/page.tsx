"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";

const ADMIN_ROLES = new Set([
  "PLATFORM_OWNER",
  "TECHNICAL_ADMINISTRATOR",
  "NATIONAL_COORDINATOR",
  "STATE_COORDINATOR",
  "LGA_COORDINATOR",
  "VERIFICATION_OFFICER",
  "ANALYST",
]);

export default function AuthPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(identifier.includes("@") ? { email: identifier.trim() } : { phone: identifier.trim() }),
          password,
          devicePlatform: "WEB",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error?.message ?? "Login failed. Check your credentials.");

      const roles: string[] = json.data.user.roles ?? [];
      const hasAdminRole = roles.some((role) => ADMIN_ROLES.has(role));
      const isPollingUnitAgent = roles.includes("POLLING_UNIT_AGENT");

      localStorage.removeItem("ewn.accessToken");
      localStorage.removeItem("ewn.refreshToken");
      localStorage.setItem("ewn.user", JSON.stringify(json.data.user));
      router.push(hasAdminRole ? "/admin" : isPollingUnitAgent ? "/agent" : "/observer");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  const INPUT = "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-[#06142F] placeholder-slate-400 shadow-sm focus:border-[#155EEF] focus:outline-none focus:ring-2 focus:ring-[#155EEF]/20 transition";

  return (
    <div className="flex min-h-dvh bg-[#F4F7FC]">
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-[#06142F] p-12">
        <div className="flex items-center gap-3">
          <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={44} height={44} className="h-11 w-11 rounded-xl border border-white/10" />
          <span>
            <span className="block font-semibold text-white">SEMS</span>
            <span className="block text-xs text-[#4B6490] tracking-wider uppercase">Electoral monitoring &amp; transparency</span>
          </span>
        </div>
        <div>
          <blockquote className="text-2xl font-bold leading-snug text-white">
            Transparent, verifiable, accountable.
          </blockquote>
          <p className="mt-4 text-[#4B6490] leading-relaxed">
            Sign in to the SEMS monitoring platform.
          </p>
        </div>
        <div className="text-xs text-[#2A3A5C]">© SEMS</div>
      </div>

      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <Image src="/brand/sems-horizontal-light.svg" alt="SEMS" width={160} height={70} className="h-12 w-auto" />
          </div>
          {error && <div className="mb-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>}
          <form onSubmit={login} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Email or phone number</label>
              <input type="text" value={identifier} onChange={(e) => setIdentifier(e.target.value)} required placeholder="you@example.com or +234…" className={INPUT} autoComplete="username" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" className={INPUT} autoComplete="current-password" />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-[#155EEF] py-3 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50 transition-colors shadow-lg shadow-[#155EEF]/20"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
            <p className="text-center text-xs text-slate-400">
              Authorized SEMS users only.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
