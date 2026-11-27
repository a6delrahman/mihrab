// The platform around Mihrab (docs/PLATFORM.md): what its members add.
// Reviews attach to anything with an id, and places added by members sit
// beside the ones from OpenStreetMap in the Find area.
import { z } from "zod";

// ---------- Reviews ----------
// What a review can be about. Teachers and scholars are not reviewed with
// stars: they get endorsements (see People below).
export const REVIEW_SUBJECTS = ["place", "mosque", "event"] as const;
export type ReviewSubjectKind = (typeof REVIEW_SUBJECTS)[number];
// The id of the thing reviewed: a halal place, an institution or an event.
export const SubjectIdSchema = z.string().regex(/^(place|inst|event):[\w:.-]{1,120}$/);
export const ReviewInputSchema = z.object({
  subject: z.object({
    id: SubjectIdSchema,
    kind: z.enum(REVIEW_SUBJECTS),
    name: z.string().trim().min(1).max(200),
  }),
  rating: z.number().int().min(1).max(5),
  text: z.string().trim().max(2000).default(""),
  author: z.string().trim().min(1).max(80),
});
export type ReviewInput = z.infer<typeof ReviewInputSchema>;
export type Review = {
  id: string;
  subject: ReviewInput["subject"];
  rating: number;
  text: string;
  author: string;
  createdAt: string;
};
// How many reviews something has, and their average to one decimal.
export type ReviewSummary = { count: number; average: number | null };
export type ReviewList = ReviewSummary & { items: Review[] };

// ---------- Places added by members ----------
export const MEMBER_PLACE_TYPES = ["mosque", "restaurant", "butcher", "shop"] as const;
export type MemberPlaceType = (typeof MEMBER_PLACE_TYPES)[number];
// What the member says the halal claim rests on.
export const HALAL_CLAIMS = ["owner", "certificate", "community"] as const;
export type HalalClaim = (typeof HALAL_CLAIMS)[number];
const optional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || null);
export const MemberPlaceInputSchema = z
  .object({
    type: z.enum(MEMBER_PLACE_TYPES),
    name: z.string().trim().min(2).max(120),
    street_address: z.string().trim().min(2).max(120),
    postal_code: z.string().trim().regex(/^\d{4}$/, "A Swiss postcode has four digits"),
    city: z.string().trim().min(2).max(80),
    phone: optional(40),
    website: optional(200),
    email: optional(200),
    // For a restaurant, butcher or shop.
    claim: z.enum(HALAL_CLAIMS).optional(),
    certifier: optional(120),
    added_by: z.string().trim().min(1).max(80),
  })
  .refine((v) => v.type === "mosque" || !!v.claim, { message: "Say what the halal claim rests on", path: ["claim"] });
export type MemberPlaceInput = z.infer<typeof MemberPlaceInputSchema>;
// A member's place, as kept: the input plus where it is on the map.
export type MemberPlace = MemberPlaceInput & {
  id: string;
  canton: string;
  latitude: number;
  longitude: number;
  createdAt: string;
};
// Ids of member places as the Find area shows them.
export const memberNodeId = (p: Pick<MemberPlace, "id" | "type">) => `${p.type === "mosque" ? "inst" : "place"}:user:${p.id}`;
export const isMemberNode = (nodeId: string) => /^(place|inst):user:/.test(nodeId);

// ---------- Events (the Gather area) ----------
export const EVENT_CATEGORIES = ["faith", "learning", "health", "fitness", "social", "trips"] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
// Dates and times are wall-clock in Switzerland (Europe/Zurich).
export const EventInputSchema = z
  .object({
    title: z.string().trim().min(3).max(140),
    description: z.string().trim().max(2000).default(""),
    category: z.enum(EVENT_CATEGORIES),
    date: z.string().regex(DATE),
    start: z.string().regex(TIME),
    end: z
      .string()
      .regex(TIME)
      .optional()
      .or(z.literal("").transform(() => undefined)),
    venue: z.string().trim().min(2).max(120),
    street_address: z.string().trim().min(2).max(120),
    postal_code: z.string().trim().regex(/^\d{4}$/, "A Swiss postcode has four digits"),
    city: z.string().trim().min(2).max(80),
    organizer: z.string().trim().min(2).max(120),
    // Empty means free.
    price: z.string().trim().max(60).default(""),
    added_by: z.string().trim().min(1).max(80),
  })
  .refine((v) => !v.end || v.end > v.start, { message: "The event must end after it starts", path: ["end"] });
