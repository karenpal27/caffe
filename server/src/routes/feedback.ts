import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { oneTimeSchema } from "./recommendations";

/** In-app ideas/requests form (Settings). Read via the founder dashboard,
 * not exposed back into the app. */
const bodySchema = z.object({
  message: z.string().trim().min(3).max(2000),
});

/** User-testing satisfaction rating for one feed. */
const feedRatingSchema = z
  .object({
    variant: z.string().min(1).max(40),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional(),
    shopIds: z.array(z.string().uuid()).max(10).default([]),
    oneTime: oneTimeSchema.optional(),
  })
  .strict();

export const feedbackRouter = Router();

feedbackRouter.post(
  "/",
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const { message } = req.body as z.infer<typeof bodySchema>;
    await query("INSERT INTO feedback (user_id, message) VALUES ($1, $2)", [
      req.userId,
      message,
    ]);
    res.status(201).json({ ok: true });
  },
);

feedbackRouter.post(
  "/feed-rating",
  requireAuth,
  validateBody(feedRatingSchema),
  async (req: AuthedRequest, res) => {
    const { variant, rating, comment, shopIds, oneTime } = req.body as z.infer<
      typeof feedRatingSchema
    >;
    await query(
      `INSERT INTO feed_ratings (user_id, variant, rating, comment, shop_ids, context)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        req.userId,
        variant,
        rating,
        comment && comment.length > 0 ? comment : null,
        shopIds,
        oneTime ? JSON.stringify({ oneTime }) : null,
      ],
    );
    res.status(201).json({ ok: true });
  },
);
