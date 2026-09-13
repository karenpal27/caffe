import rateLimit from "express-rate-limit";

/** Strict limit on credential endpoints: 10 attempts / 15 min / IP. */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "too_many_requests" },
});

/**
 * Guest sessions are the app's primary entry now (no sign-in wall), and many
 * testers can share one IP behind a demo network — so this is roomier than the
 * credential limiter, while still bounding runaway guest-row creation.
 * 60 / 15 min / IP.
 */
export const guestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "too_many_requests" },
});

/** Recommendations are heavier than reads: 60 / 15 min / IP. */
export const recommendationsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "too_many_requests" },
});
