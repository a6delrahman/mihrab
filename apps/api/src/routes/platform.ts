// What members add to the platform: reviews, and places missing from the map.
//
//   GET    /api/platform/reviews?subject=ID        reviews of one place, newest first
//   GET    /api/platform/reviews/summary?ids=A,B   count and average for many places
//   POST   /api/platform/reviews                   add a review
//   DELETE /api/platform/reviews/:id
//   POST   /api/platform/places                    add a mosque, restaurant, butcher or shop
//   DELETE /api/platform/places/:id                remove a member's place and its reviews
//   GET    /api/platform/events?when=&q=&category= events, upcoming or past
//   POST   /api/platform/events                    add an event
//   DELETE /api/platform/events/:id                remove a member's event
//   POST   /api/platform/events/interest           "I'm interested" or "I attended", on or off
//   GET    /api/platform/learn?viewer=NAME         lessons done and memorized verses
//   POST   /api/platform/learn/lesson              mark a lesson done, or not
//   POST   /api/platform/learn/ayah                memorize a verse, answer a review, or drop it
//   GET    /api/platform/people?role=&subject=…    teachers, imams and students
//   POST   /api/platform/people                    make a profile
//   DELETE /api/platform/people/:id?viewer=        remove one's own profile
//   GET    /api/platform/endorsements?person=ID    endorsements of one profile
//   POST   /api/platform/endorsements              endorse a profile
//   DELETE /api/platform/endorsements/:id?viewer=  remove one's own endorsement
//   GET    /api/platform/nikah/profile?viewer=     one's own Nikah profile, or null
//   PUT    /api/platform/nikah/profile             make or change it
//   DELETE /api/platform/nikah/profile?viewer=     delete it, with every request sent
//   GET    /api/platform/nikah/suggestions?viewer= sample profiles that fit one's wishes
//   GET    /api/platform/nikah/introductions?viewer= requests one has sent
//   POST   /api/platform/nikah/introductions       ask for an introduction
//   DELETE /api/platform/nikah/introductions/:id?viewer= withdraw a request
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { LANGS } from "../../../../packages/shared/src/mihrab.js";
import { EndorsementInputSchema, PERSON_AUDIENCES, PERSON_LANGUAGES, PERSON_ROLES, PERSON_SUBJECTS, PersonIdSchema, PersonInputSchema, EVENT_CATEGORIES, EventInputSchema, MemberPlaceInputSchema, ReviewInputSchema, SubjectIdSchema, memberNodeId } from "../../../../packages/shared/src/platform.js";
import { assert } from "../security.js";
import type { PlatformCommunity } from "../services/platformCommunity.js";
import type { PlatformEvents } from "../services/platformEvents.js";
import type { PlatformLearning } from "../services/platformLearning.js";
import type { PlatformPeople } from "../services/platformPeople.js";
import type { PlatformNikah } from "../services/platformNikah.js";
import { IntroductionSchema, NikahProfileSchema } from "../../../../packages/shared/src/nikah.js";
import { AYAH_ACTIONS } from "../../../../packages/shared/src/learning.js";

const IdsSchema = z
  .string()
  .max(8000)
  .transform((v) => v.split(",").filter(Boolean).slice(0, 200))
  .pipe(z.array(SubjectIdSchema));

