"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  Clock3,
  Cloud,
  CloudOff,
  MapPin,
  MessageSquareText,
  RefreshCw,
  Send,
  ShieldAlert,
  Vote,
} from "lucide-react";
import { validateResultArithmetic } from "@ewn/domain";
import type { IncidentCategory, IncidentSeverity } from "@ewn/contracts";
import { agentApi } from "@/lib/agent-api";
import { synchronizeAgentQueue } from "@/lib/agent-sync";
import {
  cacheAgentValue,
  getCachedAgentValue,
  listAgentQueue,
  saveAgentQueueItem,
  type AgentOfflineRecord,
  type AgentQueueKind,
} from "@/lib/agent-offline";

interface AgentBallotOption {
  candidateId: string;
  candidateName: string;
  partyId: string | null;
  partyName: string | null;
  partyAbbreviation: string | null;
}

interface AgentAssignment {
  id: string;
  electionId: string;
  electionName: string;
  electionStatus: string;
  pollingUnitId: string;
  pollingUnit: { id: string; name: string; code: string; registeredVoters: number };
  contestId: string | null;
  contests: Array<{ id: string; name: string }>;
  ballotOptions: AgentBallotOption[];
}

interface AgentProfile {
  agent: { id: string; userId: string; fullName: string; agentCode: string; status: string };
  assignments: AgentAssignment[];
}

interface AgentMessage {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  body: string;
  isPanic: boolean;
  createdAt: string;
}

type PageTab = "status" | "result" | "incident" | "messages";
type EvidenceMeta = NonNullable<AgentOfflineRecord["evidenceMeta"]>;

const PROFILE_KEY = "profile:";
const MESSAGES_KEY = "messages";
const CATEGORIES: IncidentCategory[] = [
  "VIOLENCE", "INTIMIDATION", "VOTER_SUPPRESSION_ALLEGATION", "VOTE_BUYING_ALLEGATION",
  "BALLOT_INTERFERENCE", "PROCEDURAL_IRREGULARITY", "POLLING_DISRUPTION", "LOGISTICS_ISSUE",
  "ACCESSIBILITY_ISSUE", "EQUIPMENT_MALFUNCTION", "SECURITY_CONCERN", "OTHER",
];
const SEVERITIES: IncidentSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

function uuid() {
  return crypto.randomUUID();
}

function currentTime() {
  return Date.now();
}

function numberValue(value: string) {
  return /^\d+$/.test(value) ? Number(value) : 0;
}

function formatLabel(value: string) {
  return value.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getLocation(): Promise<{ latitude: number; longitude: number; gpsAccuracyMeters?: number }> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location services are unavailable in this browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({
        latitude: coords.latitude,
        longitude: coords.longitude,
        gpsAccuracyMeters: coords.accuracy,
      }),
      (error) => reject(new Error(error.message || "Location permission is required for check-in.")),
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 },
    );
  });
}

function TabButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`min-h-10 rounded-lg px-3 text-xs font-semibold transition ${
        active ? "bg-[#15803D] text-white" : "bg-white text-[#46544A] hover:bg-[#EEF4EF]"
      }`}
    >
      {label}
    </button>
  );
}

function Field({
  label,
  value,
  onChange,
  numeric = false,
  multiline = false,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  numeric?: boolean;
  multiline?: boolean;
  required?: boolean;
}) {
  const classes = "w-full rounded-lg border border-[#D5DED6] bg-white px-3 py-2.5 text-sm text-[#203126] outline-none focus:border-[#15803D]";
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold text-[#4D5C50]">{label}{required ? " *" : ""}</span>
      {multiline ? (
        <textarea required={required} rows={4} value={value} onChange={(event) => onChange(event.target.value)} className={`${classes} min-h-24`} />
      ) : (
        <input required={required} type={numeric ? "text" : "text"} inputMode={numeric ? "numeric" : "text"} value={value} onChange={(event) => onChange(numeric ? event.target.value.replace(/[^\d]/g, "") : event.target.value)} className={classes} />
      )}
    </label>
  );
}

