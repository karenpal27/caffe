#!/usr/bin/env python3
"""
Simulate visit histories for the synthetic users against the real shop catalog.

SYNTHETIC. Every number produced from this output is a simulation / sensitivity
analysis, not evidence about real people (see README.md).

Inputs
  out/mock_users.json                         - 200 personas (generate_users.py)
  ../shops/clean/shops_model_all.csv          - model catalog, all four neighborhoods (build_model.py);
                                                --catalog er_hp uses the Eagle Rock + Highland Park slice

Output (one file per seed)
  out/sim/eval_seed<N>.json  - an EvalDataset (server/src/eval/protocol.ts):
      shops : ShopFeatures[]  (attrs in the app's content-scorer vocabulary)
      users : { id, prefs, location, history, relevant, archetype }

How it works
  1. True utility U(user, shop) from the user's HIDDEN taste (never shown to the
     recommender): noise fit, seating, wifi, outdoor, pets, parking, specialty,
     late hours, price, distance, rating, vibe and drink affinity, plus a
     per-user-per-shop random taste term. It is written independently of the
     app's content scorer (contentBased.ts), so no method wins by matching its own
     answer key.
  2. History: round(visits_per_week * WEEKS) visits. Each visit samples a shop with
     probability proportional to exp(U / T), where T rises with the user's
     exploration propensity. Repeat visits are allowed.
  3. Relevant set: the user's top RELEVANT_K shops by U that are NOT in the history -
     what a perfect recommender would suggest next.

Run:  python3 simulate.py --seeds 1 2 3 4 5
Only the Python standard library is used. Same seed + same inputs = identical output.
"""
import argparse, csv, hashlib, json, math, random
from pathlib import Path

HERE = Path(__file__).resolve().parent
USERS = HERE / 'out' / 'mock_users.json'
CATALOGS = {name: HERE.parent / 'shops' / 'clean' / f'shops_model_{name}.csv' for name in ('all', 'er_hp')}
CATALOG = CATALOGS['all']
OUT = HERE / 'out' / 'sim'

PREF_KEYS = ('brewPref', 'primaryUse', 'priceTolerance', 'maxDistanceMi', 'dietary', 'needsWifiOutlets',
             'noisePref', 'workNeed', 'transport', 'foodPref', 'sweetness', 'showVisited')
WEEKS = 8            # length of simulated history - assumption, vary in sensitivity analysis
RELEVANT_K = 5       # size of each user's ground-truth set
T_MIN, T_SPAN = 0.15, 0.35   # choice temperature = T_MIN + T_SPAN * exploration_propensity (assumption: gives a median of ~8 distinct shops in 8 weeks)

# ---------------------------------------------------------------- catalog
NOISE_LEVEL = {'low': 2.0, 'medium': 3.0, 'high': 4.0}      # shop schema 1-5 scale
SEATING = {'none': 0.0, 'low': 1 / 3, 'medium': 2 / 3, 'high': 1.0}
PRICE_TIER = {'1': '$', '2': '$$', '3': '$$$'}

def tags(s):
    return set(t for t in (s or '').split('|') if t and t != 'unknown')

def close_minutes(hhmm):
    if not hhmm or hhmm == 'unknown':
        return None
    h, m = hhmm.split(':')
    return int(h) * 60 + int(m)

def haversine_mi(a_lat, a_lng, b_lat, b_lng):
    r = 3958.8
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp, dl = p2 - p1, math.radians(b_lng - a_lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))

def app_attrs(s):
    """Model-catalog row -> attrs in the vocabulary contentBased.ts understands."""
    v, d = tags(s['vibe_tags']), tags(s['drink_tags'])
    a = set()
    if s['category'] == 'specialty_coffee': a.add('specialty')
    if s['roasts_in_house'] in ('yes', 'brand'): a.add('roaster')
    if 'espresso' in d: a.add('espresso_focus')
    if 'pour_over' in d: a.add('pour_over')
    if 'cold_brew' in d: a.add('cold_brew')
    if d & {'seasonal_specialty', 'flavored_lattes'}: a.add('signature')
    if 'matcha' in d: a.add('matcha')
    if 'tea' in d or s['serves_tea'] == 'yes': a.add('tea')
    if s['category'] == 'cafe_restaurant': a.add('cafe')
    if s['category'] in ('bakery', 'donut'): a.add('bakery')
    if s['offering'] in ('coffee_plus_full_menu', 'coffee_plus_light_food'): a.add('food')
    if v & {'trendy', 'artsy', 'minimalist', 'classy', 'bright', 'plants'}: a.add('aesthetic')
    if 'cozy' in v: a.add('cozy')
    if 'study_friendly' in v: a.add('work_friendly')
    if s['wifi'] == 'yes': a.add('wifi')
    if s['seating_capacity'] == 'high' or 'spacious' in v: a.add('spacious')
    if s['seating_capacity'] == 'low' or 'small' in v: a.add('tiny')
    if s['seating_capacity'] == 'none': a.update({'no_seating', 'grab_and_go'})
    if 'grab_and_go' in v: a.add('grab_and_go')
    if s['outdoor_seating'] == 'yes': a.add('outdoor_seating')
    if 'outdoor_patio' in v: a.add('patio')
    c = close_minutes(s['latest_close'])
    if c is not None and c >= 19 * 60: a.add('open_late')
    return sorted(a)

