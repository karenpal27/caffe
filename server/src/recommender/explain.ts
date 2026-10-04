/**
 * The transparency layer (AGENTS.md §6.4). Every scored shop gets:
 * - reason: a short human sentence from the top-contributing features
 * - confidence: "getting_to_know_you" vs "high", derived from α
 * - contributions are attached by the orchestrator; this module words them.
 */

import type { Confidence, Contributions, ShopFeatures } from "./types";

/** Human phrases for the attr tags that can appear in a reason. */
const ATTR_PHRASES: Record<string, string> = {
  espresso_focus: "serious espresso",
  pour_over: "pour-over",
  specialty: "specialty coffee",
  purist: "purist brews",
  roaster: "in-house roasting",
  matcha: "matcha",
  tea: "tea",
  signature: "signature drinks",
  work_friendly: "work-friendly space",
  wifi: "wifi",
  spacious: "room to spread out",
  upstairs_seating: "quiet upstairs seating",
  some_work: "laptop-tolerant seating",
  cozy: "a cozy vibe",
  outdoor_patio: "an outdoor patio",
  outdoor_seating: "outdoor seating",
  patio: "a patio",
  aesthetic: "a beautiful space",
  grab_and_go: "quick grab-and-go",
  tiny: "a tiny counter",
  no_seating: "counter service",
  oat_milk: "oat milk",
  bakery: "fresh bakery",
  food: "real food",
  pastry: "pastries",
  cafe: "café drinks",
  open_late: "late hours",
  cold_brew: "cold brew",
  non_caffeinated: "caffeine-free drinks",
  noise_quiet: "a quiet room",
  noise_moderate: "a steady buzz",
  noise_lively: "a lively room",
  parking_lot: "a parking lot",
  parking_street: "street parking",
  pastries: "pastries",
  full_menu: "a full menu",
};

const ALPHA_HIGH_CONFIDENCE = 0.5;

export function confidenceFor(a: number): Confidence {
  return a >= ALPHA_HIGH_CONFIDENCE ? "high" : "getting_to_know_you";
}

function formatDistance(mi: number): string {
  return mi < 0.1 ? "steps away" : `${mi.toFixed(1)} mi away`;
}

/**
 * e.g. "Because you like pour-over and work-friendly space — 1.2 mi away,
 * 4.8★ from 385 reviews."
 */
export function buildReason(
  shop: ShopFeatures,
  contributions: Contributions,
  distanceMi: number,
  matched: string[],
): string {
  const phrases = matched
    .map((attr) => ATTR_PHRASES[attr])
    .filter((p): p is string => p !== undefined)
    .slice(0, 2);

  const tail = `${formatDistance(distanceMi)}, ${shop.rating.toFixed(1)}★ from ${shop.ratingCount} review${shop.ratingCount === 1 ? "" : "s"}`;

  if (phrases.length > 0) {
    return `Because you like ${phrases.join(" and ")} — ${tail}.`;
  }
  // Nothing content-matched: lead with whichever signal carried the score.
  if (contributions.collab > contributions.quality) {
    return `People with similar taste keep coming back here — ${tail}.`;
  }
  return `A well-loved spot near you — ${tail}.`;
}
