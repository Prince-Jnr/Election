"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, MessageSquareCode, RefreshCw, Send, ShieldAlert } from "lucide-react";
import { adminFetch, adminMutate } from "@/lib/admin-api";
import type { AgentDirectoryRow } from "@/lib/use-control-room";

interface SmsConfigSummary {
  provider: string;
  webhookSecretConfigured: boolean;
  africasTalkingConfigured: boolean;
  senderIdConfigured: boolean;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  envVarNames: string[];
  futureChannels: string[];
}

interface SmsInboundLogRow {
  id: string;
  provider: string;
  senderPhone: string;
  senderPhoneMasked: string;
  rawText: string;
  parsedCommand: string | null;
  matchedAgentId: string | null;
  agentName: string | null;
  agentCode: string | null;
  status: string;
  errorReason: string | null;
  replyText: string | null;
  isSimulated: boolean;
  createdAt: string;
}

interface SimulationOutcome {
  accepted: boolean;
  logId: string;
  status: string;
  senderPhoneE164: string | null;
  command: string | null;
  parsed?: unknown;
  matchedAgentCode: string | null;
  pollingUnitCode: string | null;
  replyText: string;
  outboundDelivery: {
    ok: boolean;
    provider: string;
    status: string;
    error?: string;
  } | null;
  isSimulated: boolean;
  details?: Record<string, unknown>;
}

const LOG_STATUS_STYLE: Record<string, string> = {
  PROCESSED: "bg-brand-tint text-brand",
  MALFORMED: "bg-[#FDF3E3] text-review",
  RATE_LIMITED: "bg-[#FBF0E4] text-flagged",
  UNAUTHORIZED_PU: "bg-[#FAECEB] text-failed",
  UNKNOWN_AGENT: "bg-[#FAECEB] text-failed",
  AGENT_INACTIVE: "bg-[#FAECEB] text-failed",
  INVALID_PHONE: "bg-[#FAECEB] text-failed",
  FAILED: "bg-[#FAECEB] text-failed",
};

