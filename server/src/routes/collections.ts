import { Router } from "express";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";

/**
 * Passport collections: auto-collections per city. "Visited" = the user
 * reviewed the shop; "saved" = ♥ without a later dismiss.
 */
export const collectionsRouter = Router();

collectionsRouter.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const rows = await query(
    `SELECT s.city,
            count(*)::int AS total_shops,
            count(r.rating)::int AS visited,
            count(*) FILTER (
              WHERE EXISTS (
                SELECT 1 FROM interactions i
                WHERE i.user_id = $1 AND i.shop_id = s.id AND i.type = 'save'
              )
            )::int AS saved
     FROM shops s
     LEFT JOIN LATERAL (
       -- Latest review only: a shop reviewed on several visits counts once.
       SELECT rv.rating FROM reviews rv
       WHERE rv.shop_id = s.id AND rv.user_id = $1
       ORDER BY rv.created_at DESC, rv.id DESC LIMIT 1
     ) r ON true
     WHERE s.active OR r.rating IS NOT NULL -- hidden shops stay only in passports that visited them
     GROUP BY s.city
     ORDER BY visited DESC, s.city`,
    [req.userId],
  );
  res.json({ collections: rows });
});

/** Shops in one city with the caller's visited/saved/rating status. */
collectionsRouter.get("/:city", requireAuth, async (req: AuthedRequest, res) => {
  const city = String(req.params.city).slice(0, 80);
  const rows = await query(
    `SELECT s.id, s.name, s.lat, s.lng, s.rating, s.rating_count, s.price, s.attrs,
            r.rating AS my_rating,
            EXISTS (
              SELECT 1 FROM interactions i
              WHERE i.user_id = $1 AND i.shop_id = s.id AND i.type = 'save'
            ) AS saved
     FROM shops s
     LEFT JOIN LATERAL (
       -- Latest review only: a shop reviewed on several visits counts once.
       SELECT rv.rating FROM reviews rv
       WHERE rv.shop_id = s.id AND rv.user_id = $1
       ORDER BY rv.created_at DESC, rv.id DESC LIMIT 1
     ) r ON true
     WHERE s.city = $2 AND (s.active OR r.rating IS NOT NULL)
     ORDER BY r.rating DESC NULLS LAST, s.rating DESC`,
    [req.userId, city],
  );
  res.json({ city, shops: rows });
});
