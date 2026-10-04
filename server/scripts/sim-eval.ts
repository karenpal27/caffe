/**
 * Offline evaluation on the SIMULATED datasets — run with: npm run eval:sim
 *
 * Reads data/mock_users/out/sim/eval_seed*.json (made by data/mock_users/simulate.py)
 * and writes data/mock_users/out/results/sim_report.md + sim_results.json.
 *
 * Three experiments, every one repeated per simulation seed (mean ± sd across seeds):
 *  1. Overall: every user keeps their full simulated history and is scored against
 *     their known relevant set (top-5 unvisited shops by true utility).
 *  2. Cold start: users are split into FOLDS groups. For one group at a time, each
 *     user's history is cut to its first n visits and only that group is scored;
 *     everyone else keeps full history (scored: false), so the new users join an
 *     established population. n = 0, 1, 3, 5, 10.
 *  3. By archetype: full history, scoring one archetype at a time.
 *
 * SYNTHETIC USERS: every number here is a simulation / sensitivity analysis.
 */

import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { popularityStrategy, randomStrategy } from "../src/eval/baselines";
import { evaluate, type EvalDataset, type EvalUser, type MetricRow } from "../src/eval/protocol";
import { trustDiffusionStrategies } from "../src/eval/trustStrategies";
import { STRATEGIES, type Strategy } from "../src/recommender/strategies";
import { catalogToShops, parseCsv, type CatalogRow } from "../src/seeds/catalog";
import type { LatLng, ShopFeatures, UserPrefs } from "../src/recommender/types";

const K = 10;
const FOLDS = 5;
const CUTS = [0, 1, 3, 5, 10];
const LAMBDAS = [0, 0.25, 0.5, 1];
const SIM_DIR = resolve(__dirname, "../../data/mock_users/out/sim");
const OUT_DIR = resolve(__dirname, "../../data/mock_users/out/results");
const CATALOG = resolve(__dirname, "../../data/shops/clean/shops_model_all.csv");

// Shop attrs come from the same adapter the app's catalog loader uses, so the
// evaluation scores exactly the tags the live recommender sees.
const APP_ATTRS = new Map(
  catalogToShops(parseCsv(readFileSync(CATALOG, "utf8")) as unknown as CatalogRow[]).map((s) => [s.placeId, s.attrs]),
);

interface SimUser {
  id: string;
  archetype: string;
  prefs: UserPrefs;
  location: LatLng;
  history: string[];
  relevant: string[];
}
interface SimFile {
  label: string;
  seed: number;
  shops: ShopFeatures[];
  users: SimUser[];
}

type Row = MetricRow & { coverage: number };
const METRICS: (keyof Row)[] = ["ndcg", "precision", "recall", "hitRate", "coverage", "diversity", "avgDistanceMi"];

/** Onboarding ablation: the live app scored with only the v1 questions (brew, use, price, distance, dietary, wifi). */
const V1_KEYS = ["brewPref", "primaryUse", "priceTolerance", "maxDistanceMi", "dietary", "needsWifiOutlets"] as const;
const v1Only = (p: UserPrefs): UserPrefs => {
  const out = {} as UserPrefs;
  for (const k of V1_KEYS) (out as unknown as Record<string, unknown>)[k] = p[k];
  return out;
};

function strategiesFor(users: SimUser[], seed: number): Strategy[] {
  return [
    randomStrategy(seed),
    popularityStrategy,
    { ...STRATEGIES.baseline!, name: "baseline (live app)" },
    {
      name: "live app, v1 questions",
      description: "Live app scored with only the v1 onboarding answers (ablation).",
      recommend: (input) => STRATEGIES.baseline!.recommend({ ...input, prefs: v1Only(input.prefs) }),
    },
    STRATEGIES.explore!,
    ...trustDiffusionStrategies(users, LAMBDAS),
  ];
}

/** Runs evaluate() and returns strategy → overall row (with catalog coverage). */
function run(ds: EvalDataset, strategies: Strategy[]): Map<string, Row> {
  const report = evaluate(ds, strategies, K);
  return new Map(report.strategies.map((s) => [s.strategy, { ...s.overall, coverage: s.catalogCoverage }]));
}

/** Weighted mean of several partial runs (weights = users scored). */
function combine(parts: Map<string, Row>[]): Map<string, Row> {
  const out = new Map<string, Row>();
  for (const name of parts[0]?.keys() ?? []) {
    const rows = parts.map((p) => p.get(name)!).filter((r) => r.users > 0);
    const n = rows.reduce((s, r) => s + r.users, 0);
    const avg = {} as Row;
    for (const m of METRICS) (avg[m] as number) = rows.reduce((s, r) => s + (r[m] as number) * r.users, 0) / (n || 1);
    avg.users = n;
    out.set(name, avg);
  }
  return out;
}

function evalUser(u: SimUser, history = u.history, scored = true): EvalUser {
  // Same prefs object every time: the trust strategies identify users by it.
  return { id: u.id, prefs: u.prefs, location: u.location, history, relevant: u.relevant, scored };
}

// ---------------------------------------------------------------- main
const files = readdirSync(SIM_DIR).filter((f) => /^eval_seed\d+\.json$/.test(f)).sort();
if (files.length === 0) throw new Error(`no eval_seed*.json in ${SIM_DIR} — run data/mock_users/simulate.py first`);

