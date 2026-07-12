import { describe, expect, it } from "vitest";
import { OXY_FALLBACK } from "../../server/src/recommender/scoring";
import {
  assignVariant,
  BASELINE,
  STRATEGIES,
} from "../../server/src/recommender/strategies";
import type {
  RecommendInput,
  ShopFeatures,
  UserPrefs,
} from "../../server/src/recommender/types";

const prefs: UserPrefs = {
  brewPref: "pour_over_filter",
  primaryUse: "focus_work",
  priceTolerance: "$$",
  maxDistanceMi: 15,
  dietary: [],
  needsWifiOutlets: false,
};

function shop(overrides: Partial<ShopFeatures> & { id: string }): ShopFeatures {
  return {
    name: overrides.id,
    lat: OXY_FALLBACK.lat,
    lng: OXY_FALLBACK.lng,
    rating: 4.5,
    ratingCount: 100,
    price: "$$",
    attrs: ["specialty"],
    ...overrides,
  };
}

describe("variant assignment", () => {
  it("is deterministic: same user, same experiment, same variant", () => {
    const experiment = "baseline:50,explore:50";
    for (const userId of ["user-a", "user-b", "user-c"]) {
      const first = assignVariant(userId, experiment).name;
      for (let i = 0; i < 5; i++) {
        expect(assignVariant(userId, experiment).name).toBe(first);
      }
    }
  });

  it("respects a 100/0 split", () => {
    for (const userId of ["u1", "u2", "u3", "u4"]) {
      expect(assignVariant(userId, "explore:100").name).toBe("explore");
      expect(assignVariant(userId, "baseline:100").name).toBe("baseline");
    }
  });

  it("falls back to baseline on malformed experiments", () => {
    expect(assignVariant("u", "").name).toBe("baseline");
    expect(assignVariant("u", "nonsense:100").name).toBe("baseline");
    expect(assignVariant("u", "baseline:60,explore:60").name).toBe("baseline");
  });

  it("actually splits a population across both variants", () => {
    const names = new Set(
      Array.from({ length: 200 }, (_, i) =>
        assignVariant(`user-${i}`, "baseline:50,explore:50").name,
      ),
    );
    expect(names).toEqual(new Set(["baseline", "explore"]));
  });
});

describe("explore strategy", () => {
  const input: RecommendInput = {
    prefs,
    shops: [
      // Popular shop: strong CF presence.
      shop({ id: "popular", rating: 4.6, ratingCount: 300 }),
      // Cold shop: nobody has interacted with it, identical otherwise.
      shop({ id: "cold", rating: 4.6, ratingCount: 300 }),
    ],
    location: OXY_FALLBACK,
    interactionCount: 4,
    userShopIds: ["popular"],
    allInteractions: [
      { userId: "me", shopId: "popular" },
      { userId: "u2", shopId: "popular" },
      { userId: "u3", shopId: "popular" },
      { userId: "u4", shopId: "popular" },
    ],
  };

  it("boosts untouched low-history shops relative to baseline", () => {
    const baseline = BASELINE.recommend(input);
    const explored = STRATEGIES.explore!.recommend(input);
    const score = (list: typeof baseline, id: string) =>
      list.find((s) => s.shop.id === id)!.score;
    expect(score(explored, "cold")).toBeGreaterThan(score(baseline, "cold"));
    expect(score(explored, "popular")).toBe(score(baseline, "popular"));
  });

  it("says so in the reason when it boosts (transparency rule §2)", () => {
    const explored = STRATEGIES.explore!.recommend(input);
    const cold = explored.find((s) => s.shop.id === "cold")!;
    const popular = explored.find((s) => s.shop.id === "popular")!;
    expect(cold.reason).toMatch(/new to try/i);
    expect(popular.reason).not.toMatch(/new to try/i);
  });
});