export type EventInput = z.infer<typeof EventInputSchema>;
export type PlatformEvent = {
  id: string; // event:sample:slug, or event:user:uuid
  title: string;
  description: string;
  category: EventCategory;
  date: string; // YYYY-MM-DD
  start: string; // HH:MM
  end: string | null;
  venue: string | null;
  street_address: string | null;
  postal_code: string | null;
  city: string;
  canton: string;
  latitude: number;
  longitude: number;
  organizer: string;
  price: string; // "" when free
  // Invented for the proof of concept: always labelled on screen.
  sample: boolean;
  added_by: string | null;
  // Whether it has started, by the clock in Switzerland.
  past: boolean;
  // How many people said they are interested or attended, and whether the viewer did.
  interested: number;
  mine: boolean;
  distance_km: number | null;
};
export const isMemberEvent = (id: string) => id.startsWith("event:user:");

// ---------- People (the Connect area) ----------
// A profile a member makes for themselves: a teacher, an imam or scholar, or a
// student looking for a teacher or a study partner. Where they are is kept to
// postcode and city.
export const PERSON_ROLES = ["teacher", "imam", "student"] as const;
export type PersonRole = (typeof PERSON_ROLES)[number];
export const PERSON_SUBJECTS = ["quran", "tajweed", "arabic", "aqeedah", "fiqh", "hadith", "seerah", "children", "new-muslims"] as const;
export type PersonSubject = (typeof PERSON_SUBJECTS)[number];
// Who a teacher teaches.
export const PERSON_AUDIENCES = ["women", "men", "children"] as const;
export const PERSON_LANGUAGES = ["de", "fr", "it", "en", "ar", "tr", "sq", "bs"] as const;
export const PERSON_FORMATS = ["in-person", "online"] as const;
export const PersonInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  role: z.enum(PERSON_ROLES),
  gender: z.enum(["woman", "man"]).nullable().default(null),
  headline: z.string().trim().min(3).max(140),
  bio: z.string().trim().max(1500).default(""),
  subjects: z.array(z.enum(PERSON_SUBJECTS)).min(1).max(PERSON_SUBJECTS.length),
  audiences: z.array(z.enum(PERSON_AUDIENCES)).max(3).default([]),
  languages: z.array(z.enum(PERSON_LANGUAGES)).min(1).max(PERSON_LANGUAGES.length),
  formats: z.array(z.enum(PERSON_FORMATS)).min(1).max(2),
  postal_code: z.string().trim().regex(/^\d{4}$/, "A Swiss postcode has four digits"),
  city: z.string().trim().min(2).max(80),
  institution: z.string().trim().max(120).default(""),
  email: z
    .string()
    .trim()
    .max(200)
    .email()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  phone: z.string().trim().max(40).default(""),
  added_by: z.string().trim().min(1).max(80),
});
export type PersonInput = z.infer<typeof PersonInputSchema>;
export type Person = Omit<PersonInput, "email"> & {
  id: string; // person:sample:slug, or person:user:uuid
  email: string | null;
  canton: string;
  latitude: number;
  longitude: number;
  // Invented for the proof of concept: always labelled, never contactable.
  sample: boolean;
  endorsements: number;
  // Whether the viewer made this profile, and whether they endorsed it.
  mine: boolean;
  endorsed: boolean;
  distance_km: number | null;
};
export const isMemberPerson = (id: string) => id.startsWith("person:user:");
export const PersonIdSchema = z.string().regex(/^person:(sample|user):[\w-]{1,80}$/);

// An endorsement says how the member knows the person, not how good they are.
export const ENDORSEMENT_RELATIONS = ["studied", "colleague", "know"] as const;
export const EndorsementInputSchema = z.object({
  person: PersonIdSchema,
  relation: z.enum(ENDORSEMENT_RELATIONS),
  note: z.string().trim().max(500).default(""),
  author: z.string().trim().min(1).max(80),
});
export type EndorsementInput = z.infer<typeof EndorsementInputSchema>;
export type Endorsement = EndorsementInput & { id: string; createdAt: string };
