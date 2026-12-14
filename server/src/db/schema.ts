/**
 * SEMS — authoritative PostgreSQL + PostGIS schema (Drizzle ORM).
 * Normalized, indexed, foreign-keyed. Soft deletion + retention where required.
 * Demonstration datasets are labelled; no official boundaries are invented.
 */
import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/** PostGIS geometry(Point,4326). */
export const point = customType<{ data: { x: number; y: number }; driverData: string }>({
  dataType() {
    return "geometry(Point,4326)";
  },
  toDriver(value) {
    return `SRID=4326;POINT(${Number(value.x)} ${Number(value.y)})`;
  },
});
/** PostGIS generic geometry. */
export const geometry = customType<{ data: string; driverData: string }>({
  dataType() {
    return "geometry";
  },
});
/** PostGIS MultiPolygon boundary. */
export const multiPolygon = customType<{ data: string; driverData: string }>({
  dataType() {
    return "geometry(MultiPolygon,4326)";
  },
});

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().default(sql`now()`);
const updatedAt = () => ts("updated_at").notNull().default(sql`now()`);

// ---------- enums ----------
export const electionStatusEnum = pgEnum("election_status", ["DRAFT", "PREPARATION", "SCHEDULED", "ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"]);
export const resultStatusEnum = pgEnum("result_status", ["DRAFT", "SUBMITTED", "RECEIVED", "VALIDATION_FAILED", "UNDER_REVIEW", "FLAGGED", "REJECTED", "VERIFIED", "PUBLISHED", "SUPERSEDED", "CORRECTION_REQUESTED"]);
export const syncStateEnum = pgEnum("sync_state", ["SAVED_LOCALLY", "WAITING_TO_SYNCHRONIZE", "SYNCHRONIZING", "RECEIVED_BY_SERVER", "UNDER_REVIEW", "APPROVED", "REJECTED", "FAILED"]);
export const observerStatusEnum = pgEnum("observer_status", ["PENDING", "ACTIVE", "SUSPENDED", "DEACTIVATED"]);
export const assignmentStatusEnum = pgEnum("assignment_status", ["PROPOSED", "ACCEPTED", "ACTIVE", "COMPLETED", "CANCELLED", "REJECTED"]);
export const incidentCategoryEnum = pgEnum("incident_category", ["VIOLENCE", "INTIMIDATION", "VOTER_SUPPRESSION_ALLEGATION", "VOTE_BUYING_ALLEGATION", "BALLOT_INTERFERENCE", "PROCEDURAL_IRREGULARITY", "POLLING_DISRUPTION", "LOGISTICS_ISSUE", "ACCESSIBILITY_ISSUE", "EQUIPMENT_MALFUNCTION", "SECURITY_CONCERN", "OTHER"]);
export const incidentSeverityEnum = pgEnum("incident_severity", ["LOW", "MEDIUM", "HIGH", "CRITICAL"]);
export const incidentStatusEnum = pgEnum("incident_status", ["REPORTED", "UNDER_REVIEW", "VERIFIED", "DISPUTED", "RESOLVED", "DISMISSED", "ESCALATED"]);
export const incidentClaimStatusEnum = pgEnum("incident_claim_status", ["ALLEGATION", "UNVERIFIED", "VERIFIED", "DISMISSED"]);
export const verificationDecisionEnum = pgEnum("verification_decision", ["APPROVED", "REJECTED", "FLAGGED", "ESCALATED", "CORRECTION_REQUESTED"]);
export const evidenceTypeEnum = pgEnum("evidence_type", ["IMAGE", "VIDEO", "DOCUMENT", "RESULT_SHEET", "AUDIO", "OTHER"]);
export const notificationTypeEnum = pgEnum("notification_type", ["ASSIGNMENT_UPDATE", "SUBMISSION_UPDATE", "REVIEW_DECISION", "INCIDENT_ESCALATION", "OPERATIONAL_ANNOUNCEMENT", "SYNC_UPDATE", "SECURITY_ALERT"]);
export const geoLevelEnum = pgEnum("geo_level", ["COUNTRY", "STATE", "LGA", "WARD", "POLLING_UNIT", "CONSTITUENCY"]);
export const agentStatusEnum = pgEnum("agent_status", ["INVITED", "ACTIVE", "DISABLED"]);
export const agentCheckpointTypeEnum = pgEnum("agent_checkpoint_type", [
  "ARRIVAL",
  "MATERIALS_ARRIVED",
  "ACCREDITATION_STARTED",
  "VOTING_STARTED",
  "VOTING_CLOSED",
  "COUNTING_STARTED",
  "COUNTING_ENDED",
]);
export const agentMessageDirectionEnum = pgEnum("agent_message_direction", ["INBOUND", "OUTBOUND"]);
export const agentChannelEnum = pgEnum("agent_channel", ["WEB", "MOBILE", "OFFLINE_SYNC", "SMS"]);
export const submissionAnomalyTypeEnum = pgEnum("submission_anomaly_type", [
  "GPS_FAR_FROM_PU",
  "DUPLICATE_PU_RESULT",
  "CONFLICTING_PU_RESULT",
  "PHOTO_TIMESTAMP_MISMATCH",
  "PANIC_ALERT",
]);

// ================= IDENTITY =================
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: varchar("email", { length: 255 }).notNull(),
  passwordHash: text("password_hash").notNull(),
  fullName: varchar("full_name", { length: 200 }).notNull(),
  phone: varchar("phone", { length: 32 }),
  status: varchar("status", { length: 32 }).notNull().default("ACTIVE"), // ACTIVE | SUSPENDED | DEACTIVATED
  mfaEnabled: boolean("mfa_enabled").notNull().default(false),
  mfaSecret: text("mfa_secret"),
  emailVerifiedAt: ts("email_verified_at"),
  lastLoginAt: ts("last_login_at"),
  failedLoginCount: integer("failed_login_count").notNull().default(0),
  lockedUntil: ts("locked_until"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: ts("deleted_at"),
}, (t) => ({
  emailIdx: uniqueIndex("users_email_unique").on(t.email),
  statusIdx: index("users_status_idx").on(t.status),
}));

export const userProfiles = pgTable("user_profiles", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  avatarUrl: text("avatar_url"),
  organization: varchar("organization", { length: 200 }),
  jobTitle: varchar("job_title", { length: 200 }),
  locale: varchar("locale", { length: 16 }).notNull().default("en"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("Africa/Lagos"),
  preferences: jsonb("preferences").notNull().default({}),
});

