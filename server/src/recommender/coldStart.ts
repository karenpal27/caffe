/**
 * The quickstart (zero-history) path — AGENTS.md §6.1.
 *
 * A brand-new user has interactionCount = 0, so α = 0 and the blend reduces
 * to content-based similarity + Bayesian quality prior + distance decay:
 * exactly the cold-start ranking. This wrapper exists so the route for a
 * fresh user reads as intent, and so tests can target the path explicitly.
 */

import { recommend } from "./index";
import type { LatLng, ScoredShop, ShopFeatures, UserPrefs } from "./types";

export function rankColdStart(
  prefs: UserPrefs,
  shops: ShopFeatures[],
  location?: LatLng,
): ScoredShop[] {
  return recommend({
    prefs,
    shops,
    location,
    interactionCount: 0,
    userShopIds: [],
    allInteractions: [],
  });
}
