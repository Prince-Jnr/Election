"use client";

import { useEffect, useState, useCallback } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { adminFetch, adminMutate } from "@/lib/admin-api";

interface Submission {
  id: string;
  status: string;
  pollingUnitId: string;
  agentId?: string | null;
  source?: string;
  arithmeticOk: boolean;
  isFlaggedSuspicious?: boolean;
  suspiciousFlags?: string[];
  totalBallotsCast: number;
  validVotes: number;
  invalidVotes: number;
  submittedAt: string;
}

const FLAG_LABELS: Record<string, string> = {
  GPS_FAR_FROM_PU: "GPS far from PU",
  DUPLICATE_PU_RESULT: "Duplicate PU result",
  CONFLICTING_PU_RESULT: "Conflicting PU result",
  PHOTO_TIMESTAMP_MISMATCH: "Photo timestamp mismatch",
  PANIC_ALERT: "Urgent panic alert",
};

const STATUS_BADGE: Record<string, string> = {
  VERIFIED: "bg-brand-tint text-brand",
  PUBLISHED: "bg-brand-tint text-brand",
  UNDER_REVIEW: "bg-[#FDF3E3] text-review",
  SUBMITTED: "bg-[#FDF3E3] text-review",
  RECEIVED: "bg-[#FDF3E3] text-review",
  FLAGGED: "bg-[#FBF0E4] text-flagged",
  VALIDATION_FAILED: "bg-[#FAECEB] text-failed",
  REJECTED: "bg-[#FAECEB] text-failed",
};

