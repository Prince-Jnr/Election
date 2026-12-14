import type { AgentCheckpointType, IncidentCategory, IncidentSeverity } from "@ewn/contracts";

export type ParsedSmsCommand =
  | {
      ok: true;
      command: "RES";
      puCode: string;
      partyVotes: Array<{ partyAbbreviation: string; votes: number }>;
      accreditedVoters?: number;
      invalidVotes: number;
      rejectedBallots: number;
      registeredVoters?: number;
    }
  | {
      ok: true;
      command: "INC";
      puCode: string;
      category: IncidentCategory;
      severity: IncidentSeverity;
      description: string;
      isPanic: boolean;
    }
  | {
      ok: true;
      command: "CHK";
      puCode: string;
      action: "CHECK_IN" | "CHECK_OUT" | "CHECKPOINT";
      checkpointType?: AgentCheckpointType;
    }
  | {
      ok: true;
      command: "MSG" | "PANIC";
      puCode: string;
      body: string;
      isPanic: boolean;
    }
  | {
      ok: false;
      command: string | null;
      error: string;
    };

const INCIDENT_CATEGORY_MAP: Record<string, IncidentCategory> = {
  VIOLENCE: "VIOLENCE",
  INTIMIDATION: "INTIMIDATION",
  VOTER_SUPPRESSION: "VOTER_SUPPRESSION_ALLEGATION",
  VOTER_SUPPRESSION_ALLEGATION: "VOTER_SUPPRESSION_ALLEGATION",
  SUPPRESSION: "VOTER_SUPPRESSION_ALLEGATION",
  VOTE_BUYING: "VOTE_BUYING_ALLEGATION",
  VOTE_BUYING_ALLEGATION: "VOTE_BUYING_ALLEGATION",
  BRIBERY: "VOTE_BUYING_ALLEGATION",
  BALLOT_INTERFERENCE: "BALLOT_INTERFERENCE",
  BALLOT: "BALLOT_INTERFERENCE",
  SNATCHING: "BALLOT_INTERFERENCE",
  PROCEDURAL_IRREGULARITY: "PROCEDURAL_IRREGULARITY",
  PROCEDURAL: "PROCEDURAL_IRREGULARITY",
  POLLING_DISRUPTION: "POLLING_DISRUPTION",
  DISRUPTION: "POLLING_DISRUPTION",
  LOGISTICS_ISSUE: "LOGISTICS_ISSUE",
  LOGISTICS: "LOGISTICS_ISSUE",
  LATE_MATERIALS: "LOGISTICS_ISSUE",
  ACCESSIBILITY_ISSUE: "ACCESSIBILITY_ISSUE",
  ACCESSIBILITY: "ACCESSIBILITY_ISSUE",
  EQUIPMENT_MALFUNCTION: "EQUIPMENT_MALFUNCTION",
  EQUIPMENT: "EQUIPMENT_MALFUNCTION",
  BVAS: "EQUIPMENT_MALFUNCTION",
  SECURITY_CONCERN: "SECURITY_CONCERN",
  SECURITY: "SECURITY_CONCERN",
  OTHER: "OTHER",
};

const CHECKPOINT_MAP: Record<string, AgentCheckpointType> = {
  ARRIVAL: "ARRIVAL",
  ARRIVED: "ARRIVAL",
  MATERIALS: "MATERIALS_ARRIVED",
  MATERIALS_ARRIVED: "MATERIALS_ARRIVED",
  ACCREDITATION: "ACCREDITATION_STARTED",
  ACCREDITATION_STARTED: "ACCREDITATION_STARTED",
  VOTING: "VOTING_STARTED",
  VOTING_STARTED: "VOTING_STARTED",
  CLOSED: "VOTING_CLOSED",
  VOTING_CLOSED: "VOTING_CLOSED",
  COUNTING: "COUNTING_STARTED",
  COUNTING_STARTED: "COUNTING_STARTED",
  ENDED: "COUNTING_ENDED",
  COUNTING_ENDED: "COUNTING_ENDED",
};