export const roles = pgTable("roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 64 }).notNull(),
  description: text("description"),
  isSystem: boolean("is_system").notNull().default(false),
}, (t) => ({ nameIdx: uniqueIndex("roles_name_unique").on(t.name) }));

export const permissions = pgTable("permissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: varchar("key", { length: 100 }).notNull(),
  description: text("description"),
}, (t) => ({ keyIdx: uniqueIndex("permissions_key_unique").on(t.key) }));

export const rolePermissions = pgTable("role_permissions", {
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  permissionId: uuid("permission_id").notNull().references(() => permissions.id, { onDelete: "cascade" }),
}, (t) => ({ pk: primaryKey({ columns: [t.roleId, t.permissionId] }) }));

export const userRoles = pgTable("user_roles", {
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  roleId: uuid("role_id").notNull().references(() => roles.id, { onDelete: "cascade" }),
  grantedBy: uuid("granted_by").references(() => users.id),
  grantedAt: ts("granted_at").notNull().default(sql`now()`),
}, (t) => ({ pk: primaryKey({ columns: [t.userId, t.roleId] }) }));

export const userScopeAssignments = pgTable("user_scope_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  level: geoLevelEnum("level").notNull(),
  stateId: uuid("state_id"),
  lgaId: uuid("lga_id"),
  wardId: uuid("ward_id"),
  pollingUnitId: uuid("polling_unit_id"),
  createdAt: createdAt(),
}, (t) => ({ userIdx: index("user_scope_user_idx").on(t.userId) }));

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  refreshTokenHash: text("refresh_token_hash").notNull(),
  deviceId: uuid("device_id"),
  ip: varchar("ip", { length: 64 }),
  userAgent: text("user_agent"),
  expiresAt: ts("expires_at").notNull(),
  revokedAt: ts("revoked_at"),
  createdAt: createdAt(),
}, (t) => ({ userIdx: index("sessions_user_idx").on(t.userId), tokenIdx: index("sessions_token_idx").on(t.refreshTokenHash) }));

export const devices = pgTable("devices", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull(),
  platform: varchar("platform", { length: 16 }).notNull().default("UNKNOWN"), // WEB|ANDROID|IOS
  deviceUid: varchar("device_uid", { length: 255 }),
  pushToken: text("push_token"),
  pushProvider: varchar("push_provider", { length: 32 }), // expo|fcm|apns
  biometricEnabled: boolean("biometric_enabled").notNull().default(false),
  lastSeenAt: ts("last_seen_at"),
  revokedAt: ts("revoked_at"),
  createdAt: createdAt(),
}, (t) => ({ userIdx: index("devices_user_idx").on(t.userId), uidIdx: index("devices_uid_idx").on(t.deviceUid) }));

export const authEvents = pgTable("auth_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  type: varchar("type", { length: 48 }).notNull(), // LOGIN_SUCCESS | LOGIN_FAILED | LOGOUT | MFA... | SESSION_REVOKED | DEVICE_REVOKED
  ip: varchar("ip", { length: 64 }),
  userAgent: text("user_agent"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: createdAt(),
}, (t) => ({ userIdx: index("auth_events_user_idx").on(t.userId), typeIdx: index("auth_events_type_idx").on(t.type) }));

// ================= ELECTIONS =================
export const electionTypes = pgTable("election_types", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: varchar("key", { length: 64 }).notNull(),
  label: varchar("label", { length: 120 }).notNull(),
  description: text("description"),
}, (t) => ({ keyIdx: uniqueIndex("election_types_key_unique").on(t.key) }));

export const elections = pgTable("elections", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: varchar("slug", { length: 120 }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 64 }).notNull(),
  typeId: uuid("type_id").references(() => electionTypes.id),
  description: text("description"),
  status: electionStatusEnum("status").notNull().default("DRAFT"),
  electionDate: ts("election_date"),
  registrationOpensAt: ts("registration_opens_at"),
  registrationClosesAt: ts("registration_closes_at"),
  pollsOpenAt: ts("polls_open_at"),
  pollsCloseAt: ts("polls_close_at"),
  resultsExpectedAt: ts("results_expected_at"),
  timezone: varchar("timezone", { length: 64 }).notNull().default("Africa/Lagos"),
  jurisdictionLevel: geoLevelEnum("jurisdiction_level").notNull().default("COUNTRY"),
  stateId: uuid("state_id"),
  isDemo: boolean("is_demo").notNull().default(true), // simulated data labelling
  demoLabel: text("demo_label").notNull().default("SIMULATED DEMONSTRATION DATA — NOT OFFICIAL ELECTION RESULTS"),
  isPublished: boolean("is_published").notNull().default(false),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  archivedAt: ts("archived_at"),
}, (t) => ({ slugIdx: uniqueIndex("elections_slug_unique").on(t.slug), statusIdx: index("elections_status_idx").on(t.status) }));

export const electionPhases = pgTable("election_phases", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 120 }).notNull(),
  startsAt: ts("starts_at"),
  endsAt: ts("ends_at"),
  sortOrder: integer("sort_order").notNull().default(0),
  notes: text("notes"),
});

export const electionStatusHistory = pgTable("election_status_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  fromStatus: electionStatusEnum("from_status"),
  toStatus: electionStatusEnum("to_status").notNull(),
  changedBy: uuid("changed_by").references(() => users.id),
  reason: text("reason"),
  createdAt: createdAt(),
}, (t) => ({ electionIdx: index("election_status_history_idx").on(t.electionId) }));

export const electionConfiguration = pgTable("election_configuration", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  key: varchar("key", { length: 100 }).notNull(),
  value: jsonb("value").notNull(),
  version: integer("version").notNull().default(1),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: updatedAt(),
}, (t) => ({ uniq: uniqueIndex("election_config_unique").on(t.electionId, t.key, t.version) }));

export const contests = pgTable("contests", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  type: varchar("type", { length: 64 }).notNull(),
  constituencyId: uuid("constituency_id"),
  stateId: uuid("state_id"),
  lgaId: uuid("lga_id"),
  wardId: uuid("ward_id"),
  description: text("description"),
  ballotOrder: integer("ballot_order"),
  createdAt: createdAt(),
}, (t) => ({ electionIdx: index("contests_election_idx").on(t.electionId) }));

export const politicalParties = pgTable("political_parties", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 200 }).notNull(),
  shortName: varchar("short_name", { length: 32 }),
  abbreviation: varchar("abbreviation", { length: 16 }),
  slug: varchar("slug", { length: 120 }),
  color: varchar("color", { length: 16 }),
  logoUrl: text("logo_url"),
  headquarters: text("headquarters"),
  foundedYear: integer("founded_year"),
  isDemo: boolean("is_demo").notNull().default(true),
  createdAt: createdAt(),
}, (t) => ({ slugIdx: uniqueIndex("political_parties_slug_unique").on(t.slug) }));

