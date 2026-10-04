import csv, re
from collections import Counter

SRC = 'shops_master.csv'
rows = list(csv.DictReader(open(SRC, encoding='utf-8')))
assert len(rows) == 205

# ---------------- manual category map (row index -> category) ----------------
S, C, R, B, D, T, O, U = ('specialty_coffee', 'coffee_shop', 'cafe_restaurant', 'bakery',
                          'donut', 'boba_tea', 'other', 'unknown')
CAT = {
 0:C,1:S,2:S,3:C,4:S,5:C,6:R,7:S,8:R,9:U,10:R,11:R,12:D,13:S,14:C,15:O,16:R,17:O,18:R,19:B,
 20:D,21:D,22:D,23:B,24:S,25:D,26:S,27:R,28:U,29:S,30:B,31:C,32:C,33:S,34:S,35:D,36:S,37:C,38:C,39:C,
 40:R,41:C,42:D,43:U,44:R,45:C,46:C,47:O,48:R,49:T,50:S,51:R,52:O,53:O,54:S,55:S,56:S,57:S,58:S,59:S,
 60:R,61:S,62:S,63:C,64:S,65:S,66:C,67:C,68:R,69:B,70:S,71:S,72:S,73:S,74:T,75:S,76:C,77:S,78:S,79:R,
 80:C,81:S,82:R,83:S,84:S,85:C,86:T,87:C,88:R,89:B,90:B,91:T,92:S,93:C,94:U,95:T,96:S,97:B,98:D,99:T,
 100:R,101:D,102:D,103:R,104:C,105:S,106:B,107:T,108:C,109:O,110:U,111:B,112:O,113:O,114:D,115:O,116:O,117:O,118:T,119:O,
 120:T,121:T,122:T,123:T,124:S,125:C,126:C,127:R,128:S,129:B,130:C,131:C,132:C,133:C,134:C,135:R,136:O,137:C,138:C,139:D,
 140:D,141:D,142:B,143:O,144:C,145:O,146:S,147:S,148:T,149:O,150:C,151:S,152:B,153:S,154:R,155:B,156:D,157:R,158:T,159:U,
 160:B,161:D,162:T,163:O,164:O,165:S,166:S,167:S,168:S,169:S,170:R,171:S,172:S,173:S,174:S,175:S,176:S,177:S,178:B,179:C,
 180:S,181:B,182:S,183:S,184:S,185:S,186:R,187:D,188:S,189:B,190:S,191:B,192:B,193:R,194:R,195:R,196:B,197:O,198:U,199:T,
 200:T,201:C,202:U,203:B,204:O,
}
assert set(CAT) == set(range(205))

# ---------------- flags ----------------
FLAGS = {
 1:['inside_other_business'], 9:['not_on_yelp'], 10:[], 15:['reservation_only'], 17:['not_coffee'],
 19:['preorder_only','not_coffee'], 26:['cart_or_stand'], 27:['wifi_verify'], 28:['not_on_yelp'],
 29:['new_listing'], 32:['campus'], 33:['inside_other_business','cart_or_stand'], 43:['not_on_yelp'],
 45:['campus','low_data'], 47:['reservation_only','not_coffee'], 52:['admission_required','not_coffee'],
 53:['closed'], 65:['drive_thru_only'], 83:['cart_or_stand'], 84:['wifi_verify'], 87:['reliability_concern'],
 91:['trust_flag'], 93:['campus','low_data'], 94:['not_on_yelp'], 108:['low_data'], 110:['not_on_yelp'],
 112:['not_coffee'], 113:['not_coffee'], 115:['reservation_only','not_coffee'], 116:['reservation_only','not_coffee'],
 117:['reservation_only','not_coffee'], 119:['not_coffee'], 136:['not_coffee'], 137:['inside_other_business'],
 143:['not_coffee'], 144:['not_on_yelp','low_data','cart_or_stand','inside_other_business'], 145:['not_coffee'],
 149:['not_coffee'], 151:['address_check'], 153:['hours_check'], 163:['not_coffee'], 164:['not_coffee'],
 173:['wifi_verify'], 176:['inside_other_business','cart_or_stand'], 179:['campus'], 185:['inside_other_business'],
 197:['inside_other_business','not_coffee'], 198:['low_data'], 201:['inside_other_business','low_data'],
 202:['low_data'], 204:['not_coffee'], 109:['not_coffee'],
}

