/**
 * The transparency layer (AGENTS.md §6.4). Every scored shop gets:
 * - reason: a short human sentence from the top-contributing features
 * - confidence: four levels from α, stepped down for weaker-than-usual matches
 * - contributions are attached by the orchestrator; this module words them.
 */

import { matchedAttrs, rarity, type MatchedAttr, type VectorGroup } from "./contentBased";
import type { Confidence, Contributions, ShopDetails, ShopFeatures, UserPrefs } from "./types";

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

/** Lowest to highest. */
export const CONFIDENCE_LEVELS: readonly Confidence[] = ["getting_to_know_you", "learning", "fairly_confident", "high"];

/**
 * α thresholds (α = n/(n+10), n = the user's taps, saves, dismissals and
 * reviews): under 3 interactions → getting to know you, 3–6 → learning your
 * taste, 7–14 → fairly confident, 15+ → high.
 */
const ALPHA_STEPS = [0.2, 0.4, 0.6] as const;

/**
 * Confidence for one card. The level comes from how much the user has used
 * Caffe; a pick under 80% of the user's best match is stepped down one level, so the tag differs across cards and says something
 * about this shop, not only about the user.
 */
export function confidenceFor(a: number, weakerMatch = false): Confidence {
  let level = ALPHA_STEPS.filter((t) => a >= t).length;
  if (weakerMatch) level = Math.max(0, level - 1);
  return CONFIDENCE_LEVELS[level]!;
}

/** A pick under this share of the user's best match counts as a weaker match. */
export const WEAKER_MATCH_SHARE = 0.8;

/** True when this match is clearly below the user's best one (stepped down a level). */
export function isWeakerMatch(match: number, best: number): boolean {
  return best > 0 && match < WEAKER_MATCH_SHARE * best;
}

function formatDistance(mi: number): string {
  return mi < 0.1 ? "steps away" : `${mi.toFixed(1)} mi away`;
}

function ratingTail(shop: ShopFeatures, distanceMi: number): string {
  return `${formatDistance(distanceMi)}, ${shop.rating.toFixed(1)}★ from ${shop.ratingCount} review${shop.ratingCount === 1 ? "" : "s"}`;
}

/**
 * How a reason opens, by which of the user's answers the strongest match came
 * from. Openers name the user's own answer, so two people see different
 * sentences for the same shop, and one person sees different openers across
 * shops (each shop's strongest match differs).
 */
function opener(group: VectorGroup, prefs: UserPrefs): string {
  switch (group) {
    case "drink":
      return "For what you drink";
    case "purpose":
      return prefs.primaryUse === "focus_work"
        ? "Set up for studying"
        : prefs.primaryUse === "social"
          ? "Good for hanging out"
          : "Easy in and out";
    case "noise":
      return prefs.noisePref === "quiet"
        ? "Quiet, like you asked"
        : prefs.noisePref === "lively"
          ? "Lively, like you asked"
          : "The noise level you asked for";
    case "work":
      return "For getting work done";
    case "food":
      return prefs.foodPref === "meal" ? "If you're hungry" : "With something to eat";
    case "sweetness":
      return prefs.sweetness === "not_sweet" ? "For coffee without the sugar" : "For your sweet tooth";
    case "parking":
      return "Easy if you're driving";
    case "seating":
      return prefs.seatingPref === "outdoor" ? "Outdoor seating, like you asked" : "Room to sit inside";
    case "dietary":
      return "Has what you need";
    case "price":
    case "distance":
      return "Fits your answers";
  }
}

/** A tag counts as distinctive when fewer than this share of shops have it. */
const DISTINCTIVE_SHARE = 0.35;
/** Rare in the catalog but not interesting to call out. */
const NOT_STANDOUT = new Set(["cafe", "wifi", "some_work", "parking_street", "noise_moderate"]);
/** Matches weaker than this (e.g. "aesthetic" via matcha) are never shown. */
const MIN_SHOWN_WEIGHT = 0.4;

