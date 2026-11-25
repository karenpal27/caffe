/**
 * Orchestrates the blend (AGENTS.md §6.2) and returns the ranked, explained
 * list. Pure: callers fetch data and pass it in.
 */

import { buildItemSimilarity, collabScore } from "./collaborative";
import { contentSimilarity, contextMatch, distanceSigma, matchedAttrs, tagFrequency } from "./contentBased";
import { buildReason, confidenceFor, detailsFor, isWeakerMatch } from "./explain";
import {
  alpha,
  bayesianRating,
  blendedScore,
  distanceGate,
  haversineMiles,
  normalizeRating,
  OXY_FALLBACK,
} from "./scoring";
import type { Contributions, RecommendInput, ScoredShop } from "./types";

export { OXY_FALLBACK };
export * from "./types";

export function recommend(input: RecommendInput): ScoredShop[] {
  const { prefs, shops, interactionCount, userShopIds, allInteractions } = input;
  const center = input.location ?? OXY_FALLBACK;

  const a = alpha(interactionCount);
  const model = buildItemSimilarity(allInteractions);

  // C must be the COUNT-WEIGHTED global mean (Σ v·R / Σ v), not the mean of
  // shop averages. Unweighted, the seed's C (≈4.67) exceeds 4.6 and the prior
  // would fail its own spec case: Klatch (5.0★, n=2) shrunk to ≈C would still
  // outrank Found (4.6★, n=339). Weighted (≈4.56) it correctly does not.
  const totalVotes = shops.reduce((s, shop) => s + shop.ratingCount, 0);
  const globalMean =
    totalVotes === 0
      ? 0
      : shops.reduce((s, shop) => s + shop.rating * shop.ratingCount, 0) / totalVotes;

  const scored: ScoredShop[] = [];
  const freq = tagFrequency(shops);
  const reasonCtx = { prefs, freq, shopCount: shops.length };
  const sigma = distanceSigma(prefs);

  for (const shop of shops) {
    const distanceMi = haversineMiles(center, { lat: shop.lat, lng: shop.lng });
    const gate = distanceGate(distanceMi, prefs.maxDistanceMi, sigma);
    if (gate === 0) continue; // hard filter beyond max radius

    const contributions: Contributions = {
      content: contentSimilarity(prefs, shop),
      collab: collabScore(userShopIds, shop.id, model),
      quality: normalizeRating(bayesianRating(shop.ratingCount, shop.rating, globalMean)),
      context: contextMatch(prefs, shop),
      distanceGate: gate,
    };

    const score = blendedScore(contributions, a);

    scored.push({
      shop,
      score,
      distanceMi,
      reason: "", // written below, in feed order

      confidence: "getting_to_know_you", // set below, once every match is known
      contributions,
    });
  }

  scored.sort((x, y) => y.score - x.score);
  // How well each shop matches this user (taste early on, similar users later),
  // compared with their best match: clearly weaker picks get one level less.
  const matchOf = (c: Contributions) => (1 - a) * c.content + a * c.collab;
  const best = Math.max(0, ...scored.map((s) => matchOf(s.contributions)));
  for (const s of scored) s.confidence = confidenceFor(a, isWeakerMatch(matchOf(s.contributions), best));
  // Reasons are written top to bottom so each card can avoid repeating the
  // lead of the cards just above it (explain.ts pickShown).
  for (const s of scored) {
    const matched = matchedAttrs(prefs, s.shop, freq, shops.length);
    s.reason = buildReason(s.shop, s.contributions, s.distanceMi, matched, reasonCtx);
    s.details = detailsFor(s.shop, matched, reasonCtx);
  }
  return scored;
}
