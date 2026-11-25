import { describe, expect, it } from "vitest";
import {
  distanceSigma,
  drinkList,
  factorWeight,
  matchedAttrs,
  prefsToVector,
  tagFrequency,
} from "../../server/src/recommender/contentBased";
import { buildReason, confidenceFor, detailsFor, fitSuffix, phraseFor, standoutAttrs } from "../../server/src/recommender/explain";
import { recommend } from "../../server/src/recommender/index";
import { prefsFromRow, type PrefsRow } from "../../server/src/recommender/prefs";
import { DEFAULT_SIGMA_MI } from "../../server/src/recommender/scoring";
import type { ShopFeatures, UserPrefs } from "../../server/src/recommender/types";

// TEST fixture: synthetic shops near Oxy. Not real businesses.
const shop = (id: string, attrs: string[], lat = 34.128): ShopFeatures => ({
  id, name: `TEST ${id}`, lat, lng: -118.21, rating: 4.5, ratingCount: 100, price: "$$", attrs,
});
const shops = [
  shop("a", ["work_friendly", "wifi", "noise_quiet", "roaster"]),
  shop("b", ["work_friendly", "wifi", "pastries"], 34.129),
  shop("c", ["work_friendly", "wifi", "matcha", "patio"], 34.13),
  shop("d", ["wifi", "grab_and_go"], 34.131),
  shop("e", ["wifi", "cozy"], 34.132),
];
const base: UserPrefs = {
  brewPref: "pour_over_filter", primaryUse: "focus_work", priceTolerance: "$$", maxDistanceMi: 5,
  dietary: [], needsWifiOutlets: true, workNeed: "wifi_outlets", noisePref: "quiet", showVisited: true,
};

describe("factor ranking", () => {
  it("weights the top-ranked factor most and the last least; unranked = 1", () => {
    const p = { ...base, factorRanking: ["noise", "drink", "work"] as UserPrefs["factorRanking"] };
    expect(factorWeight(p, "noise")).toBeCloseTo(1.6);
    expect(factorWeight(p, "drink")).toBeCloseTo(1.1);
    expect(factorWeight(p, "work")).toBeCloseTo(0.6);
    expect(factorWeight(p, "price")).toBe(1);
    expect(factorWeight(base, "noise")).toBe(1);
  });

  it("ranking a factor first raises its weight in the preference vector", () => {
    const plain = prefsToVector(base).get("noise_quiet")!;
    const ranked = prefsToVector({ ...base, factorRanking: ["noise", "work", "purpose"] }).get("noise_quiet")!;
    expect(ranked).toBeGreaterThan(plain);
  });

  it("ranking distance first shortens the distance decay", () => {
    expect(distanceSigma({ ...base, factorRanking: ["distance", "noise"] })).toBeLessThan(DEFAULT_SIGMA_MI);
    expect(distanceSigma(base)).toBe(DEFAULT_SIGMA_MI);
  });

  it("can change the order of recommendations", () => {
    const order = (p: UserPrefs) =>
      recommend({ prefs: p, shops, interactionCount: 0, userShopIds: [], allInteractions: [] }).map((r) => r.shop.id);
    // A matcha drinker who also wants quiet: by default the quiet shop wins…
    const matchaFan: UserPrefs = { ...base, brewPrefs: ["matcha"] };
    expect(order(matchaFan)[0]).toBe("a");
    // …but ranking drink first puts the matcha shop on top.
    expect(order({ ...matchaFan, factorRanking: ["drink", "noise"] })[0]).toBe("c");
  });
});

describe("multi-select drinks", () => {
  it("falls back to the single drink when only brewPref is set", () => {
    expect(drinkList(base)).toEqual(["pour_over_filter"]);
  });

  it("blends several drinks", () => {
    const v = prefsToVector({ ...base, brewPrefs: ["matcha", "tea"] });
    expect(v.get("matcha")).toBeGreaterThan(0);
    expect(v.get("tea")).toBeGreaterThan(0);
    expect(v.get("pour_over")).toBeUndefined();
  });

  it("'All' (every drink) adds no drink preference", () => {
    const all: UserPrefs = { ...base, brewPrefs: ["espresso", "pour_over_filter", "milk_based", "matcha", "tea", "non_caffeinated"] };
    expect(drinkList(all)).toEqual([]);
    expect(prefsToVector(all).get("matcha")).toBeUndefined();
  });

  it("reads brew_prefs and factor_ranking from the database row, ignoring unknown factors", () => {
    const row: PrefsRow = {
      brew_pref: "matcha", primary_use: "social", price_tolerance: "$", max_distance_mi: "3", dietary: [],
      needs_wifi_outlets: false, noise_pref: null, work_need: null, transport: null, food_pref: null,
      sweetness: null, show_visited: null, brew_prefs: ["matcha", "matcha_tea", "tea"],
      factor_ranking: ["noise", "bogus", "drink"],
    };
    const p = prefsFromRow(row);
    expect(p.brewPrefs).toEqual(["matcha", "tea"]);
    expect(p.factorRanking).toEqual(["noise", "drink"]);
  });
});

