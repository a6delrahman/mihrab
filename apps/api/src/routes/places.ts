// The platform's Find area: halal restaurants, butchers and shops in
// Switzerland (scripts/ingest_halal_places.py).
//
//   GET /api/places/halal?lat=&lon=&q=&category=&status=
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  HALAL_STATUSES,
  PLACE_CATEGORIES,
  type HalalPlace,
} from "../../../../packages/shared/src/mihrab.js";
import { AppError } from "../security.js";
import type { MihrabCorpus } from "../services/mihrabCorpus.js";
import { asHalalPlace, distanceKm, matchesWords, type PlatformCommunity } from "../services/platformCommunity.js";

export const PlaceQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
    q: z.string().trim().max(120).optional(),
    category: z.enum(PLACE_CATEGORIES).optional(),
    status: z.enum(HALAL_STATUSES).optional(),
  })
  .refine((v) => (v.lat === undefined) === (v.lon === undefined), "Give both lat and lon, or neither");

export async function findPlaces(corpus: MihrabCorpus, query: z.infer<typeof PlaceQuerySchema>) {
  const exists = await corpus.query("SELECT count(*) AS n FROM duckdb_tables() WHERE table_name = 'halal_places'");
  if (!Number(exists[0]?.n))
    throw new AppError(503, "The halal places directory is not built yet. Run python3 scripts/ingest_halal_places.py.");
  const where: string[] = [];
  const words: Record<string, unknown> = {};
  if (query.category) {
    where.push("category = $category");
    words.category = query.category;
  }
  if (query.status) {
    where.push("halal_status = $status");
    words.status = query.status;
  }
  // Every word must match the postcode, city, canton, name or a cuisine.
  (query.q || "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 6)
    .forEach((word, i) => {
      const k = `w${i}`;
      words[k] = `%${word.toLowerCase()}%`;
      words[`${k}x`] = word.toLowerCase();
      where.push(
        `(coalesce(postal_code, '') LIKE $${k} OR strip_accents(lower(city)) LIKE strip_accents($${k})
          OR lower(canton) = $${k}x OR strip_accents(lower(name)) LIKE strip_accents($${k})
          OR list_contains(cuisine, $${k}x))`,
      );
    });
  const near = query.lat !== undefined && query.lon !== undefined;
  // Haversine, on a 6371 km Earth.
  const distance = near
    ? `2 * 6371 * asin(sqrt(pow(sin(radians(latitude - $lat) / 2), 2)
         + cos(radians($lat)) * cos(radians(latitude)) * pow(sin(radians(longitude - $lon) / 2), 2)))`
    : "NULL";
  const filter = where.length ? "WHERE " + where.join(" AND ") : "";
  const [rows, count] = await Promise.all([
    corpus.query(
      `SELECT *, ${distance} AS distance_km FROM halal_places ${filter}
       ORDER BY ${near ? "distance_km ASC" : "city ASC, name ASC"}
       LIMIT 100`,
      near ? { ...words, lat: query.lat, lon: query.lon } : words,
    ),
    corpus.query(`SELECT count(*) AS n FROM halal_places ${filter}`, words),
  ]);
  return {
    items: rows.map((r) => ({
      ...r,
      distance_km: r.distance_km === null ? null : Math.round(Number(r.distance_km) * 10) / 10,
    })) as HalalPlace[],
    // How many match in all; the list holds the first 100.
    total: Number(count[0]?.n) || 0,
  };
}

// The places from the corpus together with those members added in the app.
export async function findAllPlaces(corpus: MihrabCorpus, community: PlatformCommunity | undefined, query: z.infer<typeof PlaceQuerySchema>) {
  const found = await findPlaces(corpus, query);
  if (!community || (query.status && query.status !== "member")) return found;
  const near = query.lat !== undefined && query.lon !== undefined ? { lat: query.lat, lon: query.lon } : null;
  const added = (await community.places())
    .filter((p) => p.type !== "mosque" && (!query.category || p.type === query.category) && matchesWords(p, query.q))
    .map((p) => ({ ...asHalalPlace(p), distance_km: near ? distanceKm(near, p) : null }));
  if (!added.length) return found;
  const items = [...found.items, ...added].sort((a, b) =>
    near ? (a.distance_km ?? 0) - (b.distance_km ?? 0) : a.city.localeCompare(b.city) || a.name.localeCompare(b.name),
  );
  return { items: items.slice(0, 100), total: found.total + added.length };
}

export function registerPlaceRoutes(app: FastifyInstance, corpus: MihrabCorpus, community?: PlatformCommunity) {
  app.get("/api/places/halal", async (req: any) => findAllPlaces(corpus, community, PlaceQuerySchema.parse(req.query)));
}
