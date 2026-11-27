// The Nikah area (docs/PLATFORM.md). In the proof of concept it shows the
// flow only: a private profile, suggestions drawn from invented sample
// profiles, and introduction requests that involve a wali. No real person
// can be found here, and no photos are kept.
import { z } from "zod";
import { PERSON_LANGUAGES } from "./platform.js";

export const CANTONS = ["AG", "AI", "AR", "BE", "BL", "BS", "FR", "GE", "GL", "GR", "JU", "LU", "NE", "NW", "OW", "SG", "SH", "SO", "SZ", "TG", "TI", "UR", "VD", "VS", "ZG", "ZH"] as const;
export const MARITAL = ["never_married", "divorced", "widowed"] as const;
// Who acts as the woman's wali, or the family member a man has told.
export const WALI_RELATIONS = ["father", "brother", "uncle", "grandfather", "son", "imam", "other"] as const;
export const MIN_AGE = 18;
export const ageIn = (birthYear: number, year: number) => year - birthYear;

export const NikahProfileSchema = z
  .object({
    gender: z.enum(["woman", "man"]),
    birth_year: z.number().int().min(1940),
    canton: z.enum(CANTONS),
    marital: z.enum(MARITAL),
    has_children: z.boolean(),
    languages: z.array(z.enum(PERSON_LANGUAGES)).min(1).max(PERSON_LANGUAGES.length),
    about: z.string().trim().min(20).max(1000),
    looking_for: z.string().trim().min(20).max(1000),
    // Who the person would like to be introduced to.
    age_min: z.number().int().min(MIN_AGE).max(99),
    age_max: z.number().int().min(MIN_AGE).max(99),
    cantons: z.array(z.enum(CANTONS)).max(CANTONS.length).default([]),
    // A woman names who her wali is; for a man it is optional.
    wali_relation: z.enum(WALI_RELATIONS).nullable().default(null),
    wali_name: z.string().trim().max(80).default(""),
    viewer: z.string().trim().min(1).max(80),
  })
  .refine((v) => v.age_min <= v.age_max, { message: "The youngest age must not be above the oldest", path: ["age_max"] })
  .refine((v) => v.gender === "man" || !!v.wali_relation, { message: "Say who your wali is", path: ["wali_relation"] });
export type NikahProfileInput = z.infer<typeof NikahProfileSchema>;
export type NikahProfile = Omit<NikahProfileInput, "viewer"> & { age: number; updatedAt: string };

// What another member sees of a profile: no name, no photo, no contact.
export type NikahCard = {
  id: string; // nikah:sample:slug
  label: string; // "Sister in Bern"
  gender: "woman" | "man";
  age: number;
  canton: string;
  marital: (typeof MARITAL)[number];
  has_children: boolean;
  languages: string[];
  about: string;
  looking_for: string;
  wali_relation: (typeof WALI_RELATIONS)[number] | null;
  sample: true;
  shared_languages: string[];
  requested: boolean;
};

export const IntroductionSchema = z.object({
  viewer: z.string().trim().min(1).max(80),
  to: z.string().regex(/^nikah:sample:[\w-]{1,60}$/),
  message: z.string().trim().min(10).max(500),
  // The sender confirms their wali or family knows about the request.
  wali_informed: z.literal(true),
});
export type IntroductionInput = z.infer<typeof IntroductionSchema>;
export type Introduction = { id: string; to: string; label: string; message: string; createdAt: string; status: "sent" };
