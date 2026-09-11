/**
 * Enrichment: refresh seeded shops' volatile fields (rating, rating_count,
 * hours, price) from Google Places, and remember each shop's place_id so
 * later runs skip the search step.
 *
 * We only overwrite fields Google is authoritative on. Curated seed data —
 * name, attrs, city, and the shop's own coordinates — is left untouched
 * (AGENTS.md §7). Enrichment is opt-in (a script / admin action), so the
 * seed's deliberate low-review-count prior test cases stay intact until
 * someone deliberately runs it.
 */

import { query } from "../db/pool";
import {
  bestNameMatch,
  getPlaceDetails,
  isPlacesConfigured,
  PlacesNotConfiguredError,
  searchNearbyCoffeeShops,
  type PlaceResult,
} from "./geo";

/** Radius for the initial name-match search around a shop's own coordinates. */
const MATCH_RADIUS_MI = 0.3;

interface ShopLinkRow {
  id: string;
  name: string;
  lat: number;
  lng: number;
  place_id: string | null;
}

export interface EnrichmentSummary {
  total: number;
  updated: number;
  unmatched: string[]; // shop names Google couldn't be matched to
  failed: string[]; // shop names whose lookup errored
}

/** Resolve a single shop to its Google place data (by stored id, else search). */
async function resolvePlace(shop: ShopLinkRow): Promise<PlaceResult | null> {
  if (shop.place_id) {
    return getPlaceDetails(shop.place_id);
  }
  const nearby = await searchNearbyCoffeeShops(shop.lat, shop.lng, MATCH_RADIUS_MI);
  return bestNameMatch(shop.name, nearby) ?? null;
}

/**
 * Enrich every shop (or a single shop by id). Returns a summary; never throws
 * for a single shop's failure — those are collected in `failed` so one bad
 * lookup doesn't abort the batch.
 */
export async function enrichShops(shopId?: string): Promise<EnrichmentSummary> {
  if (!isPlacesConfigured()) throw new PlacesNotConfiguredError();

  const shops = shopId
    ? await query<ShopLinkRow>(
        "SELECT id, name, lat, lng, place_id FROM shops WHERE id = $1",
        [shopId],
      )
    : await query<ShopLinkRow>("SELECT id, name, lat, lng, place_id FROM shops");

  const summary: EnrichmentSummary = {
    total: shops.length,
    updated: 0,
    unmatched: [],
    failed: [],
  };

  for (const shop of shops) {
    let place: PlaceResult | null;
    try {
      place = await resolvePlace(shop);
    } catch (err) {
      // Re-throw the "not configured" case (whole batch is doomed); collect the rest.
      if (err instanceof PlacesNotConfiguredError) throw err;
      summary.failed.push(shop.name);
      continue;
    }

    if (!place) {
      summary.unmatched.push(shop.name);
      continue;
    }

    // COALESCE keeps the existing value when Google omits a field, so a shop
    // with a rating never gets nulled out by a sparse response.
    await query(
      `UPDATE shops SET
         place_id = $2,
         rating = COALESCE($3, rating),
         rating_count = COALESCE($4, rating_count),
         price = COALESCE($5, price),
         hours = COALESCE($6::jsonb, hours),
         place_synced_at = now()
       WHERE id = $1`,
      [
        shop.id,
        place.placeId,
        place.rating ?? null,
        place.ratingCount ?? null,
        place.price ?? null,
        place.hours !== undefined ? JSON.stringify(place.hours) : null,
      ],
    );
    summary.updated += 1;
  }

  return summary;
}
