/**
 * Sample reviews for user testing, so the community feed isn't empty when
 * participants try "reviewing other reviews".
 *
 *   npm run seed:samples              # create or refresh the sample reviews
 *   npm run seed:samples -- --remove  # delete every sample account + its reviews
 *
 * Honesty rules (AGENTS.md §2: never fabricate shop data):
 *  - Every sample review is shown in the app with a "Sample" label, and the
 *    accounts are named sample_*. Participants are told they are examples.
 *  - Review text only mentions things the catalog already records for that
 *    shop (its attrs tags). Ratings sit near the shop's public rating.
 *  - Sample accounts get NO preferences and NO interactions, so they never
 *    reach the recommender, CosRA/TECosRA, or the evaluation harness.
 *  - Accounts have a random password nobody knows, so they can't log in.
 * Idempotent, one transaction, parameterized queries only.
 */

import { randomBytes } from "node:crypto";
import argon2 from "argon2";
import { pool } from "../db/pool";

const HANDLES = [
  "sample_maya",
  "sample_jordan",
  "sample_priya",
  "sample_luis",
  "sample_hannah",
  "sample_theo",
  "sample_ana",
  "sample_sam",
];

/** Top shops per neighborhood (most-reviewed first): those participants see most. */
const SHOPS_PER_NEIGHBORHOOD = 6;

/** Drink ordered, from the shop's own drink tags (first match wins). */
const ORDERS: [tag: string, order: string][] = [
  ["matcha", "Iced matcha latte"],
  ["pour_over", "Pour-over"],
  ["cold_brew", "Cold brew"],
  ["espresso_focus", "Cortado"],
  ["signature", "Seasonal latte"],
  ["tea", "Chai latte"],
  ["non_caffeinated", "Hot chocolate"],
];
const DEFAULT_ORDER = "Iced latte";

/** One sentence per catalog tag, only claims that tag already supports. */
const PHRASES: Record<string, string> = {
  work_friendly: "Easy to settle in with a laptop for a while.",
  wifi: "Wifi worked fine for getting some work done.",
  noise_quiet: "Quiet enough to actually focus.",
  noise_lively: "Lively, more of a hang-out spot than a study spot.",
  cozy: "Cozy inside, good for a slow morning.",
  aesthetic: "Really nice-looking space.",
  outdoor_seating: "Sat outside, which was lovely.",
  patio: "The patio is the move on a nice day.",
  spacious: "Plenty of room to sit.",
  tiny: "Small space, so I took mine to go.",
  grab_and_go: "Quick in and out.",
  pastries: "Grabbed a pastry too and it was worth it.",
  food: "Good spot if you want food with your coffee.",
  open_late: "Nice that it stays open later than most places around here.",
  parking_lot: "Parking was easy.",
  parking_street: "Found street parking after a lap or two.",
  roaster: "You can tell they take the beans seriously.",
  specialty: "The coffee itself is the star here.",
};

/** Tags that say the same kind of thing; a review mentions at most one per group. */
const GROUPS: string[][] = [
  ["outdoor_seating", "patio"],
  ["work_friendly", "wifi", "noise_quiet", "noise_lively"],
  ["roaster", "specialty"],
  ["tiny", "spacious", "grab_and_go"],
  ["parking_lot", "parking_street"],
  ["pastries", "food"],
];
const groupOf = (tag: string) => GROUPS.findIndex((g) => g.includes(tag));

const OPENERS: [minRating: number, options: string[]][] = [
  [9, ["Loved it.", "New favorite.", "So good."]],
  [8, ["Really solid.", "Would come back.", "Really enjoyed this one."]],
  [7, ["Pretty good.", "Good, not my top pick though.", "Decent overall."]],
  [0, ["It was fine.", "Just okay for me."]],
];

