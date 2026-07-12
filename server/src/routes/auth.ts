import { randomBytes } from "node:crypto";
import argon2 from "argon2";
import { Router } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";
import { query } from "../db/pool";
import { requireAuth, type AuthedRequest } from "../middleware/auth";
import { authLimiter } from "../middleware/rateLimit";
import { validateBody } from "../middleware/validate";

const ACCESS_TTL = "15m";
const REFRESH_TTL = "30d";

const credentialsSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(128),
});

const refreshSchema = z.object({ refreshToken: z.string().min(1) });

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
}

function issueTokens(userId: string): { accessToken: string; refreshToken: string } {
  return {
    accessToken: jwt.sign({ sub: userId, type: "access" }, env.JWT_ACCESS_SECRET, {
      expiresIn: ACCESS_TTL,
    }),
    refreshToken: jwt.sign({ sub: userId, type: "refresh" }, env.JWT_REFRESH_SECRET, {
      expiresIn: REFRESH_TTL,
    }),
  };
}

export const authRouter = Router();

authRouter.post("/register", authLimiter, validateBody(credentialsSchema), async (req, res) => {
  const { email, password } = req.body as z.infer<typeof credentialsSchema>;
  const existing = await query<UserRow>("SELECT id FROM users WHERE email = $1", [email]);
  if (existing.length > 0) {
    // Same status/shape as validation failure — don't confirm which emails exist.
    res.status(409).json({ error: "registration_failed" });
    return;
  }
  const hash = await argon2.hash(password);
  // Public handle from the email local part; on collision retry once with
  // a short random suffix (username has a unique constraint).
  const base = email.split("@")[0]!.toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 24) || "sipper";
  let user: UserRow | undefined;
  for (const candidate of [base, `${base}_${randomBytes(2).toString("hex")}`]) {
    try {
      [user] = await query<UserRow>(
        "INSERT INTO users (email, password_hash, username) VALUES ($1, $2, $3) RETURNING id, email, password_hash",
        [email, hash, candidate],
      );
      break;
    } catch (err) {
      const pgErr = err as { code?: string; constraint?: string };
      if (pgErr.code === "23505" && pgErr.constraint === "users_username_unique") continue;
      throw err;
    }
  }
  if (!user) {
    res.status(500).json({ error: "internal" });
    return;
  }
  res.status(201).json({ userId: user.id, ...issueTokens(user.id) });
});

authRouter.post("/login", authLimiter, validateBody(credentialsSchema), async (req, res) => {
  const { email, password } = req.body as z.infer<typeof credentialsSchema>;
  const [user] = await query<UserRow>(
    "SELECT id, email, password_hash FROM users WHERE email = $1",
    [email],
  );
  // Verify against a dummy hash when the user is missing so response timing
  // doesn't reveal account existence.
  const DUMMY_HASH =
    "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  const valid = await argon2
    .verify(user?.password_hash ?? DUMMY_HASH, password)
    .catch(() => false);
  if (!user || !valid) {
    res.status(401).json({ error: "invalid_credentials" });
    return;
  }
  res.json({ userId: user.id, ...issueTokens(user.id) });
});

authRouter.get("/me", requireAuth, async (req: AuthedRequest, res) => {
  const [user] = await query<{ email: string; username: string; created_at: string }>(
    "SELECT email, username, created_at FROM users WHERE id = $1",
    [req.userId],
  );
  if (!user) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  res.json({ email: user.email, username: user.username, createdAt: user.created_at });
});

authRouter.post("/refresh", authLimiter, validateBody(refreshSchema), async (req, res) => {
  const { refreshToken } = req.body as z.infer<typeof refreshSchema>;
  try {
    const payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
    const claims = z
      .object({ sub: z.string().uuid(), type: z.literal("refresh") })
      .parse(payload);
    // Confirm the user still exists before re-issuing.
    const rows = await query<{ id: string }>("SELECT id FROM users WHERE id = $1", [
      claims.sub,
    ]);
    if (rows.length === 0) {
      res.status(401).json({ error: "unauthorized" });
      return;
    }
    res.json(issueTokens(claims.sub));
  } catch {
    res.status(401).json({ error: "unauthorized" });
  }
});
