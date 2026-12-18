"use client";

import { useEffect, useRef, useState } from "react";
import { API_BASE } from "@/lib/api";
import { adminFetch } from "@/lib/admin-api";

type DisplayMode = "live" | "simulation";
type UpdateRate = "fast" | "steady" | "slow" | "unchanged" | "correction" | "current";

interface Election {
  id: string;
  name: string;
}

interface Contest {
  id: string;
  name: string;
}

interface PublicResults {
  candidates: Array<{
    full_name: string;
    party: string | null;
    votes: number;
  }>;
  validVotes: number;
  reportingUnits: number;
  totalUnits: number;
  updatedAt: string;
}

interface PartyTally {
  key: string;
  name: string;
  votes: number;
}

interface RateUpdate {
  rate: UpdateRate;
  delta: number;
}

interface SimulatedParty extends PartyTally {
  targetVotes: number;
  increasePerTick: number;
}

interface SimulationState {
  tallies: SimulatedParty[];
  rates: Record<string, RateUpdate>;
}

const SIMULATION_INTERVAL_MS = 1_600;
const LIVE_POLL_INTERVAL_MS = 12_000;
const SIMULATION_PACE = [1, 0.7, 1.25, 0.9, 0.5, 1.15];
const INITIAL_SIMULATION: SimulatedParty[] = [
  { key: "unity-democratic-front", name: "Unity Democratic Front", votes: 22_400, targetVotes: 164_000, increasePerTick: 620 },
  { key: "national-progress-party", name: "National Progress Party", votes: 16_200, targetVotes: 121_000, increasePerTick: 390 },
  { key: "peoples-reform-alliance", name: "People's Reform Alliance", votes: 9_300, targetVotes: 78_000, increasePerTick: 180 },
  { key: "green-future-movement", name: "Green Future Movement", votes: 3_900, targetVotes: 32_000, increasePerTick: 60 },
];

const RATE_COLORS: Record<UpdateRate, string> = {
  fast: "#2E9B3E",
  steady: "#E2A03F",
  slow: "#D9822B",
  unchanged: "#C8C8CC",
  correction: "#C4504B",
  current: "#C8C8CC",
};

const RATE_LABELS: Record<UpdateRate, string> = {
  fast: "Fast",
  steady: "Steady",
  slow: "Slow",
  unchanged: "No change",
  correction: "Correction",
  current: "Current",
};

function classifyUpdate(delta: number): UpdateRate {
  if (delta < 0) return "correction";
  if (delta >= 500) return "fast";
  if (delta >= 150) return "steady";
  if (delta > 0) return "slow";
  return "unchanged";
}

function groupByParty(results: PublicResults): PartyTally[] {
  const grouped = new Map<string, PartyTally>();
  for (const candidate of results.candidates) {
    const name = candidate.party?.trim() || "Independent";
    const key = name.toLowerCase();
    const current = grouped.get(key);
    if (current) current.votes += candidate.votes;
    else grouped.set(key, { key, name, votes: candidate.votes });
  }
  return [...grouped.values()].sort((a, b) => b.votes - a.votes);
}