# ---------------- brands (multi-location) ----------------
BRAND_RULES = [
 (r'starbucks', 'starbucks'), (r"peet's", 'peets'), (r'coffee bean & tea leaf', 'coffee_bean_tea_leaf'),
 (r'corner bakery', 'corner_bakery'), (r"winchell", 'winchells'), (r'klatch', 'klatch'),
 (r'mandarin', 'mandarin_coffee'), (r'^alfred', 'alfred'), (r'tierra mia', 'tierra_mia'),
 (r'^rosebud', 'rosebud'), (r'highland cafe', 'highland_cafe'), (r'cafe de leche', 'cafe_de_leche'),
 (r'motto', 'motto'), (r'^quat|kumquat', 'kumquat_quat'), (r'kitchen mouse', 'kitchen_mouse'),
 (r'7-eleven', '7_eleven'), (r'dunkin', 'dunkin'), (r'panera', 'panera'), (r'einstein', 'einstein_bros'),
 (r"mcdonald", 'mcdonalds'), (r'blue bottle', 'blue_bottle'), (r'intelligentsia', 'intelligentsia'),
 (r'philz', 'philz'), (r'urth', 'urth'), (r'stumptown', 'stumptown'), (r'sidecar', 'sidecar'),
 (r"randy's", 'randys'), (r'go get em tiger', 'go_get_em_tiger'), (r'hilltop', 'hilltop'),
 (r'ding tea', 'ding_tea'), (r'tpumps', 'tpumps'), (r'chado', 'chado'), (r"nana's green tea", 'nanas_green_tea'),
 (r'unincorporated', 'unincorporated'), (r'la monarca', 'la_monarca'), (r'jones coffee', 'jones_coffee'),
 (r'mammoth coffee', 'mammoth_coffee'), (r'republik', 'republik'), (r'yum yum', 'yum_yum'),
 (r'donut friend', 'donut_friend'), (r'alittle tea', 'alittle_tea'), (r'l.moon', 'lmoon'),
]
CHAINS_EXCLUDED = {'starbucks','peets','coffee_bean_tea_leaf','corner_bakery','winchells','7_eleven','dunkin',
                   'panera','einstein_bros','mcdonalds','yum_yum'}

def slug(s):
    s = s.lower()
    s = re.sub(r"\s+-\s+.*$", '', s)            # drop " - Pasadena" style suffixes
    s = re.sub(r'[®’\']', '', s)
    return re.sub(r'[^a-z0-9]+', '_', s).strip('_')

def brand_of(name):
    n = name.lower()
    for pat, b in BRAND_RULES:
        if re.search(pat, n): return b
    return slug(name)

# ---------------- normalizers ----------------
def low(s): return (s or '').lower()

def norm_noise(t):
    t = low(t)
    if not t or re.match(r'^(not applicable|not available|good$)', t): return 'unknown'
    if 'not flagged as loud' in t: return 'low' if re.search(r'calm|quiet|read|work', t) else 'unknown'
    if re.search(r'quiet \(yelp tag\)|quiet per yelp', t): return 'low'
    if re.search(r'loud \(yelp tag\)', t): return 'high'
    if 'moderate' in t or 'mixed' in t: return 'medium'
    if re.search(r'quiet|calm|peaceful|soothing|relaxed|chill|cozy|serene', t): return 'low'
    if re.search(r'loud|noisy|packed|busy|lively|echo|crowded', t): return 'high'
    return 'unknown'

def norm_speed(t):
    t = low(t)
    if not t or re.search(r'not applicable|reservation|appointment|hosted|not available|^not flagged', t): return 'unknown'
    fast = re.search(r'quick|fast|efficient|moves quickly|under 10|right away', t)
    slow = re.search(r'slow|long|\bwaits?\b|\d+ ?-?min|not the quickest|take time|mix-?ups?|mistake|confused|dismissive', t)
    if re.search(r'mixed|inconsistent', t) or (fast and slow): return 'medium'
    if slow and re.search(r'minority|one (review|complaint|aug|jul|sept)|a few|slight|off day|mostly|generally|improved', t): return 'medium'
    if fast: return 'fast'
    if slow: return 'slow'
    return 'unknown'

