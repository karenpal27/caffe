/**
 * Google Places proxy — server-side ONLY (AGENTS.md §8).
 *
 * Uses the Places API (New) v1. The API key is sent in the `X-Goog-Api-Key`
 * REQUEST HEADER, never in a URL/query string, and never leaves the server:
 * the mobile client calls our backend, which calls Google. Do not import this
 * module into anything that reaches the client bundle.
 *
 * The key lives in env.GOOGLE_PLACES_API_KEY. While it is the placeholder the
 * service reports "not configured" (callers should surface 503) rather than
 * making a doomed request. This lets the integration ship on any key (a school
 * account now, a personal one later) with no code change — swapping the key is
 * a single `.env` edit. See AGENTS.md §8 for the migration note.
 *
 * Pure mapping/matching helpers live in placesMapping.ts and are re-exported
 * here so callers have a single import surface.
 */

import { env } from "../config/env";
import {
  type PlaceResult,
  type RawPlace,
  toPlaceResult,
} from "./placesMapping";

export {
  bestNameMatch,
  mapPriceLevel,
  normalizeShopName,
  type PlaceResult,
} from "./placesMapping";

const PLACES_BASE = "https://places.googleapis.com/v1";
const PLACEHOLDER_KEY = "PLACEHOLDER_NOT_USED_YET";
const REQUEST_TIMEOUT_MS = 8000;
const MAX_RADIUS_METERS = 50_000; // Google's hard cap for a nearby-search circle.
const METERS_PER_MILE = 1609.34;

/** Fields we read back — kept minimal to stay on the cheapest SKU tier. */
const PLACE_FIELDS = [
  "id",
  "displayName",
  "location",
  "rating",
  "userRatingCount",
  "priceLevel",
  "regularOpeningHours",
  "currentOpeningHours",
] as const;

/** Thrown when no real key is configured — callers map this to HTTP 503. */
export class PlacesNotConfiguredError extends Error {
  constructor() {
    super("Google Places is not configured (GOOGLE_PLACES_API_KEY is a placeholder)");
    this.name = "PlacesNotConfiguredError";
  }
}

/** Thrown when Google returns an error or the request fails — map to HTTP 502. */
export class PlacesRequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "PlacesRequestError";
  }
}

/** True when a real (non-placeholder) key is present. */
export function isPlacesConfigured(): boolean {
  const key = env.GOOGLE_PLACES_API_KEY;
  return key.length > 0 && key !== PLACEHOLDER_KEY;
}

/** Shared request wrapper: injects the key header, a field mask, and a timeout. */
async function placesFetch(
  path: string,
  fieldMask: string,
  init?: { method?: string; body?: unknown },
): Promise<unknown> {
  if (!isPlacesConfigured()) throw new PlacesNotConfiguredError();

  let res: Response;
  try {
    res = await fetch(`${PLACES_BASE}${path}`, {
      method: init?.method ?? "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY,
        "X-Goog-FieldMask": fieldMask,
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    // Network/timeout — never include the key or full URL in the message.
    throw new PlacesRequestError(
      err instanceof Error && err.name === "TimeoutError" ? "places_timeout" : "places_unreachable",
    );
  }

  if (!res.ok) {
    // Google's error body can echo request context; surface only the status.
    throw new PlacesRequestError(`places_http_${res.status}`, res.status);
  }
  return res.json();
}

/**
 * Live discovery: coffee shops near a point. `radiusMi` is clamped to Google's
 * 50 km cap. Returns [] when Google finds nothing.
 */
export async function searchNearbyCoffeeShops(
  lat: number,
  lng: number,
  radiusMi: number,
): Promise<PlaceResult[]> {
  const radiusMeters = Math.min(Math.max(radiusMi, 0) * METERS_PER_MILE, MAX_RADIUS_METERS);
  const mask = PLACE_FIELDS.map((f) => `places.${f}`).join(",");
  const data = (await placesFetch("/places:searchNearby", mask, {
    method: "POST",
    body: {
      includedTypes: ["coffee_shop", "cafe"],
      maxResultCount: 20,
      rankPreference: "DISTANCE",
      locationRestriction: {
        circle: { center: { latitude: lat, longitude: lng }, radius: radiusMeters },
      },
    },
  })) as { places?: RawPlace[] };

  return (data.places ?? [])
    .map(toPlaceResult)
    .filter((p): p is PlaceResult => p !== null);
}

/** Fetch a single place's details by its Google place id. */
export async function getPlaceDetails(placeId: string): Promise<PlaceResult | null> {
  const mask = PLACE_FIELDS.join(",");
  const raw = (await placesFetch(
    `/places/${encodeURIComponent(placeId)}`,
    mask,
  )) as RawPlace;
  return toPlaceResult(raw);
}
