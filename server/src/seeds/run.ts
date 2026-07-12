import { pool, query } from "../db/pool";
import { SEED_SHOPS } from "./shops.seed";

/**
 * Idempotent: upserts by unique shop name, so re-running never duplicates.
 * Parameterized only.
 */
async function main(): Promise<void> {
  for (const shop of SEED_SHOPS) {
    await query(
      `INSERT INTO shops (name, lat, lng, rating, rating_count, price, attrs)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (name) DO UPDATE SET
         lat = EXCLUDED.lat,
         lng = EXCLUDED.lng,
         rating = EXCLUDED.rating,
         rating_count = EXCLUDED.rating_count,
         price = EXCLUDED.price,
         attrs = EXCLUDED.attrs`,
      [shop.name, shop.lat, shop.lng, shop.rating, shop.rating_count, shop.price, shop.attrs],
    );
  }

  const [{ count }] = (await query<{ count: string }>(
    "SELECT count(*)::text AS count FROM shops",
  )) as [{ count: string }];
  console.log(`Seeded ${SEED_SHOPS.length} shops (table now has ${count}).`);
  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
