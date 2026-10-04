/**
 * Shop catalog adapter: one row of data/shops/clean/shops_model_all.csv → one
 * app shop. Pure — no DB, no file system. The loader (loadCatalog.ts) and the
 * offline evaluation (scripts/sim-eval.ts) both use this, so the app and the
 * evaluation see exactly the same attribute tags.
 *
 * Unknown is never guessed: a field written "unknown" emits no tag.
 */

import type { PriceTier } from "../recommender/types";

export interface CatalogRow {
  shop_id: string;
  name: string;
  brand: string;
  neighborhood: string;
  lat: string;
  lng: string;
  category: string;
  tier: string;
  needs_check: string;
  rating: string;
  rating_count: string;
  price_level: string;
  offering: string;
  wifi: string;
  outdoor_seating: string;
  pet_friendly: string;
  parking_types: string;
  latest_close: string;
  noise_level: string;
  seating_capacity: string;
  vibe_tags: string;
  drink_tags: string;
  serves_tea: string;
  roasts_in_house: string;
}

export interface CatalogShop {
  placeId: string;
  /** Display name, unique across the catalog (see uniqueNames). */
  name: string;
  /** Name as listed, before disambiguation — used to match pre-catalog seed rows. */
  sourceName: string;
  lat: number;
  lng: number;
  rating: number;
  ratingCount: number;
  price: PriceTier;
  attrs: string[];
  city: string;
  neighborhood: string;
  tier: "core" | "fallback";
}

const PRICE: Record<string, PriceTier> = { "1": "$", "2": "$$", "3": "$$$" };

const tags = (s: string): Set<string> =>
  new Set((s ?? "").split("|").filter((t) => t !== "" && t !== "unknown"));

function closesAtOrAfter(hhmm: string, minutes: number): boolean {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm ?? "");
  return m !== null && Number(m[1]) * 60 + Number(m[2]) >= minutes;
}

/** Catalog row → attrs in the recommender's vocabulary (contentBased.ts / explain.ts). */
export function catalogAttrs(r: CatalogRow): string[] {
  const v = tags(r.vibe_tags);
  const d = tags(r.drink_tags);
  const p = tags(r.parking_types);
  const a = new Set<string>();
  const add = (cond: boolean, ...t: string[]) => { if (cond) t.forEach((x) => a.add(x)); };

  add(r.category === "specialty_coffee", "specialty");
  add(r.roasts_in_house === "yes" || r.roasts_in_house === "brand", "roaster");
  add(d.has("espresso"), "espresso_focus");
  add(d.has("pour_over"), "pour_over");
  add(d.has("cold_brew"), "cold_brew");
  add(d.has("seasonal_specialty") || d.has("flavored_lattes"), "signature");
  add(d.has("matcha"), "matcha");
  add(d.has("tea") || r.serves_tea === "yes", "tea");
  add(d.has("non_caffeinated"), "non_caffeinated");
  add(r.category === "cafe_restaurant", "cafe");
  add(r.category === "bakery" || r.category === "donut", "bakery", "pastries");
  add(r.offering === "coffee_plus_pastries", "pastries");
  add(r.offering === "coffee_plus_light_food" || r.offering === "coffee_plus_full_menu", "food");
  add(r.offering === "coffee_plus_full_menu", "full_menu");
  add(["trendy", "artsy", "minimalist", "classy", "bright", "plants"].some((t) => v.has(t)), "aesthetic");
  add(v.has("cozy"), "cozy");
  add(v.has("study_friendly"), "work_friendly");
  add(r.wifi === "yes", "wifi");
  add(r.seating_capacity === "high" || v.has("spacious"), "spacious");
  add(r.seating_capacity === "low" || v.has("small"), "tiny");
  add(r.seating_capacity === "none", "no_seating", "grab_and_go");
  add(v.has("grab_and_go"), "grab_and_go");
  add(r.outdoor_seating === "yes", "outdoor_seating");
  add(v.has("outdoor_patio"), "patio");
  add(closesAtOrAfter(r.latest_close, 19 * 60), "open_late");
  add(r.noise_level === "low", "noise_quiet");
  add(r.noise_level === "medium", "noise_moderate");
  add(r.noise_level === "high", "noise_lively");
  add([...p].some((t) => t.endsWith("_lot") || t.endsWith("_garage")), "parking_lot");
  add([...p].some((t) => t.endsWith("_street")), "parking_street");
  return [...a].sort();
}

/** Names that appear more than once (one brand, two neighborhoods) get "(Neighborhood)" appended. */
export function uniqueNames(rows: readonly CatalogRow[]): Map<string, string> {
  const count = new Map<string, number>();
  for (const r of rows) count.set(r.name, (count.get(r.name) ?? 0) + 1);
  return new Map(rows.map((r) => [r.shop_id, (count.get(r.name) ?? 0) > 1 ? `${r.name} (${r.neighborhood})` : r.name]));
}

export function catalogToShops(rows: readonly CatalogRow[]): CatalogShop[] {
  const names = uniqueNames(rows);
  return rows.map((r) => ({
    placeId: r.shop_id,
    name: names.get(r.shop_id) ?? r.name,
    sourceName: r.name,
    lat: Number(r.lat),
    lng: Number(r.lng),
    // rating is NOT NULL in the schema; a shop with no public rating gets 0 with 0 votes,
    // which the Bayesian prior shrinks to the catalog mean.
    rating: r.rating ? Number(r.rating) : 0,
    ratingCount: r.rating_count ? Math.round(Number(r.rating_count)) : 0,
    // price is NOT NULL; unknown is shown as the catalog's most common tier.
    price: PRICE[r.price_level] ?? "$$",
    attrs: catalogAttrs(r),
    city: r.neighborhood === "Pasadena" ? "Pasadena" : "Los Angeles",
    neighborhood: r.neighborhood,
    tier: r.tier === "core" ? "core" : "fallback",
  }));
}

/** Minimal RFC 4180 CSV parser (quoted fields, embedded commas, quotes and newlines). */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x !== "")) rows.push(row);
  const [header, ...body] = rows;
  if (!header) return [];
  return body.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}