def norm_seating(t, types=''):
    t = low(t); ty = low(types)
    if not t or re.match(r'^(not detailed|not available|not confirmed|not applicable)', t):
        if re.search(r'no seating|none', ty): return 'none'
        return 'unknown'
    if re.search(r'^none|no seating|no tables|no indoor tables|pickup only|drive-thru only|essentially none|no inside seating', t) \
       and not re.search(r'few|patio|walkway|stools|outdoor', t + ' ' + ty):
        return 'none'
    if re.search(r'only a few|few seats|stools|no inside|no indoor|patio only', t): return 'low'
    if re.search(r'spacious|plenty|large|lots of|good amount|group|readily available|larger|tons|8\+', t): return 'high'
    if re.search(r'small|limited|few|tiny|crowded|not many|4-5 tables|cramped|hard to get|packed|full|occupied|nook', t): return 'low'
    if re.search(r'decent|comfortable|good|indoor|patio|tables', t): return 'medium'
    return 'unknown'

VIBE = [
 ('cozy', r'cozy|cosy|homey|quaint|intimate|\bwarm'),
 ('study_friendly', r'study|studying|\bwork(ing)?\b|laptop|remote work'),
 ('social', r'social|meet-?up|hang|conversation|groups?\b|community hub'),
 ('trendy', r'trendy|\bhip\b|hipster|instagram|photo spot|design-forward|aesthetic|viral|hype'),
 ('classy', r'classy|upscale|elegant|high-end|refined'),
 ('casual', r'casual|no-frills|laid-back|chill|relaxed'),
 ('minimalist', r'minimal|sterile|scandinavian|industrial'),
 ('artsy', r'\bart\b|artsy|artistic|artwork|eclectic|gallery|\bdecor'),
 ('bright', r'bright|light-filled|sunny|natural light|airy'),
 ('spacious', r'spacious|roomy|soaring|large|12,000'),
 ('small', r'\bsmall\b|tiny|narrow|cramped|hole-in-the-wall'),
 ('outdoor_patio', r'patio|garden|courtyard|greenhouse'),
 ('dog_friendly', r'\bdogs?\b|dog-|pet'),
 ('family_friendly', r'family-friendly|family friendly|\bkids?\b|children'),
 ('community', r'community|neighborhood|regulars|\blocals?\b'),
 ('plants', r'\bplants?\b|nursery'),
 ('grab_and_go', r'grab[ -]and[ -]go|to-go|drive-thru|kiosk|\bcart\b|\bstand\b|pop-up|truck'),
 ('brunch', r'brunch|breakfast'),
 ('live_music', r'live music|jazz|harp|live performances'),
 ('bar_evening', r'wine|cocktail|beer|bottle|alcohol|hookah|full bar'),
 ('games', r'gaming|tabletop|board games'),
]
OWNER = [
 ('women_owned', r'wom[ae]n[- ]owned|woman-owned|women and|female|woman/minority'),
 ('black_owned', r'black-owned|black owned|black- '),
 ('latinx_owned', r'latinx|latino|latina|hispanic'),
 ('asian_owned', r'asian-owned|asian owned|asian- and|asian and'),
 ('veteran_owned', r'veteran'),
 ('family_owned', r'family-owned|family owned|family-run|mom-and-pop'),
 ('lgbtq_owned', r'queer-owned|queer owned|lgbtq\+?-owned|lgbtq\+? owned'),
 ('nonprofit', r'not-for-profit|nonprofit|non-profit'),
]
def tokens(text, rules):
    t = low(text)
    return [k for k, p in rules if re.search(p, t)]

def norm_milk(t):
    t = low(t)
    t = re.sub(r'no (soy|coconut)[^,;)]*', '', t)
    if re.search(r'not (specified|mentioned|confirmed|available|applicable|explicitly|specifically)', t) and not re.search(r'oat|almond|soy|coconut|macadamia', t):
        return ''
    out = []
    for k, p in [('oat', r'\boat|oatly'), ('almond', r'almond'), ('soy', r'\bsoy'), ('coconut', r'coconut'),
                 ('macadamia', r'macadamia')]:
        if re.search(p, t): out.append(k)
    if not out and re.search(r'^yes|alt milk|non-dairy|dairy-free|plant-based|dairy/non-dairy|multiple milk|dairy/alt', t):
        out.append('alt_unspecified')
    return '|'.join(out)

