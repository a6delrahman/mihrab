// The Gather area (docs/PLATFORM.md): events, who is interested in them, and
// who may review them. Sample events come from sampleEvents.ts; events that
// members add are kept in Foundry's store beside reviews and member places.
import type { Lang } from "../../../../packages/shared/src/mihrab.js";
import { isMemberEvent, type EventCategory, type EventInput, type PlatformEvent } from "../../../../packages/shared/src/platform.js";
import type { Resource } from "../../../../packages/shared/src/index.js";
import { AppError } from "../security.js";
import { resource, transaction, type Store } from "../store.js";
import { PLATFORM_SCOPE, distanceKm, locateAddress } from "./platformCommunity.js";
import { SAMPLE_EVENTS, SAMPLE_ORGANIZER } from "./sampleEvents.js";

const EVENT = "platformEvent";
const INTEREST = "platformInterest";
const REVIEW = "platformReview";
const interestId = (eventId: string) => `interest-${eventId}`;
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// The date (YYYY-MM-DD) and time (HH:MM) in Switzerland.
export function zurichClock(at: number) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(at))
      .map((x) => [x.type, x.value]),
  );
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
const addDays = (date: string, days: number) => new Date(Date.parse(date + "T12:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);

export type EventQuery = {
  lang: Lang;
  viewer?: string;
  q?: string;
  category?: EventCategory;
  when: "upcoming" | "past";
  lat?: number;
  lon?: number;
};
type Bare = Omit<PlatformEvent, "past" | "interested" | "mine" | "distance_km">;

export class PlatformEvents {
  constructor(
    private store: Store,
    private http: typeof fetch = fetch,
    private now: () => number = Date.now,
  ) {}

  private samples(lang: Lang): Bare[] {
    const today = zurichClock(this.now()).date;
    return SAMPLE_EVENTS.map((e) => ({
      id: `event:sample:${e.slug}`,
      title: e.title[lang],
      description: e.description[lang],
      category: e.category,
      date: addDays(today, e.inDays),
      start: e.start,
      end: e.end,
      venue: null,
      street_address: null,
      postal_code: null,
      city: e.city,
      canton: e.canton,
      latitude: e.latitude,
      longitude: e.longitude,
      organizer: SAMPLE_ORGANIZER[lang],
      price: e.price,
      sample: true,
      added_by: null,
    }));
  }
  private member(r: Resource): Bare {
    const d = r.data;
    return {
      id: `event:user:${r.id}`,
      title: r.name,
      description: d.description || "",
      category: d.category,
      date: d.date,
      start: d.start,
      end: d.end || null,
      venue: d.venue,
      street_address: d.street_address,
      postal_code: d.postal_code,
      city: d.city,
      canton: d.canton,
      latitude: d.latitude,
      longitude: d.longitude,
      organizer: d.organizer,
      price: d.price || "",
      sample: false,
      added_by: d.added_by,
    };
  }
  private async everything(lang: Lang) {
    return [...this.samples(lang), ...(await this.store.list(PLATFORM_SCOPE, EVENT)).map((r) => this.member(r))];
  }
  private isPast(e: Bare) {
    const now = zurichClock(this.now());
    return `${e.date}T${e.start}` <= `${now.date}T${now.time}`;
  }
  private async interests() {
    return new Map((await this.store.list(PLATFORM_SCOPE, INTEREST)).map((r) => [String(r.data.eventId), (r.data.names as string[]) || []]));
  }

  async list(query: EventQuery): Promise<PlatformEvent[]> {
    const words = (query.q || "").split(/[\s,]+/).filter(Boolean).slice(0, 6).map(plain);
    const near = query.lat !== undefined && query.lon !== undefined ? { lat: query.lat, lon: query.lon } : null;
    const interests = await this.interests();
    return (await this.everything(query.lang))
      .filter((e) => this.isPast(e) === (query.when === "past"))
      .filter((e) => !query.category || e.category === query.category)
      .filter((e) => {
        const text = plain([e.title, e.city, e.venue, e.organizer].filter(Boolean).join(" "));
        return words.every((w) => text.includes(w) || e.canton.toLowerCase() === w || (e.postal_code || "").includes(w));
      })
      .sort((a, b) => {
        const order = `${a.date}T${a.start}`.localeCompare(`${b.date}T${b.start}`);
        // The next event first; the most recent past one first.
        return query.when === "past" ? -order : order;
      })
      .map((e) => {
        const names = interests.get(e.id) || [];
        return {
          ...e,
          past: query.when === "past",
          interested: names.length,
          mine: !!query.viewer && names.includes(query.viewer),
          distance_km: near ? distanceKm(near, e) : null,
        };
      });
  }

  private async find(id: string) {
    const e = (await this.everything("en")).find((x) => x.id === id);
    if (!e) throw new AppError(404, "Event not found");
    return e;
  }
  async add(input: EventInput) {
    const where = await locateAddress(this.http, input);
    const { title, ...rest } = input;
    const r = await transaction(this.store, PLATFORM_SCOPE, async (tx) => tx.put(resource(PLATFORM_SCOPE, EVENT, title, { ...rest, end: input.end ?? null, ...where })));
    return this.member(r);
  }
  // Removes a member's event, with who was interested and its reviews.
  async remove(id: string) {
    await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      if ((await tx.get(id))?.kind !== EVENT) throw new AppError(404, "Event not found");
      const eventId = `event:user:${id}`;
      for (const x of await tx.list(REVIEW)) if (x.data.subject?.id === eventId) tx.delete(x.id);
      if (await tx.get(interestId(eventId))) tx.delete(interestId(eventId));
      tx.delete(id);
    });
  }
  // "I'm interested" before an event, "I attended" after it.
  async setInterest(eventId: string, name: string, on: boolean) {
    await this.find(eventId);
    const names = await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      const r = await tx.get(interestId(eventId));
      const before: string[] = r?.kind === INTEREST ? r.data.names || [] : [];
      const after = on ? [...new Set([...before, name])] : before.filter((n) => n !== name);
      if (r) tx.put({ ...r, data: { ...r.data, names: after }, revision: r.revision + 1, updatedAt: new Date().toISOString() });
      else tx.put(resource(PLATFORM_SCOPE, INTEREST, eventId, { eventId, names: after }, interestId(eventId)));
      return after;
    });
    return { interested: names.length, mine: names.includes(name) };
  }
  // Only people who attended review an event, and only once it has started.
  async assertCanReview(eventId: string, author: string) {
    const e = await this.find(eventId);
    if (!this.isPast(e)) throw new AppError(409, "Reviews open once the event has started.");
    if (!((await this.interests()).get(eventId) || []).includes(author))
      throw new AppError(403, "Only people who attended can review an event. Mark that you attended first.");
  }
}
export { isMemberEvent };
