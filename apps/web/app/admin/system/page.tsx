"use client";

import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { FeatureGate } from "@/components/admin/feature-gate";

interface Health { status: string; db?: boolean; postgis?: boolean; uptime?: number; }
interface Version { version: string; api: string; }

export default function SystemAdmin() {
  return (
    <FeatureGate feature="system" title="System">
      <SystemAdminContent />
    </FeatureGate>
  );
}

function SystemAdminContent() {
  const [health, setHealth] = useState<Health | null>(null);
  const [version, setVersion] = useState<Version | null>(null);
  const [events, setEvents] = useState<{ id: string; eventType: string; createdAt: string }[]>([]);

  useEffect(() => {
    adminFetch<Health>("/system/health").then(setHealth);
    adminFetch<Version>("/system/version").then(setVersion);
    adminFetch<typeof events>("/admin/security-events").then((x) => setEvents(x ?? []));
  }, []);

  return (
    <div className="space-y-6 page-fade">
      <div>
        <h1 className="text-2xl font-bold text-white">System</h1>
        <p className="mt-1 text-sm text-[#4B6490]">Runtime health, database status and security events.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">API Status</div>
          <div className="mt-2 text-xl font-bold text-[#12B76A]">{health?.status ?? "Checking…"}</div>
        </div>
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">API Version</div>
          <div className="mt-2 text-xl font-bold text-white">{version ? `${version.version} (${version.api})` : "—"}</div>
        </div>
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Security events</div>
          <div className="mt-2 text-xl font-bold text-white">{events.length}</div>
        </div>
      </div>

      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
        <div className="border-b border-[#1B2C52] px-4 py-3 text-sm font-semibold text-white">Recent security events</div>
        <div className="divide-y divide-[#1B2C52]">
          {events.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#4B6490]">No security events recorded.</div>
          ) : events.slice(0, 20).map((e) => (
            <div key={e.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
              <span className="font-mono text-white">{e.eventType}</span>
              <span className="text-[#4B6490]">{new Date(e.createdAt).toLocaleString("en-NG")}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
