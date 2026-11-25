/**
 * Round-by-round trust replay: does a dynamic trust weight (Arm D) keep
 * simulated users' trust, and keep them using the app, better than a fixed
 * one (Arm C, static TECosRA)? EVALUATION ONLY. SYNTHETIC USERS.
 *
 * The leave-out harness (protocol.ts) scores one list per user, so it can't
 * see trust change. Here each new user gets one recommendation per round:
 *
 *  1. The arm ranks unseen shops in range with TECosRA,
 *       score = f'_own + λ · mean(f'_trusted)       (cosra.ts Eq. 5)
 *     using λ = 0.5 (Arm C) or the user's current λ_u (Arm D, dynamicTrust.ts).
 *  2. The simulated user judges the top pick against their HIDDEN utility
 *     (data/mock_users/simulate.py): good when normalized utility is at or above
 *     their acceptance threshold.
 *  3. The user's own trust T moves (ground truth, persona_config.json):
 *       good → T += gain (and, while recovering from an error, closes a further
 *              `recovery_rate` share of the gap back to pre-error trust)
 *       bad  → T −= κ · gain
 *     T below the user's churn threshold = the user leaves for good.
 *  4. What the SYSTEM sees: a good pick is visited (positive, and the visit joins
 *     the interaction graph); a bad pick is dismissed with probability
 *     `feedback_propensity`, otherwise the system sees nothing. Arm D updates
 *     λ_u from what it sees; Arm C ignores it.
 *
 * New users join an established population exactly as in sim-eval.ts's cold
 * start experiment: users are split into folds; a fold's users start with
 * `historyCut` visits while everyone else keeps their full history. Each new user
 * replays independently (their visits only enter their own replay).
 *
 * Fairness: every arm sees the same users, the same starting trust graph and the
 * same random draws (common random numbers keyed by seed, user and round).
 */

import { buildCosra, diffuse, type CosraModel } from "../recommender/cosra";
import { haversineMiles } from "../recommender/scoring";
import type { LatLng, ShopFeatures, UserPrefs } from "../recommender/types";
import { lambdaOf, NO_EVIDENCE, updateEvidence, validateParams, type DynamicTrustParams, type Outcome, type TrustEvidence } from "./dynamicTrust";
import { deriveTrust, TRUST_K } from "./trustStrategies";

export interface ReplayUser {
  id: string;
  prefs: UserPrefs;
  location: LatLng;
  history: string[];
  /** Hidden true utility per shop id (simulate.py). Never shown to an arm. */
  utility: Record<string, number>;
  trust: { initial_trust: number; kappa: number; gain_rate: number; recovery_rate: number; churn_threshold: number };
  behavior: { acceptance_threshold: number; feedback_propensity: number };
}

export type ArmSpec =
  | { name: string; kind: "static"; lambda: number }
  | { name: string; kind: "dynamic"; params: DynamicTrustParams };

export interface ReplayConfig {
  rounds: number;
  /** Visits each new user starts with (0 = brand new). */
  historyCut: number;
  folds: number;
  /** Share of each new user's trusted users swapped for random users (0 = derived trust as is). */
  noisyTrustShare: number;
  /**
   * What acceptance_threshold is measured against: utility rescaled over the whole
   * catalog, or over only the shops in the user's range (stricter). An assumption,
   * so the report runs both.
   */
  utilityScale: "catalog" | "inRange";
  seed: number;
}

/** Per-round sums over every new user; divide by `users` (or `active`) for means. */
export interface RoundSums {
  /** Users still using the app at the start of the round. */
  active: number;
  /** Σ simulated trust after the round, over ALL users (a churned user keeps their last value). */
  trust: number;
  /** Good picks this round (active users only). */
  good: number;
  /** Σ λ used this round (active users only). */
  lambda: number;
}

export interface ArmReplay {
  arm: string;
  users: number;
  rounds: RoundSums[];
  churned: number;
  goodPicks: number;
  badPicks: number;
}