def norm_diet(t):
    t = low(t)
    if not t or re.search(r'not directly confirmed|options not confirmed|maybe remove', t): return ''
    t = re.sub(r'no [\w/ -]*tags found[^;,]*', '', t)
    t = re.sub(r'(no|not|limited) (dairy-free|gluten-free|vegan|vegetarian)[^;,.]*', '', t)
    t = re.sub(r'no vegan food[^;,]*', '', t)
    t = re.sub(r'no gluten-free[^;,]*', '', t)
    t = re.sub(r'no-sugar|sugar-free', 'sugarfree', t)
    out = []
    for k, p in [('vegan', r'vegan'), ('vegetarian', r'vegetarian'), ('gluten_free', r'gluten-free|gluten free|\bgf\b'),
                 ('dairy_free', r'dairy-free|non-dairy'), ('keto', r'keto'), ('paleo', r'paleo'),
                 ('pescatarian', r'pescatarian'), ('sugar_free', r'sugarfree')]:
        if re.search(p, t): out.append(k)
    return '|'.join(out)

def norm_tea(t, cat):
    t = low(t)
    if cat in ('boba_tea',) or re.match(r'^yes|^boba', t): return 'yes'
    if re.match(r'^no\b', t): return 'no'
    return 'unknown'

def norm_roast(t):
    t = low(t)
    if not t: return 'unknown'
    if 'partner roaster' in t: return 'no'
    if re.search(r'company level|not on site|centrally|not confirmed as on site|under the .* brand|heritage|brand roasts|off-site|company roasts its own organic|philz roasts', t):
        return 'brand'
    if re.match(r'^(no|not applicable|not confirmed/no)', t): return 'no'
    if re.search(r'^yes|roasted on site|roasts its own|roasted in-house|describes itself as coffee roasters|they roast', t): return 'yes'
    return 'unknown'

# ---------------- wifi conflict resolution ----------------
WIFI_FIX = {27: 'yes', 84: 'yes', 173: 'no'}   # newest evidence wins; all flagged wifi_verify

NOT_FOUND = {9, 28, 43, 94, 110}
NOT_RESEARCHED = {148, 149, 152, 155, 156, 157, 158, 159, 160, 161, 162, 163}
GOOGLE_ONLY = {144}

MISSING_COLS = ['price_level','offering','wifi','power_outlets','outdoor_seating','pet_friendly','parking_types','hours',
                'noise_level','service_speed','seating_capacity','vibe_tags','milk_alternatives','dietary_options',
                'serves_tea','roasts_in_house']

