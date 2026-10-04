"""Build the lean, model-ready shop file from shops_clean_all.csv.

Outputs (same folder):
  shops_model_all.csv    - the catalog the recommender / simulator reads: all four neighborhoods, core + fallback
  verify_all.csv         - checklist of review-inferred values to confirm by hand (all four neighborhoods)
  shops_model_er_hp.csv  - Eagle Rock + Highland Park slice of the same catalog (comps headline slice)
  verify_er_hp.csv       - Eagle Rock + Highland Park slice of the checklist

Rules:
  * Rows: include_in_recommender in (yes, fallback).
    Chains, closed, non-coffee and unverifiable shops are left out (they stay in shops_clean_all.csv).
  * Columns: a feature is kept only if it is known for most core shops.
    Dropped from the model (still in shops_clean_all.csv): power_outlets, service_speed,
    milk_alternatives, dietary_options.
  * Unknown stays "unknown" - never guessed.
"""
import csv, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / 'shops_clean_all.csv'
rows = list(csv.DictReader(open(SRC, encoding='utf-8')))

# Drink tags use the synthetic users' drink_affinity vocabulary so the simulator can match them directly.
DRINKS = [
    ('espresso', r'espresso|cortado|macchiato|americano|cappuccino|flat white|ristretto|gibraltar'),
    ('pour_over', r'pour[- ]?over|\bfilter\b|\bdrip\b|chemex|v60|batch brew'),
    ('cold_brew', r'cold[- ]?brew|nitro'),
    ('matcha', r'matcha|hojicha'),
    ('tea', r'\btea\b|\bteas\b|chai|oolong|earl grey|hibiscus|milk tea|boba'),
    ('non_caffeinated', r'smoothie|juice|lemonade|hot chocolate|hot cocoa|horchata|agua fresca|steamer|kombucha|'
                        r'italian soda|refresher|\\bdecaf\\b|caffeine[- ]free'),
    ('seasonal_specialty', r'seasonal|signature|rotating|limited|special\b|specials'),
    ('flavored_lattes', r'honey|lavender|vanilla|caramel|maple|brown sugar|horchata|churro|cinnamon|butterscotch|'
                        r'orange|\brose\b|cardamom|mocha|pistachio|\bube\b|coconut|banana|hazelnut|cajeta|dulce|'
                        r'lychee|mazapan|salted|cookie|s.mores|pumpkin|de olla'),
]

def drink_tags(drinks, variety=''):
    """Drink tags from the drink list; non-caffeinated options are also read from the menu variety text."""
    t, tv = (drinks or '').lower(), f'{drinks} {variety}'.lower()
    return '|'.join(k for k, p in DRINKS if re.search(p, tv if k == 'non_caffeinated' else t))

def latest_close(hours):
    """Latest closing time across the week as HH:MM, '' if unknown. Past-midnight closes count as 24:00+."""
    best = None
    for m in re.finditer(r'(\d{2}):(\d{2})-(\d{2}):(\d{2})', hours or ''):
        o, c = int(m[1]) * 60 + int(m[2]), int(m[3]) * 60 + int(m[4])
        if c <= o: c += 24 * 60
        best = c if best is None else max(best, c)
    return '' if best is None else f'{best // 60:02d}:{best % 60:02d}'

NOISE_FROM_YELP = re.compile(r'moderate noise|yelp tag|^quiet$|^loud$', re.I)

model, verify = [], []
for r in rows:
    if r['include_in_recommender'] == 'no':
        continue
    dt = drink_tags(r['drink_specialties'], r['variety'])
    tea = r['serves_tea']
    if tea == 'unknown' and ('tea' in dt.split('|') or 'matcha' in dt.split('|')):
        tea = 'yes'
    model.append({
        'comps_scope': r['comps_scope'],
        'shop_id': r['shop_id'], 'name': r['name'], 'brand': r['brand'], 'neighborhood': r['neighborhood'],
        'lat': r['lat'], 'lng': r['lng'],
        'category': r['category'],
        'tier': 'core' if r['include_in_recommender'] == 'yes' else 'fallback',
        'needs_check': 'yes' if r['status'] != 'active' else 'no',
        'rating': r['rating'], 'rating_count': r['rating_count'],
        'price_level': r['price_level'] or 'unknown', 'offering': r['offering'] or 'unknown',
        'wifi': r['wifi'] or 'unknown', 'outdoor_seating': r['outdoor_seating'] or 'unknown',
        'pet_friendly': r['pet_friendly'] or 'unknown', 'parking_types': r['parking_types'] or 'unknown',
        'latest_close': latest_close(r['hours']) or 'unknown',
        'noise_level': r['noise_level'], 'seating_capacity': r['seating_capacity'],
        'vibe_tags': r['vibe_tags'], 'drink_tags': dt,
        'serves_tea': tea, 'roasts_in_house': r['roasts_in_house'],
    })
    noise_src = 'yelp_attribute' if NOISE_FROM_YELP.search(r['noise_text'] or '') else 'review_inferred'
    for field, val, src, ev in [
        ('seating_capacity', r['seating_capacity'], 'review_inferred', r['seating_text']),
        ('noise_level', r['noise_level'], noise_src, r['noise_text']),
        ('vibe_tags', r['vibe_tags'], 'review_inferred', r['vibe_text']),
    ]:
        verify.append({'comps_scope': r['comps_scope'], 'tier': model[-1]['tier'], 'name': r['name'], 'neighborhood': r['neighborhood'],
                       'field': field, 'current_value': val, 'source': src, 'evidence': ev,
                       'your_check': '', 'corrected_value': ''})

model.sort(key=lambda x: (x['tier'] != 'core', x['neighborhood'], x['name'].lower()))
verify.sort(key=lambda x: (x['tier'] != 'core', x['name'].lower(), x['field']))

# Keep checks already entered by hand: a rebuild must never wipe your_check / corrected_value.
done = {}
for name in ('verify_er_hp.csv', 'verify_all.csv'):
    prev = HERE / name
    if prev.exists():
        with open(prev, encoding='utf-8-sig') as fh:
            for r in csv.DictReader(fh):
                if r.get('name') and (r.get('your_check') or r.get('corrected_value')):
                    done[(r['name'], r.get('neighborhood', ''), r['field'])] = r
for row in verify:
    old = done.get((row['name'], row['neighborhood'], row['field']))
    if old:
        row['your_check'], row['corrected_value'] = old.get('your_check', ''), old.get('corrected_value', '')

def write(name, rs, drop=('comps_scope',)):
    rs = [{k: v for k, v in r.items() if k not in drop} for r in rs]
    with open(HERE / name, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=list(rs[0].keys())); w.writeheader(); w.writerows(rs)

er_hp = lambda rs: [r for r in rs if r['comps_scope'] == 'phase1_er_hp']
write('shops_model_all.csv', model)
write('verify_all.csv', verify)
write('shops_model_er_hp.csv', er_hp(model))
write('verify_er_hp.csv', er_hp(verify))
for label, m, v in (('all', model, verify), ('er_hp', er_hp(model), er_hp(verify))):
    checked = sum(1 for x in v if x['your_check'])
    print(f'{label}: {len(m)} shops ({sum(x["tier"] == "core" for x in m)} core); '
          f'{checked}/{len(v)} inferred values checked')
