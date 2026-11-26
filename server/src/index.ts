import cors from "cors";
import express from "express";
import { env } from "./config/env";
import { UPLOADS_DIR } from "./routes/reviews";
import { adminRouter } from "./routes/admin";
import { authRouter } from "./routes/auth";
import { collectionsRouter } from "./routes/collections";
import { dislikesRouter } from "./routes/dislikes";
import { feedbackRouter } from "./routes/feedback";
import { interactionsRouter } from "./routes/interactions";
import { preferencesRouter } from "./routes/preferences";
import { recommendationsRouter } from "./routes/recommendations";
import { reviewsRouter } from "./routes/reviews";
import { shopsRouter } from "./routes/shops";

const app = express();

app.disable("x-powered-by");
// CORS restricted to an allowlist, never "*" (AGENTS.md §8).
app.use(cors({ origin: env.CORS_ORIGIN.split(",") }));
app.use(express.json({ limit: "16kb" }));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

// Review photos — served statically, filenames are random hex (no user input).
app.use("/uploads", express.static(UPLOADS_DIR, { maxAge: "1d", index: false }));

app.use("/auth", authRouter);
app.use("/shops", shopsRouter);
app.use("/preferences", preferencesRouter);
app.use("/recommendations", recommendationsRouter);
app.use("/interactions", interactionsRouter);
app.use("/reviews", reviewsRouter);
app.use("/collections", collectionsRouter);
app.use("/dislikes", dislikesRouter);
app.use("/feedback", feedbackRouter);
app.use("/admin", adminRouter);

// Central error handler — never leak internals or log request bodies
// (they can contain credentials or coordinates).
app.use(
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Unhandled error:", err instanceof Error ? err.message : "unknown");
    res.status(500).json({ error: "internal" });
  },
);

app.listen(env.PORT, () => {
  console.log(`Caffe server listening on :${env.PORT}`);
});
