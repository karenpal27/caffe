import { Router } from "express";
import { z } from "zod";
import {
  isPlacesConfigured,
  PlacesNotConfiguredError,
  PlacesRequestError,
  searchNearbyCoffeeShops,
} from "../services/geo";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { recommendationsLimiter } from "../middleware/rateLimit";
import { validateBody } from "../middleware/validate";

/**
 * Live coffee-shop discovery, proxied through the backend so the Google key
 * never touches the client (AGENTS.md §8). POST (not GET): coordinates travel
 * in the request BODY over HTTPS, never a query string, same rule as
 * /recommendations. Used transiently — coordinates are not persisted or logged.
 *
 * Rate-limited (Places calls cost money) and auth-gated.
 */
const bodySchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  radiusMi: z.number().positive().max(31).default(15), // ~50km Google cap
});

export const placesRouter = Router();

placesRouter.post(
  "/nearby",
  recommendationsLimiter,
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    if (!isPlacesConfigured()) {
      res.status(503).json({ error: "places_unavailable" });
      return;
    }
    const { lat, lng, radiusMi } = req.body as z.infer<typeof bodySchema>;
    try {
      const places = await searchNearbyCoffeeShops(lat, lng, radiusMi);
      res.json({ places });
    } catch (err) {
      if (err instanceof PlacesNotConfiguredError) {
        res.status(503).json({ error: "places_unavailable" });
        return;
      }
      if (err instanceof PlacesRequestError) {
        res.status(502).json({ error: "places_upstream_error" });
        return;
      }
      throw err;
    }
  },
);
