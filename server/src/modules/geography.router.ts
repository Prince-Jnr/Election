import { Router } from "express";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db";
import { lgas, pollingUnits, states, wards, geographicImports } from "../db/schema";
import { asyncHandler, authenticate, created, ok, requirePermission } from "../lib/http";
import { notFound, badRequest } from "../lib/errors";
import { geographyCsvRowSchema } from "@ewn/validation";

export const geographyRouter = Router();

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

// ---- public read of geography ----
geographyRouter.get(
  "/states",
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({
        id: states.id,
        code: states.code,
        name: states.name,
        slug: states.slug,
        isFct: states.isFct,
        isDemo: states.isDemo,
        lat: sql<number | null>`ST_Y(centroid::geometry)`,
        lng: sql<number | null>`ST_X(centroid::geometry)`,
      })
      .from(states)
      .orderBy(states.name);
    ok(res, rows);
  }),
);

geographyRouter.get(
  "/states/:id",
  asyncHandler(async (req, res) => {
    const [row] = await db.select().from(states).where(eq(states.id, req.params.id!)).limit(1);
    if (!row) throw notFound("State not found");
    ok(res, row);
  }),
);

geographyRouter.get(
  "/lgas",
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({
        id: lgas.id,
        code: lgas.code,
        name: lgas.name,
        parentId: lgas.stateId,
        stateId: lgas.stateId,
        lat: sql<number | null>`ST_Y(centroid::geometry)`,
        lng: sql<number | null>`ST_X(centroid::geometry)`,
      })
      .from(lgas)
      .orderBy(lgas.name);
    ok(res, rows);
  }),
);

geographyRouter.get(
  "/states/:id/lgas",
  asyncHandler(async (req, res) => {
    const rows = await db
      .select({ id: lgas.id, code: lgas.code, name: lgas.name, stateId: lgas.stateId, isDemo: lgas.isDemo })
      .from(lgas)
      .where(eq(lgas.stateId, req.params.id!))
      .orderBy(lgas.name);
    ok(res, rows);
  }),
);

geographyRouter.get(
  "/wards",
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({
        id: wards.id,
        code: wards.code,
        name: wards.name,
        parentId: wards.lgaId,
        lgaId: wards.lgaId,
        stateId: wards.stateId,
        lat: sql<number | null>`ST_Y(centroid::geometry)`,
        lng: sql<number | null>`ST_X(centroid::geometry)`,
      })
      .from(wards)
      .orderBy(wards.name);
    ok(res, rows);
  }),
);

geographyRouter.get(
  "/lgas/:id/wards",
  asyncHandler(async (req, res) => {
    const rows = await db
      .select({ id: wards.id, code: wards.code, name: wards.name, lgaId: wards.lgaId, stateId: wards.stateId, isDemo: wards.isDemo })
      .from(wards)
      .where(eq(wards.lgaId, req.params.id!))
      .orderBy(wards.name);
    ok(res, rows);
  }),
);

geographyRouter.get(
  "/polling-units",
  asyncHandler(async (_req, res) => {
    const rows = await db
      .select({
        id: pollingUnits.id,
        code: pollingUnits.code,
        name: pollingUnits.name,
        parentId: pollingUnits.wardId,
        wardId: pollingUnits.wardId,
        lgaId: pollingUnits.lgaId,
        stateId: pollingUnits.stateId,
        registeredVoters: pollingUnits.registeredVoters,
        lat: sql<number | null>`ST_Y(location::geometry)`,
        lng: sql<number | null>`ST_X(location::geometry)`,
      })
      .from(pollingUnits)
      .orderBy(pollingUnits.name)
      .limit(1000);
    ok(res, rows);
  }),
);

geographyRouter.get(
  "/wards/:id/polling-units",
  asyncHandler(async (req, res) => {
    const rows = await db.select().from(pollingUnits).where(eq(pollingUnits.wardId, req.params.id!)).orderBy(pollingUnits.name);
    ok(res, rows);
  }),
);

