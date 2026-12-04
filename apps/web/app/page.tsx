import Link from "next/link";
import { Button } from "@/components/ui/button";
import { PublicHeader, PublicFooter } from "@/components/layout/public-header";
import { apiFetch } from "@/lib/api";

interface Election {
  id: string;
  slug: string;
  name: string;
  status: string;
  type: string;
  electionDate: string | null;
}

interface LiveResults {
  reportingUnits?: number;
  totalUnits?: number;
  reportingPercentage?: number | null;
  candidates?: { full_name: string; votes: number; party?: string }[];
}

export default async function Home() {
  const elections = (await apiFetch<Election[]>("/public/elections")) ?? [];
  const active = elections.find((e) => e.status === "ACTIVE") ?? elections[0] ?? null;

  let live: LiveResults | null = null;
  if (active) live = await apiFetch(`/public/elections/${active.id}/results`);

  const stats = [
    { label: "Polling units reporting", value: live?.reportingUnits != null ? live.reportingUnits.toLocaleString("en-NG") : "—" },
    { label: "Total polling units",     value: live?.totalUnits     != null ? live.totalUnits.toLocaleString("en-NG")     : "—" },
    { label: "Coverage",                value: live?.reportingPercentage != null ? `${live.reportingPercentage}%` : "—" },
    { label: "Active election status",  value: active?.status ?? "No active election" },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-white dark:bg-[#0d1510]">
      <PublicHeader />
      <main className="flex-1">

        {/* ── Hero ───────────────────────────────────────── */}
        <section className="relative overflow-hidden bg-[#06142F]">
          {/* Background grid pattern */}
          <div className="pointer-events-none absolute inset-0 opacity-[0.03]"
            style={{ backgroundImage: "radial-gradient(circle, #fff 1px, transparent 1px)", backgroundSize: "32px 32px" }} />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-20 md:py-28 lg:py-32">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-1.5 text-xs font-semibold text-[#22C7E8] tracking-wide mb-6">
                <span className="h-1.5 w-1.5 rounded-full bg-[#22C7E8] animate-pulse" />
                SEMS
              </span>
              <h1 className="text-4xl font-bold leading-[1.15] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Every result.<br />
                Every source.<br />
                <span className="text-[#2878FF]">Every stage.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-slate-300">
                SEMS connects observers, coordinators, verification officers and the
                public — from polling unit to nation — in one unified platform.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                {active ? (
                  <Link href={`/elections/${active.slug}/results`}>
                    <Button size="lg" className="bg-[#155EEF] hover:bg-[#2878FF] text-white shadow-lg shadow-[#155EEF]/30">
                      View live results
                    </Button>
                  </Link>
                ) : null}
                <Link href="/elections">
                  <Button size="lg" variant="outline" className="border-white/20 text-white hover:bg-white/10 bg-transparent">
                    Browse elections
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ── Live snapshot ──────────────────────────────── */}
        {active ? (
          <section className="bg-[#F4F7FC] border-b border-slate-200 dark:bg-[#0d1510] dark:border-[#2b3b2e]">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-xl font-bold text-[#06142F]">{active.name}</h2>
                  <p className="text-sm text-slate-500 mt-0.5">
                    Live coverage · Monitored results, not official declaration
                  </p>
                </div>
                <Link
                  href={`/elections/${active.slug}/results`}
                  className="text-sm font-semibold text-[#155EEF] hover:text-[#2878FF] transition-colors"
                >
                  Full results →
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {stats.map((s) => (
                  <div key={s.label} className="rounded-xl bg-white border border-slate-200 p-5 shadow-[0_10px_30px_rgba(15,23,42,0.10)] dark:bg-[#141f17] dark:border-[#2b3b2e] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)]">
                    <div className="text-xs font-semibold uppercase tracking-widest text-slate-400 dark:text-[#a0b0a2]">{s.label}</div>
                    <div className="mt-2 text-2xl font-bold text-[#06142F] dark:text-[#e6eee6]">{s.value}</div>
                  </div>
                ))}
              </div>

              {live?.candidates && live.candidates.length > 0 && (
                <div className="mt-6 rounded-xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                  <div className="border-b border-slate-100 px-5 py-4 flex items-center justify-between">
                    <span className="font-semibold text-[#06142F]">Candidate results (published)</span>
                    <span className="text-xs text-slate-400">Monitored — not official</span>
                  </div>
                  <ul className="divide-y divide-slate-50">
                    {live.candidates.slice(0, 5).map((c, i) => (
                      <li key={c.full_name} className="flex items-center gap-4 px-5 py-3.5">
                        <span className="w-5 text-center text-xs font-bold text-slate-400">{i + 1}</span>
                        <span className="flex-1 font-medium text-[#06142F]">{c.full_name}</span>
                        {c.party && (
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">{c.party}</span>
                        )}
                        <span className="font-bold tabular-nums text-[#06142F]">{c.votes.toLocaleString("en-NG")}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        ) : (
          <section className="bg-[#F4F7FC] border-b border-slate-200">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 py-16 text-center">
              <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-white border border-slate-200 shadow-sm mb-4">
                <svg className="h-7 w-7 text-[#155EEF]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <h2 className="text-xl font-bold text-[#06142F]">No active election</h2>
              <p className="mt-2 text-slate-500">Elections will appear here once published. <Link href="/elections" className="text-[#155EEF] font-medium hover:underline">Browse all elections</Link>.</p>
            </div>
          </section>
        )}

        {/* ── Feature grid ───────────────────────────────── */}
        <section className="bg-white py-16 md:py-20 dark:bg-[#0d1510]">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-3xl font-bold text-[#06142F] dark:text-[#e6eee6]">One connected platform</h2>
              <p className="mt-3 text-slate-500 leading-relaxed dark:text-[#a0b0a2]">
                From field observation to public transparency — every step in one system.
              </p>
            </div>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="group rounded-2xl border border-slate-100 bg-[#F4F7FC] p-6 shadow-[0_10px_28px_rgba(15,23,42,0.09)] hover:border-[#155EEF]/20 hover:shadow-[0_16px_36px_rgba(15,23,42,0.16)] transition-all dark:border-[#2b3b2e] dark:bg-[#141f17] dark:shadow-[0_12px_32px_rgba(0,0,0,0.42)] dark:hover:border-[#6f9c73]/40 dark:hover:shadow-[0_16px_38px_rgba(0,0,0,0.52)]">
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    {f.icon}
                  </div>
                  <h3 className="font-semibold text-[#06142F] dark:text-[#e6eee6]">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-500 leading-relaxed dark:text-[#a0b0a2]">{f.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── CTA ────────────────────────────────────────── */}
        <section className="bg-[#06142F] py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 text-center">
            <h2 className="text-3xl font-bold text-white">Ready to get started?</h2>
            <p className="mt-3 text-slate-300 max-w-xl mx-auto">Set up your platform, add elections, deploy observers and go live.</p>
            <div className="mt-8 flex flex-wrap gap-4 justify-center">
              <Link href="/auth">
                <Button size="lg" className="bg-[#155EEF] hover:bg-[#2878FF] text-white shadow-lg shadow-[#155EEF]/30">
                  Sign in to platform
                </Button>
              </Link>
              <Link href="/about">
                <Button size="lg" variant="outline" className="border-white/20 text-white hover:bg-white/10 bg-transparent">
                  Learn more
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

const FEATURES = [
  {
    title: "Field capture",
    description: "Observers record results, observations and incidents — online or offline — with photo evidence and automatic sync.",
    icon: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>,
  },
  {
    title: "Human verification",
    description: "Every submission passes automated arithmetic checks then human review before publication. Full audit trail.",
    icon: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>,
  },
  {
    title: "Transparent publication",
    description: "Published results flow to a responsive public portal with geographic drill-down and full version history.",
    icon: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064"/></svg>,
  },
  {
    title: "Geographic intelligence",
    description: "PostGIS-backed Nigeria map: country → state → LGA → ward → polling unit drill-down with real boundaries.",
    icon: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4"/></svg>,
  },
  {
    title: "Real-time updates",
    description: "WebSocket events with polling fallback keep all clients in sync instantly across web and mobile.",
    icon: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>,
  },
  {
    title: "Native mobile",
    description: "Dedicated Android and iOS apps with full offline persistence, camera integration and background sync.",
    icon: <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 18h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"/></svg>,
  },
];
