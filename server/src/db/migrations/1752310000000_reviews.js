/**
 * Reviews: the Add-a-Review prototype screen (rating 1–10, what you
 * ordered, free-text vibes). One review per user per shop, upserted.
 * Forward-only.
 */

exports.up = (pgm) => {
  pgm.createTable("reviews", {
    id: { type: "bigserial", primaryKey: true },
    user_id: { type: "uuid", notNull: true, references: "users", onDelete: "CASCADE" },
    shop_id: { type: "uuid", notNull: true, references: "shops", onDelete: "CASCADE" },
    rating: { type: "integer", notNull: true, check: "rating BETWEEN 1 AND 10" },
    order_text: { type: "text" },
    note: { type: "text" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.addConstraint("reviews", "reviews_user_shop_unique", {
    unique: ["user_id", "shop_id"],
  });
};

exports.down = false;