geographyRouter.get(
  "/polling-units/:id",
  asyncHandler(async (req, res) => {
    const [row] = await db.select().from(pollingUnits).where(eq(pollingUnits.id, req.params.id!)).limit(1);
    if (!row) throw notFound("Polling unit not found");
    ok(res, row);
  }),
);

/** Search across geography. */
geographyRouter.get(
  "/search",
  asyncHandler(async (req, res) => {
    const q = String(req.query.q ?? "").trim();
    if (q.length < 2) return ok(res, { states: [], lgas: [], wards: [], pollingUnits: [] });
    const like = `%${q.toLowerCase()}%`;
    const [s, l, w, p] = await Promise.all([
      db.select({ id: states.id, name: states.name, code: states.code }).from(states).where(sql`lower(${states.name}) like ${like}`).limit(10),
      db.select({ id: lgas.id, name: lgas.name, code: lgas.code, stateId: lgas.stateId }).from(lgas).where(sql`lower(${lgas.name}) like ${like}`).limit(10),
      db.select({ id: wards.id, name: wards.name, code: wards.code, lgaId: wards.lgaId }).from(wards).where(sql`lower(${wards.name}) like ${like}`).limit(10),
      db.select({ id: pollingUnits.id, name: pollingUnits.name, code: pollingUnits.code, wardId: pollingUnits.wardId, stateId: pollingUnits.stateId }).from(pollingUnits).where(sql`lower(${pollingUnits.name}) like ${like} or lower(${pollingUnits.code}) like ${like}`).limit(10),
    ]);
    ok(res, { states: s, lgas: l, wards: w, pollingUnits: p });
  }),
);

/** GeoJSON boundary export for MapLibre. */
geographyRouter.get(
  "/boundaries",
  asyncHandler(async (req, res) => {
    const level = String(req.query.level ?? "STATE");
    let rows: { id: string; name: string; geojson: string | null }[] = [];
    if (level === "STATE") {
      const r = await db.execute(sql`select id, name, ST_AsGeoJSON(boundary) as geojson from states where boundary is not null`);
      rows = r.rows as typeof rows;
    } else if (level === "LGA") {
      const r = await db.execute(sql`select id, name, ST_AsGeoJSON(boundary) as geojson from lgas where boundary is not null`);
      rows = r.rows as typeof rows;
    } else if (level === "WARD") {
      const r = await db.execute(sql`select id, name, ST_AsGeoJSON(boundary) as geojson from wards where boundary is not null`);
      rows = r.rows as typeof rows;
    }
    const features = rows.map((row) => ({ type: "Feature", properties: { id: row.id, name: row.name }, geometry: row.geojson ? JSON.parse(row.geojson) : null }));
    ok(res, { type: "FeatureCollection", features });
  }),
);

/** Polling units as GeoJSON points for map. */
geographyRouter.get(
  "/polling-units.geojson",
  asyncHandler(async (req, res) => {
    const stateId = req.query.stateId ? String(req.query.stateId) : null;
    const r = await db.execute(
      stateId
        ? sql`select id, name, code, ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng from polling_units where location is not null and state_id = ${stateId}`
        : sql`select id, name, code, ST_Y(location::geometry) as lat, ST_X(location::geometry) as lng from polling_units where location is not null limit 5000`,
    );
    const features = (r.rows as { id: string; name: string; code: string; lat: number; lng: number }[]).map((p) => ({
      type: "Feature",
      properties: { id: p.id, name: p.name, code: p.code },
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
    }));
    ok(res, { type: "FeatureCollection", features });
  }),
);

// ---- Admin CRUD: States ----
const geoItemSchema = z.object({
  name: z.string().min(1).max(200),
  code: z.string().min(1).max(64),
  parentId: z.string().uuid().nullable().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  registeredVoters: z.number().int().min(0).nullable().optional(),
  isFct: z.boolean().optional(),
});

