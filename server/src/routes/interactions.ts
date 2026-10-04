import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { oneTimeSchema } from "./recommendations";

const bodySchema = z.object({
  shopId: z.string().uuid(),
  type: z.enum(["view", "tap", "save", "dismiss", "review"]),
  /** Which algorithm variant served the feed the user acted on — makes the
   * event log the experiment's measurement source. */
  variant: z.string().max(40).optional(),
  /** The "Recommend me" answers in effect when the user acted (null for the normal feed). */
  context: z.object({ oneTime: oneTimeSchema }).strict().optional(),
});

export const interactionsRouter = Router();

/** Shops the caller has saved (latest save wins; dismiss after save hides it). */
interactionsRouter.get("/saved", requireAuth, async (req: AuthedRequest, res) => {
  const rows = await query(
    `SELECT DISTINCT ON (s.id)
       s.id, s.name, s.lat, s.lng, s.rating, s.rating_count, s.price, s.attrs
     FROM interactions i
     JOIN shops s ON s.id = i.shop_id
     WHERE i.user_id = $1 AND i.type = 'save'
       AND NOT EXISTS (
         SELECT 1 FROM interactions d
         WHERE d.user_id = i.user_id AND d.shop_id = i.shop_id
           AND d.type = 'dismiss' AND d.created_at > i.created_at
       )
     ORDER BY s.id, i.created_at DESC`,
    [req.userId],
  );
  res.json({ shops: rows });
});

interactionsRouter.post(
  "/",
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const { shopId, type, variant, context } = req.body as z.infer<typeof bodySchema>;
    const shopExists = await query<{ id: string }>("SELECT id FROM shops WHERE id = $1", [
      shopId,
    ]);
    if (shopExists.length === 0) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    await query(
      "INSERT INTO interactions (user_id, shop_id, type, variant, context) VALUES ($1, $2, $3, $4, $5)",
      [req.userId, shopId, type, variant ?? null, context ? JSON.stringify(context) : null],
    );
    res.status(201).json({ ok: true });
  },
);
