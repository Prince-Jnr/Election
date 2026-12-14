import { and, eq, ne, inArray, sql } from "drizzle-orm";
import type { SubmissionAnomalyType } from "@ewn/contracts";
import { db } from "../db";
import { evidenceAssets, pollingUnits, resultCandidateVotes, resultDiscrepancies, resultSubmissions, submissionAnomalyFlags } from "../db/schema";

export interface DetectedAnomaly {
  flagType: SubmissionAnomalyType;
  severity: "WARNING" | "CRITICAL";
  message: string;
  details: Record<string, unknown>;
}

export function getGpsMaxDistanceMeters(): number {
  const n = Number(process.env.AGENT_GPS_MAX_DISTANCE_METERS ?? 500);
  return Number.isFinite(n) && n > 0 ? n : 500;
}

export function getPhotoTimeMaxSkewMinutes(): number {
  const n = Number(process.env.AGENT_PHOTO_TIME_MAX_SKEW_MINUTES ?? 60);
  return Number.isFinite(n) && n > 0 ? n : 60;
}

/** Great-circle Haversine distance in meters between two WGS84 points. */
export function haversineDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6_371_000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/** Pure GPS & photo-timestamp anomaly checks (unit-testable without DB). */
export function detectSubmissionAnomalies(input: {
  puCoords?: { lat: number; lng: number } | null;
  submittedCoords?: { lat: number; lng: number } | null;
  submittedAt: Date;
  photoTimestamps?: Date[];
  maxDistanceMeters?: number;
  maxPhotoSkewMinutes?: number;
}): { distanceFromPuMeters: number | null; anomalies: DetectedAnomaly[] } {
  const anomalies: DetectedAnomaly[] = [];
  const maxDist = input.maxDistanceMeters ?? getGpsMaxDistanceMeters();
  const maxSkewMs = (input.maxPhotoSkewMinutes ?? getPhotoTimeMaxSkewMinutes()) * 60_000;

  let distanceFromPuMeters: number | null = null;
  if (input.puCoords && input.submittedCoords) {
    distanceFromPuMeters = haversineDistanceMeters(
      input.puCoords.lat,
      input.puCoords.lng,
      input.submittedCoords.lat,
      input.submittedCoords.lng,
    );
    if (distanceFromPuMeters > maxDist) {
      anomalies.push({
        flagType: "GPS_FAR_FROM_PU",
        severity: "WARNING",
        message: `Submitted GPS is ${distanceFromPuMeters}m from polling unit coordinates (limit ${maxDist}m).`,
        details: { distanceMeters: distanceFromPuMeters, maxDistanceMeters: maxDist },
      });
    }
  }

  for (const captured of input.photoTimestamps ?? []) {
    const diffMs = Math.abs(input.submittedAt.getTime() - captured.getTime());
    if (diffMs > maxSkewMs) {
      const diffMinutes = Math.round(diffMs / 60_000);
      anomalies.push({
        flagType: "PHOTO_TIMESTAMP_MISMATCH",
        severity: "WARNING",
        message: `Evidence photo timestamp differs from submission time by ${diffMinutes} minutes.`,
        details: { diffMinutes, capturedAt: captured.toISOString(), submittedAt: input.submittedAt.toISOString() },
      });
    }
  }

  return { distanceFromPuMeters, anomalies };
}

export async function getPollingUnitCoords(pollingUnitId: string): Promise<{ lat: number; lng: number } | null> {
  const res = await db.execute(
    sql`SELECT ST_Y(location::geometry) AS lat, ST_X(location::geometry) AS lng FROM polling_units WHERE id = ${pollingUnitId} AND location IS NOT NULL LIMIT 1`,
  );
  const row = res.rows[0] as { lat?: number | string; lng?: number | string } | undefined;
  if (!row || row.lat == null || row.lng == null) return null;
  return { lat: Number(row.lat), lng: Number(row.lng) };
}

/**
 * Evaluate result-submission anomalies (GPS distance, duplicate/conflicting PU results,
 * and linked photo timestamp mismatch), persisting flags for the verification queue.
 */
