"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  ClipboardList,
  CalendarDays,
  CheckCircle2,
  FileText,
  Grid2X2,
  Images,
  TriangleAlert,
  LogOut,
  Menu,
  MessageSquareCode,
  Radio,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-api";

const navItems = [
  { href: "/admin", label: "Command center", icon: Grid2X2 },
  { href: "/admin/elections", label: "Elections", icon: CalendarDays },
  { href: "/admin/results", label: "Results", icon: BarChart3 },
  { href: "/admin/verification", label: "Verification", icon: CheckCircle2 },
  { href: "/admin/incidents", label: "Incidents", icon: TriangleAlert },
  { href: "/admin/agents", label: "PU Agents", icon: Radio },
  { href: "/admin/sms-simulator", label: "SMS Simulator", icon: MessageSquareCode },
  { href: "/admin/observers", label: "Observers", icon: Users },
  { href: "/admin/assignments", label: "Assignments", icon: ClipboardList },
  { href: "/admin/evidence", label: "Evidence", icon: Images },
  { href: "/admin/reports", label: "Reports", icon: FileText },
  { href: "/admin/team", label: "Team & Roles", icon: UserCog },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [authState, setAuthState] = useState<"checking" | "authorized" | "denied">("checking");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    let active = true;
    adminFetch<{ fullName?: string; email?: string; roles?: string[] }>("/auth/me")
      .then((me) => {
        if (!active) return;
        if (!me) {
          setAuthState("denied");
          router.replace("/auth?mode=admin");
          return;
        }
        const roles = me.roles ?? [];
        const hasAdminAccess = roles.some((role) =>
          ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR", "STATE_COORDINATOR", "LGA_COORDINATOR", "VERIFICATION_OFFICER", "ANALYST"].includes(role),
        );
        if (!hasAdminAccess) {
          setAuthState("denied");
          router.replace(roles.includes("OBSERVER") ? "/observer" : "/auth?mode=admin");
          return;
        }
        localStorage.setItem("ewn.user", JSON.stringify(me));
        setAuthState("authorized");
      })
      .catch(() => {
        if (!active) return;
        setAuthState("denied");
        router.replace("/auth?mode=admin");
      });
    return () => { active = false; };
  }, [router]);

  const signOut = async () => {
    try {
      await fetch("/api/v1/auth/logout", { method: "POST" });
    } finally {
      localStorage.clear();
      router.replace("/auth");
    }
  };

  if (authState !== "authorized") {
    return (
      <div className="ewn-admin flex min-h-dvh items-center justify-center">
        <div className="text-center">
          <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={48} height={48} className="mx-auto h-12 w-12" />
          <p className="mt-3 text-[12px] text-mut">{authState === "checking" ? "Verifying SEMS administrator access…" : "Redirecting to sign in…"}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="ewn-admin min-h-dvh bg-bg text-ink">
      <div className="grid min-h-dvh w-full grid-cols-1 gap-0 bg-bg lg:grid-cols-[50px_minmax(0,1fr)] lg:gap-3">
        <aside className="hidden min-h-dvh flex-col items-center gap-1.5 bg-card px-1.5 py-2.5 lg:flex">
          <Link
            href="/admin"
            aria-label="SEMS Command Center"
            title="SEMS"
            className="mb-2.5 mt-0.5 grid h-[34px] w-[34px] place-items-center"
          >
            <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={28} height={28} className="h-7 w-7 rounded-[7px]" priority />
          </Link>
          <RailLinks pathname={pathname} />
          <div className="flex-1" />
          {navItems.slice(5).map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                title={label}
                aria-label={label}
                className={`grid h-[34px] w-[34px] place-items-center rounded-[9px] ${active ? "bg-brand-tint text-brand" : "text-mut hover:bg-subtle"}`}
              >
                <Icon size={17} strokeWidth={1.8} />
              </Link>
            );
          })}
          <button onClick={signOut} className="grid h-[34px] w-[34px] place-items-center rounded-[9px] text-mut hover:bg-subtle hover:text-ink" title="Sign out" aria-label="Sign out">
            <LogOut size={17} />
          </button>
        </aside>

        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <button className="absolute inset-0 bg-black/40" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />
            <aside className="relative h-full w-72 border-r border-line bg-card p-3">
              <div className="mb-4 flex items-center justify-between">
                <Link href="/admin" className="flex items-center gap-2 font-bold text-brand">
                  <Image src="/brand/sems-icon-navy.svg" alt="" width={28} height={28} />
                  SEMS
                </Link>
                <button onClick={() => setMobileOpen(false)} className="grid h-8 w-8 place-items-center text-mut" aria-label="Close navigation"><X size={18} /></button>
              </div>
              <MobileLinks pathname={pathname} onNavigate={() => setMobileOpen(false)} />
            </aside>
          </div>
        )}

        <div className="min-w-0">
          <header className="flex min-h-10 items-center gap-2 px-3 pt-3 sm:px-5 lg:hidden">
            <button onClick={() => setMobileOpen(true)} className="grid h-9 w-9 place-items-center rounded-[9px] bg-card text-muted-foreground" aria-label="Open navigation"><Menu size={18} /></button>
            <Link href="/admin" aria-label="SEMS Command Center" className="grid h-9 w-9 place-items-center">
              <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={28} height={28} className="h-7 w-7 rounded-[7px]" priority />
            </Link>
          </header>
          <main className="px-3 pb-5 pt-3 sm:px-5 lg:px-6 lg:pb-6 lg:pt-6">{children}</main>
        </div>
      </div>
    </div>
  );
}

function RailLinks({ pathname }: { pathname: string }) {
  return (
    <>
      {navItems.slice(0, 5).map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            title={label}
            aria-label={label}
            className={`grid h-[34px] w-[34px] place-items-center rounded-[9px] ${active ? "bg-brand-tint text-brand" : "text-mut hover:bg-subtle"}`}
          >
            <Icon size={17} strokeWidth={1.8} />
          </Link>
        );
      })}
    </>
  );
}

function MobileLinks({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return (
    <nav className="grid gap-1">
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={`flex items-center gap-2.5 rounded-[9px] px-3 py-2.5 ${active ? "bg-brand-tint font-medium text-brand" : "text-mut hover:bg-subtle hover:text-ink"}`}
          >
            <Icon size={17} />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
