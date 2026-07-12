# RUNBOOK.md — Driving Fable through the Caffe build

This is the operator's guide for turning `AGENTS.md` into a working app using Claude Fable 5. `AGENTS.md` is *what* to build; this file is *how to drive the model* to build it. Work through the phases in order, review at the two gates, and commit after every phase.

---

## 0. Prerequisites Fable cannot do for you

Set these up **before** you start prompting. Missing any of them will block the corresponding phase.

- **PostgreSQL** running locally, with an empty `caffe` database created. Connection string goes in `server/.env` (never committed).
- **Google Places API key** — create it in Google Cloud Console and **restrict it** (by API + by your backend's IP/referrer). It goes in `server/.env`, server-side only. Never in the mobile app.
- **Node.js 22+** (for the mobile/Expo tooling and the backend).
- **An Expo account** — run `eas init` once to get the project id that fills `app.config.ts`.
- **Testing devices/emulators:** an Android emulator (Android Studio) with a mock GPS location set in its extended controls, and for iOS either a Mac + simulator or an EAS cloud build.
- **Dependencies** (Fable can run these, but know they're needed):
  - `cd mobile && npx expo install expo-location expo-secure-store`
  - `cd server && npm install`

---

## 1. The build phases (copy-paste prompts)

Run these one at a time. Each ends with "commit and stop" so you review before the next phase begins.

### Kickoff
> Read AGENTS.md end to end — it's the source of truth for this build. I've already added `mobile/app.config.ts` and `mobile/src/lib/location.ts`; use them, don't overwrite them. Do §9 steps 1–2: scaffold the repo from §4, create `.gitignore` + `.env.example` (placeholders only), and the fail-fast `config/env.ts`. Then create DB migrations for users / user_preferences / shops / interactions and load the §7 seed data. Pick node-pg-migrate or Prisma and tell me which you chose. Commit, then stop — don't start the recommender.

### Phase A — the recommender core (the hard part; review closely)
> Now §6: build the recommender in `server/src/recommender/` as pure modules (no DB or network imports) plus the unit tests from §6.5. It must take the caller's location as a parameter, and every scored shop must carry a `reason`, a `confidence`, and `contributions`. Run the tests, show me the output, then commit and stop once they pass.

### Phase B — routes + security
> Do §4 routes and §8 security: auth, shops, recommendations (validated `lat`/`lng` in the request body, Oxy fallback when absent), and interactions. zod on every boundary, parameterized queries only, rate-limit the auth and recommendations endpoints, JWT + argon2. Per §8, **hold on the Google Places integration** — leave `services/geo.ts` as a typed stub only, not called from any route; shop data comes entirely from the Section 7 seed list. Commit and stop.

### Phase C — mobile app
> Do §10 and §5: create `eas.json` with dev/preview/production profiles for both iOS and Android. Then build the screens in order — Onboarding → LocationGate (use my existing `lib/location.ts`, call `resolveLocationOrFallback`) → Discover (calls `GET /recommendations` with the coords) → ShopDetail → feedback to `POST /interactions`. Every card must render `RecommendationReason`. Match the prototype layout. Commit and stop.

### Phase D — final pass
> Run the full test suite. Then walk the §8 security checklist item by item and give me an explicit pass/fail for each line. Flag anything you could not verify.

---

## 2. The two review gates (don't skip these)

1. **After Phase A**, read the scoring code and the tests yourself. This math is the intellectual core of the comps — verify the Bayesian prior actually demotes the low-review shops, and that with `n_u = 0` the ranking is pure cold-start. Don't rubber-stamp it.
2. **After Phase B**, confirm nothing sensitive was committed: `git grep` for the API key value, confirm `.env` is gitignored, spot-check that queries are parameterized.

Committing per phase is what lets you `git revert` cleanly if a phase goes sideways.

---

## 3. Habits that keep Fable honest

- Don't let it defer tests or the transparency layer as "TODO later" — both are done-gates in `AGENTS.md`, not polish.
- If it ever invents a coffee shop, point it back to §7 — the seed list is fixed.
- If it wants to run a destructive DB command or change permissions, it must ask first (§2). If it doesn't, stop it.
- Keep prompts scoped to one phase. A single "build the whole app" prompt produces shallow work across everything.

---

## 4. Note on the model

You're using **Claude Fable 5** (`claude-fable-5`). A small fraction of Fable sessions get routed to another Claude model by a safeguard classifier; ordinary app-building work like this won't trigger it, so you should see no difference. If a specific prompt ever behaves oddly, just re-run it.
