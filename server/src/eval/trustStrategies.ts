/**
 * CosRA and TECosRA wrapped as evaluation strategies, plus the derived trust
 * graph they need. EVALUATION ONLY — never registered in STRATEGIES, never served.
 *
 * Why a wrapper and not cosra.ts's `tecosra()` per user: `tecosra()` rebuilds the
 * model and re-diffuses every trusted user on every call. Inside the harness the
 * global interaction log is identical for every user of one `evaluate()` run, so
 * the model, the trust graph and each user's diffusion are built once and reused.
 * The score is the same Eq. 5, f_iα = f'_iα + λ · (1/k_i) Σ_{j∈trusted(i)} f'_jα;
 * tests/eval/trustStrategies.test.ts checks it against `tecosra()` exactly.
 *
 * Derived trust (decision D4: Caffe has no social graph). User i trusts the
 * TRUST_K users most similar to them, where similarity is
 *   0.5 · onboarding agreement (share of shared onboarding answers that match:
 *         brew, use, price, wifi need, plus noise, food, sweetness, transport when given)
 * + 0.5 · Jaccard overlap of the shops they have visited in training.
 * The onboarding half is what lets a brand-new user (no visits) have trust edges.
 * This is behavioral similarity, not social trust, and is reported as such.
 *
 * Fair comparison: the same max-distance hard filter as every other strategy.
 * Shops with no diffusion score (nobody has visited them) tie at 0 and are
 * ordered by id, i.e. arbitrarily — CosRA has no opinion about them.
 */

import { buildCosra, diffuse, type CosraModel } from "../recommender/cosra";
import { distanceGate, haversineMiles, OXY_FALLBACK } from "../recommender/scoring";
import type { Strategy } from "../recommender/strategies";
import type { Contributions, InteractionRecord, RecommendInput, ScoredShop, UserPrefs } from "../recommender/types";

export const TRUST_K = 10;

export interface TrustUser {
  id: string;
  prefs: UserPrefs;
}

const ZERO: Contributions = { content: 0, collab: 0, quality: 0, context: 0, distanceGate: 0 };

/** Onboarding answers compared for trust; v2 answers count only when both users gave them. */
const AGREEMENT_FIELDS = ["primaryUse", "priceTolerance", "needsWifiOutlets",
  "noisePref", "foodPref", "sweetness", "transport", "parkingNeed"] as const;

/** Drinks agree when the two users picked at least one drink in common. */
function drinksAgree(a: UserPrefs, b: UserPrefs): boolean {
  const da = a.brewPrefs && a.brewPrefs.length > 0 ? a.brewPrefs : [a.brewPref];
  const db = b.brewPrefs && b.brewPrefs.length > 0 ? b.brewPrefs : [b.brewPref];
  return da.some((d) => db.includes(d));
}

function prefAgreement(a: UserPrefs, b: UserPrefs): number {
  let same = drinksAgree(a, b) ? 1 : 0;
  let asked = 1;
  for (const f of AGREEMENT_FIELDS) {
    if (a[f] === undefined || b[f] === undefined) continue;
    asked++;
    if (a[f] === b[f]) same++;
  }
  return asked === 0 ? 0 : same / asked;
}

