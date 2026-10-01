#!/usr/bin/env python3
"""
Caffé shop collector: Google Places API (New) -> schema-shaped records.

Three steps:
  1. collect : search Eagle Rock + Highland Park, fetch details, write
               out/google_snapshot.json and (if missing) out/annotations.csv
  2. (you)   : fill in out/annotations.csv by hand for the subjective fields
  3. merge   : combine snapshot + annotations -> out/shops.json, validate it
               against caffe_shop_schema.json, print field coverage

Setup:
  pip install requests jsonschema
  export GOOGLE_PLACES_API_KEY=...      # shell only, never a file. Enable "Places API (New)", not legacy
  python collect_shops.py collect --dry-run
  python collect_shops.py collect --max-details 80
  python collect_shops.py merge

Design rules:
  * Unknown is None, never False/default. Absence of a keyword in 5 reviews is not evidence.
  * Only Google fields with a real API source are auto-filled. Noise, vibe, speed, seating
    scale, parking ease, variety are hand-annotated (the CSV shows review keyword hints).
  * annotations.csv is never overwritten by `collect`; new shops are appended.
  * Google content goes in google_snapshot.json (regenerable, not for long-term storage);
    your own annotations live separately and are the durable layer.
"""
import argparse
import csv
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

# ----------------------------------------------------------------------------
# Config
# ----------------------------------------------------------------------------
# Read from the shell environment only (never from a committed file). Accepts the repo's
# variable name too, but refuses the .env.example placeholder.
API_KEY = os.environ.get("GOOGLE_PLACES_API_KEY") or os.environ.get("GOOGLE_MAPS_API_KEY")
if API_KEY and API_KEY.startswith("PLACEHOLDER"):
    API_KEY = None
SEARCH_URL = "https://places.googleapis.com/v1/places:searchText"
DETAILS_URL = "https://places.googleapis.com/v1/places/{}"

# Rectangles are only the SEARCH scope (low_lat, low_lng, high_lat, high_lng); they are
# rough and overlap. The neighborhood label comes from the ZIP code in the address.
# To expand later, add entries here (e.g. "Glassell Park": zips {"90065"}).
NEIGHBORHOODS = {
    "Eagle Rock":    {"rect": (34.105, -118.245, 34.160, -118.170), "zips": {"90041"}},
    "Highland Park": {"rect": (34.085, -118.235, 34.135, -118.165), "zips": {"90042"}},
}
ZIP_TO_HOOD = {z: h for h, cfg in NEIGHBORHOODS.items() for z in cfg["zips"]}

QUERIES = ["coffee shop", "cafe", "espresso bar", "tea house"]
CAFE_TYPES = {"coffee_shop", "cafe", "coffee_roaster", "coffee_stand", "tea_house"}

SEARCH_MASK = "places.id,places.displayName,places.types,nextPageToken"
DETAILS_MASK = ",".join([
    "id", "displayName", "formattedAddress", "addressComponents", "location", "types",
    "businessStatus", "priceLevel", "rating", "userRatingCount", "regularOpeningHours", "outdoorSeating", "allowsDogs",
    "servesCoffee", "servesBreakfast", "servesBrunch", "servesLunch", "servesDinner",
    "servesDessert", "parkingOptions", "accessibilityOptions", "reviews",
])

PRICE_MAP = {"PRICE_LEVEL_INEXPENSIVE": 1, "PRICE_LEVEL_MODERATE": 2,
             "PRICE_LEVEL_EXPENSIVE": 3, "PRICE_LEVEL_VERY_EXPENSIVE": 4}
PARKING_MAP = {"freeParkingLot": "free_lot", "paidParkingLot": "paid_lot",
               "freeStreetParking": "free_street", "paidStreetParking": "paid_street",
               "freeGarageParking": "free_garage", "paidGarageParking": "paid_garage",
               "valetParking": "valet"}

# Enumerations (must match caffe_shop_schema.json)
VIBE_TAGS = ["quiet_study", "casual_meeting", "social_lively", "quick_grab", "aesthetic", "cozy", "community_hub"]
SEATING_TYPES = ["bar", "communal_table", "individual_tables", "couches", "window_counter", "patio"]
OUTLETS = ["none", "limited", "plentiful"]
MILK = ["oat", "almond", "soy", "coconut", "macadamia", "lactose_free", "other"]
DIETARY = ["gluten_free", "vegan", "vegetarian"]
SPECIALTIES = ["espresso", "pour_over", "cold_brew", "iced_drinks", "matcha", "tea", "seasonal_specialty", "flavored_lattes"]
OFFERING = ["coffee_only", "coffee_plus_pastries", "coffee_plus_light_food", "coffee_plus_full_menu"]

