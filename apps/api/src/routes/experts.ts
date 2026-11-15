// "Ask a Local Expert (Switzerland)": the Swiss directory of federations,
// chaplaincies, institutes and mosques (scripts/ingest_swiss_directory.py).
//
//   GET /api/experts/switzerland?lat=&lon=&q=&type=&only_with_contact=
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  INSTITUTION_TYPES,
  type SwissInstitution,
} from "../../../../packages/shared/src/mihrab.js";
import { AppError } from "../security.js";
import type { MihrabCorpus } from "../services/mihrabCorpus.js";

const flag = z.preprocess((v) => v === "true" || v === "1" || v === true, z.boolean());
export const ExpertQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
    q: z.string().trim().max(120).optional(),
    type: z.enum(INSTITUTION_TYPES).optional(),
    only_with_contact: flag.default(false),
  })
  .refine((v) => (v.lat === undefined) === (v.lon === undefined), "Give both lat and lon, or neither");

export async function findExperts(corpus: MihrabCorpus, query: z.infer<typeof ExpertQuerySchema>) {
  const exists = await corpus.query("SELECT count(*) AS n FROM duckdb_tables() WHERE table_name = 'swiss_institutions'");
  if (!Number(exists[0]?.n))
    throw new AppError(503, "The Swiss directory is not built yet. Run python3 scripts/ingest_swiss_directory.py.");
  const where: string[] = [];
  const params: Record<string, unknown> = {};
  if (query.type) {
    where.push("institution_type = $type");
    params.type = query.type;
  }
  if (query.only_with_contact) where.push("(phone IS NOT NULL OR email IS NOT NULL OR website IS NOT NULL)");
  // Every word must match the postcode, city, canton or name ("8105 Regensdorf").
  (query.q || "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 6)
    .forEach((word, i) => {
      const k = `w${i}`;
      params[k] = `%${word.toLowerCase()}%`;
      params[`${k}x`] = word.toLowerCase();
      where.push(
        `(coalesce(postal_code, '') LIKE $${k} OR strip_accents(lower(city)) LIKE strip_accents($${k})
          OR lower(canton) = $${k}x OR strip_accents(lower(name)) LIKE strip_accents($${k}))`,
      );
    });
  const near = query.lat !== undefined && query.lon !== undefined;
  if (near) {
    params.lat = query.lat;
    params.lon = query.lon;
  }
  // Haversine, on a 6371 km Earth.
  const distance = near
    ? `2 * 6371 * asin(sqrt(pow(sin(radians(latitude - $lat) / 2), 2)
         + cos(radians($lat)) * cos(radians(latitude)) * pow(sin(radians(longitude - $lon) / 2), 2)))`
    : "NULL";
  const rows = await corpus.query(
    `SELECT *, ${distance} AS distance_km FROM swiss_institutions
     ${where.length ? "WHERE " + where.join(" AND ") : ""}
     ORDER BY ${near ? "distance_km ASC" : "CASE WHEN verified_tier = 'curated_official' THEN 0 ELSE 1 END, city ASC, name ASC"}
     LIMIT 100`,
    params,
  );
  return rows.map((r) => ({
    ...r,
    distance_km: r.distance_km === null ? null : Math.round(Number(r.distance_km) * 10) / 10,
  })) as SwissInstitution[];
}

export function registerExpertRoutes(app: FastifyInstance, corpus: MihrabCorpus) {
  app.get("/api/experts/switzerland", async (req: any) => {
    const items = await findExperts(corpus, ExpertQuerySchema.parse(req.query));
    return { items, total: items.length };
  });
}
