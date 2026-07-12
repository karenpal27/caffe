/**
 * shops.city — powers the passport/collections feature (auto-collections
 * per city). Backfilled by latitude: the seed only spans LA metro (~34°N)
 * and Seattle (~47°N); the seed upsert maintains it going forward.
 *
 * feedback — in-app user ideas/requests form (Settings tab).
 * Forward-only.
 */

exports.up = (pgm) => {
  pgm.addColumns("shops", {
    city: { type: "text" },
  });
  pgm.sql(`UPDATE shops SET city = CASE WHEN lat > 40 THEN 'Seattle' ELSE 'Los Angeles' END`);
  pgm.alterColumn("shops", "city", { notNull: true });

  pgm.createTable("feedback", {
    id: { type: "bigserial", primaryKey: true },
    user_id: { type: "uuid", notNull: true, references: "users", onDelete: "CASCADE" },
    message: { type: "text", notNull: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
};

exports.down = false;
