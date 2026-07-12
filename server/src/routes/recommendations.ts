import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import {
  assignVariant,
  BASELINE,
  DEFAULT_EXPERIMENT,
  STRATEGIES,
} from "../recommender/strategies";
import type {
  BrewPref,
  InteractionRecord,
  PrimaryUse,
  PriceTier,
  ShopFeatures,
  UserPrefs,
} from "../recommender/types";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { recommendationsLimiter } from "../middleware/rateLimit";
import { validateBody } from "../middleware/validate";
import { fetchAllShops } from "./shops";

/**
 * POST, not GET: AGENTS.md §8 requires coordinates in the request BODY over
 * HTTPS, never in a URL/query string (§4's "GET /recommendations" loses to
 * the security section). Coordinates are used transiently for scoring and
 * never persisted or logged.
 */
const bodySchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  /** Explicit strategy override for testing; normal traffic is bucketed
   * by the RECS_EXPERIMENT env split. */
  variant: z.enum(Object.keys(STRATEGIES) as [string, ...string[]]).optional(),
});

interface PrefsRow {
  brew_pref: BrewPref;
  primary_use: PrimaryUse;
  price_tolerance: PriceTier;
  max_distance_mi: string;
  dietary: string[];
  needs_wifi_outlets: boolean;
}

export const recommendationsRouter = Router();

recommendationsRouter.post(
  "/",
  recommendationsLimiter,
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const userId = req.userId as string;
    const { lat, lng, variant } = req.body as z.infer<typeof bodySchema>;

    const [prefsRow] = await query<PrefsRow>(
      `SELECT brew_pref, primary_use, price_tolerance, max_distance_mi, dietary, needs_wifi_outlets
       FROM user_preferences WHERE user_id = $1`,
      [userId],
    );
    if (!prefsRow) {
      res.status(409).json({ error: "onboarding_required" });
      return;
    }
    const prefs: UserPrefs = {
      brewPref: prefsRow.brew_pref,
      primaryUse: prefsRow.primary_use,
      priceTolerance: prefsRow.price_tolerance,
      maxDistanceMi: Number(prefsRow.max_distance_mi),
      dietary: prefsRow.dietary,
      needsWifiOutlets: prefsRow.needs_wifi_outlets,
    };

    // Respect dismissals: never re-recommend a shop the user dismissed,
    // unless they later re-engaged with it (save or review wins back).
    const dismissedRows = await query<{ shop_id: string }>(
      `SELECT DISTINCT d.shop_id
       FROM interactions d
       WHERE d.user_id = $1 AND d.type = 'dismiss'
         AND NOT EXISTS (
           SELECT 1 FROM interactions p
           WHERE p.user_id = d.user_id AND p.shop_id = d.shop_id
             AND p.type IN ('save', 'review') AND p.created_at > d.created_at
         )`,
      [userId],
    );
    const dismissed = new Set(dismissedRows.map((r) => r.shop_id));

    const shopRows = (await fetchAllShops()).filter((r) => !dismissed.has(r.id));
    const shops: ShopFeatures[] = shopRows.map((r) => ({
      id: r.id,
      name: r.name,
      lat: r.lat,
      lng: r.lng,
      rating: Number(r.rating),
      ratingCount: r.rating_count,
      price: r.price,
      attrs: r.attrs,
      hours: r.hours,
    }));

    const [countRow] = await query<{ n: string }>(
      "SELECT count(*)::text AS n FROM interactions WHERE user_id = $1",
      [userId],
    );
    const userShopRows = await query<{ shop_id: string }>(
      "SELECT DISTINCT shop_id FROM interactions WHERE user_id = $1",
      [userId],
    );
    const allRows = await query<{ user_id: string; shop_id: string }>(
      "SELECT user_id, shop_id FROM interactions",
    );
    const allInteractions: InteractionRecord[] = allRows.map((r) => ({
      userId: r.user_id,
      shopId: r.shop_id,
    }));

    const strategy = variant
      ? STRATEGIES[variant] ?? BASELINE
      : assignVariant(userId, process.env.RECS_EXPERIMENT ?? DEFAULT_EXPERIMENT);

    const ranked = strategy.recommend({
      prefs,
      shops,
      location: lat !== undefined && lng !== undefined ? { lat, lng } : undefined,
      interactionCount: Number(countRow?.n ?? 0),
      userShopIds: userShopRows.map((r) => r.shop_id),
      allInteractions,
    });

    res.json({
      variant: strategy.name,
      recommendations: ranked.map((r) => ({
        shop: r.shop,
        score: r.score,
        distanceMi: Number(r.distanceMi.toFixed(2)),
        reason: r.reason,
        confidence: r.confidence,
        contributions: r.contributions,
      })),
    });
  },
);
