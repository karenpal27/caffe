/**
 * Shop photos, in priority order:
 *  1. Your own bundled photo: mobile/assets/shops/<slug>.jpg, registered in
 *     assets/shops/index.ts by `npm run photos`.
 *  2. A live Google photo via the backend (GET /shops/:id/photo). Not stored:
 *     it's re-fetched each app session, and its credit must be shown.
 *  3. The branded fallback tile in ShopPhoto.tsx.
 *
 * Keyed by a slug of the shop NAME (stable across catalog reloads, unlike
 * the database id). Keep shopSlug() identical to the copy in
 * scripts/shop-photos.mjs.
 */

import { useEffect, useState } from "react";
import type { ImageSourcePropType } from "react-native";
import { SHOP_PHOTO_FILES } from "../../assets/shops";
import { api, type GooglePhoto } from "../api/client";

export function shopSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function shopPhoto(name: string): ImageSourcePropType | null {
  return SHOP_PHOTO_FILES[shopSlug(name)] ?? null;
}

// One request per shop per app session (memory only), so scrolling or
// switching feeds doesn't call Google again for the same shop.
const googlePhotos = new Map<string, Promise<GooglePhoto | null>>();

function fetchGooglePhoto(shopId: string): Promise<GooglePhoto | null> {
  let pending = googlePhotos.get(shopId);
  if (!pending) {
    pending = api.getShopPhoto(shopId).catch(() => null);
    googlePhotos.set(shopId, pending);
  }
  return pending;
}

/** Live Google photo for a shop, or null (none, still loading, or disabled). */
export function useGooglePhoto(shopId: string | undefined, enabled: boolean): GooglePhoto | null {
  const [photo, setPhoto] = useState<GooglePhoto | null>(null);
  useEffect(() => {
    setPhoto(null);
    if (!enabled || !shopId) return;
    let active = true;
    void fetchGooglePhoto(shopId).then((p) => {
      if (active) setPhoto(p);
    });
    return () => {
      active = false;
    };
  }, [shopId, enabled]);
  return photo;
}
