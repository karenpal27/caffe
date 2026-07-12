/**
 * Shared types for the recommender core.
 * Everything in server/src/recommender/ is PURE — no DB or network imports
 * (AGENTS.md §6). Data comes in as these shapes; scores come out.
 */

export type BrewPref =
  | "espresso"
  | "pour_over_filter"
  | "milk_based"
  | "matcha_tea"
  | "cold_brew";

export type PrimaryUse = "focus_work" | "social" | "quick_grab";

export type PriceTier = "$" | "$$" | "$$$";

export interface UserPrefs {
  brewPref: BrewPref;
  primaryUse: PrimaryUse;
  priceTolerance: PriceTier;
  maxDistanceMi: number;
  dietary: string[]; // e.g. ["oat", "almond", "soy", "decaf"]
  needsWifiOutlets: boolean;
}

export interface ShopFeatures {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating: number; // 1–5 average
  ratingCount: number;
  price: PriceTier;
  attrs: string[];
  /** Opening hours; null in seed data — context hour checks no-op when absent. */
  hours?: unknown;
}

export interface LatLng {
  lat: number;
  lng: number;
}

/** Minimal interaction record the collaborative module consumes. */
export interface InteractionRecord {
  userId: string;
  shopId: string;
}

/** Per-component normalized scores, kept for the transparency layer. */
export interface Contributions {
  content: number;
  collab: number;
  quality: number;
  context: number;
  /** The distance gate multiplier in [0, 1]. */
  distanceGate: number;
}

export type Confidence = "getting_to_know_you" | "high";

export interface ScoredShop {
  shop: ShopFeatures;
  score: number;
  distanceMi: number;
  reason: string;
  confidence: Confidence;
  contributions: Contributions;
}

export interface RecommendInput {
  prefs: UserPrefs;
  shops: ShopFeatures[];
  /** Caller's live coordinates; omit to fall back to Oxy. */
  location?: LatLng;
  /** n_u — the user's interaction count (drives α). */
  interactionCount: number;
  /** Shop ids this user has interacted with (for item-item CF). */
  userShopIds: string[];
  /** All interactions across users (for co-interaction similarity). */
  allInteractions: InteractionRecord[];
}