// ---------------------------------------------------------------- simulated user (ground truth)

export interface UserTrustState {
  T: number;
  /** Trust just before the most recent unrepaired error; null when not recovering. */
  ref: number | null;
  churned: boolean;
}

export function startState(u: ReplayUser): UserTrustState {
  return { T: u.trust.initial_trust, ref: null, churned: false };
}

/** The simulated user's trust after judging one pick (persona_config.json trust block). */
export function userReact(s: UserTrustState, good: boolean, t: ReplayUser["trust"]): UserTrustState {
  if (s.churned) return s;
  let T = s.T;
  let ref = s.ref;
  if (good) {
    T += t.gain_rate;
    if (ref !== null) {
      if (T < ref) T += t.recovery_rate * (ref - T);
      if (T >= ref) ref = null;
    }
  } else {
    if (ref === null) ref = T;
    T -= t.kappa * t.gain_rate;
  }
  T = Math.min(1, Math.max(0, T));
  return { T, ref, churned: T < t.churn_threshold };
}

/** Utility rescaled to [0, 1] over `ids` (default: the whole catalog), the scale acceptance_threshold is defined on. */
export function normalizedUtility(u: ReplayUser, ids?: readonly string[]): Map<string, number> {
  const vals = (ids ?? Object.keys(u.utility)).map((id) => u.utility[id]).filter((v): v is number => v !== undefined);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = hi - lo || 1;
  return new Map(Object.entries(u.utility).map(([id, v]) => [id, Math.min(1, Math.max(0, (v - lo) / span))]));
}

// ---------------------------------------------------------------- deterministic randomness

