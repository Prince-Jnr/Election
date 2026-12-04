"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { API } from "@/lib/api";
import { ADMIN_FEATURES, type AdminFeatureKey } from "@/lib/admin-features";
import { ThemeToggle } from "@/components/theme-toggle";

type NavItem = { href: string; label: string; icon: React.ReactNode; group: string; feature: AdminFeatureKey };

const ADMIN_ROLES = new Set([
  "PLATFORM_OWNER",
  "TECHNICAL_ADMINISTRATOR",
  "NATIONAL_COORDINATOR",
  "STATE_COORDINATOR",
  "LGA_COORDINATOR",
  "VERIFICATION_OFFICER",
  "ANALYST",
]);

const NAV: NavItem[] = [
  /* Overview */
  { href: "/admin",               label: "Command Center",  icon: <GridIcon />,   group: "Overview",  feature: "commandCenter" },
  { href: "/admin/reports",       label: "Reports",         icon: <DocIcon />,    group: "Overview",  feature: "reports" },
  /* Elections */
  { href: "/admin/elections",     label: "Elections",       icon: <CalIcon />,    group: "Elections", feature: "elections" },
  { href: "/admin/results",       label: "Results",         icon: <BarIcon />,    group: "Elections", feature: "results" },
  { href: "/admin/verification",  label: "Verification",    icon: <CheckIcon />,  group: "Elections", feature: "verification" },
  /* Field */
  { href: "/admin/observers",     label: "Observers",       icon: <UsersIcon />,  group: "Field",     feature: "observers" },
  { href: "/admin/assignments",   label: "Assignments",     icon: <PinIcon />,    group: "Field",     feature: "assignments" },
  { href: "/admin/incidents",     label: "Incidents",       icon: <WarnIcon />,   group: "Field",     feature: "incidents" },
  { href: "/admin/evidence",      label: "Evidence",        icon: <ImgIcon />,    group: "Field",     feature: "evidence" },
  /* Data */
  { href: "/admin/geography",     label: "Geography",       icon: <GlobeIcon />,  group: "Data",      feature: "geography" },
  { href: "/admin/candidates",    label: "Candidates",      icon: <PersonIcon />, group: "Data",      feature: "candidates" },
  { href: "/admin/parties",       label: "Parties",         icon: <FlagIcon />,   group: "Data",      feature: "parties" },
  /* System */
  { href: "/admin/team",          label: "Team & Roles",    icon: <LockIcon />,   group: "System",    feature: "team" },
  { href: "/admin/notifications", label: "Notifications",   icon: <BellIcon />,   group: "System",    feature: "notifications" },
  { href: "/admin/audit",         label: "Audit Logs",      icon: <LogIcon />,    group: "System",    feature: "audit" },
  { href: "/admin/integrations",  label: "Integrations",    icon: <PlugIcon />,   group: "System",    feature: "integrations" },
  { href: "/admin/system",        label: "System",          icon: <GearIcon />,   group: "System",    feature: "system" },
];

