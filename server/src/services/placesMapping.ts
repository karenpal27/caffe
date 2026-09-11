/**
 * Pure mapping/matching helpers for the Places integration — no env, no db,
 * no network, so they're unit-testable in isolation. `geo.ts` does the I/O and
 * re-exports these for convenience.
 */

import type { PriceTier } from "../recommender/types";

export interface PlaceResult {
  placeId: string;
  name: string;
  lat: number;
  lng: number;
  rating?: number;
  ratingCount?: number;
  price?: PriceTier;
  /** Google's opening-hours object, stored verbatim into shops.hours (jsonb). */
  hours?: unknown;
  openNow?: boolean;
}

/** Shape of a place object as returned by Places API (New) v1. */
export interface RawPlace {
  id?: string;
  displayName?: { text?: string };
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  regularOpeningHours?: unknown;
  currentOpeningHours?: { openNow?: boolean };
}

/** Map Google's priceLevel enum to the app's `$ / $$ / $$$` tiers. */
export function mapPriceLevel(level?: string): PriceTier | undefined {
  switch (level) {
    case "PRICE_LEVEL_FREE":
    case "PRICE_LEVEL_INEXPENSIVE":
      return "$";
    case "PRICE_LEVEL_MODERATE":
      return "$$";
    case "PRICE_LEVEL_EXPENSIVE":
    case "PRICE_LEVEL_VERY_EXPENSIVE":
      return "$$$";
    default:
      return undefined; // PRICE_LEVEL_UNSPECIFIED or missing
  }
}

/** Normalize a shop name for fuzzy matching (lowercase, strip punctuation/parens). */
export function normalizeShopName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ") // drop parenthetical qualifiers e.g. "(Eagle Rock)"
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Pick the candidate place that best matches `targetName` (used by enrichment).
 * Returns the match when one normalized name is a token-prefix of the other,
 * else undefined — we'd rather leave a shop unlinked than link the wrong place.
 */
export function bestNameMatch<T extends { name: string }>(
  targetName: string,
  candidates: readonly T[],
): T | undefined {
  const target = normalizeShopName(targetName);
  if (!target) return undefined;
  let best: T | undefined;
  let bestScore = 0;
  for (const c of candidates) {
    const cand = normalizeShopName(c.name);
    if (!cand) continue;
    const score = cand === target ? 3 : cand.startsWith(target) || target.startsWith(cand) ? 2 : 0;
    if (score > bestScore) {
      best = c;
      bestScore = score;
    }
  }
  return best;
}

/** Convert a raw Places record to our PlaceResult, or null if it lacks id/location. */
export function toPlaceResult(raw: RawPlace): PlaceResult | null {
  if (!raw.id || raw.location?.latitude === undefined || raw.location?.longitude === undefined) {
    return null;
  }
  return {
    placeId: raw.id,
    name: raw.displayName?.text ?? "",
    lat: raw.location.latitude,
    lng: raw.location.longitude,
    rating: raw.rating,
    ratingCount: raw.userRatingCount,
    price: mapPriceLevel(raw.priceLevel),
    hours: raw.regularOpeningHours,
    openNow: raw.currentOpeningHours?.openNow,
  };
}
