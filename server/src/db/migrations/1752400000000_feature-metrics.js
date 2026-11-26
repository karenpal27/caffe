/**
 * feature_metrics — the founder dashboard's feature success tracker.
 * One row per feature: a hypothesis, the metric that should move (and by how
 * much), an optional guardrail that must not get worse, and a launch date.
 * Readings are computed live from interactions / feed_ratings / reviews, so
 * nothing here duplicates event data. Metric keys are validated in the app
 * (server/src/features/verdict.ts) so the catalog can grow without a migration.
 * Forward-only, additive.
 */

exports.up = (pgm) => {
  pgm.createTable("feature_metrics", {
    id: { type: "bigserial", primaryKey: true },
    name: { type: "text", notNull: true },
    hypothesis: { type: "text", notNull: true },
    primary_metric: { type: "text", notNull: true },
    guardrail_metric: { type: "text" },
    target_change_pct: { type: "numeric(6,1)", notNull: true, default: 10 },
    guardrail_tolerance_pct: { type: "numeric(6,1)", notNull: true, default: 5 },
    variant: { type: "text" },
    launched_at: { type: "date" },
    window_days: { type: "integer", notNull: true, default: 14, check: "window_days BETWEEN 3 AND 90" },
    status: {
      type: "text",
      notNull: true,
      default: "planned",
      check: "status IN ('planned','live','kept','rolled_back')",
    },
    notes: { type: "text" },
    created_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
    updated_at: { type: "timestamptz", notNull: true, default: pgm.func("now()") },
  });
};

exports.down = false;
