# Offline evaluation — SIMULATED users

> **Synthetic users.** These numbers are a simulation / sensitivity analysis, not evidence about real people.

Dataset: SYNTHETIC - catalog shops_model_er_hp (48 shops), 200 mock users, sim seeds 5, 8 weeks. k = 10. Values are mean ± sd across 5 simulation seeds.

## 1. Overall (full simulated history)

| Strategy | NDCG@10 | Precision@10 | Recall@10 | Hit rate@10 | Coverage | Diversity | Avg distance (mi) |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.205 ± 0.013 | 0.131 ± 0.005 | 0.262 ± 0.010 | 0.742 ± 0.029 | 1.000 ± 0.000 | 0.646 ± 0.003 | 1.40 ± 0.01 |
| popular | 0.523 ± 0.017 | 0.298 ± 0.010 | 0.596 ± 0.020 | 0.895 ± 0.006 | 0.992 ± 0.011 | 0.547 ± 0.004 | 1.39 ± 0.01 |
| baseline (live app) | 0.561 ± 0.012 | 0.306 ± 0.005 | 0.612 ± 0.009 | 0.895 ± 0.006 | 0.996 ± 0.009 | 0.565 ± 0.005 | 1.27 ± 0.01 |
| explore | 0.560 ± 0.013 | 0.305 ± 0.005 | 0.610 ± 0.010 | 0.895 ± 0.006 | 0.996 ± 0.009 | 0.566 ± 0.005 | 1.27 ± 0.01 |
| cosra | 0.581 ± 0.017 | 0.315 ± 0.007 | 0.631 ± 0.014 | 0.895 ± 0.006 | 0.996 ± 0.009 | 0.552 ± 0.006 | 1.38 ± 0.01 |
| tecosra_λ=0.25 | 0.583 ± 0.017 | 0.316 ± 0.006 | 0.631 ± 0.012 | 0.895 ± 0.006 | 0.996 ± 0.009 | 0.551 ± 0.006 | 1.38 ± 0.01 |
| tecosra_λ=0.5 | 0.582 ± 0.017 | 0.315 ± 0.006 | 0.630 ± 0.012 | 0.895 ± 0.006 | 0.996 ± 0.009 | 0.551 ± 0.006 | 1.38 ± 0.01 |
| tecosra_λ=1 | 0.582 ± 0.018 | 0.315 ± 0.007 | 0.630 ± 0.014 | 0.895 ± 0.006 | 0.996 ± 0.009 | 0.551 ± 0.006 | 1.38 ± 0.01 |

## 2. Cold start — NDCG@10 by visits the new user has made

New users are scored inside a population whose other members keep full history (5 folds).

| Strategy | n = 0 | n = 1 | n = 3 | n = 5 | n = 10 |
|---|---:|---:|---:|---:|---:|
| random | 0.164 ± 0.005 | 0.164 ± 0.006 | 0.169 ± 0.006 | 0.177 ± 0.009 | 0.189 ± 0.008 |
| popular | 0.288 ± 0.013 | 0.317 ± 0.016 | 0.359 ± 0.019 | 0.388 ± 0.019 | 0.438 ± 0.018 |
| baseline (live app) | 0.248 ± 0.008 | 0.284 ± 0.013 | 0.340 ± 0.014 | 0.384 ± 0.014 | 0.458 ± 0.012 |
| explore | 0.239 ± 0.008 | 0.277 ± 0.012 | 0.334 ± 0.013 | 0.380 ± 0.015 | 0.455 ± 0.012 |
| cosra | 0.165 ± 0.011 | 0.331 ± 0.021 | 0.383 ± 0.025 | 0.422 ± 0.020 | 0.487 ± 0.019 |
| tecosra_λ=0.25 | 0.318 ± 0.020 | 0.346 ± 0.020 | 0.391 ± 0.024 | 0.425 ± 0.020 | 0.489 ± 0.019 |
| tecosra_λ=0.5 | 0.318 ± 0.020 | 0.346 ± 0.022 | 0.392 ± 0.024 | 0.427 ± 0.021 | 0.490 ± 0.020 |
| tecosra_λ=1 | 0.318 ± 0.020 | 0.348 ± 0.023 | 0.393 ± 0.023 | 0.428 ± 0.022 | 0.490 ± 0.020 |

## 3. NDCG@10 by archetype (full history)

| Strategy | budget_student | local_car_dog | quick_grab_commuter | social | specialty_enthusiast | studier | tea_matcha_drinker |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.167 ± 0.028 | 0.230 ± 0.078 | 0.222 ± 0.045 | 0.209 ± 0.021 | 0.192 ± 0.004 | 0.204 ± 0.010 | 0.238 ± 0.037 |
| popular | 0.471 ± 0.020 | 0.710 ± 0.033 | 0.504 ± 0.036 | 0.554 ± 0.013 | 0.690 ± 0.017 | 0.456 ± 0.018 | 0.486 ± 0.086 |
| baseline (live app) | 0.516 ± 0.033 | 0.574 ± 0.028 | 0.551 ± 0.067 | 0.553 ± 0.027 | 0.690 ± 0.018 | 0.546 ± 0.024 | 0.551 ± 0.054 |
| explore | 0.516 ± 0.033 | 0.574 ± 0.028 | 0.551 ± 0.067 | 0.551 ± 0.028 | 0.688 ± 0.018 | 0.546 ± 0.024 | 0.549 ± 0.055 |
| cosra | 0.540 ± 0.023 | 0.719 ± 0.026 | 0.521 ± 0.057 | 0.586 ± 0.016 | 0.711 ± 0.022 | 0.554 ± 0.025 | 0.568 ± 0.075 |
| tecosra_λ=0.25 | 0.535 ± 0.021 | 0.722 ± 0.027 | 0.527 ± 0.055 | 0.588 ± 0.015 | 0.717 ± 0.023 | 0.556 ± 0.028 | 0.572 ± 0.072 |
| tecosra_λ=0.5 | 0.538 ± 0.023 | 0.714 ± 0.030 | 0.525 ± 0.054 | 0.585 ± 0.018 | 0.716 ± 0.022 | 0.556 ± 0.027 | 0.568 ± 0.068 |
| tecosra_λ=1 | 0.537 ± 0.023 | 0.716 ± 0.027 | 0.524 ± 0.056 | 0.581 ± 0.020 | 0.714 ± 0.021 | 0.559 ± 0.027 | 0.571 ± 0.066 |

## How to read this

- A difference counts only if it is larger than the ± spread across seeds.
- `random` is the floor; `popular` is the non-personalized bar to beat.
- Coverage = share of the catalog appearing in anyone's top 10; low coverage with high NDCG means a method wins by recommending the same few shops.
- `cosra` is TECosRA with λ = 0. The λ rows show what derived trust adds; a flat line means trust adds little.
