import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

const bodySchema = z.object({
  shopId: z.string().uuid(),
  rating: z.number().int().min(1).max(10),
  orderText: z.string().max(200).optional(),
  note: z.string().max(1000).optional(),
  /** ISO date (YYYY-MM-DD) of the visit — from the "when did you go?" field. */
  visitedAt: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  /** URL returned by POST /reviews/photo — must be one of ours. */
  photoUrl: z.string().regex(/^\/uploads\/[a-f0-9]{24}\.(jpg|png|webp)$/).optional(),
});

export const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS_DIR,
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME[file.mimetype];
      cb(null, `${randomBytes(12).toString("hex")}${ext ?? ".bin"}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    cb(null, file.mimetype in ALLOWED_MIME);
  },
});

export const reviewsRouter = Router();

/** Upload a review photo; returns the URL to reference in POST /reviews. */
reviewsRouter.post(
  "/photo",
  requireAuth,
  upload.single("photo"),
  (req: AuthedRequest, res) => {
    if (!req.file) {
      res.status(400).json({ error: "invalid_request" });
      return;
    }
    res.status(201).json({ photoUrl: `/uploads/${req.file.filename}` });
  },
);

/** Upsert the caller's review; also logs a 'review' interaction for CF. */
reviewsRouter.post(
  "/",
  requireAuth,
  validateBody(bodySchema),
  async (req: AuthedRequest, res) => {
    const { shopId, rating, orderText, note, visitedAt, photoUrl } = req.body as z.infer<
      typeof bodySchema
    >;
    const shopExists = await query<{ id: string }>("SELECT id FROM shops WHERE id = $1", [
      shopId,
    ]);
    if (shopExists.length === 0) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    await query(
      `INSERT INTO reviews (user_id, shop_id, rating, order_text, note, visited_at, photo_url)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id, shop_id) DO UPDATE SET
         rating = EXCLUDED.rating,
         order_text = EXCLUDED.order_text,
         note = EXCLUDED.note,
         visited_at = EXCLUDED.visited_at,
         photo_url = EXCLUDED.photo_url,
         updated_at = now()`,
      [req.userId, shopId, rating, orderText ?? null, note ?? null, visitedAt ?? null, photoUrl ?? null],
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
    `SELECT r.shop_id, r.rating, r.order_text, r.note, r.visited_at, r.photo_url,
            r.updated_at, s.name AS shop_name
     FROM reviews r JOIN shops s ON s.id = r.shop_id
     WHERE r.user_id = $1
     ORDER BY r.updated_at DESC`,
    [req.userId],
  );
  res.json({ reviews: rows });
});

/**
 * Community feed (the chat/feed tab): recent reviews across all users.
 * Reviewer identity is masked — emails are PII (AGENTS.md §8).
 */
reviewsRouter.get("/recent", requireAuth, async (_req: AuthedRequest, res) => {
  const rows = await query<{ email: string } & Record<string, unknown>>(
    `SELECT r.shop_id, r.rating, r.order_text, r.note, r.visited_at, r.photo_url,
            r.updated_at, s.name AS shop_name, u.email
     FROM reviews r
     JOIN shops s ON s.id = r.shop_id
     JOIN users u ON u.id = r.user_id
     ORDER BY r.updated_at DESC
     LIMIT 50`,
  );
  res.json({
    reviews: rows.map(({ email, ...rest }) => ({
      ...rest,
      reviewer: `${email.slice(0, 2)}•••`,
    })),
  });
});
