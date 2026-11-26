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
 * Shop photos call Google (billed per call): 400 / 15 min / IP covers a busy
 * testing session (a feed is ~20 shops) while capping runaway spend.
 */
export const photoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 400,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "too_many_requests" },
});

/**
 * Recommendations are heavier than reads: 60 / 15 min / IP in production.
 * Locally it is 600: user testing runs every participant from one phone (one
 * IP), and switching areas / A-B-C / "Recommend me" each count as a request.
 */
export const recommendationsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === "production" ? 60 : 600,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "too_many_requests" },
});
