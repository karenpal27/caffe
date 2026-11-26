import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";

/**
 * Shops the user doesn't like: ones they marked "I don't really like this
 * place" and ones they rated under 5/10. Never recommended while listed.
 * Settings → "Shops you didn't like" shows the list; removing a shop there
 * lets it be recommended again.
 */
export const dislikesRouter = Router();

const shopIdOk = (id: string) => z.string().uuid().safeParse(id).success;

dislikesRouter.get("/", requireAuth, async (req: AuthedRequest, res) => {
  const rows = await query(
    `SELECT d.shop_id, d.source, d.created_at, s.name AS shop_name, s.neighborhood,
            (SELECT rv.rating FROM reviews rv
             WHERE rv.user_id = d.user_id AND rv.shop_id = d.shop_id
             ORDER BY rv.created_at DESC, rv.id DESC LIMIT 1) AS my_rating
     FROM shop_dislikes d JOIN shops s ON s.id = d.shop_id
     WHERE d.user_id = $1
     ORDER BY d.created_at DESC`,
    [req.userId],
  );
  res.json({ dislikes: rows });
});

/** "I don't really like this place". */
dislikesRouter.put("/:shopId", requireAuth, async (req: AuthedRequest, res) => {
  const shopId = String(req.params.shopId);
  if (!shopIdOk(shopId)) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const shop = await query("SELECT 1 FROM shops WHERE id = $1", [shopId]);
  if (shop.length === 0) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  await query(
    `INSERT INTO shop_dislikes (user_id, shop_id, source) VALUES ($1, $2, 'explicit')
     ON CONFLICT (user_id, shop_id) DO UPDATE SET source = 'explicit'`,
    [req.userId, shopId],
  );
  res.json({ ok: true });
});

/** Take a shop off the list so it can be recommended again. */
dislikesRouter.delete("/:shopId", requireAuth, async (req: AuthedRequest, res) => {
  const shopId = String(req.params.shopId);
  if (!shopIdOk(shopId)) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  await query("DELETE FROM shop_dislikes WHERE user_id = $1 AND shop_id = $2", [req.userId, shopId]);
  res.json({ ok: true });
});
