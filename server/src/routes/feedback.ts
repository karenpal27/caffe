import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

/** In-app ideas/requests form (Settings). Read via the founder dashboard,
 * not exposed back into the app. */
const bodySchema = z.object({
  message: z.string().trim().min(3).max(2000),
});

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
