/**
 * The offline evaluation protocol: hide part of each user's history, ask a
 * strategy to rank shops from what is left, and score how well it recovers the
 * hidden part. Pure — datasets and strategies in, a report out.
 *
 * Two ways to define "the right answer" per user (EvalUser.relevant):
 *  - leave-last-out (default): the user's final history item is hidden and is the
 *    one relevant shop. Needs an ordered history.
 *  - known relevant set: for simulated users whose true favorites are known, pass
 *    `relevant` explicitly; the whole history stays as training.
 *
 * Leakage rule: hidden items never appear in ANY strategy input — not in the
 * user's own history and not in the global interaction log that collaborative
 * methods read. Violating this inflates every collaborative number.
 */

import type { Strategy } from "../recommender/strategies";
import type { InteractionRecord, LatLng, ShopFeatures, UserPrefs } from "../recommender/types";
import {
  catalogCoverage,
  hitRateAtK,
  intraListDiversity,
  mean,
  ndcgAtK,
  precisionAtK,
  recallAtK,
} from "./metrics";

export interface EvalUser {
  id: string;
  prefs: UserPrefs;
  location?: LatLng;
  /** Shops the user interacted with, oldest first. May repeat a shop. */
  history: string[];
  /** Optional explicit relevant set (simulation ground truth). Omit for leave-last-out. */
  relevant?: string[];
  /**
   * Default true. False = the user's training history still feeds the global
   * interaction log (so collaborative methods see it), but the user is not
   * scored. Used to evaluate a cold-start group inside an established population.
   */
  scored?: boolean;
}

export interface EvalDataset {
  /** Label printed in every report, e.g. "catalog 2026-09-29, 200 mock users, seed 42". */
  label: string;
  shops: ShopFeatures[];
  users: EvalUser[];
}

export interface MetricRow {
  users: number;
  precision: number;
  recall: number;
  ndcg: number;
  hitRate: number;
  diversity: number;
  avgDistanceMi: number;
}

export interface StrategyReport {
  strategy: string;
  overall: MetricRow;
  catalogCoverage: number;
  /** Same metrics split by how much training history the user had (the cold-start question). */
  byHistory: Record<string, MetricRow>;
  skippedUsers: number;
}

export interface EvalReport {
  dataset: string;
  k: number;
  strategies: StrategyReport[];
}

/** Cold-start buckets by number of training interactions. */
export const HISTORY_BUCKETS: { label: string; min: number; max: number }[] = [
  { label: "0 (brand new)", min: 0, max: 0 },
  { label: "1-2", min: 1, max: 2 },
  { label: "3-5", min: 3, max: 5 },
  { label: "6-10", min: 6, max: 10 },
  { label: "11+", min: 11, max: Number.POSITIVE_INFINITY },
];

export function bucketFor(n: number): string {
  const b = HISTORY_BUCKETS.find((x) => n >= x.min && n <= x.max);
  return b ? b.label : "unknown";
}

interface Split {
  user: EvalUser;
  train: string[];
  relevant: Set<string>;
}

/** Decide train vs hidden for each user. Users with nothing to hide are skipped. */
export function splitUsers(users: readonly EvalUser[]): { splits: Split[]; skipped: number } {
  const splits: Split[] = [];
  let skipped = 0;
  for (const user of users) {
    if (user.relevant) {
      const relevant = new Set(user.relevant);
      if (relevant.size === 0) { skipped++; continue; }
      splits.push({ user, train: [...user.history], relevant });
      continue;
    }
    const last = user.history[user.history.length - 1];
    if (last === undefined) { skipped++; continue; }
    // Every occurrence of the hidden shop leaves training, so a repeat visit
    // earlier in the history cannot give the answer away.
    const train = user.history.filter((id) => id !== last);
    splits.push({ user, train, relevant: new Set([last]) });
  }
  return { splits, skipped };
}

function emptyRow(): MetricRow {
  return { users: 0, precision: 0, recall: 0, ndcg: 0, hitRate: 0, diversity: 0, avgDistanceMi: 0 };
}

