import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

/** A review below this (out of 10) means "I didn't like it": the shop is never recommended again. */
export const LOW_RATING_BELOW = 5;

/** One thing ordered on the visit (a drink and a meal can each get their own rating). */
const itemSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["drink", "food"]),
  rating: z.number().int().min(1).max(10).optional(),
});

/** Optional notes on the practical stuff. Every field is optional. */
const amenitiesSchema = z
  .object({
    seating: z.array(z.enum(["indoor", "outdoor"])).max(2).optional(),
    seatingSpace: z.enum(["plenty", "some", "hard_to_find"]).optional(),
    parking: z.enum(["easy", "street", "hard", "didnt_drive"]).optional(),
    wifi: z.enum(["good", "spotty", "none", "didnt_use"]).optional(),
    outlets: z.enum(["plenty", "a_few", "none", "didnt_check"]).optional(),
  })
  .strict();

const fieldsSchema = z.object({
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
  items: z.array(itemSchema).max(6).optional(),
  amenities: amenitiesSchema.optional(),
  /** "I don't really like this place": never recommend it again. */
  dislike: z.boolean().optional(),
});
const bodySchema = fieldsSchema.extend({ shopId: z.string().uuid() });

export const UPLOADS_DIR = path.resolve(__dirname, "../../uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/jpg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

/** Real file type from the first bytes, so the extension can't lie (a HEIC labelled .jpg, say). */
function sniffImage(file: string): ".jpg" | ".png" | ".webp" | null {
  const fd = fs.openSync(file, "r");
  const b = Buffer.alloc(12);
  try {
    fs.readSync(fd, b, 0, 12, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return ".jpg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return ".png";
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return ".webp";
  return null;
}

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS_DIR,
    filename: (_req, file, cb) => {
      const ext = ALLOWED_MIME[file.mimetype];
      cb(null, `${randomBytes(12).toString("hex")}${ext ?? ".bin"}`);
    },
  }),
  limits: { fileSize: MAX_PHOTO_BYTES, files: 1 },
  // Let any image through to the byte check below, which decides for real
  // (phones sometimes label a JPEG oddly, e.g. application/octet-stream).
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype.startsWith("image/") || file.mimetype === "application/octet-stream";
    if (!ok) console.warn(`Photo upload rejected: type ${file.mimetype}`);
    cb(null, ok);
  },
});

/** Multer errors (too big, wrong field) become clear 4xx answers instead of a 500. */
function uploadPhoto(req: Request, res: Response, next: NextFunction): void {
  upload.single("photo")(req, res, (err: unknown) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      console.warn(`Photo upload rejected: ${err.code}`);
      res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({
        error: err.code === "LIMIT_FILE_SIZE" ? "photo_too_large" : "invalid_photo",
      });
      return;
    }
    next(err);
  });
}

/**
 * Keep the dislike list in step with ratings: a review under 5/10 adds the
 * shop (unless it's already there); a later review of 5+ removes a dislike
 * that came from a low rating (never one the user chose themselves).
 */
async function syncLowRatingDislike(userId: string, shopId: string): Promise<void> {
  const [latest] = await query<{ rating: number }>(
    `SELECT rating FROM reviews WHERE user_id = $1 AND shop_id = $2
     ORDER BY created_at DESC, id DESC LIMIT 1`,
    [userId, shopId],
  );
  if (!latest) return;
  if (latest.rating < LOW_RATING_BELOW) {
    await query(
      `INSERT INTO shop_dislikes (user_id, shop_id, source) VALUES ($1, $2, 'low_rating')
       ON CONFLICT (user_id, shop_id) DO NOTHING`,
      [userId, shopId],
    );
  } else {
    await query(
      "DELETE FROM shop_dislikes WHERE user_id = $1 AND shop_id = $2 AND source = 'low_rating'",
      [userId, shopId],
    );
  }
}

/** The review form's "I don't really like this place" box. */
async function markDisliked(userId: string, shopId: string): Promise<void> {
  await query(
    `INSERT INTO shop_dislikes (user_id, shop_id, source) VALUES ($1, $2, 'explicit')
     ON CONFLICT (user_id, shop_id) DO UPDATE SET source = 'explicit'`,
    [userId, shopId],
  );
}

/** Text summary of the items, kept in order_text so older screens still show it. */
function orderTextFor(fields: z.infer<typeof fieldsSchema>): string | null {
  const typed = fields.orderText?.trim();
  if (typed) return typed;
  const names = (fields.items ?? []).map((i) => i.name);
  return names.length > 0 ? names.join(", ").slice(0, 200) : null;
}

const jsonOrNull = (v: unknown) =>
  v === undefined || (Array.isArray(v) && v.length === 0) ? null : JSON.stringify(v);

export const reviewsRouter = Router();

/** Upload a review photo; returns the URL to reference in POST /reviews. */
reviewsRouter.post("/photo", requireAuth, uploadPhoto, (req: AuthedRequest, res) => {
  if (!req.file) {
    console.warn(`Photo upload rejected: no usable file (content-type ${req.headers["content-type"]?.split(";")[0] ?? "none"})`);
    res.status(400).json({ error: "unsupported_photo_type" });
    return;
  }
  const real = sniffImage(req.file.path);
  if (!real) {
    console.warn("Photo upload rejected: not a JPEG, PNG or WebP");
    fs.rmSync(req.file.path, { force: true });
    res.status(400).json({ error: "unsupported_photo_type" });
    return;
  }
  // Name the file after what it really is.
  let filename = req.file.filename;
  if (path.extname(filename) !== real) {
    filename = `${path.basename(filename, path.extname(filename))}${real}`;
    fs.renameSync(req.file.path, path.join(UPLOADS_DIR, filename));
  }
  console.log(`Photo uploaded (${Math.round(req.file.size / 1024)} KB)`);
  res.status(201).json({ photoUrl: `/uploads/${filename}` });
});