const overall: Map<string, Row>[] = [];
const cold = new Map<number, Map<string, Row>[]>(CUTS.map((n) => [n, []]));
const byArch = new Map<string, Map<string, Row>[]>();
let label = "";

for (const file of files) {
  const sim = JSON.parse(readFileSync(resolve(SIM_DIR, file), "utf8")) as SimFile;
  sim.shops = sim.shops.map((s) => ({ ...s, attrs: APP_ATTRS.get(s.id) ?? s.attrs }));
  label = sim.label.replace(/sim seed \d+/, `sim seeds ${files.length}`);
  const strategies = strategiesFor(sim.users, sim.seed);
  const base = { label: sim.label, shops: sim.shops };

  overall.push(run({ ...base, users: sim.users.map((u) => evalUser(u)) }, strategies));

  for (const n of CUTS) {
    const parts: Map<string, Row>[] = [];
    for (let f = 0; f < FOLDS; f++) {
      const users = sim.users.map((u, i) =>
        i % FOLDS === f ? evalUser(u, u.history.slice(0, n), true) : evalUser(u, u.history, false),
      );
      parts.push(run({ ...base, users }, strategies));
    }
    cold.get(n)!.push(combine(parts));
  }

  for (const arch of [...new Set(sim.users.map((u) => u.archetype))].sort()) {
    const users = sim.users.map((u) => evalUser(u, u.history, u.archetype === arch));
    if (!byArch.has(arch)) byArch.set(arch, []);
    byArch.get(arch)!.push(run({ ...base, users }, strategies));
  }
  console.error(`done ${file}`);
}

// ---------------------------------------------------------------- report
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
const sd = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
};
const stat = (runs: Map<string, Row>[], name: string, m: keyof Row) => {
  const xs = runs.map((r) => r.get(name)![m] as number);
  return { mean: mean(xs), sd: sd(xs) };
};
const fmt = (s: { mean: number; sd: number }, digits = 3) => `${s.mean.toFixed(digits)} ± ${s.sd.toFixed(digits)}`;
const names = [...(overall[0]?.keys() ?? [])];

const lines: string[] = [
  "# Offline evaluation — SIMULATED users",
  "",
  "> **Synthetic users.** These numbers are a simulation / sensitivity analysis, not evidence about real people.",
  "",
  `Dataset: ${label}. k = ${K}. Values are mean ± sd across ${files.length} simulation seeds.`,
  "",
  "## 1. Overall (full simulated history)",
  "",
  `| Strategy | NDCG@${K} | Precision@${K} | Recall@${K} | Hit rate@${K} | Coverage | Diversity | Avg distance (mi) |`,
  "|---|---:|---:|---:|---:|---:|---:|---:|",
  ...names.map(
    (n) =>
      `| ${n} | ${METRICS.map((m) => fmt(stat(overall, n, m), m === "avgDistanceMi" ? 2 : 3)).join(" | ")} |`,
  ),
  "",
  `## 2. Cold start — NDCG@${K} by visits the new user has made`,
  "",
  `New users are scored inside a population whose other members keep full history (${FOLDS} folds).`,
  "",
  `| Strategy | ${CUTS.map((n) => `n = ${n}`).join(" | ")} |`,
  `|---|${CUTS.map(() => "---:").join("|")}|`,
  ...names.map((n) => `| ${n} | ${CUTS.map((c) => fmt(stat(cold.get(c)!, n, "ndcg"))).join(" | ")} |`),
  "",
  `## 3. NDCG@${K} by archetype (full history)`,
  "",
  `| Strategy | ${[...byArch.keys()].join(" | ")} |`,
  `|---|${[...byArch.keys()].map(() => "---:").join("|")}|`,
  ...names.map((n) => `| ${n} | ${[...byArch.values()].map((runs) => fmt(stat(runs, n, "ndcg"))).join(" | ")} |`),
  "",
  "## How to read this",
  "",
  "- A difference counts only if it is larger than the ± spread across seeds.",
  "- `random` is the floor; `popular` is the non-personalized bar to beat.",
  "- Coverage = share of the catalog appearing in anyone's top 10; low coverage with high NDCG means a method wins by recommending the same few shops.",
  "- `cosra` is TECosRA with λ = 0. The λ rows show what derived trust adds; a flat line means trust adds little.",
  "",
];

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(resolve(OUT_DIR, "sim_report.md"), lines.join("\n"));
const toObj = (runs: Map<string, Row>[]) =>
  Object.fromEntries(names.map((n) => [n, Object.fromEntries(METRICS.map((m) => [m, stat(runs, n, m)]))]));
writeFileSync(
  resolve(OUT_DIR, "sim_results.json"),
  JSON.stringify(
    {
      synthetic: true,
      dataset: label,
      k: K,
      seeds: files,
      overall: toObj(overall),
      coldStart: Object.fromEntries(CUTS.map((n) => [n, toObj(cold.get(n)!)])),
      byArchetype: Object.fromEntries([...byArch].map(([a, runs]) => [a, toObj(runs)])),
    },
    null,
    2,
  ),
);
console.log(lines.join("\n"));
