# AGENTS.md — Caffe: Prototype → Production Build Orchestration

> **Read this whole file before writing any code.** It is the single source of truth for this build. If any instruction here conflicts with something you infer from the prototype, this file wins. When something is ambiguous, stop and ask rather than guessing — especially for anything that touches secrets, the database schema, or destructive operations.

---

## 1. Mission

Convert the **Caffe** prototype (currently a visual design in the Claude Design beta) into a working, secure, testable, **cross-platform (iOS + Android)** application. Caffe is a **hybrid coffee-shop recommender with a trust/transparency layer**. The headline deliverable of this build is a recommendation engine that **solves the cold-start ("quickstart") problem** so a brand-new user with zero interaction history gets useful, explainable recommendations from their very first session — ranked around the **user's live device location** (real LA seed data is provided in Section 7; Occidental College `34.1278, -118.2117` is only the *fallback* center when location is unavailable or denied).

**Definition of done for this pass:**
1. A running backend that serves ranked, *explained* recommendations centered on a caller-supplied location.
2. A cold-start path that works with zero user history (onboarding preferences → content-based + quality-prior ranking).
3. Real LA seed data loaded (Section 7).
4. **Dynamic location**: the app acquires the user's coordinates at runtime (with permission), passes them to the backend, and falls back gracefully (Section 8, Section 10).
5. **Runs on both iOS and Android from one codebase** — permissions, secure storage, and location wired for both platforms (Section 10).
6. Every recommendation ships with a human-readable reason and a confidence signal (the trust/transparency layer).
7. Security requirements in Section 8 satisfied — these are non-negotiable and gate the "done" state.

---

## 2. Non-negotiable guardrails (read first)

- **Never commit secrets.** Generate `.env.example` with placeholder keys only. Never write real keys, tokens, or connection strings into any file. If you need a value you don't have, add it to `.env.example` and tell the user to fill it in.
- **Never hardcode the Google/Maps API key in the mobile client.** All third-party geo/data calls are proxied through the backend (Section 8).
- **Do not fabricate coffee-shop data.** Use the seed list in Section 7 verbatim. If you need more shops, ask before inventing any.
- **Ask before destructive DB operations** — dropping tables, truncating, or writing irreversible migrations. Migrations must be forward-only and reviewed.
- **Parameterized queries only.** No string-concatenated SQL, ever, anywhere.
- **The transparency layer is a hard requirement, not polish.** A recommendation with no reason attached is a bug.
- Write tests for the scoring functions as you build them (Section 6.5). Don't defer testing to the end.

---

## 3. Tech stack & conventions

Assumed stack (matches the Caffe comps design — adjust only if the existing repo already differs, and flag it if so):

- **Mobile:** React Native + Expo (managed workflow), TypeScript. **One codebase targets both iOS and Android** — do not fork platform-specific screens; use Expo's cross-platform modules and config plugins (Section 10). Use `Platform.select` / `.ios.tsx`/`.android.tsx` files *only* where behavior genuinely must differ.
- **Location:** `expo-location` (cross-platform), configured via its config plugin in `app.config.ts` so iOS `Info.plist` and Android manifest permissions are generated automatically (Section 10).
- **Device builds:** EAS Build (`eas.json`) to produce iOS and Android binaries; Expo Go / dev client for iteration on both platforms.
- **Backend:** Node.js + Express, TypeScript.
- **Database:** PostgreSQL. Use a migration tool (`node-pg-migrate` or Prisma — pick one, state it, be consistent).
- **Validation:** `zod` on every request boundary.
- **Auth:** JWT (short-lived access + refresh), passwords hashed with `argon2` (preferred) or `bcrypt`.
- **Token storage on device:** `expo-secure-store` — one API, backed by Keychain on iOS and Keystore/EncryptedSharedPreferences on Android. **Never** `AsyncStorage` for tokens.

Conventions: strict TypeScript (`strict: true`), no `any` in scoring code, functions pure where possible (the recommender core must be unit-testable without a DB).

