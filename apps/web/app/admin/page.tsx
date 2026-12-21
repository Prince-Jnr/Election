"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { adminFetch } from "@/lib/admin-api";
import { useControlRoom } from "@/lib/use-control-room";
import { PartyTallyChart, type PartyTallyDisplayMode } from "@/components/admin/party-tally-chart";
import { createElectionSimulation, SIMULATION_RESULT_COUNT } from "@/lib/election-simulation";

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
  const [displayMode, setDisplayMode] = useState<PartyTallyDisplayMode>("simulation");
  const [electionSelection, setElectionSelection] = useState<{ electionId: string | null; contestId: string | null }>({
    electionId: null,
    contestId: null,
  });
  const [simulationProgress, setSimulationProgress] = useState({
    reportedCount: 0,
    previousReportedCount: 0,
    startedAt: Date.now(),
  });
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

  return (
    <div className="ops-dashboard min-w-0">
      <div className="mb-3">
        <h1 className="text-lg font-semibold text-ink mb-1">Election Results Simulation</h1>
        <p className="text-sm text-mut">Simulated election monitoring dashboard</p>
      </div>

      <section className="mb-2.5 grid grid-cols-3 gap-2 xl:grid-cols-6">
        {kpis.map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-lg bg-card px-3 py-3 border border-line">
            <div className="truncate text-xs text-mut">{label}</div>
            <div className="mt-1 text-xl font-semibold text-ink">
              {Number(value).toLocaleString()}
            </div>
          </div>
        ))}
      </section>

      <PartyTallyChart
        mode={displayMode}
        onModeChange={onDisplayModeChange}
        onSelectionChange={onElectionSelectionChange}
        simulationTallies={simulation.partyTallies}
        simulationReportingUnits={simulation.reportingPollingUnits}
        simulationTotalUnits={simulation.totalPollingUnits}
      />

      <section className="mb-3 grid grid-cols-1 gap-2 xl:grid-cols-3">
        <div className="min-w-0 rounded-lg bg-card px-3 py-3 border border-line">
          <h2 className="text-sm font-medium mb-3">Submissions</h2>
          <Donut reported={reported} values={values} />
        </div>

        <div className="min-w-0 rounded-lg bg-card px-3 py-3 border border-line">
          <h2 className="text-sm font-medium mb-3">Results received per hour</h2>
          <LineChart current={activeDashboard?.hourlyResults} previous={activeDashboard?.previousHourlyResults} />
        </div>

        <div className="min-w-0 rounded-lg bg-card px-3 py-3 border border-line">
          <h2 className="text-sm font-medium mb-3">Verified per day</h2>
          <BarChart values={activeDashboard?.verifiedPerDay} />
        </div>
      </section>

      <section className="overflow-hidden rounded-lg bg-card border border-line p-3">
        <h2 className="text-sm font-medium mb-3">Recent Submissions</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="text-left text-xs text-mut border-b border-line">
                <th className="px-2 py-2 font-medium">Unit ID</th>
                <th className="px-2 py-2 font-medium">Votes cast</th>
                <th className="px-2 py-2 font-medium">Observer</th>
                <th className="px-2 py-2 font-medium">Verifier</th>
                <th className="px-2 py-2 font-medium">Time</th>
                <th className="px-2 py-2 font-medium">Issues</th>
                <th className="px-2 py-2 font-medium">LGA</th>
              </tr>
            </thead>
            <tbody>
              {dashboardLoading && displayMode === "live" ? (
                <tr><td colSpan={7} className="px-2 py-6 text-center text-sm text-mut">Loading submissions…</td></tr>
              ) : recentResults.length ? recentResults.map((result) => (
                <tr key={result.id} className="border-b border-line text-sm text-ink">
                  <td className="px-2 py-3 font-medium">{result.pollingUnitId}</td>
                  <td className="px-2 py-3">{result.totalBallotsCast.toLocaleString()}</td>
                  <td className="px-2 py-3">{result.observer}</td>
                  <td className="px-2 py-3">{result.verifier}</td>
                  <td className="px-2 py-3">{new Date(result.submittedAt).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="px-2 py-3">{result.issues}</td>
                  <td className="px-2 py-3">{result.lga}</td>
                </tr>
              )) : (
                <tr><td colSpan={7} className="px-2 py-8 text-center text-sm text-mut">No submissions yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mt-3 space-y-2">
        <h2 className="text-sm font-semibold text-ink">Polling Units Overview</h2>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["PUs with an agent", activeAgentKpis?.pusWithAgent ?? 0],
            ["Checked in", activeAgentKpis?.checkedIn ?? 0],
            ["Results received", reported],
            ["Open incidents", activeDashboard?.openIncidents ?? activeAgentKpis?.openIncidents ?? 0],
          ].map(([label, count]) => (
            <div key={label} className="rounded-lg bg-card px-3 py-3 border border-line">
              <div className="text-xs text-mut">{label}</div>
              <div className="mt-2 text-xl font-semibold text-ink">
                {Number(count).toLocaleString("en-NG")}
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-2 lg:grid-cols-2">
          <div className="min-w-0 rounded-lg bg-card px-3 py-3 border border-line">
            <h3 className="text-sm font-medium text-ink mb-3">Field status map</h3>
            <div className="flex h-[320px] items-center justify-center rounded-lg bg-subtle text-center text-sm text-mut">
              Sample result counts are illustrative and are not mapped to real polling units.
            </div>
          </div>

          <div className="min-w-0 rounded-lg bg-card px-3 py-3 border border-line">
            <h3 className="text-sm font-medium text-ink mb-3">Live field feed</h3>
            {activeLiveFeed.length === 0 ? (
              <div className="flex h-[320px] items-center justify-center text-sm text-mut">
                No agent check-ins or submissions yet.
              </div>
            ) : (
              <ul className="max-h-[320px] divide-y divide-line overflow-y-auto">
                {activeLiveFeed.slice(0, 20).map((ev) => (
                  <li key={`${ev.kind}-${ev.id}`} className="py-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="rounded bg-subtle px-1.5 py-0.5 text-xs font-medium text-ink">
                          {ev.kind.replace("_", " ")}
                        </span>
                        <span className="truncate font-medium text-ink">{ev.agentName}</span>
                        {ev.pollingUnitCode && (
                          <span className="font-mono text-xs text-mut">{ev.pollingUnitCode}</span>
                        )}
                      </div>
                      <span className="shrink-0 text-mut">
                        {new Date(ev.at).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs text-mut">{ev.summary}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      <p className="mt-2 text-xs text-mut">This is a demonstration with simulated data.</p>
    </div>
  );
}