/** Small deterministic hash so re-running the seed gives the same reviews. */
function hash(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

interface ShopRow {
  id: string;
  name: string;
  neighborhood: string | null;
  rating: string;
  attrs: string[];
}

export function buildReview(shop: ShopRow, handle: string, variant: number) {
  const h = hash(`${handle}:${shop.id}`);
  // Public rating is out of 5; the app's reviews are out of 10.
  const base = Math.round(Number(shop.rating) * 2);
  const rating = Math.min(10, Math.max(6, base - (h % 3 === 0 ? 1 : 0) - (variant > 0 ? h % 2 : 0)));

  // The shop's own drinks, plus a plain iced latte (the most common order).
  const orders = [...ORDERS.filter(([tag]) => shop.attrs.includes(tag)).map(([, o]) => o), DEFAULT_ORDER];
  const order = orders[(h + variant) % orders.length]!;

  const usable = Object.keys(PHRASES).filter((tag) => shop.attrs.includes(tag));
  const wanted = 1 + ((h >>> 3) % 2); // one or two details
  const picked: string[] = [];
  for (let i = 0; i < usable.length && picked.length < wanted; i++) {
    const tag = usable[(h + variant * 3 + i * 5) % usable.length]!;
    if (picked.includes(tag)) continue;
    if (picked.some((p) => groupOf(p) !== -1 && groupOf(p) === groupOf(tag))) continue;
    picked.push(tag);
  }
  const options = OPENERS.find(([min]) => rating >= min)![1];
  const opener = options[(h >>> 5) % options.length]!;
  const note = [opener, ...picked.map((t) => PHRASES[t])].join(" ");

  const daysAgo = 1 + (h % 21);
  return { rating, order, note, daysAgo };
}

async function main(): Promise<void> {
  const remove = process.argv.includes("--remove");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (remove) {
      const { rowCount } = await client.query("DELETE FROM users WHERE is_sample");
      await client.query("COMMIT");
      console.log(`Removed ${rowCount ?? 0} sample accounts and their reviews.`);
      return;
    }

    // Sample accounts (created once; the random password is discarded).
    const userIds: string[] = [];
    for (const handle of HANDLES) {
      const passwordHash = await argon2.hash(randomBytes(32).toString("hex"));
      const { rows } = await client.query<{ id: string }>(
        `INSERT INTO users (email, password_hash, username, is_sample)
         VALUES ($1, $2, $3, true)
         ON CONFLICT (email) DO UPDATE SET is_sample = true
         RETURNING id`,
        [`${handle}@sample.invalid`, passwordHash, handle],
      );
      userIds.push(rows[0]!.id);
    }

    const { rows: shops } = await client.query<ShopRow>(
      `SELECT id, name, neighborhood, rating, attrs FROM (
         SELECT id, name, neighborhood, rating, attrs,
                row_number() OVER (PARTITION BY neighborhood ORDER BY rating_count DESC, name) AS rank
         FROM shops WHERE active
       ) ranked
       WHERE rank <= $1
       ORDER BY neighborhood, rank`,
      [SHOPS_PER_NEIGHBORHOOD],
    );

    let written = 0;
    for (const [i, shop] of shops.entries()) {
      // One or two sample reviewers per shop, rotating through the accounts.
      const reviewers = hash(shop.id) % 2 === 0 ? 2 : 1;
      for (let v = 0; v < reviewers; v++) {
        const handle = HANDLES[(i + v * 3) % HANDLES.length]!;
        const userId = userIds[HANDLES.indexOf(handle)]!;
        const r = buildReview(shop, handle, v);
        // Refresh this sample account's review of the shop, or add it the first time.
        const params = [userId, shop.id, r.rating, r.order, r.note, r.daysAgo];
        const refreshed = await client.query(
          `UPDATE reviews SET
             rating = $3, order_text = $4, note = $5,
             visited_at = (now() - make_interval(days => $6))::date,
             updated_at = now() - make_interval(days => $6)
           WHERE user_id = $1 AND shop_id = $2`,
          params,
        );
        if ((refreshed.rowCount ?? 0) === 0) {
          await client.query(
            `INSERT INTO reviews (user_id, shop_id, rating, order_text, note, visited_at, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, (now() - make_interval(days => $6))::date,
                     now() - make_interval(days => $6), now() - make_interval(days => $6))`,
            params,
          );
        }
        written++;
      }
    }

    await client.query("COMMIT");
    console.log(
      `${written} sample reviews across ${shops.length} shops from ${HANDLES.length} sample accounts. ` +
        "They show with a \"Sample\" label in the feed. Remove with: npm run seed:samples -- --remove",
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
