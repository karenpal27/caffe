/**
 * Content-based matching: cosine similarity between the user's preference
 * vector (from onboarding) and the shop's attribute vector (AGENTS.md §6.3).
 *
 * The user vector is built by mapping each onboarding answer onto weighted
 * seed-attribute tags (vocabulary below), plus price-tier dimensions.
 * The shop vector is 1 for each attr it carries + its price tier.
 */

import { DRINK_OPTIONS, type BrewPref, type PriceTier, type RankableFactor, type ShopFeatures, type UserPrefs } from "./types";
import { DEFAULT_SIGMA_MI } from "./scoring";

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
/**
 * Seating (onboarding v3). The catalog tags outdoor seating directly; there is
 * no indoor tag, so "indoor" leans on roomy and cozy shops instead.
 */
const SEATING_AFFINITY: Record<NonNullable<UserPrefs["seatingPref"]>, Weights> = {
  outdoor: { outdoor_seating: 1, patio: 0.8 },
  indoor: { spacious: 0.7, cozy: 0.5, upstairs_seating: 0.4 },
  either: {},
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

/**
 * Optional ranking of what matters most (onboarding). The top-ranked factor
 * counts 1.6×, the bottom one 0.6×, evenly spaced in between; anything the
 * user didn't rank (or a user who skipped ranking) counts 1×.
 */
const RANK_TOP = 1.6;
const RANK_BOTTOM = 0.6;

export function factorWeight(prefs: UserPrefs, factor: RankableFactor): number {
  const ranking = prefs.factorRanking;
  if (!ranking || ranking.length === 0) return 1;
  const i = ranking.indexOf(factor);
  if (i === -1) return 1;
  if (ranking.length === 1) return RANK_TOP;
  return RANK_TOP - ((RANK_TOP - RANK_BOTTOM) * i) / (ranking.length - 1);
}

/** Distance decay σ: ranking distance higher makes nearby shops count more. */
export function distanceSigma(prefs: UserPrefs): number {
  return DEFAULT_SIGMA_MI / factorWeight(prefs, "distance");
}

/** The drinks to match: every pick, or none when the user chose all of them ("All"). */
export function drinkList(prefs: UserPrefs): BrewPref[] {
  const picks = prefs.brewPrefs && prefs.brewPrefs.length > 0 ? prefs.brewPrefs : [prefs.brewPref];
  const all = DRINK_OPTIONS.every((d) => picks.includes(d));
  return all ? [] : picks;
}

export type VectorGroup = RankableFactor | "dietary";

/**
 * The user's preference weights, split by the question they came from. The
 * full vector is their sum; explain.ts uses the split to say which answer a
 * matched feature came from.
 */
export function prefsGroups(prefs: UserPrefs): Map<VectorGroup, Map<string, number>> {
  const groups = new Map<VectorGroup, Map<string, number>>();
  const add = (g: VectorGroup, w: Weights, scale = 1) => {
    let m = groups.get(g);
    if (!m) groups.set(g, (m = new Map()));
    addWeights(m, w, scale);
  };

  // Several drinks share the drink weight; "All" adds nothing.
  const drinks = drinkList(prefs);
  for (const d of drinks) add("drink", BREW_AFFINITY[d], factorWeight(prefs, "drink") / drinks.length);

  add("purpose", USE_AFFINITY[prefs.primaryUse], factorWeight(prefs, "purpose"));
  for (const diet of prefs.dietary) {
    const affinity = DIETARY_AFFINITY[diet];
    if (affinity) add("dietary", affinity);
  }
  if (prefs.workNeed) {
    add("work", WORK_AFFINITY[prefs.workNeed], factorWeight(prefs, "work"));
  } else if (prefs.needsWifiOutlets) {
    add("work", { wifi: 1, work_friendly: 0.8 }, factorWeight(prefs, "work"));
  }
  if (prefs.noisePref) add("noise", NOISE_AFFINITY[prefs.noisePref], factorWeight(prefs, "noise"));
  if (prefs.foodPref) add("food", FOOD_AFFINITY[prefs.foodPref], factorWeight(prefs, "food"));
  if (prefs.sweetness) add("sweetness", SWEETNESS_AFFINITY[prefs.sweetness], factorWeight(prefs, "sweetness"));
  if (prefs.seatingPref) add("seating", SEATING_AFFINITY[prefs.seatingPref], factorWeight(prefs, "seating"));
  const parking = prefs.parkingNeed ?? (prefs.transport === "drive" ? "yes" : "no");
  if (parking === "yes") add("parking", DRIVE_AFFINITY, factorWeight(prefs, "parking"));
  else if (parking === "sometimes") add("parking", DRIVE_AFFINITY, 0.5 * factorWeight(prefs, "parking"));
  // Price: full weight on the tolerated tier, half weight on cheaper tiers.
  const tolIdx = PRICE_TIERS.indexOf(prefs.priceTolerance);
  const price: Weights = {};
  for (let i = 0; i <= tolIdx; i++) {
    const tier = PRICE_TIERS[i];
    if (tier !== undefined) price[priceDim(tier)] = i === tolIdx ? 1 : 0.5;
  }
  add("price", price, factorWeight(prefs, "price"));
  return groups;
}

/** Build the user's weighted feature vector from onboarding preferences. */
export function prefsToVector(prefs: UserPrefs): Map<string, number> {
  const v = new Map<string, number>();
  for (const g of prefsGroups(prefs).values()) {
    for (const [k, w] of g) v.set(k, (v.get(k) ?? 0) + w);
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

/** A shop feature that matched the user's answers, and which answer it came from. */
export interface MatchedAttr {
  attr: string;
  group: VectorGroup;
  /** User weight × how rare the feature is in the catalog (for ordering). */
  strength: number;
  /** Weight from the single answer it is credited to (weak links < 0.4 aren't shown). */
  weight: number;
}

/** How many shops in the catalog carry each attr (for "what stands out"). */
export function tagFrequency(shops: readonly ShopFeatures[]): Map<string, number> {
  const f = new Map<string, number>();
  for (const s of shops) for (const a of new Set(s.attrs)) f.set(a, (f.get(a) ?? 0) + 1);
  return f;
}

/** 1 for a feature every shop has, rising for rarer ones (smoothed IDF). */
export function rarity(attr: string, freq: ReadonlyMap<string, number>, shopCount: number): number {
  return 1 + Math.log((shopCount + 1) / ((freq.get(attr) ?? 0) + 1));
}

/**
 * The attrs that actually matched the user's answers, strongest first —
 * consumed by explain.ts to say WHY a shop surfaced. Strength is the weight
 * from the answer it's credited to (which includes the user's ranking) times
 * rarity, so a feature most shops share (wifi) stops leading every card.
 */
export function matchedAttrs(
  prefs: UserPrefs,
  shop: ShopFeatures,
  freq?: ReadonlyMap<string, number>,
  shopCount = 0,
): MatchedAttr[] {
  const groups = prefsGroups(prefs);
  const out: MatchedAttr[] = [];
  for (const attr of new Set(shop.attrs)) {
    let best: { group: VectorGroup; w: number } | null = null;
    for (const [group, weights] of groups) {
      const w = weights.get(attr) ?? 0;
      if (w > 0 && (!best || w > best.w)) best = { group, w };
    }
    if (!best) continue;
    // Credited to one answer only, so a feature several answers point at
    // (work-friendly: study + wifi + quiet) doesn't crowd out everything else.
    const r = freq && shopCount > 0 ? rarity(attr, freq, shopCount) : 1;
    out.push({ attr, group: best.group, strength: best.w * r, weight: best.w });
  }
  return out.sort((x, y) => y.strength - x.strength || x.attr.localeCompare(y.attr));
}