# ----------------------------------------------------------------------------
# HTTP
# ----------------------------------------------------------------------------
def call(session, method, url, mask, body=None, tries=4):
    headers = {"X-Goog-Api-Key": API_KEY, "X-Goog-FieldMask": mask, "Content-Type": "application/json"}
    for attempt in range(tries):
        r = session.request(method, url, headers=headers, json=body, timeout=30)
        if r.status_code in (429, 500, 502, 503, 504):
            time.sleep(2 ** attempt)
            continue
        if not r.ok:
            raise RuntimeError(f"Places API {r.status_code}: {r.text[:300]}")
        return r.json()
    raise RuntimeError("Places API: retries exhausted")


# ----------------------------------------------------------------------------
# Extraction helpers
# ----------------------------------------------------------------------------
def normalize(text):
    return text.lower().replace("’", "'").replace("‘", "'")

# A negation word within ~3 words before the keyword flips the evidence.
NEGATION = re.compile(r"\b(no|not|never|without|zero|lack\w*|\w+n't)\b(?:\W+\w+){0,3}\W*$")

WIFI_RE = re.compile(r"\bwi-?fi\b|\bwireless internet\b")
OUTLET_RE = re.compile(r"\boutlets?\b|\bplugs?\b|\bcharging (?:ports?|stations?)\b|\bpower strips?\b")
MILK_RES = {
    "oat": re.compile(r"\boat\b"), "almond": re.compile(r"\balmond\b"), "soy": re.compile(r"\bsoy\b"),
    "coconut": re.compile(r"\bcoconut\b"), "macadamia": re.compile(r"\bmacadamia\b"),
}
HINT_RES = {
    "quiet": re.compile(r"\b(quiet|calm|peaceful|relaxing)\b"),
    "loud": re.compile(r"\b(loud|noisy|packed|crowded)\b"),
    "fast": re.compile(r"\b(quick|fast|efficient|no wait)\b"),
    "slow": re.compile(r"\b(slow|long wait|took forever|waited)\b"),
    "small": re.compile(r"\b(tiny|cramped|small space|limited seating|no seating)\b"),
    "spacious": re.compile(r"\b(spacious|plenty of seating|lots of seating|roomy)\b"),
    "study": re.compile(r"\b(study|studying|laptop|work from|working)\b"),
    "parking": re.compile(r"\bparking\b"),
    "dogs": re.compile(r"\b(dog|dogs|pup|puppy)\b"),
}


def keyword_signal(reviews, pattern):
    """Return (value, evidence_count, confidence). value is True / False / None (unknown)."""
    pos = neg = 0
    for text in reviews:
        for m in pattern.finditer(text):
            window = text[max(0, m.start() - 40):m.start()]
            if NEGATION.search(window):
                neg += 1
            else:
                pos += 1
    if pos and not neg:
        return True, pos, ("medium" if pos >= 2 else "low")
    if neg and not pos:
        return False, neg, "low"
    return None, pos + neg, "low"   # no mentions, or conflicting mentions -> unknown


def review_texts(g):
    out = []
    for r in g.get("reviews", []) or []:
        t = (r.get("originalText") or r.get("text") or {}).get("text", "")
        if t:
            out.append(normalize(t))
    return out


def opt_bool(g, key):
    return g[key] if isinstance(g.get(key), bool) else None


def hhmm(hour, minute):
    return f"{int(hour):02d}:{int(minute):02d}"


def convert_hours(g):
    periods = (g.get("regularOpeningHours") or {}).get("periods")
    if not periods:
        return None
    out = []
    for p in periods:
        o, c = p.get("open"), p.get("close")
        if not o:
            continue
        day = o.get("day", 0)
        if c is None:   # e.g. 24h shop; Google omits close
            out.append({"day": day, "open": hhmm(o.get("hour", 0), o.get("minute", 0)), "close": "23:59", "close_next_day": False})
        else:
            out.append({"day": day, "open": hhmm(o.get("hour", 0), o.get("minute", 0)),
                        "close": hhmm(c.get("hour", 0), c.get("minute", 0)),
                        "close_next_day": c.get("day", day) != day})
    return out or None


