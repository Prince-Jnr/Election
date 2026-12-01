"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";
import { FeatureGate } from "@/components/admin/feature-gate";

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  status: string;
  mfaEnabled: boolean;
  createdAt: string;
  roles: string[];
}
interface RoleRow { id: string; name: string; isSystem: boolean; }

const ROLE_META: Record<string, { label: string; desc: string }> = {
  PLATFORM_OWNER:       { label: "Platform Owner",       desc: "Full control of the entire system" },
  NATIONAL_COORDINATOR: { label: "National Coordinator", desc: "Manage elections, observers, geography & assignments" },
  VERIFICATION_OFFICER: { label: "Verification Officer", desc: "Review, approve, flag & publish submitted results" },
  OBSERVER:             { label: "Observer",             desc: "Field capture, check-in, submit results & incidents" },
  ANALYST:              { label: "Analyst",              desc: "View analytics, reports and export data" },
};

const INPUT = "w-full rounded-lg border border-[#1B2C52] bg-[#091C42] px-3 py-2.5 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none";

export default function TeamAdmin() {
  return (
    <FeatureGate feature="team" title="Team & Roles">
      <TeamAdminContent />
    </FeatureGate>
  );
}

function TeamAdminContent() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [roleModal, setRoleModal] = useState<UserRow | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [createModal, setCreateModal] = useState(false);
  const [newUser, setNewUser] = useState({ fullName: "", email: "", password: "", roles: ["OBSERVER"] as string[] });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    Promise.all([
      adminFetch<UserRow[]>("/admin/users"),
      adminFetch<RoleRow[]>("/admin/roles"),
    ]).then(([u, r]) => {
      setUsers(u ?? []);
      setRoles((r ?? []).slice(0, 5));
      setLoading(false);
    });
  }, []);

  useEffect(() => { load(); }, [load]);

  function toggleRole(list: string[], roleName: string): string[] {
    return list.includes(roleName) ? list.filter((r) => r !== roleName) : [...list, roleName];
  }

  async function saveRoles() {
    if (!roleModal) return;
    if (selectedRoles.length === 0) { setError("Select at least one role."); return; }
    setSaving(true); setError(null);
    try {
      await adminMutate(`/admin/users/${roleModal.id}/roles`, {
        method: "PUT",
        body: JSON.stringify({ roles: selectedRoles }),
      });
      setRoleModal(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update roles.");
    } finally {
      setSaving(false);
    }
  }

  async function createPerson() {
    if (!newUser.fullName.trim() || !newUser.email.trim() || newUser.password.length < 8) {
      setError("Name, valid email, and password (min 8 chars) are required.");
      return;
    }
    if (newUser.roles.length === 0) {
      setError("Allocate at least one role.");
      return;
    }
    setSaving(true); setError(null);
    try {
      await adminMutate<UserRow>("/admin/users", {
        method: "POST",
        body: JSON.stringify(newUser),
      });
      setCreateModal(false);
      setNewUser({ fullName: "", email: "", password: "", roles: ["OBSERVER"] });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create user.");
    } finally {
      setSaving(false);
    }
  }

  async function suspend(id: string, name: string) {
    if (!confirm(`Suspend account "${name}"?`)) return;
    try {
      await adminMutate(`/admin/users/${id}/suspend`, { method: "POST", body: "{}" });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to suspend account");
    }
  }

  async function activate(id: string) {
    try {
      await adminMutate(`/admin/users/${id}/activate`, { method: "POST", body: "{}" });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to accept/activate account");
    }
  }

  async function removeUser(id: string, name: string) {
    if (!confirm(`Permanently remove "${name}"? This cannot be undone.`)) return;
    try {
      await adminMutate(`/admin/users/${id}`, { method: "DELETE" });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to remove user");
    }
  }

  const pendingUsers = users.filter((u) => u.status === "PENDING");
  const filtered = users
    .filter((u) =>
      !search ||
      u.fullName.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.roles.some((r) => r.toLowerCase().includes(search.toLowerCase()))
    )
    .sort((a, b) => (a.status === "PENDING" ? -1 : b.status === "PENDING" ? 1 : 0));

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Team &amp; Roles</h1>
          <p className="mt-1 text-sm text-[#4B6490]">
            Manage team accounts, accept pending observer registrations, and allocate up to 5 core roles per person.
          </p>
        </div>
        <button
          onClick={() => { setError(null); setCreateModal(true); }}
          className="rounded-lg bg-[#155EEF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] transition-colors"
        >
          + Add person
        </button>
      </div>

      {pendingUsers.length > 0 && (
        <div className="rounded-xl border border-[#F79009]/30 bg-[#F79009]/10 px-4 py-3 flex items-center justify-between gap-3">
          <div className="text-sm text-[#F79009]">
            <span className="font-semibold">{pendingUsers.length} pending account{pendingUsers.length > 1 ? "s" : ""}</span> waiting for administrator acceptance.
          </div>
        </div>
      )}

      <input type="search" placeholder="Search by name, email or role…" value={search} onChange={(e) => setSearch(e.target.value)}
        className="rounded-lg border border-[#1B2C52] bg-[#0B1B3A] px-3 py-2 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none w-72" />

      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[#1B2C52] text-left">
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Person</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Allocated Roles</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Status</th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1B2C52]">
            {loading ? (
              [...Array(3)].map((_, i) => <tr key={i}><td colSpan={4} className="px-4 py-3"><div className="h-5 rounded bg-[#0E2350] animate-pulse w-48" /></td></tr>)
            ) : filtered.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-sm text-[#4B6490]">No users found.</td></tr>
            ) : filtered.map((u) => (
              <tr key={u.id} className="hover:bg-[#0E2350] transition-colors">
                <td className="px-4 py-3">
                  <div className="font-semibold text-white">{u.fullName}</div>
                  <div className="text-xs text-[#4B6490]">{u.email}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {u.roles.length === 0 ? (
                      <span className="text-xs text-[#4B6490]">No roles</span>
                    ) : u.roles.map((r) => (
                      <span key={r} className="inline-flex rounded-md bg-[#155EEF]/15 border border-[#155EEF]/30 px-2 py-0.5 text-[11px] font-medium text-[#22C7E8]">
                        {ROLE_META[r]?.label ?? r.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    u.status === "ACTIVE" ? "bg-green-900/50 text-green-300" :
                    u.status === "PENDING" ? "bg-yellow-900/50 text-yellow-300" :
                    "bg-red-900/50 text-red-300"
                  }`}>
                    {u.status}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-2">
                    {u.status !== "ACTIVE" && (
                      <button onClick={() => activate(u.id)} className="rounded-md bg-[#12B76A]/15 px-2.5 py-1 text-xs font-semibold text-[#12B76A] hover:bg-[#12B76A]/25 transition-colors">
                        {u.status === "PENDING" ? "Accept" : "Activate"}
                      </button>
                    )}
                    <button
                      onClick={() => { setError(null); setRoleModal(u); setSelectedRoles(u.roles); }}
                      className="rounded-md px-2.5 py-1 text-xs font-medium text-[#9FB0CE] hover:text-white hover:bg-[#1B2C52] transition-colors"
                    >
                      Allocate roles
                    </button>
                    {u.status === "ACTIVE" && (
                      <button onClick={() => suspend(u.id, u.fullName)} className="rounded-md px-2.5 py-1 text-xs font-medium text-[#F79009] hover:bg-[#1B2C52] transition-colors">
                        Suspend
                      </button>
                    )}
                    <button onClick={() => removeUser(u.id, u.fullName)} className="rounded-md px-2.5 py-1 text-xs font-medium text-[#4B6490] hover:text-[#F04438] hover:bg-[#1B2C52] transition-colors">
                      Remove
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Multi-role allocation modal */}
      {roleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-auto">
          <div className="w-full max-w-md rounded-2xl bg-[#0B1B3A] border border-[#1B2C52] shadow-2xl">
            <div className="border-b border-[#1B2C52] px-6 py-4 flex items-center justify-between">
              <div>
                <h2 className="font-bold text-white">Allocate roles</h2>
                <p className="text-xs text-[#4B6490]">{roleModal.fullName} · {roleModal.email}</p>
              </div>
              <button onClick={() => setRoleModal(null)} className="text-[#4B6490] hover:text-white">×</button>
            </div>
            <div className="px-6 py-5 space-y-2 max-h-96 overflow-auto">
              {error && <div className="rounded-lg bg-[#F04438]/10 border border-[#F04438]/20 px-3 py-2 text-xs text-[#F04438]">{error}</div>}
              {roles.map((r) => {
                const checked = selectedRoles.includes(r.name);
                const meta = ROLE_META[r.name];
                return (
                  <label key={r.id} className={`flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${checked ? "border-[#155EEF] bg-[#155EEF]/10" : "border-[#1B2C52] bg-[#091C42] hover:border-[#2878FF]/40"}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => setSelectedRoles((prev) => toggleRole(prev, r.name))}
                      className="mt-0.5 h-4 w-4 rounded accent-[#155EEF]"
                    />
                    <div>
                      <div className="text-sm font-medium text-white">{meta?.label ?? r.name.replace(/_/g, " ")}</div>
                      {meta?.desc && <div className="text-xs text-[#4B6490]">{meta.desc}</div>}
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex justify-end gap-3">
              <button onClick={() => setRoleModal(null)} className="rounded-lg px-4 py-2 text-sm text-[#9FB0CE] hover:text-white">Cancel</button>
              <button onClick={saveRoles} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50">
                {saving ? "Saving…" : `Save (${selectedRoles.length} role${selectedRoles.length === 1 ? "" : "s"})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create person + allocate multiple roles modal */}
      {createModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm p-4 overflow-auto">
          <div className="w-full max-w-lg rounded-2xl bg-[#0B1B3A] border border-[#1B2C52] shadow-2xl my-8">
            <div className="border-b border-[#1B2C52] px-6 py-4 flex items-center justify-between">
              <h2 className="font-bold text-white">Add person &amp; allocate roles</h2>
              <button onClick={() => setCreateModal(false)} className="text-[#4B6490] hover:text-white">×</button>
            </div>
            <div className="px-6 py-5 space-y-4">
              {error && <div className="rounded-lg bg-[#F04438]/10 border border-[#F04438]/20 px-4 py-3 text-sm text-[#F04438]">{error}</div>}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Full name *</label>
                <input value={newUser.fullName} onChange={(e) => setNewUser((u) => ({ ...u, fullName: e.target.value }))} placeholder="Full name" className={INPUT} />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Email *</label>
                  <input type="email" value={newUser.email} onChange={(e) => setNewUser((u) => ({ ...u, email: e.target.value }))} placeholder="person@org.ng" className={INPUT} />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Password (min 8) *</label>
                  <input type="password" value={newUser.password} onChange={(e) => setNewUser((u) => ({ ...u, password: e.target.value }))} placeholder="••••••••" className={INPUT} />
                </div>
              </div>
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Allocate roles ({newUser.roles.length} selected)</label>
                <div className="space-y-2 max-h-60 overflow-auto">
                  {roles.map((r) => {
                    const checked = newUser.roles.includes(r.name);
                    const meta = ROLE_META[r.name];
                    return (
                      <label key={r.id} className={`flex items-start gap-2.5 rounded-lg border p-2.5 cursor-pointer text-xs ${checked ? "border-[#155EEF] bg-[#155EEF]/10 text-white" : "border-[#1B2C52] bg-[#091C42] text-[#9FB0CE]"}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => setNewUser((u) => ({ ...u, roles: toggleRole(u.roles, r.name) }))}
                          className="mt-0.5 h-3.5 w-3.5 rounded accent-[#155EEF]"
                        />
                        <div>
                          <div className="font-medium">{meta?.label ?? r.name.replace(/_/g, " ")}</div>
                          {meta?.desc && <div className="text-[11px] text-[#4B6490]">{meta.desc}</div>}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="border-t border-[#1B2C52] px-6 py-4 flex justify-end gap-3">
              <button onClick={() => setCreateModal(false)} className="rounded-lg px-4 py-2 text-sm text-[#9FB0CE] hover:text-white">Cancel</button>
              <button onClick={createPerson} disabled={saving} className="rounded-lg bg-[#155EEF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#2878FF] disabled:opacity-50">
                {saving ? "Creating…" : "Create & allocate"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