/** Matched features worth saying out loud, strongest first. */
function showable(matched: MatchedAttr[]): MatchedAttr[] {
  return matched.filter((m) => ATTR_PHRASES[m.attr] !== undefined && m.weight >= MIN_SHOWN_WEIGHT);
}

/**
 * What makes this shop different from the rest of the catalog, rarest first,
 * whether or not it matched the user. Drives "Stands out for" and the detail
 * screen's "Known for" panel.
 */
export function standoutAttrs(
  shop: ShopFeatures,
  freq: ReadonlyMap<string, number>,
  shopCount: number,
  exclude: ReadonlySet<string> = new Set(),
): string[] {
  if (shopCount === 0) return [];
  return [...new Set(shop.attrs)]
    .filter((a) => ATTR_PHRASES[a] !== undefined && !exclude.has(a) && !NOT_STANDOUT.has(a))
    .filter((a) => (freq.get(a) ?? 0) / shopCount < DISTINCTIVE_SHARE)
    .sort((x, y) => rarity(y, freq, shopCount) - rarity(x, freq, shopCount) || x.localeCompare(y));
}

export function phraseFor(attr: string): string | undefined {
  return ATTR_PHRASES[attr];
}

export interface ReasonContext {
  prefs: UserPrefs;
  freq: ReadonlyMap<string, number>;
  shopCount: number;
  /**
   * Features named on the last few cards. A shop whose top match is one of
   * these leads with its next-best real match instead, so a feed doesn't
   * open every card the same way. Updated by buildReason / fitSuffix.
   */
  recentLeads?: string[];
}

/** Keep the last this-many card leads. */
const RECENT_LEADS = 2;

/** Pick up to two matches, preferring ones the last cards didn't already say. */
function pickShown(matched: MatchedAttr[], ctx?: ReasonContext): MatchedAttr[] {
  const pool = showable(matched);
  if (pool.length === 0) return [];
  const recent = ctx?.recentLeads ?? [];
  const top = pool[0]!;
  // Only reach past the top match for one at least 40% as strong: varied, never invented.
  const strongEnough = (m: MatchedAttr) => m.strength >= 0.4 * top.strength;
  const lead = pool.find((m) => !recent.includes(m.attr) && strongEnough(m)) ?? top;
  const second =
    pool.find((m) => m !== lead && !recent.includes(m.attr) && strongEnough(m)) ??
    pool.find((m) => m !== lead);
  const shown = second ? [lead, second] : [lead];
  if (ctx) ctx.recentLeads = [...recent, ...shown.map((m) => m.attr)].slice(-2 * RECENT_LEADS);
  return shown;
}

/**
 * Explanation v2 (user-testing feedback, Nov 2026): opens with the user's own
 * answer behind the strongest match, names up to two matched features
 * (rarity-weighted, so common ones like wifi stop leading every card), adds
 * one thing the shop stands out for, then distance and rating.
 *
 * e.g. "Quiet, like you asked: a quiet room and in-house roasting. Stands out
 * for an outdoor patio — 0.8 mi away, 4.6★ from 107 reviews."
 */
export function buildReason(
  shop: ShopFeatures,
  contributions: Contributions,
  distanceMi: number,
  matched: MatchedAttr[],
  ctx?: ReasonContext,
): string {
  const shown = pickShown(matched, ctx);
  const tail = ratingTail(shop, distanceMi);
  const standout = ctx
    ? standoutAttrs(shop, ctx.freq, ctx.shopCount, new Set(shown.map((m) => m.attr)))[0]
    : undefined;
  const standoutText = standout ? ` Stands out for ${ATTR_PHRASES[standout]}` : "";

  if (shown.length > 0) {
    const lead = ctx ? opener(shown[0]!.group, ctx.prefs) : "Because you like";
    const list = shown.map((m) => ATTR_PHRASES[m.attr]).join(" and ");
    const sep = ctx ? ": " : " ";
    return standoutText
      ? `${lead}${sep}${list}.${standoutText} — ${tail}.`
      : `${lead}${sep}${list} — ${tail}.`;
  }
  // Nothing content-matched: lead with whichever signal carried the score.
  const base =
    contributions.collab > contributions.quality
      ? "People with similar taste keep coming back here"
      : "A well-loved spot near you";
  return standoutText ? `${base}.${standoutText} — ${tail}.` : `${base} — ${tail}.`;
}

