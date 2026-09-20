# Phase E — Ingest Eagle Rock + Highland Park shops

Handoff for Claude Code in `~/caffe`. Written against `AGENTS.md`, `RUNBOOK.md`, `contentBased.ts`, `explain.ts`, `scoring.ts`, `routes/recommendations.ts`, `seeds/run.ts`, and the `shops` migrations as they exist on `main`.

## 1. The flow

```
Google Places (offline, run by Karen)
   -> data/shops/collect_shops.py collect     -> out/google_snapshot.json + annotations.csv
   -> Karen fills annotations.csv (site visits)
   -> data/shops/collect_shops.py merge       -> out/shops.json   (validated against caffe_shop_schema.json)
   -> server/src/seeds/shopAdapter.ts         -> app rows (attrs tags, price tier, rating, city)
   -> shops table (existing columns + place_id, neighborhood, features jsonb)
   -> fetchAllShops() -> ShopFeatures -> recommender -> Discover / Map / Detail
```

Nothing in the running app or the recommender ever calls Google. The Places call happens once, offline.

## 2. Edits to AGENTS.md (it wins over everything, so it has to change first)

Without these, Claude Code will correctly refuse or revert Phase E.

**§2, replace the "Do not fabricate" bullet with:**
> Do not fabricate coffee-shop data. The §7 list is verbatim and is never modified or deleted. Exception, authorized by Karen on advisor direction: shops in Eagle Rock and Highland Park are added from Google Places via the offline collection pipeline in `data/shops/`. Every added shop must carry a real Google `place_id`. Never invent a shop, an attribute value, or a default; unknown is null.

**§7, add after the seed block:**
> Phase E adds shops from `data/shops/out/shops.json`. Existing rows are enriched, never replaced or deleted: `interactions.shop_id` and reviews reference `shops.id` with ON DELETE CASCADE, so replacing a row destroys user history. For a matched §7 shop, name, rating, rating_count and price stay as seeded; only `place_id`, `neighborhood`, `features`, and additional `attrs` are added.

**§8, add under the Google Places HOLD:**
> The HOLD stands for runtime: no route, service or recommender code may call Google, and `services/geo.ts` stays a stub. The one permitted use of the key is the offline script `data/shops/collect_shops.py`, run by Karen from her own shell with the key exported as an environment variable. Claude Code must not run that script, read the key, or write it to `.env`, `.env.example`, or any committed file. The school account is deactivated after graduation, so collection has to finish before then.

## 3. Repo layout

```
data/shops/
  collect_shops.py            # Python, offline, run by Karen
  test_collect_shops.py       # offline test with fake Google responses (no key needed)
  caffe_shop_schema.json
  PHASE_E_shop_ingest.md      # this file
  .gitignore                  # ignores out/* except annotations.csv, and .venv/
  out/annotations.csv         # Karen's hand annotations. COMMIT THIS: it is the durable layer.
  out/shops_view.html         # table + map of everything collected (regenerable, not committed)
  out/shops_overview.csv      # the same list as a spreadsheet (regenerable, not committed)
  out/google_snapshot.json    # raw collected records (regenerable, not committed)
  out/shops.json              # merged, schema-validated records (regenerable, not committed)
server/src/seeds/
  shopAdapter.ts              # NEW: pure function, record -> row
  ingest.ts                   # NEW: loader (leave run.ts and shops.seed.ts untouched)
tests/seeds/shopAdapter.test.ts
```

## 4. Schema record -> `attrs` tags (only tags the recommender already knows)

Rules that apply to every row:

- **Null never emits a tag.** Tags are presence-only, so an absent tag reads as "no" to cosine similarity. Unknown must stay absent and must not be guessed.
- **Provenance gate for claims the app will say out loud.** `explain.ts` builds "Because you like wifi and work-friendly space" from matched tags. Emit `wifi` and `work_friendly` only when `provenance` confidence is `medium` or `high` (site visit, Google field, or 2+ review mentions). A single review keyword does not qualify.
- **Nothing here changes scoring weights.** New shops are the only change to rankings in Phase E.

| Schema field | Rule | Tag |
|---|---|---|
| `amenities.wifi` | true | `wifi` |
| wifi + outlets + seating | `wifi` true AND `power_outlets` is limited/plentiful AND `seating_capacity` >= 3 (all non-null), OR `vibe_tags` has `quiet_study` | `work_friendly` |
| `amenities.outdoor_seating` | true | `outdoor_seating` |
| `amenities.seating_capacity` | >= 4 / <= 2 / == 1 | `spacious` / `tiny` / `tiny` + `no_seating` |
| `atmosphere.vibe_tags` | contains cozy / aesthetic / quick_grab | `cozy` / `aesthetic` / `grab_and_go` |
| `menu.offering` | coffee_plus_pastries / light_food or full_menu | `bakery` + `pastry` / `food` |
| `menu.drink_specialties` | espresso / pour_over / matcha / tea | `espresso_focus` / `pour_over` / `matcha` / `tea` |
| `menu.serves_tea` | true | `tea` |
| `menu.specialty_coffee` | true | `specialty` |
| `menu.roasts_in_house` | true | `roaster` |
| `menu.milk_alternatives` | contains oat | `oat_milk` |
| `hours.periods` | closes at or after 21:00 on most days (threshold to confirm with Karen) | `open_late` |
| `menu.price_level` | 1 / 2 / 3 or 4 | `$` / `$$` / `$$$` (the DB CHECK allows three tiers; 4 clamps to `$$$`) |
| `quality.rating`, `quality.rating_count` | direct | `rating`, `rating_count` columns |
| `neighborhood` | direct | `neighborhood` column (new), `city` = "Los Angeles" |

