import { pool, query } from "../db/pool";
import { SEED_SHOPS } from "./shops.seed";

/**
 * Idempotent: upserts by unique shop name, so re-running never duplicates.
 * Parameterized only.
 */
async function main(): Promise<void> {
  for (const shop of SEED_SHOPS) {
    // City derived from latitude: seed spans LA metro (~34°N) and Seattle (~47°N).
    const city = shop.lat > 40 ? "Seattle" : "Los Angeles";
    await query(
      `INSERT INTO shops (name, lat, lng, rating, rating_count, price, attrs, city, neighborhood)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (name) DO UPDATE SET
         lat = EXCLUDED.lat,
         lng = EXCLUDED.lng,
         rating = EXCLUDED.rating,
         rating_count = EXCLUDED.rating_count,
         price = EXCLUDED.price,
         attrs = EXCLUDED.attrs,
         city = EXCLUDED.city,
         neighborhood = EXCLUDED.neighborhood`,
      [shop.name, shop.lat, shop.lng, shop.rating, shop.rating_count, shop.price, shop.attrs, city, shop.neighborhood],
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
