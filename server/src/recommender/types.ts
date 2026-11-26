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
export type SeatingPref = "indoor" | "outdoor" | "either";

/** The six drink styles the onboarding offers today (v1 values excluded). */
export const DRINK_OPTIONS = ["espresso", "pour_over_filter", "milk_based", "matcha", "tea", "non_caffeinated"] as const;

/**
 * Things a user can rank by importance in onboarding (optional). Each maps
 * to one group of preference weights in contentBased.ts, except "distance",
 * which tightens or loosens the distance decay.
 */
export const RANKABLE_FACTORS = ["drink", "purpose", "noise", "work", "food", "sweetness", "price", "distance", "parking", "seating"] as const;
export type RankableFactor = (typeof RANKABLE_FACTORS)[number];

export interface UserPrefs {
  /** First (or only) drink picked. Kept for older code and the evaluation. */
  brewPref: BrewPref;
  /**
   * Every drink picked (multi-select). Absent = just brewPref. All six = "All":
   * no drink preference, so drinks don't narrow anything.
   */
  brewPrefs?: BrewPref[];
  /** What matters most, most important first. Absent = equal weights. */
  factorRanking?: RankableFactor[];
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
  /** Indoor or outdoor seating (onboarding v3). Unset or "either" = no preference. */
  seatingPref?: SeatingPref;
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

/**
 * How much evidence backs a pick, lowest to highest (see explain.ts
 * confidenceFor). Mostly how much the user has used Caffe, stepped down one
 * level when this particular pick is clearly weaker than their best match.
 */
export type Confidence = "getting_to_know_you" | "learning" | "fairly_confident" | "high";

export interface ScoredShop {
  shop: ShopFeatures;
  score: number;
  distanceMi: number;
  reason: string;
  confidence: Confidence;
  contributions: Contributions;
  /** For the shop's detail panel: what it's known for and why it fits you. */
  details?: ShopDetails;
}

export interface ShopDetails {
  /** Plain phrases for the shop's rarest features, e.g. "in-house roasting". */
  knownFor: string[];
  /** Each matched feature with the answer it matched, e.g. "you want it quiet". */
  matches: { phrase: string; because: string }[];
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
