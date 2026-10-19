/**
 * feed_ratings — user-testing satisfaction: "How well do these picks fit?"
 * One row per rating a participant gives a feed, tagged with the algorithm
 * variant that produced it, so satisfaction can be compared per algorithm.
 *  - rating: 1 (not at all) … 5 (perfectly)
 *  - shop_ids: the top of the feed they were looking at (up to 10), in order
 *  - context: the "Recommend me" one-time answers in effect, null for the normal feed
 * Forward-only, additive.
 */

exports.up = (pgm) => {
  pgm.createTable("feed_ratings", {
    id: { type: "bigserial", primaryKey: true },
    user_id: { type: "uuid", notNull: true, references: "users", onDelete: "CASCADE" },
    variant: { type: "text", notNull: true },
    rating: { type: "smallint", notNull: true, check: "rating BETWEEN 1 AND 5" },
    comment: { type: "text" },
    shop_ids: { type: "uuid[]", notNull: true, default: "{}" },
    context: { type: "jsonb" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.createIndex("feed_ratings", "variant");
  pgm.createIndex("feed_ratings", "user_id");
};

exports.down = false;
