/**
 * User-testing snapshot — run with: npm run testing:summary
 * Prints satisfaction + taps/saves/dismisses per algorithm and writes every
 * rating to data/user_testing/feed_ratings.csv (gitignored: participant data
 * never goes into the repo).
 */

import fs from "node:fs";
import path from "node:path";
import { pool } from "../src/db/pool";
import { getRatingRows, getUserTestingSummary } from "../src/userTesting";

const LABEL: Record<string, string> = { baseline: "A · Hybrid", cosra: "B · CosRA", tecosra: "C · TECosRA", tecosra_explained: "D · TECosRA + taste explanations" };

function csvCell(v: unknown): string {
  const s = Array.isArray(v) ? v.join(" ") : v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function main(): Promise<void> {
  const summary = await getUserTestingSummary();
  if (summary.length === 0) {
    console.log("No user-testing data yet (no feed ratings or variant-tagged interactions).");
  } else {
    console.table(
      summary.map((s) => ({
        algorithm: LABEL[s.variant] ?? s.variant,
        ratings: s.ratings,
        participants: s.raters,
        "mean (1-5)": s.meanRating ?? "—",
        "1★…5★": s.distribution.join(" / "),
        taps: s.taps,
        saves: s.saves,
        dismisses: s.dismisses,
      })),
    );
    console.log("Small N: treat differences as descriptive, not significant.");
  }

  const rows = await getRatingRows();
  const outDir = path.resolve(__dirname, "../../data/user_testing");
  fs.mkdirSync(outDir, { recursive: true });
  const header = ["created_at", "participant", "variant", "rating", "comment", "one_time", "shop_ids"] as const;
  const lines = [header.join(","), ...rows.map((r) => header.map((h) => csvCell(r[h])).join(","))];
  const file = path.join(outDir, "feed_ratings.csv");
  fs.writeFileSync(file, lines.join("\n") + "\n");
  console.log(`${rows.length} ratings written to ${path.relative(process.cwd(), file)}`);
}

main()
  .then(() => pool.end())
  .catch((err) => {
    console.error("testing:summary failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
