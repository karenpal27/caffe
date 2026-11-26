/**
 * Sample accounts: marks the demo reviewers created by `npm run seed:samples`
 * so the community feed can label their reviews "Sample" and metrics can
 * leave them out. Sample accounts never get preferences or interactions, so
 * the recommender and the evaluation never see them. Forward-only, additive.
 */

exports.up = (pgm) => {
  pgm.addColumns("users", {
    is_sample: { type: "boolean", notNull: true, default: false },
  });
};

exports.down = false;
