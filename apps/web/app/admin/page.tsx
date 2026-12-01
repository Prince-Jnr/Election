"use client";

import { useEffect, useState, useCallback } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { adminFetch } from "@/lib/admin-api";
import { ADMIN_FEATURES, type AdminFeatureKey } from "@/lib/admin-features";

const NigeriaMap = dynamic(
  () => import("@/components/map/nigeria-map").then((m) => m.NigeriaMap),
  { ssr: false, loading: () => <div className="flex h-[320px] items-center justify-center text-sm text-[#4B6490]">Loading map…</div> },
);

interface Dashboard {
  totalPollingUnits: number;
  reportingPollingUnits: number;
  pendingPollingUnits: number;
  validatedSubmissions: number;
  pendingSubmissions: number;
  reportingPercentage: number | null;
  stateProgress: { state_name: string; total_units: string; reporting_units: string }[];
  candidatePerformance: { full_name: string; votes: number; party?: string }[];
  recentActivity: { action: string; target_type: string; created_at: string }[];
}

interface Election { id: string; name: string; slug: string; status: string; }

function StatCard({
  label, value, sub, color = "default",
}: {
  label: string;
  value: string | number;
  sub?: string;
  color?: "default" | "success" | "warning" | "danger" | "blue";
}) {
  const accent =
    color === "success" ? "text-[#12B76A]" :
    color === "warning" ? "text-[#F79009]" :
    color === "danger"  ? "text-[#F04438]" :
    color === "blue"    ? "text-[#22C7E8]" :
    "text-white";

  return (
    <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5 stat-ring">
      <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">{label}</div>
      <div className={`mt-2 text-2xl font-bold tabular-nums ${accent}`}>
        {typeof value === "number" ? value.toLocaleString("en-NG") : value}
      </div>
      {sub && <div className="mt-1 text-xs text-[#4B6490]">{sub}</div>}
    </div>
  );
}

const QUICK_ACTIONS: { href: string; label: string; feature: AdminFeatureKey }[] = [
  { href: "/admin/elections",    label: "+ New election",      feature: "elections" },
  { href: "/admin/observers",    label: "+ Register observer", feature: "observers" },
  { href: "/admin/verification", label: "Review queue",        feature: "verification" },
  { href: "/admin/incidents",    label: "View incidents",      feature: "incidents" },
  { href: "/admin/reports",      label: "Download reports",    feature: "reports" },
  { href: "/admin/geography",    label: "Manage geography",    feature: "geography" },
  { href: "/admin/candidates",   label: "Manage candidates",   feature: "candidates" },
];