export default function Verification() {
  const [queue, setQueue] = useState<Submission[]>([]);
  const [selected, setSelected] = useState<Submission | null>(null);
  const [reason, setReason] = useState("");
  const [history, setHistory] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(() => {
    adminFetch<Submission[]>("/results/queue/pending").then((x) => {
      setQueue(x ?? []);
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(decision: string) {
    if (!selected) return;
    setActionError(null);
    try {
      await adminMutate(`/verification/results/${selected.id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision, comments: reason, reason }),
      });
      setReason("");
      setSelected(null);
      load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Verification decision failed");
    }
  }

  async function publish() {
    if (!selected) return;
    setActionError(null);
    try {
      await adminMutate(`/verification/results/${selected.id}/publish`, { method: "POST", body: "{}" });
      setSelected(null);
      load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Publish failed");
    }
  }

  async function open(id: string) {
    setActionError(null);
    const s = await adminFetch<Submission>(`/results/${id}`);
    setSelected(s);
    const h = await adminFetch<unknown[]>(`/verification/results/${id}/history`);
    setHistory(h ?? []);
  }

  return (
    <div className="space-y-4 text-[12px] text-ink">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-ink">Verification workspace</h1>
          <p className="mt-0.5 text-[11px] text-mut">
            Review agent and observer submissions, inspect arithmetic and anomaly flags, and approve for publication.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="h-8 rounded-[10px] border border-control-border bg-card px-3 text-[12px] font-medium text-ink hover:bg-subtle"
        >
          ↺ Refresh
        </button>
      </div>

      {actionError && (
        <div className="rounded-[10px] border border-failed/30 bg-[#FAECEB] px-3 py-2 text-[12px] text-failed">
          {actionError}
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="overflow-hidden rounded-[12px] border border-line bg-card">
          <div className="border-b border-line px-3.5 py-2.5 text-[12px] font-semibold text-ink">
            Review queue ({queue.length})
          </div>
          <ul className="max-h-[34rem] divide-y divide-line overflow-auto">
            {loading ? (
              <li className="p-4 text-mut">Loading queue…</li>
            ) : queue.length === 0 ? (
              <li className="p-10 text-center text-mut">Review queue is empty.</li>
            ) : (
              queue.map((s) => (
                <li
                  key={s.id}
                  onClick={() => void open(s.id)}
                  className={`cursor-pointer px-3.5 py-3 transition-colors ${
                    selected?.id === s.id ? "bg-selected" : "hover:bg-subtle/70"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-ink">PU {s.pollingUnitId.slice(0, 8)}</span>
                      {s.agentId && (
                        <span className="rounded-[6px] bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink">
                          PU Agent
                        </span>
                      )}
                      {s.isFlaggedSuspicious && (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#FBF0E4] px-1.5 py-0.5 text-[10px] font-semibold text-flagged">
                          <AlertTriangle size={10} />
                          Anomaly ({s.suspiciousFlags?.length || 1})
                        </span>
                      )}
                    </div>
                    <span
                      className={`rounded-[7px] px-2 py-0.5 text-[10px] font-medium ${
                        STATUS_BADGE[s.status] ?? "bg-subtle text-ink"
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] tabular-nums text-mut">
                    Cast {s.totalBallotsCast.toLocaleString()} · Valid {s.validVotes.toLocaleString()} · Invalid{" "}
                    {s.invalidVotes.toLocaleString()} ·{" "}
                    <span className={s.arithmeticOk ? "text-brand font-medium" : "text-failed font-medium"}>
                      {s.arithmeticOk ? "Arithmetic OK" : "Arithmetic issue"}
                    </span>
                  </div>
                </li>
              ))
            )}
          </ul>
        </div>

        <div className="rounded-[12px] border border-line bg-card p-4">
          {!selected ? (
            <div className="flex h-full min-h-[260px] items-center justify-center py-12 text-center text-mut">
              Select a submission from the queue to inspect counts, anomaly flags, arithmetic checks and review history.
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[13px] font-semibold text-ink">Submission {selected.id.slice(0, 8)}</div>
                  <div className="text-[11px] text-mut">
                    Submitted {new Date(selected.submittedAt).toLocaleString("en-NG")}
                    {selected.source ? ` · Source: ${selected.source}` : ""}
                  </div>
                </div>
                <span
                  className={`rounded-[7px] px-2.5 py-0.5 text-[11px] font-medium ${
                    STATUS_BADGE[selected.status] ?? "bg-subtle text-ink"
                  }`}
                >
                  {selected.status}
                </span>
              </div>

              {selected.isFlaggedSuspicious && (
                <div className="rounded-[10px] border border-flagged/30 bg-[#FBF0E4] p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-flagged">
                    <ShieldAlert size={13} />
                    Automated anomaly flags detected
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {(selected.suspiciousFlags ?? []).map((flag) => (
                      <span
                        key={flag}
                        className="rounded-[6px] bg-card px-2 py-0.5 text-[10px] font-medium text-flagged border border-flagged/25"
                      >
                        {FLAG_LABELS[flag] ?? flag}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-[10px] bg-subtle p-2.5">
                  <div className="text-[10px] font-medium text-mut">Cast</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">
                    {selected.totalBallotsCast.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-[10px] bg-subtle p-2.5">
                  <div className="text-[10px] font-medium text-mut">Valid</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">
                    {selected.validVotes.toLocaleString()}
                  </div>
                </div>
                <div className="rounded-[10px] bg-subtle p-2.5">
                  <div className="text-[10px] font-medium text-mut">Invalid</div>
                  <div className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">
                    {selected.invalidVotes.toLocaleString()}
                  </div>
                </div>
              </div>

              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Review comments / reason (required for reject, flag or correction request)"
                className="h-24 w-full resize-none rounded-[10px] border border-control-border bg-card p-2.5 text-[12px] text-ink placeholder:text-mut focus:border-brand focus:outline-none"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void decide("APPROVED")}
                  className="rounded-[9px] bg-brand px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => void decide("FLAGGED")}
                  className="rounded-[9px] bg-flagged px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90"
                >
                  Flag
                </button>
                <button
                  type="button"
                  onClick={() => void decide("REJECTED")}
                  className="rounded-[9px] bg-failed px-3 py-1.5 text-[12px] font-medium text-white hover:opacity-90"
                >
                  Reject
                </button>
                <button
                  type="button"
                  onClick={() => void decide("CORRECTION_REQUESTED")}
                  className="rounded-[9px] border border-control-border bg-card px-3 py-1.5 text-[12px] font-medium text-ink hover:bg-subtle"
                >
                  Request correction
                </button>
                <button
                  type="button"
                  onClick={() => void publish()}
                  className="rounded-[9px] bg-brand-tint px-3 py-1.5 text-[12px] font-medium text-brand hover:opacity-85"
                >
                  Publish
                </button>
              </div>

              <div className="border-t border-line pt-3">
                <div className="text-[11px] font-medium text-mut">Review history ({history.length})</div>
                <ul className="mt-1.5 max-h-32 space-y-1 overflow-auto text-[11px] text-mut">
                  {(history as { action?: string }[]).map((h, i) => (
                    <li key={i}>{h.action}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
