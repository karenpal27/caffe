# Trust dynamics: Arm D (dynamic λ) vs Arm C (static λ)

**SYNTHETIC.** 200 simulated new users per seed (0 visits), 5 seeds, 15 rounds, one recommendation per round. Users' trust follows the assumed persona model (loss = κ × gain, partial recovery, churn below a threshold). Mean ± sd across seeds.

## Main: derived trust, catalog-scaled acceptance

| Arm | Final trust | Still using app | Good picks / user | Bad picks / user |
| --- | --- | --- | --- | --- |
| CosRA (λ = 0) | 0.764 ± 0.014 | 0.849 ± 0.013 | 9.72 ± 0.30 | 2.24 ± 0.09 |
| C · static λ = 0.5 | 0.846 ± 0.009 | 0.979 ± 0.013 | 11.64 ± 0.08 | 1.98 ± 0.05 |
| D · dynamic, symmetric (κ = 1) | 0.848 ± 0.008 | 0.980 ± 0.014 | 11.67 ± 0.08 | 1.94 ± 0.04 |
| D · dynamic (κ = 2) | 0.848 ± 0.008 | 0.981 ± 0.013 | 11.67 ± 0.08 | 1.94 ± 0.04 |
| D · dynamic (κ = 4) | 0.848 ± 0.009 | 0.980 ± 0.013 | 11.67 ± 0.08 | 1.94 ± 0.04 |

## Stress test: half of each user's similar users swapped for random users

| Arm | Final trust | Still using app | Good picks / user | Bad picks / user |
| --- | --- | --- | --- | --- |
| CosRA (λ = 0) | 0.764 ± 0.014 | 0.849 ± 0.013 | 9.72 ± 0.30 | 2.24 ± 0.09 |
| C · static λ = 0.5 | 0.842 ± 0.012 | 0.977 ± 0.012 | 11.58 ± 0.08 | 2.03 ± 0.06 |
| D · dynamic, symmetric (κ = 1) | 0.840 ± 0.012 | 0.976 ± 0.011 | 11.59 ± 0.08 | 2.02 ± 0.06 |
| D · dynamic (κ = 2) | 0.841 ± 0.011 | 0.976 ± 0.011 | 11.59 ± 0.08 | 2.02 ± 0.06 |
| D · dynamic (κ = 4) | 0.841 ± 0.010 | 0.976 ± 0.011 | 11.59 ± 0.08 | 2.02 ± 0.06 |

## Sensitivity: stricter users (acceptance scaled to shops in range)

| Arm | Final trust | Still using app | Good picks / user | Bad picks / user |
| --- | --- | --- | --- | --- |
| CosRA (λ = 0) | 0.648 ± 0.018 | 0.742 ± 0.022 | 8.21 ± 0.34 | 3.15 ± 0.11 |
| C · static λ = 0.5 | 0.737 ± 0.008 | 0.883 ± 0.012 | 10.36 ± 0.10 | 2.92 ± 0.06 |
| D · dynamic, symmetric (κ = 1) | 0.738 ± 0.006 | 0.882 ± 0.014 | 10.39 ± 0.09 | 2.89 ± 0.05 |
| D · dynamic (κ = 2) | 0.738 ± 0.006 | 0.882 ± 0.014 | 10.39 ± 0.09 | 2.89 ± 0.05 |
| D · dynamic (κ = 4) | 0.739 ± 0.007 | 0.881 ± 0.012 | 10.39 ± 0.09 | 2.89 ± 0.06 |

