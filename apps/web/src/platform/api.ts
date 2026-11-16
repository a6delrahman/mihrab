// Calls for what members add: reviews, and places missing from the map.
import type { MemberPlace, MemberPlaceInput, Review, ReviewInput, ReviewList, ReviewSummary } from "../../../../packages/shared/src/platform";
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
