// The platform around Mihrab (docs/PLATFORM.md): what its members add.
// Reviews attach to anything with an id, and places added by members sit
// beside the ones from OpenStreetMap in the Find area.
import { z } from "zod";

// ---------- Reviews ----------
// What a review can be about. Events and teachers join in later steps.
export const REVIEW_SUBJECTS = ["place", "mosque"] as const;
export type ReviewSubjectKind = (typeof REVIEW_SUBJECTS)[number];
// The id of the thing reviewed: a halal place or an institution.
export const SubjectIdSchema = z.string().regex(/^(place|inst):[\w:.-]{1,120}$/);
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