export default function AgentPortal() {
  const router = useRouter();
  const [profile, setProfile] = useState<AgentProfile | null>(null);
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [queue, setQueue] = useState<AgentOfflineRecord[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [tab, setTab] = useState<PageTab>("status");
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const [checkinType, setCheckinType] = useState<"CHECK_IN" | "CHECK_OUT">("CHECK_IN");
  const [checkpoint, setCheckpoint] = useState("ARRIVAL");
  const [resultValues, setResultValues] = useState({ accredited: "", ballots: "", invalid: "", rejected: "" });
  const [partyCounts, setPartyCounts] = useState<Record<string, string>>({});
  const [resultPhoto, setResultPhoto] = useState<File | null>(null);
  const [incidentCategory, setIncidentCategory] = useState<IncidentCategory>("PROCEDURAL_IRREGULARITY");
  const [severity, setSeverity] = useState<IncidentSeverity>("MEDIUM");
  const [incidentDescription, setIncidentDescription] = useState("");
  const [incidentEvidence, setIncidentEvidence] = useState<File | null>(null);
  const [messageBody, setMessageBody] = useState("");
  const ownerIdRef = useRef<string | null>(null);

  const assignments = profile?.assignments ?? [];
  const assignment = assignments.find((item) => item.id === selectedId) ?? assignments[0] ?? null;
  const partyOptions = useMemo(() => {
    const groups = new Map<string, { key: string; label: string; candidateId: string }>();
    for (const option of assignment?.ballotOptions ?? []) {
      const key = option.partyId ?? option.partyAbbreviation ?? option.candidateId;
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          label: option.partyAbbreviation ?? option.partyName ?? option.candidateName,
          candidateId: option.candidateId,
        });
      }
    }
    return [...groups.values()];
  }, [assignment]);

  function selectAssignment(id: string) {
    setSelectedId(id);
    setResultValues({ accredited: "", ballots: "", invalid: "", rejected: "" });
    setPartyCounts({});
    setResultPhoto(null);
    setIncidentDescription("");
    setIncidentEvidence(null);
  }

  const refreshQueue = useCallback(async () => {
    setQueue(await listAgentQueue());
  }, []);

  const refreshMessages = useCallback(async () => {
    const ownerId = ownerIdRef.current;
    if (!ownerId) return;
    const cacheKey = `${MESSAGES_KEY}:${ownerId}`;
    const cached = await getCachedAgentValue<AgentMessage[]>(cacheKey);
    if (cached) setMessages(cached);
    try {
      const latest = await agentApi<AgentMessage[]>("/agents/messages");
      setMessages(latest);
      await cacheAgentValue(cacheKey, latest);
    } catch {
      if (!cached) setMessages([]);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    let localUserId: string | null = null;
    try {
      localUserId = JSON.parse(localStorage.getItem("ewn.user") ?? "null")?.id ?? null;
    } catch {
      localUserId = null;
    }
    try {
      const cached = localUserId ? await getCachedAgentValue<AgentProfile>(`${PROFILE_KEY}${localUserId}`) : null;
      if (cached && cached.agent.userId === localUserId) {
        ownerIdRef.current = cached.agent.userId;
        setProfile(cached);
        setSelectedId((id) => id || cached.assignments[0]?.id || "");
      }
      const user = await agentApi<{ id: string; roles?: string[] }>("/auth/me");
      if (!user.roles?.includes("POLLING_UNIT_AGENT")) {
        router.replace("/observer");
        return;
      }
      const latest = await agentApi<AgentProfile>("/agents/me");
      ownerIdRef.current = user.id;
      setProfile(latest);
      await cacheAgentValue(`${PROFILE_KEY}${user.id}`, latest);
      setSelectedId((id) => latest.assignments.some((item) => item.id === id) ? id : latest.assignments[0]?.id ?? "");
    } catch {
      const cached = localUserId ? await getCachedAgentValue<AgentProfile>(`${PROFILE_KEY}${localUserId}`).catch(() => null) : null;
      if (!cached || cached.agent.userId !== localUserId) setNotice("Connect to the internet once to load your assigned polling unit.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  const syncPending = useCallback(async () => {
    setBusy(true);
    try {
      const summary = await synchronizeAgentQueue();
      await refreshQueue();
      if (summary.attempted) {
        setNotice(`Sync finished: ${summary.received} received, ${summary.duplicate} duplicate, ${summary.failed} failed.`);
      }
      await refreshMessages();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not synchronize saved activity.");
    } finally {
      setBusy(false);
    }
  }, [refreshMessages, refreshQueue]);

  useEffect(() => {
    void Promise.resolve().then(() => Promise.all([loadProfile(), refreshQueue(), refreshMessages()]));
    const handleOnline = () => {
      setOnline(true);
      void syncPending();
    };
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    if (navigator.onLine) void Promise.resolve().then(syncPending);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [loadProfile, refreshMessages, refreshQueue, syncPending]);

  useEffect(() => {
    if (profile?.agent.userId) void refreshMessages();
  }, [profile, refreshMessages]);

  const pendingCount = queue.filter((item) => item.state !== "RECEIVED_BY_SERVER").length;
  const validVotes = partyOptions.reduce((sum, item) => sum + numberValue(partyCounts[item.key] ?? ""), 0);
  const candidateVotes = partyOptions.map((item) => ({
    candidateId: item.candidateId,
    votes: numberValue(partyCounts[item.key] ?? ""),
  }));
  const arithmetic = validateResultArithmetic({
    registeredVoters: assignment?.pollingUnit.registeredVoters ?? 0,
    accreditedVoters: numberValue(resultValues.accredited),
    totalBallotsCast: numberValue(resultValues.ballots),
    validVotes,
    invalidVotes: numberValue(resultValues.invalid),
    rejectedBallots: numberValue(resultValues.rejected),
    candidateVotes,
  });

  async function queueSubmission(
    kind: AgentQueueKind,
    payload: Record<string, unknown>,
    evidence?: File | null,
    evidenceType?: EvidenceMeta["type"],
  ) {
    const clientId = String(payload.clientId);
    const item: AgentOfflineRecord = {
      clientId,
      ownerUserId: profile?.agent.userId ?? "",
      kind,
      payload,
      state: "WAITING_TO_SYNCHRONIZE",
      createdAt: currentTime(),
      updatedAt: currentTime(),
      evidence: evidence ?? undefined,
      evidenceId: undefined,
      evidenceMeta: evidence && evidenceType ? {
        fileName: evidence.name,
        mimeType: evidence.type || (evidenceType === "AUDIO" ? "audio/webm" : "image/jpeg"),
        type: evidenceType,
        capturedAt: new Date().toISOString(),
      } : undefined,
    };
    await saveAgentQueueItem(item);
    await refreshQueue();
    if (navigator.onLine) await syncPending();
    else setNotice("Saved securely on this device. It will sync automatically when the connection returns.");
  }

  async function submitCheckin() {
    if (!assignment) return;
    setBusy(true);
    setNotice("");
    try {
      const location = await getLocation();
      const clientId = uuid();
      await queueSubmission("AGENT_CHECK_IN", {
        clientId,
        type: checkinType,
        electionId: assignment.electionId,
        pollingUnitId: assignment.pollingUnitId,
        ...location,
        occurredAt: new Date().toISOString(),
        channel: "WEB",
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not capture location.");
    } finally {
      setBusy(false);
    }
  }

  async function submitCheckpoint() {
    if (!assignment) return;
    try {
      const clientId = uuid();
      await queueSubmission("AGENT_CHECKPOINT", {
        clientId,
        checkpointType: checkpoint,
        electionId: assignment.electionId,
        pollingUnitId: assignment.pollingUnitId,
        occurredAt: new Date().toISOString(),
        channel: "WEB",
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save checkpoint.");
    }
  }

  async function submitResult() {
    if (!assignment || !resultPhoto) {
      setNotice("A photo of the official result sheet is required.");
      return;
    }
    if (!arithmetic.ok) {
      setNotice(arithmetic.issues.map((issue) => issue.message).join(" "));
      return;
    }
    const clientId = uuid();
    const contestId = assignment.contestId ?? assignment.contests[0]?.id;
    if (!contestId) {
      setNotice("The assigned election has no contest configured. Contact the control room.");
      return;
    }
    setBusy(true);
    try {
      await queueSubmission("RESULT", {
        clientId,
        electionId: assignment.electionId,
        contestId,
        pollingUnitId: assignment.pollingUnitId,
        registeredVoters: assignment.pollingUnit.registeredVoters,
        accreditedVoters: numberValue(resultValues.accredited),
        totalBallotsCast: numberValue(resultValues.ballots),
        validVotes,
        invalidVotes: numberValue(resultValues.invalid),
        rejectedBallots: numberValue(resultValues.rejected),
        candidateVotes,
        observerNotes: "Submitted by polling-unit agent",
        source: "OFFLINE_SYNC",
        submittedAt: new Date().toISOString(),
      }, resultPhoto, "RESULT_SHEET");
      setResultPhoto(null);
      setPartyCounts({});
      setResultValues({ accredited: "", ballots: "", invalid: "", rejected: "" });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save result.");
    } finally {
      setBusy(false);
    }
  }

  async function submitIncident() {
    if (!assignment || incidentDescription.trim().length < 5) {
      setNotice("Describe the incident in at least five characters.");
      return;
    }
    const clientId = uuid();
    setBusy(true);
    try {
      await queueSubmission("INCIDENT", {
        clientId,
        electionId: assignment.electionId,
        pollingUnitId: assignment.pollingUnitId,
        category: incidentCategory,
        severity,
        title: `${formatLabel(incidentCategory)} at ${assignment.pollingUnit.code}`,
        description: incidentDescription.trim(),
        isUrgent: severity === "HIGH" || severity === "CRITICAL",
        isPanic: false,
        source: "OFFLINE_SYNC",
        occurredAt: new Date().toISOString(),
      }, incidentEvidence, incidentEvidence?.type.startsWith("audio/") ? "AUDIO" : "IMAGE");
      setIncidentDescription("");
      setIncidentEvidence(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save incident.");
    } finally {
      setBusy(false);
    }
  }

  async function submitMessage(body: string, quickStatus?: string, panic = false) {
    if (!assignment || (!panic && !body.trim())) return;
    const clientId = uuid();
    try {
      await queueSubmission("AGENT_MESSAGE", {
        clientId,
        electionId: assignment.electionId,
        pollingUnitId: assignment.pollingUnitId,
        body: body.trim() || "URGENT: I need assistance at my polling unit.",
        quickStatus: panic ? "PANIC" : quickStatus,
        isUrgent: panic,
        isPanic: panic,
        channel: "WEB",
      });
      setMessageBody("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save message.");
    }
  }

  function fileSelected(file: File | undefined, type: "RESULT_SHEET" | "IMAGE" | "AUDIO", setFile: (value: File | null) => void) {
    if (!file) return;
    if (file.size > 15_000_000) {
      setNotice("Evidence must be smaller than 15 MB to keep offline sync reliable.");
      return;
    }
    if (type === "AUDIO" ? !file.type.startsWith("audio/") : !file.type.startsWith("image/")) {
      setNotice(type === "AUDIO" ? "Choose an audio file." : "Choose an image file.");
      return;
    }
    setNotice("");
    setFile(file);
  }

  if (loading && !profile) {
    return <main className="flex min-h-dvh items-center justify-center bg-[#F6F8F6] text-sm text-[#46544A]">Loading assigned polling unit…</main>;
  }

  return (
    <main className="min-h-dvh bg-[#F6F8F6] text-[#243329]">
      <header className="border-b border-[#DCE5DD] bg-white px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.14em] text-[#15803D]">SEMS · Field Agent</div>
            <div className="mt-0.5 text-sm font-semibold">{profile?.agent.fullName ?? "Polling-unit agent"}</div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${online ? "bg-[#E7F4EA] text-[#15803D]" : "bg-[#F1F1ED] text-[#6D746F]"}`}>
              {online ? <Cloud size={13} /> : <CloudOff size={13} />}{online ? "Online" : "Offline"}
            </span>
            <button type="button" onClick={() => void syncPending()} disabled={busy} className="flex min-h-9 items-center gap-1.5 rounded-lg bg-[#15803D] px-3 text-xs font-semibold text-white disabled:opacity-50">
              <RefreshCw size={13} className={busy ? "animate-spin" : ""} />Sync {pendingCount ? `(${pendingCount})` : ""}
            </button>
            <button type="button" onClick={async () => {
              await fetch("/api/v1/auth/logout", { method: "POST" }).catch(() => undefined);
              localStorage.removeItem("ewn.user");
              router.replace("/auth");
            }} className="min-h-9 rounded-lg border border-[#D5DED6] px-3 text-xs font-semibold text-[#59665C]">Sign out</button>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-4 p-4 md:grid-cols-[minmax(0,1fr)_280px] md:p-6">
        <section className="min-w-0">
          {assignments.length > 1 && (
            <label className="mb-3 block">
              <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-[#6B776D]">Assigned polling unit</span>
              <select value={assignment?.id ?? ""} onChange={(event) => selectAssignment(event.target.value)} className="min-h-11 w-full rounded-lg border border-[#D5DED6] bg-white px-3 text-sm">
                {assignments.map((item) => <option key={item.id} value={item.id}>{item.pollingUnit.code} · {item.electionName}</option>)}
              </select>
            </label>
          )}

          {assignment ? (
            <div className="mb-4 rounded-xl border border-[#DCE5DD] bg-white p-3.5">
              <div className="flex items-start gap-2.5">
                <MapPin size={16} className="mt-0.5 shrink-0 text-[#15803D]" />
                <div>
                  <div className="text-sm font-bold">{assignment.pollingUnit.name}</div>
                  <div className="mt-0.5 text-xs text-[#68746A]">{assignment.pollingUnit.code} · {assignment.electionName}</div>
                </div>
              </div>
            </div>
          ) : (
            <div className="mb-4 rounded-xl border border-[#E8D6C7] bg-[#FFF9F2] p-4 text-sm text-[#80542F]">
              No active assignment is available. You can only submit for a polling unit assigned by control-room staff.
            </div>
          )}

          <nav aria-label="Agent actions" className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <TabButton active={tab === "status"} label="Check-in & status" onClick={() => setTab("status")} />
            <TabButton active={tab === "result"} label="Submit result" onClick={() => setTab("result")} />
            <TabButton active={tab === "incident"} label="Incident" onClick={() => setTab("incident")} />
            <TabButton active={tab === "messages"} label="Messages" onClick={() => setTab("messages")} />
          </nav>

          {notice && <div role="status" className="mb-3 rounded-lg border border-[#D7E5D9] bg-[#EDF6EF] px-3 py-2.5 text-xs text-[#285635]">{notice}</div>}

          {!assignment ? null : tab === "status" ? (
            <div className="space-y-3">
              <Panel title="Attendance check-in" icon={<MapPin size={16} />}>
                <p className="mb-3 text-xs leading-5 text-[#6A766C]">SEMS captures the time and requests your location when you check in or out. Activity is saved offline if needed.</p>
                <div className="mb-3 grid grid-cols-2 gap-2">
                  {(["CHECK_IN", "CHECK_OUT"] as const).map((value) => (
                    <button key={value} type="button" onClick={() => setCheckinType(value)} className={`min-h-10 rounded-lg border px-3 text-xs font-semibold ${checkinType === value ? "border-[#15803D] bg-[#E8F4EA] text-[#146B35]" : "border-[#D5DED6] bg-white text-[#59665C]"}`}>
                      {value === "CHECK_IN" ? "Check in" : "Check out"}
                    </button>
                  ))}
                </div>
                <PrimaryButton disabled={busy} onClick={() => void submitCheckin()}>{busy ? "Saving…" : `Record ${checkinType === "CHECK_IN" ? "check-in" : "check-out"}`}</PrimaryButton>
              </Panel>
              <Panel title="Polling-day checkpoint" icon={<Clock3 size={16} />}>
                <label className="mb-3 block">
                  <span className="mb-1.5 block text-xs font-semibold text-[#4D5C50]">Checkpoint</span>
                  <select value={checkpoint} onChange={(event) => setCheckpoint(event.target.value)} className="min-h-11 w-full rounded-lg border border-[#D5DED6] bg-white px-3 text-sm">
                    <option value="ARRIVAL">Arrival</option>
                    <option value="MATERIALS_ARRIVED">Materials arrived</option>
                    <option value="ACCREDITATION_STARTED">Accreditation started</option>
                    <option value="VOTING_STARTED">Voting started</option>
                    <option value="VOTING_CLOSED">Voting closed</option>
                    <option value="COUNTING_STARTED">Counting started</option>
                    <option value="COUNTING_ENDED">Counting ended</option>
                  </select>
                </label>
                <PrimaryButton disabled={busy} onClick={() => void submitCheckpoint()}>Save checkpoint</PrimaryButton>
              </Panel>
            </div>
          ) : tab === "result" ? (
            <Panel title="Party-by-party result" icon={<Vote size={16} />}>
              <p className="mb-3 text-xs text-[#6A766C]">Result submissions are held for arithmetic checks and human verification. They do not appear in the public view automatically.</p>
              {partyOptions.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {partyOptions.map((party) => (
                    <Field key={party.key} label={party.label} numeric value={partyCounts[party.key] ?? ""} onChange={(value) => setPartyCounts((previous) => ({ ...previous, [party.key]: value }))} />
                  ))}
                </div>
              ) : <p className="text-sm text-[#9A453B]">Ballot options are not configured for this assignment.</p>}
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Field label="Accredited voters" numeric value={resultValues.accredited} onChange={(value) => setResultValues((v) => ({ ...v, accredited: value }))} required />
                <Field label="Total ballots cast" numeric value={resultValues.ballots} onChange={(value) => setResultValues((v) => ({ ...v, ballots: value }))} required />
                <Field label="Invalid votes" numeric value={resultValues.invalid} onChange={(value) => setResultValues((v) => ({ ...v, invalid: value }))} required />
                <Field label="Rejected ballots" numeric value={resultValues.rejected} onChange={(value) => setResultValues((v) => ({ ...v, rejected: value }))} required />
              </div>
              <div className={`my-3 rounded-lg px-3 py-2 text-xs font-semibold ${arithmetic.ok ? "bg-[#E8F4EA] text-[#146B35]" : "bg-[#FFF5EA] text-[#815A34]"}`}>
                {arithmetic.ok ? `Arithmetic check passed · ${validVotes} valid votes` : arithmetic.issues[0]?.message ?? "Complete the figures to check arithmetic."}
              </div>
              <label className="mb-3 block space-y-1.5">
                <span className="text-xs font-semibold text-[#4D5C50]">Official result sheet photo *</span>
                <input type="file" accept="image/*" capture="environment" onChange={(event) => fileSelected(event.target.files?.[0], "RESULT_SHEET", setResultPhoto)} className="block w-full text-xs text-[#59665C] file:mr-2 file:min-h-10 file:rounded-lg file:border-0 file:bg-[#E8F4EA] file:px-3 file:font-semibold file:text-[#146B35]" />
                {resultPhoto && <span className="block text-xs text-[#15803D]">{resultPhoto.name} · {(resultPhoto.size / 1024 / 1024).toFixed(1)} MB</span>}
              </label>
              <PrimaryButton disabled={busy || !resultPhoto || !arithmetic.ok || partyOptions.length === 0} onClick={() => void submitResult()}>
                {busy ? "Saving…" : "Save result & submit for verification"}
              </PrimaryButton>
            </Panel>
          ) : tab === "incident" ? (
            <Panel title="Incident report" icon={<AlertTriangle size={16} />}>
              <label className="mb-3 block">
                <span className="mb-1.5 block text-xs font-semibold text-[#4D5C50]">Category</span>
                <select value={incidentCategory} onChange={(event) => setIncidentCategory(event.target.value as IncidentCategory)} className="min-h-11 w-full rounded-lg border border-[#D5DED6] bg-white px-3 text-sm">
                  {CATEGORIES.map((item) => <option key={item} value={item}>{formatLabel(item)}</option>)}
                </select>
              </label>
              <label className="mb-3 block">
                <span className="mb-1.5 block text-xs font-semibold text-[#4D5C50]">Severity</span>
                <select value={severity} onChange={(event) => setSeverity(event.target.value as IncidentSeverity)} className="min-h-11 w-full rounded-lg border border-[#D5DED6] bg-white px-3 text-sm">
                  {SEVERITIES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
              </label>
              <div className="mb-3"><Field label="Description" value={incidentDescription} onChange={setIncidentDescription} multiline required /></div>
              <label className="mb-3 block space-y-1.5">
                <span className="text-xs font-semibold text-[#4D5C50]">Optional photo or audio evidence</span>
                <input type="file" accept="image/*,audio/*" capture="environment" onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) fileSelected(file, file.type.startsWith("audio/") ? "AUDIO" : "IMAGE", setIncidentEvidence);
                }} className="block w-full text-xs text-[#59665C] file:mr-2 file:min-h-10 file:rounded-lg file:border-0 file:bg-[#E8F4EA] file:px-3 file:font-semibold file:text-[#146B35]" />
                {incidentEvidence && <span className="block text-xs text-[#15803D]">{incidentEvidence.name}</span>}
              </label>
              <p className="mb-3 rounded-lg bg-[#F5F5F1] p-2.5 text-xs text-[#68746A]">Incident reports remain private allegations until reviewed. High and critical severity reports are marked urgent.</p>
              <PrimaryButton disabled={busy || incidentDescription.trim().length < 5} onClick={() => void submitIncident()}>{busy ? "Saving…" : "Save incident report"}</PrimaryButton>
            </Panel>
          ) : (
            <Panel title="Control-room messages" icon={<MessageSquareText size={16} />}>
              <div className="mb-3 flex flex-wrap gap-2">
                {[
                  ["All safe", "Polling unit activity is safe and orderly."],
                  ["Materials delayed", "Polling materials are delayed. Please advise."],
                  ["Accreditation ongoing", "Voter accreditation is ongoing."],
                  ["Voting ongoing", "Voting is ongoing at my assigned polling unit."],
                  ["Counting started", "Counting has started at my assigned polling unit."],
                ].map(([label, body]) => (
                  <button key={label} type="button" onClick={() => void submitMessage(body, label.toUpperCase().replace(/ /g, "_"))} className="min-h-9 rounded-full border border-[#D5DED6] bg-white px-3 text-[11px] font-semibold text-[#46544A] hover:bg-[#E8F4EA]">{label}</button>
                ))}
              </div>
              <div className="mb-3"><Field label="Message" value={messageBody} onChange={setMessageBody} multiline /></div>
              <PrimaryButton disabled={busy || !messageBody.trim()} onClick={() => void submitMessage(messageBody, "TEXT_UPDATE")}>
                <span className="inline-flex items-center gap-2"><Send size={14} />Send to control room</span>
              </PrimaryButton>
              <button type="button" disabled={busy} onClick={() => void submitMessage("", "PANIC", true)} className="mt-2 min-h-11 w-full rounded-lg border border-[#E7C3BE] bg-[#FFF2F0] px-3 text-sm font-bold text-[#9D3329] disabled:opacity-50">
                <span className="inline-flex items-center justify-center gap-2"><ShieldAlert size={15} />Urgent · request assistance</span>
              </button>
              <div className="mt-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-[#566359]">Recent conversation</h2>
                  <button type="button" onClick={() => void refreshMessages()} className="text-xs font-semibold text-[#15803D]">Refresh</button>
                </div>
                {messages.length === 0 ? <p className="rounded-lg bg-[#F5F5F1] p-3 text-xs text-[#68746A]">No messages yet. New control-room replies appear here when connected.</p> : messages.slice(0, 30).map((item) => (
                  <div key={item.id} className="rounded-lg border border-[#E1E8E2] bg-white p-3">
                    <div className={`text-[10px] font-bold ${item.direction === "OUTBOUND" ? "text-[#15803D]" : item.isPanic ? "text-[#A43F36]" : "text-[#758077]"}`}>
                      {item.direction === "OUTBOUND" ? "CONTROL ROOM" : item.isPanic ? "URGENT ALERT" : "YOU"} · {new Date(item.createdAt).toLocaleString()}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs">{item.body}</p>
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </section>

        <aside className="space-y-3">
          <Panel title="Offline activity" icon={online ? <Cloud size={15} /> : <CloudOff size={15} />}>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="text-[#68746A]">Waiting to sync</span>
              <span className="font-bold text-[#203126]">{pendingCount}</span>
            </div>
            {queue.length === 0 ? <p className="text-xs text-[#68746A]">No saved submissions.</p> : queue.slice().reverse().slice(0, 12).map((item) => (
              <div key={item.clientId} className="flex items-start justify-between gap-2 border-t border-[#EDF0ED] py-2">
                <span className="text-[11px] text-[#4D5C50]">{formatLabel(item.kind)}{item.evidenceMeta ? " · evidence" : ""}</span>
                <span className={`shrink-0 text-[10px] font-semibold ${item.state === "RECEIVED_BY_SERVER" ? "text-[#15803D]" : item.state === "FAILED" ? "text-[#A43F36]" : "text-[#9A7137]"}`}>
                  {formatLabel(item.state)}
                </span>
                {item.error && <span className="w-full text-[10px] text-[#A43F36]">{item.error}</span>}
              </div>
            ))}
          </Panel>
          <Panel title="Field reminder" icon={<Check size={15} />}>
            <p className="text-xs leading-5 text-[#68746A]">Report only what you personally observe. Result figures and evidence are held for verification before any public release.</p>
          </Panel>
          {notice && <div className="rounded-xl border border-[#DCE5DD] bg-white p-3 text-xs text-[#425046]">{notice}</div>}
        </aside>
      </div>
    </main>
  );
}

function Panel({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[#DCE5DD] bg-white p-4 shadow-[0_1px_2px_rgba(27,50,33,0.04)]">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#203126]"><span className="text-[#15803D]">{icon}</span>{title}</h2>
      {children}
    </section>
  );
}

function PrimaryButton({ children, onClick, disabled = false }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="min-h-11 w-full rounded-lg bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#116B34] disabled:cursor-not-allowed disabled:opacity-50">
      {children}
    </button>
  );
}