describe("explanations v2", () => {
  const freq = tagFrequency(shops);
  const ctx = () => ({ prefs: base, freq, shopCount: shops.length });

  it("credits a feature to one answer, and rarer matches outrank common ones", () => {
    const m = matchedAttrs(base, shops[0]!, freq, shops.length);
    expect(m[0]!.attr).toBe("noise_quiet"); // only one shop is quiet; every shop has wifi
    expect(m.find((x) => x.attr === "work_friendly")!.group).toBe("purpose");
  });

  it("opens with the user's own answer and names what the shop stands out for", () => {
    const r = recommend({ prefs: base, shops, interactionCount: 0, userShopIds: [], allInteractions: [] });
    const a = r.find((x) => x.shop.id === "a")!;
    expect(a.reason).toMatch(/^Quiet, like you asked: a quiet room/);
    expect(a.reason).toMatch(/Stands out for in-house roasting/);
    expect(a.reason).toMatch(/mi away|steps away/);
  });

  it("doesn't open consecutive cards with the same features when other real matches exist", () => {
    const c = ctx();
    const leads = shops.slice(0, 3).map((s) =>
      buildReason(s, { content: 1, collab: 0, quality: 0.5, context: 0.5, distanceGate: 1 }, 0.5, matchedAttrs(base, s, freq, shops.length), c),
    );
    expect(new Set(leads.map((l) => l.split(" — ")[0])).size).toBe(3);
  });

  it("never names a feature the shop doesn't have", () => {
    const r = recommend({ prefs: base, shops, interactionCount: 0, userShopIds: [], allInteractions: [] });
    for (const x of r) {
      const ownPhrases = x.shop.attrs.map((a) => phraseFor(a)).filter(Boolean);
      for (const m of x.details!.matches) expect(ownPhrases).toContain(m.phrase);
      for (const k of x.details!.knownFor) expect(ownPhrases).toContain(k);
    }
  });

  it("standouts skip generic tags and features every shop has", () => {
    expect(standoutAttrs(shops[3]!, freq, shops.length)).not.toContain("wifi");
    expect(standoutAttrs(shops[0]!, freq, shops.length)).toContain("roaster");
  });

  it("CosRA/TECosRA suffix says 'also' (answers didn't drive that ranking)", () => {
    expect(fitSuffix(shops[0]!, ctx())).toMatch(/^ Also fits your answers: a quiet room/);
  });

  it("detail panel lists matches with the answer behind each", () => {
    const d = detailsFor(shops[0]!, matchedAttrs(base, shops[0]!, freq, shops.length), ctx());
    expect(d.matches[0]).toEqual({ phrase: "a quiet room", because: "you want it quiet" });
    expect(d.knownFor).toContain("in-house roasting");
  });
});

describe("confidence levels", () => {
  it("rises in four steps with the user's activity (α = n/(n+10))", () => {
    const at = (n: number) => confidenceFor(n / (n + 10));
    expect(at(0)).toBe("getting_to_know_you");
    expect(at(2)).toBe("getting_to_know_you");
    expect(at(3)).toBe("learning");
    expect(at(6)).toBe("learning");
    expect(at(7)).toBe("fairly_confident");
    expect(at(14)).toBe("fairly_confident");
    expect(at(15)).toBe("high");
  });

  it("steps a weaker-than-usual match down one level, never below the first", () => {
    expect(confidenceFor(0.7, true)).toBe("fairly_confident");
    expect(confidenceFor(0, true)).toBe("getting_to_know_you");
  });

  it("varies across a feed: top picks keep the level, weaker ones drop one", () => {
    const r = recommend({ prefs: base, shops, interactionCount: 20, userShopIds: [], allInteractions: [] });
    const levels = r.map((x) => x.confidence);
    expect(levels[0]).toBe("high");
    expect(levels).toContain("fairly_confident");
  });
});

describe("seating preference", () => {
  it("outdoor weights outdoor seating and patios; either adds nothing", () => {
    const outdoor = prefsToVector({ ...base, seatingPref: "outdoor" });
    expect(outdoor.get("outdoor_seating")).toBe(1);
    expect(outdoor.get("patio")).toBeCloseTo(0.8);
    const either = prefsToVector({ ...base, seatingPref: "either" });
    expect(either.get("outdoor_seating")).toBeUndefined();
  });

  it("ranking seating first counts it 1.6x", () => {
    const v = prefsToVector({ ...base, seatingPref: "outdoor", factorRanking: ["seating", "drink"] });
    expect(v.get("outdoor_seating")).toBeCloseTo(1.6);
  });

  it("an outdoor fan ranks the patio shop above an otherwise equal one", () => {
    const pair = [shop("x", ["wifi", "cozy"]), shop("y", ["wifi", "patio"])];
    const ranked = recommend({ prefs: { ...base, workNeed: undefined, needsWifiOutlets: false, noisePref: undefined, seatingPref: "outdoor" }, shops: pair, interactionCount: 0, userShopIds: [], allInteractions: [] });
    expect(ranked[0]!.shop.id).toBe("y");
  });

  it("reads seating_pref from the database row", () => {
    const row = { brew_pref: "espresso", primary_use: "social", price_tolerance: "$$", max_distance_mi: "5", dietary: [], needs_wifi_outlets: false, noise_pref: null, work_need: null, transport: null, food_pref: null, sweetness: null, show_visited: true, seating_pref: "indoor" } as PrefsRow;
    expect(prefsFromRow(row).seatingPref).toBe("indoor");
    expect(prefsFromRow({ ...row, seating_pref: null }).seatingPref).toBeUndefined();
  });
});
