"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";
import { FeatureGate } from "@/components/admin/feature-gate";

interface NotificationRow { id: string; title: string; body: string; kind: string; readAt: string | null; createdAt: string; }

export default function NotificationsAdmin() {
  return (
    <FeatureGate feature="notifications" title="Notifications">
      <NotificationsAdminContent />
    </FeatureGate>
  );
}

function NotificationsAdminContent() {
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    adminFetch<NotificationRow[]>("/notifications").then((x) => { setRows(x ?? []); setLoading(false); });
  }, []);

  useEffect(() => { load(); }, [load]);

  async function markAllRead() {
    try {
      await adminMutate("/notifications/read-all", { method: "POST", body: "{}" });
      load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to mark notifications read");
    }
  }

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Notifications</h1>
          <p className="mt-1 text-sm text-[#4B6490]">In-app and push notification history. Sensitive evidence and PII are never included in push payloads.</p>
        </div>
        <button onClick={markAllRead} className="rounded-lg border border-[#1B2C52] px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white">
          Mark all read
        </button>
      </div>

      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] divide-y divide-[#1B2C52]">
        {loading ? (
          <div className="p-6 text-center text-sm text-[#4B6490]">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#4B6490]">No notifications yet.</div>
        ) : rows.map((n) => (
          <div key={n.id} className="p-4 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                {!n.readAt && <span className="h-2 w-2 rounded-full bg-[#155EEF]" />}
                <span className="font-semibold text-white text-sm">{n.title}</span>
              </div>
              <p className="mt-1 text-xs text-[#9FB0CE]">{n.body}</p>
            </div>
            <span className="shrink-0 text-xs text-[#4B6490]">{new Date(n.createdAt).toLocaleString("en-NG")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
