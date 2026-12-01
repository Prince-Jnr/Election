"use client";

import { useEffect, useState } from "react";
import { adminFetch } from "@/lib/admin-api";

export default function EvidenceAdmin() {
  const [results, setResults] = useState<{ id: string; pollingUnitId: string; status: string; submittedAt: string }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminFetch<typeof results>("/results").then((x) => { setResults(x ?? []); setLoading(false); });
  }, []);

  return (
    <div className="space-y-6 page-fade">
      <div>
        <h1 className="text-2xl font-bold text-white">Evidence vault</h1>
        <p className="mt-1 text-sm text-[#4B6490]">
          Result sheets, incident attachments and supporting media. Private by default, SHA-256 checksummed, access-logged. Publishing a result never publishes raw evidence.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Integrity</div>
          <div className="mt-2 text-lg font-bold text-[#12B76A]">SHA-256 Verified</div>
        </div>
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Default access</div>
          <div className="mt-2 text-lg font-bold text-white">Private / Role-gated</div>
        </div>
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          <div className="text-xs font-semibold uppercase tracking-widest text-[#4B6490]">Linked submissions</div>
          <div className="mt-2 text-lg font-bold text-white">{loading ? "—" : results.length}</div>
        </div>
      </div>

      <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-6 text-sm text-[#9FB0CE]">
        Evidence items are attached to result submissions and incident reports via <code className="text-[#22C7E8]">/api/v1/evidence</code> and inspected inside the <a href="/admin/verification" className="text-[#22C7E8] hover:underline">Verification workspace</a>.
      </div>
    </div>
  );
}