export default function CommandCenter() {
  const [elections, setElections] = useState<Election[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [d, setD] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboard = useCallback(async (electionId?: string) => {
    const query = electionId ? `?electionId=${encodeURIComponent(electionId)}` : "";
    const data = await adminFetch<Dashboard>(`/analytics/dashboard${query}`);
    setD(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    let activeFlag = true;
    adminFetch<Election[]>("/elections").then((x) => {
      if (!activeFlag) return;
      const list = x ?? [];
      setElections(list);
      const active = list.find((e) => e.status === "ACTIVE") ?? list[0];
      const nextId = active?.id ?? "";
      setSelectedId(nextId);
      fetchDashboard(nextId || undefined);
    });
    return () => { activeFlag = false; };
  }, [fetchDashboard]);

  function onSelectElection(id: string) {
    setSelectedId(id);
    setLoading(true);
    fetchDashboard(id || undefined);
  }

  function refresh() {
    setLoading(true);
    fetchDashboard(selectedId || undefined);
  }

  function exportCsv() {
    if (!d?.stateProgress?.length) return;
    const rows = [
      ["State", "Total Units", "Reporting Units", "Coverage %"],
      ...d.stateProgress.map((s) => {
        const tot = Number(s.total_units);
        const rep = Number(s.reporting_units);
        const cov = tot > 0 ? ((rep / tot) * 100).toFixed(1) : "0.0";
        return [s.state_name, String(tot), String(rep), cov];
      }),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "election-coverage-analytics.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const pct = d?.reportingPercentage;

  return (
    <div className="space-y-6 page-fade">
      {/* Page header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Command Center &amp; Analytics</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Live operational intelligence, coverage analytics, and state reporting breakdown</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {elections.length > 0 && (
            <select
              value={selectedId}
              onChange={(e) => onSelectElection(e.target.value)}
              className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white focus:border-[#155EEF] focus:outline-none"
            >
              {elections.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          )}
          {elections.length === 0 && !loading && (
            <Link href="/admin/elections" className="rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors">
              + Create election
            </Link>
          )}
          <button
            onClick={exportCsv}
            disabled={!d?.stateProgress?.length}
            className="rounded-lg border border-[#1B2C52] px-3.5 py-2 text-xs font-medium text-[#9FB0CE] hover:text-white hover:border-[#2878FF] disabled:opacity-40 transition-colors"
          >
            Export CSV
          </button>
          <button onClick={refresh} title="Refresh" className="rounded-lg border border-[#1B2C52] p-2 text-[#4B6490] hover:text-white hover:border-[#2878FF] transition-colors">
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      {/* KPI grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total polling units"    value={loading ? "—" : (d?.totalPollingUnits     ?? 0)} />
        <StatCard label="Reporting units"        value={loading ? "—" : (d?.reportingPollingUnits ?? 0)} color="success" />
        <StatCard label="Pending units"          value={loading ? "—" : (d?.pendingPollingUnits   ?? 0)} color="warning" />
        <StatCard label="Coverage"               value={loading ? "—" : (pct != null ? `${pct}%` : "—")} color="blue" />
        <StatCard label="Validated published"    value={loading ? "—" : (d?.validatedSubmissions  ?? 0)} color="success" />
        <StatCard label="Pending submissions"    value={loading ? "—" : (d?.pendingSubmissions    ?? 0)} color="warning" />
        <StatCard label="Verification queue"     value={loading ? "—" : (d?.pendingSubmissions    ?? 0)} sub="Awaiting review" />
        <StatCard label="System status"          value="Healthy" color="success" sub="API + PostGIS + WS" />
      </div>

      {/* Map + candidate performance */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-4 lg:col-span-2 min-h-[380px] flex flex-col">
          <div className="mb-3 text-sm font-semibold text-white">Nigeria coverage map</div>
          <div className="flex-1 rounded-lg bg-[#091C42] overflow-hidden">
            <NigeriaMap height={320} />
          </div>
        </div>

        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] flex flex-col">
          <div className="border-b border-[#1B2C52] px-4 py-3 text-sm font-semibold text-white">Candidate performance</div>
          <div className="flex-1 overflow-auto px-4 py-3">
            {loading ? (
              <div className="space-y-2">
                {[1,2,3,4].map((i) => (
                  <div key={i} className="h-9 rounded-lg bg-[#0E2350] animate-pulse" />
                ))}
              </div>
            ) : d?.candidatePerformance?.length ? (
              <ul className="space-y-2">
                {d.candidatePerformance.slice(0, 8).map((c) => {
                  const max = d.candidatePerformance[0]?.votes ?? 1;
                  const barPct = max > 0 ? Math.round((c.votes / max) * 100) : 0;
                  return (
                    <li key={c.full_name} className="group">
                      <div className="flex items-center justify-between text-sm mb-0.5">
                        <span className="text-white font-medium truncate max-w-[140px]">{c.full_name}</span>
                        <span className="tabular-nums text-[#9FB0CE] text-xs">{Number(c.votes).toLocaleString("en-NG")}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[#1B2C52]">
                        <div className="h-1.5 rounded-full bg-[#155EEF]" style={{ width: `${barPct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-[#4B6490]">No published results yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* State-by-state coverage table (merged from Analytics) + Recent activity */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden lg:col-span-2">
          <div className="border-b border-[#1B2C52] px-4 py-3 text-sm font-semibold text-white flex items-center justify-between">
            <span>State-by-state coverage</span>
            <span className="text-xs text-[#4B6490]">{d?.stateProgress?.length ?? 0} states</span>
          </div>
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-[#0B1B3A]">
                <tr className="border-b border-[#1B2C52] text-left">
                  <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">State</th>
                  <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Reporting</th>
                  <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Total</th>
                  <th className="px-4 py-2.5 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1B2C52]">
                {loading ? (
                  <tr><td colSpan={4} className="px-4 py-6 text-center text-[#4B6490]">Loading…</td></tr>
                ) : !d?.stateProgress?.length ? (
                  <tr><td colSpan={4} className="px-4 py-8 text-center text-[#4B6490]">No geographic data yet.</td></tr>
                ) : d.stateProgress.map((s) => {
                  const tot = Number(s.total_units);
                  const rep = Number(s.reporting_units);
                  const p   = tot > 0 ? Math.round((rep / tot) * 100) : 0;
                  return (
                    <tr key={s.state_name} className="hover:bg-[#0E2350]">
                      <td className="px-4 py-2.5 font-medium text-white">{s.state_name}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[#9FB0CE]">{rep}</td>
                      <td className="px-4 py-2.5 tabular-nums text-[#9FB0CE]">{tot}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-24 rounded-full bg-[#1B2C52]">
                            <div className="h-1.5 rounded-full bg-[#22C7E8]" style={{ width: `${p}%` }} />
                          </div>
                          <span className="text-xs text-[#9FB0CE] tabular-nums">{p}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52]">
          <div className="border-b border-[#1B2C52] px-4 py-3 text-sm font-semibold text-white">Recent activity</div>
          <ul className="max-h-80 overflow-auto divide-y divide-[#1B2C52]">
            {loading ? (
              <li className="p-4 space-y-2">{[1,2,3,4].map((i) => <div key={i} className="h-7 rounded bg-[#0E2350] animate-pulse" />)}</li>
            ) : d?.recentActivity?.length ? (
              d.recentActivity.map((a, i) => (
                <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <span className="text-sm text-[#9FB0CE] truncate">{a.action}</span>
                  <span className="shrink-0 text-xs text-[#4B6490]">{new Date(a.created_at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })}</span>
                </li>
              ))
            ) : (
              <li className="p-4 text-sm text-[#4B6490]">No recent activity.</li>
            )}
          </ul>
        </div>
      </div>

      {/* Quick actions */}
      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-4">
        <div className="text-sm font-semibold text-white mb-4">Quick actions</div>
        <div className="flex flex-wrap gap-2">
          {QUICK_ACTIONS.filter((a) => ADMIN_FEATURES[a.feature]).map((a) => (
            <Link
              key={a.href}
              href={a.href}
              className="rounded-lg border border-[#1B2C52] px-3 py-2 text-xs font-medium text-[#9FB0CE] hover:border-[#2878FF] hover:text-white transition-colors"
            >
              {a.label}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