function summarize(rows: Omit<MetricRow, "users">[]): MetricRow {
  if (rows.length === 0) return emptyRow();
  return {
    users: rows.length,
    precision: mean(rows.map((r) => r.precision)),
    recall: mean(rows.map((r) => r.recall)),
    ndcg: mean(rows.map((r) => r.ndcg)),
    hitRate: mean(rows.map((r) => r.hitRate)),
    diversity: mean(rows.map((r) => r.diversity)),
    avgDistanceMi: mean(rows.map((r) => r.avgDistanceMi)),
  };
}

export function evaluate(dataset: EvalDataset, strategies: readonly Strategy[], k = 10): EvalReport {
  const { splits, skipped } = splitUsers(dataset.users);
  // Global log for collaborative methods: TRAINING interactions only (no leakage).
  const allInteractions: InteractionRecord[] = splits.flatMap((s) =>
    s.train.map((shopId) => ({ userId: s.user.id, shopId })),
  );
  const attrsById = new Map(dataset.shops.map((s) => [s.id, s.attrs] as const));

  const reports = strategies.map((strategy): StrategyReport => {
    const perUser: { bucket: string; row: Omit<MetricRow, "users"> }[] = [];
    const lists: string[][] = [];
    for (const { user, train, relevant } of splits) {
      if (user.scored === false) continue;
      const seen = new Set(train);
      const ranked = strategy
        .recommend({
          prefs: user.prefs,
          shops: dataset.shops,
          location: user.location,
          interactionCount: train.length,
          userShopIds: [...seen],
          allInteractions,
        })
        .filter((s) => !seen.has(s.shop.id)); // never credit re-recommending a known shop
      const ids = ranked.map((s) => s.shop.id);
      lists.push(ids);
      perUser.push({
        bucket: bucketFor(train.length),
        row: {
          precision: precisionAtK(ids, relevant, k),
          recall: recallAtK(ids, relevant, k),
          ndcg: ndcgAtK(ids, relevant, k),
          hitRate: hitRateAtK(ids, relevant, k),
          diversity: intraListDiversity(ids, attrsById, k),
          avgDistanceMi: mean(ranked.slice(0, k).map((s) => s.distanceMi)),
        },
      });
    }
    const byHistory: Record<string, MetricRow> = {};
    for (const b of HISTORY_BUCKETS) {
      byHistory[b.label] = summarize(perUser.filter((u) => u.bucket === b.label).map((u) => u.row));
    }
    return {
      strategy: strategy.name,
      overall: summarize(perUser.map((u) => u.row)),
      catalogCoverage: catalogCoverage(lists, dataset.shops.length, k),
      byHistory,
      skippedUsers: skipped,
    };
  });

  return { dataset: dataset.label, k, strategies: reports };
}

const f = (x: number): string => x.toFixed(3);

/** Markdown tables for the thesis appendix: overall, then NDCG by history bucket. */
export function formatReport(report: EvalReport): string {
  const k = report.k;
  const lines = [
    `### ${report.dataset} (k = ${k})`,
    "",
    `| Strategy | Users | NDCG@${k} | Precision@${k} | Recall@${k} | Hit rate@${k} | Coverage | Diversity | Avg distance (mi) |`,
    "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
    ...report.strategies.map(
      (s) =>
        `| ${s.strategy} | ${s.overall.users} | ${f(s.overall.ndcg)} | ${f(s.overall.precision)} | ${f(s.overall.recall)} | ${f(s.overall.hitRate)} | ${f(s.catalogCoverage)} | ${f(s.overall.diversity)} | ${s.overall.avgDistanceMi.toFixed(2)} |`,
    ),
    "",
    `NDCG@${k} by training history (users in bucket):`,
    "",
    `| Strategy | ${HISTORY_BUCKETS.map((b) => b.label).join(" | ")} |`,
    `|---|${HISTORY_BUCKETS.map(() => "---:").join("|")}|`,
    ...report.strategies.map(
      (s) =>
        `| ${s.strategy} | ${HISTORY_BUCKETS.map((b) => {
          const r = s.byHistory[b.label];
          return r && r.users > 0 ? `${f(r.ndcg)} (${r.users})` : "–";
        }).join(" | ")} |`,
    ),
  ];
  return lines.join("\n");
}