out = []
for i, r in enumerate(rows):
    cat = CAT[i]
    flags = list(FLAGS.get(i, []))
    skipped = r['notes'].startswith('SKIPPED')
    b = brand_of(r['name'])
    if skipped: flags.append('excluded_chain' if b in CHAINS_EXCLUDED or 'chain' in r['notes'] else 'excluded')
    if i in NOT_RESEARCHED: flags.append('not_researched')
    if r['rating_count'].strip() == '' and 'low_data' not in flags: flags.append('low_data')

    if skipped: src = 'skipped'
    elif i in NOT_FOUND: src = 'not_found'
    elif i in NOT_RESEARCHED: src = 'not_researched'
    elif i in GOOGLE_ONLY: src = 'google_only'
    else: src = 'yelp'

    status = 'closed' if 'closed' in flags else ('verify' if set(flags) & {'hours_check','address_check','low_data','reliability_concern','trust_flag'} else 'active')

    # include rule
    if status == 'closed' or skipped or cat in ('other', 'unknown') or 'not_coffee' in flags or 'preorder_only' in flags:
        inc = 'no'
    elif cat in ('specialty_coffee', 'coffee_shop') and not (set(flags) & {'campus','drive_thru_only','low_data','not_researched'}):
        inc = 'yes'
    else:
        inc = 'fallback'
    if i == 179: inc = 'yes'   # The Green Bean - Oxy campus cafe; your testers are Oxy students

    wifi = WIFI_FIX.get(i, r['wifi'])
    filled = [x for x in r['yelp_filled_fields'].split('|') if x]
    if i in WIFI_FIX and wifi != r['wifi']: filled.append('wifi')

    vibe_src = ' '.join([r['vibe_tags'], r['noise_level'], r['seating_capacity'], r['seating_types']])
    o = {
     'shop_id': r['shop_id'], 'name': r['name'], 'brand': b, 'brand_count': 0,
     'neighborhood': r['neighborhood'],
     'comps_scope': 'phase1_er_hp' if r['neighborhood'] in ('Eagle Rock', 'Highland Park') else 'phase2_pas_gp',
     'category': cat, 'include_in_recommender': inc, 'status': status, 'research_source': src,
     'flags': '|'.join(dict.fromkeys(flags)),
     'address': r['address'], 'lat': r['lat'], 'lng': r['lng'], 'rating': r['rating'], 'rating_count': r['rating_count'],
     'price_level': r['price_level'], 'offering': r['offering'], 'wifi': wifi, 'power_outlets': r['power_outlets'],
     'outdoor_seating': r['outdoor_seating'], 'pet_friendly': r['pet_friendly'], 'parking_types': r['parking_types'],
     'hours': r['hours'],
     'noise_level': norm_noise(r['noise_level']) if src == 'yelp' or src == 'google_only' else 'unknown',
     'service_speed': norm_speed(r['speed_of_service']),
     'seating_capacity': norm_seating(r['seating_capacity'], r['seating_types']),
     'vibe_tags': '|'.join(tokens(vibe_src, VIBE)),
     'owner_tags': '|'.join(tokens(r['vibe_tags'] + ' ' + r['notes'], OWNER)),
     'milk_alternatives': norm_milk(r['milk_alternatives']),
     'dietary_options': norm_diet(r['dietary_options']),
     'serves_tea': norm_tea(r['serves_tea'], cat),
     'specialty_coffee': 'yes' if cat == 'specialty_coffee' else ('unknown' if cat == 'unknown' else 'no'),
     'roasts_in_house': norm_roast(r['roasts_in_house']),
     'drink_specialties': r['drink_specialties'], 'variety': r['variety'], 'seating_types': r['seating_types'],
     'review_hints': r['review_hints'], 'notes': r['notes'],
     'missing_count': 0, 'missing_list': '',
     'yelp_filled_fields': '|'.join(dict.fromkeys(filled)),
     'scraped_on': '' if src in ('skipped', 'not_found', 'not_researched') else '2026-09',
     # raw text kept for traceability
     'noise_text': r['noise_level'], 'speed_text': r['speed_of_service'], 'seating_text': r['seating_capacity'],
     'vibe_text': r['vibe_tags'], 'milk_text': r['milk_alternatives'], 'dietary_text': r['dietary_options'],
     'tea_text': r['serves_tea'], 'specialty_text': r['specialty_coffee'], 'roasts_text': r['roasts_in_house'],
    }
    miss = [c for c in MISSING_COLS if o[c].strip() in ('', 'unknown')]
    o['missing_count'] = len(miss); o['missing_list'] = '|'.join(miss)
    out.append(o)

# Shops removed by hand from shops_clean_all.csv (listed in removed_shops.csv) stay removed on rebuild.
from pathlib import Path
_removed = Path(__file__).resolve().parent / 'removed_shops.csv'
if _removed.exists():
    with open(_removed, encoding='utf-8') as fh:
        removed_ids = {r['shop_id'] for r in csv.DictReader(fh)}
    out = [o for o in out if o['shop_id'] not in removed_ids]

bc = Counter(o['brand'] for o in out)
for o in out: o['brand_count'] = bc[o['brand']]

cols = list(out[0].keys())
def write(path, rs):
    with open(path, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); w.writerows(rs)

write('shops_clean_all.csv', out)
write('shops_comps_er_hp.csv', [o for o in out if o['comps_scope'] == 'phase1_er_hp'])
write('shops_expansion_pas_gp.csv', [o for o in out if o['comps_scope'] == 'phase2_pas_gp'])
print('done', len(out))
