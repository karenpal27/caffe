/**
 * Feature success metrics + scale — the DB side. Read by the token-guarded
 * /admin/features and /admin/scale endpoints. Every query is parameterized
 * (AGENTS.md §2); sample accounts are excluded so seeded reviews never count.
 */

import { query } from "../db/pool";
import {
  METRIC_CATALOG,
  dataReadiness,
  judge,
  type FeatureStatus,
  type Judgement,
  type MetricKey,
  type Readiness,
  type Reading,
} from "./verdict";

/** minimum events on each side of launch before a verdict counts */
const MIN_N = 30;
const DAY_MS = 86_400_000;

type Row = Record<string, string | null>;
const num = (v: string | null | undefined): number | null => (v === null || v === undefined ? null : Number(v));

/** One metric over [start, end), optionally for one algorithm variant. */
export async function readMetric(key: MetricKey, start: Date, end: Date, variant: string | null): Promise<Reading> {
  const p = [start.toISOString(), end.toISOString(), variant];
  // Interactions in the window from real (non-sample) users, optionally one variant.
  const itx = `FROM interactions i JOIN users u ON u.id = i.user_id AND NOT u.is_sample
               WHERE i.created_at >= $1 AND i.created_at < $2 AND ($3::text IS NULL OR i.variant = $3)`;
  switch (key) {
    case "save_rate": {
      const [r] = await query<Row>(
        `SELECT count(*) FILTER (WHERE type = 'save')::text AS num, count(*) FILTER (WHERE type = 'tap')::text AS den ${itx}`, p);
      const den = num(r?.den) ?? 0;
      return { value: den === 0 ? null : (100 * (num(r?.num) ?? 0)) / den, n: den };
    }
    case "dismiss_rate": {
      const [r] = await query<Row>(
        `SELECT count(*) FILTER (WHERE type = 'dismiss')::text AS num,
                count(*) FILTER (WHERE type IN ('tap','save','dismiss'))::text AS den ${itx}`, p);
      const den = num(r?.den) ?? 0;
      return { value: den === 0 ? null : (100 * (num(r?.num) ?? 0)) / den, n: den };
    }
    case "tap_rate": {
      const [r] = await query<Row>(
        `SELECT count(*) FILTER (WHERE type = 'tap')::text AS num, count(*) FILTER (WHERE type = 'view')::text AS den ${itx}`, p);
      const den = num(r?.den) ?? 0;
      return { value: den === 0 ? null : (100 * (num(r?.num) ?? 0)) / den, n: den };
    }
    case "feed_fit": {
      const [r] = await query<Row>(
        `SELECT avg(f.rating)::text AS mean, count(*)::text AS n
         FROM feed_ratings f JOIN users u ON u.id = f.user_id AND NOT u.is_sample
         WHERE f.created_at >= $1 AND f.created_at < $2 AND ($3::text IS NULL OR f.variant = $3)`, p);
      return { value: num(r?.mean), n: num(r?.n) ?? 0 };
    }
    case "reviews_per_user": {
      const [r] = await query<Row>(
        `SELECT (SELECT count(*) FROM reviews rv JOIN users u ON u.id = rv.user_id AND NOT u.is_sample
                 WHERE rv.created_at >= $1 AND rv.created_at < $2)::text AS reviews,
                (SELECT count(DISTINCT i.user_id) ${itx})::text AS users`, p);
      const users = num(r?.users) ?? 0;
      return { value: users === 0 ? null : (num(r?.reviews) ?? 0) / users, n: users };
    }
    case "active_users": {
      const [r] = await query<Row>(`SELECT count(DISTINCT i.user_id)::text AS n ${itx}`, p);
      const n = num(r?.n) ?? 0;
      return { value: n, n };
    }
    case "returning_users": {
      const [r] = await query<Row>(
        `SELECT count(*)::text AS users, count(*) FILTER (WHERE days >= 2)::text AS returning
         FROM (SELECT i.user_id, count(DISTINCT date_trunc('day', i.created_at)) AS days ${itx} GROUP BY i.user_id) t`, p);
      const users = num(r?.users) ?? 0;
      return { value: users === 0 ? null : (100 * (num(r?.returning) ?? 0)) / users, n: users };
    }
  }
}

export interface FeatureRow {
  id: string;
  name: string;
  hypothesis: string;
  primary_metric: MetricKey;
  guardrail_metric: MetricKey | null;
  target_change_pct: string;
  guardrail_tolerance_pct: string;
  variant: string | null;
  launched_at: string | null;
  window_days: number;
  status: FeatureStatus;
  notes: string | null;
  created_at: string;
}

export interface FeatureReport extends FeatureRow, Judgement {
  primary: { before: Reading; after: Reading } | null;
  guardrail: { before: Reading; after: Reading } | null;
  windowEndsOn: string | null;
}

async function report(f: FeatureRow, now = new Date()): Promise<FeatureReport> {
  if (!f.launched_at) {
    return { ...f, primary: null, guardrail: null, windowEndsOn: null, verdict: "planned", primaryGainPct: null, guardrailGainPct: null };
  }
  const launch = new Date(`${f.launched_at}T00:00:00Z`);
  const windowMs = f.window_days * DAY_MS;
  const beforeStart = new Date(launch.getTime() - windowMs);
  const afterEnd = new Date(launch.getTime() + windowMs);
  const readTo = afterEnd < now ? afterEnd : now;

  const read = async (key: MetricKey) => ({
    before: await readMetric(key, beforeStart, launch, f.variant),
    after: await readMetric(key, launch, readTo, f.variant),
  });
  const primary = await read(f.primary_metric);
  const guardrail = f.guardrail_metric ? await read(f.guardrail_metric) : null;

  const j = judge({
    launched: true,
    windowComplete: now >= afterEnd,
    primary: { ...primary, higherIsBetter: METRIC_CATALOG[f.primary_metric].higherIsBetter },
    guardrail: guardrail && f.guardrail_metric
      ? { ...guardrail, higherIsBetter: METRIC_CATALOG[f.guardrail_metric].higherIsBetter }
      : undefined,
    targetChangePct: Number(f.target_change_pct),
    guardrailTolerancePct: Number(f.guardrail_tolerance_pct),
    minN: MIN_N,
  });
  return { ...f, primary, guardrail, windowEndsOn: afterEnd.toISOString().slice(0, 10), ...j };
}

