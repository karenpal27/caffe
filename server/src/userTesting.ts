/**
 * User-testing summary: satisfaction and engagement per algorithm variant.
 * Read by `npm run testing:summary` and GET /admin/user-testing.
 *
 * Small-N caution: with a handful of participants these numbers describe the
 * session, they are not evidence that one algorithm is better.
 */

import { query } from "./db/pool";

export interface VariantSummary {
  variant: string;
  ratings: number;
  raters: number;
  meanRating: number | null;
  /** count of 1★ … 5★ */
  distribution: [number, number, number, number, number];
  taps: number;
  saves: number;
  dismisses: number;
}

export interface RatingRow {
  created_at: string;
  participant: string;
  variant: string;
  rating: number;
  comment: string | null;
  one_time: boolean;
  shop_ids: string[];
}

export async function getUserTestingSummary(): Promise<VariantSummary[]> {
  const ratingRows = await query<{
    variant: string;
    n: string;
    raters: string;
    mean: string | null;
    r1: string; r2: string; r3: string; r4: string; r5: string;
  }>(
    `SELECT variant,
            count(*)::text AS n,
            count(DISTINCT user_id)::text AS raters,
            avg(rating)::text AS mean,
            count(*) FILTER (WHERE rating = 1)::text AS r1,
            count(*) FILTER (WHERE rating = 2)::text AS r2,
            count(*) FILTER (WHERE rating = 3)::text AS r3,
            count(*) FILTER (WHERE rating = 4)::text AS r4,
            count(*) FILTER (WHERE rating = 5)::text AS r5
     FROM feed_ratings GROUP BY variant`,
  );
  const actionRows = await query<{ variant: string; taps: string; saves: string; dismisses: string }>(
    `SELECT variant,
            count(*) FILTER (WHERE type = 'tap')::text AS taps,
            count(*) FILTER (WHERE type = 'save')::text AS saves,
            count(*) FILTER (WHERE type = 'dismiss')::text AS dismisses
     FROM interactions WHERE variant IS NOT NULL GROUP BY variant`,
  );

  const byVariant = new Map<string, VariantSummary>();
  const get = (v: string): VariantSummary => {
    let s = byVariant.get(v);
    if (!s) {
      s = { variant: v, ratings: 0, raters: 0, meanRating: null, distribution: [0, 0, 0, 0, 0], taps: 0, saves: 0, dismisses: 0 };
      byVariant.set(v, s);
    }
    return s;
  };
  for (const r of ratingRows) {
    const s = get(r.variant);
    s.ratings = Number(r.n);
    s.raters = Number(r.raters);
    s.meanRating = r.mean === null ? null : Number(Number(r.mean).toFixed(2));
    s.distribution = [Number(r.r1), Number(r.r2), Number(r.r3), Number(r.r4), Number(r.r5)];
  }
  for (const r of actionRows) {
    const s = get(r.variant);
    s.taps = Number(r.taps);
    s.saves = Number(r.saves);
    s.dismisses = Number(r.dismisses);
  }
  return [...byVariant.values()].sort((a, b) => a.variant.localeCompare(b.variant));
}

/** Every rating, one row each, with a short pseudonymous participant id (no emails). */
export async function getRatingRows(): Promise<RatingRow[]> {
  return query<RatingRow>(
    `SELECT created_at::text, left(user_id::text, 8) AS participant, variant, rating, comment,
            (context IS NOT NULL) AS one_time, shop_ids::text[] AS shop_ids
     FROM feed_ratings ORDER BY created_at`,
  );
}
