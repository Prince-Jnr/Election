import { describe, it, expect } from "vitest";
import { validateResultArithmetic, canTransition } from "../src";

const base = { registeredVoters: 300, accreditedVoters: 250, totalBallotsCast: 243, validVotes: 240, invalidVotes: 3, rejectedBallots: 1 };

describe("validateResultArithmetic", () => {
  it("passes a reconciled sheet", () => {
    const r = validateResultArithmetic({ ...base, candidateVotes: [{ candidateId: "a", votes: 100 }, { candidateId: "b", votes: 140 }] });
    expect(r.ok).toBe(true);
    expect(r.computed.candidateVoteSum).toBe(240);
  });
  it("fails when total != valid + invalid", () => {
    const r = validateResultArithmetic({ ...base, totalBallotsCast: 999, candidateVotes: [{ candidateId: "a", votes: 240 }] });
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.code === "BALLOT_RECONCILIATION")).toBe(true);
  });
  it("fails when sum of candidate votes != valid votes", () => {
    const r = validateResultArithmetic({ ...base, candidateVotes: [{ candidateId: "a", votes: 100 }] });
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.code === "CANDIDATE_SUM_MISMATCH")).toBe(true);
  });
  it("fails when accredited exceeds registered", () => {
    const r = validateResultArithmetic({ ...base, accreditedVoters: 9999, candidateVotes: [{ candidateId: "a", votes: 240 }] });
    expect(r.ok).toBe(false);
  });
  it("fails on duplicate candidate", () => {
    const r = validateResultArithmetic({ ...base, candidateVotes: [{ candidateId: "a", votes: 120 }, { candidateId: "a", votes: 120 }] });
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.code === "DUPLICATE_CANDIDATE")).toBe(true);
  });
  it("never mutates input", () => {
    const votes = [{ candidateId: "a", votes: 240 }];
    validateResultArithmetic({ ...base, candidateVotes: votes });
    expect(votes).toEqual([{ candidateId: "a", votes: 240 }]);
  });
});

describe("canTransition", () => {
  it("allows verified -> published", () => expect(canTransition("VERIFIED", "PUBLISHED")).toBe(true));
  it("blocks published -> submitted silently", () => expect(canTransition("PUBLISHED", "SUBMITTED")).toBe(false));
  it("allows correction from published", () => expect(canTransition("PUBLISHED", "CORRECTION_REQUESTED")).toBe(true));
});