export const electionParties = pgTable("election_parties", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  partyId: uuid("party_id").notNull().references(() => politicalParties.id, { onDelete: "cascade" }),
  isContesting: boolean("is_contesting").notNull().default(true),
}, (t) => ({ uniq: uniqueIndex("election_parties_unique").on(t.electionId, t.partyId) }));

export const candidates = pgTable("candidates", {
  id: uuid("id").primaryKey().defaultRandom(),
  fullName: varchar("full_name", { length: 200 }).notNull(),
  slug: varchar("slug", { length: 160 }),
  partyId: uuid("party_id").references(() => politicalParties.id),
  photoUrl: text("photo_url"),
  bio: text("bio"),
  gender: varchar("gender", { length: 24 }),
  homeStateId: uuid("home_state_id"),
  isDemo: boolean("is_demo").notNull().default(true),
  createdAt: createdAt(),
});

export const candidateContestAssignments = pgTable("candidate_contest_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  candidateId: uuid("candidate_id").notNull().references(() => candidates.id, { onDelete: "cascade" }),
  contestId: uuid("contest_id").notNull().references(() => contests.id, { onDelete: "cascade" }),
  partyId: uuid("party_id").references(() => politicalParties.id),
  ballotNumber: integer("ballot_number"),
  isIncumbent: boolean("is_incumbent").notNull().default(false),
}, (t) => ({ uniq: uniqueIndex("candidate_contest_unique").on(t.candidateId, t.contestId) }));

// ================= GEOGRAPHY =================
export const states = pgTable("states", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: varchar("code", { length: 16 }).notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  slug: varchar("slug", { length: 120 }),
  isFct: boolean("is_fct").notNull().default(false),
  boundary: multiPolygon("boundary"),
  centroid: point("centroid"),
  isDemo: boolean("is_demo").notNull().default(true),
  geographicVersionId: uuid("geographic_version_id"),
  createdAt: createdAt(),
}, (t) => ({ codeIdx: uniqueIndex("states_code_unique").on(t.code) }));

export const lgas = pgTable("lgas", {
  id: uuid("id").primaryKey().defaultRandom(),
  stateId: uuid("state_id").notNull().references(() => states.id, { onDelete: "cascade" }),
  code: varchar("code", { length: 32 }).notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  boundary: multiPolygon("boundary"),
  centroid: point("centroid"),
  isDemo: boolean("is_demo").notNull().default(true),
  createdAt: createdAt(),
}, (t) => ({ codeIdx: uniqueIndex("lgas_code_unique").on(t.code), stateIdx: index("lgas_state_idx").on(t.stateId) }));

export const wards = pgTable("wards", {
  id: uuid("id").primaryKey().defaultRandom(),
  lgaId: uuid("lga_id").notNull().references(() => lgas.id, { onDelete: "cascade" }),
  stateId: uuid("state_id").notNull().references(() => states.id, { onDelete: "cascade" }),
  code: varchar("code", { length: 48 }).notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  boundary: multiPolygon("boundary"),
  centroid: point("centroid"),
  isDemo: boolean("is_demo").notNull().default(true),
  createdAt: createdAt(),
}, (t) => ({ codeIdx: uniqueIndex("wards_code_unique").on(t.code), lgaIdx: index("wards_lga_idx").on(t.lgaId), stateIdx: index("wards_state_idx").on(t.stateId) }));

export const pollingUnits = pgTable("polling_units", {
  id: uuid("id").primaryKey().defaultRandom(),
  wardId: uuid("ward_id").notNull().references(() => wards.id, { onDelete: "cascade" }),
  lgaId: uuid("lga_id").notNull().references(() => lgas.id, { onDelete: "cascade" }),
  stateId: uuid("state_id").notNull().references(() => states.id, { onDelete: "cascade" }),
  code: varchar("code", { length: 64 }).notNull(),
  name: varchar("name", { length: 200 }).notNull(),
  address: text("address"),
  registeredVoters: integer("registered_voters").notNull().default(0),
  location: point("location"),
  isDemo: boolean("is_demo").notNull().default(true),
  createdAt: createdAt(),
}, (t) => ({ codeIdx: uniqueIndex("polling_units_code_unique").on(t.code), wardIdx: index("polling_units_ward_idx").on(t.wardId), lgaIdx: index("polling_units_lga_idx").on(t.lgaId), stateIdx: index("polling_units_state_idx").on(t.stateId) }));

export const constituencies = pgTable("constituencies", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 200 }).notNull(),
  type: varchar("type", { length: 32 }).notNull(), // SENATORIAL | FEDERAL | STATE
  stateId: uuid("state_id").references(() => states.id, { onDelete: "cascade" }),
  boundary: multiPolygon("boundary"),
  isDemo: boolean("is_demo").notNull().default(true),
}, (t) => ({ stateIdx: index("constituencies_state_idx").on(t.stateId) }));

export const geographicVersions = pgTable("geographic_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: varchar("label", { length: 120 }).notNull(),
  source: text("source"),
  notes: text("notes"),
  isActive: boolean("is_active").notNull().default(false),
  createdAt: createdAt(),
});

export const geographicImports = pgTable("geographic_imports", {
  id: uuid("id").primaryKey().defaultRandom(),
  level: geoLevelEnum("level").notNull(),
  fileName: varchar("file_name", { length: 255 }),
  totalRows: integer("total_rows").notNull().default(0),
  importedRows: integer("imported_rows").notNull().default(0),
  errorRows: integer("error_rows").notNull().default(0),
  errors: jsonb("errors").notNull().default([]),
  status: varchar("status", { length: 24 }).notNull().default("COMPLETED"),
  importedBy: uuid("imported_by").references(() => users.id),
  createdAt: createdAt(),
});

// ================= OBSERVERS =================
export const observerProfiles = pgTable("observer_profiles", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  observerCode: varchar("observer_code", { length: 32 }).notNull(),
  status: observerStatusEnum("status").notNull().default("PENDING"),
  organization: varchar("organization", { length: 200 }),
  accreditationNumber: varchar("accreditation_number", { length: 64 }),
  stateId: uuid("state_id").references(() => states.id),
  lgaId: uuid("lga_id").references(() => lgas.id),
  trainingCompletedAt: ts("training_completed_at"),
  trainingScore: integer("training_score"),
  protectPersonalInfo: boolean("protect_personal_info").notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => ({ userIdx: uniqueIndex("observer_profiles_user_unique").on(t.userId), codeIdx: uniqueIndex("observer_profiles_code_unique").on(t.observerCode), statusIdx: index("observer_status_idx").on(t.status) }));

