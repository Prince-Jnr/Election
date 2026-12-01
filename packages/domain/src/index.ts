import type { ArithmeticValidation, CandidateVote, ResultStatus } from "@ewn/contracts";

export * from "./result-validation";
export * from "./result-state-machine";
export * from "./format";

/**
 * Shared domain helpers reused by web, Android, iOS and server.
 */
export const DEMO_LABEL = "SIMULATED DEMONSTRATION DATA — NOT OFFICIAL ELECTION RESULTS";
