"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { ThemeToggle } from "@/components/theme-toggle";

const NAV = [
  { href: "/elections", label: "Elections" },
  { href: "/parties",   label: "Parties" },
  { href: "/incidents", label: "Incidents" },
  { href: "/reports",   label: "Reports" },
  { href: "/about",     label: "About" },
];

export function PublicHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur-sm shadow-[0_1px_3px_rgba(0,0,0,0.06)] dark:border-[#2b3b2e] dark:bg-[#141f17]/95 dark:shadow-[0_1px_8px_rgba(0,0,0,0.35)]">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 py-3">
        {/* Logo */}
        <Link href="/" className="group flex items-center rounded-lg dark:bg-white dark:px-2 dark:py-0.5" aria-label="SEMS home">
          <Image src="/brand/sems-horizontal-light.svg" alt="SEMS" width={160} height={70} className="h-11 w-auto" priority />
        </Link>

        {/* Desktop nav */}
        <nav className="hidden items-center gap-0.5 md:flex" aria-label="Main navigation">
          {NAV.map((n) => {
            const active = n.href === "/" ? pathname === "/" : pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-[#F4F7FC] text-[#155EEF]"
                    : "text-slate-600 hover:bg-slate-50 hover:text-[#06142F] dark:text-[#a0b0a2] dark:hover:bg-[#1b2a1e] dark:hover:text-[#e6eee6]"
                }`}
                aria-current={active ? "page" : undefined}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>

        {/* Right actions */}
        <div className="flex items-center gap-2">
          <ThemeToggle variant="header" />
          <Link
            href="/auth"
            className="rounded-lg bg-[#06142F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#091C42] transition-colors shadow-sm"
          >
            Sign in
          </Link>

          {/* Mobile hamburger */}
          <button
            onClick={() => setOpen(!open)}
            className="md:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 transition-colors"
            aria-label="Toggle menu"
            aria-expanded={open}
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {open
                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />}
            </svg>
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {open && (
        <div className="border-t border-slate-100 bg-white px-4 py-3 md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                {n.label}
              </Link>
            ))}
            <Link href="/auth" onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50">Sign in</Link>
          </nav>
        </div>
      )}
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="mt-auto border-t border-slate-100 bg-[#06142F]">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 py-12 md:grid-cols-4">
        <div>
          <div className="flex items-center gap-2.5 mb-3">
            <Image src="/brand/sems-icon-navy.svg" alt="SEMS logo" width={36} height={36} className="h-9 w-9 rounded-lg border border-white/10" />
            <div>
              <span className="block font-semibold text-white text-sm">SEMS</span>
              <span className="block text-[11px] text-slate-400">Electoral monitoring &amp; transparency</span>
            </div>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            National electoral monitoring, verification and transparency platform.
          </p>
        </div>
        <div className="text-sm">
          <div className="font-semibold text-white mb-3">Platform</div>
          <ul className="space-y-2 text-slate-400">
            <li><Link href="/methodology" className="hover:text-white transition-colors">Methodology</Link></li>
            <li><Link href="/reports"     className="hover:text-white transition-colors">Reports</Link></li>
            <li><Link href="/about"       className="hover:text-white transition-colors">About</Link></li>
            <li><Link href="/faq"         className="hover:text-white transition-colors">FAQ</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <div className="font-semibold text-white mb-3">Data policy</div>
          <p className="text-slate-400 leading-relaxed">
            Monitored information is distinct from official electoral declarations.
            Unreported polling units are never counted as zero.
          </p>
        </div>
        <div className="text-sm">
          <div className="font-semibold text-white mb-3">Access</div>
          <ul className="space-y-2 text-slate-400">
            <li><Link href="/auth" className="text-[#22C7E8] hover:text-white transition-colors">Sign in / Register</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/5 px-4 py-4 text-center text-xs text-slate-500">
        © SEMS · All rights reserved
      </div>
    </footer>
  );
}
