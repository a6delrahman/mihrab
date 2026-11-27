// Calls for what members add: reviews, and places missing from the map.
import type { Endorsement, EndorsementInput, Person, PersonInput, EventCategory, EventInput, MemberPlace, MemberPlaceInput, PlatformEvent, Review, ReviewInput, ReviewList, ReviewSummary } from "../../../../packages/shared/src/platform";
import type { AyahAction, LearnProgress } from "../../../../packages/shared/src/learning";
import type { Introduction, IntroductionInput, NikahCard, NikahProfile, NikahProfileInput } from "../../../../packages/shared/src/nikah";
import { json, send } from "../mihrab/api";

export const fetchReviews = (subjectId: string) => fetch(`/api/platform/reviews?subject=${encodeURIComponent(subjectId)}`).then((r) => json<ReviewList>(r));
export const fetchReviewSummaries = (ids: string[]) =>
  ids.length
    ? fetch(`/api/platform/reviews/summary?ids=${encodeURIComponent(ids.join(","))}`).then((r) => json<Record<string, ReviewSummary>>(r))
    : Promise.resolve({} as Record<string, ReviewSummary>);
export const addReview = (review: ReviewInput) => send("/api/platform/reviews", "POST", review).then((r) => json<Review>(r));
export const removeReview = (id: string) => send(`/api/platform/reviews/${encodeURIComponent(id)}`, "DELETE").then((r) => json<{ ok: true }>(r));
// What the form sends: empty optional fields are left to the server.
export type MemberPlaceForm = Omit<MemberPlaceInput, "phone" | "website" | "email" | "certifier"> & { phone?: string; website?: string; email?: string; certifier?: string };
export const addPlace = (place: MemberPlaceForm) => send("/api/platform/places", "POST", place).then((r) => json<MemberPlace & { node_id: string }>(r));
export const removePlace = (id: string) => send(`/api/platform/places/${encodeURIComponent(id)}`, "DELETE").then((r) => json<{ ok: true }>(r));

// ---------- Events ----------
export function fetchEvents(opts: { lang: string; viewer: string; when: "upcoming" | "past"; q?: string; category?: EventCategory | null; lat?: number; lon?: number }) {
  const p = new URLSearchParams({ lang: opts.lang, viewer: opts.viewer, when: opts.when });
  if (opts.q?.trim()) p.set("q", opts.q.trim());
  if (opts.category) p.set("category", opts.category);
  if (opts.lat !== undefined && opts.lon !== undefined) {
    p.set("lat", String(opts.lat));
    p.set("lon", String(opts.lon));
  }
  return fetch(`/api/platform/events?${p}`).then((r) => json<{ items: PlatformEvent[]; total: number }>(r));
}
// What the form sends: an empty end time or price is left to the server.
export type EventForm = Omit<EventInput, "end" | "description" | "price"> & { end?: string; description?: string; price?: string };
export const addEvent = (event: EventForm) => send("/api/platform/events", "POST", event).then((r) => json<{ id: string }>(r));
export const removeEvent = (id: string) => send(`/api/platform/events/${encodeURIComponent(id)}`, "DELETE").then((r) => json<{ ok: true }>(r));
export const setInterest = (id: string, name: string, on: boolean) =>
  send("/api/platform/events/interest", "POST", { id, name, on }).then((r) => json<{ interested: number; mine: boolean }>(r));

// ---------- Learn ----------
export const fetchProgress = (viewer: string) => fetch(`/api/platform/learn?viewer=${encodeURIComponent(viewer)}`).then((r) => json<LearnProgress>(r));
export const setLessonDone = (viewer: string, lesson: string, done: boolean) => send("/api/platform/learn/lesson", "POST", { viewer, lesson, done }).then((r) => json<LearnProgress>(r));
export const ayahAction = (viewer: string, id: string, action: AyahAction) => send("/api/platform/learn/ayah", "POST", { viewer, id, action }).then((r) => json<LearnProgress>(r));

// ---------- Connect ----------
export type PeopleFilter = { q?: string; role?: string | null; subject?: string | null; audience?: string | null; language?: string | null; gender?: string | null; online?: boolean; lat?: number; lon?: number };
export function fetchPeople(lang: string, viewer: string, f: PeopleFilter) {
  const p = new URLSearchParams({ lang, viewer });
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== null && v !== "" && v !== false) p.set(k, String(v));
  return fetch(`/api/platform/people?${p}`).then((r) => json<{ items: Person[]; total: number }>(r));
}
export type PersonForm = Omit<PersonInput, "bio" | "audiences" | "institution" | "phone" | "gender"> & { bio?: string; audiences?: string[]; institution?: string; phone?: string; gender?: "woman" | "man" | null };
export const addPerson = (person: PersonForm) => send("/api/platform/people", "POST", person).then((r) => json<Person>(r));
export const removePerson = (id: string, viewer: string) =>
  send(`/api/platform/people/${encodeURIComponent(id)}?viewer=${encodeURIComponent(viewer)}`, "DELETE").then((r) => json<{ ok: true }>(r));
export const fetchEndorsements = (person: string) => fetch(`/api/platform/endorsements?person=${encodeURIComponent(person)}`).then((r) => json<Endorsement[]>(r));
export const addEndorsement = (e: EndorsementInput) => send("/api/platform/endorsements", "POST", e).then((r) => json<Endorsement>(r));
export const removeEndorsement = (id: string, viewer: string) =>
  send(`/api/platform/endorsements/${encodeURIComponent(id)}?viewer=${encodeURIComponent(viewer)}`, "DELETE").then((r) => json<{ ok: true }>(r));

// ---------- Nikah ----------
export const fetchNikahProfile = (viewer: string) => fetch(`/api/platform/nikah/profile?viewer=${encodeURIComponent(viewer)}`).then((r) => json<{ profile: NikahProfile | null }>(r));
export const saveNikahProfile = (profile: NikahProfileInput) => send("/api/platform/nikah/profile", "PUT", profile).then((r) => json<{ profile: NikahProfile }>(r));
export const deleteNikahProfile = (viewer: string) => send(`/api/platform/nikah/profile?viewer=${encodeURIComponent(viewer)}`, "DELETE").then((r) => json<{ ok: true }>(r));
export function fetchSuggestions(viewer: string, lang: string, opts: { anyCanton: boolean; sharedLanguage: boolean }) {
  const p = new URLSearchParams({ viewer, lang });
  if (opts.anyCanton) p.set("anyCanton", "true");
  if (opts.sharedLanguage) p.set("sharedLanguage", "true");
  return fetch(`/api/platform/nikah/suggestions?${p}`).then((r) => json<{ items: NikahCard[]; total: number }>(r));
}
export const fetchIntroductions = (viewer: string, lang: string) =>
  fetch(`/api/platform/nikah/introductions?viewer=${encodeURIComponent(viewer)}&lang=${lang}`).then((r) => json<Introduction[]>(r));
export const askIntroduction = (i: IntroductionInput, lang: string) => send(`/api/platform/nikah/introductions?lang=${lang}`, "POST", i).then((r) => json<Introduction>(r));
export const withdrawIntroduction = (id: string, viewer: string) =>
  send(`/api/platform/nikah/introductions/${encodeURIComponent(id)}?viewer=${encodeURIComponent(viewer)}`, "DELETE").then((r) => json<{ ok: true }>(r));
