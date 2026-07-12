/**
 * Initial schema: users, user_preferences, shops, interactions.
 * Forward-only per AGENTS.md §2 — no down migration.
 */

exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.createTable("users", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    email: { type: "text", notNull: true, unique: true },
    password_hash: { type: "text", notNull: true },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createTable("user_preferences", {
    user_id: {
      type: "uuid",
      primaryKey: true,
      references: "users",
      onDelete: "CASCADE",
    },
    brew_pref: {
      type: "text",
      notNull: true,
      check: "brew_pref IN ('espresso','pour_over_filter','milk_based','matcha_tea','cold_brew')",
    },
    primary_use: {
      type: "text",
      notNull: true,
      check: "primary_use IN ('focus_work','social','quick_grab')",
    },
    price_tolerance: {
      type: "text",
      notNull: true,
      check: "price_tolerance IN ('$','$$','$$$')",
    },
    max_distance_mi: { type: "numeric", notNull: true, default: 15 },
    dietary: { type: "text[]", notNull: true, default: "{}" },
    needs_wifi_outlets: { type: "boolean", notNull: true, default: false },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createTable("shops", {
    id: { type: "uuid", primaryKey: true, default: pgm.func("gen_random_uuid()") },
    name: { type: "text", notNull: true, unique: true },
    // Coordinates of the shop itself (public business info, not user PII).
    lat: { type: "double precision", notNull: true },
    lng: { type: "double precision", notNull: true },
    rating: { type: "numeric(2,1)", notNull: true },
    rating_count: { type: "integer", notNull: true },
    price: { type: "text", notNull: true, check: "price IN ('$','$$','$$$')" },
    attrs: { type: "text[]", notNull: true, default: "{}" },
    hours: { type: "jsonb" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createTable("interactions", {
    id: { type: "bigserial", primaryKey: true },
    user_id: { type: "uuid", notNull: true, references: "users", onDelete: "CASCADE" },
    shop_id: { type: "uuid", notNull: true, references: "shops", onDelete: "CASCADE" },
    type: {
      type: "text",
      notNull: true,
      check: "type IN ('view','tap','save','dismiss','review')",
    },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });

  pgm.createIndex("interactions", "user_id");
  pgm.createIndex("interactions", "shop_id");
  pgm.createIndex("interactions", ["user_id", "shop_id"]);
};

exports.down = false;
