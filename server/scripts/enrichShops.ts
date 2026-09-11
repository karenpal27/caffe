/**
 * enrichShops.ts — refresh seeded shops' rating / rating_count / hours / price
 * from Google Places, and store each shop's place_id for next time.
 *
 *   Run:  cd server && npx tsx scripts/enrichShops.ts    (or: npm run enrich)
 *
 * Requires a real GOOGLE_PLACES_API_KEY in server/.env. Only fields Google is
 * authoritative on are overwritten; curated seed data (name, attrs, city,
 * coordinates) is left untouched (AGENTS.md §7). Idempotent.
 */

import { pool } from "../src/db/pool";
import { enrichShops } from "../src/services/enrichShops";
import { isPlacesConfigured } from "../src/services/geo";

async function main(): Promise<void> {
  if (!isPlacesConfigured()) {
    console.error(
      "GOOGLE_PLACES_API_KEY is not set to a real key in server/.env — nothing to do.",
    );
    process.exit(1);
  }

  const summary = await enrichShops();
  console.log(
    `Enriched ${summary.updated}/${summary.total} shops.` +
      (summary.unmatched.length ? `\n  Unmatched: ${summary.unmatched.join(", ")}` : "") +
      (summary.failed.length ? `\n  Failed:    ${summary.failed.join(", ")}` : ""),
  );
  await pool.end();
}

main().catch((err) => {
  console.error("Enrichment failed:", err instanceof Error ? err.message : "unknown");
  process.exit(1);
});
