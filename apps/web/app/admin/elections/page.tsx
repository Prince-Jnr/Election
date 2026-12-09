"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type ElectionStatus = "DRAFT" | "PREPARATION" | "SCHEDULED" | "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED";
type ElectionType = "PRESIDENTIAL" | "GUBERNATORIAL" | "SENATORIAL" | "HOUSE_OF_REPS" | "STATE_ASSEMBLY" | "LOCAL_GOVERNMENT" | "BY_ELECTION" | "REFERENDUM";

interface Election {
  id: string;
  name: string;
  slug: string;
  type: ElectionType;
  status: ElectionStatus;
  isPublished: boolean;
  electionDate: string | null;
  description: string | null;
  createdAt: string;
}

const STATUS_COLORS: Record<ElectionStatus, string> = {
  DRAFT:       "bg-slate-700 text-slate-200",
  PREPARATION: "bg-blue-900 text-blue-200",
  SCHEDULED:   "bg-purple-900 text-purple-200",
  ACTIVE:      "bg-green-900 text-green-200",
  PAUSED:      "bg-yellow-900 text-yellow-200",
  COMPLETED:   "bg-indigo-900 text-indigo-200",
  ARCHIVED:    "bg-slate-800 text-slate-400",
};

const ELECTION_TYPES: ElectionType[] = [
  "PRESIDENTIAL","GUBERNATORIAL","SENATORIAL","HOUSE_OF_REPS","STATE_ASSEMBLY","LOCAL_GOVERNMENT","BY_ELECTION","REFERENDUM",
];
const STATUSES: ElectionStatus[] = [
  "DRAFT","PREPARATION","SCHEDULED","ACTIVE","PAUSED","COMPLETED","ARCHIVED",
];

const DEFAULT_FORM = {
  name: "",
  type: "PRESIDENTIAL" as ElectionType,
  status: "ACTIVE" as ElectionStatus,
  isPublished: true,
  electionDate: "",
  description: "",
};