function hash32(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** Uniform in [0, 1) fixed by its key: the same draw for every arm (common random numbers). */
export function draw(...key: (string | number)[]): number {
  let x = hash32(key.join("|")) || 1;
  x ^= x << 13; x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5; x >>>= 0;
  return x / 4294967296;
}

// ---------------------------------------------------------------- one new user, one arm

interface Graph {
  baseSelections: { userId: string; itemId: string }[];
  trusted: string[];
}

function replayUser(
  u: ReplayUser,
  arm: ArmSpec,
  graph: Graph,
  shops: readonly ShopFeatures[],
  start: readonly string[],
  cfg: ReplayConfig,
  out: ArmReplay,
): void {
  const inRange = shops.filter((s) => haversineMiles(u.location, { lat: s.lat, lng: s.lng }) <= u.prefs.maxDistanceMi);
  const nu = normalizedUtility(u, cfg.utilityScale === "inRange" ? inRange.map((s) => s.id) : undefined);
  const seen = new Set(start);
  const added: string[] = [];
  let state = startState(u);
  let evidence: TrustEvidence = NO_EVIDENCE;

  let model: CosraModel | null = null;
  let modelSize = -1;
  let own = new Map<string, number>();
  let pool = new Map<string, number>();

  for (let r = 0; r < cfg.rounds; r++) {
    const row = out.rounds[r]!;
    if (state.churned) {
      row.trust += state.T;
      continue;
    }
    const lambda = arm.kind === "static" ? arm.lambda : lambdaOf(evidence, arm.params);

    if (modelSize !== added.length) {
      model = buildCosra([...graph.baseSelections, ...added.map((itemId) => ({ userId: u.id, itemId }))]);
      own = diffuse(model, u.id);
      pool = new Map();
      for (const other of graph.trusted) {
        for (const [item, v] of diffuse(model, other)) pool.set(item, (pool.get(item) ?? 0) + v);
      }
      modelSize = added.length;
    }

    let best: ShopFeatures | null = null;
    let bestScore = -Infinity;
    const k = graph.trusted.length;
    for (const s of inRange) {
      if (seen.has(s.id)) continue;
      const score = (own.get(s.id) ?? 0) + (k === 0 ? 0 : (lambda * (pool.get(s.id) ?? 0)) / k);
      if (score > bestScore || (score === bestScore && best !== null && s.id < best.id)) {
        best = s;
        bestScore = score;
      }
    }

    row.active += 1;
    row.lambda += lambda;
    if (!best) {
      row.trust += state.T; // nothing left to show in range
      continue;
    }
    seen.add(best.id);
    const good = (nu.get(best.id) ?? 0) >= u.behavior.acceptance_threshold;
    state = userReact(state, good, u.trust);

    let outcome: Outcome = "none";
    if (good) {
      outcome = "positive";
      added.push(best.id);
      row.good += 1;
      out.goodPicks += 1;
    } else {
      out.badPicks += 1;
      if (draw(cfg.seed, u.id, r, "feedback") < u.behavior.feedback_propensity) outcome = "negative";
    }
    if (arm.kind === "dynamic") evidence = updateEvidence(evidence, outcome, arm.params);
    row.trust += state.T;
  }
  if (state.churned) out.churned += 1;
}

// ---------------------------------------------------------------- whole experiment

export function emptyResult(arm: string, rounds: number): ArmReplay {
  return {
    arm,
    users: 0,
    rounds: Array.from({ length: rounds }, () => ({ active: 0, trust: 0, good: 0, lambda: 0 })),
    churned: 0,
    goodPicks: 0,
    badPicks: 0,
  };
}

export function replayTrust(
  users: readonly ReplayUser[],
  shops: readonly ShopFeatures[],
  arms: readonly ArmSpec[],
  cfg: ReplayConfig,
): ArmReplay[] {
  for (const a of arms) if (a.kind === "dynamic") validateParams(a.params);
  if (!(cfg.noisyTrustShare >= 0 && cfg.noisyTrustShare <= 1)) throw new Error("noisyTrustShare must be in [0, 1]");
  const results = arms.map((a) => emptyResult(a.name, cfg.rounds));

  for (let f = 0; f < cfg.folds; f++) {
    const isNew = (i: number) => i % cfg.folds === f;
    const histories = users.map((u, i) => (isNew(i) ? u.history.slice(0, cfg.historyCut) : u.history));
    const baseSelections = users.flatMap((u, i) => histories[i]!.map((itemId) => ({ userId: u.id, itemId })));
    const trustMap = deriveTrust(
      users.map((u) => ({ id: u.id, prefs: u.prefs })),
      baseSelections.map((s) => ({ userId: s.userId, shopId: s.itemId })),
      TRUST_K,
    );

    users.forEach((u, i) => {
      if (!isNew(i)) return;
      let trusted = trustMap.get(u.id) ?? [];
      if (cfg.noisyTrustShare > 0) trusted = perturb(trusted, users, u.id, cfg, f);
      const graph = { baseSelections, trusted };
      arms.forEach((arm, a) => {
        results[a]!.users += 1;
        replayUser(u, arm, graph, shops, histories[i]!, cfg, results[a]!);
      });
    });
  }
  return results;
}

/** Swap a share of the trusted users for random other users (misleading similarity). */
function perturb(trusted: string[], users: readonly ReplayUser[], self: string, cfg: ReplayConfig, fold: number): string[] {
  const out = [...trusted];
  const swaps = Math.round(out.length * cfg.noisyTrustShare);
  const others = users.map((u) => u.id).filter((id) => id !== self);
  for (let i = 0; i < swaps; i++) {
    const slot = Math.floor(draw(cfg.seed, self, fold, "slot", i) * out.length);
    let pick = others[Math.floor(draw(cfg.seed, self, fold, "pick", i) * others.length)]!;
    for (let tries = 0; out.includes(pick) && tries < 20; tries++) {
      pick = others[Math.floor(draw(cfg.seed, self, fold, "pick", i, tries) * others.length)]!;
    }
    out[slot] = pick;
  }
  return out;
}
