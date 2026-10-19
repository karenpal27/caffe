/**
 * Shared types for the recommender core.
 * Everything in server/src/recommender/ is PURE — no DB or network imports
 * (AGENTS.md §6). Data comes in as these shapes; scores come out.
 */

/**
 * Onboarding v2 drink styles: espresso, pour over, milk-based, matcha, tea,
 * non-caffeinated. "matcha_tea" and "cold_brew" are the v1 answers — kept so
 * older rows and the synthetic users still type-check; the API no longer
 * accepts them (they are mapped to matcha / espresso on the way in).
 */
export type BrewPref =
  | "espresso"
  | "pour_over_filter"
  | "milk_based"
  | "matcha"
  | "tea"
  | "non_caffeinated"
  | "matcha_tea"
  | "cold_brew";

export type PrimaryUse = "focus_work" | "social" | "quick_grab";

export type PriceTier = "$" | "$$" | "$$$";

export type NoisePref = "quiet" | "some_buzz" | "lively" | "any";
export type WorkNeed = "none" | "wifi" | "wifi_outlets";
export type Transport = "walk" | "bike" | "drive" | "transit";
export type FoodPref = "coffee_only" | "pastries" | "meal" | "any";
export type Sweetness = "not_sweet" | "a_little" | "sweet";
export type ParkingNeed = "yes" | "sometimes" | "no";

export interface UserPrefs {
  brewPref: BrewPref;
  primaryUse: PrimaryUse;
  priceTolerance: PriceTier;
  maxDistanceMi: number;
  dietary: string[]; // e.g. ["oat", "almond", "soy", "decaf"]
  needsWifiOutlets: boolean;
  // Onboarding v2. Optional: users onboarded before v2 (and the v1 synthetic
  // users) simply have no answer, which the scorer treats as "no preference".
  noisePref?: NoisePref;
  workNeed?: WorkNeed;
  transport?: Transport;
  foodPref?: FoodPref;
  sweetness?: Sweetness;
  /** Explicit parking answer. Unset = infer from transport (drive → yes). */
  parkingNeed?: ParkingNeed;
  /** false = only recommend places the user has not been to yet. Default true. */
  showVisited?: boolean;
}

/**
 * "Recommend me" one-time answers. They apply to a single request and are
 * never written to user_preferences.
 */
export interface OneTimePrefs {
  primaryUse?: PrimaryUse;
  maxDistanceMi?: number;
  noisePref?: NoisePref;
  /** true = parking matters for this trip. */
  driving?: boolean;
  workNeed?: WorkNeed;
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