export const observerAssignments = pgTable("observer_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  observerId: uuid("observer_id").notNull().references(() => observerProfiles.id, { onDelete: "cascade" }),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  pollingUnitId: uuid("polling_unit_id").notNull().references(() => pollingUnits.id, { onDelete: "cascade" }),
  contestId: uuid("contest_id").references(() => contests.id),
  status: assignmentStatusEnum("status").notNull().default("PROPOSED"),
  assignedBy: uuid("assigned_by").references(() => users.id),
  acceptedAt: ts("accepted_at"),
  startsAt: ts("starts_at"),
  endsAt: ts("ends_at"),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => ({ obsIdx: index("assignments_observer_idx").on(t.observerId), puIdx: index("assignments_pu_idx").on(t.pollingUnitId), uniq: uniqueIndex("assignments_unique").on(t.observerId, t.electionId, t.pollingUnitId, t.contestId) }));

export const observerTraining = pgTable("observer_training", {
  id: uuid("id").primaryKey().defaultRandom(),
  observerId: uuid("observer_id").notNull().references(() => observerProfiles.id, { onDelete: "cascade" }),
  module: varchar("module", { length: 160 }).notNull(),
  completedAt: ts("completed_at"),
  score: integer("score"),
  certificateUrl: text("certificate_url"),
});

export const observerCheckins = pgTable("observer_checkins", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull(),
  observerId: uuid("observer_id").notNull().references(() => observerProfiles.id, { onDelete: "cascade" }),
  assignmentId: uuid("assignment_id").references(() => observerAssignments.id),
  pollingUnitId: uuid("polling_unit_id").references(() => pollingUnits.id),
  type: varchar("type", { length: 16 }).notNull(), // CHECK_IN | CHECK_OUT
  location: point("location"),
  occurredAt: ts("occurred_at").notNull().default(sql`now()`),
  createdAt: createdAt(),
}, (t) => ({ obsIdx: index("checkins_observer_idx").on(t.observerId), uniq: uniqueIndex("checkins_client_unique").on(t.clientId) }));

export const observerAssignmentHistory = pgTable("observer_assignment_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  assignmentId: uuid("assignment_id").notNull().references(() => observerAssignments.id, { onDelete: "cascade" }),
  fromStatus: assignmentStatusEnum("from_status"),
  toStatus: assignmentStatusEnum("to_status").notNull(),
  changedBy: uuid("changed_by").references(() => users.id),
  createdAt: createdAt(),
});

// ================= POLLING UNIT AGENTS (separate from observers) =================
export const pollingUnitAgents = pgTable("polling_unit_agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  agentCode: varchar("agent_code", { length: 32 }).notNull(),
  fullName: varchar("full_name", { length: 200 }).notNull(),
  phoneE164: varchar("phone_e164", { length: 32 }).notNull(),
  phoneLast4: varchar("phone_last4", { length: 4 }).notNull(),
  status: agentStatusEnum("status").notNull().default("INVITED"),
  createdByUserId: uuid("created_by_user_id").references(() => users.id, { onDelete: "set null" }),
  invitedAt: ts("invited_at").notNull().default(sql`now()`),
  activatedAt: ts("activated_at"),
  disabledAt: ts("disabled_at"),
  lastCheckinAt: ts("last_checkin_at"),
  lastSeenAt: ts("last_seen_at"),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: ts("deleted_at"),
}, (t) => ({
  userIdx: uniqueIndex("pu_agents_user_unique").on(t.userId),
  codeIdx: uniqueIndex("pu_agents_code_unique").on(t.agentCode),
  phoneIdx: uniqueIndex("pu_agents_phone_unique").on(t.phoneE164),
  statusIdx: index("pu_agents_status_idx").on(t.status),
}));

export const agentPuAssignments = pgTable("agent_pu_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id").notNull().references(() => pollingUnitAgents.id, { onDelete: "cascade" }),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  pollingUnitId: uuid("polling_unit_id").notNull().references(() => pollingUnits.id, { onDelete: "cascade" }),
  contestId: uuid("contest_id").references(() => contests.id, { onDelete: "set null" }),
  status: varchar("status", { length: 24 }).notNull().default("ACTIVE"), // ACTIVE | REVOKED
  assignedByUserId: uuid("assigned_by_user_id").references(() => users.id, { onDelete: "set null" }),
  notes: text("notes"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => ({
  agentElectionIdx: uniqueIndex("agent_pu_assignments_agent_election_unique").on(t.agentId, t.electionId),
  electionPuIdx: index("agent_pu_assignments_election_pu_idx").on(t.electionId, t.pollingUnitId),
}));

export const agentCheckins = pgTable("agent_checkins", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull(),
  agentId: uuid("agent_id").notNull().references(() => pollingUnitAgents.id, { onDelete: "cascade" }),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  pollingUnitId: uuid("polling_unit_id").notNull().references(() => pollingUnits.id, { onDelete: "cascade" }),
  assignmentId: uuid("assignment_id").references(() => agentPuAssignments.id, { onDelete: "set null" }),
  type: varchar("type", { length: 16 }).notNull(), // CHECK_IN | CHECK_OUT
  location: point("location"),
  gpsAccuracyMeters: doublePrecision("gps_accuracy_meters"),
  distanceFromPuMeters: doublePrecision("distance_from_pu_meters"),
  isSuspiciousGps: boolean("is_suspicious_gps").notNull().default(false),
  channel: agentChannelEnum("channel").notNull().default("WEB"),
  occurredAt: ts("occurred_at").notNull().default(sql`now()`),
  createdAt: createdAt(),
}, (t) => ({
  clientUniq: uniqueIndex("agent_checkins_client_unique").on(t.clientId),
  agentIdx: index("agent_checkins_agent_idx").on(t.agentId, t.occurredAt),
  puIdx: index("agent_checkins_pu_idx").on(t.electionId, t.pollingUnitId),
}));

export const agentCheckpoints = pgTable("agent_checkpoints", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull(),
  agentId: uuid("agent_id").notNull().references(() => pollingUnitAgents.id, { onDelete: "cascade" }),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  pollingUnitId: uuid("polling_unit_id").notNull().references(() => pollingUnits.id, { onDelete: "cascade" }),
  checkpointType: agentCheckpointTypeEnum("checkpoint_type").notNull(),
  notes: text("notes"),
  location: point("location"),
  distanceFromPuMeters: doublePrecision("distance_from_pu_meters"),
  isSuspiciousGps: boolean("is_suspicious_gps").notNull().default(false),
  channel: agentChannelEnum("channel").notNull().default("WEB"),
  occurredAt: ts("occurred_at").notNull().default(sql`now()`),
  createdAt: createdAt(),
}, (t) => ({
  clientUniq: uniqueIndex("agent_checkpoints_client_unique").on(t.clientId),
  puCheckpointIdx: index("agent_checkpoints_pu_idx").on(t.electionId, t.pollingUnitId, t.checkpointType, t.occurredAt),
}));