/**
 * Add a review for one visit. Each visit is its own review (going back and
 * ordering something different adds another one); also logs a 'review'
 * interaction for CF. Edits go through PUT /reviews/:id instead.
 */
reviewsRouter.post("/", requireAuth, validateBody(bodySchema), async (req: AuthedRequest, res) => {
  const body = req.body as z.infer<typeof bodySchema>;
  const userId = req.userId as string;
  const shopExists = await query<{ id: string }>("SELECT id FROM shops WHERE id = $1", [body.shopId]);
  if (shopExists.length === 0) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const [row] = await query<{ id: string }>(
    `INSERT INTO reviews (user_id, shop_id, rating, order_text, note, visited_at, photo_url, items, amenities)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING id`,
    [
      userId,
      body.shopId,
      body.rating,
      orderTextFor(body),
      body.note ?? null,
      body.visitedAt ?? null,
      body.photoUrl ?? null,
      jsonOrNull(body.items),
      jsonOrNull(body.amenities),
    ],
  );
  await query("INSERT INTO interactions (user_id, shop_id, type) VALUES ($1, $2, 'review')", [
    userId,
    body.shopId,
  ]);
  await syncLowRatingDislike(userId, body.shopId);
  if (body.dislike) await markDisliked(userId, body.shopId);
  res.status(201).json({ ok: true, id: row?.id });
});

/** Edit one of the caller's own reviews. Someone else's review → 404. */
reviewsRouter.put("/:id", requireAuth, validateBody(fieldsSchema), async (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  if (!/^\d{1,18}$/.test(id)) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const body = req.body as z.infer<typeof fieldsSchema>;
  const userId = req.userId as string;
  const updated = await query<{ shop_id: string }>(
    `UPDATE reviews SET
       rating = $3, order_text = $4, note = $5,
       visited_at = COALESCE($6, visited_at), photo_url = $7,
       items = $8, amenities = $9, updated_at = now()
     WHERE id = $1 AND user_id = $2
     RETURNING shop_id`,
    [
      id,
      userId,
      body.rating,
      orderTextFor(body),
      body.note ?? null,
      body.visitedAt ?? null,
      body.photoUrl ?? null,
      jsonOrNull(body.items),
      jsonOrNull(body.amenities),
    ],
  );
  const shopId = updated[0]?.shop_id;
  if (!shopId) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  await syncLowRatingDislike(userId, shopId);
  if (body.dislike) await markDisliked(userId, shopId);
  res.json({ ok: true, id });
});

const REVIEW_COLUMNS = `r.id, r.shop_id, r.rating, r.order_text, r.note, r.visited_at, r.photo_url,
  r.items, r.amenities, r.created_at, r.updated_at, s.name AS shop_name`;

/** The caller's own reviews, newest first, with shop names for display. */
reviewsRouter.get("/mine", requireAuth, async (req: AuthedRequest, res) => {
  const rows = await query(
    `SELECT ${REVIEW_COLUMNS}
     FROM reviews r JOIN shops s ON s.id = r.shop_id
     WHERE r.user_id = $1
     ORDER BY r.created_at DESC, r.id DESC`,
    [req.userId],
  );
  res.json({ reviews: rows });
});

/**
 * Community feed (the chat/feed tab): recent reviews across all users,
 * shown under public usernames (emails stay private, §8). Reviews from
 * sample accounts (npm run seed:samples) carry is_sample so the app labels them.
 */
reviewsRouter.get("/recent", requireAuth, async (_req: AuthedRequest, res) => {
  const rows = await query(
    `SELECT ${REVIEW_COLUMNS}, u.username AS reviewer, u.is_sample
     FROM reviews r
     JOIN shops s ON s.id = r.shop_id
     JOIN users u ON u.id = r.user_id
     ORDER BY r.updated_at DESC
     LIMIT 50`,
  );
  res.json({ reviews: rows });
});

/** Every review of one shop, newest first, paged (the shop page shows 3, then more). */
reviewsRouter.get("/shop/:shopId", requireAuth, async (req: AuthedRequest, res) => {
  const shopId = String(req.params.shopId);
  if (!z.string().uuid().safeParse(shopId).success) {
    res.status(404).json({ error: "not_found" });
    return;
  }
  const limit = Math.min(Math.max(Number(req.query.limit) || 3, 1), 50);
  const offset = Math.max(Number(req.query.offset) || 0, 0);
  const rows = await query(
    `SELECT ${REVIEW_COLUMNS}, u.username AS reviewer, u.is_sample, (r.user_id = $2) AS mine
     FROM reviews r
     JOIN shops s ON s.id = r.shop_id
     JOIN users u ON u.id = r.user_id
     WHERE r.shop_id = $1
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $3 OFFSET $4`,
    [shopId, req.userId, limit, offset],
  );
  const [count] = await query<{ total: string; avg: string | null }>(
    "SELECT count(*)::text AS total, round(avg(rating), 1)::text AS avg FROM reviews WHERE shop_id = $1",
    [shopId],
  );
  res.json({
    reviews: rows,
    total: Number(count?.total ?? 0),
    averageRating: count?.avg != null ? Number(count.avg) : null,
  });
});
