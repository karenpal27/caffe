import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

const bodySchema = z.object({
  shopId: z.string().uuid(),
  rating: z.number().int().min(1).max(10),
  orderText: z.string().max(200).optional(),
  note: z.string().max(1000).optional(),
});

export const reviewsRouter = Router();

/** Upsert the caller's review; also logs a 'review' interaction for CF. */
reviewsRouter.post(
  "/",
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const { shopId, rating, orderText, note } = req.body as z.infer<typeof bodySchema>;
    const shopExists = await query<{ id: string }>("SELECT id FROM shops WHERE id = $1", [
      shopId,
    ]);
    if (shopExists.length === 0) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    await query(
      `INSERT INTO reviews (user_id, shop_id, rating, order_text, note)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id, shop_id) DO UPDATE SET
         rating = EXCLUDED.rating,
         order_text = EXCLUDED.order_text,
         note = EXCLUDED.note,
         updated_at = now()`,
      [req.userId, shopId, rating, orderText ?? null, note ?? null],
    );
    await query(
      "INSERT INTO interactions (user_id, shop_id, type) VALUES ($1, $2, 'review')",
      [req.userId, shopId],
    );
    res.status(201).json({ ok: true });
  },
);

/** The caller's own reviews, newest first, with shop names for display. */
reviewsRouter.get("/mine", requireAuth, async (req: AuthedRequest, res) => {
  const rows = await query(
    `SELECT r.shop_id, r.rating, r.order_text, r.note, r.updated_at, s.name AS shop_name
     FROM reviews r JOIN shops s ON s.id = r.shop_id
     WHERE r.user_id = $1
     ORDER BY r.updated_at DESC`,
    [req.userId],
  );
  res.json({ reviews: rows });
});
