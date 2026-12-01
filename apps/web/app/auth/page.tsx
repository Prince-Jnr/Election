"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { API } from "@/lib/api";

type AuthTab = "user" | "admin" | "register";

const ADMIN_ROLES = new Set([
  "PLATFORM_OWNER",
  "TECHNICAL_ADMINISTRATOR",
  "NATIONAL_COORDINATOR",
  "STATE_COORDINATOR",
  "LGA_COORDINATOR",
  "VERIFICATION_OFFICER",
  "ANALYST",
]);

function AuthForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMode = searchParams.get("mode") === "admin" ? "admin" : "user";

  const [tab, setTab]           = useState<AuthTab>(initialMode);
  const [email, setEmail]       = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [error, setError]       = useState<string | null>(null);
  const [success, setSuccess]   = useState<string | null>(null);
  const [busy, setBusy]         = useState(false);

  async function login(e: React.FormEvent, asAdmin: boolean) {
    e.preventDefault();
    setBusy(true); setError(null); setSuccess(null);
    try {
      const res = await fetch(`${API}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, devicePlatform: "WEB" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error?.message ?? "Login failed. Check your credentials.");

      const roles: string[] = json.data.user.roles ?? [];
      const hasAdminRole = roles.some((r) => ADMIN_ROLES.has(r));

      if (asAdmin && !hasAdminRole) {
        throw new Error("This account does not have administrator access. Use 'Login normally' instead.");
      }

      localStorage.setItem("ewn.accessToken",  json.data.accessToken);
      localStorage.setItem("ewn.refreshToken", json.data.refreshToken);
      localStorage.setItem("ewn.user",         JSON.stringify(json.data.user));

      if (asAdmin) {
        router.push("/admin");
      } else {
        router.push(hasAdminRole ? "/admin" : "/observer");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setBusy(false);
    }
  }

  async function register(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setSuccess(null);
    try {
      const res = await fetch(`${API}/auth/register-observer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, fullName }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) throw new Error(json.error?.message ?? "Registration failed");
      setSuccess("Account created. An administrator must accept and activate your observer account before you can sign in.");
      setEmail(""); setPassword(""); setFullName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  const INPUT = "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-[#06142F] placeholder-slate-400 shadow-sm focus:border-[#155EEF] focus:outline-none focus:ring-2 focus:ring-[#155EEF]/20 transition";

  return (
    <div className="w-full max-w-md">
      {/* Logo (mobile) */}
      <div className="mb-8 flex items-center gap-2.5 lg:hidden">
        <Image src="/brand/sems-horizontal-light.svg" alt="SEMS" width={160} height={70} className="h-12 w-auto" />
      </div>

      {/* Tab switcher */}
      <div className="mb-6 grid grid-cols-3 gap-1 rounded-xl bg-white border border-slate-200 p-1 shadow-sm">
        {[
          { key: "user",     label: "Login normally" },
          { key: "admin",    label: "Login as Admin" },
          { key: "register", label: "Register" },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => { setTab(t.key as AuthTab); setError(null); setSuccess(null); }}
            className={`rounded-lg py-2 px-2 text-xs sm:text-sm font-medium transition-colors ${
              tab === t.key
                ? t.key === "admin"
                  ? "bg-[#06142F] text-white shadow-sm"
                  : "bg-[#155EEF] text-white shadow-sm"
                : "text-slate-500 hover:text-[#06142F]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "admin" && (
        <div className="mb-4 rounded-xl bg-[#06142F] px-4 py-3 text-xs text-slate-200">
          <span className="font-semibold text-[#22C7E8]">Administrator Sign In</span> — Sign in with your Platform Owner or Coordinator credentials to access the Command Center.
        </div>
      )}

      {error   && <div className="mb-4 rounded-xl bg-red-50   border border-red-200   px-4 py-3 text-sm text-red-700">{error}</div>}
      {success && <div className="mb-4 rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-700">{success}</div>}

      {tab !== "register" ? (
        <form onSubmit={(e) => login(e, tab === "admin")} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Email address</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" className={INPUT} autoComplete="username" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="••••••••" className={INPUT} autoComplete="current-password" />
          </div>
          <button
            type="submit"
            disabled={busy}
            className={`w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-50 transition-colors shadow-lg ${
              tab === "admin"
                ? "bg-[#06142F] hover:bg-[#091C42] shadow-[#06142F]/20"
                : "bg-[#155EEF] hover:bg-[#2878FF] shadow-[#155EEF]/20"
            }`}
          >
            {busy ? "Signing in…" : tab === "admin" ? "Sign in as Admin" : "Sign in"}
          </button>
          <p className="text-center text-xs text-slate-400">
            {tab === "admin"
              ? "Only authorized administrator accounts can access the Command Center."
              : "Observers and general users can sign in here."}
          </p>
        </form>
      ) : (
        <form onSubmit={register} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Full name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required placeholder="Your full name" className={INPUT} autoComplete="name" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Email address</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" className={INPUT} autoComplete="username" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500">Password (min 8 characters)</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} placeholder="Create a password" className={INPUT} autoComplete="new-password" />
          </div>
          <button type="submit" disabled={busy}
            className="w-full rounded-xl bg-[#155EEF] py-3 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50 transition-colors shadow-lg shadow-[#155EEF]/20">
            {busy ? "Registering…" : "Request observer access"}
          </button>
          <p className="text-center text-xs text-slate-400">
            An administrator will review and accept your registration.
          </p>
        </form>
      )}

      <div className="mt-6 text-center">
        <Link href="/" className="text-xs text-slate-400 hover:text-[#155EEF] transition-colors">← Back to public site</Link>
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <div className="flex min-h-dvh bg-[#F4F7FC]">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between bg-[#06142F] p-12">
        <Link href="/" className="flex items-center gap-3">
          <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={44} height={44} className="h-11 w-11 rounded-xl border border-white/10" />
          <span>
            <span className="block font-semibold text-white">SEMS</span>
            <span className="block text-xs text-[#4B6490] tracking-wider uppercase">Electoral monitoring &amp; transparency</span>
          </span>
        </Link>
        <div>
          <blockquote className="text-2xl font-bold leading-snug text-white">
            Transparent, verifiable, accountable.
          </blockquote>
          <p className="mt-4 text-[#4B6490] leading-relaxed">
            Sign in normally as an observer or user, or switch to the Admin tab to access the SEMS Command Center and manage the platform.
          </p>
        </div>
        <div className="text-xs text-[#2A3A5C]">
          © SEMS
        </div>
      </div>

      {/* Right panel */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <Suspense fallback={<div className="text-sm text-slate-500">Loading sign in…</div>}>
          <AuthForm />
        </Suspense>
      </div>
    </div>
  );
}
