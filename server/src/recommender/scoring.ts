/**
 * The blended formula + Bayesian prior + distance decay (AGENTS.md §6.2–6.3).
 * Pure math only.
 */

import type { Contributions, LatLng } from "./types";

/** Oxy fallback center — used only when the caller supplies no location. */
export const OXY_FALLBACK: LatLng = { lat: 34.1278, lng: -118.2117 };

export const DEFAULT_K = 10; // α smoothing constant
export const DEFAULT_M = 50; // Bayesian prior weight
export const DEFAULT_SIGMA_MI = 5; // distance decay σ
export const W_QUALITY = 0.25;
export const W_CONTEXT = 0.15;

const EARTH_RADIUS_MI = 3958.7613;

export function haversineMiles(a: LatLng, b: LatLng): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_MI * Math.asin(Math.sqrt(h));
}

/** α = n_u / (n_u + K): 0 for a brand-new user → 1 as history accumulates. */
export function alpha(interactionCount: number, k: number = DEFAULT_K): number {
  if (interactionCount <= 0) return 0;
  return interactionCount / (interactionCount + k);
}

/**
 * bayesian_rating(s) = (v·R + m·C) / (v + m), on the raw 1–5 scale.
 * Shrinks low-review shops toward the global mean C so a 5.0★ with 2 reviews
 * does not outrank a 4.6★ with 339.
 */
export function bayesianRating(
  ratingCount: number,
  avgRating: number,
  globalMean: number,
  m: number = DEFAULT_M,
): number {
  return (ratingCount * avgRating + m * globalMean) / (ratingCount + m);
}

/** Normalize a 1–5 star value into [0, 1]. */
export function normalizeRating(stars: number): number {
  return Math.min(1, Math.max(0, (stars - 1) / 4));
}

/**
 * Hard cutoff beyond maxRadius, Gaussian decay inside it.
 * distance_gate = 0 if dist > max_radius, else exp(-(dist²) / (2σ²)).
 */
export function distanceGate(
  distMi: number,
  maxRadiusMi: number,
  sigmaMi: number = DEFAULT_SIGMA_MI,
): number {
  if (distMi > maxRadiusMi) return 0;
  return Math.exp(-(distMi ** 2) / (2 * sigmaMi ** 2));
}

/**
 * score(u, s) = distance_gate × [(1-α)·content + α·collab + w_q·quality + w_c·context]
 * All components must already be normalized to [0, 1].
 */
export function blendedScore(c: Contributions, a: number): number {
  return (
    c.distanceGate *
    ((1 - a) * c.content + a * c.collab + W_QUALITY * c.quality + W_CONTEXT * c.context)
  );
}