export default function SmsSimulatorPage() {
  const [config, setConfig] = useState<SmsConfigSummary | null>(null);
  const [logs, setLogs] = useState<SmsInboundLogRow[]>([]);
  const [agents, setAgents] = useState<AgentDirectoryRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedAgentId, setSelectedAgentId] = useState("");
  const [fromPhone, setFromPhone] = useState("");
  const [text, setText] = useState("");
  const [sendReply, setSendReply] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<SimulationOutcome | null>(null);

  const refreshData = useCallback(async () => {
    const [cfg, logList, agentList] = await Promise.all([
      adminFetch<SmsConfigSummary>("/sms/config"),
      adminFetch<SmsInboundLogRow[]>("/sms/logs?limit=40"),
      adminFetch<AgentDirectoryRow[]>("/agents"),
    ]);
    if (cfg) setConfig(cfg);
    if (logList) setLogs(logList);
    if (agentList) setAgents(agentList);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void Promise.all([
      adminFetch<SmsConfigSummary>("/sms/config"),
      adminFetch<SmsInboundLogRow[]>("/sms/logs?limit=40"),
      adminFetch<AgentDirectoryRow[]>("/agents"),
    ]).then(([cfg, logList, agentList]) => {
      if (!active) return;
      if (cfg) setConfig(cfg);
      if (logList) setLogs(logList);
      if (agentList) setAgents(agentList);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedAgent = agents.find((a) => a.id === selectedAgentId);
  const activePuCode =
    selectedAgent?.assignments?.find((a) => a.status === "ACTIVE")?.pollingUnitCode ?? "<PU_CODE>";

  function pickAgent(agentId: string) {
    setSelectedAgentId(agentId);
    const ag = agents.find((a) => a.id === agentId);
    if (ag?.phone && !ag.phone.startsWith("***")) {
      setFromPhone(ag.phone);
    }
  }

  function applyTemplate(tpl: string) {
    setText(tpl.replace(/<PU_CODE>/g, activePuCode));
  }

  async function submitSimulation(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await adminMutate<SimulationOutcome>("/sms/simulate", {
        method: "POST",
        body: JSON.stringify({
          fromPhone: fromPhone.trim(),
          text: text.trim(),
          sendReply,
        }),
      });
      setOutcome(res);
      await refreshData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to run SMS simulation");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-[12px] text-ink">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <MessageSquareCode size={16} className="text-brand" />
            <h1 className="text-[16px] font-semibold tracking-tight text-ink">SMS Gateway & Simulator</h1>
            <span className="rounded-[6px] bg-[#FDF3E3] px-2 py-0.5 text-[10px] font-semibold text-review">
              ADMIN SIMULATOR
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-mut">
            Simulate inbound SMS through the exact production parser, rate limiter, verification queue, and control-room pipeline without a live gateway account.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/admin/agents"
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-control-border bg-card px-2.5 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            <ArrowLeft size={13} />
            PU Agents
          </Link>
          <button
            type="button"
            onClick={() => void refreshData()}
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-control-border bg-card px-2.5 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            <RefreshCw size={13} />
            Refresh
          </button>
        </div>
      </div>

      {/* Explicit simulated-mode warning */}
      <div className="flex items-start gap-2 rounded-[12px] border border-review/30 bg-[#FDF3E3] px-3.5 py-2.5 text-[11px] text-ink">
        <ShieldAlert size={14} className="mt-0.5 shrink-0 text-review" />
        <div>
          <strong>Simulated submissions are tagged [SIMULATED]:</strong> Running a command here exercises the real SEMS parser, agent assignment check, rate limit, anomaly rules, and verification queue while flagging log entries as simulated test traffic. Live Africa&apos;s Talking HTTP delivery is only attempted when explicitly toggled and provider env vars are configured.
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        {/* Simulator Form & Latest Outcome */}
        <div className="space-y-3">
          <form onSubmit={submitSimulation} className="rounded-[12px] border border-line bg-card p-4 space-y-3">
            <h2 className="text-[13px] font-semibold text-ink">Simulate inbound SMS</h2>

            {error && (
              <div className="rounded-[8px] bg-[#FAECEB] px-3 py-2 text-[11px] text-failed">{error}</div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-mut" htmlFor="sim-agent-pick">
                  Prefill from registered agent
                </label>
                <select
                  id="sim-agent-pick"
                  value={selectedAgentId}
                  onChange={(e) => pickAgent(e.target.value)}
                  className="h-8 w-full rounded-[9px] border border-control-border bg-card px-2.5 text-[12px] focus:border-brand focus:outline-none"
                >
                  <option value="">Choose an agent…</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.agentCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-mut" htmlFor="sim-phone">
                  Sender phone number *
                </label>
                <input
                  id="sim-phone"
                  required
                  value={fromPhone}
                  onChange={(e) => setFromPhone(e.target.value)}
                  placeholder="Enter registered E.164 or local phone"
                  className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                <label className="text-[11px] font-medium text-mut" htmlFor="sim-text">
                  SMS body *
                </label>
                <span className="text-[10px] text-mut">Quick templates ({activePuCode}):</span>
              </div>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {[
                  { label: "Check-in", cmd: "CHK <PU_CODE>" },
                  { label: "Voting started", cmd: "CHK <PU_CODE> VOTING_STARTED" },
                  { label: "Results", cmd: "RES <PU_CODE> APC 120 PDP 95 LP 40 INV 5" },
                  { label: "Incident", cmd: "INC <PU_CODE> LOGISTICS HIGH Ballot boxes delayed" },
                  { label: "Text update", cmd: "MSG <PU_CODE> Accreditation peaceful and ongoing" },
                  { label: "Panic", cmd: "PANIC <PU_CODE> Immediate security intervention requested" },
                  { label: "Malformed", cmd: "BADCMD ???" },
                ].map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => applyTemplate(tpl.cmd)}
                    className="rounded-[7px] border border-control-border bg-subtle px-2 py-1 text-[10px] font-medium text-ink hover:bg-brand-tint hover:text-brand"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
              <textarea
                id="sim-text"
                rows={3}
                required
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="e.g. RES <PU_CODE> APC 120 PDP 95"
                className="w-full rounded-[10px] border border-control-border bg-card p-2.5 font-mono text-[11px] text-ink placeholder:text-mut focus:border-brand focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-[11px] text-mut cursor-pointer">
              <input
                type="checkbox"
                checked={sendReply}
                onChange={(e) => setSendReply(e.target.checked)}
                className="rounded border-check-border accent-brand"
              />
              Attempt outbound confirmation reply through configured SMS adapter (requires AFRICAS_TALKING_* env vars)
            </label>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-brand px-4 text-[12px] font-medium text-white disabled:opacity-50"
            >
              <Send size={13} />
              {busy ? "Processing…" : "Run through SMS pipeline"}
            </button>
          </form>

          {outcome && (
            <div className="rounded-[12px] border border-line bg-card p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-ink">Pipeline output</span>
                <span
                  className={`rounded-[7px] px-2 py-0.5 text-[11px] font-semibold ${
                    LOG_STATUS_STYLE[outcome.status] ?? "bg-subtle text-ink"
                  }`}
                >
                  {outcome.status}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-[8px] bg-subtle p-2">
                  <div className="text-mut">Command</div>
                  <div className="mt-0.5 font-mono font-semibold text-ink">{outcome.command ?? "—"}</div>
                </div>
                <div className="rounded-[8px] bg-subtle p-2">
                  <div className="text-mut">Matched agent</div>
                  <div className="mt-0.5 font-mono font-semibold text-ink">{outcome.matchedAgentCode ?? "None"}</div>
                </div>
                <div className="rounded-[8px] bg-subtle p-2">
                  <div className="text-mut">Polling unit</div>
                  <div className="mt-0.5 font-mono font-semibold text-ink">{outcome.pollingUnitCode ?? "—"}</div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-medium text-mut">Generated SMS reply</div>
                <div className="mt-1 rounded-[8px] border border-line bg-subtle px-2.5 py-2 font-mono text-[11px] text-ink">
                  {outcome.replyText}
                </div>
              </div>

              {outcome.outboundDelivery && (
                <div className="text-[11px] text-mut">
                  Outbound gateway ({outcome.outboundDelivery.provider}):{" "}
                  <strong>{outcome.outboundDelivery.status}</strong>
                  {outcome.outboundDelivery.error ? ` — ${outcome.outboundDelivery.error}` : ""}
                </div>
              )}

              {outcome.parsed !== undefined && (
                <details className="text-[11px]">
                  <summary className="cursor-pointer font-medium text-mut hover:text-ink">
                    Parsed command payload
                  </summary>
                  <pre className="mt-1.5 overflow-x-auto rounded-[8px] bg-subtle p-2.5 font-mono text-[10px] text-ink">
                    {JSON.stringify({ parsed: outcome.parsed, details: outcome.details }, null, 2)}
                  </pre>
                </details>
              )}
            </div>
          )}
        </div>

        {/* Right: Config Readiness & Audit Log */}
        <div className="space-y-3">
          <div className="rounded-[12px] border border-line bg-card p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">Gateway configuration & roadmap</h2>
              <span className="rounded-[6px] bg-subtle px-2 py-0.5 font-mono text-[10px] text-ink">
                {config?.provider ?? "africas_talking"}
              </span>
            </div>

            {config ? (
              <>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  {[
                    ["Webhook secret", config.webhookSecretConfigured],
                    ["Africa's Talking API", config.africasTalkingConfigured],
                    ["Sender ID / shortcode", config.senderIdConfigured],
                  ].map(([label, ready]) => (
                    <div key={String(label)} className="flex items-center justify-between rounded-[8px] bg-subtle px-2.5 py-1.5">
                      <span className="text-mut">{label}</span>
                      <span className={`font-medium ${ready ? "text-brand" : "text-review"}`}>
                        {ready ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 size={11} /> Ready
                          </span>
                        ) : (
                          "Unset"
                        )}
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between rounded-[8px] bg-subtle px-2.5 py-1.5">
                    <span className="text-mut">Per-number limit</span>
                    <span className="font-medium tabular-nums text-ink">
                      {config.rateLimitMax} / {Math.round(config.rateLimitWindowMs / 1000)}s
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-mut">
                  Environment variables:{" "}
                  <span className="font-mono text-[10px] text-ink">
                    {config.envVarNames.join(", ")}
                  </span>
                </div>

                <div className="text-[11px] text-mut">
                  Future fallback channels (documented roadmap):{" "}
                  <span className="font-medium text-ink">{config.futureChannels.join(" · ")}</span>
                </div>
              </>
            ) : (
              <div className="text-[11px] text-mut">{loading ? "Loading config…" : "Config unavailable"}</div>
            )}
          </div>

          <div className="overflow-hidden rounded-[12px] border border-line bg-card px-2 pb-3 pt-2">
            <div className="px-2 pb-2 text-[13px] font-semibold text-ink">
              Recent inbound & simulated SMS logs ({logs.length})
            </div>
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full min-w-[540px] border-collapse">
                <thead>
                  <tr className="text-left text-[11px] font-medium text-mut">
                    <th className="px-2 py-2">Source</th>
                    <th className="px-2 py-2">Sender</th>
                    <th className="px-2 py-2">Command / Text</th>
                    <th className="px-2 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 ? (
                    <tr className="border-t border-line">
                      <td colSpan={4} className="px-2 py-8 text-center text-mut">
                        No inbound SMS traffic logged yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((row) => (
                      <tr key={row.id} className="border-t border-line align-top">
                        <td className="px-2 py-2 whitespace-nowrap">
                          <span
                            className={`rounded-[5px] px-1.5 py-0.5 text-[10px] font-semibold ${
                              row.isSimulated ? "bg-[#FDF3E3] text-review" : "bg-brand-tint text-brand"
                            }`}
                          >
                            {row.isSimulated ? "SIMULATED" : row.provider}
                          </span>
                        </td>
                        <td className="px-2 py-2 whitespace-nowrap text-[11px]">
                          <div className="font-medium text-ink">{row.agentName ?? row.senderPhone}</div>
                          <div className="font-mono text-[10px] text-mut">{row.senderPhone}</div>
                        </td>
                        <td className="px-2 py-2 text-[11px]">
                          <div className="font-mono text-ink">{row.rawText}</div>
                          {row.replyText && <div className="mt-0.5 text-[10px] text-mut">↳ {row.replyText}</div>}
                        </td>
                        <td className="px-2 py-2 whitespace-nowrap">
                          <span
                            className={`rounded-[6px] px-1.5 py-0.5 text-[10px] font-medium ${
                              LOG_STATUS_STYLE[row.status] ?? "bg-subtle text-ink"
                            }`}
                          >
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
