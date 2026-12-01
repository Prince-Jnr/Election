"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch } from "@/lib/admin-api";
import { FeatureGate } from "@/components/admin/feature-gate";

interface Audit { id: string; action: string; targetType: string; targetId?: string; createdAt: string; }

export default function AuditAdmin() {
  return (
    <FeatureGate feature="audit" title="Audit Logs">
      <AuditAdminContent />
    </FeatureGate>
  );
}

function AuditAdminContent() {
  const [rows, setRows] = useState<Audit[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const load = useCallback(() => {
    adminFetch<Audit[]>("/admin/audit").then((x) => { setRows(x ?? []); setLoading(false); });
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = rows.filter((r) =>
    !search || r.action.toLowerCase().includes(search.toLowerCase()) || r.targetType.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Audit logs</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Immutable trail of administrative, verification and security actions.</p>
        </div>
        <button onClick={load} className="rounded-lg border border-[#1B2C52] px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white">↺ Refresh</button>
      </div>

      <input type="search" placeholder="Filter by action or target…" value={search} onChange={(e) => setSearch(e.target.value)}
        className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-64" />

      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#1B2C52] text-left">
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Action</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Target</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2C52]">
            {loading ? (
              <tr><td colSpan={3} className="px-4 py-6 text-center text-[#4B6490]">Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={3} className="px-4 py-10 text-center text-[#4B6490]">No audit events recorded yet.</td></tr>
            ) : filtered.map((a) => (
              <tr key={a.id} className="hover:bg-[#0E2350]">
                <td className="px-4 py-2.5 font-mono text-xs text-white">{a.action}</td>
                <td className="px-4 py-2.5 text-xs text-[#9FB0CE]">{a.targetType}{a.targetId ? ` (${a.targetId.slice(0, 8)})` : ""}</td>
                <td className="px-4 py-2.5 text-xs text-[#4B6490]">{new Date(a.createdAt).toLocaleString("en-NG")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
