export type VoteUpdateRate = "fast" | "steady" | "slow" | "unchanged" | "correction" | "current";

export interface PartyTally {
  key: string;
  name: string;
  votes: number;
  delta: number;
  rate: VoteUpdateRate;
}

export interface SimulatedResultRow {
  id: string;
  pollingUnitId: string;
  totalBallotsCast: number;
  observer: string;
  verifier: string;
  submittedAt: string;
  issues: number;
  note: string;
  lga: string;
  status: "PUBLISHED" | "UNDER_REVIEW" | "FLAGGED" | "VALIDATION_FAILED";
  hasIncident: boolean;
  partyVotes: number[];
}

export interface SimulatedLiveFeedItem {
  id: string;
  kind: "RESULT" | "INCIDENT";
  agentId: string | null;
  agentName: string;
  pollingUnitCode: string | null;
  summary: string;
  isUrgent: boolean;
  at: string;
}

export interface ElectionSimulation {
  totalPollingUnits: number;
  reportingPollingUnits: number;
  validatedSubmissions: number;
  pendingSubmissions: number;
  flaggedSubmissions: number;
  failedSubmissions: number;
  openIncidents: number;
  hourlyResults: number[];
  previousHourlyResults: number[];
  verifiedPerDay: number[];
  recentResults: SimulatedResultRow[];
  partyTallies: PartyTally[];
  partyVoteTotal: number;
  agentKpis: {
    pusWithAgent: number;
    checkedIn: number;
    resultsReceived: number;
    openIncidents: number;
    activePanicAlerts: number;
  };
  liveFeed: SimulatedLiveFeedItem[];
}

const TOTAL_POLLING_UNITS = 240;
const TOTAL_SIMULATED_RESULTS = 184;
const HOURS = 60 * 60 * 1000;
const DAYS = 24 * HOURS;
const PARTY_NAMES = [
  "Unity Democratic Front",
  "National Progress Party",
  "People's Reform Alliance",
  "Green Future Movement",
];
const PARTY_KEYS = [
  "unity-democratic-front",
  "national-progress-party",
  "peoples-reform-alliance",
  "green-future-movement",
];
const PARTY_SHARES = [0.43, 0.31, 0.18];
const STATUS_TARGETS = [
  { status: "PUBLISHED" as const, count: 145 },
  { status: "UNDER_REVIEW" as const, count: 21 },
  { status: "FLAGGED" as const, count: 11 },
  { status: "VALIDATION_FAILED" as const, count: 7 },
];
const OBSERVERS = ["Sample Observer A", "Sample Observer B", "Sample Observer C", "Sample Observer D"];
const LGAS = ["Ikeja", "Jalingo", "Kano Municipal", "Enugu North", "Maiduguri"];

function classifyUpdate(delta: number): VoteUpdateRate {
  if (delta < 0) return "correction";
  if (delta >= 500) return "fast";
  if (delta >= 150) return "steady";
  if (delta > 0) return "slow";
  return "unchanged";
}

function buildStatusOrder(): SimulatedResultRow["status"][] {
  const counts = STATUS_TARGETS.map(() => 0);
  const statuses: SimulatedResultRow["status"][] = [];

  for (let index = 0; index < TOTAL_SIMULATED_RESULTS; index += 1) {
    let selected = -1;
    for (let candidate = 0; candidate < STATUS_TARGETS.length; candidate += 1) {
      if (counts[candidate]! >= STATUS_TARGETS[candidate]!.count) continue;
      if (
        selected === -1 ||
        counts[candidate]! / STATUS_TARGETS[candidate]!.count <
          counts[selected]! / STATUS_TARGETS[selected]!.count
      ) {
        selected = candidate;
      }
    }
    if (selected === -1) break;
    counts[selected] += 1;
    statuses.push(STATUS_TARGETS[selected]!.status);
  }
  return statuses;
}

function createResultRows(startedAt: number): SimulatedResultRow[] {
  return buildStatusOrder().map((status, index) => {
    const registered = 500 + ((index * 71) % 500);
    const accredited = Math.floor(registered * (0.62 + ((index * 23) % 20) / 100));
    const invalid = 2 + (index % 7);
    const valid = accredited - invalid;
    const first = Math.floor(valid * PARTY_SHARES[0]!);
    const second = Math.floor(valid * PARTY_SHARES[1]!);
    const third = Math.floor(valid * PARTY_SHARES[2]!);
    const partyVotes = [first, second, third, valid - first - second - third];
    const dayGroup = Math.floor((index * 7) / TOTAL_SIMULATED_RESULTS);
    const ageDays = 6 - dayGroup;
    const withinDayMinutes = ((TOTAL_SIMULATED_RESULTS - 1 - index) % 27) * 30;
    const submittedAt = new Date(startedAt - ageDays * DAYS - withinDayMinutes * 60_000);
    const hasIncident = status === "FLAGGED" && index % 3 !== 0;
    const issues = status === "FLAGGED" || status === "VALIDATION_FAILED" ? 1 : 0;

    return {
      id: `simulation-result-${index + 1}`,
      pollingUnitId: `SIM-PU-${String(index + 1).padStart(3, "0")}`,
      totalBallotsCast: accredited,
      observer: OBSERVERS[index % OBSERVERS.length]!,
      verifier: status === "PUBLISHED"
        ? "Sample verifier"
        : status === "UNDER_REVIEW"
          ? "Pending review"
          : "Pending review",
      submittedAt: submittedAt.toISOString(),
      issues,
      note: status === "PUBLISHED"
        ? "Sample result verified"
        : status === "UNDER_REVIEW"
          ? "Awaiting verification"
          : status === "FLAGGED"
            ? "Sample result flagged for review"
            : "Sample arithmetic check failed",
      lga: LGAS[index % LGAS.length]!,
      status,
      hasIncident,
      partyVotes,
    };
  });
}

