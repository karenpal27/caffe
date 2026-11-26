/**
 * CosRA and TECosRA as LIVE user-testing arms.
 *
 * The evaluation wrappers in eval/trustStrategies.ts score the same way but say
 * "(evaluation only)" on every card and carry no explanation. For a participant
 * in a user test every card still needs an honest, readable reason
 * (AGENTS.md §2), so this module re-states Eq. 5 with reasons attached:
 *
 *     score = f'_iα + λ · (1/|T_i|) Σ_{j ∈ T_i} f'_jα
 *
 * f' is CosRA diffusion over the user–shop graph built from positive
 * interactions (tap, save, review). T_i is the derived trust set from
 * deriveTrust() — onboarding agreement + visit overlap (decision D4, no
 * social graph). λ = 0 is plain CosRA.
 *
 * Cold data: when nobody (including the trusted users) has interacted with a
 * shop its score is 0. CosRA has no opinion about those shops, so they are
 * ordered by distance (nearest first) and the reason says exactly that. With
 * an empty interactions table, BOTH arms therefore degrade to "nearest first"
 * — that is the algorithm's real cold behaviour, not a bug.
 *
 * Pure — no DB or network imports. The route fetches users and interactions.
 */

import { deriveTrust, type TrustUser } from "../eval/trustStrategies";
import { buildCosra, diffuse } from "./cosra";
import { matchedAttrs, tagFrequency } from "./contentBased";
import { buildReason, confidenceFor, detailsFor, fitSuffix, isWeakerMatch } from "./explain";
import { alpha, distanceGate, haversineMiles, OXY_FALLBACK } from "./scoring";
import type { Strategy } from "./strategies";
import type { InteractionRecord, RecommendInput, ScoredShop } from "./types";

/** λ for the live TECosRA arm. The simulation is flat across 0.25–1, so the middle value. */
export const LIVE_TECOSRA_LAMBDA = 0.5;

export interface LiveTrustContext {
  /** The requesting user. Their entry in `users` should carry the prefs used for this request. */
  userId: string;
  /** Everyone with saved preferences (for derived trust). */
  users: readonly TrustUser[];
  /** Positive interactions only (tap / save / review), all users. */
  positives: readonly InteractionRecord[];
}

function miles(d: number): string {
  return d < 0.1 ? "right nearby" : `${d.toFixed(1)} mi away`;
}

/**
 * Live arms:
 *  - cosra: CosRA ranking, graph explanation.
 *  - tecosra: TECosRA ranking, graph explanation.
 *  - tecosra_explained (test D): TECosRA's exact ranking, but explained the
 *    way the Hybrid (A) explains: the user's answers first, what the shop
 *    stands out for, then one honest line on what actually ranked it. Lets
 *    the study separate the effect of the explanation from the ranking.
 */
export type LiveTrustArm = "cosra" | "tecosra" | "tecosra_explained";

/** The one-line, truthful source of a graph ranking (test D). */
function rankedByLine(ownPart: number, trustPart: number): string {
  if (trustPart > 0) return "Ranked by visits from people with taste like yours.";
  if (ownPart > 0) return "Ranked by visits from people who went where you've been.";
  return "Ranked by distance: not enough visits yet to do more.";
}

export function liveTrustStrategy(name: LiveTrustArm, ctx: LiveTrustContext): Strategy {
  const lambda = name === "cosra" ? 0 : LIVE_TECOSRA_LAMBDA;
  const tasteExplained = name === "tecosra_explained";
  return {
    name,
    description:
      name === "cosra"
        ? "CosRA resource diffusion over Caffe interactions (live test arm)."
        : tasteExplained
          ? `TECosRA ranking (λ = ${lambda}) with Hybrid-style taste explanations (live test arm D).`
          : `TECosRA, derived trust, static λ = ${lambda} (live test arm).`,
    recommend(input: RecommendInput): ScoredShop[] {
      const model = buildCosra(ctx.positives.map((i) => ({ userId: i.userId, itemId: i.shopId })));
      const own = diffuse(model, ctx.userId);

      const trusted =
        lambda === 0 ? [] : (deriveTrust(ctx.users, ctx.positives).get(ctx.userId) ?? []);
      const pool = new Map<string, number>();
      for (const other of trusted) {
        for (const [item, v] of diffuse(model, other)) pool.set(item, (pool.get(item) ?? 0) + v);
      }

      const center = input.location ?? OXY_FALLBACK;
      const a = alpha(input.interactionCount);
      const out: ScoredShop[] = [];
      let maxScore = 0;

      const reasonCtx = { prefs: input.prefs, freq: tagFrequency(input.shops), shopCount: input.shops.length };
      // For test D: which graph signal actually ranked each shop.
      const parts = new Map<string, { own: number; trust: number }>();

      for (const shop of input.shops) {
        const distanceMi = haversineMiles(center, { lat: shop.lat, lng: shop.lng });
        const gate = distanceGate(distanceMi, input.prefs.maxDistanceMi);
        if (gate === 0) continue;

        const ownPart = own.get(shop.id) ?? 0;
        const trustPart = trusted.length === 0 ? 0 : (pool.get(shop.id) ?? 0) / trusted.length;
        const score = ownPart + lambda * trustPart;
        maxScore = Math.max(maxScore, score);
        parts.set(shop.id, { own: ownPart, trust: trustPart });

        let reason: string;
        if (ownPart > 0 && trustPart > 0) {
          reason = `Liked by people with taste like yours, and close to places you've picked before · ${miles(distanceMi)}.`;
        } else if (ownPart > 0) {
          reason = `People who went where you've been also went here · ${miles(distanceMi)}.`;
        } else if (trustPart > 0) {
          reason = `Caffe users with taste like yours have been here · ${miles(distanceMi)}.`;
        } else {
          reason = `Close by — not enough visit history yet to personalize this one · ${miles(distanceMi)}.`;
        }

        out.push({
          shop,
          score,
          distanceMi,
          reason,
          confidence: "getting_to_know_you", // set below, compared with the best-scored shop

          // Only the graph signal exists here; reported in the collab slot so the
          // detail screen's breakdown stays truthful.
          contributions: { content: 0, collab: score, quality: 0, context: 0, distanceGate: gate },
        });
      }

      if (maxScore > 0) for (const s of out) s.contributions.collab = s.score / maxScore;

      // Highest diffusion first; shops CosRA can't score fall back to nearest first.
      out.sort((a, b) => b.score - a.score || a.distanceMi - b.distanceMi);
      // Confidence: shops the graph can't score stay "getting to know you";
      // the rest are compared with the best-scored shop.
      for (const s of out) {
        if (s.score > 0) s.confidence = confidenceFor(a, isWeakerMatch(s.score, maxScore));
      }
      // What fits the user's answers, written in feed order (varies the lead).
      for (const s of out) {
        const matched = matchedAttrs(input.prefs, s.shop, reasonCtx.freq, reasonCtx.shopCount);
        if (tasteExplained) {
          const p = parts.get(s.shop.id) ?? { own: 0, trust: 0 };
          s.reason = `${buildReason(s.shop, s.contributions, s.distanceMi, matched, reasonCtx)} ${rankedByLine(p.own, p.trust)}`;
        } else {
          s.reason += fitSuffix(s.shop, reasonCtx);
        }
        s.details = detailsFor(s.shop, matched, reasonCtx);
      }
      return out;
    },
  };
}

/** Variants a facilitator can pick in the app's testing panel. */
export const TEST_ARMS = ["baseline", "cosra", "tecosra", "tecosra_explained"] as const;
