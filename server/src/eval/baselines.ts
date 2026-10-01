/**
 * Reference strategies for the evaluation harness only — never registered in
 * STRATEGIES, never served to users. Every evaluation reports these next to the
 * real model: if "most popular" wins, that is a finding, not a bug.
 *
 * Both apply the SAME max-distance hard filter as the recommender, so a
 * comparison measures ranking skill, not whether a baseline may suggest a shop
 * 40 miles away.
 */

import { distanceGate, haversineMiles, OXY_FALLBACK } from "../recommender/scoring";
import type { Strategy } from "../recommender/strategies";
import type { Contributions, RecommendInput, ScoredShop, ShopFeatures } from "../recommender/types";

const ZERO: Contributions = { content: 0, collab: 0, quality: 0, context: 0, distanceGate: 0 };

function inRange(input: RecommendInput): { shop: ShopFeatures; distanceMi: number }[] {
  const center = input.location ?? OXY_FALLBACK;
  return input.shops
    .map((shop) => ({ shop, distanceMi: haversineMiles(center, { lat: shop.lat, lng: shop.lng }) }))
    .filter((x) => distanceGate(x.distanceMi, input.prefs.maxDistanceMi) > 0);
}

function scored(shop: ShopFeatures, distanceMi: number, score: number, reason: string): ScoredShop {
  return { shop, score, distanceMi, reason, confidence: "getting_to_know_you", contributions: ZERO };
}

/** mulberry32: tiny seeded PRNG so "random" is reproducible run to run. */
function prng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  return h >>> 0;
}

/** Uniformly random order of in-range shops. The floor every method must beat. */
export function randomStrategy(seed: number): Strategy {
  return {
    name: "random",
    description: "Seeded random order of shops within the user's radius (evaluation floor).",
    recommend(input) {
      // Per-user stream: same user + same seed → same order, different users differ.
      const key = `${seed}|${input.prefs.brewPref}|${input.location?.lat ?? ""},${input.location?.lng ?? ""}|${input.userShopIds.join(",")}`;
      const rand = prng(hashString(key));
      return inRange(input)
        .map((x) => scored(x.shop, x.distanceMi, rand(), "Random baseline (evaluation only)."))
        .sort((a, b) => b.score - a.score);
    },
  };
}

/**
 * Most interactions in the training data first; ties (including the zero-data
 * case) broken by public review count, then by id so the order is stable.
 * Same list for every user in range — the classic non-personalized baseline.
 */
export const popularityStrategy: Strategy = {
  name: "popular",
  description: "Most-interacted shops first, then most-reviewed (non-personalized baseline).",
  recommend(input) {
    const counts = new Map<string, number>();
    for (const it of input.allInteractions) counts.set(it.shopId, (counts.get(it.shopId) ?? 0) + 1);
    return inRange(input)
      .sort(
        (a, b) =>
          (counts.get(b.shop.id) ?? 0) - (counts.get(a.shop.id) ?? 0) ||
          b.shop.ratingCount - a.shop.ratingCount ||
          a.shop.id.localeCompare(b.shop.id),
      )
      .map((x, i, arr) => scored(x.shop, x.distanceMi, arr.length - i, "Popularity baseline (evaluation only)."));
  },
};
