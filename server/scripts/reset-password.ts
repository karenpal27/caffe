/**
 * Local-development password reset (there is no email reset flow yet).
 *
 *   npm run dev:reset-password               → lists the accounts in the local DB
 *   npm run dev:reset-password -- <email>    → sets a new random password and prints it
 *
 * Keeps the account and everything attached to it (preferences, saves,
 * reviews). Refuses to run with NODE_ENV=production.
 */

import { randomBytes } from "node:crypto";
import argon2 from "argon2";
import { env } from "../src/config/env";
import { pool, query } from "../src/db/pool";

async function main(): Promise<void> {
  if (env.NODE_ENV === "production") {
    console.error("Refusing to reset passwords with NODE_ENV=production.");
    process.exit(1);
  }

  const email = process.argv[2];
  if (!email) {
    const users = await query<{ email: string; username: string | null; created_at: string }>(
      "SELECT email, username, created_at::date::text AS created_at FROM users ORDER BY created_at",
    );
    if (users.length === 0) console.log("No accounts yet — just register in the app.");
    else {
      console.table(users);
      console.log('Reset one with: npm run dev:reset-password -- "<email from the list>"');
    }
    return;
  }

  // Readable temporary password (12 chars, meets the 8-char minimum).
  const password = randomBytes(9).toString("base64url");
  const hash = await argon2.hash(password);
  const rows = await query<{ email: string }>(
    "UPDATE users SET password_hash = $1 WHERE lower(email) = lower($2) RETURNING email",
    [hash, email],
  );
  if (rows.length === 0) {
    console.error(`No account with email ${email}. Run without an email to list accounts.`);
    process.exitCode = 1;
    return;
  }
  console.log(`Password reset for ${rows[0]!.email}`);
  console.log(`New password: ${password}`);
}

main()
  .then(() => pool.end())
  .catch((err) => {
    console.error("reset failed:", err instanceof Error ? err.message : err);
    process.exit(1);
  });