def derive_offering(g):
    """Coffee-only vs coffee-plus from Google's serves* flags. Heuristic -> low confidence."""
    types = set(g.get("types", []))
    serves = {k: opt_bool(g, k) for k in ("servesBreakfast", "servesBrunch", "servesLunch", "servesDinner", "servesDessert")}
    if serves["servesLunch"] or serves["servesDinner"] or types & {"restaurant"}:
        return "coffee_plus_full_menu"
    if serves["servesBreakfast"] or serves["servesBrunch"]:
        return "coffee_plus_light_food"
    if serves["servesDessert"] or "bakery" in types:
        return "coffee_plus_pastries"
    if all(v is False for v in serves.values()) and "bakery" not in types:
        return "coffee_only"
    return None   # Google is silent -> unknown, not coffee_only


def zip_of(g):
    for comp in g.get("addressComponents", []) or []:
        if "postal_code" in comp.get("types", []):
            return comp.get("longText") or comp.get("shortText")
    return None


# Fields a human still has to supply (drives review_flags + the coverage report).
NEEDS_HUMAN = ["atmosphere.noise_level", "atmosphere.vibe_tags", "atmosphere.speed_of_service",
               "amenities.seating_capacity", "amenities.power_outlets", "amenities.wifi",
               "menu.variety", "menu.milk_alternatives", "menu.price_level", "menu.specialty_coffee",
               "access.parking_ease"]


def get_path(rec, path):
    a, b = path.split(".")
    return rec[a][b]


def compute_flags(rec, hood_from_zip_only=False):
    flags = [f"missing:{p}" for p in NEEDS_HUMAN if get_path(rec, p) is None]
    flags += [f"low_confidence:{p}" for p, v in rec["provenance"].items()
              if v.get("confidence") == "low" and get_path(rec, p) is not None]
    if hood_from_zip_only:
        flags.append("neighborhood_from_zip_only")
    return sorted(flags)


