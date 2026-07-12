/**
 * Google Places proxy — STUB ONLY, ON HOLD per AGENTS.md §8.
 *
 * The Google Cloud key currently belongs to a school account that goes away
 * after graduation, so this integration is deliberately not implemented.
 * Nothing imports this module from any route; shop data is served entirely
 * from the §7 seed list. When the key moves to a personal account, implement
 * these signatures using env.GOOGLE_PLACES_API_KEY — the key must never
 * leave the server (AGENTS.md §8).
 */

export interface PlaceResult {
  name: string;
  lat: number;
  lng: number;
  rating?: number;
  ratingCount?: number;
}

export async function searchNearbyCoffeeShops(
  _lat: number,
  _lng: number,
  _radiusMi: number,
): Promise<PlaceResult[]> {
  throw new Error("geo.searchNearbyCoffeeShops is stubbed: Google Places integration is on hold (AGENTS.md §8)");
}

export async function getPlaceDetails(_placeId: string): Promise<PlaceResult | null> {
  throw new Error("geo.getPlaceDetails is stubbed: Google Places integration is on hold (AGENTS.md §8)");
}
