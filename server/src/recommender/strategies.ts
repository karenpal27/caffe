/**
 * Pluggable recommendation strategies for user testing.
 *
 * "baseline" is the AGENTS.md §6 formula and stays the default. Experimental
 * variants wrap it; they may re-rank but must keep reasons truthful — if a
 * variant boosts a shop for a reason outside the §6 contributions, it must
 * say so in the reason text (§2: every recommendation carries an honest
 * explanation).
 *
 * Assignment is a deterministic hash of userId → percentile bucket, split by
 * the RECS_EXPERIMENT env ("baseline:90,explore:10"). Deterministic buckets
 * mean a user always sees the same variant (no flip-flopping feeds) and the
 * assignment is reproducible from the userId alone — no assignment table
 * needed until real experiments demand one (DDIA: derive, don't store, what
 * a pure function of existing data can recompute).
 */

import { recommend } from "./index";
import type { RecommendInput, ScoredShop } from "./types";

export interface Strategy {
  name: string;
  description: string;
  recommend(input: RecommendInput): ScoredShop[];
}

/** Small additive bonus for shops the user hasn't touched that few others
 * have either — surfaces cold shops so the CF signal gets training data. */
const EXPLORE_BETA = 0.06;

const explore: Strategy = {
  name: "explore",
  description:
    "Baseline + a small novelty bonus for shops with little interaction history (exploration/exploitation trade-off).",
  recommend(input) {
    const globalCounts = new Map<string, number>();
    for (const it of input.allInteractions) {
      globalCounts.set(it.shopId, (globalCounts.get(it.shopId) ?? 0) + 1);
    }
    const owned = new Set(input.userShopIds);
    const ranked = recommend(input).map((s) => {
      const isNovel = !owned.has(s.shop.id) && (globalCounts.get(s.shop.id) ?? 0) < 3;
      if (!isNovel) return s;
      return {
        ...s,
        score: s.score + EXPLORE_BETA * s.contributions.distanceGate,
        reason: `${s.reason} Something new to try — few Caffe folks have been yet.`,
      };
    });
    return ranked.sort((x, y) => y.score - x.score);
  },
};

export const BASELINE: Strategy = {
  name: "baseline",
  description:
    "The AGENTS.md §6 blend — content → collaborative handoff, Bayesian quality, distance decay.",
  recommend,
};

export const STRATEGIES: Record<string, Strategy> = {
  baseline: BASELINE,
  explore,
};

export const DEFAULT_EXPERIMENT = "baseline:100";

/** FNV-1a over the userId — stable across processes, no crypto needed. */
function bucketOf(userId: string): number {
  let hash = 0x811c9dc5;
  for (const ch of userId) {
    hash ^= ch.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) % 100;
}

/**
 * Parses "name:weight,name:weight" and assigns the user's bucket to a
 * variant. Unknown names or weights that don't sum to 100 fall back to
 * baseline (fail-safe, never fail-closed on the feed).
 */
export function assignVariant(userId: string, experiment: string): Strategy {
  const splits: { strategy: Strategy; weight: number }[] = [];
  for (const part of experiment.split(",")) {
    const [name, weightRaw] = part.split(":");
    const strategy = STRATEGIES[name?.trim() ?? ""];
    const weight = Number(weightRaw);
    if (!strategy || !Number.isFinite(weight) || weight < 0) {
      return BASELINE;
    }
    splits.push({ strategy, weight });
  }
  if (splits.reduce((s, x) => s + x.weight, 0) !== 100) return BASELINE;

  const bucket = bucketOf(userId);
  let cumulative = 0;
  for (const { strategy, weight } of splits) {
    cumulative += weight;
    if (bucket < cumulative) return strategy;
  }
  return BASELINE;
}
