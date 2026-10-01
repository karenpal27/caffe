# Caffe — Project Notes

Working notes for presentations and the thesis write-up. Revised 2026-09-20.

This is the thesis-facing document: what was decided, why, what the evidence is,
and what is still open. `AGENTS.md` remains the build spec and wins on any
engineering question.

---

## 1. Where the project stands

| Area | Status |
|---|---|
| App (mobile, server, recommender) | Working — content-based blend, cold-start handoff, transparency chips |
| Shop catalog | **58 shops collected** (28 Eagle Rock, 30 Highland Park) |
| Hand annotation | Not started — 12 of 28 fields empty across all shops |
| CosRA / TECosRA implementation | **CosRA + TECosRA done and unit-tested** (`server/src/recommender/cosra.ts`) |
| Evaluation corpus | Yelp pipeline written, dataset not yet downloaded |
| Evaluation harness (metrics) | Not started — next build |
| Dynamic trust weight | Designed, not implemented |
| User survey | Drafted separately, not yet reviewed against the data gaps |

---

## 2. The research question

Caffe is a coffee-shop recommender with a **trust and transparency layer**. The
headline claim is cold start: a brand-new user with zero history should get
useful, explainable recommendations in their first session.

The contribution is to implement **TECosRA** (Chen, Cheng, Wu, Chen & Wang,
*Applied Sciences* 15(18):9935, 2025) with its published **static** trust weight,
then extend it with a **dynamic** trust weight — which the paper does not have,
and which is therefore original work.

### Why TECosRA suits the cold-start claim

Work through the algorithm for a user with no interactions but at least one trust
edge. Their own diffused resource `f'ᵢ` is zero, so the ranking reduces to
`f_iα = λ · f^T_iα` — entirely the preferences of the people they trust, with λ a
positive constant that cannot change the ordering. **The algorithm returns a
complete, sensible ranking for a user who has done nothing.**

Compare the current Caffe blend, where `α = n/(n+10)` multiplies the collaborative
term: at `n = 0` that term contributes nothing, and cold-start users are carried by
content matching alone.

This is verified, not asserted — see the cold-start tests in
`tests/recommender/cosra.test.ts`.

---

## 3. Decision log

Short records of what was chosen and why. These are the questions most likely to
be asked in a defense.

**D1 — Collect real shop data despite the Google Places HOLD.**
`AGENTS.md` §8 forbids Google integration. The exception is narrow and structural:
collection is offline, run manually, and no route, service or recommender calls
Google at runtime. *The §2/§7/§8 amendments authorizing this have not been written
yet — this is an outstanding action, not a closed decision.*

**D2 — Unknown is null, never false.**
Absence of a keyword in five reviews is not evidence of absence. Every field
carries provenance (source + confidence), and claims the app says out loud require
medium or high confidence. Consequence: `wifi` has a value for 5 of 58 shops
rather than a confident-looking 58.

**D3 — Leaflet + OpenStreetMap for the research viewer, not Google Maps.**
Three separable layers: data (Google Places), map library (Leaflet), tiles
(OpenStreetMap). Google's JS Maps API bills per map load and would require an API
key inside a file meant to be shared. Limitation: Google's terms restrict showing
Places data on a non-Google map in a shipped product — fine for an internal
research tool, a real constraint for deployment.

**D4 — Trust must be derived, because Caffe has no social graph.**
The schema has no follows or friends. `b_ij` is all zeros, so TECosRA would
degenerate to CosRA. Following BiTCF (An, Jiang & Li, *Sensors*, 2023), trust is
derived from co-visitation and rating agreement instead of explicit social links.
This must be stated plainly: derived trust is behavioral similarity, not social
trust, and that weakens the "social recommender" framing.

**D5 — Gowalla as the evaluation corpus; the local cafés as the deployment catalog.**
Two datasets, two questions. Gowalla (SNAP) answers "does TECosRA beat the
baselines?" — real users, a real friendship graph, implicit check-ins (closer to
Caffe's saves than reviews are), and it covers Los Angeles. The local cafés answer
"does Caffe work in these neighborhoods?" They are not merged. Rejected:
FilmTrust and Epinions (out of domain) and the Yelp Open Dataset (no Los Angeles;
revised 2026-09-22).

