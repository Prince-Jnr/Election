import type { ArithmeticValidation, CandidateVote } from "@ewn/contracts";

export interface ResultFigures {
  registeredVoters: number;
  accreditedVoters: number;
  totalBallotsCast: number;
  validVotes: number;
  invalidVotes: number;
  rejectedBallots: number;
  candidateVotes: CandidateVote[];
}

/**
 * Non-destructive arithmetic validation of a result sheet.
 * The server NEVER modifies submitted values; issues are surfaced
 * for automated triage and human verification. Returns ok=false
 * if any ERROR-level issue exists. Warnings do not block.
 */
export function validateResultArithmetic(f: ResultFigures): ArithmeticValidation {
  const issues: ArithmeticValidation["issues"] = [];
  const candidateVoteSum = f.candidateVotes.reduce((a, c) => a + c.votes, 0);
  const totalBallotsCastMinusValidPlusInvalid = f.totalBallotsCast - (f.validVotes + f.invalidVotes);
  const validVotesMinusCandidateSum = f.validVotes - candidateVoteSum;
  const accreditedMinusBallotsCast = f.accreditedVoters - f.totalBallotsCast;

  if (f.accreditedVoters > f.registeredVoters) {
    issues.push({ code: "ACCREDITED_EXCEEDS_REGISTERED", message: "Accredited voters exceed registered voters.", severity: "ERROR" });
  }
  if (f.totalBallotsCast > f.accreditedVoters) {
    issues.push({ code: "BALLOTS_EXCEED_ACCREDITED", message: "Total ballots cast exceed accredited voters.", severity: "ERROR" });
  }
  if (f.totalBallotsCast !== f.validVotes + f.invalidVotes) {
    issues.push({
      code: "BALLOT_RECONCILIATION",
      message: `Total ballots cast (${f.totalBallotsCast}) does not equal valid votes (${f.validVotes}) + invalid votes (${f.invalidVotes}).`,
      severity: "ERROR",
    });
  }
  if (f.validVotes !== candidateVoteSum) {
    issues.push({
      code: "CANDIDATE_SUM_MISMATCH",
      message: `Sum of candidate votes (${candidateVoteSum}) does not equal valid votes (${f.validVotes}).`,
      severity: "ERROR",
    });
  }
  const dupes = findDuplicateCandidates(f.candidateVotes);
  if (dupes.length > 0) {
    issues.push({ code: "DUPLICATE_CANDIDATE", message: `Duplicate candidate entries: ${dupes.join(", ")}.`, severity: "ERROR" });
  }
  if (f.rejectedBallots > f.totalBallotsCast) {
    issues.push({ code: "REJECTED_EXCEEDS_TOTAL", message: "Rejected ballots exceed total ballots cast.", severity: "WARNING" });
  }

  return {
    ok: !issues.some((i) => i.severity === "ERROR"),
    issues,
    computed: { totalBallotsCastMinusValidPlusInvalid, validVotesMinusCandidateSum, accreditedMinusBallotsCast, candidateVoteSum },
  };
}

function findDuplicateCandidates(votes: CandidateVote[]): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const v of votes) {
    if (seen.has(v.candidateId)) dupes.add(v.candidateId);
    seen.add(v.candidateId);
  }
  return [...dupes];
}
