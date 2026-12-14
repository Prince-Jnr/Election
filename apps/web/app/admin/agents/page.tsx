"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import { adminFetch, adminMutate } from "@/lib/admin-api";
import {
  useControlRoom,
  type AgentDirectoryRow,
  type InboxMessage,
} from "@/lib/use-control-room";

const NigeriaMap = dynamic(
  () => import("@/components/map/nigeria-map").then((m) => m.NigeriaMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[420px] items-center justify-center rounded-[12px] border border-line bg-subtle text-[12px] text-mut">
        Loading map…
      </div>
    ),
  },
);

interface ElectionOption {
  id: string;
  name: string;
  status: string;
}

interface PollingUnitOption {
  id: string;
  code: string;
  name: string;
}

interface AgentActivityDetail {
  agent: AgentDirectoryRow;
  assignments: Array<{
    id: string;
    electionId: string;
    pollingUnitId: string;
    status: string;
  }>;
  checkins: Array<{
    id: string;
    type: string;
    lat: number | null;
    lng: number | null;
    distanceMeters: number | null;
    isSuspicious: boolean;
    createdAt: string;
  }>;
  checkpoints: Array<{
    id: string;
    stage: string;
    notes: string | null;
    reportedAt: string;
  }>;
  messages: Array<{
    id: string;
    direction: "INBOUND" | "OUTBOUND";
    channel: string;
    quickStatus: string | null;
    body: string;
    isUrgent: boolean;
    createdAt: string;
  }>;
  results: Array<{
    id: string;
    status: string;
    totalBallotsCast: number;
    validVotes: number;
    isFlaggedSuspicious: boolean;
    suspiciousFlags: string[];
    submittedAt: string;
  }>;
  incidents: Array<{
    id: string;
    category: string;
    severity: string;
    status: string;
    description: string;
    reportedAt: string;
  }>;
}

type MainTab = "directory" | "inbox" | "live";

const STATUS_BADGE: Record<"INVITED" | "ACTIVE" | "DISABLED", string> = {
  ACTIVE: "bg-brand-tint text-brand",
  INVITED: "bg-[#FDF3E3] text-review",
  DISABLED: "bg-subtle text-mut",
};

