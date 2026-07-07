# CLAUDE.md

This file is auto-loaded at the start of every Claude Code session. It points to the full build spec.

**Before doing anything, read `AGENTS.md`** — it is the complete source of truth for this project (mission, architecture, the recommender design, seed data, and security requirements). If anything you infer from the code conflicts with `AGENTS.md`, `AGENTS.md` wins.

For *how* to sequence the work, follow `RUNBOOK.md` — it defines the build phases and the review gates.

## Hard rules (also in AGENTS.md §2 and §8)
- Never commit secrets. Only `.env.example` with placeholders is committed; `.env` is gitignored.
- The Google Places API key lives server-side only, never in the mobile client.
- Parameterized SQL queries only — never string-concatenated.
- Ask before any destructive database operation or permission change.
- Every recommendation must carry a human-readable reason and a confidence signal.
- Don't fabricate coffee-shop data; use the seed list in `AGENTS.md` §7.
