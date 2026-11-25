/**
 * Multiple reviews per shop: one review per visit, so someone who goes back
 * and orders something different can add another review instead of
 * overwriting the first. Existing reviews are untouched (no data changes);
 * this only drops the one-per-shop rule and keeps a plain index for lookups.
 * Forward-only.
 */

exports.up = (pgm) => {
  pgm.dropConstraint("reviews", "reviews_user_shop_unique", { ifExists: true });
  pgm.createIndex("reviews", ["user_id", "shop_id"], { name: "reviews_user_shop_idx" });
};

exports.down = false;
