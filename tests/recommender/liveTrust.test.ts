import { describe, expect, it } from "vitest";
import { liveTrustStrategy } from "../../server/src/recommender/liveTrust";
import { OXY_FALLBACK } from "../../server/src/recommender/scoring";
import type { RecommendInput, ShopFeatures, UserPrefs } from "../../server/src/recommender/types";

const prefs = (over: Partial<UserPrefs> = {}): UserPrefs => ({
  brewPref: "espresso",
  primaryUse: "focus_work",
  priceTolerance: "$$",
  maxDistanceMi: 15,
  dietary: [],
  needsWifiOutlets: false,
  ...over,
});

// near < mid < far from Oxy
const shops: ShopFeatures[] = [
  { id: "far", name: "far", lat: OXY_FALLBACK.lat + 0.05, lng: OXY_FALLBACK.lng, rating: 4.5, ratingCount: 50, price: "$$", attrs: [] },
  { id: "near", name: "near", lat: OXY_FALLBACK.lat + 0.001, lng: OXY_FALLBACK.lng, rating: 4.5, ratingCount: 50, price: "$$", attrs: [] },
  { id: "mid", name: "mid", lat: OXY_FALLBACK.lat + 0.02, lng: OXY_FALLBACK.lng, rating: 4.5, ratingCount: 50, price: "$$", attrs: [] },
];

function input(p: UserPrefs, n = 0): RecommendInput {
  return { prefs: p, shops, interactionCount: n, userShopIds: [], allInteractions: [] };
}

describe("live CosRA / TECosRA test arms", () => {
  it("with no interaction data, ranks nearest first and says it can't personalize", () => {
    const me = prefs();
    const ranked = liveTrustStrategy("cosra", { userId: "me", users: [{ id: "me", prefs: me }], positives: [] }).recommend(input(me));
    expect(ranked.map((r) => r.shop.id)).toEqual(["near", "mid", "far"]);
    expect(ranked[0]!.reason).toMatch(/not enough visit history/);
  });

  it("TECosRA gives a cold user the picks of a like-minded user", () => {
    const me = prefs();
    const twin = prefs(); // identical onboarding answers → trusted
    const ranked = liveTrustStrategy("tecosra", {
      userId: "me",
      users: [{ id: "me", prefs: me }, { id: "twin", prefs: twin }, { id: "other", prefs: prefs({ brewPref: "tea" }) }],
      positives: [
        { userId: "twin", shopId: "far" },
        { userId: "twin", shopId: "mid" },
        { userId: "other", shopId: "mid" },
      ],
    }).recommend(input(me));
    // "far" is only reachable through trust, yet must beat the unscored "near".
    expect(ranked.findIndex((r) => r.shop.id === "far")).toBeLessThan(ranked.findIndex((r) => r.shop.id === "near"));
    expect(ranked[0]!.reason).toMatch(/taste like yours/);
  });

  it("plain CosRA ignores trust, so the same cold user gets nearest first", () => {
    const me = prefs();
    const ranked = liveTrustStrategy("cosra", {
      userId: "me",
      users: [{ id: "me", prefs: me }, { id: "twin", prefs: prefs() }],
      positives: [{ userId: "twin", shopId: "far" }],
    }).recommend(input(me));
    expect(ranked[0]!.shop.id).toBe("near");
  });
});
