"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { adminFetch } from "@/lib/admin-api";
import { useControlRoom } from "@/lib/use-control-room";
import { PartyTallyChart, type PartyTallyDisplayMode } from "@/components/admin/party-tally-chart";
import { createElectionSimulation, SIMULATION_RESULT_COUNT } from "@/lib/election-simulation";

const NigeriaMap = dynamic(
  () => import("@/components/map/nigeria-map").then((m) => m.NigeriaMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[320px] items-center justify-center rounded-[12px] border border-line bg-subtle text-[12px] text-mut">
        Loading map…
      </div>
    ),
  },
);

interface Dashboard {
  totalPollingUnits: number;
  reportingPollingUnits: number;
  validatedSubmissions: number;
  pendingSubmissions: number;
  flaggedSubmissions?: number;
  failedSubmissions?: number;
  openIncidents?: number;
  hourlyResults?: number[];
  previousHourlyResults?: number[];
  verifiedPerDay?: number[];
  recentResults?: {
    id: string;
    pollingUnitId: string;
    totalBallotsCast: number;
    observer: string;
    verifier: string;
    submittedAt: string;
    issues: number;
    note: string;
    lga: string;
  }[];
}

type Scope = "National" | "Lagos" | "Taraba" | "FCT";

function Donut({ reported, values }: { reported: number; values: number[] }) {
  const colors = ["#2E9B3E", "#E2A03F", "#D9822B", "#C4504B"];
  const labels = ["Verified", "Under review", "Flagged", "Failed"];
  const circumference = 276.46;
  const offsets = values.map((_, index) =>
    values.slice(0, index).reduce((total, value) => total + (reported > 0 ? (value / reported) * circumference : 0), 0),
  );

  return (
    <div className="flex h-[150px] items-center gap-3.5">
      <svg viewBox="0 0 120 120" className="h-[132px] w-[132px] shrink-0" role="img" aria-label="Submission status split">
        {values.map((value, index) => {
          const length = reported > 0 ? (value / reported) * circumference : 0;
          const segment = (
            <circle
              key={labels[index]}
              cx="60"
              cy="60"
              r="44"
              fill="none"
              stroke={colors[index]}
              strokeWidth="12"
              strokeDasharray={`${Math.max(length - 1.5, 0)} ${circumference - Math.max(length - 1.5, 0)}`}
              strokeDashoffset={-offsets[index]}
              transform="rotate(-90 60 60)"
            />
          );
          return segment;
        })}
        <text x="60" y="57" textAnchor="middle" fill="#8C8C92" fontSize="9">Reported</text>
        <text x="60" y="73" textAnchor="middle" fill="#1D1D1F" fontSize="18" fontWeight="500">{reported.toLocaleString()}</text>
      </svg>
      <div className="grid gap-2.5">
        {values.map((value, index) => (
          <div key={labels[index]} className="flex items-start gap-2">
            <i className="mt-0.5 h-[26px] w-[3px] rounded-sm" style={{ background: colors[index] }} />
            <span className="text-[11px] leading-tight text-mut">
              <b className="block text-[12px] font-semibold text-ink">{reported ? Math.round((value / reported) * 100) : 0}%</b>
              {labels[index]}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LineChart({ current, previous }: { current?: number[]; previous?: number[] }) {
  const currentValues = current?.length === 16 ? current : Array.from({ length: 16 }, () => 0);
  const previousValues = previous?.length === 16 ? previous : Array.from({ length: 16 }, () => 0);
  const w = 520;
  const h = 190;
  const left = 34;
  const bottom = 22;
  const top = 8;
  const max = Math.max(300, Math.ceil(Math.max(0, ...currentValues, ...previousValues) / 100) * 100);
  const x = (i: number) => left + i * (w - left - 6) / (currentValues.length - 1);
  const y = (value: number) => top + (h - top - bottom) * (1 - value / max);
  const smoothPath = (values: number[]) => {
    const points = values.map((value, i) => [x(i), y(value)]);
    if (!points.length) return "";
    let d = `M${points[0][0]},${points[0][1]}`;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i - 1] ?? points[i];
      const b = points[i];
      const c = points[i + 1];
      const e = points[i + 2] ?? c;
      d += ` C${b[0] + (c[0] - a[0]) / 7},${b[1] + (c[1] - a[1]) / 7} ${c[0] - (e[0] - b[0]) / 7},${c[1] - (e[1] - b[1]) / 7} ${c[0]},${c[1]}`;
    }
    return d;
  };

  return (
    <svg viewBox="0 0 520 190" className="block w-full overflow-visible" role="img" aria-label="Results received per hour">
      {[0, 1, 2, 3, 4].map((step) => {
        const value = (max / 4) * step;
        return (
          <g key={value}>
            <line x1={left} x2={w - 6} y1={y(value)} y2={y(value)} stroke="#EFEFEF" />
            <text x="0" y={y(value) + 3} fill="#8C8C92" fontSize="9">{value}</text>
          </g>
        );
      })}
      {[0, 3, 6, 9, 12, 15].map((i) => (
        <text key={i} x={x(i)} y={h - 6} fill="#8C8C92" fontSize="9" textAnchor="middle">{`${7 + i}:00`}</text>
      ))}
      <path d={smoothPath(previousValues)} fill="none" stroke="#D2D2D6" strokeWidth="2" />
      <path d={smoothPath(currentValues)} fill="none" stroke="#2E9B3E" strokeWidth="2" />
    </svg>
  );
}

function BarChart({ values }: { values?: number[] }) {
  const chartValues = values?.length === 7 ? values : Array.from({ length: 7 }, () => 0);
  const w = 400;
  const h = 190;
  const left = 30;
  const bottom = 22;
  const top = 8;
  const max = Math.max(200, Math.ceil(Math.max(0, ...chartValues) / 40) * 40);
  const width = (w - left) / chartValues.length;
  const y = (value: number) => top + (h - top - bottom) * (1 - value / max);

  return (
    <svg viewBox="0 0 400 190" className="block w-full" role="img" aria-label="Verified results per day">
      {[0, 1, 2, 3, 4].map((step) => {
        const value = (max / 4) * step;
        return (
          <g key={value}>
            <line x1={left} x2={w} y1={y(value)} y2={y(value)} stroke="#EFEFEF" />
            <text x="0" y={y(value) + 3} fill="#8C8C92" fontSize="9">{value}</text>
          </g>
        );
      })}
      {chartValues.map((value, i) => {
        const x = left + i * width + width * 0.18;
        const barHeight = h - bottom - y(value);
        return (
          <g key={i}>
            <rect x={x} y={y(value)} width={width * 0.64} height={barHeight} rx="3" fill="#E4E4E6" />
            <text x={x + width * 0.32} y={h - 6} fill="#8C8C92" fontSize="9" textAnchor="middle">Day {i + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function CommandCenter() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [scope, setScope] = useState<Scope>("National");
  const [metricMode, setMetricMode] = useState<"numbers" | "percent">("numbers");
  const [displayMode, setDisplayMode] = useState<PartyTallyDisplayMode>("live");
  const [electionSelection, setElectionSelection] = useState<{ electionId: string | null; contestId: string | null }>({
    electionId: null,
    contestId: null,
  });
  const [simulationProgress, setSimulationProgress] = useState({
    reportedCount: 0,
    previousReportedCount: 0,
    startedAt: Date.now(),
  });
  const [period, setPeriod] = useState(1);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const { overview: agentOverview, transport } = useControlRoom(electionSelection.electionId ?? undefined);

  const onElectionSelectionChange = useCallback((selection: { electionId: string | null; contestId: string | null }) => {
    setElectionSelection(selection);
  }, []);

  const onDisplayModeChange = useCallback((nextMode: PartyTallyDisplayMode) => {
    if (nextMode === "simulation") {
      setSimulationProgress({
        reportedCount: 0,
        previousReportedCount: 0,
        startedAt: Date.now(),
      });
    }
    setDisplayMode(nextMode);
  }, []);

  useEffect(() => {
    if (displayMode !== "simulation") return;
    const timerId = setInterval(() => {
      setSimulationProgress((current) => {
        if (current.reportedCount >= SIMULATION_RESULT_COUNT) {
          clearInterval(timerId);
          return current;
        }
        const reportedCount = Math.min(SIMULATION_RESULT_COUNT, current.reportedCount + 2);
        if (reportedCount === current.reportedCount) return current;
        return {
          ...current,
          previousReportedCount: current.reportedCount,
          reportedCount,
        };
      });
    }, 1_600);
    return () => clearInterval(timerId);
  }, [displayMode]);

  const simulation = useMemo(
    () => createElectionSimulation(
      simulationProgress.reportedCount,
      simulationProgress.previousReportedCount,
      simulationProgress.startedAt,
    ),
    [simulationProgress],
  );

  useEffect(() => {
    const { electionId, contestId } = electionSelection;
    if (displayMode !== "live" || !electionId || !contestId) {
      setDashboard(null);
      setDashboardError(null);
      setDashboardLoading(false);
      return;
    }

    let active = true;
    let firstLoad = true;
    let requestPending = false;
    setDashboard(null);
    setDashboardError(null);
    setDashboardLoading(true);
    const loadDashboard = async () => {
      if (requestPending) return;
      requestPending = true;
      const query = `?electionId=${encodeURIComponent(electionId)}&contestId=${encodeURIComponent(contestId)}`;
      const data = await adminFetch<Dashboard>(`/analytics/dashboard${query}`);
      requestPending = false;
      if (!active) return;
      if (data === null) {
        setDashboardError("Could not load election figures. Retrying automatically.");
      } else {
        setDashboard(data);
        setDashboardError(null);
      }
      if (firstLoad) {
        setDashboardLoading(false);
        firstLoad = false;
      }
    };
    void loadDashboard();
    const pollId = setInterval(() => { void loadDashboard(); }, 12_000);
    return () => {
      active = false;
      clearInterval(pollId);
    };
  }, [displayMode, electionSelection]);

  const activeDashboard = displayMode === "simulation" ? simulation : dashboard;
  const reported = activeDashboard?.reportingPollingUnits ?? 0;
  const verified = activeDashboard?.validatedSubmissions ?? 0;
  const underReview = activeDashboard?.pendingSubmissions ?? 0;
  const flagged = activeDashboard?.flaggedSubmissions ?? 0;
  const failed = activeDashboard?.failedSubmissions ?? 0;
  const values = [verified, underReview, flagged, failed];
  const totalUnits = activeDashboard?.totalPollingUnits ?? 0;
  const recentResults = activeDashboard?.recentResults ?? [];
  const activeAgentKpis = displayMode === "simulation"
    ? simulation.agentKpis
    : electionSelection.electionId
      ? agentOverview?.kpis
      : undefined;
  const activeLiveFeed = displayMode === "simulation"
    ? simulation.liveFeed
    : electionSelection.electionId
      ? agentOverview?.liveFeed ?? []
      : [];
  const kpis = [
    ["Units reported", reported],
    ["Verified", verified],
    ["Under review", underReview],
    ["Flagged", flagged],
    ["Validation failed", failed],
    ["Open incidents", activeDashboard?.openIncidents ?? 0],
  ] as const;

  const periodLabel = ["Day −1", "Election day", "Day +1", "Day +2"][period];

  return (
    <div className="ops-dashboard min-w-0">
      <div className="mb-3 grid grid-cols-2 items-center gap-2 sm:flex">
        <div className="col-span-2 flex min-w-0 gap-[18px] overflow-x-auto sm:flex-1">
          {(["National", "Lagos", "Taraba", "FCT"] as Scope[]).map((item) => (
            <button
              key={item}
              onClick={() => setScope(item)}
              className={`border-b-2 px-0.5 py-2 whitespace-nowrap ${scope === item ? "border-ink font-medium text-ink" : "border-transparent text-mut"}`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="flex w-fit whitespace-nowrap rounded-[10px] bg-white p-[3px]">
          {(["numbers", "percent"] as const).map((item) => (
            <button
              key={item}
              onClick={() => setMetricMode(item)}
              className={`rounded-[7px] px-3 py-[5px] text-[12px] ${metricMode === item ? "bg-bg font-medium text-ink" : "text-mut"}`}
            >
              {item === "numbers" ? "In numbers" : "In percent"}
            </button>
          ))}
        </div>
        <div className="flex w-fit items-center gap-2 justify-self-start rounded-[10px] bg-white p-[3px]">
          <button aria-label="Previous day" onClick={() => setPeriod((period + 3) % 4)} className="grid h-7 w-7 place-items-center rounded-[7px] hover:bg-bg"><ChevronLeft size={15} /></button>
          <span className="min-w-[84px] text-center text-[12px] font-medium">{periodLabel}</span>
          <button aria-label="Next day" onClick={() => setPeriod((period + 1) % 4)} className="grid h-7 w-7 place-items-center rounded-[7px] hover:bg-bg"><ChevronRight size={15} /></button>
        </div>
      </div>

      <section className="mb-2.5 grid grid-cols-3 gap-2 [&_.kpi-add]:hidden xl:grid-cols-[repeat(6,minmax(0,1fr))_56px] [&_.kpi-add]:xl:grid">
        {kpis.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
            <div className="truncate text-[11px] text-mut">{label}</div>
            <div className="mt-0.5 text-[22px] font-medium leading-tight tracking-tight text-ink">
              {metricMode === "percent"
                ? `${totalUnits > 0 ? Math.round((Number(value) / totalUnits) * 1000) / 10 : 0}%`
                : Number(value).toLocaleString()}
            </div>
          </div>
        ))}
        <button className="kpi-add grid min-h-[68px] place-items-center rounded-[12px] bg-card text-[20px] text-mut" aria-label="Add KPI"><Plus size={16} /></button>
      </section>

      <PartyTallyChart
        mode={displayMode}
        onModeChange={onDisplayModeChange}
        onSelectionChange={onElectionSelectionChange}
        simulationTallies={simulation.partyTallies}
        simulationReportingUnits={simulation.reportingPollingUnits}
        simulationTotalUnits={simulation.totalPollingUnits}
      />

      {dashboardError && displayMode === "live" ? (
        <p className="mb-3 rounded-[8px] bg-[#f8e9e8] px-3 py-2 text-[11px] text-failed" role="alert">{dashboardError}</p>
      ) : null}

      <section className="mb-3.5 grid grid-cols-1 gap-2.5 xl:grid-cols-[1fr_1.35fr_1.1fr]">
        <div className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
          <div className="mb-2 flex h-[24px] items-center gap-2">
            <h2 className="flex-1 text-[12px] font-medium">Submissions</h2>
            <div className="flex rounded-[9px] bg-bg p-[3px]">
              {["1h", "6h", "All"].map((item) => <button key={item} className={`rounded-[7px] px-2 py-0.5 text-[11px] ${item === "All" ? "bg-white text-ink" : "text-mut"}`}>{item}</button>)}
            </div>
          </div>
          <Donut reported={reported} values={values} />
        </div>

        <div className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
          <div className="mb-2 flex h-[24px] items-center gap-2">
            <h2 className="flex-1 text-[12px] font-medium">Results received per hour</h2>
            <div className="flex rounded-[9px] bg-bg p-[3px]">
              {["Day −1", "Election day", "Day +1"].map((item, i) => <button key={item} onClick={() => setPeriod(i)} className={`rounded-[7px] px-2 py-0.5 text-[11px] ${i === period ? "bg-white text-ink" : "text-mut"}`}>{item}</button>)}
            </div>
          </div>
          <LineChart current={activeDashboard?.hourlyResults} previous={activeDashboard?.previousHourlyResults} />
        </div>

        <div className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
          <div className="mb-2 flex h-[24px] items-center gap-2">
            <h2 className="flex-1 text-[12px] font-medium">Verified per day</h2>
            <div className="flex rounded-[9px] bg-bg p-[3px]">
              {["7 days", "14 days"].map((item) => <button key={item} className={`rounded-[7px] px-2 py-0.5 text-[11px] ${item === "7 days" ? "bg-white text-ink" : "text-mut"}`}>{item}</button>)}
            </div>
          </div>
          <BarChart values={activeDashboard?.verifiedPerDay} />
        </div>
      </section>

      <section className="overflow-hidden rounded-[12px] bg-card px-2 pb-3 pt-1">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="text-left text-[12px] text-mut">
                <th className="w-7 px-2 py-2.5 font-normal"></th>
                <th className="px-2 py-2.5 font-normal">Unit ID</th>
                <th className="px-2 py-2.5 font-normal">Votes cast ⇅</th>
                <th className="px-2 py-2.5 font-normal">Observer</th>
                <th className="px-2 py-2.5 font-normal">Verifier</th>
                <th className="px-2 py-2.5 font-normal">Time</th>
                <th className="px-2 py-2.5 font-normal">Issues</th>
                <th className="px-2 py-2.5 font-normal">Note</th>
                <th className="px-2 py-2.5 font-normal">LGA</th>
              </tr>
            </thead>
            <tbody>
              {dashboardLoading && displayMode === "live" ? (
                <tr className="border-t border-line"><td colSpan={9} className="px-2 py-6 text-center text-mut">Loading submissions…</td></tr>
              ) : recentResults.length ? recentResults.map((result) => (
                <tr key={result.id} className="border-t border-line text-ink">
                  <td className="px-2 py-3" />
                  <td className="px-2 py-3 font-semibold">{result.pollingUnitId}</td>
                  <td className="px-2 py-3">{result.totalBallotsCast.toLocaleString()}</td>
                  <td className="px-2 py-3">{result.observer}</td>
                  <td className="px-2 py-3">{result.verifier}</td>
                  <td className="px-2 py-3">{new Date(result.submittedAt).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="px-2 py-3">{result.issues}</td>
                  <td className="px-2 py-3">{result.note}</td>
                  <td className="px-2 py-3">{result.lga}</td>
                </tr>
              )) : (
                <tr className="border-t border-line"><td colSpan={9} className="px-2 py-8 text-center text-mut">No submissions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[12px] font-semibold text-ink">Polling unit agents & live control room</h2>
            <span className="inline-flex items-center gap-1 rounded-[7px] bg-card px-2 py-0.5 text-[11px] text-mut border border-line">
              {displayMode === "simulation" ? "Simulation data" : transport === "realtime" ? "Realtime" : "Polling 12s"}
            </span>
          </div>
          <Link
            href="/admin/agents"
            className="text-[11px] font-medium text-brand hover:underline"
          >
            Manage agents & inbox →
          </Link>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {[
            ["PUs with an agent", activeAgentKpis?.pusWithAgent ?? 0],
            ["Checked in", activeAgentKpis?.checkedIn ?? 0],
            ["Results received", reported],
            ["Open incidents", activeDashboard?.openIncidents ?? activeAgentKpis?.openIncidents ?? 0],
          ].map(([label, count]) => (
            <div key={label} className="rounded-[12px] bg-card px-[14px] py-[12px]">
              <div className="text-[12px] font-medium text-ink">{label}</div>
              <div className="mt-2.5 text-[22px] font-semibold leading-none tabular-nums text-ink">
                {Number(count).toLocaleString("en-NG")}
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12px] font-medium text-ink">Field status map</h3>
              {(activeAgentKpis?.activePanicAlerts ?? 0) > 0 && (
                <span className="inline-flex items-center gap-1 rounded-[7px] bg-[#FAECEB] px-2 py-0.5 text-[11px] font-semibold text-failed">
                  <AlertTriangle size={11} />
                  {activeAgentKpis?.activePanicAlerts} panic alert{(activeAgentKpis?.activePanicAlerts ?? 0) > 1 ? "s" : ""}
                </span>
              )}
            </div>
            {displayMode === "simulation" ? (
              <div className="flex h-[320px] items-center justify-center rounded-[12px] bg-subtle text-center text-[12px] text-mut">
                Sample result counts are illustrative and are not mapped to real polling units.
              </div>
            ) : (
              <NigeriaMap height={320} puStatuses={agentOverview?.puStatuses} />
            )}
          </div>

          <div className="min-w-0 rounded-[12px] bg-card px-[14px] py-[12px]">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[12px] font-medium text-ink">Live field feed</h3>
              <span className="text-[11px] text-mut">Check-ins, checkpoints, results, incidents</span>
            </div>
            {activeLiveFeed.length === 0 ? (
              <div className="flex h-[320px] items-center justify-center text-[12px] text-mut">
                No agent check-ins or submissions yet.
              </div>
            ) : (
              <ul className="max-h-[320px] divide-y divide-line overflow-y-auto pr-1">
                {activeLiveFeed.slice(0, 20).map((ev) => (
                  <li key={`${ev.kind}-${ev.id}`} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="rounded-[5px] bg-subtle px-1.5 py-0.5 text-[10px] font-medium text-ink">
                          {ev.kind.replace("_", " ")}
                        </span>
                        <span className="truncate font-medium text-ink">{ev.agentName}</span>
                        {ev.pollingUnitCode && (
                          <span className="font-mono text-[10px] text-mut">{ev.pollingUnitCode}</span>
                        )}
                        {ev.isUrgent && (
                          <span className="rounded-[5px] bg-[#FAECEB] px-1.5 py-0.5 text-[10px] font-semibold text-failed">
                            Panic
                          </span>
                        )}
                      </div>
                      <span className="shrink-0 tabular-nums text-mut">
                        {new Date(ev.at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-mut">{ev.summary}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <p className="mt-2.5 text-[11px] text-mut">Unreported units are missing, never counted as zero.</p>
    </div>
  );
}
