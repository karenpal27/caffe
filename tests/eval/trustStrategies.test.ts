import { describe, expect, it } from "vitest";
import { evaluate, type EvalDataset } from "../../server/src/eval/protocol";
import { deriveTrust, trustDiffusionStrategies } from "../../server/src/eval/trustStrategies";
import { tecosra } from "../../server/src/recommender/cosra";
import type { InteractionRecord, ShopFeatures, UserPrefs } from "../../server/src/recommender/types";

// TEST fixture: four shops near Oxy, four users. Not real businesses or people.
const shop = (id: string, lat: number): ShopFeatures => ({
  id, name: `TEST ${id}`, lat, lng: -118.21, rating: 4.5, ratingCount: 10, price: "$$", attrs: [],
});
const shops = [shop("s1", 34.128), shop("s2", 34.13), shop("s3", 34.132), shop("s4", 34.134)];
const p = (brewPref: UserPrefs["brewPref"], primaryUse: UserPrefs["primaryUse"]): UserPrefs => ({
  brewPref, primaryUse, priceTolerance: "$$", maxDistanceMi: 15, dietary: [], needsWifiOutlets: false,
});
const users = [
  { id: "a", prefs: p("espresso", "focus_work") },
  { id: "b", prefs: p("espresso", "focus_work") },
  { id: "c", prefs: p("matcha_tea", "social") },
  { id: "d", prefs: p("cold_brew", "quick_grab") },
];
const log: InteractionRecord[] = [
  { userId: "a", shopId: "s1" },
  { userId: "b", shopId: "s1" }, { userId: "b", shopId: "s2" },
  { userId: "c", shopId: "s3" }, { userId: "c", shopId: "s2" },
  { userId: "d", shopId: "s4" },
];

describe("deriveTrust", () => {
  it("ranks the most similar user first and never trusts oneself", () => {
    const t = deriveTrust(users, log, 2);
    expect(t.get("a")?.[0]).toBe("b"); // same onboarding + shared shop
    for (const [u, list] of t) expect(list).not.toContain(u);
    expect(t.get("a")?.length).toBeLessThanOrEqual(2);
  });

  it("gives a user with no visits trust edges from onboarding alone", () => {
    const t = deriveTrust([...users, { id: "new", prefs: p("espresso", "focus_work") }], log, 2);
    expect(t.get("new")).toEqual(["a", "b"]);
  });
});

describe("trustDiffusionStrategies", () => {
  const input = (id: string) => ({
    prefs: users.find((u) => u.id === id)!.prefs,
    shops, interactionCount: 1, userShopIds: [], allInteractions: log,
  });

  it("matches cosra.ts tecosra() exactly for the same trust edges", () => {
    const trust = deriveTrust(users, log);
    const edges = [...trust].flatMap(([from, tos]) => tos.map((to) => ({ from, to })));
    const selections = log.map((i) => ({ userId: i.userId, itemId: i.shopId }));
    for (const lambda of [0, 0.5, 1]) {
      const [strategy] = trustDiffusionStrategies(users, [lambda]);
      for (const u of users) {
        const ours = new Map(strategy!.recommend(input(u.id)).map((s) => [s.shop.id, s.score]));
        for (const ref of tecosra({ selections, trust: edges, userId: u.id, lambda })) {
          expect(ours.get(ref.itemId)).toBeCloseTo(ref.score, 12);
        }
      }
    }
  });

  it("names λ = 0 as cosra and rejects negative λ", () => {
    expect(trustDiffusionStrategies(users, [0, 0.5]).map((s) => s.name)).toEqual(["cosra", "tecosra_λ=0.5"]);
    expect(() => trustDiffusionStrategies(users, [-1])).toThrow();
  });
});

describe("evaluate with scored: false", () => {
  it("keeps unscored users' history in the global log but does not score them", () => {
    const data: EvalDataset = {
      label: "TEST",
      shops,
      users: [
        { id: "a", prefs: users[0]!.prefs, history: [], relevant: ["s2"] },
        { id: "b", prefs: users[1]!.prefs, history: ["s1", "s2"], relevant: ["s3"], scored: false },
      ],
    };
    const seen: number[] = [];
    const spy = {
      name: "spy", description: "TEST",
      recommend: (i: { allInteractions: InteractionRecord[] }) => { seen.push(i.allInteractions.length); return []; },
    };
    const report = evaluate(data, [spy as never], 2);
    expect(report.strategies[0]!.overall.users).toBe(1);
    expect(seen).toEqual([2]); // b's two visits are visible to a's recommendation
  });
});