/**
 * For the graph-only rankers (CosRA / TECosRA): their ranking reason stays
 * as is, and this adds what the shop has that matches the user's answers.
 * Worded "also" because those answers did not drive this ranking.
 */
export function fitSuffix(shop: ShopFeatures, ctx: ReasonContext): string {
  const shown = pickShown(matchedAttrs(ctx.prefs, shop, ctx.freq, ctx.shopCount), ctx);
  const standout = standoutAttrs(shop, ctx.freq, ctx.shopCount, new Set(shown.map((m) => m.attr)))[0];
  const parts: string[] = [];
  if (shown.length > 0) parts.push(`Also fits your answers: ${shown.map((m) => ATTR_PHRASES[m.attr]).join(" and ")}.`);
  if (standout) parts.push(`Stands out for ${ATTR_PHRASES[standout]}.`);
  return parts.length > 0 ? ` ${parts.join(" ")}` : "";
}

const DRINK_WORDS: Record<string, string> = {
  espresso: "espresso",
  pour_over_filter: "pour-over",
  milk_based: "milk drinks",
  matcha: "matcha",
  tea: "tea",
  non_caffeinated: "non-caffeinated drinks",
  matcha_tea: "matcha and tea",
  cold_brew: "cold brew",
};

/** The user's answer behind a matched feature, in their words. */
function becauseFor(group: VectorGroup, prefs: UserPrefs): string {
  switch (group) {
    case "drink": {
      const drinks = prefs.brewPrefs && prefs.brewPrefs.length > 0 ? prefs.brewPrefs : [prefs.brewPref];
      return `you drink ${drinks.map((d) => DRINK_WORDS[d] ?? d).join(", ")}`;
    }
    case "purpose":
      return prefs.primaryUse === "focus_work"
        ? "you go to study or work"
        : prefs.primaryUse === "social"
          ? "you go to hang out"
          : "you like to grab and go";
    case "noise":
      return prefs.noisePref === "quiet" ? "you want it quiet" : prefs.noisePref === "lively" ? "you like it lively" : "you like some buzz";
    case "work":
      return prefs.workNeed === "wifi_outlets" ? "you need wifi and outlets" : "you need wifi";
    case "food":
      return prefs.foodPref === "meal" ? "you want a real meal" : "you like pastries";
    case "sweetness":
      return prefs.sweetness === "not_sweet" ? "you skip the sugar" : "you like it sweet";
    case "parking":
      return "you need parking";
    case "seating":
      return prefs.seatingPref === "outdoor" ? "you like sitting outside" : "you like sitting inside";
    case "dietary":
      return `you need ${prefs.dietary.join(", ")}`;
    case "price":
      return "your budget";
    case "distance":
      return "how far you'll go";
  }
}

/** Detail-panel data: what the shop is known for and why it fits this user. */
export function detailsFor(shop: ShopFeatures, matched: MatchedAttr[], ctx: ReasonContext): ShopDetails {
  const matches = showable(matched)
    .slice(0, 5)
    .map((m) => ({ phrase: ATTR_PHRASES[m.attr]!, because: becauseFor(m.group, ctx.prefs) }));
  const knownFor = standoutAttrs(shop, ctx.freq, ctx.shopCount)
    .slice(0, 3)
    .map((a) => ATTR_PHRASES[a]!);
  return { knownFor, matches };
}
