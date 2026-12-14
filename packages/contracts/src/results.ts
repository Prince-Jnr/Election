import { z } from "zod";
import { resultStatusSchema, syncStateSchema } from "./enums";

/** Candidate vote row. Never silently changed by the server. */
export const candidateVoteSchema = z.object({
  candidateId: z.string().uuid(),
  votes: z.number().int().min(0).max(10_000_000),
});
export type CandidateVote = z.infer<typeof candidateVoteSchema>;

/**
 * Result capture payload. Every field is entered by a human observer;
 * the server validates arithmetic but NEVER mutates submitted values.
 */
export const resultSubmissionSchema = z.object({
  /** Unique client-generated identifier; backend enforces idempotency. */
  clientId: z.string().uuid(),
  electionId: z.string().uuid(),
  contestId: z.string().uuid(),
  pollingUnitId: z.string().uuid(),
  stateId: z.string().uuid().optional(),
  lgaId: z.string().uuid().optional(),
  wardId: z.string().uuid().optional(),
  registeredVoters: z.number().int().min(0),
  accreditedVoters: z.number().int().min(0),
  totalBallotsCast: z.number().int().min(0),
  validVotes: z.number().int().min(0),
  invalidVotes: z.number().int().min(0),
  rejectedBallots: z.number().int().min(0),
  candidateVotes: z.array(candidateVoteSchema).min(1),
  observerNotes: z.string().max(4000).optional(),
  evidenceIds: z.array(z.string().uuid()).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  submittedAt: z.string().datetime().optional(),
  /** Echo of locally entered values for audit; server stores both raw and validated. */
  source: z.enum(["WEB", "ANDROID", "IOS", "OFFLINE_SYNC", "SMS"]).default("WEB"),
});
export type ResultSubmissionInput = z.infer<typeof resultSubmissionSchema>;

export const resultSubmissionSchemaOut = z.object({
  id: z.string().uuid(),
  clientId: z.string().uuid(),
  electionId: z.string().uuid(),
  contestId: z.string().uuid(),
  pollingUnitId: z.string().uuid(),
  observerId: z.string().uuid().nullable(),
  submittedByUserId: z.string().uuid().nullable(),
  status: resultStatusSchema,
  syncState: syncStateSchema,
  version: z.number().int(),
  registeredVoters: z.number().int(),
  accreditedVoters: z.number().int(),
  totalBallotsCast: z.number().int(),
  validVotes: z.number().int(),
  invalidVotes: z.number().int(),
  rejectedBallots: z.number().int(),
  candidateVotes: z.array(candidateVoteSchema.extend({ id: z.string().uuid() })),
  submittedAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ResultSubmission = z.infer<typeof resultSubmissionSchemaOut>;

/** Output of arithmetic validation. Non-destructive. */
export const arithmeticValidationSchema = z.object({
  ok: z.boolean(),
  issues: z.array(
    z.object({
      code: z.string(),
      message: z.string(),
      severity: z.enum(["ERROR", "WARNING"]),
    }),
  ),
  computed: z.object({
    totalBallotsCastMinusValidPlusInvalid: z.number().int(),
    validVotesMinusCandidateSum: z.number().int(),
    accreditedMinusBallotsCast: z.number().int(),
    candidateVoteSum: z.number().int(),
  }),
});
export type ArithmeticValidation = z.infer<typeof arithmeticValidationSchema>;
