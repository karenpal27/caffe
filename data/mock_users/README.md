# Mock users (synthetic personas)

Caffe has no real users yet, so the trust-dynamics evaluation is a **simulation study**: synthetic users + the real shop catalog. This folder builds the **users only**. It never reads shop records and never creates interactions (visits, ratings, check-ins). Those come later, in a separate step.

## What a mock user is

Each profile in `out/mock_users.json` has three layers:

| Layer | Field | What it is | Who sees it |
|---|---|---|---|
| Stated | `onboarding` | The answers the user gives the app (onboarding v2, Oct 2026). It uses the app's exact enums and camelCase keys: `brewPref` (espresso, pour over, milk-based, matcha, tea, non-caffeinated), `primaryUse`, `priceTolerance`, `maxDistanceMi`, `dietary`, `needsWifiOutlets`, `noisePref`, `workNeed`, `transport`, `foodPref`, `sweetness`, `showVisited`. Roast, syrup, milk, hot/iced and strength are no longer asked. | The recommender |
| Hidden | `hidden_taste` | What the user actually wants. It is written in the shop schema's vocabulary: noise level, seating, speed, parking, wifi/outlets, outdoor, pets, vibe tags, drink specialties, specialty coffee, late hours, and price, distance and rating sensitivity. | Only the simulator |
| Behavior + trust | `behavior`, `trust` | Parameters for the later simulation: visits/week, exploration, acceptance threshold, feedback propensity, initial trust, **kappa** (loss/gain ratio), gain rate, recovery rate (gamma) and churn threshold. | Only the simulator |

The stated answers are a **noisy report** of the hidden truth. For example, 15% of users name their second-favorite brew, and `needsWifiOutlets` agrees with true wifi/outlet importance about 88/92% of the time. All the rates are in `persona_config.json` under `reporting_noise`. `hidden_taste.true_answers` records what a perfectly self-aware user would have said, so the gap can be measured (see `out/mock_users_summary.md`).

## Why hidden taste includes things onboarding never asks

Suppose the simulated "truth" used only the onboarding answers. Then a recommender that reads those answers would score perfectly by construction, and the evaluation would be circular. Real people also care about noise, parking, speed, pets and vibe, and they misreport their own preferences. Putting those factors only in `hidden_taste` means the recommender has to cope with the same uncertainty it would face with real users.

## Honest labeling

These are **not real people**. Any number computed with them is a **simulation / sensitivity analysis** and must be labeled that way in the thesis. The PRD evidence (a survey of 12 Oxy students and 11 interviews) tells us *which* factors matter and in *which direction*: proximity, parking, aesthetics, iced drinks, late hours, wifi for studiers, use-case filters, tea drinkers, and the fact that one bad recommendation damages trust. It does **not** give magnitudes. Almost every number in the config is therefore tagged `"assumption - vary in sensitivity analysis"`. The output's `meta.assumption_parameters` lists every such path. Kappa in particular is an assumption: lognormal, median 2.0, sigma 0.35.

## Regenerate

```
cd data/mock_users
python3 generate_users.py --n 200 --seed 42 --config persona_config.json --out out/
python3 test_generate_users.py
```

The generator uses only the Python standard library. The same seed and config produce byte-identical files, and `mu_001` is the same person whether you generate 200 or 2000 users.

## Swapping in real survey numbers later

1. Open `persona_config.json` and find the block, e.g. `trust.kappa`.
2. Change the numbers. For kappa, compute each respondent's ratio `kappa_i = trust_decrease_after_bad_rec (1-5) / trust_increase_after_good_rec (1-5)`, then set `median` to the median of those ratios and `sigma` to the standard deviation of `ln(kappa_i)`.
3. Rewrite that block's `source` to cite the data, e.g. `"survey 2026-10, n=34, Q7/Q8"`. Remove the word "assumption" so it drops out of `meta.assumption_parameters`.
4. Regenerate and rerun the tests. The config hash in the output changes, which records which version produced a given result.

The generator refuses to run if any numeric block lacks a `source` or if a weights table does not sum to 1.

## Files

