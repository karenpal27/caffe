/**
 * Trust-dynamics simulation (Arm D vs Arm C) — run with: npm run eval:trust
 *
 * Reads data/mock_users/out/sim/eval_seed*.json (data/mock_users/simulate.py) and
 * writes data/mock_users/out/results/trust_results.json + trust_report.md.
 * Charts: python3 ../data/mock_users/plot_trust.py
 *
 *   npm run eval:trust                          # every seed, then the report
 *   npm run eval:trust -- --part eval_seed3.json  # one seed (saved under trust_parts/)
 *   npm run eval:trust -- --report               # report from saved parts only
 *
 * SYNTHETIC USERS: every number here is a simulation / sensitivity analysis.
 * See src/eval/trustReplay.ts for the protocol and src/eval/dynamicTrust.ts for Arm D.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { ARM_D_DEFAULTS } from "../src/eval/dynamicTrust";
import { replayTrust, type ArmReplay, type ArmSpec, type ReplayConfig, type ReplayUser } from "../src/eval/trustReplay";
import type { ShopFeatures } from "../src/recommender/types";

const SIM_DIR = resolve(__dirname, "../../data/mock_users/out/sim");
const OUT_DIR = resolve(__dirname, "../../data/mock_users/out/results");
const PART_DIR = resolve(OUT_DIR, "trust_parts");

const ROUNDS = 15;
const ARMS: ArmSpec[] = [
  { name: "CosRA (λ = 0)", kind: "static", lambda: 0 },
  { name: "C · static λ = 0.5", kind: "static", lambda: 0.5 },
  { name: "D · dynamic, symmetric (κ = 1)", kind: "dynamic", params: { ...ARM_D_DEFAULTS, lossWeight: 1 } },
  { name: "D · dynamic (κ = 2)", kind: "dynamic", params: ARM_D_DEFAULTS },
  { name: "D · dynamic (κ = 4)", kind: "dynamic", params: { ...ARM_D_DEFAULTS, lossWeight: 4 } },
];
const SCENARIOS: { key: string; label: string; cfg: Omit<ReplayConfig, "seed"> }[] = [
  { key: "main", label: "Main: derived trust, catalog-scaled acceptance",
    cfg: { rounds: ROUNDS, historyCut: 0, folds: 5, noisyTrustShare: 0, utilityScale: "catalog" } },
  { key: "noisy", label: "Stress test: half of each user's similar users swapped for random users",
    cfg: { rounds: ROUNDS, historyCut: 0, folds: 5, noisyTrustShare: 0.5, utilityScale: "catalog" } },
  { key: "strict", label: "Sensitivity: stricter users (acceptance scaled to shops in range)",
    cfg: { rounds: ROUNDS, historyCut: 0, folds: 5, noisyTrustShare: 0, utilityScale: "inRange" } },
];

interface SimFile { label: string; seed: number; shops: ShopFeatures[]; users: ReplayUser[] }
type Part = { file: string; seed: number; label: string; scenarios: Record<string, ArmReplay[]> };

function runPart(file: string): Part {
  const sim = JSON.parse(readFileSync(resolve(SIM_DIR, file), "utf8")) as SimFile;
  const scenarios: Record<string, ArmReplay[]> = {};
  for (const sc of SCENARIOS) scenarios[sc.key] = replayTrust(sim.users, sim.shops, ARMS, { ...sc.cfg, seed: sim.seed });
  mkdirSync(PART_DIR, { recursive: true });
  const part = { file, seed: sim.seed, label: sim.label, scenarios };
  writeFileSync(resolve(PART_DIR, file.replace(".json", ".trust.json")), JSON.stringify(part));
  console.error(`done ${file}`);
  return part;
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / (xs.length || 1);
const sd = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
};
const ms = (xs: number[]) => ({ mean: mean(xs), sd: sd(xs) });

function report(parts: Part[]): void {
  const out: Record<string, unknown> = {
    synthetic: true,
    note: "SIMULATION. Simulated users' trust dynamics follow persona_config.json assumptions (kappa, gain, recovery, churn).",
    seeds: parts.map((p) => p.file),
    rounds: ROUNDS,
    armDDefaults: ARM_D_DEFAULTS,
    scenarios: {} as Record<string, unknown>,
  };
  const md: string[] = [
    "# Trust dynamics: Arm D (dynamic λ) vs Arm C (static λ)",
    "",
    "**SYNTHETIC.** 200 simulated new users per seed (0 visits), " + `${parts.length} seeds, ${ROUNDS} rounds, one recommendation per round. ` +
      "Users' trust follows the assumed persona model (loss = κ × gain, partial recovery, churn below a threshold). Mean ± sd across seeds.",
    "",
  ];
  for (const sc of SCENARIOS) {
    const arms: Record<string, unknown> = {};
    md.push(`## ${sc.label}`, "", "| Arm | Final trust | Still using app | Good picks / user | Bad picks / user |", "| --- | --- | --- | --- | --- |");
    ARMS.forEach((arm, a) => {
      const runs = parts.map((p) => p.scenarios[sc.key]![a]!);
      const perRound = (fn: (r: ArmReplay, i: number) => number) =>
        Array.from({ length: ROUNDS }, (_, i) => ms(runs.map((r) => fn(r, i))));
      const row = {
        trust: perRound((r, i) => r.rounds[i]!.trust / r.users),
        retention: perRound((r, i) => r.rounds[i]!.active / r.users),
        goodRate: perRound((r, i) => r.rounds[i]!.good / Math.max(1, r.rounds[i]!.active)),
        lambda: perRound((r, i) => r.rounds[i]!.lambda / Math.max(1, r.rounds[i]!.active)),
        finalRetention: ms(runs.map((r) => 1 - r.churned / r.users)),
        goodPerUser: ms(runs.map((r) => r.goodPicks / r.users)),
        badPerUser: ms(runs.map((r) => r.badPicks / r.users)),
      };
      arms[arm.name] = row;
      const f = (x: { mean: number; sd: number }, d = 3) => `${x.mean.toFixed(d)} ± ${x.sd.toFixed(d)}`;
      md.push(`| ${arm.name} | ${f(row.trust[ROUNDS - 1]!)} | ${f(row.finalRetention)} | ${f(row.goodPerUser, 2)} | ${f(row.badPerUser, 2)} |`);
    });
    (out.scenarios as Record<string, unknown>)[sc.key] = { label: sc.label, config: sc.cfg, arms };
    md.push("");
  }
  writeFileSync(resolve(OUT_DIR, "trust_results.json"), JSON.stringify(out, null, 1));
  writeFileSync(resolve(OUT_DIR, "trust_report.md"), md.join("\n") + "\n");
  console.log(md.join("\n"));
}

// ---------------------------------------------------------------- main
const args = process.argv.slice(2);
const files = readdirSync(SIM_DIR).filter((f) => /^eval_seed\d+\.json$/.test(f)).sort();
if (args[0] === "--part") {
  runPart(args[1]!);
} else if (args[0] === "--report") {
  const parts = files
    .map((f) => resolve(PART_DIR, f.replace(".json", ".trust.json")))
    .filter((p) => existsSync(p))
    .map((p) => JSON.parse(readFileSync(p, "utf8")) as Part);
  if (parts.length === 0) throw new Error("no saved parts — run with --part first");
  report(parts);
} else {
  if (files.length === 0) throw new Error(`no eval_seed*.json in ${SIM_DIR} — run data/mock_users/simulate.py first`);
  report(files.map(runPart));
}
