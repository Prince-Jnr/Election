import type { ResultStatus } from "@ewn/contracts";

/** Allowed result status transitions. Preserves history; never silently overwrites PUBLISHED. */
const TRANSITIONS: Record<ResultStatus, ResultStatus[]> = {
  DRAFT: ["SUBMITTED"],
  SUBMITTED: ["RECEIVED"],
  RECEIVED: ["VALIDATION_FAILED", "UNDER_REVIEW"],
  VALIDATION_FAILED: ["UNDER_REVIEW", "REJECTED", "CORRECTION_REQUESTED", "SUBMITTED"],
  UNDER_REVIEW: ["FLAGGED", "REJECTED", "VERIFIED", "CORRECTION_REQUESTED"],
  FLAGGED: ["UNDER_REVIEW", "REJECTED", "VERIFIED", "CORRECTION_REQUESTED"],
  REJECTED: ["SUBMITTED", "SUPERSEDED"],
  VERIFIED: ["PUBLISHED", "CORRECTION_REQUESTED", "SUPERSEDED"],
  PUBLISHED: ["CORRECTION_REQUESTED", "SUPERSEDED"],
  SUPERSEDED: [],
  CORRECTION_REQUESTED: ["SUBMITTED", "RECEIVED", "UNDER_REVIEW"],
};

export function canTransition(from: ResultStatus, to: ResultStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function isPublished(status: ResultStatus): boolean {
  return status === "PUBLISHED";
}