def load_catalog():
    with open(CATALOG, encoding='utf-8') as fh:
        rows = list(csv.DictReader(fh))
    shops = []
    for s in rows:
        shops.append({
            'raw': s,
            'feat': {
                'id': s['shop_id'], 'name': s['name'],
                'lat': float(s['lat']), 'lng': float(s['lng']),
                'rating': float(s['rating'] or 0), 'ratingCount': int(float(s['rating_count'] or 0)),
                # The app requires a price; unknown is shown as the catalog's mode ($$).
                'price': PRICE_TIER.get(s['price_level'], '$$'),
                'attrs': app_attrs(s),
            },
        })
    return shops

# ---------------------------------------------------------------- true utility
VIBE_SIGNALS = {   # hidden vibe_affinity key -> shop evidence
    'quiet_study': lambda v, s: 'study_friendly' in v or s['noise_level'] == 'low',
    'casual_meeting': lambda v, s: bool(v & {'casual', 'social'}),
    'social_lively': lambda v, s: bool(v & {'social', 'trendy', 'live_music'}) or s['noise_level'] == 'high',
    'quick_grab': lambda v, s: 'grab_and_go' in v or s['seating_capacity'] == 'none',
    'aesthetic': lambda v, s: bool(v & {'trendy', 'artsy', 'minimalist', 'bright', 'classy', 'plants'}),
    'cozy': lambda v, s: 'cozy' in v,
    'community_hub': lambda v, s: 'community' in v,
}

FOOD_MATCH = {   # true foodPref -> shop offerings that satisfy it
    'coffee_only': {'coffee_only', 'coffee_plus_pastries'},
    'pastries': {'coffee_plus_pastries', 'coffee_plus_light_food'},
    'meal': {'coffee_plus_full_menu', 'coffee_plus_light_food'},
}

def utility(user, shop, rng):
    """True utility of `shop` for `user` from hidden taste. Unknown shop facts count as neutral."""
    t, s, f = user['hidden_taste'], shop['raw'], shop['feat']
    w = t['weights']
    u = 0.0
    # noise fit (1-5 scale); unknown = one level off
    n = NOISE_LEVEL.get(s['noise_level'])
    u -= w['noise_weight'] * (abs(t['noise_ideal'] - n) / 2 if n is not None else 0.5)
    # seating capacity matters most for people who stay
    cap = SEATING.get(s['seating_capacity'])
    if cap is not None:
        u += w['seating_weight'] * (cap - 0.5)
    for key, col in (('wifi_importance', 'wifi'), ('outdoor_seating_importance', 'outdoor_seating')):
        if s[col] in ('yes', 'no'):
            u += w[key] * (0.5 if s[col] == 'yes' else -0.5)
    if t['has_dog'] and s['pet_friendly'] in ('yes', 'no'):
        u += w['pet_friendly_importance'] * (0.5 if s['pet_friendly'] == 'yes' else -0.5)
    if 'lot' in s['parking_types']:
        u += w['parking_weight'] * 0.5
    u += w['specialty_coffee_importance'] * (0.5 if s['category'] == 'specialty_coffee' else -0.5)
    c = close_minutes(s['latest_close'])
    if c is not None:   # 16:00 or earlier -> 0, 20:00 or later -> 1
        u += w['late_hours_importance'] * (min(max((c - 16 * 60) / 240, 0), 1) - 0.5)
    if s['price_level'] in PRICE_TIER and int(s['price_level']) > t['max_price_level']:
        u -= w['price_sensitivity'] * (int(s['price_level']) - t['max_price_level'])
    home = user['home']
    d = haversine_mi(home['lat'], home['lng'], f['lat'], f['lng'])
    comfy = t['comfortable_distance_mi']
    u -= w['distance_sensitivity'] * min(max(d - comfy, 0) / comfy, 2.0)
    if f['ratingCount'] > 0:
        u += w['rating_sensitivity'] * (f['rating'] - 4.5)
    vt = tags(s['vibe_tags'])
    aff = t['vibe_affinity']
    total = sum(aff.values()) or 1.0
    u += sum(a for k, a in aff.items() if VIBE_SIGNALS[k](vt, s)) / total - 0.3
    # food: does the menu match what they want to eat? ("any" = no preference)
    food, offer = t['true_answers'].get('foodPref', 'any'), s['offering']
    if food != 'any' and offer in FOOD_MATCH:
        u += w.get('food_weight', 0) * (0.5 if offer in FOOD_MATCH[food] else -0.25)
    dt = tags(s['drink_tags'])
    best = max((t['drink_affinity'].get(k, 0) for k in dt), default=None)
    if best is not None:
        u += best - 0.5
    u += rng.gauss(0, t['idiosyncratic_noise_sd'])
    return u