Two of these tags, `pastry` and `open_late`, are in the seed vocabulary and in `ATTR_PHRASES` but have no weight in `contentBased.ts`, so they are informational only until a later scoring change.

**Readiness gate:** the `shops` table has `rating`, `rating_count`, `price` as NOT NULL. A record missing any of them is skipped and listed in a report, never defaulted.

**Held back until Phase E5 (each is a scoring change and needs the eval harness):** tags `almond_milk`, `soy_milk`, `cold_brew`, `dog_friendly`; the `hours` column; noise, parking and pet fields. They all live in the `features` jsonb for now.

## 5. Prompts (RUNBOOK style: one at a time, commit and stop)

Standing rule for every phase: commit messages contain no Claude attribution or co-author trailers.

### E1 — Additive migration
> Read AGENTS.md (including the Phase E amendments in §2, §7, §8). Add ONE forward-only node-pg-migrate migration to `shops`: `place_id text UNIQUE NULL`, `neighborhood text NULL`, `features jsonb NULL`, `google_fetched_at timestamptz NULL`. No drops, no NOT NULL on new columns, no data rewrite. Show me the migration file before running it. Ask before running it against any database other than local. Commit and stop.

### E2 — Adapter and tests (pure, no DB)
> Implement `server/src/seeds/shopAdapter.ts` exactly per the mapping table and rules in `data/shops/PHASE_E_shop_ingest.md` §4: pure function from a schema record to `{ name, lat, lng, rating, rating_count, price, attrs, city, neighborhood, place_id, features, google_fetched_at }` or `{ skipped: reason }`. No `any`. Write `tests/seeds/shopAdapter.test.ts`: null never emits a tag; a single-mention wifi does not emit `wifi`; price 4 clamps to `$$$`; a record with null rating is skipped with a reason; every emitted tag exists in the `contentBased.ts` vocabulary. Do not touch scoring weights or `DIETARY_AFFINITY`. Run the tests, show me the output, commit and stop.

### E3 — Loader with a dry run
> Add `server/src/seeds/ingest.ts` reading `data/shops/out/shops.json` through the adapter. Match each record to an existing row by `place_id`, else by distance under 100 m plus fuzzy name. Matched rows: UPDATE only `place_id, neighborhood, features, google_fetched_at` and union new tags into `attrs`; never change name, rating, rating_count or price. Unmatched records: INSERT with city "Los Angeles". Idempotent by `place_id`, parameterized queries only, one transaction. Do NOT write the `hours` column. `--dry-run` must print matched / new / skipped-with-reason lists and change nothing. Run only the dry run and show me. Commit and stop.

### E4 — Verify in the app, then measure
> With my go-ahead, run the real ingest locally. Confirm `SELECT neighborhood, count(*) FROM shops GROUP BY 1`, that Map shows pins in Eagle Rock and Highland Park, and that Discover still returns `reason` and `confidence` for every row. Then run the eval harness on the seed-only catalog and on the expanded catalog and report the metric deltas. Change no weights. Commit and stop.

### E5 — Scoring changes (separate, gated by the harness)
> One change at a time, harness before and after each: (1) implement the open-now check in `contextMatch` using `features.hours` in America/Los_Angeles, replacing the 0.5 placeholder, then populate the `hours` column; (2) add `almond_milk` / `soy_milk` and fill the empty `DIETARY_AFFINITY` entries; (3) add `cold_brew` to `BREW_AFFINITY`; (4) add phrases for every new tag to `ATTR_PHRASES` in `explain.ts`.

## 6. Things to decide or confirm

1. **Tag parity.** Seed shops carry hand-written tags like `specialty`, `signature`, `landmark`. New shops get only what the schema can support, so they may rank lower for reasons that are about tagging, not quality. The E4 harness comparison is how you find out.
2. **Hours before the check exists.** `contextMatch` pushes a neutral 0.5 whenever `hours` is non-null, which dilutes the wifi and dietary signals. That is why hours stay out of the column until E5.
3. **Frozen baseline.** Your ablation (baseline, static trust, dynamic trust) needs a fixed catalog and vocabulary per run. Record which catalog each reported number used.
4. **Google terms.** Names, ratings, rating counts, hours and reviews are not cacheable under the Maps Platform terms, and the existing seed's ratings may already be Google-derived (worth confirming where they came from). Raise it with your advisor and keep `google_fetched_at` so data can be refreshed or replaced.
5. **Neighborhood label.** It comes from ZIP (90041, 90042). ZIP 90042 also covers Mt. Washington and parts of Garvanza; use `neighborhood_override` in `annotations.csv` when you expand.