geographyRouter.post(
  "/states",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const b = geoItemSchema.parse(req.body);
    const centroid = b.lat != null && b.lng != null ? { x: b.lng, y: b.lat } : null;
    const [row] = await db.insert(states).values({ code: b.code, name: b.name, slug: slug(b.name), isFct: b.isFct ?? false, centroid, isDemo: false }).returning();
    created(res, row);
  }),
);

geographyRouter.patch(
  "/states/:id",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const b = geoItemSchema.partial().parse(req.body);
    const set: Record<string, unknown> = {};
    if (b.name !== undefined) { set.name = b.name; set.slug = slug(b.name); }
    if (b.code !== undefined) set.code = b.code;
    if (b.lat != null && b.lng != null) set.centroid = { x: b.lng, y: b.lat };
    const [row] = await db.update(states).set(set).where(eq(states.id, req.params.id!)).returning();
    if (!row) throw notFound("State not found");
    ok(res, row);
  }),
);

geographyRouter.delete(
  "/states/:id",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const [row] = await db.delete(states).where(eq(states.id, req.params.id!)).returning();
    if (!row) throw notFound("State not found");
    ok(res, { deleted: true });
  }),
);

// ---- Admin CRUD: LGAs ----
geographyRouter.post(
  "/lgas",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const b = geoItemSchema.parse(req.body);
    if (!b.parentId) throw badRequest("Parent state is required");
    const centroid = b.lat != null && b.lng != null ? { x: b.lng, y: b.lat } : null;
    const [row] = await db.insert(lgas).values({ stateId: b.parentId, code: b.code, name: b.name, centroid, isDemo: false }).returning();
    created(res, row);
  }),
);

geographyRouter.patch(
  "/lgas/:id",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const b = geoItemSchema.partial().parse(req.body);
    const set: Record<string, unknown> = {};
    if (b.name !== undefined) set.name = b.name;
    if (b.code !== undefined) set.code = b.code;
    if (b.parentId) set.stateId = b.parentId;
    if (b.lat != null && b.lng != null) set.centroid = { x: b.lng, y: b.lat };
    const [row] = await db.update(lgas).set(set).where(eq(lgas.id, req.params.id!)).returning();
    if (!row) throw notFound("LGA not found");
    ok(res, row);
  }),
);

geographyRouter.delete(
  "/lgas/:id",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const [row] = await db.delete(lgas).where(eq(lgas.id, req.params.id!)).returning();
    if (!row) throw notFound("LGA not found");
    ok(res, { deleted: true });
  }),
);

// ---- Admin CRUD: Wards ----
geographyRouter.post(
  "/wards",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const b = geoItemSchema.parse(req.body);
    if (!b.parentId) throw badRequest("Parent LGA is required");
    const [lga] = await db.select().from(lgas).where(eq(lgas.id, b.parentId)).limit(1);
    if (!lga) throw notFound("Parent LGA not found");
    const centroid = b.lat != null && b.lng != null ? { x: b.lng, y: b.lat } : null;
    const [row] = await db.insert(wards).values({ lgaId: lga.id, stateId: lga.stateId, code: b.code, name: b.name, centroid, isDemo: false }).returning();
    created(res, row);
  }),
);

geographyRouter.patch(
  "/wards/:id",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const b = geoItemSchema.partial().parse(req.body);
    const set: Record<string, unknown> = {};
    if (b.name !== undefined) set.name = b.name;
    if (b.code !== undefined) set.code = b.code;
    if (b.lat != null && b.lng != null) set.centroid = { x: b.lng, y: b.lat };
    const [row] = await db.update(wards).set(set).where(eq(wards.id, req.params.id!)).returning();
    if (!row) throw notFound("Ward not found");
    ok(res, row);
  }),
);

geographyRouter.delete(
  "/wards/:id",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const [row] = await db.delete(wards).where(eq(wards.id, req.params.id!)).returning();
    if (!row) throw notFound("Ward not found");
    ok(res, { deleted: true });
  }),
);