---

## 4. Target repository structure

Create this structure. The **"← from prototype"** annotations tell you where each Claude Design screen maps in code (Section 5 expands on this).

```
caffe/
├── AGENTS.md                      # this file
├── .env.example                   # placeholders ONLY
├── .gitignore                     # must include .env
├── mobile/                        # React Native + Expo (iOS + Android, one codebase)
│   ├── app.config.ts              # ← Expo config: iOS+Android identifiers, expo-location plugin, permission strings
│   ├── eas.json                   # ← EAS Build profiles (dev / preview / production) for BOTH platforms
│   └── src/
│       ├── screens/
│       │   ├── OnboardingScreen.tsx      # ← prototype: preference quiz  (COLD-START INPUT)
│       │   ├── LocationGateScreen.tsx    # ← NEW: request/permission + fallback (manual neighborhood pick)
│       │   ├── DiscoverScreen.tsx        # ← prototype: main feed / ranked list
│       │   ├── ShopDetailScreen.tsx      # ← prototype: shop detail page
│       │   └── ProfileScreen.tsx         # ← prototype: profile / saved
│       ├── components/
│       │   ├── ShopCard.tsx              # ← prototype: shop card component
│       │   └── RecommendationReason.tsx  # ← NEW: transparency chip ("why this?")
│       ├── api/client.ts                 # typed fetch wrapper, attaches auth
│       ├── lib/secureStore.ts            # token read/write via SecureStore (both platforms)
│       ├── lib/location.ts               # ← DYNAMIC LOCATION: permission, getCurrentPosition, fallback, cross-platform
│       └── state/                        # store (context or zustand)
├── server/                        # Node + Express + PostgreSQL
│   └── src/
│       ├── index.ts               # app bootstrap, middleware wiring
│       ├── config/env.ts          # zod-validated env loading (fails fast)
│       ├── routes/
│       │   ├── auth.ts            # register / login / refresh
│       │   ├── shops.ts           # GET /shops, GET /shops/:id
│       │   ├── recommendations.ts # GET /recommendations   ← CORE ENDPOINT
│       │   └── interactions.ts    # POST /interactions (feedback events)
│       ├── recommender/           # ← THE HARD PART. Pure, testable, no DB imports here.
│       │   ├── index.ts           # orchestrates the blend, returns ranked+explained list
│       │   ├── coldStart.ts       # quickstart logic (zero-history path)
│       │   ├── contentBased.ts    # preference-vector ↔ shop-attribute similarity
│       │   ├── collaborative.ts   # item-item CF (kicks in as data accrues)
│       │   ├── scoring.ts         # the blended formula + Bayesian prior + distance decay
│       │   ├── explain.ts         # builds the transparency reason + confidence
│       │   └── types.ts           # UserPrefs, ShopFeatures, ScoredShop, etc.
│       ├── services/
│       │   └── geo.ts             # Google Places PROXY (key stays server-side)
│       ├── middleware/
│       │   ├── auth.ts            # JWT verify
│       │   ├── rateLimit.ts       # limit auth + recommendations endpoints
│       │   └── validate.ts        # zod middleware
│       ├── db/
│       │   ├── pool.ts            # pg pool + query helper (parameterized only)
│       │   └── migrations/
│       └── seeds/
│           └── shops.seed.ts      # ← LOAD Section 7 data here
└── tests/
    └── recommender/               # unit tests for scoring, cold-start, Bayesian prior
```

---

## 5. Prototype → code mapping (where to make the changes)

Work in this order. Each item names the prototype element and the file(s) that realize it.

