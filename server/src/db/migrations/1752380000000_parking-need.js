/**
 * Onboarding: explicit "Will you need parking?" (yes / sometimes / no).
 * Before this, parking only mattered when transport = 'drive'; those users
 * are backfilled to 'yes'. Nullable: null = not asked (falls back to transport).
 * Forward-only, additive.
 */

exports.up = (pgm) => {
  pgm.addColumns("user_preferences", {
    parking_need: { type: "text", check: "parking_need IN ('yes','sometimes','no')" },
  });
  pgm.sql(`UPDATE user_preferences SET parking_need = 'yes' WHERE transport = 'drive'`);
};

exports.down = false;