// ---- Admin CRUD: Polling Units ----
geographyRouter.post(
  "/polling-units",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const b = geoItemSchema.parse(req.body);
    if (!b.parentId) throw badRequest("Parent ward is required");
    const [ward] = await db.select().from(wards).where(eq(wards.id, b.parentId)).limit(1);
    if (!ward) throw notFound("Parent ward not found");
    const location = b.lat != null && b.lng != null ? { x: b.lng, y: b.lat } : null;
    const [row] = await db.insert(pollingUnits).values({
      wardId: ward.id,
      lgaId: ward.lgaId,
      stateId: ward.stateId,
      code: b.code,
      name: b.name,
      registeredVoters: b.registeredVoters ?? 0,
      location,
      isDemo: false,
    }).returning();
    created(res, row);
  }),
);

geographyRouter.patch(
  "/polling-units/:id",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const b = geoItemSchema.partial().parse(req.body);
    const set: Record<string, unknown> = {};
    if (b.name !== undefined) set.name = b.name;
    if (b.code !== undefined) set.code = b.code;
    if (b.registeredVoters !== undefined && b.registeredVoters !== null) set.registeredVoters = b.registeredVoters;
    if (b.lat != null && b.lng != null) set.location = { x: b.lng, y: b.lat };
    const [row] = await db.update(pollingUnits).set(set).where(eq(pollingUnits.id, req.params.id!)).returning();
    if (!row) throw notFound("Polling unit not found");
    ok(res, row);
  }),
);

geographyRouter.delete(
  "/polling-units/:id",
  authenticate,
  requirePermission("geography:manage"),
  asyncHandler(async (req, res) => {
    const [row] = await db.delete(pollingUnits).where(eq(pollingUnits.id, req.params.id!)).returning();
    if (!row) throw notFound("Polling unit not found");
    ok(res, { deleted: true });
  }),
);

/** Parse CSV string into array of header-keyed objects. */
function parseCsv(csvText: string): Record<string, string>[] {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0]!.split(",").map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const vals = line.split(",").map((v) => v.trim());
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => { obj[h] = vals[i] ?? ""; });
    return obj;
  });
}

async function runCsvImport(level: "STATE" | "LGA" | "WARD" | "POLLING_UNIT", csvText: string, actorId: string) {
  const rows = parseCsv(csvText);
  let imported = 0;
  const errors: string[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i]!;
    const code = r.code;
    const name = r.name;
    if (!code || !name) { errors.push(`Row ${i + 2}: missing code or name`); continue; }
    const lat = r.lat ? parseFloat(r.lat) : null;
    const lng = r.lng ? parseFloat(r.lng) : null;
    const point = lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng) ? { x: lng, y: lat } : null;

    try {
      if (level === "STATE") {
        await db.insert(states).values({ code, name, slug: slug(name), centroid: point, isDemo: false })
          .onConflictDoUpdate({ target: states.code, set: { name, slug: slug(name), ...(point ? { centroid: point } : {}) } });
        imported++;
      } else if (level === "LGA") {
        const stateCode = r.state_code;
        const [st] = stateCode ? await db.select().from(states).where(eq(states.code, stateCode)).limit(1) : [];
        if (!st) { errors.push(`Row ${i + 2}: state_code "${stateCode}" not found`); continue; }
        await db.insert(lgas).values({ stateId: st.id, code, name, centroid: point, isDemo: false })
          .onConflictDoUpdate({ target: lgas.code, set: { name, stateId: st.id, ...(point ? { centroid: point } : {}) } });
        imported++;
      } else if (level === "WARD") {
        const lgaCode = r.lga_code;
        const [lga] = lgaCode ? await db.select().from(lgas).where(eq(lgas.code, lgaCode)).limit(1) : [];
        if (!lga) { errors.push(`Row ${i + 2}: lga_code "${lgaCode}" not found`); continue; }
        await db.insert(wards).values({ lgaId: lga.id, stateId: lga.stateId, code, name, centroid: point, isDemo: false })
          .onConflictDoUpdate({ target: wards.code, set: { name, lgaId: lga.id, stateId: lga.stateId, ...(point ? { centroid: point } : {}) } });
        imported++;
      } else {
        const wardCode = r.ward_code;
        const [ward] = wardCode ? await db.select().from(wards).where(eq(wards.code, wardCode)).limit(1) : [];
        if (!ward) { errors.push(`Row ${i + 2}: ward_code "${wardCode}" not found`); continue; }
        const reg = r.registered_voters ? parseInt(r.registered_voters, 10) : 0;
        await db.insert(pollingUnits).values({
          wardId: ward.id, lgaId: ward.lgaId, stateId: ward.stateId, code, name,
          registeredVoters: Number.isNaN(reg) ? 0 : reg, location: point, isDemo: false,
        }).onConflictDoUpdate({
          target: pollingUnits.code,
          set: { name, wardId: ward.id, lgaId: ward.lgaId, stateId: ward.stateId, ...(!Number.isNaN(reg) ? { registeredVoters: reg } : {}), ...(point ? { location: point } : {}) },
        });
        imported++;
      }
    } catch (err) {
      errors.push(`Row ${i + 2}: ${err instanceof Error ? err.message : "import error"}`);
    }
  }

  const [imp] = await db
    .insert(geographicImports)
    .values({
      level,
      fileName: "upload.csv",
      totalRows: rows.length,
      importedRows: imported,
      errorRows: errors.length,
      errors: errors.map((m, idx) => ({ row: idx + 1, message: m })),
      status: errors.length ? "COMPLETED_WITH_ERRORS" : "COMPLETED",
      importedBy: actorId,
    })
    .returning();

  return { importId: imp?.id, totalRows: rows.length, imported, errorRows: errors.length, errors };
}

