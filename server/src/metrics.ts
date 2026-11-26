/**
 * Founder metrics — shared by scripts/metrics.ts (CLI snapshot) and the
 * token-guarded GET /admin/metrics endpoint (live dashboard). Read-only.
 *
 * rangeDays scopes the windowed numbers (activity chart, active users,
 * per-variant counts); lifetime totals stay lifetime.
 */

import { query } from "./db/pool";

export interface Metrics {
  generatedAt: string;
  rangeDays: number;
  users: { total: string; last7: string };
  onboarded: string | undefined;
  activeUsers: string | undefined;
  interactionsByType: unknown[];
  byVariant: unknown[];
  reviews: { total: string; avg: string; with_photo: string } | undefined;
  topShops: unknown[];
  cities: unknown[];
  activityByDay: unknown[];
  feedback: unknown[];
  dismissRatePct: string | undefined;
}

export async function getMetrics(rangeDays = 14): Promise<Metrics> {
  // Clamp to sane bounds; 0 means "all time" (10 years is effectively that).
  const days = rangeDays === 0 ? 3650 : Math.min(Math.max(rangeDays, 1), 365);

  const [users] = await query<{ total: string; last7: string }>(
    `SELECT count(*)::text AS total,
            count(*) FILTER (WHERE created_at > now() - interval '7 days')::text AS last7
     FROM users WHERE NOT is_sample`,
  );
  const [onboarded] = await query<{ n: string }>(
    "SELECT count(*)::text AS n FROM user_preferences",
  );
  const [activeUsers] = await query<{ n: string }>(
    `SELECT count(DISTINCT user_id)::text AS n FROM interactions
     WHERE created_at > now() - make_interval(days => $1)`,
    [days],
  );
  const interactionsByType = await query(
    `SELECT type, count(*)::text AS n FROM interactions
     WHERE created_at > now() - make_interval(days => $1)
     GROUP BY type ORDER BY count(*) DESC`,
    [days],
  );
  const byVariant = await query(
    `SELECT coalesce(variant, 'untagged') AS variant, type, count(*)::text AS n
     FROM interactions
     WHERE created_at > now() - make_interval(days => $1)
     GROUP BY 1, 2 ORDER BY 1, 2`,
    [days],
  );
  const [reviews] = await query<{ total: string; avg: string; with_photo: string }>(
    `SELECT count(*)::text AS total,
            coalesce(round(avg(rating), 1), 0)::text AS avg,
            count(photo_url)::text AS with_photo
     FROM reviews r JOIN users u ON u.id = r.user_id
     WHERE NOT u.is_sample`,
  );
  const topShops = await query(
    `SELECT s.name, s.city,
            count(*) FILTER (WHERE i.type = 'save')::text AS saves,
            (SELECT count(*) FROM reviews r JOIN users u ON u.id = r.user_id
             WHERE r.shop_id = s.id AND NOT u.is_sample)::text AS reviews
     FROM shops s LEFT JOIN interactions i ON i.shop_id = s.id
     GROUP BY s.id ORDER BY count(*) FILTER (WHERE i.type = 'save') DESC, s.rating DESC
     LIMIT 10`,
  );
  const cities = await query(
    "SELECT city, count(*)::text AS shops FROM shops GROUP BY city ORDER BY count(*) DESC",
  );
  const activityByDay = await query(
    `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, count(*)::text AS n
     FROM interactions
     WHERE created_at > now() - make_interval(days => $1)
     GROUP BY 1 ORDER BY 1`,
    [days],
  );
  const feedback = await query(
    `SELECT u.username, f.message, to_char(f.created_at, 'YYYY-MM-DD HH24:MI') AS created_at
     FROM feedback f JOIN users u ON u.id = f.user_id
     ORDER BY f.created_at DESC LIMIT 50`,
  );
  const [dismissRate] = await query<{ rate: string }>(
    `SELECT CASE WHEN count(*) = 0 THEN '0'
            ELSE round(100.0 * count(*) FILTER (WHERE type = 'dismiss') / count(*), 1)::text
            END AS rate
     FROM interactions
     WHERE created_at > now() - make_interval(days => $1)`,
    [days],
  );

  return {
    generatedAt: new Date().toISOString(),
    rangeDays,
    users: users ?? { total: "0", last7: "0" },
    onboarded: onboarded?.n,
    activeUsers: activeUsers?.n,
    interactionsByType,
    byVariant,
    reviews,
    topShops,
    cities,
    activityByDay,
    feedback,
    dismissRatePct: dismissRate?.rate,
  };
}
