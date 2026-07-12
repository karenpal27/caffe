import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../config/env";

const accessClaims = z.object({
  sub: z.string().uuid(),
  type: z.literal("access"),
});

export interface AuthedRequest extends Request {
  userId?: string;
}

/**
 * Verifies the short-lived access token from the Authorization header.
 * Never logs token contents (AGENTS.md §8).
 */
export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.header("authorization");
  const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
  if (!token) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    const claims = accessClaims.parse(payload);
    req.userId = claims.sub;
    next();
  } catch {
    res.status(401).json({ error: "unauthorized" });
  }
}
