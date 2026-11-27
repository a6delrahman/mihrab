// The Nikah area: one private profile for each person, suggestions drawn
// only from sample profiles of the other gender, and introduction requests.
// A profile is never shown to anyone else; in this preview there is no one
// else to show it to.
import type { Lang } from "../../../../packages/shared/src/mihrab.js";
import { ageIn, MIN_AGE, type Introduction, type IntroductionInput, type NikahCard, type NikahProfile, type NikahProfileInput } from "../../../../packages/shared/src/nikah.js";
import { AppError } from "../security.js";
import { resource, transaction, type Store } from "../store.js";
import { PLATFORM_SCOPE } from "./platformCommunity.js";
import { zurichClock } from "./platformEvents.js";
import { SAMPLE_NIKAH } from "./sampleNikah.js";

const PROFILE = "platformNikahProfile";
const INTRO = "platformNikahIntro";
const profileId = (viewer: string) => `nikah-${Buffer.from(viewer).toString("base64url")}`;
const LABELS: Record<Lang, { woman: string; man: string; in: string }> = {
  en: { woman: "Sister", man: "Brother", in: "in" },
  de: { woman: "Schwester", man: "Bruder", in: "in" },
  ar: { woman: "أخت", man: "أخ", in: "في" },
};
const label = (gender: "woman" | "man", canton: string, lang: Lang) => `${LABELS[lang][gender]} ${LABELS[lang].in} ${canton}`;

export class PlatformNikah {
  constructor(
    private store: Store,
    private now: () => number = Date.now,
  ) {}
  private year() {
    return Number(zurichClock(this.now()).date.slice(0, 4));
  }
  private samples(lang: Lang) {
    return SAMPLE_NIKAH.map(({ slug, birthYear, about, looking_for, ...s }) => ({
      ...s,
      id: `nikah:sample:${slug}`,
      label: label(s.gender, s.canton, lang),
      age: ageIn(birthYear, this.year()),
      about: about[lang],
      looking_for: looking_for[lang],
      sample: true as const,
    }));
  }

  async profile(viewer: string): Promise<NikahProfile | null> {
    const r = await this.store.get(PLATFORM_SCOPE, profileId(viewer));
    if (r?.kind !== PROFILE) return null;
    const { viewer: _v, ...p } = r.data as NikahProfileInput;
    return { ...p, age: ageIn(p.birth_year, this.year()), updatedAt: r.updatedAt };
  }
  // Makes or replaces the person's profile.
  async save(input: NikahProfileInput) {
    if (ageIn(input.birth_year, this.year()) < MIN_AGE) throw new AppError(403, `This area is for adults of ${MIN_AGE} and over.`);
    if (input.birth_year > this.year()) throw new AppError(400, "Check the year of birth.");
    await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      const r = await tx.get(profileId(input.viewer));
      if (r) tx.put({ ...r, data: input, revision: r.revision + 1, updatedAt: new Date().toISOString() });
      else tx.put(resource(PLATFORM_SCOPE, PROFILE, "Nikah profile", input, profileId(input.viewer)));
    });
    return (await this.profile(input.viewer))!;
  }
  // Deletes the profile and every request the person sent.
  async remove(viewer: string) {
    await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      if (await tx.get(profileId(viewer))) tx.delete(profileId(viewer));
      for (const r of await tx.list(INTRO)) if (r.data.viewer === viewer) tx.delete(r.id);
    });
  }

  // Sample profiles of the other gender that fit the person's wishes.
  async suggestions(viewer: string, lang: Lang, opts: { anyCanton?: boolean; sharedLanguage?: boolean } = {}): Promise<NikahCard[]> {
    const me = await this.profile(viewer);
    if (!me) throw new AppError(409, "Make your profile first.");
    const asked = new Set((await this.introductions(viewer, lang)).map((i) => i.to));
    return this.samples(lang)
      .filter((s) => s.gender !== me.gender)
      .filter((s) => s.age >= me.age_min && s.age <= me.age_max)
      .filter((s) => opts.anyCanton || !me.cantons.length || me.cantons.includes(s.canton as never))
      .map((s) => ({ ...s, shared_languages: s.languages.filter((l) => me.languages.includes(l as never)), requested: asked.has(s.id) }))
      .filter((s) => !opts.sharedLanguage || s.shared_languages.length > 0)
      .sort((a, b) => b.shared_languages.length - a.shared_languages.length || a.age - b.age);
  }

  async introductions(viewer: string, lang: Lang): Promise<Introduction[]> {
    const labels = new Map(this.samples(lang).map((s) => [s.id, s.label]));
    return (await this.store.list(PLATFORM_SCOPE, INTRO))
      .filter((r) => r.data.viewer === viewer)
      .map((r) => ({ id: r.id, to: r.data.to, label: labels.get(r.data.to) || r.data.to, message: r.data.message, createdAt: r.createdAt, status: "sent" as const }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  // One request for each pair; only to the other gender.
  async introduce(input: IntroductionInput, lang: Lang) {
    const me = await this.profile(input.viewer);
    if (!me) throw new AppError(409, "Make your profile first.");
    const to = this.samples(lang).find((s) => s.id === input.to);
    if (!to) throw new AppError(404, "Profile not found");
    if (to.gender === me.gender) throw new AppError(400, "Introductions are between a man and a woman.");
    if ((await this.introductions(input.viewer, lang)).some((i) => i.to === input.to)) throw new AppError(409, "You have already asked for this introduction.");
    await transaction(this.store, PLATFORM_SCOPE, async (tx) =>
      tx.put(resource(PLATFORM_SCOPE, INTRO, input.to, { viewer: input.viewer, to: input.to, message: input.message })),
    );
    return (await this.introductions(input.viewer, lang)).find((i) => i.to === input.to)!;
  }
  async withdraw(id: string, viewer: string) {
    await transaction(this.store, PLATFORM_SCOPE, async (tx) => {
      const r = await tx.get(id);
      if (r?.kind !== INTRO || r.data.viewer !== viewer) throw new AppError(404, "Request not found");
      tx.delete(id);
    });
  }
}