geographyRouter.post("/states/import", authenticate, requirePermission("geography:import"), asyncHandler(async (req, res) => ok(res, await runCsvImport("STATE", String(req.body?.csv ?? ""), req.actor.id))));
geographyRouter.post("/lgas/import", authenticate, requirePermission("geography:import"), asyncHandler(async (req, res) => ok(res, await runCsvImport("LGA", String(req.body?.csv ?? ""), req.actor.id))));
geographyRouter.post("/wards/import", authenticate, requirePermission("geography:import"), asyncHandler(async (req, res) => ok(res, await runCsvImport("WARD", String(req.body?.csv ?? ""), req.actor.id))));
geographyRouter.post("/polling-units/import", authenticate, requirePermission("geography:import"), asyncHandler(async (req, res) => ok(res, await runCsvImport("POLLING_UNIT", String(req.body?.csv ?? ""), req.actor.id))));

/** Bulk CSV import with validation (JSON rows or CSV string). */
geographyRouter.post(
  "/import",
  authenticate,
  requirePermission("geography:import"),
  asyncHandler(async (req, res) => {
    if (typeof req.body?.csv === "string") {
      const level = (req.body?.level ?? "POLLING_UNIT") as "STATE" | "LGA" | "WARD" | "POLLING_UNIT";
      return ok(res, await runCsvImport(level, req.body.csv, req.actor.id));
    }
    const rowsRaw = Array.isArray(req.body?.rows) ? req.body.rows : [];
    const level = req.body?.level ?? "POLLING_UNIT";
    const errors: { row: number; message: string }[] = [];
    let imported = 0;
    rowsRaw.forEach((raw: unknown, i: number) => {
      const parsed = geographyCsvRowSchema.safeParse(raw);
      if (!parsed.success) errors.push({ row: i + 1, message: parsed.error.issues.map((x) => x.message).join("; ") });
    });
    const [imp] = await db
      .insert(geographicImports)
      .values({ level, fileName: req.body?.fileName ?? "upload.csv", totalRows: rowsRaw.length, importedRows: imported, errorRows: errors.length, errors, status: errors.length ? "COMPLETED_WITH_ERRORS" : "COMPLETED", importedBy: req.actor.id })
      .returning();
    ok(res, { importId: imp?.id, totalRows: rowsRaw.length, importedRows: imported, errorRows: errors.length, errors });
  }),
);
