/**
 * Preference plumbing shared by the routes: database row → UserPrefs, and the
 * "Recommend me" one-time answers layered on top for a single request.
 * Pure — no DB imports.
 */

import type { BrewPref, FoodPref, NoisePref, OneTimePrefs, ParkingNeed, PrimaryUse, PriceTier, Sweetness, Transport, UserPrefs, WorkNeed } from "./types";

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
}

export const PREFS_COLUMNS =
  "brew_pref, primary_use, price_tolerance, max_distance_mi, dietary, needs_wifi_outlets, " +
  "noise_pref, work_need, transport, food_pref, sweetness, show_visited, parking_need";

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
  return prefs;
}

/**
 * Saved preferences with this trip's answers on top. Returns a NEW object;
 * the saved preferences are never modified.
 */
export function applyOneTime(saved: UserPrefs, once: OneTimePrefs | undefined): UserPrefs {
  if (!once) return saved;
  const out: UserPrefs = { ...saved, dietary: [...saved.dietary] };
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
