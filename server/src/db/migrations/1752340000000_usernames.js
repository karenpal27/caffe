/**
 * Public usernames: the feed shows real handles (user request — Instagram
 * style), while emails stay private (§8). Backfilled from the email local
 * part; collisions get a short id suffix. Forward-only.
 */

exports.up = (pgm) => {
  pgm.addColumns("users", {
    username: { type: "text" },
  });
  pgm.sql(`UPDATE users SET username = split_part(email, '@', 1)`);
  pgm.sql(`
    UPDATE users u SET username = u.username || '_' || substr(u.id::text, 1, 4)
    WHERE EXISTS (
      SELECT 1 FROM users v WHERE v.username = u.username AND v.id < u.id
    )
  `);
  pgm.alterColumn("users", "username", { notNull: true });
  pgm.addConstraint("users", "users_username_unique", { unique: ["username"] });
};

exports.down = false;
