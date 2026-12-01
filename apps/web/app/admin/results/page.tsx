"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch } from "@/lib/admin-api";

type ResultStatus =
  | "DRAFT" | "SUBMITTED" | "RECEIVED" | "VALIDATION_FAILED"
  | "UNDER_REVIEW" | "FLAGGED" | "REJECTED" | "VERIFIED" | "PUBLISHED" | "SUPERSEDED" | "CORRECTION_REQUESTED";

interface ResultRow {
  id: string;
  status: ResultStatus;
  arithmeticOk: boolean;
  totalBallotsCast: number;
  validVotes: number;
  invalidVotes: number;
  rejectedBallots: number;
  registeredVoters: number | null;
  accreditedVoters: number | null;
  submittedAt: string;
  pollingUnitId: string;
  pollingUnit?: { name: string; code: string };
  submittedBy?: { fullName: string };
}

const STATUS_COLORS: Record<string, string> = {
  DRAFT:                "bg-slate-700 text-slate-200",
  SUBMITTED:            "bg-blue-900/60 text-blue-200",
  RECEIVED:             "bg-blue-900/60 text-blue-200",
  VALIDATION_FAILED:    "bg-red-900/60 text-red-200",
  UNDER_REVIEW:         "bg-purple-900/60 text-purple-200",
  FLAGGED:              "bg-yellow-900/60 text-yellow-200",
  REJECTED:             "bg-red-900/60 text-red-200",
  VERIFIED:             "bg-teal-900/60 text-teal-200",
  PUBLISHED:            "bg-green-900/60 text-green-200",
  SUPERSEDED:           "bg-slate-700 text-slate-400",
  CORRECTION_REQUESTED: "bg-orange-900/60 text-orange-200",
};