export function PartyTallyChart() {
  const [mode, setMode] = useState<DisplayMode>("live");
  const [elections, setElections] = useState<Election[]>([]);
  const [electionId, setElectionId] = useState("");
  const [contests, setContests] = useState<Contest[]>([]);
  const [contestId, setContestId] = useState("");
  const [electionError, setElectionError] = useState<string | null>(null);
  const [contestError, setContestError] = useState<string | null>(null);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveTallies, setLiveTallies] = useState<PartyTally[]>([]);
  const [liveRates, setLiveRates] = useState<Record<string, RateUpdate>>({});
  const [liveResults, setLiveResults] = useState<PublicResults | null>(null);
  const [liveUpdatedAt, setLiveUpdatedAt] = useState<string | null>(null);
  const [electionsLoading, setElectionsLoading] = useState(true);
  const [contestsLoading, setContestsLoading] = useState(false);
  const [liveLoading, setLiveLoading] = useState(false);
  const [transport, setTransport] = useState<"realtime" | "polling">("polling");
  const [simulation, setSimulation] = useState<SimulationState>({
    tallies: INITIAL_SIMULATION,
    rates: {},
  });
  const previousTalliesRef = useRef<Map<string, number>>(new Map());
  const simulationTickRef = useRef(0);

  useEffect(() => {
    let active = true;
    adminFetch<Election[]>("/public/elections").then((data) => {
      if (!active) return;
      if (data === null) {
        setElectionError("Could not load published elections. Check the connection and try again.");
      } else {
        setElections(data);
        setElectionId(data[0]?.id ?? "");
      }
      setElectionsLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!electionId) {
      setContests([]);
      setContestId("");
      setContestsLoading(false);
      return;
    }

    let active = true;
    setContestsLoading(true);
    setContestError(null);
    setContestId("");
    setContests([]);
    adminFetch<Contest[]>(`/public/elections/${electionId}/contests`).then((data) => {
      if (!active) return;
      if (data === null) {
        setContestError("Could not load contests for this election.");
      } else {
        setContests(data);
        setContestId(data[0]?.id ?? "");
      }
      setContestsLoading(false);
    });
    return () => { active = false; };
  }, [electionId]);

  useEffect(() => {
    if (mode !== "live") return;
    if (!electionId || !contestId) {
      setLiveLoading(false);
      setLiveError(null);
      setLiveTallies([]);
      setLiveRates({});
      setLiveResults(null);
      setLiveUpdatedAt(null);
      return;
    }

    let active = true;
    let requestPending = false;
    previousTalliesRef.current = new Map();
    setLiveLoading(true);
    setLiveError(null);
    setLiveTallies([]);
    setLiveRates({});
    setLiveResults(null);
    setLiveUpdatedAt(null);
    setTransport("polling");

    const loadResults = async () => {
      if (requestPending) return;
      requestPending = true;
      const query = `?contestId=${encodeURIComponent(contestId)}`;
      const data = await adminFetch<PublicResults>(`/public/elections/${electionId}/results${query}`);
      requestPending = false;
      if (!active) return;
      if (data === null) {
        setLiveError("Could not refresh published results. Retrying automatically.");
        setLiveLoading(false);
        return;
      }

      const tallies = groupByParty(data);
      const nextRates: Record<string, RateUpdate> = {};
      for (const tally of tallies) {
        const previous = previousTalliesRef.current.get(tally.key);
        nextRates[tally.key] = previous === undefined
          ? { rate: "current", delta: 0 }
          : { rate: classifyUpdate(tally.votes - previous), delta: tally.votes - previous };
      }
      previousTalliesRef.current = new Map<string, number>(
        tallies.map((tally): [string, number] => [tally.key, tally.votes]),
      );
      setLiveTallies(tallies);
      setLiveRates(nextRates);
      setLiveResults(data);
      setLiveUpdatedAt(new Date().toISOString());
      setLiveError(null);
      setLiveLoading(false);
    };

    void loadResults();
    const pollId = setInterval(() => { void loadResults(); }, LIVE_POLL_INTERVAL_MS);

    let ws: WebSocket | null = null;
    try {
      const originBase = API_BASE
        ? API_BASE.replace(/^http/, "ws")
        : `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
      ws = new WebSocket(`${originBase}/api/v1/realtime`);
      ws.onopen = () => {
        if (!active) return;
        setTransport("realtime");
        ws?.send(JSON.stringify({ action: "subscribe", channel: `public:election:${electionId}` }));
      };
      ws.onmessage = (event) => {
        if (!active) return;
        try {
          const message = JSON.parse(String(event.data)) as { type?: string };
          if (message.type === "result.published") void loadResults();
        } catch {
          setLiveError("Received an unreadable live update. Polling for published results.");
        }
      };
      ws.onerror = () => {
        if (active) setTransport("polling");
      };
      ws.onclose = () => {
        if (active) setTransport("polling");
      };
    } catch {
      setTransport("polling");
    }

    return () => {
      active = false;
      clearInterval(pollId);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) ws.close();
    };
  }, [contestId, electionId, mode]);

  useEffect(() => {
    if (mode !== "simulation") return;
    const timerId = setInterval(() => {
      simulationTickRef.current += 1;
      const pace = SIMULATION_PACE[(simulationTickRef.current - 1) % SIMULATION_PACE.length];
      setSimulation((current) => {
        const nextRates: Record<string, RateUpdate> = {};
        const nextTallies = current.tallies.map((party) => {
          const increment = Math.min(
            party.targetVotes - party.votes,
            Math.round(party.increasePerTick * pace),
          );
          nextRates[party.key] = { rate: classifyUpdate(increment), delta: increment };
          return { ...party, votes: party.votes + increment };
        });
        return { tallies: nextTallies, rates: nextRates };
      });
    }, SIMULATION_INTERVAL_MS);
    return () => clearInterval(timerId);
  }, [mode]);

  const startSimulation = () => {
    simulationTickRef.current = 0;
    setSimulation({
      tallies: INITIAL_SIMULATION.map((party) => ({ ...party })),
      rates: {},
    });
    setMode("simulation");
  };

  const activeTallies = mode === "simulation" ? simulation.tallies : liveTallies;
  const activeRates = mode === "simulation" ? simulation.rates : liveRates;
  const voteTotal = activeTallies.reduce((total, party) => total + party.votes, 0);
  const highestTally = Math.max(1, ...activeTallies.map((party) => party.votes));
  const selectedElection = elections.find((election) => election.id === electionId);
  const selectedContest = contests.find((contest) => contest.id === contestId);
  const liveUnavailable = !electionsLoading && !electionError && elections.length === 0;

  return (
    <section className="mb-3.5 min-w-0 rounded-[12px] border border-line bg-card px-[14px] py-[12px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[12px] font-semibold text-ink">Party vote count</h2>
            <span className={`rounded-[6px] px-2 py-0.5 text-[10px] font-semibold tracking-wide ${mode === "simulation" ? "bg-[#fbf2df] text-[#a87520]" : "bg-brand-tint text-brand"}`}>
              {mode === "simulation" ? "SIMULATION" : "LIVE"}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-mut">
            {mode === "simulation"
              ? "Fictional example only. These values never change election records."
              : "Published candidate votes grouped by party. Unreported polling units are not counted as zero."}
          </p>
        </div>
        <div aria-label="Results display mode" className="flex rounded-[9px] bg-bg p-[3px]" role="group">
          <button
            aria-pressed={mode === "live"}
            className={`rounded-[7px] px-3 py-1.5 text-[11px] font-medium ${mode === "live" ? "bg-white text-ink shadow-sm" : "text-mut"}`}
            onClick={() => setMode("live")}
            type="button"
          >
            Live results
          </button>
          <button
            aria-pressed={mode === "simulation"}
            className={`rounded-[7px] px-3 py-1.5 text-[11px] font-medium ${mode === "simulation" ? "bg-white text-ink shadow-sm" : "text-mut"}`}
            onClick={startSimulation}
            type="button"
          >
            Simulation
          </button>
        </div>
      </div>

      {mode === "live" ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="party-tally-election">Election</label>
          <select
            className="max-w-full rounded-[8px] border border-control-border bg-white px-2.5 py-1.5 text-[11px] text-ink"
            disabled={electionsLoading || elections.length === 0}
            id="party-tally-election"
            onChange={(event) => setElectionId(event.target.value)}
            value={electionId}
          >
            {elections.length === 0 ? <option value="">No published elections</option> : null}
            {elections.map((election) => <option key={election.id} value={election.id}>{election.name}</option>)}
          </select>
          <label className="sr-only" htmlFor="party-tally-contest">Contest</label>
          <select
            className="max-w-full rounded-[8px] border border-control-border bg-white px-2.5 py-1.5 text-[11px] text-ink"
            disabled={contestsLoading || contests.length === 0}
            id="party-tally-contest"
            onChange={(event) => setContestId(event.target.value)}
            value={contestId}
          >
            {contests.length === 0 ? <option value="">No contests available</option> : null}
            {contests.map((contest) => <option key={contest.id} value={contest.id}>{contest.name}</option>)}
          </select>
          <span className="ml-auto text-[10px] text-mut">
            {transport === "realtime" ? "Live updates · 12s fallback" : "Refreshing every 12s"}
          </span>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#E2A03F]/30 bg-[#fbf2df] px-3 py-2 text-[11px] text-[#79591d]">
          <span>Fictional national election · sample data only</span>
          <span>Switch to Live results to stop the simulation.</span>
        </div>
      )}

      {mode === "live" && electionError ? (
        <p className="mt-3 rounded-[8px] bg-[#f8e9e8] px-3 py-2 text-[11px] text-failed" role="alert">{electionError}</p>
      ) : null}
      {mode === "live" && contestError ? (
        <p className="mt-3 rounded-[8px] bg-[#f8e9e8] px-3 py-2 text-[11px] text-failed" role="alert">{contestError}</p>
      ) : null}
      {mode === "live" && liveError ? (
        <p className="mt-3 rounded-[8px] bg-[#f8e9e8] px-3 py-2 text-[11px] text-failed" role="alert">{liveError}</p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-2 border-b border-line pb-3">
        <div>
          <div className="text-[11px] font-medium text-ink">
            {mode === "simulation"
              ? "Fictional 2027 National Election — Demo"
              : `${selectedElection?.name ?? "Published election"}${selectedContest ? ` · ${selectedContest.name}` : ""}`}
          </div>
          <div className="mt-0.5 text-[10px] text-mut">
            {mode === "simulation"
              ? "Sample votes counted"
              : liveResults
                ? `${liveResults.reportingUnits.toLocaleString("en-NG")} of ${liveResults.totalUnits.toLocaleString("en-NG")} polling units reported`
                : "Published results only"}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[18px] font-semibold leading-tight text-ink">{voteTotal.toLocaleString("en-NG")}</div>
          <div className="text-[10px] text-mut">{mode === "simulation" ? "votes in this example" : "party votes counted"}</div>
        </div>
      </div>

      {mode === "live" && (electionsLoading || contestsLoading || liveLoading) ? (
        <p className="py-8 text-center text-[11px] text-mut">Loading published results…</p>
      ) : mode === "live" && liveUnavailable ? (
        <p className="py-8 text-center text-[11px] text-mut">No published elections are available. Switch to Simulation to preview example counts.</p>
      ) : mode === "live" && !contestError && !electionError && contests.length === 0 ? (
        <p className="py-8 text-center text-[11px] text-mut">No contests are available for this election yet.</p>
      ) : activeTallies.length === 0 ? (
        <p className="py-8 text-center text-[11px] text-mut">
          {mode === "simulation"
            ? "The simulation is ready."
            : liveError || electionError || contestError
              ? "Vote totals are unavailable while the connection issue is resolved."
              : "No published vote totals for this contest yet. Switch to Simulation to preview example counts."}
        </p>
      ) : (
        <div aria-live="polite" className="space-y-3 py-4">
          {activeTallies.map((party) => {
            const update = activeRates[party.key] ?? { rate: "current" as const, delta: 0 };
            const width = Math.max(0, Math.min(100, (party.votes / highestTally) * 100));
            const rateText = update.rate === "current" || update.rate === "unchanged"
              ? RATE_LABELS[update.rate]
              : `${RATE_LABELS[update.rate]} ${update.delta > 0 ? "+" : ""}${update.delta.toLocaleString("en-NG")}`;
            return (
              <div key={party.key}>
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <span className="text-[11px] font-medium text-ink">{party.name}</span>
                  <span className="flex items-center gap-2 text-[10px]">
                    <span className="font-semibold tabular-nums text-ink">{party.votes.toLocaleString("en-NG")}</span>
                    <span className="min-w-[82px] text-right" style={{ color: RATE_COLORS[update.rate] }} title="Vote change since the previous update">
                      {rateText}
                    </span>
                  </span>
                </div>
                <div
                  aria-label={`${party.name}: ${party.votes.toLocaleString("en-NG")} votes`}
                  aria-valuemax={highestTally}
                  aria-valuemin={0}
                  aria-valuenow={party.votes}
                  className="h-[9px] overflow-hidden rounded-full bg-subtle"
                  role="progressbar"
                >
                  <div
                    className="h-full rounded-full transition-[width,background-color] duration-700 ease-out"
                    style={{ width: `${width}%`, backgroundColor: RATE_COLORS[update.rate] }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2.5 text-[10px] text-mut">
        <div className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Vote update rate legend">
          {(["fast", "steady", "slow", "unchanged", "correction"] as UpdateRate[]).map((rate) => (
            <span key={rate} className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: RATE_COLORS[rate] }} />
              {RATE_LABELS[rate]}
            </span>
          ))}
        </div>
        <span>
          {mode === "simulation"
            ? "Simulation runs in this browser only"
            : liveUpdatedAt
              ? `Updated ${new Date(liveUpdatedAt).toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
              : "Awaiting live results"}
        </span>
      </div>
    </section>
  );
}
