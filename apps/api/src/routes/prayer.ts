// Prayer times for the clock, from AlAdhan.com (Islamic Network), relayed
// and cached so the page does not call it on every load.
//
//   GET /api/prayer-times?lat=&lon=&tz=&method=&school=&date=YYYY-MM-DD
//   GET /api/prayer-times?city=&country=&method=&school=&date=YYYY-MM-DD
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  PRAYER_METHODS,
  PRAYERS,
  type PrayerTimes,
} from "../../../../packages/shared/src/mihrab.js";
import { AppError } from "../security.js";

const ALADHAN = "https://api.aladhan.com/v1";
const METHOD_IDS = PRAYER_METHODS.map((m) => m.id) as number[];
export const PrayerQuerySchema = z
  .object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
    tz: z
      .string()
      .regex(/^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/)
      .optional(),
    city: z.string().trim().min(1).max(80).optional(),
    country: z.string().trim().min(1).max(60).optional(),
    method: z.coerce.number().refine((m) => METHOD_IDS.includes(m), "Unknown calculation method").default(3),
    school: z.enum(["standard", "hanafi"]).default("standard"),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .refine((q) => (q.lat !== undefined && q.lon !== undefined) || (q.city && q.country), "Give lat and lon, or city and country");
export type PrayerQuery = z.infer<typeof PrayerQuerySchema>;

const DAY = 12 * 3600_000;
const cache = new Map<string, { at: number; value: PrayerTimes }>();
const hhmm = (v: unknown) => {
  const m = /^(\d{2}):(\d{2})/.exec(String(v));
  if (!m) throw new AppError(502, "AlAdhan returned an unexpected time");
  return `${m[1]}:${m[2]}`;
};

export async function prayerTimes(q: PrayerQuery, http: typeof fetch = fetch): Promise<PrayerTimes> {
  const date = q.date ?? new Date().toISOString().slice(0, 10);
  const [y, mo, d] = date.split("-");
  const params = new URLSearchParams({ method: String(q.method), school: q.school === "hanafi" ? "1" : "0" });
  let url: string;
  if (q.lat !== undefined && q.lon !== undefined) {
    params.set("latitude", q.lat.toFixed(4));
    params.set("longitude", q.lon.toFixed(4));
    if (q.tz) params.set("timezonestring", q.tz);
    url = `${ALADHAN}/timings/${d}-${mo}-${y}?${params}`;
  } else {
    params.set("city", q.city!);
    params.set("country", q.country!);
    url = `${ALADHAN}/timingsByCity/${d}-${mo}-${y}?${params}`;
  }
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < DAY) return hit.value;
  let body: any;
  try {
    const r = await http(url, { signal: AbortSignal.timeout(10_000), headers: { accept: "application/json" } });
    body = await r.json();
    if (!r.ok || body?.code !== 200) throw new Error(typeof body?.data === "string" ? body.data : `HTTP ${r.status}`);
  } catch (e: any) {
    throw new AppError(502, `Prayer times are unavailable right now (AlAdhan: ${String(e?.message || e).slice(0, 120)})`);
  }
  const data = body.data;
  const hijri = data.date?.hijri;
  const value: PrayerTimes = {
    date,
    timezone: String(data.meta?.timezone || q.tz || "UTC"),
    timings: Object.fromEntries(PRAYERS.map((p) => [p, hhmm(data.timings?.[p[0].toUpperCase() + p.slice(1)])])) as PrayerTimes["timings"],
    hijri: {
      day: Number(hijri?.day),
      monthEn: String(hijri?.month?.en || ""),
      monthAr: String(hijri?.month?.ar || ""),
      year: Number(hijri?.year),
    },
    method: { id: Number(data.meta?.method?.id ?? q.method), name: String(data.meta?.method?.name || "") },
    school: q.school,
    location: { latitude: Number(data.meta?.latitude), longitude: Number(data.meta?.longitude) },
    source: "AlAdhan.com (Islamic Network)",
  };
  if (cache.size > 500) cache.clear();
  cache.set(url, { at: Date.now(), value });
  return value;
}

export function registerPrayerRoutes(app: FastifyInstance) {
  app.get("/api/prayer-times", async (req: any) => prayerTimes(PrayerQuerySchema.parse(req.query)));
}
