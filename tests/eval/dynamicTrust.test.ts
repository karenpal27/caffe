import { describe, expect, it } from "vitest";
import {
  ARM_D_DEFAULTS,
  lambdaOf,
  NO_EVIDENCE,
  updateEvidence,
  validateParams,
  type DynamicTrustParams,
  type Outcome,
  type TrustEvidence,
} from "../../server/src/eval/dynamicTrust";
import { replayTrust, userReact, type ReplayUser } from "../../server/src/eval/trustReplay";
import type { ShopFeatures, UserPrefs } from "../../server/src/recommender/types";

const after = (outcomes: Outcome[], p: DynamicTrustParams = ARM_D_DEFAULTS): TrustEvidence =>
  outcomes.reduce((e, o) => updateEvidence(e, o, p), NO_EVIDENCE as TrustEvidence);

describe("Arm D: dynamic trust weight", () => {
  it("starts at half of lambdaMax, i.e. Arm C's static 0.5 by default", () => {
    expect(lambdaOf(NO_EVIDENCE, ARM_D_DEFAULTS)).toBeCloseTo(0.5);
  });

  it("falls more after a dismissal than it rises after a save (asymmetry, κ > 1)", () => {
    const start = lambdaOf(NO_EVIDENCE, ARM_D_DEFAULTS);
    const up = lambdaOf(after(["positive"]), ARM_D_DEFAULTS) - start;
    const down = start - lambdaOf(after(["negative"]), ARM_D_DEFAULTS);
    expect(up).toBeGreaterThan(0);
    expect(down).toBeGreaterThan(up);
  });

  it("is symmetric when κ = 1", () => {
    const p = { ...ARM_D_DEFAULTS, lossWeight: 1 };
    const up = lambdaOf(after(["positive"], p), p) - 0.5;
    const down = 0.5 - lambdaOf(after(["negative"], p), p);
    expect(up).toBeCloseTo(down);
  });

  it("recovers toward its prior after an error when nothing else happens", () => {
    const seq: Outcome[] = ["negative"];
    let prev = lambdaOf(after(seq), ARM_D_DEFAULTS);
    for (let i = 0; i < 10; i++) {
      seq.push("none");
      const next = lambdaOf(after(seq), ARM_D_DEFAULTS);
      expect(next).toBeGreaterThan(prev);
      expect(next).toBeLessThan(0.5);
      prev = next;
    }
  });

  it("does not recover when forgetting is off (γ = 1)", () => {
    const p = { ...ARM_D_DEFAULTS, forgetting: 1 };
    expect(lambdaOf(after(["negative", "none", "none"], p), p)).toBeCloseTo(lambdaOf(after(["negative"], p), p));
  });

  it("rejects invalid parameters", () => {
    expect(() => validateParams({ ...ARM_D_DEFAULTS, forgetting: 0 })).toThrow();
    expect(() => validateParams({ ...ARM_D_DEFAULTS, lossWeight: 0 })).toThrow();
    expect(() => validateParams({ ...ARM_D_DEFAULTS, lambdaMax: -1 })).toThrow();
  });
});

// TEST fixture: synthetic users and shops near Oxy. Not real businesses or people.
const trustParams = { initial_trust: 0.5, kappa: 2, gain_rate: 0.05, recovery_rate: 0.3, churn_threshold: 0.2 };

describe("simulated user's trust (ground truth in the replay)", () => {
  it("loses κ × gain after a bad pick and partly recovers after good ones", () => {
    const bad = userReact({ T: 0.5, ref: null, churned: false }, false, trustParams);
    expect(bad.T).toBeCloseTo(0.4);
    expect(bad.ref).toBeCloseTo(0.5);
    const good = userReact(bad, true, trustParams);
    expect(good.T).toBeCloseTo(0.45 + 0.3 * (0.5 - 0.45));
  });

  it("churns below the threshold and then stays churned", () => {
    let s = { T: 0.25, ref: null as number | null, churned: false };
    s = userReact(s, false, trustParams);
    expect(s.churned).toBe(true);
    expect(userReact(s, true, trustParams)).toBe(s);
  });
});

const shop = (id: string, lat: number): ShopFeatures => ({
  id, name: `TEST ${id}`, lat, lng: -118.21, rating: 4.5, ratingCount: 10, price: "$$", attrs: [],
});
const shops = ["a", "b", "c", "d", "e", "f"].map((id, i) => shop(id, 34.128 + i * 0.001));
const prefs = (brewPref: UserPrefs["brewPref"]): UserPrefs => ({
  brewPref, primaryUse: "focus_work", priceTolerance: "$$", maxDistanceMi: 5, dietary: [], needsWifiOutlets: false,
});
const user = (id: string, history: string[], liked: string[]): ReplayUser => ({
  id,
  prefs: prefs("espresso"),
  location: { lat: 34.128, lng: -118.21 },
  history,
  utility: Object.fromEntries(shops.map((s) => [s.id, liked.includes(s.id) ? 1 : 0])),
  trust: trustParams,
  behavior: { acceptance_threshold: 0.5, feedback_propensity: 1 },
});
const users = [
  user("u1", ["a", "b"], ["a", "b", "c"]),
  user("u2", ["b", "c"], ["b", "c", "d"]),
  user("u3", ["d", "e"], ["d", "e"]),
  user("u4", ["a", "c"], ["a", "c", "f"]),
];
const cfg = { rounds: 4, historyCut: 0, folds: 2, noisyTrustShare: 0, utilityScale: "catalog" as const, seed: 7 };

describe("trust replay", () => {
  it("is deterministic and runs every user through every arm", () => {
    const arms = [
      { name: "C", kind: "static" as const, lambda: 0.5 },
      { name: "D", kind: "dynamic" as const, params: ARM_D_DEFAULTS },
    ];
    const a = replayTrust(users, shops, arms, cfg);
    expect(a).toEqual(replayTrust(users, shops, arms, cfg));
    for (const r of a) expect(r.users).toBe(users.length);
  });

  it("Arm D with lambdaMax 0 behaves exactly like CosRA (static λ = 0)", () => {
    const [cosra, d0] = replayTrust(users, shops, [
      { name: "x", kind: "static", lambda: 0 },
      { name: "x", kind: "dynamic", params: { ...ARM_D_DEFAULTS, lambdaMax: 0 } },
    ], cfg);
    expect(d0).toEqual(cosra);
  });
});
