# Offline evaluation — SIMULATED users

> **Synthetic users.** These numbers are a simulation / sensitivity analysis, not evidence about real people.

Dataset: SYNTHETIC - catalog shops_model_er_hp (37 shops), 200 mock users, sim seeds 5, 8 weeks. k = 10. Values are mean ± sd across 5 simulation seeds.

## 1. Overall (full simulated history)

| Strategy | NDCG@10 | Precision@10 | Recall@10 | Hit rate@10 | Coverage | Diversity | Avg distance (mi) |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.271 ± 0.008 | 0.171 ± 0.003 | 0.341 ± 0.007 | 0.829 ± 0.019 | 1.000 ± 0.000 | 0.625 ± 0.003 | 1.40 ± 0.01 |
| popular | 0.547 ± 0.009 | 0.310 ± 0.007 | 0.620 ± 0.014 | 0.896 ± 0.007 | 1.000 ± 0.000 | 0.540 ± 0.003 | 1.40 ± 0.01 |
| baseline (live app) | 0.595 ± 0.015 | 0.324 ± 0.008 | 0.647 ± 0.015 | 0.896 ± 0.007 | 1.000 ± 0.000 | 0.551 ± 0.003 | 1.29 ± 0.01 |
| explore | 0.595 ± 0.015 | 0.323 ± 0.008 | 0.647 ± 0.015 | 0.896 ± 0.007 | 1.000 ± 0.000 | 0.552 ± 0.003 | 1.29 ± 0.01 |
| cosra | 0.598 ± 0.018 | 0.323 ± 0.010 | 0.646 ± 0.021 | 0.895 ± 0.006 | 1.000 ± 0.000 | 0.543 ± 0.004 | 1.39 ± 0.01 |
| tecosra_λ=0.25 | 0.600 ± 0.018 | 0.324 ± 0.010 | 0.649 ± 0.021 | 0.895 ± 0.006 | 1.000 ± 0.000 | 0.541 ± 0.004 | 1.39 ± 0.01 |
| tecosra_λ=0.5 | 0.602 ± 0.017 | 0.325 ± 0.011 | 0.650 ± 0.021 | 0.895 ± 0.006 | 1.000 ± 0.000 | 0.541 ± 0.003 | 1.39 ± 0.01 |
| tecosra_λ=1 | 0.603 ± 0.017 | 0.325 ± 0.011 | 0.651 ± 0.022 | 0.895 ± 0.006 | 1.000 ± 0.000 | 0.541 ± 0.003 | 1.39 ± 0.01 |

## 2. Cold start — NDCG@10 by visits the new user has made

New users are scored inside a population whose other members keep full history (5 folds).

| Strategy | n = 0 | n = 1 | n = 3 | n = 5 | n = 10 |
|---|---:|---:|---:|---:|---:|
| random | 0.208 ± 0.011 | 0.225 ± 0.008 | 0.227 ± 0.007 | 0.231 ± 0.012 | 0.252 ± 0.007 |
| popular | 0.290 ± 0.013 | 0.323 ± 0.014 | 0.371 ± 0.012 | 0.400 ± 0.012 | 0.457 ± 0.009 |
| baseline (live app) | 0.284 ± 0.015 | 0.323 ± 0.011 | 0.376 ± 0.013 | 0.421 ± 0.018 | 0.499 ± 0.016 |
| explore | 0.278 ± 0.013 | 0.317 ± 0.010 | 0.372 ± 0.011 | 0.418 ± 0.015 | 0.497 ± 0.016 |
| cosra | 0.241 ± 0.010 | 0.346 ± 0.012 | 0.402 ± 0.019 | 0.436 ± 0.022 | 0.500 ± 0.017 |
| tecosra_λ=0.25 | 0.319 ± 0.012 | 0.352 ± 0.017 | 0.405 ± 0.019 | 0.439 ± 0.022 | 0.502 ± 0.015 |
| tecosra_λ=0.5 | 0.319 ± 0.012 | 0.353 ± 0.016 | 0.406 ± 0.020 | 0.439 ± 0.019 | 0.502 ± 0.014 |
| tecosra_λ=1 | 0.319 ± 0.012 | 0.354 ± 0.017 | 0.408 ± 0.019 | 0.439 ± 0.019 | 0.502 ± 0.014 |

## 3. NDCG@10 by archetype (full history)

| Strategy | budget_student | local_car_dog | quick_grab_commuter | social | specialty_enthusiast | studier | tea_matcha_drinker |
|---|---:|---:|---:|---:|---:|---:|---:|
| random | 0.243 ± 0.031 | 0.262 ± 0.017 | 0.285 ± 0.026 | 0.273 ± 0.028 | 0.276 ± 0.038 | 0.265 ± 0.025 | 0.307 ± 0.019 |
| popular | 0.481 ± 0.041 | 0.781 ± 0.046 | 0.535 ± 0.033 | 0.577 ± 0.013 | 0.702 ± 0.019 | 0.488 ± 0.018 | 0.499 ± 0.060 |
| baseline (live app) | 0.541 ± 0.042 | 0.650 ± 0.027 | 0.571 ± 0.019 | 0.589 ± 0.011 | 0.725 ± 0.028 | 0.592 ± 0.013 | 0.550 ± 0.057 |
| explore | 0.541 ± 0.042 | 0.650 ± 0.027 | 0.571 ± 0.019 | 0.589 ± 0.011 | 0.725 ± 0.029 | 0.592 ± 0.013 | 0.548 ± 0.059 |
| cosra | 0.548 ± 0.051 | 0.766 ± 0.036 | 0.539 ± 0.020 | 0.600 ± 0.015 | 0.742 ± 0.017 | 0.581 ± 0.015 | 0.550 ± 0.059 |
| tecosra_λ=0.25 | 0.550 ± 0.056 | 0.770 ± 0.044 | 0.543 ± 0.025 | 0.599 ± 0.014 | 0.748 ± 0.016 | 0.585 ± 0.019 | 0.543 ± 0.061 |
| tecosra_λ=0.5 | 0.551 ± 0.055 | 0.779 ± 0.047 | 0.544 ± 0.025 | 0.599 ± 0.014 | 0.750 ± 0.016 | 0.589 ± 0.018 | 0.543 ± 0.059 |
| tecosra_λ=1 | 0.553 ± 0.053 | 0.781 ± 0.047 | 0.545 ± 0.024 | 0.599 ± 0.013 | 0.753 ± 0.016 | 0.589 ± 0.018 | 0.545 ± 0.058 |

## How to read this

- A difference counts only if it is larger than the ± spread across seeds.
- `random` is the floor; `popular` is the non-personalized bar to beat.
- Coverage = share of the catalog appearing in anyone's top 10; low coverage with high NDCG means a method wins by recommending the same few shops.
- `cosra` is TECosRA with λ = 0. The λ rows show what derived trust adds; a flat line means trust adds little.