function jaccard(a: ReadonlySet<string>, b: ReadonlySet<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Directed trust lists: userId → the ids they trust, most similar first. */
export function deriveTrust(
  users: readonly TrustUser[],
  interactions: readonly InteractionRecord[],
  k = TRUST_K,
): Map<string, string[]> {
  const visited = new Map<string, Set<string>>();
  for (const { userId, shopId } of interactions) {
    let s = visited.get(userId);
    if (!s) visited.set(userId, (s = new Set()));
    s.add(shopId);
  }
  const empty = new Set<string>();
  const trust = new Map<string, string[]>();
  for (const u of users) {
    const mine = visited.get(u.id) ?? empty;
    const scored: { id: string; sim: number }[] = [];
    for (const v of users) {
      if (v.id === u.id) continue;
      const sim = 0.5 * prefAgreement(u.prefs, v.prefs) + 0.5 * jaccard(mine, visited.get(v.id) ?? empty);
      if (sim > 0) scored.push({ id: v.id, sim });
    }
    scored.sort((x, y) => y.sim - x.sim || x.id.localeCompare(y.id));
    trust.set(u.id, scored.slice(0, k).map((x) => x.id));
  }
  return trust;
}

interface Context {
  model: CosraModel;
  trust: Map<string, string[]>;
  diffusions: Map<string, Map<string, number>>;
}

/**
 * Builds one strategy per λ. λ = 0 is plain CosRA (named "cosra"); λ > 0 is
 * TECosRA with static trust weight λ (named "tecosra_λ=<λ>").
 */
export function trustDiffusionStrategies(users: readonly TrustUser[], lambdas: readonly number[]): Strategy[] {
  // evaluate() hands each strategy the user's own prefs object, so identity maps it back to the user id.
  const idByPrefs = new WeakMap<UserPrefs, string>(users.map((u) => [u.prefs, u.id]));
  // One context per global interaction log (one evaluate() run), shared by every λ.
  const contexts = new WeakMap<readonly InteractionRecord[], Context>();

  const contextFor = (all: readonly InteractionRecord[]): Context => {
    let ctx = contexts.get(all);
    if (!ctx) {
      ctx = {
        model: buildCosra(all.map((i) => ({ userId: i.userId, itemId: i.shopId }))),
        trust: deriveTrust(users, all),
        diffusions: new Map(),
      };
      contexts.set(all, ctx);
    }
    return ctx;
  };

  const diffusionOf = (ctx: Context, userId: string): Map<string, number> => {
    let d = ctx.diffusions.get(userId);
    if (!d) {
      d = diffuse(ctx.model, userId);
      ctx.diffusions.set(userId, d);
    }
    return d;
  };

  return lambdas.map((lambda): Strategy => {
    if (!Number.isFinite(lambda) || lambda < 0) throw new Error(`lambda must be >= 0, got ${lambda}`);
    const name = lambda === 0 ? "cosra" : `tecosra_λ=${lambda}`;
    return {
      name,
      description:
        lambda === 0
          ? "CosRA resource diffusion (evaluation only)."
          : `TECosRA with derived trust, static λ = ${lambda} (evaluation only).`,
      recommend(input: RecommendInput): ScoredShop[] {
        const userId = idByPrefs.get(input.prefs);
        if (userId === undefined) throw new Error("trust strategy: unknown user (prefs object not registered)");
        const ctx = contextFor(input.allInteractions);
        const own = diffusionOf(ctx, userId);
        const trusted = lambda === 0 ? [] : ctx.trust.get(userId) ?? [];
        const pool = new Map<string, number>();
        for (const other of trusted) {
          for (const [item, v] of diffusionOf(ctx, other)) pool.set(item, (pool.get(item) ?? 0) + v);
        }
        const center = input.location ?? OXY_FALLBACK;
        const out: ScoredShop[] = [];
        for (const shop of input.shops) {
          const distanceMi = haversineMiles(center, { lat: shop.lat, lng: shop.lng });
          if (distanceGate(distanceMi, input.prefs.maxDistanceMi) === 0) continue;
          const trustTerm = trusted.length === 0 ? 0 : (pool.get(shop.id) ?? 0) / trusted.length;
          out.push({
            shop,
            score: (own.get(shop.id) ?? 0) + lambda * trustTerm,
            distanceMi,
            reason: `${name} (evaluation only).`,
            confidence: "getting_to_know_you",
            contributions: ZERO,
          });
        }
        return out.sort((a, b) => b.score - a.score || a.shop.id.localeCompare(b.shop.id));
      },
    };
  });
}
