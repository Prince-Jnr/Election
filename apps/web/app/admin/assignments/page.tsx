"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";

interface ObserverRow { observer: { id: string; observerCode: string; status: string }; user: { fullName: string; email: string } }
interface Election { id: string; name: string; }
interface PollingUnit { id: string; name: string; code: string; }

const INPUT = "w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white focus:border-[#155EEF] focus:outline-none";

export default function AssignmentsAdmin() {
  const [observers, setObservers] = useState<ObserverRow[]>([]);
  const [elections, setElections] = useState<Election[]>([]);
  const [units, setUnits] = useState<PollingUnit[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ observerId: "", electionId: "", pollingUnitId: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([
      adminFetch<ObserverRow[]>("/observers"),
      adminFetch<Election[]>("/elections"),
      adminFetch<PollingUnit[]>("/geography/polling-units"),
    ]).then(([o, e, u]) => {
      setObservers(o ?? []);
      setElections(e ?? []);
      setUnits(u ?? []);
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  async function assign() {
    if (!form.observerId || !form.electionId || !form.pollingUnitId) { setMsg("Select observer, election and polling unit."); return; }
    setSaving(true); setMsg(null);
    try {
      await adminMutate("/observers/assignments", { method: "POST", body: JSON.stringify(form) });
      setModal(false);
      setMsg("Assignment created.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to create assignment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Assignments</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Assign accredited observers to polling units for specific elections.</p>
        </div>
        <button onClick={() => { setMsg(null); setModal(true); }}
          className="rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors">
          + New assignment
        </button>
      </div>

      {msg && <div className="rounded-lg bg-[#12B76A]/10 border border-[#12B76A]/20 px-4 py-3 text-sm text-[#12B76A]">{msg}</div>}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Registered observers</div>
          <div className="mt-2 text-2xl font-bold text-white">{loading ? "—" : observers.length}</div>
        </div>
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Elections</div>
          <div className="mt-2 text-2xl font-bold text-white">{loading ? "—" : elections.length}</div>
        </div>
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Polling units</div>
          <div className="mt-2 text-2xl font-bold text-white">{loading ? "—" : units.length}</div>
        </div>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0B1B3A] border border-[#1B2C52] shadow-2xl">
            <div className="border-b border-[#1B2C52] px-6 py-4 flex items-center justify-between">
              <h2 className="font-bold text-white">Assign observer to polling unit</h2>
              <button onClick={() => setModal(false)} className="text-[#4B6490] hover:text-white">×</button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Observer *</label>
                <select value={form.observerId} onChange={(e) => setForm((f) => ({ ...f, observerId: e.target.value }))} className={INPUT}>
                  <option value="">— Select observer —</option>
                  {observers.map((o) => <option key={o.observer.id} value={o.observer.id}>{o.user.fullName} ({o.observer.observerCode})</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Election *</label>
                <select value={form.electionId} onChange={(e) => setForm((f) => ({ ...f, electionId: e.target.value }))} className={INPUT}>
                  <option value="">— Select election —</option>
                  {elections.map((el) => <option key={el.id} value={el.id}>{el.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Polling unit *</label>
                <select value={form.pollingUnitId} onChange={(e) => setForm((f) => ({ ...f, pollingUnitId: e.target.value }))} className={INPUT}>
                  <option value="">— Select polling unit —</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.code} — {u.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Notes</label>
                <textarea value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} rows={2} className={`${INPUT} resize-none`} />
              </div>
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex justify-end gap-3">
              <button onClick={() => setModal(false)} className="rounded-lg px-4 py-2 text-sm text-[#9FB0CE] hover:text-white">Cancel</button>
              <button onClick={assign} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50">
                {saving ? "Assigning…" : "Create assignment"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