def build_record(g, hood, fetched_at):
    reviews = review_texts(g)
    prov = {}

    def note(path, source, conf, n=None):
        prov[path] = {"source": source, "confidence": conf}
        if n is not None:
            prov[path]["evidence_count"] = n

    loc = g.get("location", {})
    lat, lng = loc.get("latitude"), loc.get("longitude")

    rec = {
        "schema_version": "1.0",
        "shop_id": g["id"],
        "name": (g.get("displayName") or {}).get("text", ""),
        "neighborhood": hood,
        "location": {
            "address": g.get("formattedAddress", ""),
            "latitude": lat, "longitude": lng,
        },
        "quality": {"rating": g.get("rating"), "rating_count": g.get("userRatingCount")},
        "hours": {"periods": convert_hours(g)},
        "busyness": {"typical_weekly": None},
        "amenities": {"wifi": None, "power_outlets": None, "seating_capacity": None, "seating_types": None,
                      "outdoor_seating": opt_bool(g, "outdoorSeating"), "pet_friendly": opt_bool(g, "allowsDogs")},
        "atmosphere": {"noise_level": None, "vibe_tags": None, "speed_of_service": None},
        "menu": {"offering": derive_offering(g), "variety": None, "milk_alternatives": None, "dietary_options": None,
                 "serves_tea": True if "tea_house" in g.get("types", []) else None,
                 "drink_specialties": None, "specialty_coffee": None,
                 "roasts_in_house": True if "coffee_roaster" in g.get("types", []) else None,
                 "price_level": PRICE_MAP.get(g.get("priceLevel"))},
        "access": {"parking_types": None, "parking_ease": None,
                   "wheelchair_accessible_entrance": (g.get("accessibilityOptions") or {}).get("wheelchairAccessibleEntrance")},
        "provenance": prov,
        "meta": {"google_fetched_at": fetched_at, "review_flags": [], "site_visited_on": None},
    }

    # direct Google fields
    if rec["hours"]["periods"] is not None:
        note("hours.periods", "google_places", "high")
    if rec["quality"]["rating"] is not None:
        note("quality.rating", "google_places", "high")
        note("quality.rating_count", "google_places", "high")
    if rec["menu"]["roasts_in_house"]:
        note("menu.roasts_in_house", "google_places", "medium")
    if rec["amenities"]["outdoor_seating"] is not None:
        note("amenities.outdoor_seating", "google_places", "high")
    if rec["amenities"]["pet_friendly"] is not None:
        note("amenities.pet_friendly", "google_places", "high")
    if rec["menu"]["price_level"] is not None:
        note("menu.price_level", "google_places", "high")
    if rec["access"]["wheelchair_accessible_entrance"] is not None:
        note("access.wheelchair_accessible_entrance", "google_places", "high")
    if rec["menu"]["offering"] is not None:
        note("menu.offering", "google_places", "low", None)
    if rec["menu"]["serves_tea"]:
        note("menu.serves_tea", "google_places", "medium")

    po = g.get("parkingOptions")
    if isinstance(po, dict):
        rec["access"]["parking_types"] = sorted(PARKING_MAP[k] for k, v in po.items() if v is True and k in PARKING_MAP)
        note("access.parking_types", "google_places", "high")

    # review keyword evidence (positive AND explicitly negated mentions; silence stays None)
    val, n, conf = keyword_signal(reviews, WIFI_RE)
    if val is not None:
        rec["amenities"]["wifi"] = val
        note("amenities.wifi", "google_reviews_keyword", conf, n)
    val, n, conf = keyword_signal(reviews, OUTLET_RE)
    if val is True:
        rec["amenities"]["power_outlets"] = "limited"   # a mention proves some exist, not how many
        note("amenities.power_outlets", "google_reviews_keyword", "low", n)
    elif val is False:
        rec["amenities"]["power_outlets"] = "none"
        note("amenities.power_outlets", "google_reviews_keyword", "low", n)

    milks = [m for m, rx in MILK_RES.items()
             if any(rx.search(t) and re.search(rf"{rx.pattern}\s*(milk|latte)", t) for t in reviews)]
    if milks:   # positive-only: mentioned => offered; not mentioned => still unknown
        rec["menu"]["milk_alternatives"] = sorted(milks)
        note("menu.milk_alternatives", "google_reviews_keyword", "low", len(milks))

    rec["meta"]["review_flags"] = compute_flags(rec, hood_from_zip_only=True)
    return rec


def review_hints(g):
    reviews = review_texts(g)
    parts = []
    for name, rx in HINT_RES.items():
        n = sum(len(rx.findall(t)) for t in reviews)
        if n:
            parts.append(f"{name}:{n}")
    return f"{len(reviews)} reviews; " + " ".join(parts)


# ----------------------------------------------------------------------------
# Step 1: collect
# ----------------------------------------------------------------------------
ANNOT_COLS = ["place_id", "name", "neighborhood", "review_hints", "visited_on", "neighborhood_override",
              "noise_level", "vibe_tags", "speed_of_service", "seating_capacity", "seating_types",
              "power_outlets", "wifi", "outdoor_seating", "pet_friendly", "milk_alternatives",
              "dietary_options", "drink_specialties", "serves_tea", "specialty_coffee", "roasts_in_house",
              "offering", "variety", "price_level", "parking_ease", "notes"]


