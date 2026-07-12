import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

/**
 * Onboarding answers (AGENTS.md §5.1) — the cold-start input vector, plus
 * the drink preferences from the Figma coffee-prefs screen (strength, temp,
 * syrup, milk, roast). Drink fields are stored for future drink-level
 * matching; shop attrs don't encode them yet.
 */
const bodySchema = z.object({
  brewPref: z.enum(["espresso", "pour_over_filter", "milk_based", "matcha_tea", "cold_brew"]),
  primaryUse: z.enum(["focus_work", "social", "quick_grab"]),
  priceTolerance: z.enum(["$", "$$", "$$$"]),
  maxDistanceMi: z.number().positive().max(50).default(15),
  dietary: z.array(z.enum(["oat", "almond", "soy", "decaf"])).default([]),
  needsWifiOutlets: z.boolean().default(false),
  coffeeStrength: z.number().int().min(0).max(4).optional(),
  temp: z.enum(["iced", "hot"]).optional(),
  syrup: z.enum(["none", "vanilla", "caramel", "lavender"]).optional(),
  milk: z.enum(["regular", "almond", "soy", "oat"]).optional(),
  roast: z.enum(["light", "medium", "medium_dark", "dark"]).optional(),
});

export const preferencesRouter = Router();

preferencesRouter.put(
  "/",
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const p = req.body as z.infer<typeof bodySchema>;
    await query(
      `INSERT INTO user_preferences
         (user_id, brew_pref, primary_use, price_tolerance, max_distance_mi, dietary,
          needs_wifi_outlets, coffee_strength, temp, syrup, milk, roast, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, now())
       ON CONFLICT (user_id) DO UPDATE SET
         brew_pref = EXCLUDED.brew_pref,
         primary_use = EXCLUDED.primary_use,
         price_tolerance = EXCLUDED.price_tolerance,
         max_distance_mi = EXCLUDED.max_distance_mi,
         dietary = EXCLUDED.dietary,
         needs_wifi_outlets = EXCLUDED.needs_wifi_outlets,
         coffee_strength = EXCLUDED.coffee_strength,
         temp = EXCLUDED.temp,
         syrup = EXCLUDED.syrup,
         milk = EXCLUDED.milk,
         roast = EXCLUDED.roast,
         updated_at = now()`,
      [
        req.userId,
        p.brewPref,
        p.primaryUse,
        p.priceTolerance,
        p.maxDistanceMi,
        p.dietary,
        p.needsWifiOutlets,
        p.coffeeStrength ?? null,
        p.temp ?? null,
        p.syrup ?? null,
        p.milk ?? null,
        p.roast ?? null,
      ],
    );
    res.json({ ok: true });
  },
);
