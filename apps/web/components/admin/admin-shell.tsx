"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  ClipboardList,
  CalendarDays,
  CheckCircle2,
  FileText,
  Grid2X2,
  Images,
  TriangleAlert,
  Menu,
  MessageSquareCode,
  Radio,
  UserCog,
  Users,
  X,
} from "lucide-react";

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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Demo mode: skip all auth checks, render immediately

  return (
    <div className="ewn-admin min-h-dvh bg-bg text-ink">
      <div className={`grid min-h-dvh w-full grid-cols-1 gap-0 bg-bg transition-all ${sidebarOpen ? "lg:grid-cols-[220px_minmax(0,1fr)]" : "lg:grid-cols-[50px_minmax(0,1fr)]"} lg:gap-3`}>
        <aside className={`hidden min-h-dvh flex-col gap-1.5 bg-card py-2.5 lg:flex ${sidebarOpen ? "px-3" : "items-center px-1.5"}`}>
          <div className="flex items-center justify-between mb-2.5">
            <Link
              href="/admin"
              aria-label="SEMS Command Center"
              title="SEMS"
              className={`grid h-[34px] place-items-center ${sidebarOpen ? "w-auto" : "w-[34px]"}`}
            >
              {sidebarOpen ? (
                <div className="flex items-center gap-2">
                  <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={28} height={28} className="h-7 w-7 rounded-[7px]" priority />
                  <span className="font-semibold text-ink">SEMS</span>
                </div>
              ) : (
                <Image src="/brand/sems-icon-navy.svg" alt="SEMS" width={28} height={28} className="h-7 w-7 rounded-[7px]" priority />
              )}
            </Link>
            {sidebarOpen && (
              <button 
                onClick={() => setSidebarOpen(false)}
                className="grid h-[34px] w-[34px] place-items-center rounded-[9px] text-mut hover:bg-subtle"
                aria-label="Collapse sidebar"
              >
                <Menu size={17} />
              </button>
            )}
          </div>
          
          {!sidebarOpen && (
            <button 
              onClick={() => setSidebarOpen(true)}
              className="grid h-[34px] w-[34px] place-items-center rounded-[9px] text-mut hover:bg-subtle mb-2"
              aria-label="Expand sidebar"
              title="Expand"
            >
              <Menu size={17} />
            </button>
          )}
          
          {sidebarOpen ? <ExpandedLinks pathname={pathname} /> : <RailLinks pathname={pathname} />}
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
      {navItems.map(({ href, label, icon: Icon }) => {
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

function ExpandedLinks({ pathname }: { pathname: string }) {
  return (
    <nav className="grid gap-1">
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-2.5 rounded-[9px] px-3 py-2.5 text-[13px] ${active ? "bg-brand-tint font-medium text-brand" : "text-mut hover:bg-subtle hover:text-ink"}`}
          >
            <Icon size={17} strokeWidth={1.8} />
            {label}
          </Link>
        );
      })}
    </nav>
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
