/**
 * Unit tests for the pure Places mapping/matching helpers. No env, db, or
 * network — these are the bits enrichment and discovery depend on being correct.
 */

import { describe, expect, it } from "vitest";
import {
  bestNameMatch,
  mapPriceLevel,
  normalizeShopName,
  toPlaceResult,
} from "../../server/src/services/placesMapping";

describe("mapPriceLevel", () => {
  it("maps Google price enums to $ / $$ / $$$", () => {
    expect(mapPriceLevel("PRICE_LEVEL_INEXPENSIVE")).toBe("$");
    expect(mapPriceLevel("PRICE_LEVEL_FREE")).toBe("$");
    expect(mapPriceLevel("PRICE_LEVEL_MODERATE")).toBe("$$");
    expect(mapPriceLevel("PRICE_LEVEL_EXPENSIVE")).toBe("$$$");
    expect(mapPriceLevel("PRICE_LEVEL_VERY_EXPENSIVE")).toBe("$$$");
  });

  it("returns undefined for unspecified/missing/unknown", () => {
    expect(mapPriceLevel("PRICE_LEVEL_UNSPECIFIED")).toBeUndefined();
    expect(mapPriceLevel(undefined)).toBeUndefined();
    expect(mapPriceLevel("SOMETHING_ELSE")).toBeUndefined();
  });
});

describe("normalizeShopName", () => {
  it("lowercases and strips parentheticals + punctuation", () => {
    expect(normalizeShopName("Klatch Coffee (Eagle Rock)")).toBe("klatch coffee");
    expect(normalizeShopName("Obet & Del's Coffee")).toBe("obet del s coffee");
    expect(normalizeShopName("rōk Coffee and Tea (SL)")).toBe("r k coffee and tea");
  });
});

describe("bestNameMatch", () => {
  const candidates = [
    { name: "Found Coffee", placeId: "a" },
    { name: "PDA Coffee", placeId: "b" },
    { name: "Klatch Coffee - Eagle Rock", placeId: "c" },
  ];

  it("finds an exact normalized match", () => {
    expect(bestNameMatch("PDA Coffee", candidates)?.placeId).toBe("b");
  });

  it("matches on a token-prefix despite a parenthetical qualifier", () => {
    expect(bestNameMatch("Klatch Coffee (Eagle Rock)", candidates)?.placeId).toBe("c");
  });

  it("returns undefined when nothing plausibly matches", () => {
    expect(bestNameMatch("Blue Bottle Downtown", candidates)).toBeUndefined();
  });

  it("returns undefined for empty candidate list", () => {
    expect(bestNameMatch("Found Coffee", [])).toBeUndefined();
  });
});

describe("toPlaceResult", () => {
  it("maps a full raw place", () => {
    const result = toPlaceResult({
      id: "ChIJabc",
      displayName: { text: "Found Coffee" },
      location: { latitude: 34.14, longitude: -118.19 },
      rating: 4.6,
      userRatingCount: 339,
      priceLevel: "PRICE_LEVEL_MODERATE",
      currentOpeningHours: { openNow: true },
    });
    expect(result).toMatchObject({
      placeId: "ChIJabc",
      name: "Found Coffee",
      lat: 34.14,
      lng: -118.19,
      rating: 4.6,
      ratingCount: 339,
      price: "$$",
      openNow: true,
    });
  });

  it("returns null when id or location is missing", () => {
    expect(toPlaceResult({ displayName: { text: "x" }, location: { latitude: 1, longitude: 2 } })).toBeNull();
    expect(toPlaceResult({ id: "x" })).toBeNull();
  });
});
