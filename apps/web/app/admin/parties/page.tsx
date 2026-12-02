"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";
import { FeatureGate } from "@/components/admin/feature-gate";

interface Party {
  id: string;
  name: string;
  abbreviation: string;
  color: string | null;
  logoUrl: string | null;
  description: string | null;
  foundedYear: number | null;
  headOffice: string | null;
  website: string | null;
  createdAt: string;
}

const DEFAULT_FORM = {
  name: "",
  abbreviation: "",
  color: "#155EEF",
  description: "",
  foundedYear: "",
  headOffice: "",
  website: "",
};

const INPUT = "w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">{label}</label>
      {children}
    </div>
  );
}

export default function PartiesAdmin() {
  return (
    <FeatureGate feature="parties" title="Parties">
      <PartiesAdminContent />
    </FeatureGate>
  );
}

function PartiesAdminContent() {
  const [rows, setRows]       = useState<Party[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal]     = useState<"create" | "edit" | null>(null);
  const [form, setForm]       = useState({ ...DEFAULT_FORM });
  const [editId, setEditId]   = useState<string | null>(null);
  const [saving, setSaving]   = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [search, setSearch]   = useState("");

  const load = useCallback(() => {
    adminFetch<Party[]>("/elections/parties").then((x) => { setRows(x ?? []); setLoading(false); });
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate() { setForm({ ...DEFAULT_FORM }); setEditId(null); setError(null); setModal("create"); }

  function openEdit(p: Party) {
    setForm({
      name: p.name,
      abbreviation: p.abbreviation,
      color: p.color ?? "#155EEF",
      description: p.description ?? "",
      foundedYear: p.foundedYear?.toString() ?? "",
      headOffice: p.headOffice ?? "",
      website: p.website ?? "",
    });
    setEditId(p.id);
    setError(null);
    setModal("edit");
  }

  async function save() {
    if (!form.name.trim() || !form.abbreviation.trim()) { setError("Name and abbreviation are required."); return; }
    setSaving(true); setError(null);
    const payload = {
      name: form.name,
      abbreviation: form.abbreviation.toUpperCase(),
      color: form.color || null,
      description: form.description || null,
      foundedYear: form.foundedYear ? parseInt(form.foundedYear) : null,
      headOffice: form.headOffice || null,
      website: form.website || null,
    };
    try {
      if (modal === "create") {
        await adminMutate("/elections/parties", { method: "POST", body: JSON.stringify(payload) });
      } else {
        await adminMutate(`/elections/parties/${editId}`, { method: "PATCH", body: JSON.stringify(payload) });
      }
      setModal(null); load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to save."); }
    finally { setSaving(false); }
  }

  async function del(id: string, name: string) {
    if (!confirm(`Remove "${name}"?`)) return;
    try {
      await adminMutate(`/elections/parties/${id}`, { method: "DELETE" });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete party");
    }
  }

  const filtered = rows.filter((r) => !search || r.name.toLowerCase().includes(search.toLowerCase()) || r.abbreviation.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Parties</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Manage political parties, logos and profiles.</p>
        </div>
        <button onClick={openCreate} className="rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors">
          + Add party
        </button>
      </div>

      <input type="search" placeholder="Search parties…" value={search} onChange={(e) => setSearch(e.target.value)}
        className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-56" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          [...Array(3)].map((_, i) => <div key={i} className="h-32 rounded-xl bg-[#0B1B3A] border border-[#1B2C52] animate-pulse" />)
        ) : filtered.length === 0 ? (
          <div className="sm:col-span-2 lg:col-span-3 rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-10 text-center text-sm text-[#4B6490]">
            {rows.length === 0 ? "No parties yet. Add political parties to get started." : "No parties match your search."}
          </div>
        ) : filtered.map((p) => (
          <div key={p.id} className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-4 hover:border-[#2878FF]/40 transition-colors">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl flex items-center justify-center font-bold text-white text-xs" style={{ background: p.color ?? "#155EEF" }}>
                  {p.abbreviation.slice(0, 3)}
                </div>
                <div>
                  <div className="font-semibold text-white">{p.abbreviation}</div>
                  <div className="text-xs text-[#4B6490] leading-tight">{p.name}</div>
                </div>
              </div>
              <div className="flex gap-1 shrink-0">
                <button onClick={() => openEdit(p)} className="rounded-md p-1.5 text-[#4B6490] hover:text-white hover:bg-[#1B2C52] transition-colors text-xs">Edit</button>
                <button onClick={() => del(p.id, p.name)} className="rounded-md p-1.5 text-[#4B6490] hover:text-[#F04438] hover:bg-[#1B2C52] transition-colors text-xs">×</button>
              </div>
            </div>
            {p.description && <p className="mt-3 text-xs text-[#4B6490] leading-relaxed line-clamp-2">{p.description}</p>}
            <div className="mt-3 flex flex-wrap gap-2 text-xs text-[#4B6490]">
              {p.foundedYear && <span>Est. {p.foundedYear}</span>}
              {p.website && <a href={p.website} target="_blank" rel="noreferrer" className="text-[#22C7E8] hover:underline">Website ↗</a>}
            </div>
          </div>
        ))}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm p-4 overflow-auto">
          <div className="relative w-full max-w-lg rounded-2xl bg-[#0B1B3A] border border-[#1B2C52] shadow-2xl my-8">
            <div className="border-b border-[#1B2C52] px-6 py-4 flex items-center justify-between">
              <h2 className="font-bold text-white">{modal === "create" ? "Add party" : "Edit party"}</h2>
              <button onClick={() => setModal(null)} className="rounded-lg p-1.5 text-[#4B6490] hover:text-white hover:bg-[#1B2C52] transition-colors">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {error && <div className="rounded-lg bg-[#F04438]/10 border border-[#F04438]/20 px-4 py-3 text-sm text-[#F04438]">{error}</div>}
              <div className="grid grid-cols-2 gap-4">
                <Field label="Party name *">
                  <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="All Progressives Congress" className={INPUT} />
                </Field>
                <Field label="Abbreviation *">
                  <input value={form.abbreviation} onChange={(e) => setForm((f) => ({ ...f, abbreviation: e.target.value }))}
                    placeholder="APC" className={INPUT} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Party colour">
                  <div className="flex gap-2">
                    <input type="color" value={form.color} onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                      className="h-10 w-12 rounded-lg border border-[#1B2C52] bg-[#091C42] cursor-pointer p-0.5" />
                    <input value={form.color} onChange={(e) => setForm((f) => ({ ...f, color: e.target.value }))}
                      placeholder="#155EEF" className={`${INPUT} flex-1`} />
                  </div>
                </Field>
                <Field label="Founded year">
                  <input type="number" value={form.foundedYear} onChange={(e) => setForm((f) => ({ ...f, foundedYear: e.target.value }))}
                    placeholder="2010" className={INPUT} />
                </Field>
              </div>
              <Field label="Head office">
                <input value={form.headOffice} onChange={(e) => setForm((f) => ({ ...f, headOffice: e.target.value }))}
                  placeholder="Abuja, Nigeria" className={INPUT} />
              </Field>
              <Field label="Website">
                <input type="url" value={form.website} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
                  placeholder="https://…" className={INPUT} />
              </Field>
              <Field label="Description">
                <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3} placeholder="Optional description…" className={`${INPUT} resize-none`} />
              </Field>
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex items-center justify-end gap-3">
              <button onClick={() => setModal(null)} className="rounded-lg px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Cancel</button>
              <button onClick={save} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50 transition-colors">
                {saving ? "Saving…" : modal === "create" ? "Add party" : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
