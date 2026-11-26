/**
 * User-testing round 3 (Nov 2026):
 *  - shop_dislikes: shops a user said they don't really like, or rated
 *    below 5/10. Never recommended again until the user removes them in
 *    Settings → Shops you didn't like.
 *  - reviews.items: optional per-item ratings (a drink and a meal, each rated).
 *  - reviews.amenities: optional notes on seating, parking, wifi and outlets.
 *  - user_preferences.seating_pref: onboarding seating question.
 * Additive only; no existing rows change. Forward-only.
 */

exports.up = (pgm) => {
  pgm.createTable("shop_dislikes", {
    user_id: { type: "uuid", notNull: true, references: "users", onDelete: "CASCADE" },
    shop_id: { type: "uuid", notNull: true, references: "shops", onDelete: "CASCADE" },
    source: {
      type: "text",
      notNull: true,
      default: "explicit",
      check: "source IN ('explicit', 'low_rating')",
    },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
  pgm.addConstraint("shop_dislikes", "shop_dislikes_pkey", { primaryKey: ["user_id", "shop_id"] });

  pgm.addColumns("reviews", {
    items: { type: "jsonb" },
    amenities: { type: "jsonb" },
  });

  pgm.addColumns("user_preferences", {
    seating_pref: { type: "text", check: "seating_pref IN ('indoor', 'outdoor', 'either')" },
  });
};

exports.down = false;
