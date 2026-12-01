import { z } from "zod";

/** Election lifecycle statuses. */
export const electionStatusSchema = z.enum([
  "DRAFT",
  "PREPARATION",
  "SCHEDULED",
  "ACTIVE",
  "PAUSED",
  "COMPLETED",
  "ARCHIVED",
]);
export type ElectionStatus = z.infer<typeof electionStatusSchema>;

export const electionTypeSchema = z.enum([
  "PRESIDENTIAL",
  "NATIONAL_ASSEMBLY",
  "SENATE",
  "HOUSE_OF_REPRESENTATIVES",
  "STATE_ASSEMBLY",
  "GUBERNATORIAL",
  "LOCAL_GOVERNMENT",
  "BY_ELECTION",
  "REFERENDUM",
  "PRIMARY",
  "OTHER",
]);
export type ElectionType = z.infer<typeof electionTypeSchema>;

/** Result submission workflow statuses. */
export const resultStatusSchema = z.enum([
  "DRAFT",
  "SUBMITTED",
  "RECEIVED",
  "VALIDATION_FAILED",
  "UNDER_REVIEW",
  "FLAGGED",
  "REJECTED",
  "VERIFIED",
  "PUBLISHED",
  "SUPERSEDED",
  "CORRECTION_REQUESTED",
]);
export type ResultStatus = z.infer<typeof resultStatusSchema>;

/** Mobile-specific sync states (section 12). Server-visible subset. */
export const syncStateSchema = z.enum([
  "SAVED_LOCALLY",
  "WAITING_TO_SYNCHRONIZE",
  "SYNCHRONIZING",
  "RECEIVED_BY_SERVER",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
  "FAILED",
]);
export type SyncState = z.infer<typeof syncStateSchema>;

export const observerStatusSchema = z.enum(["PENDING", "ACTIVE", "SUSPENDED", "DEACTIVATED"]);
export type ObserverStatus = z.infer<typeof observerStatusSchema>;

export const assignmentStatusSchema = z.enum([
  "PROPOSED",
  "ACCEPTED",
  "ACTIVE",
  "COMPLETED",
  "CANCELLED",
  "REJECTED",
]);
export type AssignmentStatus = z.infer<typeof assignmentStatusSchema>;

export const incidentCategorySchema = z.enum([
  "VIOLENCE",
  "INTIMIDATION",
  "VOTER_SUPPRESSION_ALLEGATION",
  "VOTE_BUYING_ALLEGATION",
  "BALLOT_INTERFERENCE",
  "PROCEDURAL_IRREGULARITY",
  "POLLING_DISRUPTION",
  "LOGISTICS_ISSUE",
  "ACCESSIBILITY_ISSUE",
  "EQUIPMENT_MALFUNCTION",
  "SECURITY_CONCERN",
  "OTHER",
]);
export type IncidentCategory = z.infer<typeof incidentCategorySchema>;

export const incidentSeveritySchema = z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export type IncidentSeverity = z.infer<typeof incidentSeveritySchema>;

export const incidentStatusSchema = z.enum([
  "REPORTED",
  "UNDER_REVIEW",
  "VERIFIED",
  "DISPUTED",
  "RESOLVED",
  "DISMISSED",
  "ESCALATED",
]);
export type IncidentStatus = z.infer<typeof incidentStatusSchema>;

/** Allegation vs verified finding distinction (section 16). */
export const incidentClaimStatusSchema = z.enum(["ALLEGATION", "UNVERIFIED", "VERIFIED", "DISMISSED"]);
export type IncidentClaimStatus = z.infer<typeof incidentClaimStatusSchema>;

export const verificationDecisionSchema = z.enum([
  "APPROVED",
  "REJECTED",
  "FLAGGED",
  "ESCALATED",
  "CORRECTION_REQUESTED",
]);
export type VerificationDecision = z.infer<typeof verificationDecisionSchema>;

export const evidenceTypeSchema = z.enum(["IMAGE", "VIDEO", "DOCUMENT", "RESULT_SHEET", "AUDIO", "OTHER"]);
export type EvidenceType = z.infer<typeof evidenceTypeSchema>;

export const geoLevelSchema = z.enum(["COUNTRY", "STATE", "LGA", "WARD", "POLLING_UNIT", "CONSTITUENCY"]);
export type GeoLevel = z.infer<typeof geoLevelSchema>;

export const notificationTypeSchema = z.enum([
  "ASSIGNMENT_UPDATE",
  "SUBMISSION_UPDATE",
  "REVIEW_DECISION",
  "INCIDENT_ESCALATION",
  "OPERATIONAL_ANNOUNCEMENT",
  "SYNC_UPDATE",
  "SECURITY_ALERT",
]);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const contestTypeSchema = z.enum([
  "PRESIDENTIAL",
  "GUBERNATORIAL",
  "SENATORIAL",
  "FEDERAL_CONSTITUENCY",
  "STATE_CONSTITUENCY",
  "LOCAL_GOVERNMENT_CHAIR",
  "COUNCILLOR",
  "REFERENDUM",
  "OTHER",
]);
export type ContestType = z.infer<typeof contestTypeSchema>;