export default function ResultsAdmin() {
  const [rows, setRows]     = useState<ResultRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<ResultRow | null>(null);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("ALL");

  const load = useCallback(() => {
    adminFetch<ResultRow[]>("/results").then((x) => { setRows(x ?? []); setLoading(false); });
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = rows
    .filter((r) => filterStatus === "ALL" || r.status === filterStatus)
    .filter((r) => !search ||
      r.pollingUnit?.name.toLowerCase().includes(search.toLowerCase()) ||
      r.pollingUnit?.code.toLowerCase().includes(search.toLowerCase()) ||
      r.id.toLowerCase().includes(search.toLowerCase())
    );

  const statuses = ["ALL", "SUBMITTED", "RECEIVED", "VALIDATION_FAILED", "UNDER_REVIEW", "FLAGGED", "VERIFIED", "PUBLISHED", "REJECTED", "CORRECTION_REQUESTED"];

  const stats = {
    total:     rows.length,
    pending:   rows.filter((r) => ["SUBMITTED","RECEIVED","UNDER_REVIEW"].includes(r.status)).length,
    published: rows.filter((r) => r.status === "PUBLISHED").length,
    issues:    rows.filter((r) => ["VALIDATION_FAILED","FLAGGED","REJECTED"].includes(r.status)).length,
  };

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Results</h1>
          <p className="mt-1 text-sm text-[#4B6490]">View and manage submitted results. Missing units are never counted as zero.</p>
        </div>
        <button onClick={load} className="rounded-lg border border-[#1B2C52] px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:border-[#2878FF] transition-colors">
          ↺ Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: "Total submissions", value: stats.total },
          { label: "Pending review",    value: stats.pending,   color: "text-[#F79009]" },
          { label: "Published",         value: stats.published, color: "text-[#12B76A]" },
          { label: "Issues",            value: stats.issues,    color: "text-[#F04438]" },
        ].map((s) => (
          <div key={s.label} className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-4">
            <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">{s.label}</div>
            <div className={`mt-1.5 text-2xl font-bold ${s.color ?? "text-white"}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <input type="search" placeholder="Search by polling unit or ID…" value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-64" />
        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white focus:border-[#155EEF] focus:outline-none">
          {statuses.map((s) => <option key={s} value={s}>{s === "ALL" ? "All statuses" : s.replace(/_/g, " ")}</option>)}
        </select>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        {/* Table */}
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden lg:col-span-3">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1B2C52]">
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Polling unit</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden sm:table-cell">Cast</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden md:table-cell">Arith.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1B2C52]">
              {loading ? (
                [...Array(5)].map((_, i) => <tr key={i}><td colSpan={4} className="px-4 py-3"><div className="h-5 rounded bg-[#0E2350] animate-pulse w-48" /></td></tr>)
              ) : filtered.length === 0 ? (
                <tr><td colSpan={4} className="px-4 py-10 text-center text-sm text-[#4B6490]">
                  {rows.length === 0 ? "No results submitted yet." : "No results match your filter."}
                </td></tr>
              ) : filtered.map((r) => (
                <tr key={r.id}
                  onClick={() => setSelected(r)}
                  className={`cursor-pointer transition-colors ${selected?.id === r.id ? "bg-[#155EEF]/10" : "hover:bg-[#0E2350]"}`}
                >
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-white text-xs">{r.pollingUnit?.name ?? r.pollingUnitId.slice(0, 8)}</div>
                    <div className="text-xs text-[#4B6490] font-mono">{r.pollingUnit?.code}</div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATUS_COLORS[r.status] ?? "bg-slate-700 text-slate-200"}`}>
                      {r.status.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-[#9FB0CE] text-xs tabular-nums hidden sm:table-cell">{r.totalBallotsCast.toLocaleString("en-NG")}</td>
                  <td className="px-4 py-2.5 hidden md:table-cell">
                    {r.arithmeticOk
                      ? <span className="text-[#12B76A] text-xs">✓</span>
                      : <span className="text-[#F04438] text-xs">✗</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Detail panel */}
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-4 lg:col-span-2">
          {!selected ? (
            <div className="flex h-full items-center justify-center text-sm text-[#4B6490] text-center py-12">
              Select a result to view details, evidence and verification history.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-white text-sm">{selected.pollingUnit?.name ?? "Result"}</div>
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLORS[selected.status]}`}>
                  {selected.status.replace(/_/g, " ")}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: "Registered", value: selected.registeredVoters },
                  { label: "Accredited", value: selected.accreditedVoters },
                  { label: "Cast",       value: selected.totalBallotsCast },
                  { label: "Valid",      value: selected.validVotes },
                  { label: "Invalid",    value: selected.invalidVotes },
                  { label: "Rejected",   value: selected.rejectedBallots },
                ].map((v) => (
                  <div key={v.label} className="rounded-lg bg-[#091C42] p-2.5 text-center">
                    <div className="text-[10px] text-[#4B6490] uppercase font-semibold">{v.label}</div>
                    <div className="mt-1 font-bold text-white tabular-nums">{v.value?.toLocaleString("en-NG") ?? "—"}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-[#1B2C52] p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-[#4B6490]">Arithmetic check</span>
                  <span className={selected.arithmeticOk ? "text-[#12B76A] font-semibold" : "text-[#F04438] font-semibold"}>
                    {selected.arithmeticOk ? "Passed ✓" : "Failed ✗"}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B6490]">Submitted</span>
                  <span className="text-[#9FB0CE]">{new Date(selected.submittedAt).toLocaleString("en-NG")}</span>
                </div>
                {selected.submittedBy && (
                  <div className="flex justify-between">
                    <span className="text-[#4B6490]">By</span>
                    <span className="text-[#9FB0CE]">{selected.submittedBy.fullName}</span>
                  </div>
                )}
              </div>

              <div className="text-xs text-[#4B6490] rounded-lg border border-[#1B2C52] p-3">
                Use the <a href="/admin/verification" className="text-[#22C7E8] hover:underline">Verification workspace</a> to approve, reject, flag or publish this result.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
