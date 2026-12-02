"use client";

import { useEffect, useState, useCallback } from "react";
import { adminFetch, adminMutate } from "@/lib/admin-api";

interface Submission {
  id: string;
  status: string;
  pollingUnitId: string;
  arithmeticOk: boolean;
  totalBallotsCast: number;
  validVotes: number;
  invalidVotes: number;
  submittedAt: string;
}

export default function Verification() {
  const [queue, setQueue]       = useState<Submission[]>([]);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [reason, setReason]     = useState("");
  const [history, setHistory]   = useState<unknown[]>([]);
  const [loading, setLoading]   = useState(true);

  const load = useCallback(() => {
    adminFetch<Submission[]>("/results/queue/pending").then((x) => { setQueue(x ?? []); setLoading(false); });
  }, []);

  useEffect(() => { load(); }, [load]);

  async function decide(decision: string) {
    if (!selected) return;
    try {
      await adminMutate(`/verification/results/${selected.id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, comments: reason, reason }),
      });
      setReason(""); setSelected(null); load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Verification decision failed");
    }
  }

  async function publish() {
    if (!selected) return;
    try {
      await adminMutate(`/verification/results/${selected.id}/publish`, { method: "POST", body: "{}" });
      setSelected(null); load();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Publish failed");
    }
  }

  async function open(id: string) {
    const s = await adminFetch<Submission>(`/results/${id}`);
    setSelected(s);
    const h = await adminFetch<unknown[]>(`/verification/results/${id}/history`);
    setHistory(h ?? []);
  }

  return (
    <div className="space-y-6 page-fade">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Verification workspace</h1>
          <p className="mt-1 text-sm text-[#4B6490]">Review submissions, verify arithmetic and evidence, and approve for publication. Every decision is audited.</p>
        </div>
        <button onClick={load} className="rounded-lg border border-[#1B2C52] px-4 py-2 text-sm font-medium text-[#9FB0CE] hover:text-white">↺ Refresh</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] overflow-hidden">
          <div className="border-b border-[#1B2C52] px-4 py-3 text-sm font-semibold text-white">
            Review queue ({queue.length})
          </div>
          <ul className="max-h-[32rem] overflow-auto divide-y divide-[#1B2C52]">
            {loading ? (
              <li className="p-4 text-sm text-[#4B6490]">Loading queue…</li>
            ) : queue.length === 0 ? (
              <li className="p-10 text-center text-sm text-[#4B6490]">Review queue is empty.</li>
            ) : queue.map((s) => (
              <li
                key={s.id}
                onClick={() => open(s.id)}
                className={`cursor-pointer p-4 transition-colors ${selected?.id === s.id ? "bg-[#155EEF]/10" : "hover:bg-[#0E2350]"}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">PU {s.pollingUnitId.slice(0, 8)}</span>
                  <span className="rounded-full bg-[#1B2C52] px-2.5 py-0.5 text-xs font-semibold text-[#9FB0CE]">{s.status}</span>
                </div>
                <div className="mt-1.5 text-xs text-[#9FB0CE]">
                  Cast {s.totalBallotsCast.toLocaleString()} · Valid {s.validVotes.toLocaleString()} · Invalid {s.invalidVotes.toLocaleString()} ·{" "}
                  <span className={s.arithmeticOk ? "text-[#12B76A]" : "text-[#F04438]"}>
                    {s.arithmeticOk ? "Arithmetic OK" : "Arithmetic issue"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl bg-[#0B1B3A] border border-[#1B2C52] p-5">
          {!selected ? (
            <div className="flex h-full items-center justify-center py-12 text-center text-sm text-[#4B6490]">
              Select a submission from the queue to inspect counts, arithmetic checks and review history.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-white">Submission {selected.id.slice(0, 8)}</div>
                <span className="rounded-full bg-[#1B2C52] px-2.5 py-0.5 text-xs font-semibold text-[#9FB0CE]">{selected.status}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-[#091C42] p-3"><div className="text-[10px] uppercase font-semibold text-[#4B6490]">Cast</div><div className="mt-1 font-bold text-white tabular-nums">{selected.totalBallotsCast}</div></div>
                <div className="rounded-lg bg-[#091C42] p-3"><div className="text-[10px] uppercase font-semibold text-[#4B6490]">Valid</div><div className="mt-1 font-bold text-white tabular-nums">{selected.validVotes}</div></div>
                <div className="rounded-lg bg-[#091C42] p-3"><div className="text-[10px] uppercase font-semibold text-[#4B6490]">Invalid</div><div className="mt-1 font-bold text-white tabular-nums">{selected.invalidVotes}</div></div>
              </div>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Review comments / reason (required for reject, flag or correction request)"
                className="h-24 w-full rounded-lg border border-[#1B2C52] bg-[#091C42] p-3 text-sm text-white placeholder-[#4B6490] focus:border-[#155EEF] focus:outline-none resize-none"
              />
              <div className="flex flex-wrap gap-2">
                <button onClick={() => decide("APPROVED")} className="rounded-lg bg-[#12B76A] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90">Approve</button>
                <button onClick={() => decide("FLAGGED")} className="rounded-lg bg-[#F79009] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90">Flag</button>
                <button onClick={() => decide("REJECTED")} className="rounded-lg bg-[#F04438] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90">Reject</button>
                <button onClick={() => decide("CORRECTION_REQUESTED")} className="rounded-lg border border-[#1B2C52] px-3.5 py-2 text-xs font-semibold text-[#9FB0CE] hover:text-white">Request correction</button>
                <button onClick={publish} className="rounded-lg bg-[#155EEF] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2878FF]">Publish</button>
              </div>
              <div className="border-t border-[#1B2C52] pt-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#4B6490]">Review history ({history.length})</div>
                <ul className="mt-2 max-h-32 space-y-1 overflow-auto text-xs text-[#9FB0CE]">
                  {(history as { action?: string }[]).map((h, i) => <li key={i}>{h.action}</li>)}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
