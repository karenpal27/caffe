/**
 * shops.place_id / place_synced_at — links a seeded shop to its Google Places
 * record so enrichment can refresh volatile fields (rating, rating_count,
 * hours) from Google and skip the search step on subsequent runs.
 *
 * Both nullable: the seed list stands on its own (AGENTS.md §7) and a shop is
 * only linked once enrichment matches it. Forward-only per AGENTS.md §2.
 */

exports.shorthands = undefined;

exports.up = (pgm) => {
  pgm.addColumns("shops", {
    // Google Places resource id (e.g. "ChIJ..."). Unique so a place can't be
    // linked to two shops; nullable until enrichment matches the shop.
    place_id: { type: "text", unique: true },
    // When Google data was last pulled into this row. NULL = never enriched.
    place_synced_at: { type: "timestamptz" },
  });
};

exports.down = false;
