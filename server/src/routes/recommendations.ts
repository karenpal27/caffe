import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import {
  assignVariant,
  BASELINE,
  DEFAULT_EXPERIMENT,
  STRATEGIES,
} from "../recommender/strategies";
import { liveTrustStrategy, TEST_ARMS } from "../recommender/liveTrust";
import { applyOneTime, prefsFromRow, PREFS_COLUMNS, type PrefsRow } from "../recommender/prefs";
import type { InteractionRecord, ShopFeatures } from "../recommender/types";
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
export const oneTimeSchema = z
  .object({
    primaryUse: z.enum(["focus_work", "social", "quick_grab"]).optional(),
    maxDistanceMi: z.number().positive().max(50).optional(),
    noisePref: z.enum(["quiet", "some_buzz", "lively", "any"]).optional(),
    driving: z.boolean().optional(),
    workNeed: z.enum(["none", "wifi", "wifi_outlets"]).optional(),
  })
  .strict();

const bodySchema = z.object({
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  /** Explicit strategy override for testing; normal traffic is bucketed
   * by the RECS_EXPERIMENT env split. */
  variant: z
    .enum([...new Set([...Object.keys(STRATEGIES), ...TEST_ARMS])] as [string, ...string[]])
    .optional(),
  /** "Recommend me" answers for this request only — never saved to user_preferences. */
  oneTime: oneTimeSchema.optional(),
});

export const recommendationsRouter = Router();

recommendationsRouter.post(
  "/",
  recommendationsLimiter,
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const userId = req.userId as string;
    const { lat, lng, variant, oneTime } = req.body as z.infer<typeof bodySchema>;

    const [prefsRow] = await query<PrefsRow>(
      `SELECT ${PREFS_COLUMNS} FROM user_preferences WHERE user_id = $1`,
      [userId],
    );
    if (!prefsRow) {
      res.status(409).json({ error: "onboarding_required" });
      return;
    }
    // Saved preferences, with this trip's "Recommend me" answers on top (not persisted).
    const prefs = applyOneTime(prefsFromRow(prefsRow), oneTime);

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

    // Shops the user doesn't like (marked "I don't really like this place" or
    // rated under 5/10) are never recommended, even with "places I've been"
    // turned on. Settings → "Shops you didn't like" can take one off the list.
    const dislikedRows = await query<{ shop_id: string }>(
      "SELECT shop_id FROM shop_dislikes WHERE user_id = $1",
      [userId],
    );
    for (const r of dislikedRows) dismissed.add(r.shop_id);

    // "Only new places": hide shops the user has already been to (reviewed).
    if (prefs.showVisited === false) {
      const visitedRows = await query<{ shop_id: string }>(
        "SELECT DISTINCT shop_id FROM reviews WHERE user_id = $1",
        [userId],
      );
      for (const r of visitedRows) dismissed.add(r.shop_id);
    }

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
    // A shop someone said they don't like doesn't count as one they liked.
    const allRows = await query<{ user_id: string; shop_id: string }>(
      `SELECT i.user_id, i.shop_id FROM interactions i
       WHERE NOT EXISTS (
         SELECT 1 FROM shop_dislikes x WHERE x.user_id = i.user_id AND x.shop_id = i.shop_id
       )`,
    );
    const allInteractions: InteractionRecord[] = allRows.map((r) => ({
      userId: r.user_id,
      shopId: r.shop_id,
    }));

    let strategy = variant
      ? STRATEGIES[variant] ?? BASELINE
      : assignVariant(userId, process.env.RECS_EXPERIMENT ?? DEFAULT_EXPERIMENT);

    // User-testing arms (picked in the app's testing panel): CosRA / TECosRA
    // (and D, TECosRA with taste explanations) need the whole user–shop
    // graph plus everyone's onboarding answers.
    if (variant === "cosra" || variant === "tecosra" || variant === "tecosra_explained") {
      const positiveRows = await query<{ user_id: string; shop_id: string }>(
        `SELECT i.user_id, i.shop_id FROM interactions i
         WHERE i.type IN ('tap', 'save', 'review')
           AND NOT EXISTS (
             SELECT 1 FROM shop_dislikes x WHERE x.user_id = i.user_id AND x.shop_id = i.shop_id
           )`,
      );
      const userRows = await query<PrefsRow & { user_id: string }>(
        `SELECT user_id, ${PREFS_COLUMNS} FROM user_preferences`,
      );
      strategy = liveTrustStrategy(variant, {
        userId,
        // The requester is scored with this request's prefs (including any one-time answers).
        users: userRows.map((r) => ({
          id: r.user_id,
          prefs: r.user_id === userId ? prefs : prefsFromRow(r),
        })),
        positives: positiveRows.map((r) => ({ userId: r.user_id, shopId: r.shop_id })),
      });
    }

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
      oneTime: oneTime ?? null,
      recommendations: ranked.map((r) => ({
        shop: r.shop,
        score: r.score,
        distanceMi: Number(r.distanceMi.toFixed(2)),
        reason: r.reason,
        confidence: r.confidence,
        contributions: r.contributions,
        ...(r.details ? { details: r.details } : {}),
      })),
    });
  },
);
