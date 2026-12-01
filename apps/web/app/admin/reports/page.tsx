"use client";

import { useState } from "react";
import { adminFetch } from "@/lib/admin-api";

export default function ReportsAdmin() {
  const [busy, setBusy] = useState<string | null>(null);

  async function downloadJson(endpoint: string, filename: string) {
    setBusy(filename);
    const data = await adminFetch<unknown>(endpoint);
    setBusy(null);
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }

  const REPORTS = [
    { title: "Results export",   desc: "All submitted results with arithmetic status and timestamps.", endpoint: "/results",           file: "ewn-results.json" },
    { title: "Incidents export", desc: "All reported incidents, severity and verification status.",     endpoint: "/incidents",         file: "ewn-incidents.json" },
    { title: "Observers export", desc: "Accredited observers, codes, status and training completion.",  endpoint: "/observers",         file: "ewn-observers.json" },
    { title: "Audit trail",      desc: "Immutable log of sensitive platform actions and decisions.",    endpoint: "/admin/audit",       file: "ewn-audit.json" },
    { title: "Analytics summary",desc: "State coverage, reporting counts and candidate performance.",   endpoint: "/analytics/dashboard", file: "ewn-analytics.json" },
  ];

  return (
    <div className="space-y-6 page-fade">
      <div>
        <h1 className="text-2xl font-bold text-white">Reports</h1>
        <p className="mt-1 text-sm text-[#4B6490]">Generate and download structured exports from live database records. Access-controlled by role.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.map((r) => (
          <div key={r.file} className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5 flex items-start justify-between gap-4">
            <div>
              <div className="font-semibold text-white">{r.title}</div>
              <p className="mt-1 text-xs text-[#4B6490] leading-relaxed">{r.desc}</p>
            </div>
            <button
              onClick={() => downloadJson(r.endpoint, r.file)}
              disabled={busy === r.file}
              className="shrink-0 rounded-lg bg-[#155EEF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50"
            >
              {busy === r.file ? "Exporting…" : "Download JSON"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