const SEVERITIES = new Set<IncidentSeverity>(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);

function parseNonNegInt(token: string): number | null {
  if (!/^\d+$/.test(token)) return null;
  const n = Number(token);
  if (!Number.isSafeInteger(n) || n < 0 || n > 10_000_000) return null;
  return n;
}

/**
 * Pure parser for SEMS fallback SMS commands. Never throws on malformed user input.
 * Supported formats:
 * - RES <PU_CODE> <PARTY> <COUNT> [<PARTY> <COUNT> ...] [ACC <N>] [INV <N>] [REJ <N>] [REG <N>]
 * - INC <PU_CODE> <CATEGORY> [LOW|MEDIUM|HIGH|CRITICAL] [notes...]
 * - CHK <PU_CODE> [IN|OUT|ARRIVAL|MATERIALS|ACCREDITATION|VOTING|CLOSED|COUNTING|ENDED]
 * - MSG <PU_CODE> <text...>
 * - PANIC <PU_CODE> [text...]
 */
export function parseSmsCommand(rawText: string): ParsedSmsCommand {
  if (typeof rawText !== "string") {
    return { ok: false, command: null, error: "Empty SMS payload. Send CHK, RES, INC, MSG, or PANIC." };
  }
  const normalized = rawText.trim().replace(/\s+/g, " ");
  if (!normalized) {
    return { ok: false, command: null, error: "Empty SMS message. Send CHK, RES, INC, MSG, or PANIC." };
  }

  const tokens = normalized.split(" ");
  const command = tokens[0]!.toUpperCase();

  if (command === "CHK") {
    if (tokens.length < 2 || tokens.length > 3) {
      return { ok: false, command: "CHK", error: "Invalid CHK format. Use: CHK <PU_CODE> [STAGE]" };
    }
    const puCode = tokens[1]!.toUpperCase();
    const arg = tokens[2]?.toUpperCase();
    if (!arg || arg === "IN" || arg === "CHECK_IN" || arg === "CHECKIN") {
      return { ok: true, command: "CHK", puCode, action: "CHECK_IN" };
    }
    if (arg === "OUT" || arg === "CHECK_OUT" || arg === "CHECKOUT") {
      return { ok: true, command: "CHK", puCode, action: "CHECK_OUT" };
    }
    const stage = CHECKPOINT_MAP[arg];
    if (!stage) {
      return {
        ok: false,
        command: "CHK",
        error: `Unknown checkpoint '${arg}'. Valid stages: IN, OUT, ARRIVAL, MATERIALS, ACCREDITATION, VOTING, CLOSED, COUNTING, ENDED.`,
      };
    }
    return { ok: true, command: "CHK", puCode, action: "CHECKPOINT", checkpointType: stage };
  }

  if (command === "RES") {
    if (tokens.length < 4) {
      return {
        ok: false,
        command: "RES",
        error: "Invalid RES format. Use: RES <PU_CODE> <PARTY> <COUNT> [<PARTY> <COUNT> ...]",
      };
    }
    const puCode = tokens[1]!.toUpperCase();
    const rest = tokens.slice(2);
    const expanded: string[] = [];
    for (const t of rest) {
      const sepMatch = /^([A-Za-z0-9_-]+)[:=](\d+)$/.exec(t);
      if (sepMatch) {
        expanded.push(sepMatch[1]!, sepMatch[2]!);
      } else {
        expanded.push(t);
      }
    }

    if (expanded.length % 2 !== 0) {
      return {
        ok: false,
        command: "RES",
        error: "Malformed RES key/count pairs. Every party code must be followed by a whole number.",
      };
    }

    const partyVotes: Array<{ partyAbbreviation: string; votes: number }> = [];
    const seenParties = new Set<string>();
    let accreditedVoters: number | undefined;
    let invalidVotes = 0;
    let rejectedBallots = 0;
    let registeredVoters: number | undefined;

    for (let i = 0; i < expanded.length; i += 2) {
      const key = expanded[i]!.toUpperCase();
      const rawVal = expanded[i + 1]!;
      const count = parseNonNegInt(rawVal);
      if (count === null) {
        return {
          ok: false,
          command: "RES",
          error: `Invalid count '${rawVal}' for '${key}'. Vote counts must be non-negative whole numbers.`,
        };
      }
      if (key === "ACC" || key === "ACCREDITED") {
        accreditedVoters = count;
      } else if (key === "INV" || key === "INVALID") {
        invalidVotes = count;
      } else if (key === "REJ" || key === "REJECTED") {
        rejectedBallots = count;
      } else if (key === "REG" || key === "REGISTERED") {
        registeredVoters = count;
      } else {
        if (seenParties.has(key)) {
          return {
            ok: false,
            command: "RES",
            error: `Duplicate party '${key}' in RES message.`,
          };
        }
        seenParties.add(key);
        partyVotes.push({ partyAbbreviation: key, votes: count });
      }
    }

    if (partyVotes.length === 0) {
      return {
        ok: false,
        command: "RES",
        error: "Include at least one party tally. Use: RES <PU_CODE> <PARTY> <COUNT> ...",
      };
    }

    return {
      ok: true,
      command: "RES",
      puCode,
      partyVotes,
      accreditedVoters,
      invalidVotes,
      rejectedBallots,
      registeredVoters,
    };
  }

  if (command === "INC") {
    if (tokens.length < 3) {
      return {
        ok: false,
        command: "INC",
        error: "Invalid INC format. Use: INC <PU_CODE> <CATEGORY> [HIGH|CRITICAL] [notes]",
      };
    }
    const puCode = tokens[1]!.toUpperCase();
    const rawCategory = tokens[2]!.toUpperCase();
    const category = INCIDENT_CATEGORY_MAP[rawCategory];
    if (!category) {
      return {
        ok: false,
        command: "INC",
        error: `Unknown incident category '${rawCategory}'. Try: VIOLENCE, INTIMIDATION, LOGISTICS, EQUIPMENT, DISRUPTION, BALLOT, SECURITY, OTHER.`,
      };
    }

    let severity: IncidentSeverity = category === "VIOLENCE" ? "HIGH" : "MEDIUM";
    let descTokens = tokens.slice(3);
    if (descTokens.length > 0 && SEVERITIES.has(descTokens[0]!.toUpperCase() as IncidentSeverity)) {
      severity = descTokens[0]!.toUpperCase() as IncidentSeverity;
      descTokens = descTokens.slice(1);
    }
    const description =
      descTokens.join(" ").trim() || `SMS incident report (${category.replace(/_/g, " ")}) at ${puCode}`;

    return {
      ok: true,
      command: "INC",
      puCode,
      category,
      severity,
      description,
      isPanic: severity === "CRITICAL",
    };
  }

  if (command === "MSG" || command === "PANIC") {
    if (tokens.length < 2) {
      return {
        ok: false,
        command,
        error: `Invalid ${command} format. Use: ${command} <PU_CODE> <message>`,
      };
    }
    const puCode = tokens[1]!.toUpperCase();
    const body = tokens.slice(2).join(" ").trim();
    if (command === "MSG" && !body) {
      return { ok: false, command: "MSG", error: "MSG requires text. Use: MSG <PU_CODE> <message>" };
    }
    return {
      ok: true,
      command,
      puCode,
      body: body || `URGENT PANIC ALERT reported via SMS at ${puCode}`,
      isPanic: command === "PANIC",
    };
  }

  return {
    ok: false,
    command,
    error: `Unknown command '${command}'. Supported: CHK <PU>, RES <PU> <PARTY> <COUNT>..., INC <PU> <CAT>, MSG <PU> <TEXT>, PANIC <PU>.`,
  };
}