**D8 — Only independent cafés.** Chains are out of scope; the five Starbucks are
listed with a reason in `data/shops/excluded.csv`, so re-collection cannot bring
them back. Open: whether tea shops and grocery-store counters count.

**D6 — No matrix factorization, no neural methods.**
BiTCF uses ~300,000 check-ins; LightGCN needs more. Caffe will have hundreds of
interactions. Diffusion methods work at that scale; factorization fits noise.
This belongs in the limitations section, stated as a deliberate choice.

**D7 — Implementation validated by unit test, not by reproducing published results.**
Reproducing the paper's numbers would have required FilmTrust, which was rejected
on domain grounds. Instead, 25 tests verify the equations against hand-derived
values. Stated limitation: no independent end-to-end reproduction.

### Three ambiguities in the source paper

Resolved toward the original CosRA paper (Chen et al., *Physica A*, 2017), and
documented in `cosra.ts`:

1. Equation 1's normalizer prints `k_j`, which is never defined; the surrounding
   text defines only `k_α`, `k_β`, `k_i`. Implemented as `√(k_α · k_β)`.
2. `k_i` means the user's **item degree** in Eq. 1 but their **trust out-degree**
   in Eq. 4. Kept as separate quantities.
3. Eq. 5 leaves the index `j` of `b_ij` unbound, since Eq. 4 already averaged over
   the trusted set. Read as "i trusts somebody," which `f^T` encodes by being
   empty otherwise.

---

## 4. The data, and what is missing

93 candidates searched → 58 kept. Dropped: outside the target ZIPs, permanently
closed, or not a coffee or tea place.

**What Google supplied well:** rating and rating count (57/58), hours (56/58),
wheelchair access (54/58), parking (49/58), price (44/58), outdoor seating (36/58).

**What is at zero across all 58 shops:** seating capacity, seating types, noise
level, vibe tags, speed of service, menu variety, dietary options, drink
specialties, specialty coffee, roasting, parking ease, busyness.

**The pattern:** Google knows *facts about a business*. It does not know *what a
place feels like to sit in*. Every empty field is experiential — and experiential
fields are what a coffee-shop recommender actually needs.

### Two concrete consequences

**14 of 58 shops have no price level**, and the `shops` table requires price as
NOT NULL, so only **44 of 58 are currently ingestable**. Cheapest possible fix: a
one-second judgment per shop, readable from a menu photo.

**No shop can currently emit a `wifi` or `work_friendly` tag.** Four shops have
wifi evidence, all from a single review keyword, which the provenance gate
correctly rejects. Since `work_friendly` (weight 1.0) and `wifi` (0.9) are the
top-weighted tags for the "focus work" persona, **the new catalog is effectively
invisible to the most important user type.**

That is the finding to build a slide around: *collection succeeded and the
recommender still cannot use most of it.* It is the argument for the fieldwork
and the survey, not a setback.

### Priority annotation order

700 judgments to fill everything. These five columns (290 judgments) unlock almost
all recommender behavior:

1. `price_level` — unblocks the 14 skipped shops
2. `wifi`, `power_outlets` — unblock `wifi` and `work_friendly`
3. `seating_capacity` — `work_friendly`, `spacious`, `tiny`
4. `vibe_tags` — `cozy`, `aesthetic`, `grab_and_go`
5. `drink_specialties` — `espresso_focus`, `pour_over`, `matcha`

Price, offering and drink specialties are readable from a menu board. Only wifi,
outlets, seating and vibe need sitting inside.

---

## 5. Evaluation plan

### Baseline ladder

Every credible evaluation needs baselines. Popularity is the one people skip and
shouldn't — it is notoriously hard to beat on sparse data, and **if it wins, that
is a result, not a failure.**

| # | Method | Status |
|---|---|---|
| 1 | Random | to build (~20 min) |
| 2 | Most popular | to build (~1 hr) |
| 3 | Content-based | already built (§6 content term) |
| 4 | Item-kNN co-visitation | already built (`collaborative.ts`) |
| 5 | CosRA (λ = 0) | **done** |
| 6 | TECosRA, static trust | **done** |
| 7 | TECosRA, dynamic trust | designed |

### Metrics

