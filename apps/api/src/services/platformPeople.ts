// The Connect area (docs/PLATFORM.md): profiles of teachers, imams and
// students, and endorsements of them. Sample profiles come from
// samplePeople.ts; profiles members make are kept in Foundry's store.
import type { Lang } from "../../../../packages/shared/src/mihrab.js";
import type { Endorsement, EndorsementInput, Person, PersonInput, PersonRole } from "../../../../packages/shared/src/platform.js";
import type { Resource } from "../../../../packages/shared/src/index.js";
import { AppError } from "../security.js";
import { resource, transaction, type Store } from "../store.js";
import { PLATFORM_SCOPE, distanceKm, locateAddress } from "./platformCommunity.js";
import { SAMPLE_PEOPLE } from "./samplePeople.js";

const PERSON = "platformPerson";
const ENDORSEMENT = "platformEndorsement";
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
type Bare = Omit<Person, "endorsements" | "mine" | "endorsed" | "distance_km">;

export type PeopleQuery = {
  lang: Lang;
  viewer?: string;
  q?: string;
  role?: PersonRole;
  subject?: string;
  audience?: string;
  language?: string;
  gender?: "woman" | "man";
  online?: boolean;
  lat?: number;
  lon?: number;
};

export class PlatformPeople {
  constructor(
    private store: Store,
    private http: typeof fetch = fetch,
  ) {}

  private samples(lang: Lang): Bare[] {
    return SAMPLE_PEOPLE.map(({ slug, headline, bio, ...p }) => ({
      ...p,
      id: `person:sample:${slug}`,
      headline: headline[lang],
      bio: bio[lang],
      institution: "",
      email: null,
      phone: "",
      added_by: "",
      sample: true,
    }));
  }
  private member(r: Resource): Bare {
    return { ...(r.data as Omit<Bare, "id" | "sample">), email: r.data.email || null, id: `person:user:${r.id}`, sample: false };
  }
  private async everyone(lang: Lang) {
    return [...this.samples(lang), ...(await this.store.list(PLATFORM_SCOPE, PERSON)).map((r) => this.member(r))];
  }
  private async endorsementsAll() {
    return (await this.store.list(PLATFORM_SCOPE, ENDORSEMENT)).map(
      (r): Endorsement => ({ id: r.id, person: r.data.person, relation: r.data.relation, note: r.data.note || "", author: r.data.author, createdAt: r.createdAt }),
    );
  }

  async list(query: PeopleQuery): Promise<Person[]> {
    const words = (query.q || "").split(/[\s,]+/).filter(Boolean).slice(0, 6).map(plain);
    const near = query.lat !== undefined && query.lon !== undefined ? { lat: query.lat, lon: query.lon } : null;
    const endorsements = await this.endorsementsAll();
    const people = (await this.everyone(query.lang))
      .filter((p) => !query.role || p.role === query.role)
      .filter((p) => !query.subject || p.subjects.includes(query.subject as never))
      .filter((p) => !query.audience || p.audiences.includes(query.audience as never))
      .filter((p) => !query.language || p.languages.includes(query.language as never))
      .filter((p) => !query.gender || p.gender === query.gender)
      .filter((p) => !query.online || p.formats.includes("online"))
      .filter((p) => {
        const text = plain([p.name, p.city, p.headline, p.institution].join(" "));
        return words.every((w) => text.includes(w) || p.postal_code.includes(w) || p.canton.toLowerCase() === w);
      })
      .map((p) => {
        const mine = endorsements.filter((e) => e.person === p.id);
        return {
          ...p,
          endorsements: mine.length,
          mine: !p.sample && !!query.viewer && p.added_by === query.viewer,
          endorsed: !!query.viewer && mine.some((e) => e.author === query.viewer),
          distance_km: near ? distanceKm(near, p) : null,
        };
      });
    // Nearest first; then members' own profiles before samples, then by name.
    return people.sort(
      (a, b) => (near ? (a.distance_km ?? 0) - (b.distance_km ?? 0) : 0) || Number(a.sample) - Number(b.sample) || a.name.localeCompare(b.name),
    );
  }

  async add(input: PersonInput) {
    const where = await locateAddress(this.http, { postal_code: input.postal_code, city: input.city });
    const r = await transaction(this.store, PLATFORM_SCOPE, async (tx) =>
      tx.put(resource(PLATFORM_SCOPE, PERSON, input.name, { ...input, email: input.email ?? null, ...where })),
    );
    return this.member(r);
  }
  // Only the member who made a profile removes it; its endorsements go with it.
  async remove(id: string, viewer: string) {
    await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      const r = await tx.get(id);
      if (r?.kind !== PERSON) throw new AppError(404, "Profile not found");
      if (r.data.added_by !== viewer) throw new AppError(403, "Only the person who made a profile can remove it.");
      const personId = `person:user:${id}`;
      for (const e of await tx.list(ENDORSEMENT)) if (e.data.person === personId) tx.delete(e.id);
      tx.delete(id);
    });
  }

  async endorsements(personId: string) {
    return (await this.endorsementsAll()).filter((e) => e.person === personId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  // One endorsement for each member and person; a second replaces the first.
  async endorse(input: EndorsementInput) {
    const person = (await this.everyone("en")).find((p) => p.id === input.person);
    if (!person) throw new AppError(404, "Profile not found");
    if (!person.sample && person.added_by === input.author) throw new AppError(409, "You cannot endorse your own profile.");
    const r = await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      for (const e of await tx.list(ENDORSEMENT)) if (e.data.person === input.person && e.data.author === input.author) tx.delete(e.id);
      return tx.put(resource(PLATFORM_SCOPE, ENDORSEMENT, person.name, { ...input }));
    });
    return { id: r.id, ...input, createdAt: r.createdAt } satisfies Endorsement;
  }
  async removeEndorsement(id: string, viewer: string) {
    await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      const r = await tx.get(id);
      if (r?.kind !== ENDORSEMENT) throw new AppError(404, "Endorsement not found");
      if (r.data.author !== viewer) throw new AppError(403, "Only the person who wrote an endorsement can remove it.");
      tx.delete(id);
    });
  }
}
