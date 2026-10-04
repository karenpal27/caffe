# Offline evaluation — SIMULATED users

> **Synthetic users.** These numbers are a simulation / sensitivity analysis, not evidence about real people.

Dataset: SYNTHETIC - catalog shops_model_all (115 shops), 200 mock users, sim seeds 5, 8 weeks. k = 10. Values are mean ± sd across 5 simulation seeds.

## 1. Overall (full simulated history)

| Strategy | NDCG@10 | Precision@10 | Recall@10 | Hit rate@10 | Coverage | Diversity | Avg distance (mi) |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.129 ± 0.004 | 0.082 ± 0.003 | 0.164 ± 0.006 | 0.523 ± 0.027 | 1.000 ± 0.000 | 0.653 ± 0.003 | 2.21 ± 0.02 |
| popular | 0.441 ± 0.006 | 0.235 ± 0.004 | 0.470 ± 0.007 | 0.898 ± 0.022 | 0.668 ± 0.010 | 0.546 ± 0.003 | 1.82 ± 0.04 |
| baseline (live app) | 0.417 ± 0.008 | 0.215 ± 0.005 | 0.430 ± 0.011 | 0.887 ± 0.006 | 0.793 ± 0.019 | 0.576 ± 0.004 | 1.19 ± 0.01 |
| live app, v1 questions | 0.413 ± 0.003 | 0.214 ± 0.003 | 0.427 ± 0.005 | 0.882 ± 0.008 | 0.790 ± 0.011 | 0.580 ± 0.005 | 1.19 ± 0.01 |
| explore | 0.409 ± 0.009 | 0.212 ± 0.005 | 0.424 ± 0.010 | 0.882 ± 0.008 | 0.800 ± 0.009 | 0.580 ± 0.005 | 1.18 ± 0.01 |
| cosra | 0.510 ± 0.011 | 0.261 ± 0.007 | 0.523 ± 0.013 | 0.911 ± 0.013 | 0.690 ± 0.008 | 0.541 ± 0.004 | 1.89 ± 0.01 |
| tecosra_λ=0.25 | 0.512 ± 0.012 | 0.263 ± 0.008 | 0.525 ± 0.015 | 0.910 ± 0.014 | 0.678 ± 0.009 | 0.541 ± 0.005 | 1.88 ± 0.02 |
| tecosra_λ=0.5 | 0.512 ± 0.012 | 0.263 ± 0.007 | 0.526 ± 0.015 | 0.911 ± 0.012 | 0.675 ± 0.015 | 0.541 ± 0.005 | 1.88 ± 0.02 |
| tecosra_λ=1 | 0.513 ± 0.011 | 0.263 ± 0.006 | 0.526 ± 0.012 | 0.910 ± 0.012 | 0.673 ± 0.012 | 0.541 ± 0.005 | 1.88 ± 0.02 |

## 2. Cold start — NDCG@10 by visits the new user has made

New users are scored inside a population whose other members keep full history (5 folds).

| Strategy | n = 0 | n = 1 | n = 3 | n = 5 | n = 10 |
|---|---:|---:|---:|---:|---:|
| random | 0.109 ± 0.009 | 0.110 ± 0.011 | 0.114 ± 0.009 | 0.118 ± 0.009 | 0.125 ± 0.009 |
| popular | 0.289 ± 0.005 | 0.310 ± 0.005 | 0.336 ± 0.006 | 0.354 ± 0.007 | 0.387 ± 0.007 |
| baseline (live app) | 0.214 ± 0.006 | 0.236 ± 0.006 | 0.273 ± 0.005 | 0.308 ± 0.004 | 0.362 ± 0.009 |
| live app, v1 questions | 0.210 ± 0.007 | 0.232 ± 0.006 | 0.272 ± 0.006 | 0.302 ± 0.004 | 0.354 ± 0.004 |
| explore | 0.197 ± 0.003 | 0.220 ± 0.004 | 0.260 ± 0.005 | 0.296 ± 0.006 | 0.352 ± 0.008 |
| cosra | 0.117 ± 0.010 | 0.287 ± 0.015 | 0.356 ± 0.013 | 0.389 ± 0.011 | 0.440 ± 0.005 |
| tecosra_λ=0.25 | 0.309 ± 0.005 | 0.332 ± 0.009 | 0.369 ± 0.011 | 0.396 ± 0.012 | 0.444 ± 0.005 |
| tecosra_λ=0.5 | 0.309 ± 0.005 | 0.333 ± 0.007 | 0.371 ± 0.011 | 0.395 ± 0.010 | 0.445 ± 0.006 |
| tecosra_λ=1 | 0.309 ± 0.005 | 0.331 ± 0.007 | 0.371 ± 0.008 | 0.398 ± 0.008 | 0.443 ± 0.006 |

## 3. NDCG@10 by archetype (full history)

| Strategy | budget_student | local_car_dog | quick_grab_commuter | social | specialty_enthusiast | studier | tea_matcha_drinker |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.147 ± 0.015 | 0.060 ± 0.056 | 0.157 ± 0.041 | 0.129 ± 0.018 | 0.110 ± 0.024 | 0.120 ± 0.006 | 0.149 ± 0.027 |
| popular | 0.420 ± 0.019 | 0.500 ± 0.077 | 0.371 ± 0.053 | 0.452 ± 0.023 | 0.567 ± 0.027 | 0.419 ± 0.013 | 0.420 ± 0.024 |
| baseline (live app) | 0.455 ± 0.030 | 0.361 ± 0.085 | 0.346 ± 0.043 | 0.395 ± 0.029 | 0.422 ± 0.064 | 0.421 ± 0.008 | 0.485 ± 0.037 |
| live app, v1 questions | 0.451 ± 0.026 | 0.366 ± 0.110 | 0.335 ± 0.040 | 0.388 ± 0.029 | 0.418 ± 0.049 | 0.416 ± 0.008 | 0.496 ± 0.046 |
| explore | 0.450 ± 0.030 | 0.353 ± 0.086 | 0.339 ± 0.041 | 0.388 ± 0.029 | 0.404 ± 0.065 | 0.418 ± 0.010 | 0.474 ± 0.033 |
| cosra | 0.501 ± 0.038 | 0.593 ± 0.093 | 0.400 ± 0.061 | 0.515 ± 0.018 | 0.610 ± 0.018 | 0.485 ± 0.014 | 0.554 ± 0.027 |
| tecosra_λ=0.25 | 0.507 ± 0.038 | 0.589 ± 0.089 | 0.402 ± 0.064 | 0.514 ± 0.018 | 0.618 ± 0.019 | 0.488 ± 0.014 | 0.548 ± 0.032 |
| tecosra_λ=0.5 | 0.507 ± 0.039 | 0.587 ± 0.082 | 0.405 ± 0.063 | 0.514 ± 0.015 | 0.618 ± 0.015 | 0.488 ± 0.015 | 0.543 ± 0.028 |
| tecosra_λ=1 | 0.506 ± 0.036 | 0.588 ± 0.079 | 0.406 ± 0.060 | 0.516 ± 0.018 | 0.621 ± 0.013 | 0.488 ± 0.016 | 0.543 ± 0.026 |

## How to read this

- A difference counts only if it is larger than the ± spread across seeds.
- `random` is the floor; `popular` is the non-personalized bar to beat.
- Coverage = share of the catalog appearing in anyone's top 10; low coverage with high NDCG means a method wins by recommending the same few shops.
- `cosra` is TECosRA with λ = 0. The λ rows show what derived trust adds; a flat line means trust adds little.
