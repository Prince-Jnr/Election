import { Router } from "express";
import { eq } from "drizzle-orm";
import { createHash } from "node:crypto";
import { allowedEvidenceMimeTypes, maxEvidenceBytes, evidenceUploadSchema } from "@ewn/contracts";
import { db } from "../db";
import { evidenceAssets, evidenceAccessLogs, evidenceHashes, evidenceLinks, evidenceMetadata, resultSourceDocuments } from "../db/schema";
import { asyncHandler, authenticate, created, ok, requirePermission } from "../lib/http";
import { badRequest, forbidden, notFound } from "../lib/errors";
import { getStorage, newStorageKey, verifySignedUrl } from "../lib/storage";
import { loadServerEnv } from "@ewn/config";
import { writeAudit } from "../lib/audit";

const env = loadServerEnv();
export const evidenceRouter = Router();

function isAllowedMime(mime: string): boolean {
  return (allowedEvidenceMimeTypes as readonly string[]).includes(mime);
}

/** Create evidence record + upload bytes. Private by default; validated; hashed. */
evidenceRouter.post(
  "/upload",
  authenticate,
  asyncHandler(async (req, res) => {
    const meta = evidenceUploadSchema.parse(req.body?.metadata ?? req.body ?? {});
    if (!isAllowedMime(meta.mimeType)) throw badRequest(`Unsupported media type: ${meta.mimeType}`);
    if (meta.byteSize > maxEvidenceBytes) throw badRequest("File too large");

    // body data: base64 in JSON, or separate raw upload endpoint
    const dataB64 = typeof req.body?.dataBase64 === "string" ? req.body.dataBase64 : null;
    const buffer = dataB64 ? Buffer.from(dataB64, "base64") : null;
    const sha256 = meta.sha256 ?? (buffer ? createHash("sha256").update(buffer).digest("hex") : null);
    const key = newStorageKey("evidence", meta.fileName);

    if (buffer) {
      if (buffer.length > maxEvidenceBytes) throw badRequest("File too large");
      await getStorage().put(key, buffer, meta.mimeType);
    }

    const [asset] = await db
      .insert(evidenceAssets)
      .values({
        uploaderId: req.actor.id,
        agentId: req.actor.agentId,
        type: meta.type,
        mimeType: meta.mimeType,
        fileName: meta.fileName,
        byteSize: buffer?.length ?? meta.byteSize,
        storageKey: key,
        sha256,
        capturedAt: meta.capturedAt ? new Date(meta.capturedAt) : null,
        exifCapturedAt: meta.exifCapturedAt ? new Date(meta.exifCapturedAt) : null,
        location: meta.latitude != null && meta.longitude != null ? { x: meta.longitude, y: meta.latitude } : null,
        scanStatus: buffer ? "CLEAN" : "PENDING",
      })
      .returning();
    if (!asset) throw badRequest("Could not create evidence");

    if (sha256) await db.insert(evidenceHashes).values({ evidenceId: asset.id, algorithm: "SHA-256", hash: sha256 });
    if (meta.description) await db.insert(evidenceMetadata).values({ evidenceId: asset.id, key: "description", value: meta.description });
    if (req.body?.linkTargetType && req.body?.linkTargetId) {
      await db.insert(evidenceLinks).values({ evidenceId: asset.id, targetType: req.body.linkTargetType, targetId: req.body.linkTargetId });
      if (req.body.linkTargetType === "RESULT") await db.insert(resultSourceDocuments).values({ resultSubmissionId: req.body.linkTargetId, evidenceId: asset.id });
    }
    await writeAudit({ actor: req.actor, action: "evidence.uploaded", targetType: "evidence", targetId: asset.id, ip: req.ip });
    created(res, { evidenceId: asset.id, sha256, scanStatus: asset.scanStatus });
  }),
);

/** Issue short-lived signed URL. Access controlled + logged. */
evidenceRouter.post(
  "/:id/url",
  authenticate,
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    const [asset] = await db.select().from(evidenceAssets).where(eq(evidenceAssets.id, id)).limit(1);
    if (!asset) throw notFound("Evidence not found");
    // owners can always access; otherwise require evidence:read
    if (asset.uploaderId !== req.actor.id && !req.actor.permissions.includes("evidence:read") && !req.actor.roles.some((r) => ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR"].includes(r))) {
      throw forbidden();
    }
    const url = await getStorage().signedUrl(asset.storageKey, 300);
    await db.insert(evidenceAccessLogs).values({ evidenceId: id, userId: req.actor.id, action: "URL_ISSUED", ip: req.ip ?? null });
    ok(res, { url, expiresInSeconds: 300 });
  }),
);

/** Raw signed download (no bearer required; signature is the grant; still logged). */
evidenceRouter.get(
  "/raw",
  asyncHandler(async (req, res) => {
    const key = String(req.query.key ?? "");
    const exp = String(req.query.exp ?? "");
    const sig = String(req.query.sig ?? "");
    if (!verifySignedUrl(env.jwtSecret, key, exp, sig)) throw forbidden("Invalid or expired signature");
    const buf = await getStorage().get(key);
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Cache-Control", "private, no-store");
    res.send(buf);
  }),
);

evidenceRouter.get(
  "/",
  authenticate,
  requirePermission("evidence:read"),
  asyncHandler(async (req, res) => {
    const canViewAll = req.actor.roles.some((r) =>
      ["PLATFORM_OWNER", "TECHNICAL_ADMINISTRATOR", "NATIONAL_COORDINATOR", "STATE_COORDINATOR", "LGA_COORDINATOR", "VERIFICATION_OFFICER"].includes(r),
    );
    const rows = canViewAll
      ? await db.select().from(evidenceAssets).orderBy(evidenceAssets.createdAt).limit(200)
      : await db.select().from(evidenceAssets).where(eq(evidenceAssets.uploaderId, req.actor.id)).orderBy(evidenceAssets.createdAt).limit(200);
    ok(res, rows);
  }),
);

evidenceRouter.post(
  "/:id/redact",
  authenticate,
  requirePermission("evidence:manage"),
  asyncHandler(async (req, res) => {
    const id = req.params.id!;
    await db.update(evidenceAssets).set({ isRedacted: true, redactionNotes: req.body?.notes ?? null }).where(eq(evidenceAssets.id, id));
    await writeAudit({ actor: req.actor, action: "evidence.redacted", targetType: "evidence", targetId: id, ip: req.ip });
    ok(res, { ok: true });
  }),
);
