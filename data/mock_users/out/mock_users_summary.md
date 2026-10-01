# Mock users summary (SYNTHETIC)

200 synthetic profiles, seed 42, config sha256 `ea530f0c20f7`.
These are not real people. Any result computed with them is a simulation / sensitivity analysis and must be labeled that way.

## Who

### Segment

| value | n | % |
|---|---:|---:|
| oxy_student | 143 | 71.5 |
| local_resident | 57 | 28.5 |

### Archetype

| value | n | % |
|---|---:|---:|
| studier | 58 | 29.0 |
| social | 44 | 22.0 |
| budget_student | 28 | 14.0 |
| specialty_enthusiast | 22 | 11.0 |
| tea_matcha_drinker | 20 | 10.0 |
| quick_grab_commuter | 20 | 10.0 |
| local_car_dog | 8 | 4.0 |

### Neighborhood

| value | n | % |
|---|---:|---:|
| Eagle Rock | 127 | 63.5 |
| Highland Park | 42 | 21.0 |
| Glassell Park | 15 | 7.5 |
| Pasadena | 16 | 8.0 |

### Transport

| value | n | % |
|---|---:|---:|
| walk | 88 | 44.0 |
| drive | 81 | 40.5 |
| bike | 13 | 6.5 |
| transit | 18 | 9.0 |

## Stated onboarding answers

### brewPref

| value | n | % |
|---|---:|---:|
| espresso | 37 | 18.5 |
| pour_over_filter | 27 | 13.5 |
| milk_based | 50 | 25.0 |
| matcha_tea | 46 | 23.0 |
| cold_brew | 40 | 20.0 |

### primaryUse

| value | n | % |
|---|---:|---:|
| focus_work | 85 | 42.5 |
| social | 75 | 37.5 |
| quick_grab | 40 | 20.0 |

### priceTolerance

| value | n | % |
|---|---:|---:|
| $ | 77 | 38.5 |
| $$ | 97 | 48.5 |
| $$$ | 26 | 13.0 |

### needsWifiOutlets

| value | n | % |
|---|---:|---:|
| true | 82 | 41.0 |
| false | 118 | 59.0 |

### temp

| value | n | % |
|---|---:|---:|
| iced | 135 | 67.5 |
| hot | 65 | 32.5 |

### maxDistanceMi (stated)

| min | Q1 | median | Q3 | max |
|---:|---:|---:|---:|---:|
| 0.50 | 1.12 | 4.00 | 8.00 | 15.00 |

## Trust

### kappa (loss/gain ratio) -- ASSUMPTION, replace with survey data

| min | Q1 | median | Q3 | max |
|---:|---:|---:|---:|---:|
| 0.58 | 1.55 | 1.89 | 2.39 | 4.75 |

### initial_trust

| min | Q1 | median | Q3 | max |
|---:|---:|---:|---:|---:|
| 0.30 | 0.49 | 0.60 | 0.69 | 0.90 |

kappa < 1 (good recs help more than bad recs hurt): 8 users

## Stated vs true disagreement

| field | configured | observed |
|---|---:|---:|
| brewPref | 0.15 | 0.155 |
| primaryUse | 0.10 | 0.070 |
| priceTolerance | 0.15 | 0.120 |
| temp | 0.08 | 0.080 |
| coffeeStrength | 0.25 (+/-1 shift; clipped at 0/4) | 0.235 |
| dietary (any item omitted) | 0.05 per item | 0.010 |
| needsWifiOutlets overall | - | 0.135 |
| P(says wifi yes \| truly high) | 0.88 | 0.824 |
| P(says wifi yes \| truly low) | 0.08 | 0.104 |
| maxDistanceMi left at app default 15 | 0.15 | 0.135 |

Onboarding never asks about noise, parking, speed of service, pets, outdoor seating, late hours or vibe; those live only in hidden_taste.