export default function ElectionsAdmin() {
  const [rows, setRows]       = useState<Election[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal]     = useState<"create" | "edit" | null>(null);
  const [form, setForm]       = useState({ ...DEFAULT_FORM });
  const [editId, setEditId]   = useState<string | null>(null);
  const [saving, setSaving]   = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [canDelete, setCanDelete] = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [search, setSearch]   = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");

  const load = useCallback(() => {
    Promise.all([
      adminFetch<Election[]>("/elections"),
      adminFetch<{ permissions?: string[] }>("/auth/me"),
    ]).then(([elections, user]) => {
      setRows(elections ?? []);
      setCanDelete(user?.permissions?.includes("elections:delete") ?? false);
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

  function openEdit(e: Election) {
    setForm({
      name: e.name,
      type: e.type,
      status: e.status,
      isPublished: e.isPublished,
      electionDate: e.electionDate ? e.electionDate.slice(0, 10) : "",
      description: e.description ?? "",
    });
    setEditId(e.id);
    setError(null);
    setModal("edit");
  }

  async function save() {
    if (!form.name.trim()) { setError("Election name is required."); return; }
    setSaving(true); setError(null);
    const payload = {
      name:         form.name,
      type:         form.type,
      status:       form.status,
      isPublished:  form.isPublished,
      electionDate: form.electionDate ? new Date(form.electionDate).toISOString() : null,
      description:  form.description || null,
    };
    try {
      if (modal === "create") {
        await adminMutate("/elections", { method: "POST", body: JSON.stringify(payload) });
      } else {
        await adminMutate(`/elections/${editId}`, { method: "PATCH", body: JSON.stringify(payload) });
      }
      setModal(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  async function activateAndPublish(e: Election) {
    try {
      await adminMutate(`/elections/${e.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "ACTIVE", isPublished: true }),
      });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to activate election");
    }
  }

  async function togglePublish(e: Election) {
    try {
      await adminMutate(`/elections/${e.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isPublished: !e.isPublished }),
      });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update publish status");
    }
  }

  async function archive(id: string) {
    if (!confirm("Archive this election? It will be hidden from public listings.")) return;
    try {
      await adminMutate(`/elections/${id}`, { method: "PATCH", body: JSON.stringify({ status: "ARCHIVED", isPublished: false }) });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to archive election");
    }
  }

  async function deleteElection(election: Election) {
    const publishedNote = election.isPublished ? " It will also be removed from the public portal." : "";
    const confirmed = confirm(
      `Permanently delete "${election.name}"? This will also delete its contests, submissions, observations, assignments, incidents, and status history. This cannot be undone.${publishedNote}`,
    );
    if (!confirmed) return;

    setDeletingId(election.id);
    try {
      await adminMutate(`/elections/${election.id}`, { method: "DELETE" });
      setRows((current) => current.filter((row) => row.id !== election.id));
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete election");
    } finally {
      setDeletingId(null);
    }
  }

  const filtered = rows
    .filter((r) => filterStatus === "ALL" || r.status === filterStatus)
    .filter((r) => !search || r.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Elections</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Create and manage elections. Set status to ACTIVE and enable Publish to make an election live on the public portal.</p>
        </div>
        <button onClick={openCreate} className="rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors">
          + New election
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          placeholder="Search elections…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-56"
        />
        <Select
          value={filterStatus}
          onValueChange={(value) => {
            if (value !== null) setFilterStatus(value);
          }}
        >
          <SelectTrigger className="h-auto min-w-36 border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-white hover:bg-[#0E2350] focus-visible:border-[#155EEF] focus-visible:ring-[#155EEF]/50 dark:bg-[#0B1B3A] [&_svg]:text-[#9FB0CE]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border border-[#1B2C52] bg-[#0B1B3A] text-white">
            <SelectItem value="ALL" className="focus:bg-[#0E2350] focus:text-white data-[highlighted]:bg-[#0E2350] data-[highlighted]:text-white">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s} className="focus:bg-[#0E2350] focus:text-white data-[highlighted]:bg-[#0E2350] data-[highlighted]:text-white">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#1B2C52] text-left">
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Election</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden sm:table-cell">Type</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Status</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Public</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden md:table-cell">Date</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2C52]">
            {loading ? (
              [...Array(3)].map((_, i) => (
                <tr key={i}><td colSpan={6} className="px-4 py-3"><div className="h-5 rounded bg-[#0E2350] animate-pulse w-48" /></td></tr>
              ))
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-[#4B6490]">
                  {rows.length === 0 ? "No elections yet. Create your first election to get started." : "No elections match your filter."}
                </td>
              </tr>
            ) : filtered.map((e) => (
              <tr key={e.id} className="hover:bg-[#0E2350] transition-colors">
                <td className="px-4 py-3">
                  <div className="font-semibold text-white">{e.name}</div>
                  <div className="text-xs text-[#4B6490] font-mono">{e.slug}</div>
                </td>
                <td className="px-4 py-3 text-[#9FB0CE] hidden sm:table-cell">{e.type.replace(/_/g, " ")}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLORS[e.status]}`}>
                    {e.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button onClick={() => togglePublish(e)} className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${e.isPublished ? "bg-[#12B76A]/20 text-[#12B76A]" : "bg-slate-800 text-slate-400"}`}>
                    {e.isPublished ? "Published" : "Hidden"}
                  </button>
                </td>
                <td className="px-4 py-3 text-[#9FB0CE] hidden md:table-cell">
                  {e.electionDate ? new Date(e.electionDate).toLocaleDateString("en-NG") : "—"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(e.status !== "ACTIVE" || !e.isPublished) && e.status !== "ARCHIVED" && (
                      <button onClick={() => activateAndPublish(e)} className="rounded-md bg-[#12B76A]/15 px-2.5 py-1 text-xs font-semibold text-[#12B76A] hover:bg-[#12B76A]/25 transition-colors">
                        Activate &amp; Publish
                      </button>
                    )}
                    <button onClick={() => openEdit(e)} className="rounded-md px-2.5 py-1 text-xs font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Edit</button>
                    {e.status !== "ARCHIVED" && (
                      <button onClick={() => archive(e.id)} className="rounded-md px-2.5 py-1 text-xs font-medium text-[#4B6490] hover:text-[#F04438] hover:bg-[#1B2C52] transition-colors">Archive</button>
                    )}
                    {canDelete && (
                      <button
                        onClick={() => deleteElection(e)}
                        disabled={deletingId === e.id}
                        className="rounded-md px-2.5 py-1 text-xs font-medium text-[#F04438] hover:bg-[#F04438]/10 disabled:opacity-50 transition-colors"
                      >
                        {deletingId === e.id ? "Deleting…" : "Delete"}
                      </button>
                    )}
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
              <h2 className="font-bold text-white">{modal === "create" ? "Create election" : "Edit election"}</h2>
              <button onClick={() => setModal(null)} className="rounded-lg p-1.5 text-[#4B6490] hover:text-white hover:bg-[#1B2C52] transition-colors">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {error && <div className="rounded-lg bg-[#F04438]/10 border border-[#F04438]/20 px-4 py-3 text-sm text-[#F04438]">{error}</div>}

              <Field label="Election name *">
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="e.g. 2027 Presidential Election"
                  className="w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none"
                />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Type">
                  <Select
                    value={form.type}
                    onValueChange={(value) => {
                      if (value !== null) setForm((f) => ({ ...f, type: value as ElectionType }));
                    }}
                  >
                    <SelectTrigger className="h-auto w-full border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-white hover:bg-[#0B1B3A] focus-visible:border-[#155EEF] focus-visible:ring-[#155EEF]/50 dark:bg-[#091C42] [&_svg]:text-[#9FB0CE]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border border-[#1B2C52] bg-[#0B1B3A] text-white">
                      {ELECTION_TYPES.map((t) => (
                        <SelectItem key={t} value={t} className="focus:bg-[#0E2350] focus:text-white data-[highlighted]:bg-[#0E2350] data-[highlighted]:text-white">
                          {t.replace(/_/g, " ")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Status">
                  <Select
                    value={form.status}
                    onValueChange={(value) => {
                      if (value === null) return;
                      const next = value as ElectionStatus;
                      setForm((f) => ({ ...f, status: next, isPublished: next === "ACTIVE" ? true : f.isPublished }));
                    }}
                  >
                    <SelectTrigger className="h-auto w-full border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-white hover:bg-[#0B1B3A] focus-visible:border-[#155EEF] focus-visible:ring-[#155EEF]/50 dark:bg-[#091C42] [&_svg]:text-[#9FB0CE]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="border border-[#1B2C52] bg-[#0B1B3A] text-white">
                      {STATUSES.map((s) => (
                        <SelectItem key={s} value={s} className="focus:bg-[#0E2350] focus:text-white data-[highlighted]:bg-[#0E2350] data-[highlighted]:text-white">
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field label="Election date">
                <input type="date" value={form.electionDate} onChange={(e) => setForm((f) => ({ ...f, electionDate: e.target.value }))}
                  className="w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white focus:border-[#155EEF] focus:outline-none" />
              </Field>

              <label className="flex items-center gap-3 cursor-pointer rounded-lg border border-[#1B2C52] bg-[#091C42] p-3">
                <input
                  type="checkbox"
                  checked={form.isPublished}
                  onChange={(e) => setForm((f) => ({ ...f, isPublished: e.target.checked }))}
                  className="h-4 w-4 rounded accent-[#155EEF]"
                />
                <div>
                  <div className="text-sm font-medium text-white">Publish to public portal</div>
                  <div className="text-xs text-[#4B6490]">Visible on the homepage and public election directory</div>
                </div>
              </label>

              <Field label="Description">
                <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  rows={3} placeholder="Optional description…"
                  className="w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none resize-none" />
              </Field>
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex items-center justify-end gap-3">
              <button onClick={() => setModal(null)} className="rounded-lg px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Cancel</button>
              <button onClick={save} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50 transition-colors">
                {saving ? "Saving…" : modal === "create" ? "Create election" : "Save changes"}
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