- `generate_users.py`: the generator (CLI above)
- `persona_config.json`: every distribution parameter, each with a `source`
- `mock_user.schema.json`: JSON Schema (draft 2020-12) for one profile
- `test_generate_users.py`: tests (stdlib `unittest`)
- `out/mock_users.json`: the profiles (meta block + one user per line)
- `out/mock_users_summary.md`: marginal distributions and stated-vs-true disagreement
- `out/mock_users_onboarding.csv`: onboarding answers only, for a quick look in Numbers

## Simulation and offline evaluation

`simulate.py` turns these users into visit histories against the real catalog
(`data/shops/clean/shops_model_all.csv`, all four neighborhoods; `--catalog er_hp` for the Eagle Rock + Highland Park slice). Each user's true utility for each shop
comes from `hidden_taste` only, using a formula written separately from the app's
content scorer. Visits are sampled from that utility for 8 weeks; the relevant set is
the user's top 5 unvisited shops. Output: `out/sim/eval_seed<N>.json` (git-ignored,
regenerate any time; same seed = identical file).

```
cd data/mock_users
python3 simulate.py --seeds 1 2 3 4 5
python3 test_simulate.py
cd ../../server
npm run eval:sim
```

`npm run eval:sim` runs `server/scripts/sim-eval.ts`: random, popular, the live app's
blend, explore, CosRA and TECosRA (derived trust, λ = 0.25 / 0.5 / 1), with three
experiments (overall, cold start at 0/1/3/5/10 visits, by archetype). Results:
`out/results/sim_report.md` and `out/results/sim_results.json`. All numbers are a
simulation / sensitivity analysis.

Assumptions to vary in sensitivity analysis: 8 weeks of history, top-5 relevant set,
choice temperature 0.15 + 0.35 × exploration propensity, trust = 10 most similar users
(half onboarding agreement, half shared visits).

## Onboarding v2 (Oct 2026)

The app's onboarding dropped roast, syrup, milk, hot/iced and strength, split matcha from tea,
added non-caffeinated, and added noise, work needs, transport, food, sweetness and "only new
places". The generator follows it:

- Each user still draws a hidden favorite drink (`hidden_taste.hidden_favorite_drink`, the v1
  options). The stated `brewPref` is the v2 option they like most, so cold-brew lovers state
  their next favorite. A decaf need makes non-caffeinated drinks a favorite.
- The new answers are read off the hidden taste (noise ideal and weight, wifi and outlet
  importance, transport, flavored-latte affinity, exploration) and then reported with noise.
  All thresholds and noise rates are in `persona_config.json` (`onboarding_v2`,
  `reporting_noise`) and tagged as assumptions.
- `food_weight` and the true `foodPref` feed the simulator's utility, so food answers can matter.

## Results versions and charts

One command runs the whole pipeline and saves the results as a new numbered version:

```
cd server
npm run sim -- --note "what you changed"
```

That runs `simulate.py` -> `sim-eval.ts` -> `plot_results.py`. (`npm run eval:sim` skips
`simulate.py`; use it when only recommender code changed.) In VS Code you can also use
Terminal > Run Task > "Caffe: run simulation", which asks for the note.

Each run creates `out/results/runs/vNNN_<date>_<time>_<note>/` with:

- `charts/` 16:9 PNGs for slides (2400 x 1350): `01_cold_start`, `02_overall_ndcg`,
  `03_metrics`, `04_by_user_type`, and from the second version on `05_progress_by_version`
- `dashboard.html` the same results as an interactive page
- `run_info.json` version, date, note, git commit and any uncommitted code files
- `sim_results.json`, `sim_report.md` the raw numbers (all strategies)

`out/results/latest/` is always a copy of the newest version, and `out/results/history.csv`
has one row per version. If the results are identical to the previous version, no new version
is saved (`--force` overrides). `npm run sim:charts` redraws charts for every version.

Charts show three models only: Hybrid (the live app: content-based + item-kNN collaborative
filtering), CosRA, and TECosRA at the λ with the best cold-start curve. The other baselines
(random, popular, explore, old-questions ablation) stay in `sim_results.json` and `sim_report.md`.

The PNGs need matplotlib (`python3 -m pip install --user matplotlib`); without it the
dashboard and history are still written.
