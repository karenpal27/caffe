/**
 * Feature success metrics — the pure part (no DB imports, unit-tested in
 * tests/features/). featureMetrics.ts reads the numbers; this file decides
 * what they mean.
 *
 * Each tracked feature is a hypothesis with one primary metric (should move
 * in its good direction by at least `targetChangePct`) and an optional
 * guardrail (must not get worse by more than `guardrailTolerancePct`).
 * Readings compare the `windowDays` before launch with the `windowDays` after.
 */

export const METRIC_CATALOG = {
  save_rate: {
    label: "Save rate",
    unit: "%",
    higherIsBetter: true,
    description: "Saves ÷ taps. Did people keep what they opened?",
  },
  dismiss_rate: {
    label: "Dismiss rate",
    unit: "%",
    higherIsBetter: false,
    description: "Dismisses ÷ all taps, saves and dismisses. The annoyance signal.",
  },
  tap_rate: {
    label: "Tap-through rate",
    unit: "%",
    higherIsBetter: true,
    description: "Taps ÷ views. Did a recommendation make people want to look closer?",
  },
  feed_fit: {
    label: "Feed fit rating",
    unit: "/5",
    higherIsBetter: true,
    description: "Mean answer to “How well do these picks fit?” (1–5).",
  },
  reviews_per_user: {
    label: "Reviews per active user",
    unit: "per user",
    higherIsBetter: true,
    description: "Reviews written ÷ users who did anything in the window.",
  },
  active_users: {
    label: "Active users",
    unit: "users",
    higherIsBetter: true,
    description: "Distinct users with at least one interaction.",
  },
  returning_users: {
    label: "Returning users",
    unit: "%",
    higherIsBetter: true,
    description: "Share of active users who came back on a second day.",
  },
} as const;

export type MetricKey = keyof typeof METRIC_CATALOG;
export const METRIC_KEYS = Object.keys(METRIC_CATALOG) as [MetricKey, ...MetricKey[]];

export const FEATURE_STATUSES = ["planned", "live", "kept", "rolled_back"] as const;
export type FeatureStatus = (typeof FEATURE_STATUSES)[number];

export interface Reading {
  /** null when there is nothing to divide by */
  value: number | null;
  /** how many events/ratings/users the value rests on */
  n: number;
}

export type Verdict =
  | "planned" // no launch date yet
  | "collecting" // launched, after-window still open
  | "too_little_data" // window closed but not enough events to judge
  | "met"
  | "not_met"
  | "guardrail_broken";

/** Relative change in %, or null when there's no usable baseline. */
export function relativeChangePct(before: number | null, after: number | null): number | null {
  if (before === null || after === null) return null;
  if (before === 0) return after === 0 ? 0 : null;
  return (100 * (after - before)) / Math.abs(before);
}

export interface JudgeInput {
  launched: boolean;
  windowComplete: boolean;
  primary: { before: Reading; after: Reading; higherIsBetter: boolean };
  guardrail?: { before: Reading; after: Reading; higherIsBetter: boolean };
  /** required improvement in the good direction, in % (e.g. 10 = +10%) */
  targetChangePct: number;
  /** allowed worsening of the guardrail, in % */
  guardrailTolerancePct: number;
  /** minimum events on each side of launch before a verdict counts */
  minN: number;
}

export interface Judgement {
  verdict: Verdict;
  /** change in the primary metric's GOOD direction (positive = better) */
  primaryGainPct: number | null;
  guardrailGainPct: number | null;
}

const gain = (r: { before: Reading; after: Reading; higherIsBetter: boolean }): number | null => {
  const c = relativeChangePct(r.before.value, r.after.value);
  return c === null ? null : r.higherIsBetter ? c : -c;
};

export function judge(input: JudgeInput): Judgement {
  const primaryGainPct = gain(input.primary);
  const guardrailGainPct = input.guardrail ? gain(input.guardrail) : null;
  const out = (verdict: Verdict): Judgement => ({ verdict, primaryGainPct, guardrailGainPct });

  if (!input.launched) return out("planned");

  const enough = Math.min(input.primary.before.n, input.primary.after.n) >= input.minN;
  if (!input.windowComplete) return out("collecting");
  if (!enough || primaryGainPct === null) return out("too_little_data");

  if (guardrailGainPct !== null && guardrailGainPct < -input.guardrailTolerancePct) {
    return out("guardrail_broken");
  }
  return out(primaryGainPct >= input.targetChangePct ? "met" : "not_met");
}

/* ------------------------------------------------------------------ */
/* Scale & data readiness: when is it worth re-testing the algorithm? */
/* ------------------------------------------------------------------ */

export interface DataVolume {
  users: number;
  shops: number;
  /** users with ≥ 10 interactions — where α = n/(n+10) reaches 0.5 (AGENTS.md §6.1) */
  usersWithHistory: number;
  /** distinct (user, shop) pairs with a tap, save or review */
  userShopPairs: number;
}

export type DataStage = "cold_start" | "warming" | "established";

export interface Readiness {
  stage: DataStage;
  /** share of users with ≥ 10 interactions, 0–1 */
  historyShare: number;
  /** filled share of the user × shop matrix, 0–1 */
  density: number;
  advice: string;
}

/**
 * Rules of thumb, not proof: the stage says when the offline comparison is
 * worth re-running, never which algorithm to ship. Thresholds are deliberately
 * simple so they're easy to revisit.
 */
export function dataReadiness(v: DataVolume): Readiness {
  const historyShare = v.users === 0 ? 0 : v.usersWithHistory / v.users;
  const cells = v.users * v.shops;
  const density = cells === 0 ? 0 : v.userShopPairs / cells;

  if (v.users < 50 || historyShare < 0.25) {
    return {
      stage: "cold_start",
      historyShare,
      density,
      advice:
        "Most users are new. Content matching plus trust borrowed from similar users (Hybrid / TECosRA) should lead; graph-only methods have too little to work with.",
    };
  }
  if (v.users >= 200 && historyShare >= 0.5) {
    return {
      stage: "established",
      historyShare,
      density,
      advice:
        "Enough history for graph methods to compete. Re-run the offline evaluation on real interaction data, then test the winner against the live default before switching.",
    };
  }
  return {
    stage: "warming",
    historyShare,
    density,
    advice:
      "A mix of new and returning users. Keep the blended default and re-run the offline evaluation each time this stage changes.",
  };
}
