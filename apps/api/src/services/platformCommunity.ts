// What members add to the platform (docs/PLATFORM.md): reviews of places,
// and places missing from OpenStreetMap. Kept in Foundry's store (HelixDB)
// in a scope of their own.
import type { HalalPlace, SwissInstitution } from "../../../../packages/shared/src/mihrab.js";
import {
  memberNodeId,
  type MemberPlace,
  type MemberPlaceInput,
  type Review,
  type ReviewInput,
  type ReviewList,
  type ReviewSummary,
} from "../../../../packages/shared/src/platform.js";
import type { Resource } from "../../../../packages/shared/src/index.js";
import { AppError } from "../security.js";
import { resource, transaction, type Store } from "../store.js";

export const PLATFORM_SCOPE = "platform";
const REVIEW = "platformReview";
const PLACE = "platformPlace";
const NOMINATIM = "https://nominatim.openstreetmap.org/search";

const review = (r: Resource): Review => ({
  id: r.id,
  subject: r.data.subject,
  rating: r.data.rating,
  text: r.data.text || "",
  author: r.data.author,
  createdAt: r.createdAt,
});
const place = (r: Resource): MemberPlace => ({ ...(r.data as Omit<MemberPlace, "id" | "createdAt">), id: r.id, createdAt: r.createdAt });
const summarize = (ratings: number[]): ReviewSummary => ({
  count: ratings.length,
  average: ratings.length ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10 : null,
});

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
// The same rule as the directory search: every word must match the postcode,
// city, canton or name.
export function matchesWords(p: { name: string; city: string; canton: string; postal_code: string | null }, q: string | undefined) {
  return (q || "")
    .split(/[\s,]+/)
    .filter(Boolean)
    .slice(0, 6)
    .every((word) => {
      const w = plain(word);
      return (p.postal_code || "").includes(w) || plain(p.city).includes(w) || p.canton.toLowerCase() === w || plain(p.name).includes(w);
    });
}
// Haversine on a 6371 km Earth, to one decimal.
export function distanceKm(from: { lat: number; lon: number }, to: { latitude: number; longitude: number }) {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a =
    Math.sin(rad(to.latitude - from.lat) / 2) ** 2 + Math.cos(rad(from.lat)) * Math.cos(rad(to.latitude)) * Math.sin(rad(to.longitude - from.lon) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(a)) * 10) / 10;
}
// A member's shop, as the halal places list shows it.
export const asHalalPlace = (p: MemberPlace): HalalPlace => ({
  node_id: memberNodeId(p),
  name: p.name,
  category: p.type as HalalPlace["category"],
  kind: p.type,
  cuisine: [],
  halal_status: "member",
  canton: p.canton,
  city: p.city,
  postal_code: p.postal_code,
  street_address: p.street_address,
  latitude: p.latitude,
  longitude: p.longitude,
  phone: p.phone,
  email: p.email,
  website: p.website,
  opening_hours: null,
  osm_url: "",
  source: "Added by a member",
  claim: p.claim ?? null,
  certifier: p.certifier,
  added_by: p.added_by,
  distance_km: null,
});
// A member's mosque, as the Swiss directory shows it.
export const asInstitution = (p: MemberPlace): SwissInstitution => ({
  node_id: memberNodeId(p),
  name: p.name,
  institution_type: "mosque",
  canton: p.canton,
  city: p.city,
  postal_code: p.postal_code,
  street_address: p.street_address,
  latitude: p.latitude,
  longitude: p.longitude,
  phone: p.phone,
  email: p.email,
  website: p.website,
  languages: [],
  umbrella_affiliation: null,
  services_offered: [],
  verified_tier: "member",
  distance_km: null,
});

// Where an address is, from OpenStreetMap's Nominatim. Only the address is sent.
// Without a street, it finds the postcode area (used for people's profiles).
export async function locateAddress(http: typeof fetch, input: { street_address?: string; postal_code: string; city: string }) {
  const url = `${NOMINATIM}?${new URLSearchParams({
    ...(input.street_address ? { street: input.street_address } : {}),
    postalcode: input.postal_code,
    city: input.city,
    country: "Switzerland",
    format: "jsonv2",
    limit: "1",
    addressdetails: "1",
  })}`;
  let hits: any;
  try {
    const res = await http(url, { headers: { "user-agent": "Mihrab/1.0 (member places)" }, signal: AbortSignal.timeout(12_000) });
    if (!res.ok) throw new Error(String(res.status));
    hits = await res.json();
  } catch {
    throw new AppError(502, "The map service is unavailable right now, so the address could not be checked. Try again in a moment.");
  }
  const hit = Array.isArray(hits) ? hits[0] : undefined;
  const latitude = Number(hit?.lat),
    longitude = Number(hit?.lon);
  if (!hit || !Number.isFinite(latitude) || !Number.isFinite(longitude))
    throw new AppError(422, input.street_address ? "That address was not found on the map. Check the street, postcode and city." : "That postcode and city were not found on the map. Check them.");
  const iso = String(hit.address?.["ISO3166-2-lvl4"] || "");
  return { latitude, longitude, canton: iso.startsWith("CH-") ? iso.slice(3) : "CH" };
}

export class PlatformCommunity {
  constructor(
    private store: Store,
    private http: typeof fetch = fetch,
  ) {}

  // ---------- reviews ----------
  private async all() {
    return (await this.store.list(PLATFORM_SCOPE, REVIEW)).map(review);
  }
  async reviews(subjectId: string): Promise<ReviewList> {
    const items = (await this.all()).filter((r) => r.subject.id === subjectId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { ...summarize(items.map((r) => r.rating)), items };
  }
  async summaries(ids: string[]): Promise<Record<string, ReviewSummary>> {
    const wanted = new Set(ids);
    const ratings = new Map<string, number[]>();
    for (const r of await this.all())
      if (wanted.has(r.subject.id)) ratings.set(r.subject.id, [...(ratings.get(r.subject.id) || []), r.rating]);
    return Object.fromEntries([...ratings].map(([id, list]) => [id, summarize(list)]));
  }
  async addReview(input: ReviewInput) {
    return review(
      await transaction(this.store, PLATFORM_SCOPE, async (tx) =>
        tx.put(resource(PLATFORM_SCOPE, REVIEW, input.subject.name, { subject: input.subject, rating: input.rating, text: input.text, author: input.author })),
      ),
    );
  }
  async removeReview(id: string) {
    await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      if ((await tx.get(id))?.kind !== REVIEW) throw new AppError(404, "Review not found");
      tx.delete(id);
    });
  }

  // ---------- places ----------
  async places(): Promise<MemberPlace[]> {
    return (await this.store.list(PLATFORM_SCOPE, PLACE)).map(place);
  }
  async addPlace(input: MemberPlaceInput) {
    const where = await locateAddress(this.http, input);
    // A mosque makes no halal claim.
    const data = input.type === "mosque" ? { ...input, claim: undefined, certifier: null, ...where } : { ...input, ...where };
    return place(await transaction(this.store, PLATFORM_SCOPE, async (tx) => tx.put(resource(PLATFORM_SCOPE, PLACE, input.name, data))));
  }
  // Removes a member's place and the reviews written about it.
  async removePlace(id: string) {
    await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      const r = await tx.get(id);
      if (r?.kind !== PLACE) throw new AppError(404, "Place not found");
      const nodeId = memberNodeId(place(r));
      for (const x of await tx.list(REVIEW)) if (x.data.subject?.id === nodeId) tx.delete(x.id);
      tx.delete(id);
    });
  }
}