export const agentMessages = pgTable("agent_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id"),
  agentId: uuid("agent_id").notNull().references(() => pollingUnitAgents.id, { onDelete: "cascade" }),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  pollingUnitId: uuid("polling_unit_id").references(() => pollingUnits.id, { onDelete: "set null" }),
  direction: agentMessageDirectionEnum("direction").notNull(),
  channel: agentChannelEnum("channel").notNull().default("WEB"),
  senderUserId: uuid("sender_user_id").references(() => users.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  quickStatus: varchar("quick_status", { length: 64 }),
  isUrgent: boolean("is_urgent").notNull().default(false),
  isPanic: boolean("is_panic").notNull().default(false),
  acknowledgedByUserId: uuid("acknowledged_by_user_id").references(() => users.id, { onDelete: "set null" }),
  acknowledgedAt: ts("acknowledged_at"),
  providerMessageId: text("provider_message_id"),
  deliveryStatus: varchar("delivery_status", { length: 24 }).notNull().default("RECEIVED"),
  createdAt: createdAt(),
}, (t) => ({
  clientUniq: uniqueIndex("agent_messages_client_unique").on(t.clientId),
  agentIdx: index("agent_messages_agent_idx").on(t.agentId, t.createdAt),
  panicIdx: index("agent_messages_panic_idx").on(t.electionId, t.isPanic, t.acknowledgedAt),
}));

export const smsInboundLogs = pgTable("sms_inbound_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  provider: varchar("provider", { length: 32 }).notNull(),
  providerMessageId: text("provider_message_id"),
  senderPhoneE164: varchar("sender_phone_e164", { length: 32 }).notNull(),
  rawText: text("raw_text").notNull(),
  parsedCommand: varchar("parsed_command", { length: 32 }),
  parsedPayload: jsonb("parsed_payload"),
  matchedAgentId: uuid("matched_agent_id").references(() => pollingUnitAgents.id, { onDelete: "set null" }),
  status: varchar("status", { length: 32 }).notNull(),
  errorReason: text("error_reason"),
  replyText: text("reply_text"),
  isSimulated: boolean("is_simulated").notNull().default(false),
  createdAt: createdAt(),
}, (t) => ({
  senderIdx: index("sms_inbound_sender_idx").on(t.senderPhoneE164, t.createdAt),
}));

export const submissionAnomalyFlags = pgTable("submission_anomaly_flags", {
  id: uuid("id").primaryKey().defaultRandom(),
  targetType: varchar("target_type", { length: 32 }).notNull(), // RESULT | CHECKIN | CHECKPOINT | INCIDENT | EVIDENCE
  targetId: uuid("target_id").notNull(),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  pollingUnitId: uuid("polling_unit_id").references(() => pollingUnits.id, { onDelete: "set null" }),
  agentId: uuid("agent_id").references(() => pollingUnitAgents.id, { onDelete: "set null" }),
  flagType: submissionAnomalyTypeEnum("flag_type").notNull(),
  severity: varchar("severity", { length: 16 }).notNull().default("WARNING"),
  details: jsonb("details").notNull().default({}),
  resolvedAt: ts("resolved_at"),
  resolvedByUserId: uuid("resolved_by_user_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: createdAt(),
}, (t) => ({
  targetIdx: index("submission_anomaly_target_idx").on(t.targetType, t.targetId),
  electionIdx: index("submission_anomaly_election_idx").on(t.electionId, t.pollingUnitId),
}));

// ================= OBSERVATIONS =================
export const observationTemplates = pgTable("observation_templates", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").references(() => elections.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 160 }).notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
});

