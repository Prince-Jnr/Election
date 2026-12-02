"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";
import { FeatureGate } from "@/components/admin/feature-gate";

type GeoLevel = "state" | "lga" | "ward" | "polling_unit";

interface GeoItem {
  id: string;
  code: string;
  name: string;
  slug: string;
  parentId?: string | null;
  lat?: number | null;
  lng?: number | null;
  registeredVoters?: number | null;
}

const INPUT = "w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div><label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">{label}</label>{children}</div>;
}

const LEVELS: { key: GeoLevel; label: string; plural: string; endpoint: string }[] = [
  { key: "state",        label: "State",        plural: "States",        endpoint: "/geography/states" },
  { key: "lga",          label: "LGA",          plural: "LGAs",          endpoint: "/geography/lgas" },
  { key: "ward",         label: "Ward",         plural: "Wards",         endpoint: "/geography/wards" },
  { key: "polling_unit", label: "Polling Unit",  plural: "Polling Units", endpoint: "/geography/polling-units" },
];

export default function GeographyAdmin() {
  return (
    <FeatureGate feature="geography" title="Geography">
      <GeographyAdminContent />
    </FeatureGate>
  );
}

function GeographyAdminContent() {
  const [level, setLevel] = useState<GeoLevel>("state");
  const [items, setItems] = useState<GeoItem[]>([]);
  const [parents, setParents] = useState<GeoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modal, setModal]   = useState<"create" | "edit" | "import" | null>(null);
  const [form, setForm]     = useState({ name: "", code: "", parentId: "", lat: "", lng: "", registeredVoters: "" });
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState<string | null>(null);
  const [importResult, setImportResult] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const cfg = LEVELS.find((l) => l.key === level)!;

  const parentCfg = level === "lga" ? LEVELS[0] :
                    level === "ward" ? LEVELS[1] :
                    level === "polling_unit" ? LEVELS[2] : null;

  const load = useCallback(() => {
    const reqs = [adminFetch<GeoItem[]>(cfg.endpoint)];
    if (parentCfg) reqs.push(adminFetch<GeoItem[]>(parentCfg.endpoint));
    Promise.all(reqs).then(([main, par]) => {
      setItems(main ?? []);
      setParents(par ?? []);
      setLoading(false);
    });
  }, [cfg.endpoint, parentCfg]);

  useEffect(() => { load(); }, [load]);

  function openCreate() {
    setForm({ name: "", code: "", parentId: "", lat: "", lng: "", registeredVoters: "" });
    setEditId(null); setError(null); setModal("create");
  }
  function openEdit(item: GeoItem) {
    setForm({
      name: item.name,
      code: item.code,
      parentId: item.parentId ?? "",
      lat: item.lat?.toString() ?? "",
      lng: item.lng?.toString() ?? "",
      registeredVoters: item.registeredVoters?.toString() ?? "",
    });
    setEditId(item.id); setError(null); setModal("edit");
  }

  async function save() {
    if (!form.name.trim() || !form.code.trim()) { setError("Name and code are required."); return; }
    setSaving(true); setError(null);
    const payload: Record<string, unknown> = {
      name: form.name,
      code: form.code,
      lat: form.lat ? parseFloat(form.lat) : null,
      lng: form.lng ? parseFloat(form.lng) : null,
    };
    if (parentCfg) payload.parentId = form.parentId || null;
    if (level === "polling_unit") payload.registeredVoters = form.registeredVoters ? parseInt(form.registeredVoters) : null;
    try {
      if (modal === "create") {
        await adminMutate(cfg.endpoint, { method: "POST", body: JSON.stringify(payload) });
      } else {
        await adminMutate(`${cfg.endpoint}/${editId}`, { method: "PATCH", body: JSON.stringify(payload) });
      }
      setModal(null); load();
    } catch (err) { setError(err instanceof Error ? err.message : "Failed to save."); }
    finally { setSaving(false); }
  }

  async function del(id: string, name: string) {
    if (!confirm(`Remove "${name}"? Child records may also be affected.`)) return;
    try {
      await adminMutate(`${cfg.endpoint}/${id}`, { method: "DELETE" });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete record");
    }
  }

  async function handleImport() {
    const file = fileRef.current?.files?.[0];
    if (!file) { setError("Select a CSV file first."); return; }
    setSaving(true); setError(null); setImportResult(null);
    try {
      const text = await file.text();
      const res = await adminMutate<{ imported: number; errors: string[] }>(
        `${cfg.endpoint}/import`,
        { method: "POST", body: JSON.stringify({ csv: text }) }
      );
      setImportResult(`✓ Imported ${res.imported} records.${res.errors?.length ? ` Errors: ${res.errors.slice(0,3).join("; ")}` : ""}`);
      load();
    } catch (err) { setError(err instanceof Error ? err.message : "Import failed."); }
    finally { setSaving(false); }
  }

  const filtered = items.filter((it) =>
    !search || it.name.toLowerCase().includes(search.toLowerCase()) || it.code.toLowerCase().includes(search.toLowerCase())
  );
  const parentMap = Object.fromEntries(parents.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Geography</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Country → State → LGA → Ward → Polling Unit. Upload your own authoritative data via CSV.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => { setImportResult(null); setError(null); setModal("import"); }}
            className="rounded-lg border border-[#1B2C52] px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:border-[#2878FF] transition-colors">
            Import CSV
          </button>
          <button onClick={openCreate}
            className="rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors">
            + Add {cfg.label}
          </button>
        </div>
      </div>

      {/* Level tabs */}
      <div className="flex gap-1 rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-1 w-fit">
        {LEVELS.map((l) => (
          <button
            key={l.key}
            onClick={() => setLevel(l.key)}
            className={`rounded-lg px-4 py-1.5 text-sm font-medium transition-colors ${
              level === l.key ? "bg-[#155EEF] text-white" : "text-[#4B6490] hover:text-white"
            }`}
          >
            {l.plural}
          </button>
        ))}
      </div>

      {/* Search + count */}
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" placeholder={`Search ${cfg.plural.toLowerCase()}…`} value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-56" />
        <span className="text-xs text-[#4B6490]">{filtered.length.toLocaleString()} {cfg.plural.toLowerCase()}</span>
      </div>

      {/* Table */}
      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#1B2C52] text-left">
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Name</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Code</th>
              {parentCfg && <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden md:table-cell">{parentCfg.label}</th>}
              {level === "polling_unit" && <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden lg:table-cell">Registered voters</th>}
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490] hidden sm:table-cell">Coordinates</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2C52]">
            {loading ? (
              [...Array(5)].map((_, i) => <tr key={i}><td colSpan={6} className="px-4 py-3"><div className="h-5 rounded bg-[#0E2350] animate-pulse w-48" /></td></tr>)
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-[#4B6490]">
                {items.length === 0
                  ? `No ${cfg.plural.toLowerCase()} added yet. Add manually or import via CSV.`
                  : `No ${cfg.plural.toLowerCase()} match your search.`}
              </td></tr>
            ) : filtered.slice(0, 200).map((item) => (
              <tr key={item.id} className="hover:bg-[#0E2350] transition-colors">
                <td className="px-4 py-2.5 font-medium text-white">{item.name}</td>
                <td className="px-4 py-2.5 font-mono text-xs text-[#9FB0CE]">{item.code}</td>
                {parentCfg && <td className="px-4 py-2.5 text-[#9FB0CE] hidden md:table-cell text-xs">{item.parentId ? (parentMap[item.parentId] ?? "—") : "—"}</td>}
                {level === "polling_unit" && <td className="px-4 py-2.5 text-[#9FB0CE] hidden lg:table-cell tabular-nums">{item.registeredVoters?.toLocaleString("en-NG") ?? "—"}</td>}
                <td className="px-4 py-2.5 text-xs text-[#4B6490] hidden sm:table-cell">
                  {item.lat && item.lng ? `${item.lat.toFixed(4)}, ${item.lng.toFixed(4)}` : "—"}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(item)} className="rounded-md px-2 py-1 text-xs text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Edit</button>
                    <button onClick={() => del(item.id, item.name)} className="rounded-md px-2 py-1 text-xs text-[#4B6490] hover:text-[#F04438] hover:bg-[#1B2C52] transition-colors">×</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length > 200 && (
          <div className="border-t border-[#1B2C52] px-4 py-3 text-xs text-[#4B6490]">
            Showing first 200 of {filtered.length.toLocaleString()} results. Use search to narrow down.
          </div>
        )}
      </div>

      {/* Create/Edit modal */}
      {(modal === "create" || modal === "edit") && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm p-4 overflow-auto">
          <div className="relative w-full max-w-md rounded-2xl bg-[#0B1B3A] border border-[#1B2C52] shadow-2xl my-8">
            <div className="border-b border-[#1B2C52] px-6 py-4 flex items-center justify-between">
              <h2 className="font-bold text-white">{modal === "create" ? `Add ${cfg.label}` : `Edit ${cfg.label}`}</h2>
              <button onClick={() => setModal(null)} className="rounded-lg p-1.5 text-[#4B6490] hover:text-white hover:bg-[#1B2C52] transition-colors">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {error && <div className="rounded-lg bg-[#F04438]/10 border border-[#F04438]/20 px-4 py-3 text-sm text-[#F04438]">{error}</div>}
              <div className="grid grid-cols-2 gap-4">
                <Field label="Name *"><input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={`${cfg.label} name`} className={INPUT} /></Field>
                <Field label="Code *"><input value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} placeholder="e.g. LA" className={INPUT} /></Field>
              </div>
              {parentCfg && parents.length > 0 && (
                <Field label={`Parent ${parentCfg.label}`}>
                  <select value={form.parentId} onChange={(e) => setForm((f) => ({ ...f, parentId: e.target.value }))} className={INPUT}>
                    <option value="">— Select {parentCfg.label} —</option>
                    {parents.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </Field>
              )}
              <div className="grid grid-cols-2 gap-4">
                <Field label="Latitude"><input type="number" step="any" value={form.lat} onChange={(e) => setForm((f) => ({ ...f, lat: e.target.value }))} placeholder="6.5244" className={INPUT} /></Field>
                <Field label="Longitude"><input type="number" step="any" value={form.lng} onChange={(e) => setForm((f) => ({ ...f, lng: e.target.value }))} placeholder="3.3792" className={INPUT} /></Field>
              </div>
              {level === "polling_unit" && (
                <Field label="Registered voters">
                  <input type="number" value={form.registeredVoters} onChange={(e) => setForm((f) => ({ ...f, registeredVoters: e.target.value }))} placeholder="0" className={INPUT} />
                </Field>
              )}
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex items-center justify-end gap-3">
              <button onClick={() => setModal(null)} className="rounded-lg px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Cancel</button>
              <button onClick={save} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50 transition-colors">
                {saving ? "Saving…" : modal === "create" ? `Add ${cfg.label}` : "Save changes"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Import modal */}
      {modal === "import" && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm p-4 overflow-auto">
          <div className="relative w-full max-w-lg rounded-2xl bg-[#0B1B3A] border border-[#1B2C52] shadow-2xl my-8">
            <div className="border-b border-[#1B2C52] px-6 py-4 flex items-center justify-between">
              <h2 className="font-bold text-white">Import {cfg.plural} from CSV</h2>
              <button onClick={() => setModal(null)} className="rounded-lg p-1.5 text-[#4B6490] hover:text-white hover:bg-[#1B2C52] transition-colors">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {error && <div className="rounded-lg bg-[#F04438]/10 border border-[#F04438]/20 px-4 py-3 text-sm text-[#F04438]">{error}</div>}
              {importResult && <div className="rounded-lg bg-[#12B76A]/10 border border-[#12B76A]/20 px-4 py-3 text-sm text-[#12B76A]">{importResult}</div>}

              <div className="rounded-xl border border-dashed border-[#1B2C52] bg-[#091C42] p-6 text-center">
                <svg className="mx-auto h-10 w-10 text-[#4B6490] mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                </svg>
                <p className="text-sm text-[#9FB0CE] mb-3">Select a CSV file to import</p>
                <input type="file" accept=".csv" ref={fileRef} className="hidden" />
                <button onClick={() => fileRef.current?.click()}
                  className="rounded-lg border border-[#1B2C52] px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:border-[#2878FF] transition-colors">
                  Choose CSV file
                </button>
              </div>

              <div className="rounded-lg bg-[#091C42] border border-[#1B2C52] px-4 py-3">
                <div className="text-xs font-semibold text-[#4B6490] uppercase tracking-wide mb-2">Expected columns</div>
                <div className="font-mono text-xs text-[#9FB0CE]">
                  {level === "state"        && "code, name, lat, lng"}
                  {level === "lga"          && "code, name, state_code, lat, lng"}
                  {level === "ward"         && "code, name, lga_code, lat, lng"}
                  {level === "polling_unit" && "code, name, ward_code, registered_voters, lat, lng"}
                </div>
                <p className="mt-2 text-xs text-[#4B6490]">First row must be a header. Existing records with the same code will be updated.</p>
              </div>
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex items-center justify-end gap-3">
              <button onClick={() => setModal(null)} className="rounded-lg px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors">Close</button>
              <button onClick={handleImport} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50 transition-colors">
                {saving ? "Importing…" : "Import"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
