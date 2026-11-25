/**
 * Arm D: a dynamic, per-user trust weight λ_u (the thesis's proposed mechanism).
 * EVALUATION ONLY: not registered in STRATEGIES, not served in the app.
 *
 * Trust here is user-to-system (decisions file: no social graph). λ_u is how far
 * the system leans on picks borrowed from similar users (TECosRA's trust term)
 * for this one user, and it moves with what the user does:
 *
 *     τ_u = (s + 1) / (s + κ·f + 2)        λ_u = λ_max · τ_u
 *
 * s = positive outcomes (the user visited / saved a pick), f = dismissals.
 * This is a Beta-evidence trust estimate (Jøsang & Ismail's beta reputation
 * system) with two changes:
 *  - asymmetry: a dismissal counts κ times (κ > 1), so λ falls faster after a
 *    bad pick than it rises after a good one;
 *  - recovery: before each round all evidence is multiplied by γ < 1 (forgetting),
 *    so after an error λ drifts back toward its prior instead of staying down.
 *
 * With no evidence τ = 0.5, so λ starts at λ_max / 2. ARM_D_DEFAULTS uses
 * λ_max = 1, i.e. Arm D starts exactly at static TECosRA's λ = 0.5 (Arm C) and
 * only differs once the user reacts. κ = 1 is the symmetric ablation; γ = 1
 * turns recovery off.
 */

export interface DynamicTrustParams {
  /** Ceiling on λ; λ starts at half of it. */
  lambdaMax: number;
  /** κ: how many saves one dismissal is worth. 1 = symmetric. */
  lossWeight: number;
  /** γ: evidence kept per round. 1 = never forget (no recovery). */
  forgetting: number;
}

/** κ = 2 matches the median loss/gain ratio assumed for the simulated users (persona_config.json trust.kappa). */
export const ARM_D_DEFAULTS: Readonly<DynamicTrustParams> = { lambdaMax: 1, lossWeight: 2, forgetting: 0.85 };

export interface TrustEvidence {
  /** Decayed count of positive outcomes. */
  s: number;
  /** Decayed count of dismissals. */
  f: number;
}

export const NO_EVIDENCE: Readonly<TrustEvidence> = { s: 0, f: 0 };

/** What the system observed for the pick shown this round. "none" = no reaction it can see. */
export type Outcome = "positive" | "negative" | "none";

export function validateParams(p: DynamicTrustParams): void {
  if (!(p.lambdaMax >= 0) || !Number.isFinite(p.lambdaMax)) throw new Error(`lambdaMax must be >= 0, got ${p.lambdaMax}`);
  if (!(p.lossWeight > 0) || !Number.isFinite(p.lossWeight)) throw new Error(`lossWeight must be > 0, got ${p.lossWeight}`);
  if (!(p.forgetting > 0 && p.forgetting <= 1)) throw new Error(`forgetting must be in (0, 1], got ${p.forgetting}`);
}

/** One round: decay the old evidence, then add this round's outcome. */
export function updateEvidence(e: TrustEvidence, outcome: Outcome, p: DynamicTrustParams): TrustEvidence {
  return {
    s: e.s * p.forgetting + (outcome === "positive" ? 1 : 0),
    f: e.f * p.forgetting + (outcome === "negative" ? 1 : 0),
  };
}

/** τ in (0, 1): the system's current estimate of how much this user trusts its borrowed picks. */
export function trustOf(e: TrustEvidence, p: DynamicTrustParams): number {
  return (e.s + 1) / (e.s + p.lossWeight * e.f + 2);
}

export function lambdaOf(e: TrustEvidence, p: DynamicTrustParams): number {
  return p.lambdaMax * trustOf(e, p);
}
