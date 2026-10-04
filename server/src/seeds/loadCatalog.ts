/**
 * Loads the shop catalog (data/shops/clean/shops_model_all.csv) into `shops`.
 * Run with: npm run seed            (or: npm run seed -- --dry-run)
 *
 * Rules (from data/shops/PHASE_E_shop_ingest.md):
 *  - Never DELETE a shop row: interactions and reviews reference shops.id with
 *    ON DELETE CASCADE, so deleting would destroy user history.
 *  - A catalog shop matches an existing row by place_id, else by name
 *    (case-insensitive, so the original seed rows keep their ids). Matched rows
 *    are updated, unmatched ones inserted.
 *  - Rows that are not in the catalog (the old Seattle / Downtown LA / Silver Lake
 *    seed shops) are set active = false: hidden from the app, history kept.
 * One transaction, parameterized queries only, idempotent.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pool } from "../db/pool";
import { catalogToShops, parseCsv, type CatalogRow } from "./catalog";

const CATALOG = resolve(__dirname, "../../../data/shops/clean/shops_model_all.csv");

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const shops = catalogToShops(parseCsv(readFileSync(CATALOG, "utf8")) as unknown as CatalogRow[]);
  const client = await pool.connect();
  const stats = { updated: 0, inserted: 0, deactivated: [] as string[] };
  try {
    await client.query("BEGIN");
    for (const s of shops) {
      const { rows: found } = await client.query<{ id: string }>(
        `SELECT id FROM shops WHERE place_id = $1
         UNION ALL
         SELECT id FROM shops WHERE place_id IS NULL AND lower(name) IN (lower($2), lower($3))
         LIMIT 1`,
        [s.placeId, s.name, s.sourceName],
      );
      const values = [s.name, s.lat, s.lng, s.rating, s.ratingCount, s.price, s.attrs, s.city,
        s.placeId, s.neighborhood, s.tier];
      if (found[0]) {
        await client.query(
          `UPDATE shops SET name = $1, lat = $2, lng = $3, rating = $4, rating_count = $5, price = $6,
             attrs = $7, city = $8, place_id = $9, neighborhood = $10, tier = $11, active = true
           WHERE id = $12`,
          [...values, found[0].id],
        );
        stats.updated++;
      } else {
        await client.query(
          `INSERT INTO shops (name, lat, lng, rating, rating_count, price, attrs, city,
             place_id, neighborhood, tier, active)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true)`,
          values,
        );
        stats.inserted++;
      }
    }
    const { rows: hidden } = await client.query<{ name: string }>(
      `UPDATE shops SET active = false
       WHERE active AND (place_id IS NULL OR NOT (place_id = ANY($1::text[])))
       RETURNING name`,
      [shops.map((s) => s.placeId)],
    );
    stats.deactivated = hidden.map((h) => h.name);
    await client.query(dryRun ? "ROLLBACK" : "COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  const { rows: [count] } = await pool.query<{ active: string; total: string }>(
    "SELECT count(*) FILTER (WHERE active)::text AS active, count(*)::text AS total FROM shops",
  );
  console.log(
    `${dryRun ? "[dry run — nothing written] " : ""}catalog ${shops.length} shops: ` +
      `${stats.updated} updated, ${stats.inserted} inserted, ${stats.deactivated.length} hidden` +
      (stats.deactivated.length ? ` (${stats.deactivated.join(", ")})` : "") +
      `. Table: ${count?.active} active of ${count?.total}.`,
  );
  await pool.end();
}

main().catch((err) => {
  console.error("Catalog load failed:", err);
  process.exit(1);
});