export const observationQuestions = pgTable("observation_questions", {
  id: uuid("id").primaryKey().defaultRandom(),
  templateId: uuid("template_id").notNull().references(() => observationTemplates.id, { onDelete: "cascade" }),
  prompt: text("prompt").notNull(),
  type: varchar("type", { length: 24 }).notNull().default("TEXT"), // TEXT|BOOLEAN|NUMBER|CHOICE
  options: jsonb("options"),
  isRequired: boolean("is_required").notNull().default(false),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const observations = pgTable("observations", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull(),
  observerId: uuid("observer_id").references(() => observerProfiles.id),
  agentId: uuid("agent_id").references(() => pollingUnitAgents.id),
  submittedByUserId: uuid("submitted_by_user_id").references(() => users.id),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  assignmentId: uuid("assignment_id").references(() => observerAssignments.id),
  pollingUnitId: uuid("polling_unit_id").references(() => pollingUnits.id),
  templateId: uuid("template_id").references(() => observationTemplates.id),
  title: varchar("title", { length: 200 }),
  description: text("description").notNull(),
  occurredAt: ts("occurred_at"),
  location: point("location"),
  source: varchar("source", { length: 16 }).notNull().default("WEB"),
  syncState: syncStateEnum("sync_state").notNull().default("RECEIVED_BY_SERVER"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => ({ uniq: uniqueIndex("observations_client_unique").on(t.clientId), obsIdx: index("observations_observer_idx").on(t.observerId), puIdx: index("observations_pu_idx").on(t.pollingUnitId) }));

export const observationAnswers = pgTable("observation_answers", {
  id: uuid("id").primaryKey().defaultRandom(),
  observationId: uuid("observation_id").notNull().references(() => observations.id, { onDelete: "cascade" }),
  questionId: uuid("question_id").notNull().references(() => observationQuestions.id, { onDelete: "cascade" }),
  value: jsonb("value"),
});

export const observationVersions = pgTable("observation_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  observationId: uuid("observation_id").notNull().references(() => observations.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  createdAt: createdAt(),
}, (t) => ({ uniq: uniqueIndex("observation_versions_unique").on(t.observationId, t.version) }));

// ================= RESULTS =================
export const resultSubmissions = pgTable("result_submissions", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull(), // unique client-generated id; idempotency key
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  contestId: uuid("contest_id").notNull().references(() => contests.id, { onDelete: "cascade" }),
  pollingUnitId: uuid("polling_unit_id").notNull().references(() => pollingUnits.id, { onDelete: "cascade" }),
  stateId: uuid("state_id"),
  lgaId: uuid("lga_id"),
  wardId: uuid("ward_id"),
  observerId: uuid("observer_id").references(() => observerProfiles.id),
  agentId: uuid("agent_id").references(() => pollingUnitAgents.id),
  submittedByUserId: uuid("submitted_by_user_id").references(() => users.id),
  status: resultStatusEnum("status").notNull().default("RECEIVED"),
  syncState: syncStateEnum("sync_state").notNull().default("RECEIVED_BY_SERVER"),
  version: integer("version").notNull().default(1),
  registeredVoters: integer("registered_voters").notNull(),
  accreditedVoters: integer("accredited_voters").notNull(),
  totalBallotsCast: integer("total_ballots_cast").notNull(),
  validVotes: integer("valid_votes").notNull(),
  invalidVotes: integer("invalid_votes").notNull(),
  rejectedBallots: integer("rejected_ballots").notNull(),
  observerNotes: text("observer_notes"),
  arithmeticOk: boolean("arithmetic_ok").notNull().default(true),
  validationIssues: jsonb("validation_issues").notNull().default([]),
  submissionLocation: point("submission_location"),
  suspiciousFlags: jsonb("suspicious_flags").notNull().default([]),
  isFlaggedSuspicious: boolean("is_flagged_suspicious").notNull().default(false),
  source: varchar("source", { length: 16 }).notNull().default("WEB"),
  isOfficialDeclaration: boolean("is_official_declaration").notNull().default(false), // monitored vs official
  submittedAt: ts("submitted_at").notNull().default(sql`now()`),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => ({
  clientIdx: uniqueIndex("result_submissions_client_unique").on(t.clientId),
  puIdx: index("result_pu_idx").on(t.pollingUnitId),
  statusIdx: index("result_status_idx").on(t.status),
  electionIdx: index("result_election_idx").on(t.electionId, t.contestId),
}));

export const resultSubmissionVersions = pgTable("result_submission_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  snapshot: jsonb("snapshot").notNull(), // full immutable copy incl. candidate votes
  status: resultStatusEnum("status").notNull(),
  changeReason: text("change_reason"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
}, (t) => ({ uniq: uniqueIndex("result_versions_unique").on(t.resultSubmissionId, t.version) }));

export const resultCandidateVotes = pgTable("result_candidate_votes", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  candidateId: uuid("candidate_id").notNull().references(() => candidates.id, { onDelete: "cascade" }),
  votes: integer("votes").notNull(),
}, (t) => ({ uniq: uniqueIndex("result_candidate_unique").on(t.resultSubmissionId, t.candidateId) }));

export const resultSourceDocuments = pgTable("result_source_documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  evidenceId: uuid("evidence_id").notNull(),
  kind: varchar("kind", { length: 32 }).notNull().default("RESULT_SHEET"),
});

export const resultPublications = pgTable("result_publications", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  publishedBy: uuid("published_by").references(() => users.id),
  publishedAt: ts("published_at").notNull().default(sql`now()`),
  publicationScope: varchar("publication_scope", { length: 24 }).notNull().default("PUBLIC"),
  notes: text("notes"),
  withdrawnAt: ts("withdrawn_at"),
});

export const resultCorrections = pgTable("result_corrections", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  newSubmissionId: uuid("new_submission_id").references(() => resultSubmissions.id),
  requestedBy: uuid("requested_by").references(() => users.id),
  reason: text("reason").notNull(),
  status: varchar("status", { length: 24 }).notNull().default("REQUESTED"),
  resolvedBy: uuid("resolved_by").references(() => users.id),
  createdAt: createdAt(),
  resolvedAt: ts("resolved_at"),
});

export const resultDiscrepancies = pgTable("result_discrepancies", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  code: varchar("code", { length: 64 }).notNull(),
  message: text("message").notNull(),
  severity: varchar("severity", { length: 16 }).notNull().default("ERROR"),
  resolvedAt: ts("resolved_at"),
  createdAt: createdAt(),
});

export const resultAggregates = pgTable("result_aggregates", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  contestId: uuid("contest_id").notNull().references(() => contests.id, { onDelete: "cascade" }),
  scopeLevel: geoLevelEnum("scope_level").notNull(), // COUNTRY|STATE|LGA|WARD|POLLING_UNIT
  scopeId: uuid("scope_id"), // null for COUNTRY
  candidateId: uuid("candidate_id").notNull(),
  votes: integer("votes").notNull().default(0),
  reportingUnits: integer("reporting_units").notNull().default(0),
  totalUnits: integer("total_units").notNull().default(0),
  updatedAt: updatedAt(),
}, (t) => ({ uniq: uniqueIndex("aggregate_unique").on(t.electionId, t.contestId, t.scopeLevel, t.scopeId, t.candidateId) }));

export const resultAggregateVersions = pgTable("result_aggregate_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").notNull(),
  contestId: uuid("contest_id").notNull(),
  scopeLevel: geoLevelEnum("scope_level").notNull(),
  scopeId: uuid("scope_id"),
  snapshot: jsonb("snapshot").notNull(),
  createdAt: createdAt(),
});

// ================= VERIFICATION =================
export const verificationRules = pgTable("verification_rules", {
  id: uuid("id").primaryKey().defaultRandom(),
  electionId: uuid("election_id").references(() => elections.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 160 }).notNull(),
  rule: jsonb("rule").notNull(),
  isActive: boolean("is_active").notNull().default(true),
});

export const verificationReviews = pgTable("verification_reviews", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  reviewerId: uuid("reviewer_id").references(() => users.id),
  assignedBy: uuid("assigned_by").references(() => users.id),
  status: varchar("status", { length: 24 }).notNull().default("PENDING"),
  createdAt: createdAt(),
});

export const verificationFindings = pgTable("verification_findings", {
  id: uuid("id").primaryKey().defaultRandom(),
  reviewId: uuid("review_id").notNull().references(() => verificationReviews.id, { onDelete: "cascade" }),
  code: varchar("code", { length: 64 }).notNull(),
  message: text("message").notNull(),
  severity: varchar("severity", { length: 16 }).notNull().default("INFO"),
});

export const verificationDecisions = pgTable("verification_decisions", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  reviewerId: uuid("reviewer_id").references(() => users.id),
  decision: verificationDecisionEnum("decision").notNull(),
  comments: text("comments"),
  createdAt: createdAt(),
}, (t) => ({ rsIdx: index("verification_decisions_rs_idx").on(t.resultSubmissionId) }));