const FEED_KIND_STYLE: Record<string, string> = {
  CHECK_IN: "bg-brand-tint text-brand",
  CHECKPOINT: "bg-[#F4F4F4] text-ink",
  RESULT: "bg-[#FDF3E3] text-review",
  INCIDENT: "bg-[#FAECEB] text-failed",
  MESSAGE: "bg-[#FBF0E4] text-flagged",
};

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-NG", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PollingUnitAgentsPage() {
  const [elections, setElections] = useState<ElectionOption[]>([]);
  const [pollingUnits, setPollingUnits] = useState<PollingUnitOption[]>([]);
  const [selectedElectionId, setSelectedElectionId] = useState<string>("");
  const [agents, setAgents] = useState<AgentDirectoryRow[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);

  const [tab, setTab] = useState<MainTab>("directory");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "INVITED" | "ACTIVE" | "DISABLED">("ALL");
  const [inboxFilter, setInboxFilter] = useState<"all" | "panic" | "unack">("all");
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Modals / Drawers
  const [showCreate, setShowCreate] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [assignTarget, setAssignTarget] = useState<AgentDirectoryRow | null>(null);
  const [detailTarget, setDetailTarget] = useState<AgentActivityDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Inbox reply state
  const [replyAgentId, setReplyAgentId] = useState<string>("");
  const [replyBody, setReplyBody] = useState("");
  const [replyBusy, setReplyBusy] = useState(false);

  const {
    overview,
    inbox,
    loading: controlLoading,
    transport,
    refresh: refreshControlRoom,
  } = useControlRoom(selectedElectionId || undefined);

  const loadDirectory = useCallback(async () => {
    setDirectoryLoading(true);
    const list = await adminFetch<AgentDirectoryRow[]>("/agents");
    if (list) setAgents(list);
    setDirectoryLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    void adminFetch<ElectionOption[]>("/elections").then((list) => {
      if (!active) return;
      const items = list ?? [];
      setElections(items);
      const activeEl = items.find((e) => e.status === "ACTIVE") ?? items[0];
      if (activeEl) setSelectedElectionId((prev) => prev || activeEl.id);
    });
    void adminFetch<PollingUnitOption[]>("/geography/polling-units").then((list) => {
      if (!active || !list) return;
      setPollingUnits(list);
    });
    void adminFetch<AgentDirectoryRow[]>("/agents").then((list) => {
      if (!active) return;
      if (list) setAgents(list);
      setDirectoryLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  async function refreshAll() {
    setErrorBanner(null);
    await Promise.all([loadDirectory(), refreshControlRoom()]);
  }

  async function toggleAgentStatus(agent: AgentDirectoryRow) {
    setErrorBanner(null);
    const nextStatus = agent.status === "DISABLED" ? "ACTIVE" : "DISABLED";
    try {
      await adminMutate(`/agents/${agent.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      await refreshAll();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to update agent status");
    }
  }

  async function openActivity(agentId: string) {
    setDetailLoading(true);
    setDetailTarget(null);
    const detail = await adminFetch<AgentActivityDetail>(`/agents/${agentId}`);
    if (detail) setDetailTarget(detail);
    setDetailLoading(false);
  }

  async function acknowledgeMessage(messageId: string) {
    setErrorBanner(null);
    try {
      await adminMutate(`/agents/messages/${messageId}/acknowledge`, {
        method: "POST",
        body: "{}",
      });
      await refreshControlRoom();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to acknowledge message");
    }
  }

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!replyAgentId || !replyBody.trim()) return;
    setErrorBanner(null);
    setReplyBusy(true);
    try {
      await adminMutate(`/agents/${replyAgentId}/messages`, {
        method: "POST",
        body: JSON.stringify({
          body: replyBody.trim(),
          electionId: selectedElectionId || undefined,
          channel: "APP",
        }),
      });
      setReplyBody("");
      await refreshControlRoom();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setReplyBusy(false);
    }
  }

  const filteredAgents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return agents.filter((a) => {
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (!q) return true;
      const puMatch = (a.assignments ?? []).some(
        (as) =>
          as.pollingUnitCode?.toLowerCase().includes(q) ||
          as.pollingUnitName?.toLowerCase().includes(q),
      );
      return (
        a.fullName.toLowerCase().includes(q) ||
        a.agentCode.toLowerCase().includes(q) ||
        a.phoneMasked.toLowerCase().includes(q) ||
        puMatch
      );
    });
  }, [agents, search, statusFilter]);

  const filteredInbox = useMemo(() => {
    return inbox.filter((m) => {
      if (inboxFilter === "panic") return m.isUrgent;
      if (inboxFilter === "unack") return !m.acknowledgedAt && m.direction === "INBOUND";
      return true;
    });
  }, [inbox, inboxFilter]);

  const kpis = overview?.kpis ?? {
    pusWithAgent: 0,
    checkedIn: 0,
    resultsReceived: 0,
    openIncidents: 0,
    activePanicAlerts: 0,
  };

  return (
    <div className="space-y-4 text-[12px] text-ink">
      {/* Top header & controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-ink">Polling Unit Agents</h1>
          <p className="text-[11px] text-mut">
            Control room roster, polling-unit assignments, live telemetry, and two-way field messaging.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-[9px] border border-control-border bg-card px-2.5 py-1.5 text-[11px] text-mut">
            <span
              className={`h-2 w-2 rounded-full ${transport === "realtime" ? "bg-brand" : "bg-review"}`}
              aria-hidden="true"
            />
            {transport === "realtime" ? "Realtime connected" : "Polling fallback (12s)"}
          </span>

          <select
            aria-label="Filter control room by election"
            value={selectedElectionId}
            onChange={(e) => setSelectedElectionId(e.target.value)}
            className="h-8 rounded-[10px] border border-control-border bg-card px-2.5 text-[12px] text-ink focus:border-brand focus:outline-none"
          >
            <option value="">Active / all elections</option>
            {elections.map((el) => (
              <option key={el.id} value={el.id}>
                {el.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void refreshAll()}
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-control-border bg-card px-2.5 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            <RefreshCw size={13} />
            Refresh
          </button>

          <Link
            href="/admin/sms-simulator"
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-control-border bg-card px-2.5 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            SMS simulator
          </Link>

          <button
            type="button"
            onClick={() => setShowBulk(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-control-border bg-card px-2.5 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            <Upload size={13} />
            CSV import
          </button>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-brand px-3 text-[12px] font-medium text-white hover:opacity-95"
          >
            <Plus size={14} />
            New agent
          </button>
        </div>
      </div>

      {errorBanner && (
        <div className="flex items-center justify-between rounded-[12px] border border-failed/30 bg-[#FAECEB] px-3.5 py-2 text-[12px] text-failed">
          <span>{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="p-0.5 text-failed hover:opacity-75"
            aria-label="Dismiss error"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: "PUs with an agent", value: kpis.pusWithAgent, tone: "text-ink" },
          { label: "Checked in", value: kpis.checkedIn, tone: "text-brand" },
          { label: "Results received", value: kpis.resultsReceived, tone: "text-brand" },
          { label: "Open incidents", value: kpis.openIncidents, tone: kpis.openIncidents > 0 ? "text-flagged" : "text-ink" },
          { label: "Active panic alerts", value: kpis.activePanicAlerts, tone: kpis.activePanicAlerts > 0 ? "text-failed" : "text-ink" },
        ].map((card) => (
          <div key={card.label} className="rounded-[12px] border border-line bg-card px-[14px] py-[12px]">
            <div className="text-[11px] font-medium text-mut">{card.label}</div>
            <div className={`mt-1 text-[22px] font-semibold leading-tight tabular-nums ${card.tone}`}>
              {controlLoading && !overview ? "—" : card.value.toLocaleString("en-NG")}
            </div>
          </div>
        ))}
      </section>

      {/* Main navigation tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-1.5">
        <div className="flex gap-1" role="tablist" aria-label="Agent management views">
          {(
            [
              { id: "directory", label: `Directory & assignments (${agents.length})` },
              {
                id: "inbox",
                label: `Message inbox (${inbox.filter((m) => !m.acknowledgedAt && m.direction === "INBOUND").length} unread)`,
              },
              { id: "live", label: `Live feed & map (${overview?.liveFeed.length ?? 0})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-[9px] px-3 py-1.5 text-[12px] font-medium transition-colors ${
                tab === item.id ? "bg-card text-ink border border-line" : "text-mut hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Directory & Assignments */}
      {tab === "directory" && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search agent name, code, phone mask or PU…"
              className="h-8 w-full max-w-xs rounded-[10px] border border-control-border bg-card px-3 text-[12px] text-ink placeholder:text-mut focus:border-brand focus:outline-none"
            />
            <div className="flex rounded-[9px] bg-card p-[3px] border border-line">
              {(["ALL", "ACTIVE", "INVITED", "DISABLED"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-[7px] px-2.5 py-1 text-[11px] font-medium ${
                    statusFilter === st ? "bg-brand-tint text-brand" : "text-mut hover:text-ink"
                  }`}
                >
                  {st === "ALL" ? "All" : st.charAt(0) + st.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-[12px] border border-line bg-card px-2 pb-3 pt-1">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse">
                <thead>
                  <tr className="text-left text-[11px] font-medium text-mut">
                    <th className="px-2.5 py-2.5 font-medium">Agent</th>
                    <th className="px-2.5 py-2.5 font-medium">Code</th>
                    <th className="px-2.5 py-2.5 font-medium">Phone (PII)</th>
                    <th className="px-2.5 py-2.5 font-medium">Status</th>
                    <th className="px-2.5 py-2.5 font-medium">Assigned polling unit</th>
                    <th className="px-2.5 py-2.5 font-medium">Last check-in</th>
                    <th className="px-2.5 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {directoryLoading ? (
                    <tr className="border-t border-line">
                      <td colSpan={7} className="px-2.5 py-8 text-center text-mut">
                        Loading agents…
                      </td>
                    </tr>
                  ) : filteredAgents.length === 0 ? (
                    <tr className="border-t border-line">
                      <td colSpan={7} className="px-2.5 py-8 text-center text-mut">
                        No polling-unit agents match your current filter. Create one or import a CSV to begin.
                      </td>
                    </tr>
                  ) : (
                    filteredAgents.map((agent) => {
                      const activeAssignment =
                        (selectedElectionId
                          ? agent.assignments?.find((a) => a.electionId === selectedElectionId && a.status === "ACTIVE")
                          : agent.assignments?.find((a) => a.status === "ACTIVE")) ?? agent.assignments?.[0];
                      return (
                        <tr key={agent.id} className="border-t border-line hover:bg-subtle/60">
                          <td className="px-2.5 py-2.5 font-medium text-ink">{agent.fullName}</td>
                          <td className="px-2.5 py-2.5 font-mono text-[11px] text-mut">{agent.agentCode}</td>
                          <td className="px-2.5 py-2.5 tabular-nums text-ink">
                            {agent.phone ?? agent.phoneMasked}
                          </td>
                          <td className="px-2.5 py-2.5">
                            <span
                              className={`inline-flex rounded-[7px] px-2 py-0.5 text-[11px] font-medium ${STATUS_BADGE[agent.status]}`}
                            >
                              {agent.status.charAt(0) + agent.status.slice(1).toLowerCase()}
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 text-ink">
                            {activeAssignment ? (
                              <span>
                                <span className="font-mono text-[11px] font-medium">
                                  {activeAssignment.pollingUnitCode ?? activeAssignment.pollingUnitId.slice(0, 8)}
                                </span>
                                {activeAssignment.pollingUnitName && (
                                  <span className="ml-1.5 text-mut">{activeAssignment.pollingUnitName}</span>
                                )}
                              </span>
                            ) : (
                              <span className="text-mut">Unassigned</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 tabular-nums text-mut">
                            {fmtTime(agent.lastCheckInAt)}
                          </td>
                          <td className="px-2.5 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void openActivity(agent.id)}
                                className="rounded-[7px] border border-control-border bg-card px-2 py-1 text-[11px] font-medium text-ink hover:bg-subtle"
                              >
                                Activity
                              </button>
                              <button
                                type="button"
                                onClick={() => setAssignTarget(agent)}
                                className="rounded-[7px] border border-control-border bg-card px-2 py-1 text-[11px] font-medium text-ink hover:bg-subtle"
                              >
                                Assign PU
                              </button>
                              <button
                                type="button"
                                onClick={() => void toggleAgentStatus(agent)}
                                className={`rounded-[7px] px-2 py-1 text-[11px] font-medium ${
                                  agent.status === "DISABLED"
                                    ? "bg-brand-tint text-brand hover:opacity-85"
                                    : "border border-control-border bg-card text-failed hover:bg-[#FAECEB]"
                                }`}
                              >
                                {agent.status === "DISABLED" ? "Enable" : "Disable"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Tab 2: Message Inbox */}
      {tab === "inbox" && (
        <section className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="rounded-[12px] border border-line bg-card p-3.5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquare size={15} className="text-brand" />
                <h2 className="text-[13px] font-semibold text-ink">Agent message & alert inbox</h2>
              </div>
              <div className="flex rounded-[9px] bg-bg p-[3px]">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "panic", label: "Urgent panic" },
                    { id: "unack", label: "Unacknowledged" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setInboxFilter(item.id)}
                    className={`rounded-[7px] px-2.5 py-1 text-[11px] font-medium ${
                      inboxFilter === item.id ? "bg-card text-ink" : "text-mut"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredInbox.length === 0 ? (
              <div className="py-10 text-center text-mut">No messages in this view yet.</div>
            ) : (
              <ul className="divide-y divide-line">
                {filteredInbox.map((msg: InboxMessage) => (
                  <li key={msg.id} className="py-3 first:pt-1 last:pb-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-ink">{msg.agentName ?? "Field agent"}</span>
                        {msg.agentCode && (
                          <span className="font-mono text-[11px] text-mut">{msg.agentCode}</span>
                        )}
                        {msg.pollingUnitCode && (
                          <span className="rounded-[6px] bg-subtle px-1.5 py-0.5 font-mono text-[10px] text-ink">
                            {msg.pollingUnitCode}
                          </span>
                        )}
                        <span
                          className={`rounded-[6px] px-1.5 py-0.5 text-[10px] font-medium ${
                            msg.direction === "INBOUND"
                              ? "bg-subtle text-ink"
                              : "bg-brand-tint text-brand"
                          }`}
                        >
                          {msg.direction === "INBOUND" ? "Inbound" : "Staff reply"} · {msg.channel}
                        </span>
                        {msg.quickStatus && (
                          <span className="rounded-[6px] bg-[#FDF3E3] px-1.5 py-0.5 text-[10px] font-medium text-review">
                            {msg.quickStatus}
                          </span>
                        )}
                        {msg.isUrgent && (
                          <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#FAECEB] px-1.5 py-0.5 text-[10px] font-semibold text-failed">
                            <ShieldAlert size={11} />
                            Urgent panic
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] tabular-nums text-mut">{fmtTime(msg.createdAt)}</span>
                    </div>

                    <p className="mt-1.5 text-[12px] text-ink">{msg.body}</p>

                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {msg.direction === "INBOUND" && (
                        <button
                          type="button"
                          onClick={() => setReplyAgentId(msg.agentId)}
                          className="rounded-[7px] border border-control-border bg-card px-2 py-1 text-[11px] font-medium text-ink hover:bg-subtle"
                        >
                          Reply
                        </button>
                      )}
                      {msg.direction === "INBOUND" && !msg.acknowledgedAt ? (
                        <button
                          type="button"
                          onClick={() => void acknowledgeMessage(msg.id)}
                          className="inline-flex items-center gap-1 rounded-[7px] bg-brand-tint px-2 py-1 text-[11px] font-medium text-brand hover:opacity-85"
                        >
                          <Check size={12} />
                          Acknowledge
                        </button>
                      ) : msg.acknowledgedAt ? (
                        <span className="text-[11px] text-mut">
                          Acknowledged {fmtTime(msg.acknowledgedAt)}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Staff Reply Composer */}
          <form
            onSubmit={sendReply}
            className="h-fit rounded-[12px] border border-line bg-card p-3.5 space-y-3"
          >
            <div>
              <h3 className="text-[13px] font-semibold text-ink">Send staff message</h3>
              <p className="text-[11px] text-mut">Direct control-room reply to a polling-unit agent.</p>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-mut" htmlFor="reply-agent-select">
                Recipient agent
              </label>
              <select
                id="reply-agent-select"
                value={replyAgentId}
                onChange={(e) => setReplyAgentId(e.target.value)}
                required
                className="h-8 w-full rounded-[10px] border border-control-border bg-card px-2.5 text-[12px] text-ink focus:border-brand focus:outline-none"
              >
                <option value="">Select an agent…</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.fullName} ({a.agentCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-mut" htmlFor="reply-body">
                Message
              </label>
              <textarea
                id="reply-body"
                rows={4}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder="Instructions or acknowledgement to field agent…"
                required
                className="w-full rounded-[10px] border border-control-border bg-card p-2.5 text-[12px] text-ink placeholder:text-mut focus:border-brand focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={replyBusy || !replyAgentId || !replyBody.trim()}
              className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-[10px] bg-brand px-3 text-[12px] font-medium text-white disabled:opacity-50"
            >
              <Send size={13} />
              {replyBusy ? "Sending…" : "Send message"}
            </button>
          </form>
        </section>
      )}

      {/* Tab 3: Live Feed & Map */}
      {tab === "live" && (
        <section className="grid gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="rounded-[12px] border border-line bg-card p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <MapPin size={14} className="text-brand" />
                <h2 className="text-[13px] font-semibold text-ink">Polling unit status map</h2>
              </div>
              <span className="text-[11px] tabular-nums text-mut">
                {overview?.puStatuses.length ?? 0} mapped units
              </span>
            </div>
            <NigeriaMap height={420} puStatuses={overview?.puStatuses} />
          </div>

          <div className="rounded-[12px] border border-line bg-card p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Activity size={14} className="text-brand" />
                <h2 className="text-[13px] font-semibold text-ink">Live control-room feed</h2>
              </div>
              <span className="text-[11px] text-mut">Check-ins, checkpoints, results, incidents</span>
            </div>

            {!overview || overview.liveFeed.length === 0 ? (
              <div className="py-12 text-center text-mut">
                No agent field events recorded for this election yet.
              </div>
            ) : (
              <ul className="max-h-[420px] divide-y divide-line overflow-y-auto pr-1">
                {overview.liveFeed.map((ev) => (
                  <li key={`${ev.kind}-${ev.id}`} className="py-2.5 first:pt-1 last:pb-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-[6px] px-1.5 py-0.5 text-[10px] font-semibold ${
                            FEED_KIND_STYLE[ev.kind] ?? "bg-subtle text-ink"
                          }`}
                        >
                          {ev.kind.replace("_", " ")}
                        </span>
                        <span className="font-medium text-ink">{ev.agentName}</span>
                        {ev.pollingUnitCode && (
                          <span className="font-mono text-[11px] text-mut">{ev.pollingUnitCode}</span>
                        )}
                        {ev.isUrgent && (
                          <span className="inline-flex items-center gap-0.5 rounded-[6px] bg-[#FAECEB] px-1.5 py-0.5 text-[10px] font-semibold text-failed">
                            <AlertTriangle size={10} />
                            Panic
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] tabular-nums text-mut">{fmtTime(ev.at)}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-mut">{ev.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Modal: Create Agent */}
      {showCreate && (
        <CreateAgentModal
          elections={elections}
          pollingUnits={pollingUnits}
          defaultElectionId={selectedElectionId}
          onClose={() => setShowCreate(false)}
          onCreated={async () => {
            setShowCreate(false);
            await refreshAll();
          }}
        />
      )}

      {/* Modal: Bulk Import CSV */}
      {showBulk && (
        <BulkImportModal
          elections={elections}
          defaultElectionId={selectedElectionId}
          onClose={() => setShowBulk(false)}
          onImported={async () => {
            await refreshAll();
          }}
        />
      )}

      {/* Modal: Assign PU */}
      {assignTarget && (
        <AssignPuModal
          agent={assignTarget}
          elections={elections}
          pollingUnits={pollingUnits}
          defaultElectionId={selectedElectionId}
          onClose={() => setAssignTarget(null)}
          onAssigned={async () => {
            setAssignTarget(null);
            await refreshAll();
          }}
        />
      )}

      {/* Modal: Agent Activity */}
      {(detailLoading || detailTarget) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-[12px] border border-line bg-card p-5">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <div>
                <h2 className="text-[14px] font-semibold text-ink">
                  {detailTarget ? `${detailTarget.agent.fullName} (${detailTarget.agent.agentCode})` : "Agent activity"}
                </h2>
                {detailTarget && (
                  <p className="text-[11px] text-mut">
                    Phone: {detailTarget.agent.phone ?? detailTarget.agent.phoneMasked} · Status: {detailTarget.agent.status}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailTarget(null);
                  setDetailLoading(false);
                }}
                aria-label="Close activity modal"
                className="rounded-[8px] p-1 text-mut hover:bg-subtle hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>

            {detailLoading || !detailTarget ? (
              <div className="py-10 text-center text-mut">Loading activity history…</div>
            ) : (
              <div className="mt-4 space-y-4">
                <div>
                  <h3 className="text-[12px] font-semibold text-ink">Check-ins ({detailTarget.checkins.length})</h3>
                  {detailTarget.checkins.length === 0 ? (
                    <p className="mt-1 text-[11px] text-mut">No check-ins recorded.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-[11px]">
                      {detailTarget.checkins.map((c) => (
                        <li key={c.id} className="flex items-center justify-between rounded-[8px] bg-subtle px-2.5 py-1.5">
                          <span>
                            <strong>{c.type}</strong>
                            {c.distanceMeters != null && ` · ${Math.round(c.distanceMeters)}m from PU`}
                            {c.isSuspicious && (
                              <span className="ml-2 rounded-[5px] bg-[#FAECEB] px-1.5 py-0.5 text-[10px] font-semibold text-failed">
                                GPS far
                              </span>
                            )}
                          </span>
                          <span className="tabular-nums text-mut">{fmtTime(c.createdAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="text-[12px] font-semibold text-ink">Checkpoints ({detailTarget.checkpoints.length})</h3>
                  {detailTarget.checkpoints.length === 0 ? (
                    <p className="mt-1 text-[11px] text-mut">No checkpoints reported.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-[11px]">
                      {detailTarget.checkpoints.map((cp) => (
                        <li key={cp.id} className="flex items-center justify-between rounded-[8px] bg-subtle px-2.5 py-1.5">
                          <span>
                            <strong>{cp.stage.replace(/_/g, " ")}</strong>
                            {cp.notes ? ` · ${cp.notes}` : ""}
                          </span>
                          <span className="tabular-nums text-mut">{fmtTime(cp.reportedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="text-[12px] font-semibold text-ink">Submitted results ({detailTarget.results.length})</h3>
                  {detailTarget.results.length === 0 ? (
                    <p className="mt-1 text-[11px] text-mut">No result sheets submitted.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-[11px]">
                      {detailTarget.results.map((r) => (
                        <li key={r.id} className="flex items-center justify-between rounded-[8px] bg-subtle px-2.5 py-1.5">
                          <span>
                            <strong>{r.status}</strong> · {r.totalBallotsCast} cast ({r.validVotes} valid)
                            {r.isFlaggedSuspicious && (
                              <span className="ml-2 rounded-[5px] bg-[#FBF0E4] px-1.5 py-0.5 text-[10px] font-semibold text-flagged">
                                {r.suspiciousFlags.join(", ") || "Flagged"}
                              </span>
                            )}
                          </span>
                          <span className="tabular-nums text-mut">{fmtTime(r.submittedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <h3 className="text-[12px] font-semibold text-ink">Incidents ({detailTarget.incidents.length})</h3>
                  {detailTarget.incidents.length === 0 ? (
                    <p className="mt-1 text-[11px] text-mut">No incidents filed.</p>
                  ) : (
                    <ul className="mt-1.5 space-y-1 text-[11px]">
                      {detailTarget.incidents.map((inc) => (
                        <li key={inc.id} className="flex items-center justify-between rounded-[8px] bg-subtle px-2.5 py-1.5">
                          <span>
                            <strong>{inc.severity}</strong> · {inc.category}: {inc.description}
                          </span>
                          <span className="tabular-nums text-mut">{fmtTime(inc.reportedAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function CreateAgentModal({
  elections,
  pollingUnits,
  defaultElectionId,
  onClose,
  onCreated,
}: {
  elections: ElectionOption[];
  pollingUnits: PollingUnitOption[];
  defaultElectionId: string;
  onClose: () => void;
  onCreated: () => Promise<void>;
}) {
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"INVITED" | "ACTIVE">("INVITED");
  const [electionId, setElectionId] = useState(defaultElectionId);
  const [puQuery, setPuQuery] = useState("");
  const [pollingUnitId, setPollingUnitId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const filteredPus = useMemo(() => {
    const q = puQuery.trim().toLowerCase();
    if (!q) return pollingUnits.slice(0, 60);
    return pollingUnits
      .filter((p) => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q))
      .slice(0, 60);
  }, [pollingUnits, puQuery]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setSaving(true);
    try {
      await adminMutate("/agents", {
        method: "POST",
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          password: password || undefined,
          status,
          electionId: electionId && pollingUnitId ? electionId : undefined,
          pollingUnitId: electionId && pollingUnitId ? pollingUnitId : undefined,
          notes: notes.trim() || undefined,
        }),
      });
      await onCreated();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to create agent");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <form
        onSubmit={submit}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[12px] border border-line bg-card p-5 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <h2 className="text-[14px] font-semibold text-ink">Register polling unit agent</h2>
          <button type="button" onClick={onClose} aria-label="Close modal" className="text-mut hover:text-ink">
            <X size={16} />
          </button>
        </div>

        {err && <div className="rounded-[8px] bg-[#FAECEB] px-3 py-2 text-[11px] text-failed">{err}</div>}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-mut">Full name *</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Amina Danjuma"
              className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-mut">Phone number *</label>
            <input
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+2348012345678"
              className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-mut">Portal email (optional)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="agent@example.org"
              className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-mut">Initial password (optional)</label>
            <input
              type="password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 chars if portal login needed"
              className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-mut">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as "INVITED" | "ACTIVE")}
              className="h-8 w-full rounded-[9px] border border-control-border bg-card px-2.5 text-[12px] focus:border-brand focus:outline-none"
            >
              <option value="INVITED">Invited</option>
              <option value="ACTIVE">Active</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-mut">Election assignment</label>
            <select
              value={electionId}
              onChange={(e) => setElectionId(e.target.value)}
              className="h-8 w-full rounded-[9px] border border-control-border bg-card px-2.5 text-[12px] focus:border-brand focus:outline-none"
            >
              <option value="">Assign later…</option>
              {elections.map((el) => (
                <option key={el.id} value={el.id}>
                  {el.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {electionId && (
          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-mut">Polling unit</label>
            <input
              type="search"
              value={puQuery}
              onChange={(e) => setPuQuery(e.target.value)}
              placeholder="Filter polling units by code or name…"
              className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
            />
            <select
              value={pollingUnitId}
              onChange={(e) => setPollingUnitId(e.target.value)}
              className="h-8 w-full rounded-[9px] border border-control-border bg-card px-2.5 text-[12px] focus:border-brand focus:outline-none"
            >
              <option value="">Select polling unit…</option>
              {filteredPus.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {p.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1 block text-[11px] font-medium text-mut">Control-room notes</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ward supervisor or briefing notes"
            className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-[9px] border border-control-border px-3 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-8 rounded-[9px] bg-brand px-4 text-[12px] font-medium text-white disabled:opacity-50"
          >
            {saving ? "Saving…" : "Create agent"}
          </button>
        </div>
      </form>
    </div>
  );
}

function AssignPuModal({
  agent,
  elections,
  pollingUnits,
  defaultElectionId,
  onClose,
  onAssigned,
}: {
  agent: AgentDirectoryRow;
  elections: ElectionOption[];
  pollingUnits: PollingUnitOption[];
  defaultElectionId: string;
  onClose: () => void;
  onAssigned: () => Promise<void>;
}) {
  const [electionId, setElectionId] = useState(defaultElectionId || elections[0]?.id || "");
  const [puQuery, setPuQuery] = useState("");
  const [pollingUnitId, setPollingUnitId] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const filteredPus = useMemo(() => {
    const q = puQuery.trim().toLowerCase();
    if (!q) return pollingUnits.slice(0, 60);
    return pollingUnits
      .filter((p) => p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q))
      .slice(0, 60);
  }, [pollingUnits, puQuery]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!electionId || !pollingUnitId) return;
    setErr(null);
    setSaving(true);
    try {
      await adminMutate(`/agents/${agent.id}/assign`, {
        method: "POST",
        body: JSON.stringify({ electionId, pollingUnitId, notes: notes.trim() || undefined }),
      });
      await onAssigned();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to assign polling unit");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-[12px] border border-line bg-card p-5 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Assign polling unit</h2>
            <p className="text-[11px] text-mut">{agent.fullName} ({agent.agentCode})</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal" className="text-mut hover:text-ink">
            <X size={16} />
          </button>
        </div>

        {err && <div className="rounded-[8px] bg-[#FAECEB] px-3 py-2 text-[11px] text-failed">{err}</div>}

        <div>
          <label className="mb-1 block text-[11px] font-medium text-mut">Election *</label>
          <select
            required
            value={electionId}
            onChange={(e) => setElectionId(e.target.value)}
            className="h-8 w-full rounded-[9px] border border-control-border bg-card px-2.5 text-[12px] focus:border-brand focus:outline-none"
          >
            <option value="">Select election…</option>
            {elections.map((el) => (
              <option key={el.id} value={el.id}>
                {el.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium text-mut">Polling unit *</label>
          <input
            type="search"
            value={puQuery}
            onChange={(e) => setPuQuery(e.target.value)}
            placeholder="Search PU code or name…"
            className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
          />
          <select
            required
            value={pollingUnitId}
            onChange={(e) => setPollingUnitId(e.target.value)}
            className="h-8 w-full rounded-[9px] border border-control-border bg-card px-2.5 text-[12px] focus:border-brand focus:outline-none"
          >
            <option value="">Select polling unit…</option>
            {filteredPus.map((p) => (
              <option key={p.id} value={p.id}>
                {p.code} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-mut">Assignment notes</label>
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional deployment notes"
            className="h-8 w-full rounded-[9px] border border-control-border px-2.5 text-[12px] focus:border-brand focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-[9px] border border-control-border px-3 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="h-8 rounded-[9px] bg-brand px-4 text-[12px] font-medium text-white disabled:opacity-50"
          >
            {saving ? "Assigning…" : "Save assignment"}
          </button>
        </div>
      </form>
    </div>
  );
}

function BulkImportModal({
  elections,
  defaultElectionId,
  onClose,
  onImported,
}: {
  elections: ElectionOption[];
  defaultElectionId: string;
  onClose: () => void;
  onImported: () => Promise<void>;
}) {
  const [electionId, setElectionId] = useState(defaultElectionId);
  const [csvText, setCsvText] = useState(
    "fullName,phone,email,pollingUnitCode,status,notes\n",
  );
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{
    imported: number;
    errorRows: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const txt = await file.text();
    setCsvText(txt);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await adminMutate<{
        imported: number;
        errorRows: number;
        errors: Array<{ row: number; message: string }>;
      }>("/agents/bulk-import", {
        method: "POST",
        body: JSON.stringify({
          csv: csvText,
          electionId: electionId || undefined,
        }),
      });
      setResult(res);
      await onImported();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "CSV import failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <form
        onSubmit={submit}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[12px] border border-line bg-card p-5 space-y-3"
      >
        <div className="flex items-center justify-between border-b border-line pb-2.5">
          <div>
            <h2 className="text-[14px] font-semibold text-ink">Bulk import agents (CSV)</h2>
            <p className="text-[11px] text-mut">
              Columns: <code className="font-mono">fullName,phone,email,pollingUnitCode,status,notes</code>
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal" className="text-mut hover:text-ink">
            <X size={16} />
          </button>
        </div>

        {err && <div className="rounded-[8px] bg-[#FAECEB] px-3 py-2 text-[11px] text-failed">{err}</div>}

        {result && (
          <div className="rounded-[10px] border border-line bg-subtle p-3 text-[11px] space-y-1">
            <div className="font-semibold text-ink">
              Imported {result.imported} agents · {result.errorRows} skipped rows
            </div>
            {result.errors.slice(0, 8).map((rowErr) => (
              <div key={rowErr.row} className="text-failed">
                Row {rowErr.row}: {rowErr.message}
              </div>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-[11px] font-medium text-mut">Assign to election</label>
            <select
              value={electionId}
              onChange={(e) => setElectionId(e.target.value)}
              className="h-8 w-full rounded-[9px] border border-control-border bg-card px-2.5 text-[12px] focus:border-brand focus:outline-none"
            >
              <option value="">No automatic assignment</option>
              {elections.map((el) => (
                <option key={el.id} value={el.id}>
                  {el.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-mut">Upload CSV file</label>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={(e) => void onFile(e)}
              className="block w-full text-[11px] text-mut file:mr-2 file:rounded-[7px] file:border file:border-control-border file:bg-card file:px-2.5 file:py-1 file:text-[11px] file:text-ink"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-mut">CSV content</label>
          <textarea
            rows={7}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            required
            className="w-full rounded-[10px] border border-control-border bg-card p-2.5 font-mono text-[11px] text-ink focus:border-brand focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-[9px] border border-control-border px-3 text-[12px] font-medium text-ink hover:bg-subtle"
          >
            Close
          </button>
          <button
            type="submit"
            disabled={busy}
            className="h-8 rounded-[9px] bg-brand px-4 text-[12px] font-medium text-white disabled:opacity-50"
          >
            {busy ? "Importing…" : "Import CSV"}
          </button>
        </div>
      </form>
    </div>
  );
}