export async function evaluateResultAnomalies(params: {
  resultSubmissionId: string;
  electionId: string;
  contestId: string;
  pollingUnitId: string;
  agentId: string | null;
  submittedAt: Date;
  latitude?: number;
  longitude?: number;
  totalBallotsCast: number;
  validVotes: number;
  candidateVotes: { candidateId: string; votes: number }[];
  evidenceIds?: string[];
}): Promise<DetectedAnomaly[]> {
  const puCoords = await getPollingUnitCoords(params.pollingUnitId);
  const submittedCoords =
    params.latitude != null && params.longitude != null ? { lat: params.latitude, lng: params.longitude } : null;

  const photoTimestamps: Date[] = [];
  if (params.evidenceIds?.length) {
    const assets = await db
      .select({ capturedAt: evidenceAssets.capturedAt, exifCapturedAt: evidenceAssets.exifCapturedAt })
      .from(evidenceAssets)
      .where(inArray(evidenceAssets.id, params.evidenceIds));
    for (const a of assets) {
      const ts = a.exifCapturedAt ?? a.capturedAt;
      if (ts) photoTimestamps.push(ts);
    }
  }

  const { anomalies } = detectSubmissionAnomalies({
    puCoords,
    submittedCoords,
    submittedAt: params.submittedAt,
    photoTimestamps,
  });

  // Duplicate / conflicting result check for same election + contest + polling unit
  const priorSubs = await db
    .select()
    .from(resultSubmissions)
    .where(
      and(
        eq(resultSubmissions.electionId, params.electionId),
        eq(resultSubmissions.contestId, params.contestId),
        eq(resultSubmissions.pollingUnitId, params.pollingUnitId),
        ne(resultSubmissions.id, params.resultSubmissionId),
      ),
    );

  const activePriors = priorSubs.filter((s) => s.status !== "REJECTED" && s.status !== "SUPERSEDED");
  if (activePriors.length > 0) {
    anomalies.push({
      flagType: "DUPLICATE_PU_RESULT",
      severity: "WARNING",
      message: `${activePriors.length} prior active submission(s) already exist for this polling unit.`,
      details: { priorSubmissionIds: activePriors.map((s) => s.id) },
    });

    const incomingMap = new Map(params.candidateVotes.map((c) => [c.candidateId, c.votes]));
    let hasConflict = false;
    for (const prior of activePriors) {
      if (prior.totalBallotsCast !== params.totalBallotsCast || prior.validVotes !== params.validVotes) {
        hasConflict = true;
        break;
      }
      const priorVotes = await db
        .select()
        .from(resultCandidateVotes)
        .where(eq(resultCandidateVotes.resultSubmissionId, prior.id));
      for (const pv of priorVotes) {
        if (incomingMap.get(pv.candidateId) !== pv.votes) {
          hasConflict = true;
          break;
        }
      }
      if (hasConflict) break;
    }

    if (hasConflict) {
      anomalies.push({
        flagType: "CONFLICTING_PU_RESULT",
        severity: "CRITICAL",
        message: "Vote totals conflict with an existing submission for this polling unit.",
        details: { priorSubmissionIds: activePriors.map((s) => s.id) },
      });
    }
  }

  if (anomalies.length > 0) {
    await db.insert(submissionAnomalyFlags).values(
      anomalies.map((a) => ({
        targetType: "RESULT",
        targetId: params.resultSubmissionId,
        electionId: params.electionId,
        pollingUnitId: params.pollingUnitId,
        agentId: params.agentId,
        flagType: a.flagType,
        severity: a.severity,
        details: { message: a.message, ...a.details },
      })),
    );

    await db.insert(resultDiscrepancies).values(
      anomalies.map((a) => ({
        resultSubmissionId: params.resultSubmissionId,
        code: a.flagType,
        message: a.message,
        severity: a.severity,
      })),
    );

    await db
      .update(resultSubmissions)
      .set({
        isFlaggedSuspicious: true,
        suspiciousFlags: anomalies.map((a) => ({ code: a.flagType, severity: a.severity, message: a.message })),
      })
      .where(eq(resultSubmissions.id, params.resultSubmissionId));
  }

  // mark PU last seen reference silently if needed
  void pollingUnits;
  return anomalies;
}
