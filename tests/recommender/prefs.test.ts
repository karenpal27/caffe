import { describe, expect, it } from "vitest";
import { contentSimilarity } from "../../server/src/recommender/contentBased";
import { applyOneTime, normalizeBrewPref, prefsFromRow } from "../../server/src/recommender/prefs";
import type { ShopFeatures, UserPrefs } from "../../server/src/recommender/types";

const saved: UserPrefs = {
  brewPref: "matcha", primaryUse: "focus_work", priceTolerance: "$$", maxDistanceMi: 5, dietary: ["oat"],
  needsWifiOutlets: true, noisePref: "quiet", workNeed: "wifi_outlets", transport: "walk", showVisited: true,
};
// TEST shops — not real businesses. Identical except for the attribute under test.
const shop = (id: string, attrs: string[]): ShopFeatures => ({
  id, name: `TEST ${id}`, lat: 34.13, lng: -118.21, rating: 4.5, ratingCount: 100, price: "$$", attrs,
});

describe("applyOneTime", () => {
  it("overrides only the answered fields and never mutates the saved preferences", () => {
    const before = JSON.stringify(saved);
    const once = applyOneTime(saved, { primaryUse: "social", noisePref: "lively", driving: true, maxDistanceMi: 10, workNeed: "none" });
    expect(once).toMatchObject({ primaryUse: "social", noisePref: "lively", transport: "drive", maxDistanceMi: 10,
      workNeed: "none", needsWifiOutlets: false, brewPref: "matcha", priceTolerance: "$$" });
    expect(JSON.stringify(saved)).toBe(before);
  });

  it("returns the saved preferences unchanged when there is nothing to apply", () => {
    expect(applyOneTime(saved, undefined)).toBe(saved);
    expect(applyOneTime({ ...saved, transport: "drive" }, { driving: false }).transport).toBeUndefined();
  });
});

describe("onboarding v2 in the content score", () => {
  it("ranks the matching noise level higher", () => {
    const quiet = shop("q", ["noise_quiet", "wifi"]);
    const lively = shop("l", ["noise_lively", "wifi"]);
    expect(contentSimilarity(saved, quiet)).toBeGreaterThan(contentSimilarity(saved, lively));
    const party = applyOneTime(saved, { noisePref: "lively" });
    expect(contentSimilarity(party, lively)).toBeGreaterThan(contentSimilarity(party, quiet));
  });

  it("only drivers are pulled toward parking", () => {
    const lot = shop("p", ["parking_lot"]);
    const none = shop("n", []);
    // A walker never ranks a shop higher for its lot (cosine only dilutes unrelated tags).
    expect(contentSimilarity(saved, lot)).toBeLessThanOrEqual(contentSimilarity(saved, none));
    const driver = applyOneTime(saved, { driving: true });
    expect(contentSimilarity(driver, lot)).toBeGreaterThan(contentSimilarity(driver, none));
  });

  it("separates matcha from tea and supports non-caffeinated", () => {
    const m = shop("m", ["matcha"]);
    const t = shop("t", ["tea"]);
    expect(contentSimilarity({ ...saved, brewPref: "matcha" }, m)).toBeGreaterThan(contentSimilarity({ ...saved, brewPref: "matcha" }, t));
    expect(contentSimilarity({ ...saved, brewPref: "tea" }, t)).toBeGreaterThan(contentSimilarity({ ...saved, brewPref: "tea" }, m));
    const juice = shop("j", ["non_caffeinated"]);
    expect(contentSimilarity({ ...saved, brewPref: "non_caffeinated" }, juice)).toBeGreaterThan(0);
  });

  it("matches food and sweetness answers", () => {
    const meal = shop("f", ["full_menu", "food"]);
    const pastry = shop("b", ["pastries", "bakery"]);
    const hungry = { ...saved, foodPref: "meal" as const };
    expect(contentSimilarity(hungry, meal)).toBeGreaterThan(contentSimilarity(hungry, pastry));
    const sweet = { ...saved, sweetness: "sweet" as const };
    expect(contentSimilarity(sweet, shop("s", ["signature"]))).toBeGreaterThan(contentSimilarity(sweet, shop("x", [])));
  });
});

describe("prefsFromRow", () => {
  it("maps v1 drink answers and treats missing v2 answers as no preference", () => {
    expect(normalizeBrewPref("matcha_tea")).toBe("matcha");
    expect(normalizeBrewPref("cold_brew")).toBe("espresso");
    const p = prefsFromRow({ brew_pref: "cold_brew", primary_use: "social", price_tolerance: "$", max_distance_mi: "3",
      dietary: [], needs_wifi_outlets: true, noise_pref: null, work_need: null, transport: null, food_pref: null,
      sweetness: null, show_visited: null });
    expect(p).toEqual({ brewPref: "espresso", primaryUse: "social", priceTolerance: "$", maxDistanceMi: 3,
      dietary: [], needsWifiOutlets: true, showVisited: true });
  });
});
