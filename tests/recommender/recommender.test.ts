import { describe, expect, it } from "vitest";
import { rankColdStart } from "../../server/src/recommender/coldStart";
import { recommend } from "../../server/src/recommender/index";
import {
  alpha,
  bayesianRating,
  distanceGate,
  haversineMiles,
  OXY_FALLBACK,
} from "../../server/src/recommender/scoring";
import type {
  InteractionRecord,
  ShopFeatures,
  UserPrefs,
} from "../../server/src/recommender/types";

// ---------- fixtures ----------

const basePrefs: UserPrefs = {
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

// Real seed-data stand-ins for the prior test (AGENTS.md §6.3 note).
const klatch = shop({ id: "klatch", rating: 5.0, ratingCount: 2 });
const found = shop({ id: "found", rating: 4.6, ratingCount: 339 });

// ---------- Bayesian prior ----------

describe("bayesian prior", () => {
  it("demotes a low-count 5.0★ below a high-count 4.6★", () => {
    // C is the COUNT-WEIGHTED global mean; for the real seed data it is
    // ≈4.56 (Σ v·R / Σ v), safely below Found's 4.6.
    const globalMean = 4.56;
    const lowCount = bayesianRating(2, 5.0, globalMean);
    const highCount = bayesianRating(339, 4.6, globalMean);
    expect(lowCount).toBeLessThan(highCount);
    // And in an actual ranking at identical location/attrs, with the same
    // high-count anchors the real seed has (they define C internally):
    const anchors = [
      shop({ id: "anchor1", rating: 4.5, ratingCount: 1229 }),
      shop({ id: "anchor2", rating: 4.4, ratingCount: 1118 }),
    ];
    const ranked = rankColdStart(basePrefs, [klatch, found, ...anchors], OXY_FALLBACK);
    const order = ranked.map((r) => r.shop.id);
    expect(order.indexOf("found")).toBeLessThan(order.indexOf("klatch"));
  });

  it("shrinks toward the global mean as count → 0", () => {
    const globalMean = 4.2;
    expect(bayesianRating(0, 5.0, globalMean)).toBeCloseTo(globalMean, 10);
  });
});

// ---------- cold start ----------

describe("cold start (n_u = 0)", () => {
  it("α is 0 and collab contributes nothing", () => {
    expect(alpha(0)).toBe(0);
    const ranked = rankColdStart(basePrefs, [klatch, found], OXY_FALLBACK);
    for (const r of ranked) {
      expect(r.contributions.collab).toBe(0);
      expect(r.confidence).toBe("getting_to_know_you");
    }
  });

  it("ranking is explained by content + quality + distance only", () => {
    const workShop = shop({ id: "worky", attrs: ["work_friendly", "wifi", "pour_over"] });
    const partyShop = shop({ id: "party", attrs: ["themed", "open_late"] });
    const ranked = rankColdStart(basePrefs, [workShop, partyShop], OXY_FALLBACK);
    expect(ranked[0]?.shop.id).toBe("worky");
    expect(ranked[0]!.contributions.content).toBeGreaterThan(
      ranked[1]!.contributions.content,
    );
  });
});

// ---------- distance gate ----------

describe("distance gate", () => {
  it("excludes shops beyond max radius", () => {
    // Santa Monica is ~20 mi from Oxy — outside the 15 mi default.
    const far = shop({ id: "far", lat: 34.0195, lng: -118.4912 });
    const near = shop({ id: "near" });
    const ranked = rankColdStart(basePrefs, [far, near], OXY_FALLBACK);
    expect(ranked.map((r) => r.shop.id)).toEqual(["near"]);
  });

  it("nearer shop scores higher, all else equal", () => {
    const near = shop({ id: "near", lat: 34.13, lng: -118.21 });
    const farther = shop({ id: "farther", lat: 34.05, lng: -118.25 });
    const ranked = rankColdStart(basePrefs, [near, farther], OXY_FALLBACK);
    expect(ranked[0]?.shop.id).toBe("near");
    expect(distanceGate(1, 15)).toBeGreaterThan(distanceGate(8, 15));
  });

  it("recentres for different caller locations", () => {
    const eagleRock = shop({ id: "eagle_rock", lat: 34.1357599, lng: -118.2165692 });
    const dtla = shop({ id: "dtla", lat: 34.0493399, lng: -118.2544607 });
    const fromOxy = rankColdStart(basePrefs, [eagleRock, dtla], OXY_FALLBACK);
    const fromDtla = rankColdStart(basePrefs, [eagleRock, dtla], {
      lat: 34.05,
      lng: -118.25,
    });
    expect(fromOxy[0]?.shop.id).toBe("eagle_rock");
    expect(fromDtla[0]?.shop.id).toBe("dtla");
  });

  it("falls back to Oxy when no location is supplied", () => {
    const withExplicit = rankColdStart(basePrefs, [klatch, found], OXY_FALLBACK);
    const withFallback = rankColdStart(basePrefs, [klatch, found]);
    expect(withFallback.map((r) => [r.shop.id, r.score])).toEqual(
      withExplicit.map((r) => [r.shop.id, r.score]),
    );
  });

  it("haversine sanity: Oxy → DTLA is ~5–7 miles", () => {
    const d = haversineMiles(OXY_FALLBACK, { lat: 34.0493399, lng: -118.2544607 });
    expect(d).toBeGreaterThan(4);
    expect(d).toBeLessThan(8);
  });
});

// ---------- blend ----------

describe("blend (α behavior)", () => {
  it("α rises monotonically with interaction count", () => {
    let prev = -1;
    for (const n of [0, 1, 5, 10, 50, 500]) {
      const a = alpha(n);
      expect(a).toBeGreaterThan(prev);
      prev = a;
    }
    expect(alpha(500)).toBeLessThan(1);
  });

  it("collaborative weight increases with history", () => {
    // Other users who visited both "mine" and "similar" — CF should push
    // "similar" up as the user accumulates interactions.
    const mine = shop({ id: "mine" });
    const similar = shop({ id: "similar", attrs: ["themed"] });
    const other = shop({ id: "other", attrs: ["themed"] });
    const interactions: InteractionRecord[] = [
      { userId: "u1", shopId: "mine" },
      { userId: "u1", shopId: "similar" },
      { userId: "u2", shopId: "mine" },
      { userId: "u2", shopId: "similar" },
    ];
    const scoreOf = (n: number): number => {
      const ranked = recommend({
        prefs: basePrefs,
        shops: [similar, other],
        location: OXY_FALLBACK,
        interactionCount: n,
        userShopIds: ["mine"],
        allInteractions: interactions,
      });
      return ranked.find((r) => r.shop.id === "similar")!.score;
    };
    // "similar"'s CF-driven score advantage grows as α grows.
    expect(scoreOf(20)).toBeGreaterThan(scoreOf(2));
    expect(scoreOf(2)).toBeGreaterThan(scoreOf(0));
  });
});

// ---------- transparency ----------

describe("transparency layer", () => {
  it("every returned shop has a non-empty reason and a confidence", () => {
    const ranked = rankColdStart(basePrefs, [klatch, found, shop({ id: "x" })]);
    expect(ranked.length).toBeGreaterThan(0);
    for (const r of ranked) {
      expect(r.reason.length).toBeGreaterThan(10);
      expect(["getting_to_know_you", "learning", "fairly_confident", "high"]).toContain(r.confidence);
      expect(r.contributions).toBeDefined();
    }
  });

  it("reason mentions distance and rating", () => {
    const [top] = rankColdStart(basePrefs, [found], OXY_FALLBACK);
    expect(top!.reason).toMatch(/mi away|steps away/);
    expect(top!.reason).toContain("4.6★");
    expect(top!.reason).toContain("339 reviews");
  });

  it("confidence flips to high for an established user", () => {
    const ranked = recommend({
      prefs: basePrefs,
      shops: [found],
      location: OXY_FALLBACK,
      interactionCount: 50,
      userShopIds: [],
      allInteractions: [],
    });
    expect(ranked[0]?.confidence).toBe("high");
  });
});