def cmd_collect(args):
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    queries = args.queries or QUERIES

    if args.dry_run:
        n = len(NEIGHBORHOODS) * len(queries)
        print(f"Would run up to {n * args.max_pages} text-search calls "
              f"({len(NEIGHBORHOODS)} neighborhoods x {len(queries)} queries x <= {args.max_pages} pages), "
              f"then up to {args.max_details} Place Details calls (the expensive, Atmosphere-tier ones).")
        return
    if not API_KEY:
        sys.exit("Export GOOGLE_PLACES_API_KEY (or GOOGLE_MAPS_API_KEY) in your shell first.")

    s = requests.Session()
    candidates = {}
    for hood, cfg in NEIGHBORHOODS.items():
        lo_lat, lo_lng, hi_lat, hi_lng = cfg["rect"]
        for q in queries:
            token = None
            for _ in range(args.max_pages):
                body = {"textQuery": q, "pageSize": 20, "languageCode": "en",
                        "locationRestriction": {"rectangle": {"low": {"latitude": lo_lat, "longitude": lo_lng},
                                                              "high": {"latitude": hi_lat, "longitude": hi_lng}}}}
                if token:
                    body["pageToken"] = token
                data = call(s, "POST", SEARCH_URL, SEARCH_MASK, body)
                for p in data.get("places", []):
                    if set(p.get("types", [])) & (CAFE_TYPES | {"bakery"}):
                        candidates[p["id"]] = (p.get("displayName") or {}).get("text", "")
                token = data.get("nextPageToken")
                if not token:
                    break
    print(f"Search found {len(candidates)} unique candidates.")

    fetched_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
    records, dropped, hints = [], [], {}
    for i, (pid, nm) in enumerate(candidates.items()):
        if i >= args.max_details:
            print(f"Stopped at --max-details={args.max_details}; {len(candidates) - i} candidates not fetched.")
            break
        g = call(s, "GET", DETAILS_URL.format(pid), DETAILS_MASK)
        types = set(g.get("types", []))
        if g.get("businessStatus") == "CLOSED_PERMANENTLY":
            dropped.append((nm, "closed permanently")); continue
        if not (g.get("servesCoffee") is True or types & CAFE_TYPES):
            dropped.append((nm, "not a coffee/tea place")); continue
        hood = ZIP_TO_HOOD.get(zip_of(g))
        if hood is None:
            dropped.append((nm, f"outside target ZIPs ({zip_of(g)})")); continue
        records.append(build_record(g, hood, fetched_at))
        hints[pid] = review_hints(g)

    (out / "google_snapshot.json").write_text(json.dumps({"fetched_at": fetched_at, "records": records}, indent=2))
    write_annotation_rows(out / "annotations.csv", records, hints)
    print(f"Kept {len(records)} shops; dropped {len(dropped)}:")
    for nm, why in dropped:
        print(f"   - {nm}: {why}")
    by_hood = {}
    for r in records:
        by_hood[r["neighborhood"]] = by_hood.get(r["neighborhood"], 0) + 1
    print("By neighborhood:", by_hood)


def write_annotation_rows(path, records, hints):
    existing = set()
    if path.exists():
        with path.open(newline="") as f:
            existing = {row["place_id"] for row in csv.DictReader(f)}
    new_rows = [r for r in records if r["shop_id"] not in existing]
    mode = "a" if path.exists() else "w"
    with path.open(mode, newline="") as f:
        w = csv.DictWriter(f, fieldnames=ANNOT_COLS)
        if mode == "w":
            w.writeheader()
        for r in new_rows:
            w.writerow({"place_id": r["shop_id"], "name": r["name"], "neighborhood": r["neighborhood"],
                        "review_hints": hints.get(r["shop_id"], "")})
    print(f"annotations.csv: {len(new_rows)} new rows added, {len(existing)} existing rows untouched.")


# ----------------------------------------------------------------------------
# Step 3: merge
# ----------------------------------------------------------------------------
def p_int(lo, hi):
    def f(v):
        x = int(v)
        if not lo <= x <= hi:
            raise ValueError(f"{x} not in {lo}..{hi}")
        return x
    return f


def p_bool(v):
    s = v.strip().lower()
    if s in ("y", "yes", "true", "1"): return True
    if s in ("n", "no", "false", "0"): return False
    raise ValueError(f"not a yes/no value: {v!r}")


def p_enum(allowed):
    def f(v):
        s = v.strip().lower()
        if s not in allowed:
            raise ValueError(f"{s!r} not in {allowed}")
        return s
    return f


def p_list(allowed):
    def f(v):
        items = [x.strip().lower() for x in v.split("|") if x.strip()]
        bad = [x for x in items if x not in allowed]
        if bad:
            raise ValueError(f"{bad} not in {allowed}")
        return sorted(set(items))
    return f


