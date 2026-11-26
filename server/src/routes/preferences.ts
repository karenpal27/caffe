import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { normalizeBrewPref, prefsFromRow, PREFS_COLUMNS, type PrefsRow } from "../recommender/prefs";
import { RANKABLE_FACTORS } from "../recommender/types";

/**
 * Onboarding v2 answers (editable in Settings) — the cold-start input vector.
 * Every answer maps to a shop attribute the catalog actually carries; questions
 * with no matching shop data (roast, syrup, hot/iced, strength) were dropped.
 * The v1 drink fields are still accepted and stored so older app builds keep
 * working, but the recommender does not read them.
 */
const v2Brew = ["espresso", "pour_over_filter", "milk_based", "matcha", "tea", "non_caffeinated"] as const;
const bodySchema = z.object({
  // v1 values are accepted from older app builds and mapped (matcha_tea → matcha, cold_brew → espresso).
  brewPref: z.enum([...v2Brew, "matcha_tea", "cold_brew"]),
  /** Multi-select (onboarding v3). All six = "All". brewPref must be one of them. */
  brewPrefs: z.array(z.enum(v2Brew)).min(1).max(6).optional(),
  /** Optional "what matters most" ordering, most important first, no repeats. */
  factorRanking: z
    .array(z.enum(RANKABLE_FACTORS))
    .max(RANKABLE_FACTORS.length)
    .refine((a) => new Set(a).size === a.length, "factorRanking has repeats")
    .optional(),
  primaryUse: z.enum(["focus_work", "social", "quick_grab"]),
  priceTolerance: z.enum(["$", "$$", "$$$"]),
  maxDistanceMi: z.number().positive().max(50).default(15),
  dietary: z.array(z.enum(["oat", "almond", "soy", "decaf"])).default([]),
  needsWifiOutlets: z.boolean().default(false),
  noisePref: z.enum(["quiet", "some_buzz", "lively", "any"]).optional(),
  workNeed: z.enum(["none", "wifi", "wifi_outlets"]).optional(),
  transport: z.enum(["walk", "bike", "drive", "transit"]).optional(),
  foodPref: z.enum(["coffee_only", "pastries", "meal", "any"]).optional(),
  sweetness: z.enum(["not_sweet", "a_little", "sweet"]).optional(),
  showVisited: z.boolean().default(true),
  parkingNeed: z.enum(["yes", "sometimes", "no"]).optional(),
  seatingPref: z.enum(["indoor", "outdoor", "either"]).optional(),
  // v1 drink fields (legacy)
  coffeeStrength: z.number().int().min(0).max(4).optional(),
  temp: z.enum(["iced", "hot"]).optional(),
  syrup: z.enum(["none", "vanilla", "caramel", "lavender"]).optional(),
  milk: z.enum(["regular", "almond", "soy", "oat"]).optional(),
  roast: z.enum(["light", "medium", "medium_dark", "dark"]).optional(),
});

export const preferencesRouter = Router();

/** Saved preferences, for the Settings screen and the "Recommend me" defaults. */
preferencesRouter.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const [row] = await query<PrefsRow>(
    `SELECT ${PREFS_COLUMNS} FROM user_preferences WHERE user_id = $1`,
    [req.userId],
  );
  if (!row) {
    res.status(404).json({ error: "onboarding_required" });
    return;
  }
  res.json({ preferences: prefsFromRow(row) });
});

preferencesRouter.put(
  "/",
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const p = req.body as z.infer<typeof bodySchema>;
    // workNeed wins over the v1 boolean when both are sent.
    const workNeed = p.workNeed ?? (p.needsWifiOutlets ? "wifi_outlets" : "none");
    await query(
      `INSERT INTO user_preferences
         (user_id, brew_pref, primary_use, price_tolerance, max_distance_mi, dietary,
          needs_wifi_outlets, noise_pref, work_need, transport, food_pref, sweetness, show_visited,
          coffee_strength, temp, syrup, milk, roast, parking_need, brew_prefs, factor_ranking, seating_pref, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, now())
       ON CONFLICT (user_id) DO UPDATE SET
         brew_pref = EXCLUDED.brew_pref,
         primary_use = EXCLUDED.primary_use,
         price_tolerance = EXCLUDED.price_tolerance,
         max_distance_mi = EXCLUDED.max_distance_mi,
         dietary = EXCLUDED.dietary,
         needs_wifi_outlets = EXCLUDED.needs_wifi_outlets,
         noise_pref = EXCLUDED.noise_pref,
         work_need = EXCLUDED.work_need,
         transport = EXCLUDED.transport,
         food_pref = EXCLUDED.food_pref,
         sweetness = EXCLUDED.sweetness,
         show_visited = EXCLUDED.show_visited,
         coffee_strength = EXCLUDED.coffee_strength,
         temp = EXCLUDED.temp,
         syrup = EXCLUDED.syrup,
         milk = EXCLUDED.milk,
         roast = EXCLUDED.roast,
         parking_need = EXCLUDED.parking_need,
         brew_prefs = EXCLUDED.brew_prefs,
         factor_ranking = EXCLUDED.factor_ranking,
         seating_pref = EXCLUDED.seating_pref,
         updated_at = now()`,
      [
        req.userId,
        normalizeBrewPref(p.brewPref),
        p.primaryUse,
        p.priceTolerance,
        p.maxDistanceMi,
        p.dietary,
        workNeed !== "none",
        p.noisePref ?? null,
        workNeed,
        p.transport ?? null,
        p.foodPref ?? null,
        p.sweetness ?? null,
        p.showVisited,
        p.coffeeStrength ?? null,
        p.temp ?? null,
        p.syrup ?? null,
        p.milk ?? null,
        p.roast ?? null,
        p.parkingNeed ?? (p.transport === "drive" ? "yes" : null),
        // Older app builds send no brewPrefs: store just their single pick.
        p.brewPrefs ? [...new Set(p.brewPrefs)] : [normalizeBrewPref(p.brewPref)],
        p.factorRanking && p.factorRanking.length > 0 ? p.factorRanking : null,
        p.seatingPref ?? null,
      ],
    );
    res.json({ ok: true });
  },
);
