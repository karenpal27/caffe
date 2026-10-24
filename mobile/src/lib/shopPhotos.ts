/**
 * Local, bundled shop photos (no network, no Google). Photos live in
 * mobile/assets/shops/<slug>.jpg and are registered in assets/shops/index.ts,
 * which `npm run photos` regenerates. A shop with no photo gets the branded
 * fallback tile in ShopPhoto.tsx.
 *
 * Keyed by a slug of the shop NAME (stable across catalog reloads, unlike
 * the database id). Keep shopSlug() identical to the copy in
 * scripts/shop-photos.mjs.
 */

import type { ImageSourcePropType } from "react-native";
import { SHOP_PHOTO_FILES } from "../../assets/shops";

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
