# Offline evaluation — SIMULATED users

> **Synthetic users.** These numbers are a simulation / sensitivity analysis, not evidence about real people.

Dataset: SYNTHETIC - catalog shops_model_all (115 shops), 200 mock users, sim seeds 5, 8 weeks. k = 10. Values are mean ± sd across 5 simulation seeds.

## 1. Overall (full simulated history)

| Strategy | NDCG@10 | Precision@10 | Recall@10 | Hit rate@10 | Coverage | Diversity | Avg distance (mi) |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.131 ± 0.005 | 0.082 ± 0.001 | 0.165 ± 0.002 | 0.542 ± 0.008 | 0.997 ± 0.005 | 0.642 ± 0.001 | 2.14 ± 0.03 |
| popular | 0.436 ± 0.013 | 0.231 ± 0.006 | 0.462 ± 0.011 | 0.882 ± 0.012 | 0.607 ± 0.007 | 0.535 ± 0.004 | 1.77 ± 0.04 |
| baseline (live app) | 0.399 ± 0.020 | 0.202 ± 0.009 | 0.404 ± 0.019 | 0.858 ± 0.018 | 0.774 ± 0.019 | 0.569 ± 0.002 | 1.15 ± 0.01 |
| explore | 0.395 ± 0.019 | 0.200 ± 0.009 | 0.400 ± 0.018 | 0.856 ± 0.017 | 0.793 ± 0.011 | 0.573 ± 0.001 | 1.15 ± 0.01 |
| cosra | 0.494 ± 0.016 | 0.253 ± 0.007 | 0.507 ± 0.015 | 0.897 ± 0.006 | 0.666 ± 0.016 | 0.534 ± 0.004 | 1.86 ± 0.03 |
| tecosra_λ=0.25 | 0.497 ± 0.017 | 0.255 ± 0.007 | 0.510 ± 0.015 | 0.895 ± 0.008 | 0.643 ± 0.022 | 0.532 ± 0.004 | 1.84 ± 0.03 |
| tecosra_λ=0.5 | 0.495 ± 0.017 | 0.255 ± 0.009 | 0.509 ± 0.018 | 0.895 ± 0.008 | 0.633 ± 0.019 | 0.532 ± 0.005 | 1.83 ± 0.03 |
| tecosra_λ=1 | 0.494 ± 0.020 | 0.255 ± 0.010 | 0.510 ± 0.020 | 0.894 ± 0.010 | 0.631 ± 0.017 | 0.532 ± 0.004 | 1.82 ± 0.03 |

## 2. Cold start — NDCG@10 by visits the new user has made

New users are scored inside a population whose other members keep full history (5 folds).

| Strategy | n = 0 | n = 1 | n = 3 | n = 5 | n = 10 |
|---|---:|---:|---:|---:|---:|
| random | 0.104 ± 0.006 | 0.105 ± 0.016 | 0.121 ± 0.009 | 0.115 ± 0.006 | 0.119 ± 0.007 |
| popular | 0.272 ± 0.009 | 0.291 ± 0.011 | 0.320 ± 0.008 | 0.340 ± 0.012 | 0.374 ± 0.012 |
| baseline (live app) | 0.203 ± 0.007 | 0.224 ± 0.007 | 0.263 ± 0.007 | 0.292 ± 0.008 | 0.341 ± 0.011 |
| explore | 0.191 ± 0.007 | 0.211 ± 0.006 | 0.253 ± 0.007 | 0.283 ± 0.009 | 0.335 ± 0.011 |
| cosra | 0.115 ± 0.007 | 0.278 ± 0.008 | 0.334 ± 0.006 | 0.367 ± 0.007 | 0.419 ± 0.011 |
| tecosra_λ=0.25 | 0.285 ± 0.011 | 0.313 ± 0.009 | 0.346 ± 0.005 | 0.373 ± 0.011 | 0.422 ± 0.013 |
| tecosra_λ=0.5 | 0.285 ± 0.011 | 0.311 ± 0.011 | 0.347 ± 0.007 | 0.374 ± 0.013 | 0.421 ± 0.013 |
| tecosra_λ=1 | 0.285 ± 0.011 | 0.312 ± 0.011 | 0.348 ± 0.008 | 0.373 ± 0.014 | 0.418 ± 0.014 |

## 3. NDCG@10 by archetype (full history)

| Strategy | budget_student | local_car_dog | quick_grab_commuter | social | specialty_enthusiast | studier | tea_matcha_drinker |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.149 ± 0.010 | 0.079 ± 0.045 | 0.119 ± 0.034 | 0.137 ± 0.023 | 0.107 ± 0.018 | 0.122 ± 0.016 | 0.180 ± 0.062 |
| popular | 0.424 ± 0.011 | 0.448 ± 0.054 | 0.348 ± 0.031 | 0.471 ± 0.029 | 0.476 ± 0.028 | 0.426 ± 0.039 | 0.441 ± 0.037 |
| baseline (live app) | 0.414 ± 0.025 | 0.326 ± 0.055 | 0.351 ± 0.056 | 0.398 ± 0.037 | 0.376 ± 0.044 | 0.425 ± 0.036 | 0.409 ± 0.041 |
| explore | 0.412 ± 0.025 | 0.319 ± 0.061 | 0.345 ± 0.058 | 0.394 ± 0.037 | 0.371 ± 0.045 | 0.424 ± 0.037 | 0.403 ± 0.038 |
| cosra | 0.484 ± 0.014 | 0.545 ± 0.106 | 0.430 ± 0.041 | 0.500 ± 0.023 | 0.539 ± 0.033 | 0.495 ± 0.036 | 0.492 ± 0.026 |
| tecosra_λ=0.25 | 0.489 ± 0.012 | 0.542 ± 0.106 | 0.425 ± 0.042 | 0.502 ± 0.019 | 0.540 ± 0.032 | 0.498 ± 0.037 | 0.495 ± 0.029 |
| tecosra_λ=0.5 | 0.490 ± 0.013 | 0.534 ± 0.086 | 0.419 ± 0.039 | 0.501 ± 0.017 | 0.539 ± 0.028 | 0.498 ± 0.037 | 0.491 ± 0.029 |
| tecosra_λ=1 | 0.494 ± 0.013 | 0.534 ± 0.075 | 0.413 ± 0.040 | 0.503 ± 0.015 | 0.543 ± 0.029 | 0.495 ± 0.040 | 0.485 ± 0.028 |

## How to read this

- A difference counts only if it is larger than the ± spread across seeds.
- `random` is the floor; `popular` is the non-personalized bar to beat.
- Coverage = share of the catalog appearing in anyone's top 10; low coverage with high NDCG means a method wins by recommending the same few shops.
- `cosra` is TECosRA with λ = 0. The λ rows show what derived trust adds; a flat line means trust adds little.
