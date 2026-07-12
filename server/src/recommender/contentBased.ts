/**
 * Content-based matching: cosine similarity between the user's preference
 * vector (from onboarding) and the shop's attribute vector (AGENTS.md §6.3).
 *
 * The user vector is built by mapping each onboarding answer onto weighted
 * seed-attribute tags (vocabulary below), plus price-tier dimensions.
 * The shop vector is 1 for each attr it carries + its price tier.
 */

import type { PriceTier, ShopFeatures, UserPrefs } from "./types";

type Weights = Record<string, number>;

/** Onboarding brew preference → seed attrs that signal it. */
const BREW_AFFINITY: Record<UserPrefs["brewPref"], Weights> = {
  espresso: { espresso_focus: 1, specialty: 0.5, roaster: 0.3 },
  pour_over_filter: { pour_over: 1, purist: 0.8, specialty: 0.6, roaster: 0.5 },
  milk_based: { signature: 0.8, cafe: 0.6, specialty: 0.4, bakery: 0.3 },
  matcha_tea: { matcha: 1, tea: 1, aesthetic: 0.3 },
  cold_brew: { specialty: 0.7, grab_and_go: 0.5, roaster: 0.4 },
};

/** Onboarding primary use → seed attrs that signal it. */
const USE_AFFINITY: Record<UserPrefs["primaryUse"], Weights> = {
  focus_work: {
    work_friendly: 1,
    wifi: 0.9,
    spacious: 0.6,
    upstairs_seating: 0.5,
    some_work: 0.5,
  },
  social: {
    cozy: 0.8,
    outdoor_patio: 0.7,
    outdoor_seating: 0.7,
    patio: 0.7,
    aesthetic: 0.6,
    spacious: 0.4,
    food: 0.4,
  },
  quick_grab: { grab_and_go: 1, tiny: 0.5, no_seating: 0.4, espresso_focus: 0.3 },
};

/** Dietary answers → seed attrs. */
const DIETARY_AFFINITY: Record<string, Weights> = {
  oat: { oat_milk: 1 },
  almond: {},
  soy: {},
  decaf: {},
};

const PRICE_TIERS: PriceTier[] = ["$", "$$", "$$$"];

function priceDim(tier: PriceTier): string {
  return `price_${tier}`;
}

function addWeights(into: Map<string, number>, w: Weights, scale = 1): void {
  for (const [key, value] of Object.entries(w)) {
    into.set(key, (into.get(key) ?? 0) + value * scale);
  }
}

/** Build the user's weighted feature vector from onboarding preferences. */
export function prefsToVector(prefs: UserPrefs): Map<string, number> {
  const v = new Map<string, number>();
  addWeights(v, BREW_AFFINITY[prefs.brewPref]);
  addWeights(v, USE_AFFINITY[prefs.primaryUse]);
  for (const diet of prefs.dietary) {
    const affinity = DIETARY_AFFINITY[diet];
    if (affinity) addWeights(v, affinity);
  }
  if (prefs.needsWifiOutlets) {
    addWeights(v, { wifi: 1, work_friendly: 0.8 });
  }
  // Price: full weight on the tolerated tier, half weight on cheaper tiers.
  const tolIdx = PRICE_TIERS.indexOf(prefs.priceTolerance);
  for (let i = 0; i <= tolIdx; i++) {
    const tier = PRICE_TIERS[i];
    if (tier !== undefined) {
      v.set(priceDim(tier), i === tolIdx ? 1 : 0.5);
    }
  }
  return v;
}

/** Shop vector: 1 per attr + 1 on its price-tier dimension. */
export function shopToVector(shop: ShopFeatures): Map<string, number> {
  const v = new Map<string, number>();
  for (const attr of shop.attrs) v.set(attr, 1);
  v.set(priceDim(shop.price), 1);
  return v;
}

export function cosineSimilarity(
  a: Map<string, number>,
  b: Map<string, number>,
): number {
  let dot = 0;
  for (const [key, av] of a) {
    const bv = b.get(key);
    if (bv !== undefined) dot += av * bv;
  }
  const magA = Math.sqrt([...a.values()].reduce((s, x) => s + x * x, 0));
  const magB = Math.sqrt([...b.values()].reduce((s, x) => s + x * x, 0));
  if (magA === 0 || magB === 0) return 0;
  return dot / (magA * magB);
}

/** content_sim(u, s) in [0, 1]. */
export function contentSimilarity(prefs: UserPrefs, shop: ShopFeatures): number {
  return cosineSimilarity(prefsToVector(prefs), shopToVector(shop));
}

/**
 * context_match(u, s) in [0, 1] (AGENTS.md §6.3): hard/soft context boosts.
 * - "needs wifi + outlets" → work-friendly/wifi shops
 * - dietary needs met (oat milk etc.)
 * - hours vs time-of-day: seed data has no hours yet, so that check
 *   contributes neutrally (0.5) when hours are absent rather than punishing.
 */
export function contextMatch(prefs: UserPrefs, shop: ShopFeatures): number {
  const signals: number[] = [];

  if (prefs.needsWifiOutlets) {
    const workFriendly =
      shop.attrs.includes("wifi") || shop.attrs.includes("work_friendly");
    signals.push(workFriendly ? 1 : 0);
  }

  const dietaryNeeds = prefs.dietary.filter((d) => d in DIETARY_AFFINITY);
  if (dietaryNeeds.length > 0) {
    const met = dietaryNeeds.filter((d) =>
      Object.keys(DIETARY_AFFINITY[d] ?? {}).some((attr) => shop.attrs.includes(attr)),
    ).length;
    // Unknown support isn't a hard fail — most shops carry oat milk unlisted.
    signals.push(0.5 + 0.5 * (met / dietaryNeeds.length));
  }

  // Hours: no data in seed → neutral.
  if (shop.hours != null) {
    // Placeholder for time-of-day check once hours data exists.
    signals.push(0.5);
  }

  if (signals.length === 0) return 0.5; // nothing to check → neutral
  return signals.reduce((s, x) => s + x, 0) / signals.length;
}

/**
 * The attrs that actually matched the user's vector, strongest first —
 * consumed by explain.ts to say WHY a shop surfaced.
 */
export function matchedAttrs(prefs: UserPrefs, shop: ShopFeatures): string[] {
  const userVec = prefsToVector(prefs);
  return shop.attrs
    .filter((attr) => (userVec.get(attr) ?? 0) > 0)
    .sort((x, y) => (userVec.get(y) ?? 0) - (userVec.get(x) ?? 0));
}