export const verificationHistory = pgTable("verification_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  resultSubmissionId: uuid("result_submission_id").notNull().references(() => resultSubmissions.id, { onDelete: "cascade" }),
  action: varchar("action", { length: 48 }).notNull(),
  fromStatus: resultStatusEnum("from_status"),
  toStatus: resultStatusEnum("to_status"),
  actorId: uuid("actor_id").references(() => users.id),
  notes: text("notes"),
  createdAt: createdAt(),
}, (t) => ({ rsIdx: index("verification_history_rs_idx").on(t.resultSubmissionId) }));

// ================= INCIDENTS =================
export const incidentCategories = pgTable("incident_categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: varchar("key", { length: 64 }).notNull(),
  label: varchar("label", { length: 120 }).notNull(),
}, (t) => ({ keyIdx: uniqueIndex("incident_categories_key_unique").on(t.key) }));

export const incidents = pgTable("incidents", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull(),
  electionId: uuid("election_id").notNull().references(() => elections.id, { onDelete: "cascade" }),
  category: incidentCategoryEnum("category").notNull(),
  severity: incidentSeverityEnum("severity").notNull().default("MEDIUM"),
  status: incidentStatusEnum("status").notNull().default("REPORTED"),
  claimStatus: incidentClaimStatusEnum("claim_status").notNull().default("ALLEGATION"), // allegation vs verified finding
  title: varchar("title", { length: 300 }).notNull(),
  description: text("description").notNull(),
  reportedByUserId: uuid("reported_by_user_id").references(() => users.id),
  observerId: uuid("observer_id").references(() => observerProfiles.id),
  agentId: uuid("agent_id").references(() => pollingUnitAgents.id),
  stateId: uuid("state_id").references(() => states.id),
  lgaId: uuid("lga_id").references(() => lgas.id),
  wardId: uuid("ward_id").references(() => wards.id),
  pollingUnitId: uuid("polling_unit_id").references(() => pollingUnits.id),
  location: point("location"),
  occurredAt: ts("occurred_at"),
  assignedToUserId: uuid("assigned_to_user_id").references(() => users.id),
  isUrgent: boolean("is_urgent").notNull().default(false),
  isPanic: boolean("is_panic").notNull().default(false),
  isPublic: boolean("is_public").notNull().default(false), // publication decision separate
  publicTitle: varchar("public_title", { length: 300 }),
  publicDescription: text("public_description"),
  source: varchar("source", { length: 16 }).notNull().default("WEB"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => ({ clientUniq: uniqueIndex("incidents_client_unique").on(t.clientId), puIdx: index("incidents_pu_idx").on(t.pollingUnitId), statusIdx: index("incidents_status_idx").on(t.status) }));

export const incidentVersions = pgTable("incident_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  incidentId: uuid("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  createdAt: createdAt(),
}, (t) => ({ uniq: uniqueIndex("incident_versions_unique").on(t.incidentId, t.version) }));

export const incidentReviews = pgTable("incident_reviews", {
  id: uuid("id").primaryKey().defaultRandom(),
  incidentId: uuid("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  reviewerId: uuid("reviewer_id").references(() => users.id),
  notes: text("notes"),
  investigationNotes: text("investigation_notes"),
  resolution: text("resolution"),
  createdAt: createdAt(),
});

export const incidentEscalations = pgTable("incident_escalations", {
  id: uuid("id").primaryKey().defaultRandom(),
  incidentId: uuid("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  escalatedBy: uuid("escalated_by").references(() => users.id),
  escalatedToUserId: uuid("escalated_to_user_id").references(() => users.id),
  reason: text("reason"),
  createdAt: createdAt(),
});

export const incidentPublications = pgTable("incident_publications", {
  id: uuid("id").primaryKey().defaultRandom(),
  incidentId: uuid("incident_id").notNull().references(() => incidents.id, { onDelete: "cascade" }),
  publishedBy: uuid("published_by").references(() => users.id),
  publishedAt: ts("published_at").notNull().default(sql`now()`),
  withdrawnAt: ts("withdrawn_at"),
});

// ================= EVIDENCE =================
export const evidenceAssets = pgTable("evidence_assets", {
  id: uuid("id").primaryKey().defaultRandom(),
  uploaderId: uuid("uploader_id").references(() => users.id),
  agentId: uuid("agent_id").references(() => pollingUnitAgents.id),
  type: evidenceTypeEnum("type").notNull().default("IMAGE"),
  mimeType: varchar("mime_type", { length: 120 }).notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  byteSize: integer("byte_size").notNull(),
  storageKey: text("storage_key").notNull(), // private object storage key
  sha256: varchar("sha256", { length: 64 }),
  capturedAt: ts("captured_at"),
  exifCapturedAt: ts("exif_captured_at"),
  location: point("location"),
  isRedacted: boolean("is_redacted").notNull().default(false),
  redactionNotes: text("redaction_notes"),
  retentionUntil: ts("retention_until"),
  scanStatus: varchar("scan_status", { length: 24 }).notNull().default("PENDING"), // PENDING|CLEAN|REJECTED
  createdAt: createdAt(),
}, (t) => ({ uploaderIdx: index("evidence_uploader_idx").on(t.uploaderId) }));

export const evidenceLinks = pgTable("evidence_links", {
  id: uuid("id").primaryKey().defaultRandom(),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceAssets.id, { onDelete: "cascade" }),
  targetType: varchar("target_type", { length: 32 }).notNull(), // RESULT|INCIDENT|OBSERVATION
  targetId: uuid("target_id").notNull(),
  createdAt: createdAt(),
}, (t) => ({ uniq: uniqueIndex("evidence_links_unique").on(t.evidenceId, t.targetType, t.targetId), targetIdx: index("evidence_target_idx").on(t.targetType, t.targetId) }));

export const evidenceHashes = pgTable("evidence_hashes", {
  id: uuid("id").primaryKey().defaultRandom(),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceAssets.id, { onDelete: "cascade" }),
  algorithm: varchar("algorithm", { length: 16 }).notNull().default("SHA-256"),
  hash: varchar("hash", { length: 128 }).notNull(),
});

export const evidenceMetadata = pgTable("evidence_metadata", {
  id: uuid("id").primaryKey().defaultRandom(),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceAssets.id, { onDelete: "cascade" }),
  key: varchar("key", { length: 100 }).notNull(),
  value: text("value"),
});

export const evidenceAccessLogs = pgTable("evidence_access_logs", {
  id: uuid("id").primaryKey().defaultRandom(),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceAssets.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id),
  action: varchar("action", { length: 24 }).notNull(), // VIEW|DOWNLOAD|URL_ISSUED
  ip: varchar("ip", { length: 64 }),
  createdAt: createdAt(),
}, (t) => ({ evIdx: index("evidence_access_ev_idx").on(t.evidenceId) }));

