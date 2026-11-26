/**
 * Onboarding v3 (user-testing feedback, Nov 2026):
 *  - brew_prefs: every drink the user picked (multi-select). brew_pref keeps
 *    the first pick so older code and the evaluation keep working. An array
 *    holding all six drinks means "All" (no drink preference).
 *  - factor_ranking: optional ordering of what matters most, most important
 *    first (e.g. {noise,drink,work,...}). NULL = the user skipped ranking.
 * Forward-only, additive, nullable: existing rows are untouched.
 */

exports.up = (pgm) => {
  pgm.addColumns("user_preferences", {
    brew_prefs: { type: "text[]" },
    factor_ranking: { type: "text[]" },
  });
};

exports.down = false;