export const EventQuerySchema = z
  .object({
    lang: z.enum(LANGS).catch("en"),
    viewer: z.string().trim().max(80).optional(),
    q: z.string().trim().max(120).optional(),
    category: z.enum(EVENT_CATEGORIES).optional(),
    when: z.enum(["upcoming", "past"]).default("upcoming"),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine((v) => (v.lat === undefined) === (v.lon === undefined), "Give both lat and lon, or neither");
const InterestSchema = z.object({ id: SubjectIdSchema, name: z.string().trim().min(1).max(80), on: z.boolean() });

const Viewer = z.string().trim().min(1).max(80);
const LessonSchema = z.object({ viewer: Viewer, lesson: z.string().regex(/^[a-z0-9-]{1,80}$/), done: z.boolean() });
// A verse of the Qur'an: surah 1 to 114, verse 1 to 286.
const AyahSchema = z.object({ viewer: Viewer, id: z.string().regex(/^ayah:([1-9]\d?|10\d|11[0-4]):([1-9]\d?|1\d\d|2[0-7]\d|28[0-6])$/), action: z.enum(AYAH_ACTIONS) });

export const PeopleQuerySchema = z
  .object({
    lang: z.enum(LANGS).catch("en"),
    viewer: z.string().trim().max(80).optional(),
    q: z.string().trim().max(120).optional(),
    role: z.enum(PERSON_ROLES).optional(),
    subject: z.enum(PERSON_SUBJECTS).optional(),
    audience: z.enum(PERSON_AUDIENCES).optional(),
    language: z.enum(PERSON_LANGUAGES).optional(),
    gender: z.enum(["woman", "man"]).optional(),
    online: z.preprocess((v) => v === "true" || v === "1" || v === true, z.boolean()).default(false),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lon: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine((v) => (v.lat === undefined) === (v.lon === undefined), "Give both lat and lon, or neither");

export function registerPlatformRoutes(
  app: FastifyInstance,
  community?: PlatformCommunity,
  events?: PlatformEvents,
  learning?: PlatformLearning,
  people?: PlatformPeople,
  nikah?: PlatformNikah,
) {
  const needNikah = () => {
    assert(nikah, "The Nikah area is not available on this server", 501);
    return nikah;
  };
  const flag = (v: unknown) => v === "true" || v === "1";
  const langOf = (q: any) => z.enum(LANGS).catch("en").parse(q?.lang);
  app.get("/api/platform/nikah/profile", async (req: any) => ({ profile: await needNikah().profile(Viewer.parse(req.query?.viewer)) }));
  app.put("/api/platform/nikah/profile", async (req) => ({ profile: await needNikah().save(NikahProfileSchema.parse(req.body)) }));
  app.delete("/api/platform/nikah/profile", async (req: any) => {
    await needNikah().remove(Viewer.parse(req.query?.viewer));
    return { ok: true };
  });
  app.get("/api/platform/nikah/suggestions", async (req: any) => {
    const items = await needNikah().suggestions(Viewer.parse(req.query?.viewer), langOf(req.query), { anyCanton: flag(req.query?.anyCanton), sharedLanguage: flag(req.query?.sharedLanguage) });
    return { items, total: items.length };
  });
  app.get("/api/platform/nikah/introductions", async (req: any) => needNikah().introductions(Viewer.parse(req.query?.viewer), langOf(req.query)));
  app.post("/api/platform/nikah/introductions", async (req: any) => needNikah().introduce(IntroductionSchema.parse(req.body), langOf(req.query)));
  app.delete("/api/platform/nikah/introductions/:id", async (req: any) => {
    await needNikah().withdraw(String(req.params.id), Viewer.parse(req.query?.viewer));
    return { ok: true };
  });
  const needPeople = () => {
    assert(people, "Profiles are not available on this server", 501);
    return people;
  };
  app.get("/api/platform/people", async (req: any) => {
    const items = await needPeople().list(PeopleQuerySchema.parse(req.query ?? {}));
    return { items, total: items.length };
  });
  app.post("/api/platform/people", async (req) => needPeople().add(PersonInputSchema.parse(req.body)));
  app.delete("/api/platform/people/:id", async (req: any) => {
    await needPeople().remove(String(req.params.id), Viewer.parse(req.query?.viewer));
    return { ok: true };
  });
  app.get("/api/platform/endorsements", async (req: any) => needPeople().endorsements(PersonIdSchema.parse(req.query?.person)));
  app.post("/api/platform/endorsements", async (req) => needPeople().endorse(EndorsementInputSchema.parse(req.body)));
  app.delete("/api/platform/endorsements/:id", async (req: any) => {
    await needPeople().removeEndorsement(String(req.params.id), Viewer.parse(req.query?.viewer));
    return { ok: true };
  });
  const needLearning = () => {
    assert(learning, "Learning progress is not available on this server", 501);
    return learning;
  };
  app.get("/api/platform/learn", async (req: any) => needLearning().get(Viewer.parse(req.query?.viewer)));
  app.post("/api/platform/learn/lesson", async (req) => {
    const { viewer, lesson, done } = LessonSchema.parse(req.body);
    return needLearning().setLesson(viewer, lesson, done);
  });
  app.post("/api/platform/learn/ayah", async (req) => {
    const { viewer, id, action } = AyahSchema.parse(req.body);
    return needLearning().ayah(viewer, id, action);
  });
  const needEvents = () => {
    assert(events, "Events are not available on this server", 501);
    return events;
  };
  app.get("/api/platform/events", async (req: any) => {
    const items = await needEvents().list(EventQuerySchema.parse(req.query ?? {}));
    return { items, total: items.length };
  });
  app.post("/api/platform/events", async (req) => needEvents().add(EventInputSchema.parse(req.body)));
  app.delete("/api/platform/events/:id", async (req: any) => {
    await needEvents().remove(String(req.params.id));
    return { ok: true };
  });
  app.post("/api/platform/events/interest", async (req) => {
    const { id, name, on } = InterestSchema.parse(req.body);
    return needEvents().setInterest(id, name, on);
  });
  const need = () => {
    assert(community, "Reviews and member places are not available on this server", 501);
    return community;
  };
  app.get("/api/platform/reviews", async (req: any) => need().reviews(SubjectIdSchema.parse(req.query?.subject)));
  app.get("/api/platform/reviews/summary", async (req: any) => need().summaries(IdsSchema.parse(req.query?.ids ?? "")));
  app.post("/api/platform/reviews", async (req) => {
    const review = ReviewInputSchema.parse(req.body);
    // An event is reviewed only by people who attended it.
    if (review.subject.kind === "event") await needEvents().assertCanReview(review.subject.id, review.author);
    return need().addReview(review);
  });
  app.delete("/api/platform/reviews/:id", async (req: any) => {
    await need().removeReview(String(req.params.id));
    return { ok: true };
  });
  app.post("/api/platform/places", async (req) => {
    const place = await need().addPlace(MemberPlaceInputSchema.parse(req.body));
    return { ...place, node_id: memberNodeId(place) };
  });
  app.delete("/api/platform/places/:id", async (req: any) => {
    await need().removePlace(String(req.params.id));
    return { ok: true };
  });
}