# ---------------------------------------------------------------- simulation
def sub_rng(seed, *parts):
    """Independent, reproducible stream per (seed, user, purpose)."""
    h = hashlib.sha256('|'.join([str(seed), *map(str, parts)]).encode()).hexdigest()
    return random.Random(int(h[:16], 16))

def simulate(seed):
    with open(USERS, encoding='utf-8') as fh:
        users = json.load(fh)['users']
    shops = load_catalog()
    out_users = []
    for user in users:
        rng_u = sub_rng(seed, user['id'], 'taste')
        util = {sh['feat']['id']: utility(user, sh, rng_u) for sh in shops}
        temp = T_MIN + T_SPAN * user['behavior']['exploration_propensity']
        ids = list(util)
        mx = max(util.values())
        weights = [math.exp((util[i] - mx) / temp) for i in ids]
        n_visits = max(1, round(user['behavior']['visits_per_week'] * WEEKS))
        rng_v = sub_rng(seed, user['id'], 'visits')
        history = rng_v.choices(ids, weights=weights, k=n_visits)
        seen = set(history)
        ranked = sorted((i for i in ids if i not in seen), key=lambda i: (-util[i], i))
        ob = user['onboarding']
        out_users.append({
            'id': user['id'],
            'archetype': user['archetype'],
            'segment': user['segment'],
            # Everything onboarding v2 asks (keys match UserPrefs in server/src/recommender/types.ts).
            'prefs': {k: ob[k] for k in PREF_KEYS if k in ob},
            'location': {'lat': user['home']['lat'], 'lng': user['home']['lng']},
            'history': history,
            'relevant': ranked[:RELEVANT_K],
            'trust': user['trust'],
            'behavior': user['behavior'],
            'utility': {i: round(util[i], 4) for i in ids},
        })
    return {
        'label': f'SYNTHETIC - catalog {CATALOG.stem} ({len(shops)} shops), '
                 f'{len(out_users)} mock users, sim seed {seed}, {WEEKS} weeks',
        'synthetic': True,
        'seed': seed,
        'params': {'weeks': WEEKS, 'relevant_k': RELEVANT_K, 't_min': T_MIN, 't_span': T_SPAN},
        'shops': [sh['feat'] for sh in shops],
        'users': out_users,
    }

def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[1])
    ap.add_argument('--seeds', type=int, nargs='+', default=[1, 2, 3, 4, 5])
    ap.add_argument('--catalog', choices=sorted(CATALOGS), default='all')
    args = ap.parse_args()
    global CATALOG
    CATALOG = CATALOGS[args.catalog]
    OUT.mkdir(parents=True, exist_ok=True)
    for seed in args.seeds:
        ds = simulate(seed)
        path = OUT / f'eval_seed{seed}.json'
        with open(path, 'w', encoding='utf-8') as fh:
            json.dump(ds, fh, ensure_ascii=False, separators=(',', ':'))
        visits = [len(u['history']) for u in ds['users']]
        uniq = [len(set(u['history'])) for u in ds['users']]
        print(f'seed {seed}: {len(ds["users"])} users, visits/user median {sorted(visits)[len(visits)//2]}, '
              f'unique shops/user median {sorted(uniq)[len(uniq)//2]} -> {path.relative_to(HERE)}')

if __name__ == '__main__':
    main()
