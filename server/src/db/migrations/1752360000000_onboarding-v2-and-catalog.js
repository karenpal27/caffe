/**
 * Onboarding v2 + the real shop catalog. Forward-only, additive.
 *
 * user_preferences
 *  - brew_pref: v2 drink styles (espresso, pour over, milk-based, matcha, tea,
 *    non-caffeinated). Existing v1 answers are mapped: matcha_tea → matcha,
 *    cold_brew → espresso.
 *  - New answers, nullable so users onboarded before v2 keep working (null = no
 *    preference): noise_pref, work_need, transport, food_pref, sweetness.
 *    work_need is backfilled from needs_wifi_outlets.
 *  - show_visited: false = only recommend places the user has not been to.
 *
 * shops
 *  - place_id (Google), neighborhood, tier (core / fallback) from the catalog.
 *  - active: shops not in the catalog are hidden, never deleted (history is kept).
 *
 * interactions
 *  - context: the "Recommend me" one-time answers in effect when the user acted,
 *    so one-time use can be analysed later. Null for the normal feed.
 */

exports.up = (pgm) => {
  pgm.dropConstraint("user_preferences", "user_preferences_brew_pref_check", { ifExists: true });
  pgm.sql(`UPDATE user_preferences SET brew_pref = 'matcha' WHERE brew_pref = 'matcha_tea'`);
  pgm.sql(`UPDATE user_preferences SET brew_pref = 'espresso' WHERE brew_pref = 'cold_brew'`);
  pgm.addConstraint("user_preferences", "user_preferences_brew_pref_check", {
    check: "brew_pref IN ('espresso','pour_over_filter','milk_based','matcha','tea','non_caffeinated')",
  });

  pgm.addColumns("user_preferences", {
    noise_pref: { type: "text", check: "noise_pref IN ('quiet','some_buzz','lively','any')" },
    work_need: { type: "text", check: "work_need IN ('none','wifi','wifi_outlets')" },
    transport: { type: "text", check: "transport IN ('walk','bike','drive','transit')" },
    food_pref: { type: "text", check: "food_pref IN ('coffee_only','pastries','meal','any')" },
    sweetness: { type: "text", check: "sweetness IN ('not_sweet','a_little','sweet')" },
    show_visited: { type: "boolean", notNull: true, default: true },
  });
  pgm.sql(
    `UPDATE user_preferences SET work_need = CASE WHEN needs_wifi_outlets THEN 'wifi_outlets' ELSE 'none' END`,
  );

  pgm.addColumns("shops", {
    place_id: { type: "text", unique: true },
    neighborhood: { type: "text" },
    tier: { type: "text", check: "tier IN ('core','fallback')" },
    active: { type: "boolean", notNull: true, default: true },
  });

  pgm.addColumns("interactions", {
    context: { type: "jsonb" },
  });
};

exports.down = false;
