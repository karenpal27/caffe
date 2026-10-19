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
  matcha: { matcha: 1, aesthetic: 0.3 },
  tea: { tea: 1 },
  non_caffeinated: { non_caffeinated: 1, cafe: 0.3, food: 0.2 },
  // v1 answers (older rows, synthetic users)
  matcha_tea: { matcha: 1, tea: 1, aesthetic: 0.3 },
  cold_brew: { cold_brew: 1, specialty: 0.7, grab_and_go: 0.5, roaster: 0.4 },
};

/** Onboarding v2 answers → shop attrs (written by seeds/catalog.ts). "any" adds nothing. */
const NOISE_AFFINITY: Record<NonNullable<UserPrefs["noisePref"]>, Weights> = {
  quiet: { noise_quiet: 1, work_friendly: 0.3 },
  some_buzz: { noise_moderate: 1 },
  lively: { noise_lively: 1, aesthetic: 0.2 },
  any: {},
};
const WORK_AFFINITY: Record<NonNullable<UserPrefs["workNeed"]>, Weights> = {
  none: {},
  wifi: { wifi: 1, work_friendly: 0.6 },
  wifi_outlets: { wifi: 1, work_friendly: 0.8, spacious: 0.3 },
};
const FOOD_AFFINITY: Record<NonNullable<UserPrefs["foodPref"]>, Weights> = {
  coffee_only: {},
  pastries: { pastries: 1, bakery: 0.6 },
  meal: { full_menu: 1, food: 0.6, cafe: 0.5 },
  any: {},
};
const SWEETNESS_AFFINITY: Record<NonNullable<UserPrefs["sweetness"]>, Weights> = {
  not_sweet: { specialty: 0.3, purist: 0.5 },
  a_little: { signature: 0.4 },
  sweet: { signature: 1 },
};
/** Parking only counts for people who need it ("sometimes" = half weight). */
const DRIVE_AFFINITY: Weights = { parking_lot: 1, parking_street: 0.4 };

function scaleWeights(w: Weights, k: number): Weights {
  return Object.fromEntries(Object.entries(w).map(([key, val]) => [key, val * k]));
}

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
  if (prefs.workNeed) {
    addWeights(v, WORK_AFFINITY[prefs.workNeed]);
  } else if (prefs.needsWifiOutlets) {
    addWeights(v, { wifi: 1, work_friendly: 0.8 });
  }
  if (prefs.noisePref) addWeights(v, NOISE_AFFINITY[prefs.noisePref]);
  if (prefs.foodPref) addWeights(v, FOOD_AFFINITY[prefs.foodPref]);
  if (prefs.sweetness) addWeights(v, SWEETNESS_AFFINITY[prefs.sweetness]);
  const parking = prefs.parkingNeed ?? (prefs.transport === "drive" ? "yes" : "no");
  if (parking === "yes") addWeights(v, DRIVE_AFFINITY);
  else if (parking === "sometimes") addWeights(v, scaleWeights(DRIVE_AFFINITY, 0.5));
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

  if (prefs.workNeed ? prefs.workNeed !== "none" : prefs.needsWifiOutlets) {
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
