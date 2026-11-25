/**
 * Preference plumbing shared by the routes: database row → UserPrefs, and the
 * "Recommend me" one-time answers layered on top for a single request.
 * Pure — no DB imports.
 */

import { RANKABLE_FACTORS, type BrewPref, type FoodPref, type NoisePref, type OneTimePrefs, type ParkingNeed, type PrimaryUse, type PriceTier, type RankableFactor, type SeatingPref, type Sweetness, type Transport, type UserPrefs, type WorkNeed } from "./types";

/** v1 drink answers mapped to v2 (onboarding v2 dropped cold brew and split matcha from tea). */
export function normalizeBrewPref(b: BrewPref): BrewPref {
  if (b === "matcha_tea") return "matcha";
  if (b === "cold_brew") return "espresso";
  return b;
}

export interface PrefsRow {
  brew_pref: BrewPref;
  primary_use: PrimaryUse;
  price_tolerance: PriceTier;
  max_distance_mi: string | number;
  dietary: string[];
  needs_wifi_outlets: boolean;
  noise_pref: NoisePref | null;
  work_need: WorkNeed | null;
  transport: Transport | null;
  food_pref: FoodPref | null;
  sweetness: Sweetness | null;
  show_visited: boolean | null;
  parking_need?: ParkingNeed | null;
  brew_prefs?: string[] | null;
  factor_ranking?: string[] | null;
  seating_pref?: SeatingPref | null;
}

export const PREFS_COLUMNS =
  "brew_pref, primary_use, price_tolerance, max_distance_mi, dietary, needs_wifi_outlets, " +
  "noise_pref, work_need, transport, food_pref, sweetness, show_visited, parking_need, brew_prefs, factor_ranking, " +
  "seating_pref";

export function prefsFromRow(r: PrefsRow): UserPrefs {
  const prefs: UserPrefs = {
    brewPref: normalizeBrewPref(r.brew_pref),
    primaryUse: r.primary_use,
    priceTolerance: r.price_tolerance,
    maxDistanceMi: Number(r.max_distance_mi),
    dietary: r.dietary,
    needsWifiOutlets: r.work_need ? r.work_need !== "none" : r.needs_wifi_outlets,
    showVisited: r.show_visited ?? true,
  };
  if (r.noise_pref) prefs.noisePref = r.noise_pref;
  if (r.work_need) prefs.workNeed = r.work_need;
  if (r.transport) prefs.transport = r.transport;
  if (r.food_pref) prefs.foodPref = r.food_pref;
  if (r.sweetness) prefs.sweetness = r.sweetness;
  if (r.parking_need) prefs.parkingNeed = r.parking_need;
  if (r.seating_pref) prefs.seatingPref = r.seating_pref;
  if (r.brew_prefs && r.brew_prefs.length > 0) {
    prefs.brewPrefs = [...new Set(r.brew_prefs.map((b) => normalizeBrewPref(b as BrewPref)))];
  }
  if (r.factor_ranking && r.factor_ranking.length > 0) {
    const known = r.factor_ranking.filter((f): f is RankableFactor =>
      (RANKABLE_FACTORS as readonly string[]).includes(f),
    );
    if (known.length > 0) prefs.factorRanking = known;
  }
  return prefs;
}

/**
 * Saved preferences with this trip's answers on top. Returns a NEW object;
 * the saved preferences are never modified.
 */
export function applyOneTime(saved: UserPrefs, once: OneTimePrefs | undefined): UserPrefs {
  if (!once) return saved;
  const out: UserPrefs = { ...saved, dietary: [...saved.dietary] };
  if (saved.brewPrefs) out.brewPrefs = [...saved.brewPrefs];
  if (saved.factorRanking) out.factorRanking = [...saved.factorRanking];
  if (once.primaryUse) out.primaryUse = once.primaryUse;
  if (once.maxDistanceMi !== undefined) out.maxDistanceMi = once.maxDistanceMi;
  if (once.noisePref) out.noisePref = once.noisePref;
  if (once.workNeed) {
    out.workNeed = once.workNeed;
    out.needsWifiOutlets = once.workNeed !== "none";
  }
  if (once.driving !== undefined) {
    // This trip's answer beats the saved parking answer either way.
    if (once.driving) {
      out.transport = "drive";
      out.parkingNeed = "yes";
    } else {
      if (out.transport === "drive") delete out.transport;
      out.parkingNeed = "no";
    }
  }
  return out;
}
