import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

const bodySchema = z.object({
  shopId: z.string().uuid(),
  type: z.enum(["view", "tap", "save", "dismiss", "review"]),
});

export const interactionsRouter = Router();

interactionsRouter.post(
  "/",
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const { shopId, type } = req.body as z.infer<typeof bodySchema>;
    const shopExists = await query<{ id: string }>("SELECT id FROM shops WHERE id = $1", [
      shopId,
    ]);
    if (shopExists.length === 0) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    await query(
      "INSERT INTO interactions (user_id, shop_id, type) VALUES ($1, $2, $3)",
      [req.userId, shopId, type],
    );
    res.status(201).json({ ok: true });
  },
);
