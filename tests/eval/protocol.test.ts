import { describe, expect, it } from "vitest";
import { popularityStrategy, randomStrategy } from "../../server/src/eval/baselines";
import { bucketFor, evaluate, formatReport, splitUsers, type EvalDataset } from "../../server/src/eval/protocol";
import { BASELINE, type Strategy } from "../../server/src/recommender/strategies";
import type { RecommendInput, ShopFeatures, UserPrefs } from "../../server/src/recommender/types";

// Four TEST shops near Oxy; not real businesses.
const shop = (id: string, lat: number, attrs: string[], ratingCount: number): ShopFeatures => ({
  id, name: `TEST ${id}`, lat, lng: -118.21, rating: 4.5, ratingCount, price: "$$", attrs,
});
const shops = [
  shop("s1", 34.128, ["wifi", "work_friendly"], 300),
  shop("s2", 34.130, ["cozy", "outdoor_seating"], 50),
  shop("s3", 34.132, ["grab_and_go", "espresso_focus"], 120),
  shop("s4", 34.134, ["matcha", "tea"], 10),
];
const prefs: UserPrefs = {
  brewPref: "espresso", primaryUse: "focus_work", priceTolerance: "$$",
  maxDistanceMi: 15, dietary: [], needsWifiOutlets: true,
};
const data: EvalDataset = {
  label: "TEST fixture",
  shops,
  users: [
    { id: "u1", prefs, history: ["s1", "s3", "s2"] },
    { id: "u2", prefs, history: ["s1", "s2"] },
    { id: "u3", prefs, history: ["s4"] },
    { id: "u4", prefs, history: [] },
    { id: "u5", prefs, history: ["s3"], relevant: ["s1", "s4"] },
  ],
};

describe("split", () => {
  it("hides the last item, skips users with nothing to hide, keeps explicit relevant sets", () => {
    const { splits, skipped } = splitUsers(data.users);
    expect(skipped).toBe(1);
    const u1 = splits.find((s) => s.user.id === "u1");
    expect(u1?.train).toEqual(["s1", "s3"]);
    expect([...(u1?.relevant ?? [])]).toEqual(["s2"]);
    const u5 = splits.find((s) => s.user.id === "u5");
    expect(u5?.train).toEqual(["s3"]);
    expect(u5?.relevant.size).toBe(2);
  });

  it("removes every earlier repeat of the hidden shop from training", () => {
    const { splits } = splitUsers([{ id: "r", prefs, history: ["s2", "s1", "s2"] }]);
    expect(splits[0]?.train).toEqual(["s1"]);
  });

  it("buckets users by training size", () => {
    expect(bucketFor(0)).toBe("0 (brand new)");
    expect(bucketFor(4)).toBe("3-5");
    expect(bucketFor(40)).toBe("11+");
  });
});

describe("evaluate", () => {
  it("never shows a strategy the hidden items (no leakage)", () => {
    const inputs: RecommendInput[] = [];
    const spy: Strategy = { name: "spy", description: "", recommend: (i) => { inputs.push(i); return []; } };
    evaluate(data, [spy]);
    const hidden = new Set(["s2"]); // u1's and u2's held-out shop
    for (const i of inputs) {
      for (const it of i.allInteractions) {
        if (it.userId === "u1" || it.userId === "u2") expect(hidden.has(it.shopId)).toBe(false);
      }
    }
    expect(inputs.find((i) => i.interactionCount === 2)?.userShopIds.sort()).toEqual(["s1", "s3"]);
  });

  it("does not credit re-recommending a shop from training", () => {
    const echo: Strategy = {
      name: "echo", description: "",
      recommend: (i) => BASELINE.recommend(i).sort((a, b) => Number(i.userShopIds.includes(b.shop.id)) - Number(i.userShopIds.includes(a.shop.id))),
    };
    const r = evaluate({ ...data, users: [{ id: "x", prefs, history: ["s1", "s1"], relevant: ["s1"] }] }, [echo], 4);
    expect(r.strategies[0]?.overall.hitRate).toBe(0);
  });

  it("runs the real recommender and baselines end to end with metrics in range", () => {
    const report = evaluate(data, [BASELINE, popularityStrategy, randomStrategy(7)], 2);
    for (const s of report.strategies) {
      expect(s.overall.users).toBe(4);
      expect(s.skippedUsers).toBe(1);
      for (const v of [s.overall.ndcg, s.overall.precision, s.overall.recall, s.overall.hitRate, s.catalogCoverage]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
    expect(formatReport(report)).toContain("| popular |");
  });

  it("random baseline is reproducible for the same seed", () => {
    const a = evaluate(data, [randomStrategy(3)], 2).strategies[0]?.overall;
    const b = evaluate(data, [randomStrategy(3)], 2).strategies[0]?.overall;
    expect(a).toEqual(b);
  });

  it("popularity with no training data falls back to public review count", () => {
    const ranked = popularityStrategy.recommend({
      prefs, shops, interactionCount: 0, userShopIds: [], allInteractions: [],
    });
    expect(ranked.map((s) => s.shop.id)).toEqual(["s1", "s3", "s2", "s4"]);
  });
});