export function createElectionSimulation(
  reportedCount: number,
  previousReportedCount: number,
  startedAt: number,
): ElectionSimulation {
  const allResults = createResultRows(startedAt);
  const results = allResults.slice(0, Math.max(0, Math.min(reportedCount, allResults.length)));
  const previousResults = allResults.slice(
    0,
    Math.max(0, Math.min(previousReportedCount, allResults.length)),
  );
  const partyTotals = PARTY_NAMES.map((_, partyIndex) =>
    results.reduce((sum, result) => sum + result.partyVotes[partyIndex]!, 0),
  );
  const previousPartyTotals = PARTY_NAMES.map((_, partyIndex) =>
    previousResults.reduce((sum, result) => sum + result.partyVotes[partyIndex]!, 0),
  );
  const partyTallies = PARTY_NAMES.map((name, index) => {
    const delta = partyTotals[index]! - previousPartyTotals[index]!;
    return {
      key: PARTY_KEYS[index]!,
      name,
      votes: partyTotals[index]!,
      delta,
      rate: results.length === 0 ? "current" as const : classifyUpdate(delta),
    };
  }).sort((a, b) => b.votes - a.votes);

  const published = results.filter((result) => result.status === "PUBLISHED").length;
  const underReview = results.filter((result) => result.status === "UNDER_REVIEW").length;
  const flagged = results.filter((result) => result.status === "FLAGGED").length;
  const failed = results.filter((result) => result.status === "VALIDATION_FAILED").length;
  const openIncidents = results.filter((result) => result.hasIncident).length;
  const hourlyResults = Array.from({ length: 16 }, () => 0);
  const previousHourlyResults = Array.from({ length: 16 }, () => 0);
  const verifiedPerDay = Array.from({ length: 7 }, () => 0);
  const today = new Date(startedAt);
  const todayStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());

  for (const result of results) {
    const submittedAt = new Date(result.submittedAt).getTime();
    const ageHours = Math.floor((startedAt - submittedAt) / HOURS);
    if (ageHours >= 0 && ageHours < 16) hourlyResults[15 - ageHours]! += 1;
    else if (ageHours >= 16 && ageHours < 32) previousHourlyResults[31 - ageHours]! += 1;

    if (result.status === "PUBLISHED") {
      const ageDays = Math.floor((todayStart - Date.parse(result.submittedAt)) / DAYS);
      if (ageDays >= 0 && ageDays < 7) verifiedPerDay[6 - ageDays]! += 1;
    }
  }

  const partyVoteTotal = partyTotals.reduce((sum, votes) => sum + votes, 0);
  const liveFeed = results.slice(-20).reverse().flatMap((result) => {
    const submitted = {
      id: result.id,
      kind: "RESULT" as const,
      agentId: null,
      agentName: result.observer,
      pollingUnitCode: result.pollingUnitId,
      summary: `Sample result submitted (${result.totalBallotsCast.toLocaleString("en-NG")} ballots · ${result.status.replace(/_/g, " ")})`,
      isUrgent: false,
      at: result.submittedAt,
    };
    if (!result.hasIncident) return [submitted];
    return [
      {
        ...submitted,
        id: `${result.id}-incident`,
        kind: "INCIDENT" as const,
        summary: "Sample incident linked to a flagged result",
        isUrgent: false,
      },
      submitted,
    ];
  }).slice(0, 20);

  return {
    totalPollingUnits: TOTAL_POLLING_UNITS,
    reportingPollingUnits: results.length,
    validatedSubmissions: published,
    pendingSubmissions: underReview,
    flaggedSubmissions: flagged,
    failedSubmissions: failed,
    openIncidents,
    hourlyResults,
    previousHourlyResults,
    verifiedPerDay,
    recentResults: results.slice(-10).reverse(),
    partyTallies,
    partyVoteTotal,
    agentKpis: {
      pusWithAgent: results.length,
      checkedIn: results.length,
      resultsReceived: results.length,
      openIncidents,
      activePanicAlerts: 0,
    },
    liveFeed,
  };
}

export const SIMULATION_RESULT_COUNT = TOTAL_SIMULATED_RESULTS;