| Metric | Source | Measures |
|---|---|---|
| NDCG@10 | standard | Ranking quality, position-sensitive |
| Precision@5/@10, Recall@10, F1 | TECosRA, BiTCF | Comparable to the source papers |
| AUC, Ranking Score | TECosRA | Comparable to their published numbers |
| **Coverage** (user + catalog) | Massa & Avesani | Where trust actually pays off |
| Intra-similarity, Hamming, Novelty | TECosRA | Diversity; guards against a same-eight-shops recommender |
| Geographic distance penalty | own addition | Penalizes top ranks outside a feasible radius |
| Cold-start slices at n = 0,1,3,5,10 | BiTCF, Massa | The headline deliverable |
| Shilling robustness | robustness literature | The argument *for* trust |
| Perceived trust | ResQue / user study | The transparency layer |

Report losses as well as wins. The TECosRA authors lost on ranking score to plain
CosRA and on diversity to heat conduction, and said so.

### Protocol

10-fold cross-validation, list length L = 10, λ swept 0 → 1. Fixed catalog,
vocabulary, personas and random seed across every variant — only one thing changes
per comparison. Record which catalog version produced each number: adding 58 shops
changes results independently of any algorithm change.

### On synthetic users

Inventing personas, inventing their preferences, then checking the recommender
ranks the way those personas would want tests that the code implements its own
assumptions. That is a **sensitivity analysis**, not an accuracy measurement, and
must be labeled as such.

---

## 6. Risk register

| Risk | Severity | Mitigation |
|---|---|---|
| **No users, no interactions, no social graph** — TECosRA cannot run on Caffe data | **High** | Yelp corpus (D5); derived trust (D4); a pilot if time allows |
| Yelp may not include Los Angeles | Medium | Any metro works for algorithm evaluation; check on download |
| Hand annotation is ~15 hours of fieldwork | Medium | Priority order above; five columns, not twelve |
| School Google account deactivates after graduation | Medium | Collection is done; `google_fetched_at` recorded for refresh |
| AGENTS.md amendments unwritten (D1) | Medium | Write before any ingest work lands |
| Derived trust weakens the social-recommender claim | Medium | State it plainly rather than let a reviewer find it |
| Scope creep (drink-level recommendations, AR, LLMs) | Medium | Out of scope this semester; future work section |

---

## 7. Open questions

1. Where does `b_ij` come from — derived from co-visitation, from review
   agreement, or a real follow feature? (D4 picks derived; the specific formula is
   still open.)
2. Does the current Yelp release cover Los Angeles, and do any of the 58 shops
   appear in it? `python data/yelp/prepare_yelp.py match` answers this.
3. Which dynamic trust formulation — exponential update, time-decayed agreement,
   or Beta-Bernoulli? Beta is preferred: it yields a confidence interval for free,
   which feeds the transparency layer.
4. Pilot or no pilot? Ten users for a week would enable leave-one-out evaluation
   on real data.
5. Chains: five Starbucks locations are in the catalog. Keep or cut?

---

## 8. Suggested slide order

1. **The problem** — a recommender needs a catalog; the seed was ~20 hand-entered shops
2. **The pipeline** — search → details → filter → annotate → merge (one diagram)
3. **What came back** — 93 candidates, 58 shops, 28/30 split (screenshot the viewer)
4. **The design rule** — unknown is null, never false; provenance on every field
5. **The gap** — 12 of 28 fields at zero (the table from §4)
6. **Why** — Google knows facts, not feelings
7. **The consequence** — no shop matches "I want to work here," the biggest user need
8. **The algorithm** — TECosRA, and why it answers cold start (§2)
9. **The evaluation** — two datasets, baseline ladder, metric table
10. **Limitations** — Google terms, no real users, derived trust, student-skewed survey
11. **Next** — fieldwork, harness, dynamic trust

---

## 9. What to do next

1. Fill the five priority annotation columns; `merge` until clean
2. Download Yelp; run `prepare_yelp.py stats`, then `match` — the LA overlap check
   is the cheapest high-information experiment available
3. Build the metrics harness (NDCG, precision, recall, coverage, diversity)
4. Run the baseline ladder on the Yelp corpus; sweep λ
5. Implement dynamic trust; ablate against static
6. Write the AGENTS.md amendments (D1) before any ingest work lands