1. **Onboarding / preference quiz** (prototype) → `mobile/src/screens/OnboardingScreen.tsx` + `server/src/recommender/coldStart.ts`.
   This screen is the *engine* of the quickstart solution — it collects the initial preference vector that content-based scoring needs when there is zero history. Capture: brew preference (espresso / pour-over-filter / milk-based / matcha-tea / cold-brew), primary use (focus-work / social / quick-grab), price tolerance ($ / $$ / $$$), max distance (default 15 mi, applied around the user's *live* location), dietary (oat/almond/soy, decaf), and "needs wifi + outlets" (bool). Persist to `user_preferences`.

1b. **Location acquisition** (NEW) → `mobile/src/screens/LocationGateScreen.tsx` + `mobile/src/lib/location.ts`.
   Right after onboarding (or on first Discover load), request foreground location via `expo-location`, get the current position, and hand coordinates to the recommendations call. If permission is denied or unavailable, fall back to a manual neighborhood picker (or Oxy's coordinates) — the app must never dead-end on a location prompt. This is a single cross-platform module; see Section 10 for how iOS/Android permissions are declared.

2. **Main feed / ranked list** (prototype) → `mobile/src/screens/DiscoverScreen.tsx` calling `GET /recommendations` **with the user's live `lat`/`lng`**. Each row renders a `ShopCard` + a `RecommendationReason` chip.

3. **Shop card** (prototype) → `mobile/src/components/ShopCard.tsx`. Add nothing that isn't in the data model; the "why this?" text comes from the API, not the client.

4. **Transparency chip** (NEW, elevate from prototype's implicit trust cues) → `mobile/src/components/RecommendationReason.tsx`. Renders `reason` + a confidence indicator (e.g. "High confidence" vs "Getting to know you"). This is Caffe's differentiator; make it visible on every card.

5. **Shop detail** (prototype) → `mobile/src/screens/ShopDetailScreen.tsx` calling `GET /shops/:id`. Detail view should also show the full reason breakdown (which features matched).

6. **Feedback capture** (may be implicit in prototype) → wire taps/saves/dismisses to `POST /interactions`. This is what lets the system graduate from cold-start (content-based) toward collaborative filtering over time.

---

## 6. The recommendation engine (the core work)

The recommender lives entirely in `server/src/recommender/` and is **pure** (no DB or network imports in the scoring modules — pass data in, get scores out). This makes it unit-testable and is a hard design constraint.

### 6.1 The cold-start ("quickstart") strategy — layered by data volume

The core idea: **the weight on collaborative filtering scales with how much we know about the user.** A brand-new user is served almost entirely by content-based matching + quality priors; as their interaction count grows, collaborative signal fades in.

Define a confidence blend factor:

```
α = n_u / (n_u + K)
```

where `n_u` = the user's interaction count and `K` = a smoothing constant (start `K = 10`). `α` runs 0 → 1 as the user accumulates history.

- **α ≈ 0 (new user):** ranking is content-based + quality prior + distance. This is the quickstart path.
- **α mid:** blend content and collaborative.
- **α → 1 (established user):** collaborative dominant, content-based used for diversity/fallback.

### 6.2 The blended score

For a user `u` and shop `s`:

```
score(u, s) = distance_gate(u, s) × [
                (1 - α) · content_sim(u, s)
              +      α  · collab(u, s)
              +   w_q   · bayesian_rating(s)
              +   w_c   · context_match(u, s)
]
```

Start with `w_q = 0.25`, `w_c = 0.15` and tune. Normalize all component scores to [0, 1] before combining.

### 6.3 Component definitions

- **`content_sim(u, s)`** — cosine similarity between the user's preference vector (from onboarding) and the shop's attribute vector (brew focus, work-friendliness, price tier, dietary support, vibe). See Section 7 for the attribute schema — it's already in the seed data.

- **`bayesian_rating(s)`** — shrink each shop's average rating toward the global mean so low-review shops don't unfairly top the list:

  ```
  bayesian_rating(s) = (v·R + m·C) / (v + m)
  ```

  where `v` = shop's rating_count, `R` = shop's avg rating, `C` = global mean rating across all shops, `m` = a prior weight (start `m = 50`).
  > This matters directly for the seed data: e.g. a 5.0-star shop with 2 reviews must **not** outrank a 4.6 with 339 reviews. The prior handles exactly this. Include a unit test for it.

- **`distance_gate(u, s)`** — hard filter beyond the user's max radius (default 15 mi), then a soft decay inside it. The center point is the **user's live coordinates** passed in on the request; only if none are supplied does the server fall back to Oxy (`34.1278, -118.2117`):

  ```
  distance_gate = 0                          if dist > max_radius
                = exp(-(dist²) / (2σ²))       otherwise   (start σ = 5 miles)
  ```

  Compute `dist` with the Haversine formula (`lib`/util), server-side, from the caller's coordinates to each shop. Never trust a client-supplied *distance*; the client supplies its *position*, the server computes distances. Validate incoming `lat`/`lng` with zod (valid ranges) and reject anything out of bounds.

- **`context_match(u, s)`** — boosts for hard/soft context: "needs wifi+outlets" → boost work-friendly shops; time-of-day vs. `hours` (don't recommend a shop that's closed); dietary needs met (oat milk etc.).

- **`collab(u, s)`** — item-item collaborative filtering. For the first release this can be a simple co-interaction similarity ("users who saved X also saved Y"); leave a clean interface so it can be upgraded to matrix factorization later. With no interaction data yet, `collab` returns a neutral 0 and `α` is ~0 anyway, so the system degrades gracefully to pure cold-start.

### 6.4 The transparency layer (`explain.ts`)

Every scored shop returns, alongside its score:
- **`reason`** — a short human sentence built from the top-contributing features, e.g. *"Because you like pour-over and quiet work spots — 1.2 mi away, 4.8★ from 385 reviews."*
- **`confidence`** — derived from `α` and data volume: `"getting_to_know_you"` (new user / thin data) vs `"high"` (established). Surfaced verbatim in `RecommendationReason.tsx`.
- **`contributions`** — the per-component scores (content/collab/quality/context/distance) so the detail screen can show the breakdown.

Rationale: the whole point of Caffe's trust layer is that users can *see why*. Store contributions; don't throw them away after ranking.

### 6.5 Required tests (`tests/recommender/`)

- Bayesian prior: low-count high-rating shop ranks below high-count solid-rating shop.
- Cold-start: with `n_u = 0`, ranking is fully explained by content + quality + distance (α ≈ 0, collab contributes ~0).
- Distance gate: shop beyond `max_radius` is excluded; nearer shop scores higher, all else equal. Ranking recentres correctly for two different caller locations, and falls back to Oxy when no location is supplied.
- Blend: as `n_u` rises, α rises and collaborative weight increases monotonically.
- Explanation: every returned shop has a non-empty `reason` and a `confidence`.

---

## 7. Seed data — real shops within 15 mi of Oxy

Load these into `server/src/seeds/shops.seed.ts`. Coordinates are real; `attrs` are the content-based feature tags the recommender consumes. `rating`/`rating_count` feed the Bayesian prior (note the deliberate low-count entries — they exercise the prior). Fill `price` where null using the `$/$$/$$$` cues in `attrs`.

```ts
export const SEED_SHOPS = [
  // --- Eagle Rock (closest to Oxy) ---
  { name: "Klatch Coffee (Eagle Rock)", lat: 34.1357599, lng: -118.2165692, rating: 5.0, rating_count: 2,   price: "$$", attrs: ["specialty","grab_and_go","roaster"] },              // low-count: prior test case
  { name: "Found Coffee",               lat: 34.1398703, lng: -118.1947032, rating: 4.6, rating_count: 339, price: "$$", attrs: ["specialty","neighborhood","some_work","closes_early"] },
  { name: "PDA Coffee",                 lat: 34.126838,  lng: -118.2188370, rating: 4.6, rating_count: 47,  price: "$",  attrs: ["specialty","tiny","grab_and_go","espresso_focus"] },
  { name: "Loop Espresso Club",         lat: 34.1391647, lng: -118.2041875, rating: 4.4, rating_count: 110, price: "$$", attrs: ["espresso_focus","speakeasy_vibe","work_friendly","matcha"] },

  // --- Highland Park ---
  { name: "Lumen Coffee",               lat: 34.1055902, lng: -118.2013578, rating: 4.8, rating_count: 96,  price: "$$", attrs: ["specialty","outdoor_patio","matcha","cozy"] },
  { name: "Modu Cafe",                  lat: 34.1187288, lng: -118.191963,  rating: 4.5, rating_count: 162, price: "$$", attrs: ["work_friendly","wifi","bakery","spacious"] },
  { name: "Obet & Del's Coffee",        lat: 34.0962255, lng: -118.2073619, rating: 4.8, rating_count: 38,  price: "$$", attrs: ["specialty","filipino","outdoor_patio","food"] },
  { name: "Vänskap Coffee",             lat: 34.1111023, lng: -118.1904288, rating: 5.0, rating_count: 11,  price: "$$", attrs: ["specialty","purist","grab_and_go"] },                  // low-count: prior test case

  // --- Silver Lake / Los Feliz ---
  { name: "Loquat Silver Lake",         lat: 34.0863784, lng: -118.2757240, rating: 4.8, rating_count: 33,  price: "$$$", attrs: ["specialty","aesthetic","roaster","matcha"] },
  { name: "rōk Coffee and Tea (SL)",    lat: 34.089355,  lng: -118.2769980, rating: 4.6, rating_count: 11,  price: "$$", attrs: ["matcha","tea","grab_and_go","open_late"] },
  { name: "Intelligentsia (Silver Lake)", lat: 34.0920642, lng: -118.2802477, rating: 4.4, rating_count: 1118, price: "$$", attrs: ["specialty","work_friendly","landmark","food"] },  // high-count anchor
  { name: "Olive and James (SL)",       lat: 34.0887496, lng: -118.2768253, rating: 4.4, rating_count: 25,  price: "$$$", attrs: ["matcha","tea","small","aesthetic"] },
  { name: "Maru Coffee (Los Feliz)",    lat: 34.1065841, lng: -118.2872865, rating: 4.6, rating_count: 703, price: "$$", attrs: ["specialty","signature","tiny","grab_and_go"] },
  { name: "15 Love Coffee",             lat: 34.1163897, lng: -118.2713795, rating: 5.0, rating_count: 6,   price: "$$", attrs: ["specialty","themed","limited_hours"] },                // low-count: prior test case
  { name: "MUD coffee",                 lat: 34.1060161, lng: -118.2728363, rating: 4.7, rating_count: 25,  price: "$$", attrs: ["specialty","airy","cozy","pastry"] },

  // --- Pasadena ---
  { name: "Criterion Coffee",           lat: 34.1466234, lng: -118.1478274, rating: 4.8, rating_count: 385, price: "$$", attrs: ["specialty","work_friendly","upstairs_seating","food"] },
  { name: "Milk Brew",                  lat: 34.1460993, lng: -118.1449828, rating: 4.8, rating_count: 30,  price: "$$", attrs: ["specialty","pour_over","signature"] },
  { name: "Copa Vida",                  lat: 34.1447129, lng: -118.1486833, rating: 4.5, rating_count: 1229, price: "$$", attrs: ["work_friendly","spacious","food","tea"] },
  { name: "mandarin coffee stand",      lat: 34.139309,  lng: -118.1318308, rating: 4.6, rating_count: 326, price: "$$", attrs: ["specialty","chinese","grab_and_go","no_seating"] },

  // --- Downtown LA ---
  { name: "Dalian's Café",              lat: 34.0493399, lng: -118.2544607, rating: 4.8, rating_count: 328, price: "$$", attrs: ["cafe","pastry","outdoor_seating","oat_milk"] },
  { name: "Enchanted Coffee LA",        lat: 34.0348419, lng: -118.2310951, rating: 4.9, rating_count: 29,  price: "$$", attrs: ["specialty","spacious","wifi","work_friendly"] },
  { name: "Awesome Coffee DTLA",        lat: 34.0399715, lng: -118.2632712, rating: 4.3, rating_count: 110, price: "$$", attrs: ["work_friendly","open_late","wifi","patio"] },
  { name: "Nice Coffee",                lat: 34.0509019, lng: -118.2572413, rating: 4.6, rating_count: 268, price: "$$$", attrs: ["aesthetic","work_friendly","expensive","dessert"] },
];
```

> Distance is computed at runtime via Haversine from **the user's live coordinates** to each shop — never stored on the shop. Oxy (`34.1278, -118.2117`) is used only as the fallback center when the caller supplies no location.

---

## 8. Security requirements (gate the "done" state)

These are mandatory. Treat any violation as a build failure.

**Secrets & keys**
- All secrets via environment variables loaded through `server/src/config/env.ts`, validated with zod, **fail-fast** if missing. Only `.env.example` (placeholders) is committed; `.env` is in `.gitignore`.
- The **Google Places / Maps API key lives server-side only**, used exclusively in `server/src/services/geo.ts`. The mobile app calls *your* backend, never Google directly. Restrict the key by API + platform in the Google console.
- **HOLD on Google Places integration until further notice.** The current Google Cloud key is provisioned on a school account that will be deactivated after graduation, and this build is deliberately not wired up to it yet. `services/geo.ts` should exist only as a stub (exported, typed, not called from any route) — do not implement real Places calls, do not add the key to `.env`/`.env.example` beyond a placeholder. Nothing in the recommender or routes needs it: shop data is served entirely from the Section 7 seed list. Resume real Places integration only when explicitly told the account has switched to a personal one.
- **Exception — live shop photos (authorized by Karen, Oct 2026).** `GET /shops/:id/photo` calls Google Places (New) through `services/geo.ts` to return one photo per shop by its stored `place_id`. Nothing from Google is stored (Maps Platform terms): each call returns a short-lived image URL plus the photographer credit, and the app must show that credit and "Google Maps" with the photo. The route requires sign-in and is rate-limited because calls are billed. Karen puts the key in `server/.env` herself; never read it, print it, or write it to any file. Everything else in this HOLD still stands: no other Google calls, and shop data still comes from the catalog. Expect the key to stop working when the school account is deactivated after graduation; the app then falls back to its tiles.

**Auth & sessions**
- Passwords hashed with `argon2` (or `bcrypt`), never stored or logged in plaintext.
- JWT: short-lived access token + refresh token. Verify in `middleware/auth.ts`.
- On device, store tokens with `expo-secure-store` (Keychain / EncryptedSharedPreferences). **Never** `AsyncStorage` or plaintext.

**Database**
- **Parameterized queries only** via the `pool.ts` helper — no string interpolation into SQL anywhere.
- App connects with a **least-privilege** DB role (no superuser). Migrations are forward-only and reviewed.

**Input & transport**
- Validate every request body/param/query with zod at the boundary (`middleware/validate.ts`); reject malformed input.
- Rate-limit auth and `/recommendations` endpoints (`middleware/rateLimit.ts`).
- HTTPS/TLS only in any deployed environment. CORS restricted to an allowlist, not `*`.

**Location & privacy (this app handles sensitive geodata)**
- Treat user coordinates as sensitive PII. Request **foreground** location only (`whenInUse` / `ACCESS_FINE_LOCATION`), with a clear purpose string on **both** platforms; degrade gracefully if denied (manual neighborhood pick, or Oxy fallback). Handle the "permanently denied / blocked" state: iOS can't re-prompt and Android has "don't ask again" — route the user to system Settings rather than looping the prompt.
- Send coordinates to the backend **in the POST body over HTTPS, never in a URL/query string** and never in logs. Round stored coordinates to the precision actually needed (~2–3 decimal places is plenty for a 15-mile recommender); don't retain precise location history without reason.
- Ask for location *when it's needed* (at first Discover), not eagerly at launch — better trust and better store-review outcomes on both platforms.

**Logging & dependencies**
- Never log secrets, tokens, passwords, full auth headers, or precise location.
- Commit a lockfile; run a dependency audit; keep dependencies current.

---

## 9. Suggested build order

1. Scaffold repo (Section 4), `.gitignore` + `.env.example`, `config/env.ts` (fail-fast).
2. DB: schema/migrations for `users`, `user_preferences`, `shops`, `interactions`. Seed shops (Section 7).
3. Recommender core (pure modules) + its unit tests (Section 6) — **build and test this before wiring HTTP.** The core takes a caller location as input from the start.
4. Routes: auth → shops → recommendations (accepts `lat`/`lng` in body) → interactions, each with zod validation + rate limiting.
5. Mobile scaffold with Expo (managed), `app.config.ts` + `eas.json` configured for **both** iOS and Android (Section 10).
6. Mobile: Onboarding (cold-start input) → **Location gate (dynamic `expo-location` + fallback)** → Discover feed → transparency chip → Shop detail → feedback wiring.
7. Verify on **both** an iOS simulator/device and an Android emulator/device (Section 10).
8. Security pass against Section 8 checklist before calling it done.

---

## 10. Cross-platform (iOS + Android) & dynamic location — where the changes go

The whole point of the Expo managed workflow is **one codebase, both platforms.** You are not writing an iOS app and an Android app; you're writing React Native once and letting config plugins generate the native bits. The platform-specific work is almost entirely *configuration*, concentrated in three files.

**1. `mobile/app.config.ts` — declares both platforms + location permissions.**
This is where iOS and Android diverge, and it's declarative, not code:
- `ios.bundleIdentifier` and `android.package` (e.g. `edu.oxy.caffe`).
- The `expo-location` **config plugin**, which generates the iOS `Info.plist` key (`NSLocationWhenInUseUsageDescription`) and the Android manifest permission (`ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`) for you. Set the user-facing purpose string here — the exact sentence users see on the permission dialog on both platforms.
- Do **not** hand-edit `Info.plist` or `AndroidManifest.xml`; in managed Expo they're generated. Change permissions here.

**2. `mobile/src/lib/location.ts` — the one dynamic-location module (cross-platform).**
- Uses `expo-location`: `requestForegroundPermissionsAsync()` then `getCurrentPositionAsync()`. Same code path on both platforms.
- Returns `{ lat, lng }` on success; on denial returns a typed "denied" result so the UI can show the fallback picker. Handle the blocked/"don't ask again" case by deep-linking to system settings.
- Callers pass the coordinates into the `GET /recommendations` request body. No platform branching needed here.

**3. `mobile/eas.json` — builds binaries for both platforms.**
- Define `development`, `preview`, and `production` profiles. EAS Build produces an iOS build and an Android build from the same profiles.
- Note the practical constraint: **building/running the iOS binary needs macOS (or EAS's cloud macOS builders); Android builds run anywhere.** If you're not on a Mac, use EAS cloud builds for iOS and an Android emulator locally for fast iteration. This is an environment fact for the user, not a code change.

**Everything else is shared.** Screens, components, the API client, secure storage (`expo-secure-store` abstracts Keychain vs. Keystore), and state are written once. Reach for `Platform.select(...)` or `Component.ios.tsx` / `Component.android.tsx` **only** when a genuine UX difference demands it (e.g. a platform-idiomatic date picker) — default to shared code.

**Backend implication of dynamic location:** `GET /recommendations` accepts optional `lat`/`lng` (validated by zod, valid coordinate ranges). Present → recenter ranking there. Absent → Oxy fallback. The recommender core already takes location as a parameter, so no core changes are needed — only the route's input contract and validation.

**How to verify both platforms are actually working:**
- iOS: simulator (Mac) or a physical iPhone via Expo dev client. Grant, then deny, location — confirm the fallback picker appears.
- Android: emulator (set a mock GPS location in the emulator's extended controls) or a physical device. Repeat the grant/deny check.
- Confirm the same `Discover` feed recenters when you change the mock location on each platform.

---

*End of AGENTS.md. When in doubt: ask, don't guess. Never commit a secret. Every recommendation must explain itself.*
