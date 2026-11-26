import { timingSafeEqual } from "node:crypto";
import path from "node:path";
import express, { Router, type Request, type Response, type NextFunction } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { env } from "../config/env";
import { createFeature, getScale, listFeatures, updateFeature } from "../features/featureMetrics";
import { FEATURE_STATUSES, METRIC_CATALOG, METRIC_KEYS } from "../features/verdict";
import { getMetrics } from "../metrics";
import { validateBody, validateParams } from "../middleware/validate";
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

/* ---------------- Feature success metrics + scale ---------------- */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "use YYYY-MM-DD");
const shortText = (max: number) => z.string().trim().min(1).max(max);

const newFeatureSchema = z.object({
  name: shortText(80),
  hypothesis: shortText(400),
  primary_metric: z.enum(METRIC_KEYS),
  guardrail_metric: z.enum(METRIC_KEYS).nullable().default(null),
  target_change_pct: z.number().min(0).max(1000).default(10),
  guardrail_tolerance_pct: z.number().min(0).max(100).default(5),
  variant: z.string().trim().max(40).nullable().default(null),
  launched_at: isoDate.nullable().default(null),
  window_days: z.number().int().min(3).max(90).default(14),
  notes: z.string().trim().max(1000).nullable().default(null),
}).refine((f) => f.guardrail_metric !== f.primary_metric, { message: "guardrail must differ from the primary metric" });

const patchSchema = z.object({
  status: z.enum(FEATURE_STATUSES).optional(),
  launched_at: isoDate.nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
}).strict();

const idParams = z.object({ id: z.string().regex(/^\d{1,18}$/) });

/** The metric catalog, so the dashboard form never hard-codes metric names. */
adminRouter.get("/features/catalog", requireAdminToken, (_req, res) => {
  res.json({ metrics: METRIC_CATALOG, statuses: FEATURE_STATUSES });
});

adminRouter.get("/features", requireAdminToken, async (_req, res) => {
  res.json({ features: await listFeatures() });
});

adminRouter.post("/features", requireAdminToken, validateBody(newFeatureSchema), async (req, res) => {
  const id = await createFeature(req.body);
  res.status(201).json({ id });
});

adminRouter.patch("/features/:id", requireAdminToken, validateParams(idParams), validateBody(patchSchema), async (req, res) => {
  const ok = await updateFeature(String(req.params.id), req.body);
  res.status(ok ? 200 : 404).json(ok ? { ok } : { error: "not_found" });
});

/** Growth + data-volume readiness (when to re-run the algorithm comparison). */
adminRouter.get("/scale", requireAdminToken, async (_req, res) => {
  res.json(await getScale());
});

// The dashboard page itself (no data baked in — everything loads via the
// guarded endpoint above).
adminRouter.use(express.static(path.resolve(__dirname, "../../../dashboard"), { index: "index.html" }));
