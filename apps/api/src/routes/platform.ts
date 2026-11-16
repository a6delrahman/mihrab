// What members add to the platform: reviews, and places missing from the map.
//
//   GET    /api/platform/reviews?subject=ID        reviews of one place, newest first
//   GET    /api/platform/reviews/summary?ids=A,B   count and average for many places
//   POST   /api/platform/reviews                   add a review
//   DELETE /api/platform/reviews/:id
//   POST   /api/platform/places                    add a mosque, restaurant, butcher or shop
//   DELETE /api/platform/places/:id                remove a member's place and its reviews
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { MemberPlaceInputSchema, ReviewInputSchema, SubjectIdSchema, memberNodeId } from "../../../../packages/shared/src/platform.js";
import { assert } from "../security.js";
import type { PlatformCommunity } from "../services/platformCommunity.js";

const IdsSchema = z
  .string()
  .max(8000)
  .transform((v) => v.split(",").filter(Boolean).slice(0, 200))
  .pipe(z.array(SubjectIdSchema));

export function registerPlatformRoutes(app: FastifyInstance, community?: PlatformCommunity) {
  const need = () => {
    assert(community, "Reviews and member places are not available on this server", 501);
    return community;
  };
  app.get("/api/platform/reviews", async (req: any) => need().reviews(SubjectIdSchema.parse(req.query?.subject)));
  app.get("/api/platform/reviews/summary", async (req: any) => need().summaries(IdsSchema.parse(req.query?.ids ?? "")));
  app.post("/api/platform/reviews", async (req) => need().addReview(ReviewInputSchema.parse(req.body)));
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