# csv column -> (section, key, parser)
ANNOT_MAP = {
    "noise_level": ("atmosphere", "noise_level", p_int(1, 5)),
    "vibe_tags": ("atmosphere", "vibe_tags", p_list(VIBE_TAGS)),
    "speed_of_service": ("atmosphere", "speed_of_service", p_int(1, 5)),
    "seating_capacity": ("amenities", "seating_capacity", p_int(1, 5)),
    "seating_types": ("amenities", "seating_types", p_list(SEATING_TYPES)),
    "power_outlets": ("amenities", "power_outlets", p_enum(OUTLETS)),
    "wifi": ("amenities", "wifi", p_bool),
    "outdoor_seating": ("amenities", "outdoor_seating", p_bool),
    "pet_friendly": ("amenities", "pet_friendly", p_bool),
    "milk_alternatives": ("menu", "milk_alternatives", p_list(MILK)),
    "dietary_options": ("menu", "dietary_options", p_list(DIETARY)),
    "drink_specialties": ("menu", "drink_specialties", p_list(SPECIALTIES)),
    "serves_tea": ("menu", "serves_tea", p_bool),
    "specialty_coffee": ("menu", "specialty_coffee", p_bool),
    "roasts_in_house": ("menu", "roasts_in_house", p_bool),
    "offering": ("menu", "offering", p_enum(OFFERING)),
    "variety": ("menu", "variety", p_int(1, 5)),
    "price_level": ("menu", "price_level", p_int(1, 4)),
    "parking_ease": ("access", "parking_ease", p_int(1, 5)),
}


def cmd_merge(args):
    out = Path(args.out)
    snap = json.loads((out / "google_snapshot.json").read_text())["records"]
    by_id = {r["shop_id"]: r for r in snap}
    errors = 0
    apath = out / "annotations.csv"
    if apath.exists():
        with apath.open(newline="") as f:
            for lineno, row in enumerate(csv.DictReader(f), start=2):
                rec = by_id.get(row["place_id"])
                if rec is None:
                    print(f"annotations.csv line {lineno}: place_id not in snapshot (skipped)")
                    continue
                touched = False
                for col, (sec, key, parse) in ANNOT_MAP.items():
                    raw = (row.get(col) or "").strip()
                    if not raw:
                        continue
                    try:
                        rec[sec][key] = parse(raw)
                    except ValueError as e:
                        errors += 1
                        print(f"annotations.csv line {lineno} ({row['name']}), column {col}: {e}")
                        continue
                    rec["provenance"][f"{sec}.{key}"] = {"source": "site_visit", "confidence": "high"}
                    touched = True
                ov = (row.get("neighborhood_override") or "").strip()
                hood_flag = True
                if ov:
                    rec["neighborhood"] = ov
                    hood_flag = False
                if touched:
                    rec["meta"]["site_visited_on"] = (row.get("visited_on") or "").strip() or \
                        datetime.now(timezone.utc).date().isoformat()
                rec["meta"]["review_flags"] = compute_flags(rec, hood_from_zip_only=hood_flag)
    if errors:
        sys.exit(f"{errors} annotation error(s) above; fix annotations.csv and re-run.")

    shops = list(by_id.values())
    (out / "shops.json").write_text(json.dumps(shops, indent=2))
    print(f"Wrote {len(shops)} shops to {out / 'shops.json'}")

    schema_path = Path(args.schema)
    try:
        import jsonschema
        schema = json.loads(schema_path.read_text())
        bad = 0
        for s_ in shops:
            for err in jsonschema.Draft202012Validator(schema).iter_errors(s_):
                bad += 1
                print(f"SCHEMA: {s_['name']}: {'/'.join(map(str, err.absolute_path))}: {err.message}")
        print("Schema validation:", "PASSED" if not bad else f"{bad} problem(s)")
    except ImportError:
        print("jsonschema not installed; skipped validation (pip install jsonschema).")

    print("\nField coverage (share of shops with a non-null value):")
    for path in NEEDS_HUMAN + ["amenities.outdoor_seating", "amenities.pet_friendly", "access.parking_types",
                               "menu.offering", "menu.dietary_options", "menu.drink_specialties"]:
        n = sum(get_path(s_, path) is not None for s_ in shops)
        print(f"  {path:<34} {n:>3}/{len(shops)}  {100 * n / max(len(shops), 1):5.0f}%")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", default="out")
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("collect")
    c.add_argument("--dry-run", action="store_true")
    c.add_argument("--max-details", type=int, default=80, help="cap on Place Details calls (cost guard)")
    c.add_argument("--max-pages", type=int, default=3)
    c.add_argument("--queries", nargs="*")
    c.set_defaults(fn=cmd_collect)
    m = sub.add_parser("merge")
    m.add_argument("--schema", default="caffe_shop_schema.json")
    m.set_defaults(fn=cmd_merge)
    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
