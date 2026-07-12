/**
 * Founder metrics snapshot — run with: npm run metrics
 * Prints a JSON blob consumed by the private analytics dashboard
 * (a Claude Artifact, NOT part of the app). Read-only queries.
 */

import { pool, query } from "../src/db/pool";

async function main(): Promise<void> {
  const [users] = await query<{ total: string; last7: string }>(
    `SELECT count(*)::text AS total,
            count(*) FILTER (WHERE created_at > now() - interval '7 days')::text AS last7
     FROM users`,
  );
  const [onboarded] = await query<{ n: string }>(
    "SELECT count(*)::text AS n FROM user_preferences",
  );
  const [activeUsers] = await query<{ n: string }>(
    `SELECT count(DISTINCT user_id)::text AS n FROM interactions
     WHERE created_at > now() - interval '7 days'`,
  );
  const interactionsByType = await query<{ type: string; n: string }>(
    "SELECT type, count(*)::text AS n FROM interactions GROUP BY type ORDER BY n DESC",
  );
  const byVariant = await query<{ variant: string; type: string; n: string }>(
    `SELECT coalesce(variant, 'untagged') AS variant, type, count(*)::text AS n
     FROM interactions GROUP BY 1, 2 ORDER BY 1, 2`,
  );
  const [reviews] = await query<{ total: string; avg: string; with_photo: string }>(
    `SELECT count(*)::text AS total,
            coalesce(round(avg(rating), 1), 0)::text AS avg,
            count(photo_url)::text AS with_photo
     FROM reviews`,
  );
  const topShops = await query<{ name: string; city: string; saves: string; reviews: string }>(
    `SELECT s.name, s.city,
            count(*) FILTER (WHERE i.type = 'save')::text AS saves,
            (SELECT count(*) FROM reviews r WHERE r.shop_id = s.id)::text AS reviews
     FROM shops s LEFT JOIN interactions i ON i.shop_id = s.id
     GROUP BY s.id ORDER BY count(*) FILTER (WHERE i.type = 'save') DESC, s.rating DESC
     LIMIT 8`,
  );
  const cities = await query<{ city: string; shops: string }>(
    "SELECT city, count(*)::text AS shops FROM shops GROUP BY city",
  );
  const activityByDay = await query<{ day: string; n: string }>(
    `SELECT to_char(date_trunc('day', created_at), 'YYYY-MM-DD') AS day, count(*)::text AS n
     FROM interactions
     WHERE created_at > now() - interval '14 days'
     GROUP BY 1 ORDER BY 1`,
  );
  const feedback = await query<{ username: string; message: string; created_at: string }>(
    `SELECT u.username, f.message, to_char(f.created_at, 'YYYY-MM-DD HH24:MI') AS created_at
     FROM feedback f JOIN users u ON u.id = f.user_id
     ORDER BY f.created_at DESC LIMIT 25`,
  );
  const [dismissRate] = await query<{ rate: string }>(
    `SELECT CASE WHEN count(*) = 0 THEN '0'
            ELSE round(100.0 * count(*) FILTER (WHERE type = 'dismiss') / count(*), 1)::text
            END AS rate
     FROM interactions`,
  );

  console.log(
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        users,
        onboarded: onboarded?.n,
        activeUsers7d: activeUsers?.n,
        interactionsByType,
        byVariant,
        reviews,
        topShops,
        cities,
        activityByDay,
        feedback,
        dismissRatePct: dismissRate?.rate,
      },
      null,
      2,
    ),
  );
  await pool.end();
}

main().catch((err) => {
  console.error("metrics failed:", err);
  process.exit(1);
});
