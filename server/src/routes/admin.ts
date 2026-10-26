import { timingSafeEqual } from "node:crypto";
import path from "node:path";
import express, { Router, type Request, type Response, type NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env";
import { getMetrics } from "../metrics";
import { getRatingRows, getUserTestingSummary } from "../userTesting";

/**
 * Founder-only surface. Never referenced by the mobile app.
 * - When ADMIN_TOKEN is unset every route here returns 503 (fail-safe off).
 * - The static dashboard page is harmless without a token; the data
 *   endpoint requires the x-admin-token header (constant-time compare).
 */

const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

function requireAdminToken(req: Request, res: Response, next: NextFunction): void {
  // Local development: the server only listens on this machine, so skip the
  // token (user request). Production keeps the full check — deploying with
  // NODE_ENV=production and no ADMIN_TOKEN fails safe to 503.
  if (env.NODE_ENV === "development") {
    next();
    return;
  }
  const configured = env.ADMIN_TOKEN;
  if (!configured) {
    res.status(503).json({ error: "admin_disabled" });
    return;
  }
  const provided = String(req.header("x-admin-token") ?? "");
  const a = Buffer.from(provided);
  const b = Buffer.from(configured);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  next();
}

export const adminRouter = Router();
adminRouter.use(adminLimiter);

adminRouter.get("/metrics", requireAdminToken, async (req, res) => {
  const raw = String(req.query.range ?? "14");
  const range = raw === "all" ? 0 : Number.parseInt(raw, 10);
  if (Number.isNaN(range) || range < 0 || range > 365) {
    res.status(400).json({ error: "invalid_range" });
    return;
  }
  res.json(await getMetrics(range));
});

/**
 * Satisfaction + engagement per algorithm variant (user testing), plus every
 * feed rating (pseudonymous participant id, no emails) for the comments list.
 */
adminRouter.get("/user-testing", requireAdminToken, async (_req, res) => {
  const [variants, rows] = await Promise.all([getUserTestingSummary(), getRatingRows()]);
  const ratings = rows.map(({ shop_ids, ...r }) => ({ ...r, shops_shown: shop_ids.length }));
  res.json({ variants, ratings });
});

// The dashboard page itself (no data baked in — everything loads via the
// guarded endpoint above).
adminRouter.use(express.static(path.resolve(__dirname, "../../../dashboard"), { index: "index.html" }));
