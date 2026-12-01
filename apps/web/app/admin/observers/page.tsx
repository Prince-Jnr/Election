"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";

type ObserverStatus = "PENDING" | "ACTIVE" | "SUSPENDED" | "DEACTIVATED";

interface ObserverRow {
  observer: {
    id: string;
    observerCode: string;
    status: ObserverStatus;
    trainingCompletedAt: string | null;
    createdAt: string;
  };
  user: { fullName: string; email: string; phone?: string };
}

const STATUS_COLORS: Record<ObserverStatus, string> = {
  PENDING:     "bg-yellow-900/50 text-yellow-300",
  ACTIVE:      "bg-green-900/50 text-green-300",
  SUSPENDED:   "bg-red-900/50 text-red-300",
  DEACTIVATED: "bg-slate-800 text-slate-400",
};

const STATUSES: ObserverStatus[] = ["PENDING","ACTIVE","SUSPENDED","DEACTIVATED"];

const DEFAULT_FORM = {
  fullName: "",
  email: "",
  phone: "",
  status: "PENDING" as ObserverStatus,
  trainingCompleted: false,
  notes: "",
};

const INPUT = "w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">{label}</label>{children}</div>;
}

export default function ObserversAdmin() {
  const [rows, setRows]           = useState<ObserverRow[]>([]);
  const [loading, setLoading]     = useState(true);
  const [modal, setModal]         = useState<"create" | "edit" | "view" | null>(null);
  const [form, setForm]           = useState({ ...DEFAULT_FORM });
  const [editId, setEditId]       = useState<string | null>(null);
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [search, setSearch]       = useState("");
  const [filterStatus, setFilter] = useState("ALL");

  const load = useCallback(() => {
    adminFetch<ObserverRow[]>("/observers").then((x) => { setRows(x ?? []); setLoading(false); });
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate() { setForm({ ...DEFAULT_FORM }); setEditId(null); setError(null); setModal("create"); }

  function openEdit(r: ObserverRow) {
    setForm({
      fullName: r.user.fullName,
      email: r.user.email,
      phone: r.user.phone ?? "",
      status: r.observer.status,
      trainingCompleted: !!r.observer.trainingCompletedAt,
      notes: "",
    });
    setEditId(r.observer.id);
    setError(null);
    setModal("edit");
  }

  async function save() {
    if (!form.fullName.trim() || !form.email.trim()) { setError("Full name and email are required."); return; }
    setSaving(true); setError(null);
    try {
      if (modal === "create") {
        await adminMutate("/observers/register", {
          method: "POST",
          body: JSON.stringify({
            fullName: form.fullName,
            email: form.email,
            phone: form.phone || null,
          }),
        });
      } else {
        await adminMutate(`/observers/${editId}`, {
          method: "PATCH",
          body: JSON.stringify({
            status: form.status,
            trainingCompleted: form.trainingCompleted,
          }),
        });
      }
      setModal(null); load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to save."); }
    finally { setSaving(false); }
  }

  async function changeStatus(id: string, status: ObserverStatus) {
    try {
      await adminMutate(`/observers/${id}`, { method: "PATCH", body: JSON.stringify({ status }) });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update observer status");
    }
  }

  const filtered = rows
    .filter((r) => filterStatus === "ALL" || r.observer.status === filterStatus)
    .filter((r) => !search || r.user.fullName.toLowerCase().includes(search.toLowerCase()) ||
      r.user.email.toLowerCase().includes(search.toLowerCase()) ||
      r.observer.observerCode.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (a.observer.status === "PENDING" ? -1 : b.observer.status === "PENDING" ? 1 : 0));

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Observers</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Register, activate, suspend and assign observers. Personal information is protected.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={openCreate} className="rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors">
            + Register observer
          </button>
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {STATUSES.map((s) => {
          const count = rows.filter((r) => r.observer.status === s).length;
          return (
            <button key={s} onClick={() => setFilter(filterStatus === s ? "ALL" : s)}
              className={`rounded-xl border p-3 text-left transition-colors ${filterStatus === s ? "border-[#155EEF] bg-[#155EEF]/10" : "border-[#1B2C52] bg-[#0B1B3A] hover:border-[#2878FF]/40"}`}>
              <div className="text-xs text-[#4B6490] uppercase tracking-wide font-semibold">{s}</div>
              <div className="text-xl font-bold text-white mt-1">{count}</div>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <input type="search" placeholder="Search observers…" value={search} onChange={(e) => setSearch(e.target.value)}
          className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-56" />
        <select value={filterStatus} onChange={(e) => setFilter(e.target.value)}
          className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white focus:border-[#155EEF] focus:outline-none">
          <option value="ALL">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#1B2C52] text-left">
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Observer</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden sm:table-cell">Code</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Status</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden md:table-cell">Trained</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2C52]">
            {loading ? (
              [...Array(3)].map((_, i) => <tr key={i}><td colSpan={5} className="px-4 py-3"><div className="h-5 rounded bg-[#0E2350] animate-pulse w-48" /></td></tr>)
            ) : filtered.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-[#4B6490]">
                {rows.length === 0 ? "No observers registered yet." : "No observers match your filter."}
              </td></tr>
            ) : filtered.map((r) => (
              <tr key={r.observer.id} className="hover:bg-[#0E2350] transition-colors">
                <td className="px-4 py-3">
                  <div className="font-semibold text-white">{r.user.fullName}</div>
                  <div className="text-xs text-[#4B6490]">{r.user.email}</div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-[#9FB0CE] hidden sm:table-cell">{r.observer.observerCode}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLORS[r.observer.status]}`}>
                    {r.observer.status}
                  </span>
                </td>
                <td className="px-4 py-3 hidden md:table-cell">
                  {r.observer.trainingCompletedAt
                    ? <span className="text-[#12B76A] text-xs font-semibold">✓ Trained</span>
                    : <span className="text-[#4B6490] text-xs">Pending</span>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1">
                    <button onClick={() => openEdit(r)} className="rounded-md px-2 py-1 text-xs text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Edit</button>
                    {r.observer.status !== "ACTIVE" && (
                      <button onClick={() => changeStatus(r.observer.id, "ACTIVE")} className="rounded-md bg-[#12B76A]/15 px-2.5 py-1 text-xs font-semibold text-[#12B76A] hover:bg-[#12B76A]/25 transition-colors">
                        {r.observer.status === "PENDING" ? "Accept" : "Activate"}
                      </button>
                    )}
                    {r.observer.status === "ACTIVE" && (
                      <button onClick={() => changeStatus(r.observer.id, "SUSPENDED")} className="rounded-md px-2 py-1 text-xs text-[#F79009] hover:bg-[#1B2C52] transition-colors">Suspend</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm p-4 overflow-auto">
          <div className="relative w-full max-w-lg rounded-2xl bg-[#0B1B3A] border border-[#1B2C52] shadow-2xl my-8">
            <div className="border-b border-[#1B2C52] px-6 py-4 flex items-center justify-between">
              <h2 className="font-bold text-white">{modal === "create" ? "Register observer" : "Edit observer"}</h2>
              <button onClick={() => setModal(null)} className="rounded-lg p-1.5 text-[#4B6490] hover:text-white hover:bg-[#1B2C52] transition-colors">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {error && <div className="rounded-lg bg-[#F04438]/10 border border-[#F04438]/20 px-4 py-3 text-sm text-[#F04438]">{error}</div>}
              {modal === "create" ? (
                <>
                  <Field label="Full name *">
                    <input value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} placeholder="Observer full name" className={INPUT} />
                  </Field>
                  <Field label="Email *">
                    <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="observer@example.com" className={INPUT} />
                  </Field>
                  <Field label="Phone">
                    <input type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+234…" className={INPUT} />
                  </Field>
                </>
              ) : (
                <>
                  <Field label="Status">
                    <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as ObserverStatus }))} className={INPUT}>
                      {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </Field>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={form.trainingCompleted} onChange={(e) => setForm((f) => ({ ...f, trainingCompleted: e.target.checked }))}
                      className="h-4 w-4 rounded border-[#1B2C52] accent-[#155EEF]" />
                    <span className="text-sm text-[#9FB0CE]">Training completed</span>
                  </label>
                </>
              )}
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex items-center justify-end gap-3">
              <button onClick={() => setModal(null)} className="rounded-lg px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Cancel</button>
              <button onClick={save} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50 transition-colors">
                {saving ? "Saving…" : modal === "create" ? "Register" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
