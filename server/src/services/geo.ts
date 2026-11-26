/**
 * Google Places proxy (AGENTS.md §8). The key never leaves the server.
 *
 * Only shop PHOTOS are fetched live (authorized by Karen, Oct 2026; see the
 * AGENTS.md §8 amendment). Shop data itself still comes from the catalog.
 * Google's terms don't allow storing Places photos, so nothing here is saved:
 * each call asks Google for a short-lived image URL, and the app shows it
 * with the photographer's credit and "Google Maps".
 *
 * searchNearbyCoffeeShops / getPlaceDetails stay stubbed.
 */

import { env } from "../config/env";

const PLACES_BASE = "https://places.googleapis.com/v1";
const TIMEOUT_MS = 6000;

export interface PlaceResult {
  name: string;
  lat: number;
  lng: number;
  rating?: number;
  ratingCount?: number;
}

export interface PlacePhoto {
  /** Short-lived image URL on Google's servers (contains no API key). */
  photoUri: string;
  /** Photographer credit Google requires next to the photo. */
  authorName: string | null;
  authorUri: string | null;
}

export function placesKeyConfigured(): boolean {
  const key = env.GOOGLE_PLACES_API_KEY.trim();
  return key.length > 0 && key !== "PLACEHOLDER_NOT_USED_YET";
}

/**
 * First photo for a Google place, or null when there is none, no key is
 * configured, or Google errors (the app then shows its fallback tile).
 */
export async function getPlacePhoto(placeId: string, maxWidthPx = 800): Promise<PlacePhoto | null> {
  if (!placesKeyConfigured()) return null;
  if (!/^[A-Za-z0-9_-]{10,300}$/.test(placeId)) return null;
  const key = env.GOOGLE_PLACES_API_KEY.trim();

  const details = await fetch(`${PLACES_BASE}/places/${placeId}`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "photos" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!details.ok) {
    console.warn(`Places details failed: HTTP ${details.status}`);
    return null;
  }
  const body = (await details.json()) as {
    photos?: { name?: string; authorAttributions?: { displayName?: string; uri?: string }[] }[];
  };
  const photo = body.photos?.[0];
  if (!photo?.name || !/^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/.test(photo.name)) return null;

  const media = await fetch(
    `${PLACES_BASE}/${photo.name}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true`,
    { headers: { "X-Goog-Api-Key": key }, signal: AbortSignal.timeout(TIMEOUT_MS) },
  );
  if (!media.ok) {
    console.warn(`Places photo failed: HTTP ${media.status}`);
    return null;
  }
  const { photoUri } = (await media.json()) as { photoUri?: string };
  if (!photoUri || !photoUri.startsWith("https://")) return null;

  const author = photo.authorAttributions?.[0];
  return {
    photoUri,
    authorName: author?.displayName ?? null,
    authorUri: author?.uri?.startsWith("https://") ? author.uri : null,
  };
}

export async function searchNearbyCoffeeShops(
  _lat: number,
  _lng: number,
  _radiusMi: number,
): Promise<PlaceResult[]> {
  throw new Error("geo.searchNearbyCoffeeShops is stubbed: only photos use Google (AGENTS.md §8)");
}

export async function getPlaceDetails(_placeId: string): Promise<PlaceResult | null> {
  throw new Error("geo.getPlaceDetails is stubbed: only photos use Google (AGENTS.md §8)");
}