export const evidenceRedactions = pgTable("evidence_redactions", {
  id: uuid("id").primaryKey().defaultRandom(),
  evidenceId: uuid("evidence_id").notNull().references(() => evidenceAssets.id, { onDelete: "cascade" }),
  region: jsonb("region").notNull(),
  reason: text("reason"),
  createdBy: uuid("created_by").references(() => users.id),
  createdAt: createdAt(),
});

// ================= NOTIFICATIONS =================
export const notifications = pgTable("notifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: notificationTypeEnum("type").notNull(),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body"),
  data: jsonb("data").notNull().default({}), // no sensitive evidence in push payloads
  readAt: ts("read_at"),
  createdAt: createdAt(),
}, (t) => ({ userIdx: index("notifications_user_idx").on(t.userId), readIdx: index("notifications_read_idx").on(t.readAt) }));

export const notificationPreferences = pgTable("notification_preferences", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  inApp: boolean("in_app").notNull().default(true),
  push: boolean("push").notNull().default(true),
  email: boolean("email").notNull().default(false), // integration readiness
  sms: boolean("sms").notNull().default(false), // integration readiness
  types: jsonb("types").notNull().default({}),
});

export const notificationDeliveries = pgTable("notification_deliveries", {
  id: uuid("id").primaryKey().defaultRandom(),
  notificationId: uuid("notification_id").notNull().references(() => notifications.id, { onDelete: "cascade" }),
  deviceId: uuid("device_id").references(() => devices.id, { onDelete: "set null" }),
  channel: varchar("channel", { length: 16 }).notNull(), // PUSH|EMAIL|SMS|WEBHOOK|IN_APP
  provider: varchar("provider", { length: 32 }),
  status: varchar("status", { length: 24 }).notNull().default("PENDING"), // PENDING|SENT|DELIVERED|FAILED — no 'delivered' without confirmation
  providerMessageId: text("provider_message_id"),
  error: text("error"),
  attemptedAt: ts("attempted_at"),
  deliveredAt: ts("delivered_at"),
});

// ================= SYNC / OPERATIONS =================
export const syncReceipts = pgTable("sync_receipts", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull(),
  kind: varchar("kind", { length: 32 }).notNull(),
  deviceId: uuid("device_id"),
  userId: uuid("user_id").references(() => users.id),
  accepted: boolean("accepted").notNull(),
  duplicate: boolean("duplicate").notNull().default(false),
  serverId: uuid("server_id"),
  syncState: syncStateEnum("sync_state").notNull(),
  error: text("error"),
  processedAt: ts("processed_at").notNull().default(sql`now()`),
}, (t) => ({ clientUniq: uniqueIndex("sync_receipts_client_kind_unique").on(t.clientId, t.kind) }));

export const syncFailures = pgTable("sync_failures", {
  id: uuid("id").primaryKey().defaultRandom(),
  clientId: uuid("client_id").notNull(),
  kind: varchar("kind", { length: 32 }).notNull(),
  deviceId: uuid("device_id"),
  userId: uuid("user_id").references(() => users.id),
  error: text("error").notNull(),
  payload: jsonb("payload"),
  retryCount: integer("retry_count").notNull().default(0),
  createdAt: createdAt(),
});

export const backgroundJobs = pgTable("background_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: varchar("type", { length: 64 }).notNull(),
  payload: jsonb("payload").notNull().default({}),
  status: varchar("status", { length: 24 }).notNull().default("PENDING"), // PENDING|RUNNING|DONE|FAILED
  attempts: integer("attempts").notNull().default(0),
  runAt: ts("run_at").notNull().default(sql`now()`),
  lastError: text("last_error"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, (t) => ({ statusIdx: index("jobs_status_idx").on(t.status, t.runAt) }));

export const outboxEvents = pgTable("outbox_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  aggregateType: varchar("aggregate_type", { length: 48 }).notNull(),
  aggregateId: uuid("aggregate_id").notNull(),
  eventType: varchar("event_type", { length: 64 }).notNull(),
  payload: jsonb("payload").notNull(),
  isPublic: boolean("is_public").notNull().default(false), // public channels only get approved info
  publishedAt: ts("published_at"),
  createdAt: createdAt(),
}, (t) => ({ pendingIdx: index("outbox_pending_idx").on(t.publishedAt), typeIdx: index("outbox_type_idx").on(t.eventType) }));

// ================= AUDIT =================
export const auditEvents = pgTable("audit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  actorRole: varchar("actor_role", { length: 64 }),
  action: varchar("action", { length: 64 }).notNull(),
  targetType: varchar("target_type", { length: 48 }),
  targetId: uuid("target_id"),
  ip: varchar("ip", { length: 64 }),
  userAgent: text("user_agent"),
  before: jsonb("before"),
  after: jsonb("after"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: createdAt(),
}, (t) => ({ actorIdx: index("audit_actor_idx").on(t.actorId), actionIdx: index("audit_action_idx").on(t.action), targetIdx: index("audit_target_idx").on(t.targetType, t.targetId), createdIdx: index("audit_created_idx").on(t.createdAt) }));

export const administrativeActions = pgTable("administrative_actions", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  action: varchar("action", { length: 64 }).notNull(),
  targetType: varchar("target_type", { length: 48 }),
  targetId: uuid("target_id"),
  reason: text("reason"),
  metadata: jsonb("metadata").notNull().default({}),
  createdAt: createdAt(),
});

export const publicationEvents = pgTable("publication_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  targetType: varchar("target_type", { length: 48 }).notNull(),
  targetId: uuid("target_id").notNull(),
  action: varchar("action", { length: 32 }).notNull(), // PUBLISHED|WITHDRAWN|CORRECTED
  actorId: uuid("actor_id").references(() => users.id),
  createdAt: createdAt(),
});

export const securityEvents = pgTable("security_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  type: varchar("type", { length: 48 }).notNull(),
  severity: varchar("severity", { length: 16 }).notNull().default("INFO"),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  ip: varchar("ip", { length: 64 }),
  details: jsonb("details").notNull().default({}),
  createdAt: createdAt(),
});

export const retentionEvents = pgTable("retention_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  targetType: varchar("target_type", { length: 48 }).notNull(),
  targetId: uuid("target_id").notNull(),
  action: varchar("action", { length: 32 }).notNull(), // PURGED|ARCHIVED|REDACTED
  reason: text("reason"),
  createdAt: createdAt(),
});

export const schema = {};
