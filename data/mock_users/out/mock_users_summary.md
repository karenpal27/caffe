# Mock users summary (SYNTHETIC)

200 synthetic profiles, seed 42, config sha256 `926ab3fd3a64`.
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
| espresso | 32 | 16.0 |
| pour_over_filter | 28 | 14.0 |
| milk_based | 73 | 36.5 |
| matcha | 25 | 12.5 |
| tea | 32 | 16.0 |
| non_caffeinated | 10 | 5.0 |

### primaryUse

| value | n | % |
|---|---:|---:|
| focus_work | 90 | 45.0 |
| social | 71 | 35.5 |
| quick_grab | 39 | 19.5 |

### priceTolerance

| value | n | % |
|---|---:|---:|
| $ | 63 | 31.5 |
| $$ | 101 | 50.5 |
| $$$ | 36 | 18.0 |

### needsWifiOutlets

| value | n | % |
|---|---:|---:|
| true | 88 | 44.0 |
| false | 112 | 56.0 |

### noisePref

| value | n | % |
|---|---:|---:|
| quiet | 66 | 33.0 |
| some_buzz | 81 | 40.5 |
| lively | 27 | 13.5 |
| any | 26 | 13.0 |

### workNeed

| value | n | % |
|---|---:|---:|
| none | 112 | 56.0 |
| wifi | 24 | 12.0 |
| wifi_outlets | 64 | 32.0 |

### transport

| value | n | % |
|---|---:|---:|
| walk | 88 | 44.0 |
| drive | 81 | 40.5 |
| bike | 13 | 6.5 |
| transit | 18 | 9.0 |

### foodPref

| value | n | % |
|---|---:|---:|
| coffee_only | 46 | 23.0 |
| pastries | 56 | 28.0 |
| meal | 43 | 21.5 |
| any | 55 | 27.5 |

### sweetness

| value | n | % |
|---|---:|---:|
| not_sweet | 96 | 48.0 |
| a_little | 46 | 23.0 |
| sweet | 58 | 29.0 |

### showVisited

| value | n | % |
|---|---:|---:|
| true | 140 | 70.0 |
| false | 60 | 30.0 |

### maxDistanceMi (stated)

| min | Q1 | median | Q3 | max |
|---:|---:|---:|---:|---:|
| 0.50 | 1.50 | 4.50 | 9.50 | 15.00 |

## Trust

### kappa (loss/gain ratio) -- ASSUMPTION, replace with survey data

| min | Q1 | median | Q3 | max |
|---:|---:|---:|---:|---:|
| 0.83 | 1.63 | 1.94 | 2.47 | 4.88 |

### initial_trust

| min | Q1 | median | Q3 | max |
|---:|---:|---:|---:|---:|
| 0.27 | 0.49 | 0.57 | 0.69 | 0.93 |

kappa < 1 (good recs help more than bad recs hurt): 3 users

## Stated vs true disagreement

| field | configured | observed |
|---|---:|---:|
| brewPref | 0.15 | 0.135 |
| primaryUse | 0.10 | 0.100 |
| priceTolerance | 0.15 | 0.160 |
| noisePref | 0.15 (adjacent level) | 0.155 |
| foodPref | 0.15 | 0.135 |
| sweetness | 0.15 (adjacent level) | 0.145 |
| showVisited | 0.10 | 0.080 |
| workNeed | - | 0.115 |
| dietary (any item omitted) | 0.05 per item | 0.010 |
| needsWifiOutlets overall | - | 0.115 |
| P(says wifi yes \| truly high) | 0.88 | 0.882 |
| P(says wifi yes \| truly low) | 0.08 | 0.113 |
| maxDistanceMi left at app default 15 | 0.15 | 0.185 |

Onboarding v2 asks about noise, wifi/outlets, transport (parking), food and sweetness. It never asks about speed of service, pets, outdoor seating, late hours or vibe; those live only in hidden_taste.
