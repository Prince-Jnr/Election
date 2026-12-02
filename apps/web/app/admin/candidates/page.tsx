"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";
import { FeatureGate } from "@/components/admin/feature-gate";

interface Party { id: string; name: string; abbreviation: string; color: string | null; }

interface Candidate {
  id: string;
  fullName: string;
  party?: { name: string; abbreviation: string };
  status: string;
  incumbentStatus: string | null;
  ballotNumber: number | null;
  biography: string | null;
}

const DEFAULT_FORM = {
  fullName: "",
  partyId: "",
  status: "REGISTERED",
  incumbentStatus: "",
  ballotNumber: "",
  biography: "",
  electionId: "",
  contestId: "",
};

export default function CandidatesAdmin() {
  return (
    <FeatureGate feature="candidates" title="Candidates">
      <CandidatesAdminContent />
    </FeatureGate>
  );
}

function CandidatesAdminContent() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [parties, setParties]       = useState<Party[]>([]);
  const [loading, setLoading]       = useState(true);
  const [modal, setModal]           = useState<"create" | "edit" | null>(null);
  const [form, setForm]             = useState({ ...DEFAULT_FORM });
  const [editId, setEditId]         = useState<string | null>(null);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState<string | null>(null);
  const [search, setSearch]         = useState("");

  const load = useCallback(() => {
    Promise.all([
      adminFetch<Candidate[]>("/elections/candidates"),
      adminFetch<Party[]>("/elections/parties"),
    ]).then(([c, p]) => {
      setCandidates(c ?? []);
      setParties(p ?? []);
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate() {
    setForm({ ...DEFAULT_FORM });
    setEditId(null);
    setError(null);
    setModal("create");
  }

  function openEdit(c: Candidate) {
    setForm({
      fullName: c.fullName,
      partyId: "",
      status: c.status,
      incumbentStatus: c.incumbentStatus ?? "",
      ballotNumber: c.ballotNumber?.toString() ?? "",
      biography: c.biography ?? "",
      electionId: "",
      contestId: "",
    });
    setEditId(c.id);
    setError(null);
    setModal("edit");
  }

  async function save() {
    if (!form.fullName.trim()) { setError("Full name is required."); return; }
    setSaving(true); setError(null);
    const payload = {
      fullName:       form.fullName,
      partyId:        form.partyId   || null,
      status:         form.status,
      incumbentStatus:form.incumbentStatus || null,
      ballotNumber:   form.ballotNumber ? parseInt(form.ballotNumber) : null,
      biography:      form.biography || null,
    };
    try {
      if (modal === "create") {
        await adminMutate("/elections/candidates", { method: "POST", body: JSON.stringify(payload) });
      } else {
        await adminMutate(`/elections/candidates/${editId}`, { method: "PATCH", body: JSON.stringify(payload) });
      }
      setModal(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function del(id: string, name: string) {
    if (!confirm(`Remove candidate "${name}"? This cannot be undone.`)) return;
    try {
      await adminMutate(`/elections/candidates/${id}`, { method: "DELETE" });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to remove candidate");
    }
  }

  const filtered = candidates.filter((c) =>
    !search || c.fullName.toLowerCase().includes(search.toLowerCase()) ||
    c.party?.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Candidates</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Manage candidate profiles, party affiliation and ballot order.</p>
        </div>
        <button onClick={openCreate} className="rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors">
          + Add candidate
        </button>
      </div>

      <input
        type="search"
        placeholder="Search candidates…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-56"
      />

      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#1B2C52] text-left">
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">#</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Candidate</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden sm:table-cell">Party</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden md:table-cell">Status</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2C52]">
            {loading ? (
              [...Array(3)].map((_, i) => (
                <tr key={i}><td colSpan={5} className="px-4 py-3"><div className="h-5 rounded bg-[#0E2350] animate-pulse w-48" /></td></tr>
              ))
            ) : filtered.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-[#4B6490]">
                {candidates.length === 0 ? "No candidates yet. Add your first candidate." : "No candidates match your search."}
              </td></tr>
            ) : filtered.map((c) => (
              <tr key={c.id} className="hover:bg-[#0E2350] transition-colors">
                <td className="px-4 py-3 text-[#4B6490] text-xs tabular-nums">{c.ballotNumber ?? "—"}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-white">{c.fullName}</div>
                  {c.incumbentStatus && <div className="text-xs text-[#22C7E8]">{c.incumbentStatus}</div>}
                </td>
                <td className="px-4 py-3 hidden sm:table-cell">
                  {c.party ? <span className="text-[#9FB0CE]">{c.party.abbreviation}</span> : <span className="text-[#4B6490]">—</span>}
                </td>
                <td className="px-4 py-3 hidden md:table-cell">
                  <span className="inline-flex rounded-full bg-[#1B2C52] px-2.5 py-0.5 text-xs font-medium text-[#9FB0CE]">{c.status}</span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button onClick={() => openEdit(c)} className="rounded-md px-2.5 py-1 text-xs font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Edit</button>
                    <button onClick={() => del(c.id, c.fullName)} className="rounded-md px-2.5 py-1 text-xs font-medium text-[#4B6490] hover:text-[#F04438] hover:bg-[#1B2C52] transition-colors">Remove</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm p-4 overflow-auto">
          <div className="relative w-full max-w-lg rounded-2xl bg-[#0B1B3A] border border-[#1B2C52] shadow-2xl my-8">
            <div className="border-b border-[#1B2C52] px-6 py-4 flex items-center justify-between">
              <h2 className="font-bold text-white">{modal === "create" ? "Add candidate" : "Edit candidate"}</h2>
              <button onClick={() => setModal(null)} className="rounded-lg p-1.5 text-[#4B6490] hover:text-white hover:bg-[#1B2C52] transition-colors">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {error && <div className="rounded-lg bg-[#F04438]/10 border border-[#F04438]/20 px-4 py-3 text-sm text-[#F04438]">{error}</div>}

              <Field label="Full name *">
                <input value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                  placeholder="e.g. Bola Ahmed Tinubu"
                  className={INPUT} />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Party">
                  <select value={form.partyId} onChange={(e) => setForm((f) => ({ ...f, partyId: e.target.value }))} className={INPUT}>
                    <option value="">— None —</option>
                    {parties.map((p) => <option key={p.id} value={p.id}>{p.abbreviation} — {p.name}</option>)}
                  </select>
                </Field>
                <Field label="Ballot number">
                  <input type="number" min="1" value={form.ballotNumber} onChange={(e) => setForm((f) => ({ ...f, ballotNumber: e.target.value }))}
                    placeholder="1"
                    className={INPUT} />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Status">
                  <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))} className={INPUT}>
                    {["REGISTERED","CLEARED","DISQUALIFIED","WITHDRAWN","SUBSTITUTED"].map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Field>
                <Field label="Incumbent status">
                  <input value={form.incumbentStatus} onChange={(e) => setForm((f) => ({ ...f, incumbentStatus: e.target.value }))}
                    placeholder="e.g. Incumbent President"
                    className={INPUT} />
                </Field>
              </div>

              <Field label="Biography">
                <textarea value={form.biography} onChange={(e) => setForm((f) => ({ ...f, biography: e.target.value }))}
                  rows={3} placeholder="Optional biography…"
                  className={`${INPUT} resize-none`} />
              </Field>
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex items-center justify-end gap-3">
              <button onClick={() => setModal(null)} className="rounded-lg px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Cancel</button>
              <button onClick={save} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50 transition-colors">
                {saving ? "Saving…" : modal === "create" ? "Add candidate" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">{label}</label>
      {children}
    </div>
  );
}

const INPUT = "w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none";
