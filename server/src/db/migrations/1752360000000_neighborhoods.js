/**
 * shops.neighborhood — the "designated neighborhood" a shop belongs to
 * (Eagle Rock, Highland Park, Silver Lake, Los Feliz, Pasadena, Downtown LA;
 * Capitol Hill, Fremont, Downtown Seattle). Powers the browse-by-neighborhood
 * view. Unlike `city` this can't be derived from latitude (adjacent
 * neighborhoods overlap), so the authoritative value lives in the seed and is
 * written by the seed upsert. This migration adds the column and backfills a
 * safe placeholder (the city) so existing rows are valid immediately; run
 * `npm run seed` afterwards to populate precise neighborhoods.
 *
 * Forward-only per AGENTS.md §2.
 */

exports.up = (pgm) => {
  pgm.addColumns("shops", {
    neighborhood: { type: "text" },
  });
  // Placeholder until the seed refines it — never leaves the column null.
  pgm.sql(`UPDATE shops SET neighborhood = city WHERE neighborhood IS NULL`);
  pgm.alterColumn("shops", "neighborhood", { notNull: true });
  pgm.createIndex("shops", "neighborhood");
};

exports.down = false;