const GROUPS = ["Overview", "Elections", "Field", "Data", "System"] as const;

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router   = useRouter();
  const [user, setUser]   = useState<{ fullName?: string; email?: string; roles?: string[] } | null>(null);
  const [authState, setAuthState] = useState<"checking" | "authorized" | "denied">("checking");
  const [sideOpen, setSideOpen] = useState(false);

  useEffect(() => {
    const token = typeof localStorage !== "undefined" ? localStorage.getItem("ewn.accessToken") : null;
    if (!token) {
      Promise.resolve().then(() => {
        setAuthState("denied");
        router.replace("/auth?mode=admin");
      });
      return;
    }

    fetch(`${API}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!ok || !json?.ok || !json.data) {
          localStorage.removeItem("ewn.accessToken");
          localStorage.removeItem("ewn.refreshToken");
          localStorage.removeItem("ewn.user");
          setAuthState("denied");
          router.replace("/auth?mode=admin");
          return;
        }
        const me = json.data as { fullName?: string; email?: string; roles?: string[] };
        const roles = me.roles ?? [];
        const hasAdminAccess = roles.some((r) => ADMIN_ROLES.has(r));
        if (!hasAdminAccess) {
          setAuthState("denied");
          router.replace(roles.includes("OBSERVER") ? "/observer" : "/auth?mode=admin");
          return;
        }
        localStorage.setItem("ewn.user", JSON.stringify(me));
        setUser(me);
        setAuthState("authorized");
      })
      .catch(() => {
        // Fallback to cached user if API temporarily unreachable while checking
        const raw = localStorage.getItem("ewn.user");
        if (raw) {
          try {
            const cached = JSON.parse(raw) as { fullName?: string; email?: string; roles?: string[] };
            if (cached.roles?.some((r) => ADMIN_ROLES.has(r))) {
              setUser(cached);
              setAuthState("authorized");
              return;
            }
          } catch { /* ignore */ }
        }
        setAuthState("denied");
        router.replace("/auth?mode=admin");
      });
  }, [router]);

  const signOut = () => { localStorage.clear(); router.push("/auth?mode=admin"); };

  if (authState !== "authorized") {
    return (
      <div className="ewn-admin flex min-h-dvh items-center justify-center">
        <div className="text-center space-y-3">
          <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={48} height={48} className="mx-auto h-12 w-12 rounded-xl border border-[#1B2C52]" />
          <p className="text-sm text-[#9FB0CE]">
            {authState === "checking" ? "Verifying SEMS administrator access…" : "Redirecting to sign in…"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="ewn-admin flex min-h-dvh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-[#1B2C52] bg-[#091C42] lg:flex">
        <div className="shrink-0 border-b border-[#1B2C52] px-4 py-4">
          <Link href="/admin" className="flex items-center gap-2.5">
            <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={36} height={36} className="h-9 w-9 rounded-xl border border-[#1B2C52]" />
            <span>
              <span className="block text-sm font-semibold text-white">SEMS</span>
              <span className="block text-[10px] font-medium text-[#4B6490] tracking-wider uppercase">SEMS · Admin</span>
            </span>
          </Link>
        </div>
        <NavLinks pathname={pathname} onNavigate={() => setSideOpen(false)} />
        <div className="shrink-0 border-t border-[#1B2C52] px-4 py-3">
          <div className="flex items-center gap-2 text-sm">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#155EEF] text-white font-semibold text-xs shrink-0">
              {(user?.fullName ?? "A")[0].toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-white text-xs">{user?.fullName ?? "Administrator"}</div>
              <div className="truncate text-[10px] text-[#4B6490]">{user?.roles?.[0]?.replace(/_/g, " ") ?? "ADMIN"}</div>
            </div>
            <button onClick={signOut} title="Sign out" className="rounded-md p-1.5 text-[#4B6490] hover:text-white hover:bg-[#0E2350] transition-colors">
              <SignOutIcon />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile sidebar overlay */}
      {sideOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSideOpen(false)} />
          <aside className="relative z-10 flex h-full w-72 flex-col border-r border-[#1B2C52] bg-[#091C42]">
            <div className="shrink-0 border-b border-[#1B2C52] px-4 py-4 flex items-center justify-between">
              <Link href="/admin" className="flex items-center gap-2.5" onClick={() => setSideOpen(false)}>
                <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={32} height={32} className="h-8 w-8 rounded-xl border border-[#1B2C52]" />
                <span className="text-sm font-semibold text-white">SEMS · Admin</span>
              </Link>
              <button onClick={() => setSideOpen(false)} className="rounded-lg p-1.5 text-[#4B6490] hover:text-white">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <NavLinks pathname={pathname} onNavigate={() => setSideOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#1B2C52] bg-[#06142F]/95 px-4 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSideOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-[#4B6490] hover:text-white hover:bg-[#0E2350] transition-colors"
              aria-label="Open navigation"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16"/></svg>
            </button>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle variant="header" />
            <Link href="/" className="hidden rounded-lg px-3 py-1.5 text-xs font-medium text-[#4B6490] hover:text-white hover:bg-[#0E2350] transition-colors sm:block" target="_blank">
              ↗ Public site
            </Link>
            <div className="text-xs font-medium text-[#9FB0CE] hidden sm:block">{user?.fullName ?? "Administrator"}</div>
            <button onClick={signOut} className="rounded-lg border border-[#1B2C52] px-3 py-1.5 text-xs font-medium text-[#9FB0CE] hover:text-white hover:border-[#2878FF] transition-colors">
              Sign out
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6 page-fade">{children}</main>
      </div>
    </div>
  );
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <nav className="flex flex-col gap-5 overflow-y-auto px-2 py-4 flex-1" aria-label="Admin navigation">
      {GROUPS.map((group) => {
        const items = NAV.filter((n) => n.group === group && ADMIN_FEATURES[n.feature]);
        if (items.length === 0) return null;
        return (
          <div key={group}>
            <div className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-widest text-[#4B6490]">{group}</div>
            {items.map((n) => {
              const active = n.href === "/admin" ? pathname === "/admin" : pathname.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  onClick={onNavigate}
                  className={`group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#155EEF] text-white shadow-sm"
                      : "text-[#9FB0CE] hover:bg-[#0E2350] hover:text-white"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  <span className={`shrink-0 opacity-70 ${active ? "opacity-100" : "group-hover:opacity-100"}`}>{n.icon}</span>
                  <span className="truncate">{n.label}</span>
                </Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}

/* ── Icon components (inline SVG, 16×16) ───────────────────── */
function GridIcon()   { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><rect x="3" y="3" width="7" height="7" strokeWidth="1.5" rx="1"/><rect x="14" y="3" width="7" height="7" strokeWidth="1.5" rx="1"/><rect x="3" y="14" width="7" height="7" strokeWidth="1.5" rx="1"/><rect x="14" y="14" width="7" height="7" strokeWidth="1.5" rx="1"/></svg>; }
function DocIcon()    { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>; }
function CalIcon()    { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><rect x="3" y="4" width="18" height="18" rx="2" strokeWidth="1.5"/><path strokeLinecap="round" strokeWidth="1.5" d="M16 2v4M8 2v4M3 10h18"/></svg>; }
function BarIcon()    { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M16 8v8m-4-5v5m-4-2v2"/><rect x="2" y="3" width="20" height="18" rx="2" strokeWidth="1.5"/></svg>; }
function CheckIcon()  { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>; }
function UsersIcon()  { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197"/></svg>; }
function PinIcon()    { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>; }
function WarnIcon()   { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>; }
function ImgIcon()    { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><rect x="3" y="3" width="18" height="18" rx="2" strokeWidth="1.5"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3 15l5-5 4 4 3-3 4 4"/></svg>; }
function GlobeIcon()  { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><circle cx="12" cy="12" r="9" strokeWidth="1.5"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3.6 9h16.8M3.6 15h16.8M12 3a9 9 0 010 18M12 3a9 9 0 000 18"/></svg>; }
function PersonIcon() { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><circle cx="12" cy="8" r="4" strokeWidth="1.5"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/></svg>; }
function FlagIcon()   { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zM4 22v-7"/></svg>; }
function LockIcon()   { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><rect x="5" y="11" width="14" height="10" rx="2" strokeWidth="1.5"/><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M8 11V7a4 4 0 118 0v4"/></svg>; }
function BellIcon()   { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>; }
function LogIcon()    { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg>; }
function PlugIcon()   { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>; }
function GearIcon()   { return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><circle cx="12" cy="12" r="3" strokeWidth="1.5"/></svg>; }
function SignOutIcon(){ return <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>; }