const COLS = `id::text, name, hypothesis, primary_metric, guardrail_metric, target_change_pct::text,
  guardrail_tolerance_pct::text, variant, to_char(launched_at, 'YYYY-MM-DD') AS launched_at,
  window_days, status, notes, to_char(created_at, 'YYYY-MM-DD') AS created_at`;

export async function listFeatures(): Promise<FeatureReport[]> {
  const rows = await query<FeatureRow & Record<string, unknown>>(
    `SELECT ${COLS} FROM feature_metrics ORDER BY (status = 'rolled_back'), created_at DESC, id DESC`,
  );
  const out: FeatureReport[] = [];
  for (const r of rows) out.push(await report(r));
  return out;
}

export interface NewFeature {
  name: string;
  hypothesis: string;
  primary_metric: MetricKey;
  guardrail_metric: MetricKey | null;
  target_change_pct: number;
  guardrail_tolerance_pct: number;
  variant: string | null;
  launched_at: string | null;
  window_days: number;
  notes: string | null;
}

export async function createFeature(f: NewFeature): Promise<string> {
  const [r] = await query<{ id: string }>(
    `INSERT INTO feature_metrics
       (name, hypothesis, primary_metric, guardrail_metric, target_change_pct, guardrail_tolerance_pct,
        variant, launched_at, window_days, status, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CASE WHEN $8::date IS NULL THEN 'planned' ELSE 'live' END, $10)
     RETURNING id::text`,
    [f.name, f.hypothesis, f.primary_metric, f.guardrail_metric, f.target_change_pct, f.guardrail_tolerance_pct,
     f.variant, f.launched_at, f.window_days, f.notes],
  );
  return r!.id;
}

export interface FeaturePatch {
  status?: FeatureStatus;
  launched_at?: string | null;
  notes?: string | null;
}

/**
 * Only status, launch date and notes change after creation — the hypothesis and
 * targets are fixed up front so a result can't be re-defined after the fact.
 * Setting a launch date on a planned feature marks it live.
 */
export async function updateFeature(id: string, p: FeaturePatch): Promise<boolean> {
  const rows = await query<{ id: string }>(
    `UPDATE feature_metrics SET
       status = coalesce($2, CASE WHEN $3::boolean AND $4::date IS NOT NULL AND status = 'planned' THEN 'live' ELSE status END),
       launched_at = CASE WHEN $3::boolean THEN $4::date ELSE launched_at END,
       notes = CASE WHEN $5::boolean THEN $6 ELSE notes END,
       updated_at = now()
     WHERE id = $1 RETURNING id::text`,
    [id, p.status ?? null, "launched_at" in p, p.launched_at ?? null, "notes" in p, p.notes ?? null],
  );
  return rows.length > 0;
}

/* ------------------------------ Scale ------------------------------ */

export interface ScaleReport {
  generatedAt: string;
  users: number;
  newUsers7d: number;
  wau: number;
  mau: number;
  /** WAU ÷ MAU, 0–1 */
  stickiness: number | null;
  interactions7d: number;
  shops: number;
  usersWithHistory: number;
  userShopPairs: number;
  readiness: Readiness;
}

export async function getScale(): Promise<ScaleReport> {
  const [r] = await query<Row>(
    `WITH real_users AS (SELECT id, created_at FROM users WHERE NOT is_sample),
          itx AS (SELECT i.* FROM interactions i JOIN real_users u ON u.id = i.user_id),
          per_user AS (SELECT user_id, count(*) AS n FROM itx GROUP BY user_id)
     SELECT (SELECT count(*) FROM real_users)::text AS users,
            (SELECT count(*) FROM real_users WHERE created_at > now() - interval '7 days')::text AS new7,
            (SELECT count(DISTINCT user_id) FROM itx WHERE created_at > now() - interval '7 days')::text AS wau,
            (SELECT count(DISTINCT user_id) FROM itx WHERE created_at > now() - interval '30 days')::text AS mau,
            (SELECT count(*) FROM itx WHERE created_at > now() - interval '7 days')::text AS itx7,
            (SELECT count(*) FROM shops)::text AS shops,
            (SELECT count(*) FROM per_user WHERE n >= 10)::text AS with_history,
            (SELECT count(*) FROM (SELECT DISTINCT user_id, shop_id FROM itx WHERE type IN ('tap','save','review')) p)::text AS pairs`,
  );
  const v = {
    users: num(r?.users) ?? 0,
    shops: num(r?.shops) ?? 0,
    usersWithHistory: num(r?.with_history) ?? 0,
    userShopPairs: num(r?.pairs) ?? 0,
  };
  const wau = num(r?.wau) ?? 0;
  const mau = num(r?.mau) ?? 0;
  return {
    generatedAt: new Date().toISOString(),
    ...v,
    newUsers7d: num(r?.new7) ?? 0,
    wau,
    mau,
    stickiness: mau === 0 ? null : wau / mau,
    interactions7d: num(r?.itx7) ?? 0,
    readiness: dataReadiness(v),
  };
}
