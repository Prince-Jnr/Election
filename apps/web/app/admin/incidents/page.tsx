"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch } from "@/lib/admin-api";

interface Incident {
  id: string;
  title: string;
  category: string;
  severity: string;
  status: string;
  claimStatus: string;
  isPublic: boolean;
  description?: string;
  createdAt?: string;
}

const SEV_COLOR: Record<string, string> = {
  CRITICAL: "bg-red-900/60 text-red-200",
  HIGH:     "bg-orange-900/60 text-orange-200",
  MEDIUM:   "bg-yellow-900/60 text-yellow-200",
  LOW:      "bg-slate-700 text-slate-300",
};

export default function IncidentsAdmin() {
  const [rows, setRows] = useState<Incident[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterSev, setFilterSev] = useState("ALL");

  const load = useCallback(() => {
    adminFetch<Incident[]>("/incidents").then((x) => { setRows(x ?? []); setLoading(false); });
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = rows
    .filter((r) => filterSev === "ALL" || r.severity === filterSev)
    .filter((r) => !search || r.title.toLowerCase().includes(search.toLowerCase()) || r.category.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Incidents</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Review reported incidents. Allegations are distinguished from verified findings and never auto-published as fact.</p>
        </div>
        <button onClick={load} className="rounded-lg border border-[#1B2C52] px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white">↺ Refresh</button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input type="search" placeholder="Search incidents…" value={search} onChange={(e) => setSearch(e.target.value)}
          className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-56" />
        <select value={filterSev} onChange={(e) => setFilterSev(e.target.value)}
          className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white focus:border-[#155EEF] focus:outline-none">
          <option value="ALL">All severities</option>
          {["CRITICAL","HIGH","MEDIUM","LOW"].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#1B2C52] text-left">
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Incident</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden sm:table-cell">Category</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Severity</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Status</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden md:table-cell">Claim</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Public</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2C52]">
            {loading ? (
              [...Array(3)].map((_, i) => <tr key={i}><td colSpan={6} className="px-4 py-3"><div className="h-5 rounded bg-[#0E2350] animate-pulse w-48" /></td></tr>)
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-[#4B6490]">No incidents reported yet.</td></tr>
            ) : filtered.map((i) => (
              <tr key={i.id} className="hover:bg-[#0E2350] transition-colors">
                <td className="px-4 py-3 font-medium text-white">{i.title}</td>
                <td className="px-4 py-3 text-xs text-[#9FB0CE] hidden sm:table-cell">{i.category.replace(/_/g, " ")}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${SEV_COLOR[i.severity] ?? "bg-slate-700 text-slate-300"}`}>
                    {i.severity}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-[#9FB0CE]">{i.status}</td>
                <td className="px-4 py-3 text-xs text-[#9FB0CE] hidden md:table-cell">{i.claimStatus}</td>
                <td className="px-4 py-3 text-xs">{i.isPublic ? <span className="text-[#12B76A]">✓ Public</span> : <span className="text-[#4B6490]">Private</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
