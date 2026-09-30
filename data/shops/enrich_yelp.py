#!/usr/bin/env python3
"""
Probe the Yelp Fusion API: find out what it ACTUALLY returns for the collected
shops, before writing any mapping code against fields that may not exist.

This script only looks. It writes nothing into annotations.csv and changes no
shop record. Decide whether Fusion is worth using, then we write the mapper.

Setup:
  export YELP_API_KEY=...        # shell only, never a file. https://docs.developer.yelp.com
  python enrich_yelp.py probe                  # 3 shops, full raw dump
  python enrich_yelp.py probe --limit 10       # wider sample, better field inventory
  python enrich_yelp.py probe --name "Kumquat" # one specific shop

What to look for in the output:
  * Does a business detail carry an `attributes` object at all?
  * Is WiFi in it? That single field unblocks the `wifi` and `work_friendly`
    tags, which no shop can currently emit.
  * Is NoiseLevel there? That is atmosphere.noise_level, one of the 12 fields
    sitting at 0/58.
  * Is Ambience there? It partially maps to atmosphere.vibe_tags.

Anything Fusion supplies is `third_party_api` provenance at `medium` confidence
(schema §provenance) — crowd-maintained business metadata, not a site visit, and
never to be recorded as one.
"""
import argparse
import json
import math
import os
import sys
import time
from pathlib import Path

import requests

HERE = Path(__file__).resolve().parent
SEARCH_URL = "https://api.yelp.com/v3/businesses/search"
DETAILS_URL = "https://api.yelp.com/v3/businesses/{}"

API_KEY = os.environ.get("YELP_API_KEY") or os.environ.get("YELP_FUSION_API_KEY")
if API_KEY and API_KEY.upper().startswith(("PLACEHOLDER", "CHANGE_ME")):
    API_KEY = None

# The Caffe fields Fusion might plausibly fill. Reported on explicitly so the
# probe answers "is this useful?" rather than burying it in a JSON dump.
FIELDS_WE_WANT = ["WiFi", "NoiseLevel", "Ambience", "BusinessParking", "OutdoorSeating",
                  "RestaurantsPriceRange2", "DogsAllowed", "GoodForKids", "WheelchairAccessible",
                  "RestaurantsTakeOut", "BikeParking", "HappyHour", "Music", "BestNights"]


def call(session, url, params=None):
    r = session.get(url, headers={"Authorization": f"Bearer {API_KEY}"},
                    params=params, timeout=20)
    if r.status_code == 401:
        sys.exit("401 Unauthorized — check YELP_API_KEY. Fusion keys are the long "
                 "'API Key' from the app page, not the Client ID.")
    if r.status_code == 429:
        sys.exit("429 Rate limited — Fusion's daily quota is spent. Try again tomorrow.")
    if not r.ok:
        sys.exit(f"{r.status_code} from Yelp: {r.text[:300]}")
    return r.json()


def haversine_mi(a_lat, a_lng, b_lat, b_lng):
    radius = 3958.7613
    d_lat, d_lng = math.radians(b_lat - a_lat), math.radians(b_lng - a_lng)
    h = (math.sin(d_lat / 2) ** 2
         + math.cos(math.radians(a_lat)) * math.cos(math.radians(b_lat))
         * math.sin(d_lng / 2) ** 2)
    return 2 * radius * math.asin(math.sqrt(h))


def norm(s):
    return "".join(ch for ch in (s or "").lower() if ch.isalnum())


def walk(obj, prefix=""):
    """Flatten a nested response into dotted paths so the inventory is readable."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield from walk(v, f"{prefix}.{k}" if prefix else k)
    elif isinstance(obj, list):
        yield prefix, obj  # keep lists whole; their length is the interesting part
    else:
        yield prefix, obj


def find_key(obj, name):
    """First value stored under a key called `name`, at any depth. None if absent."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k.lower() == name.lower():
                return v
            found = find_key(v, name)
            if found is not None:
                return found
    elif isinstance(obj, list):
        for item in obj:
            found = find_key(item, name)
            if found is not None:
                return found
    return None


def find_match(session, rec):
    """Search Fusion near the shop's known coordinates and pick the closest sane hit."""
    loc = rec["location"]
    data = call(session, SEARCH_URL, {
        "term": rec["name"], "latitude": loc["latitude"], "longitude": loc["longitude"],
        "radius": 400, "limit": 10, "sort_by": "distance",
    })
    best, best_d = None, None
    for b in data.get("businesses", []):
        coords = b.get("coordinates") or {}
        if coords.get("latitude") is None:
            continue
        d = haversine_mi(loc["latitude"], loc["longitude"],
                         coords["latitude"], coords["longitude"])
        if d <= 0.09 and (best_d is None or d < best_d):  # ~150 m
            best, best_d = b, d
    return best, best_d


def cmd_probe(args):
    if not API_KEY:
        sys.exit("Export YELP_API_KEY in your shell first (never put it in a file).")

    snap = Path(args.snapshot)
    if not snap.exists():
        sys.exit(f"{snap} not found — run collect_shops.py first.")
    records = json.loads(snap.read_text())["records"]
    if args.name:
        records = [r for r in records if norm(args.name) in norm(r["name"])]
        if not records:
            sys.exit(f"No collected shop matches {args.name!r}.")
    records = records[: args.limit]

    out = HERE / "out" / "yelp_probe"
    out.mkdir(parents=True, exist_ok=True)
    session = requests.Session()

    details, matched, missed = [], [], []
    for rec in records:
        business, dist = find_match(session, rec)
        time.sleep(0.2)
        if business is None:
            missed.append(rec["name"])
            print(f"  no Yelp match within 150 m: {rec['name']}")
            continue
        full = call(session, DETAILS_URL.format(business["id"]))
        time.sleep(0.2)
        details.append((rec["name"], full))
        matched.append((rec["name"], business.get("name"), dist))
        path = out / f"{norm(rec['name'])[:40]}.json"
        path.write_text(json.dumps(full, indent=2))
        print(f"  matched {rec['name']!r} -> {business.get('name')!r} "
              f"({dist * 5280:.0f} ft), saved {path.name}")

    if not details:
        sys.exit("\nNothing matched. Either these shops are not on Yelp, or the search "
                 "radius is too tight. Try --name with a shop you know is on Yelp.")

    print(f"\n{len(matched)} matched, {len(missed)} not found.\n")

    # ---- Field inventory: what came back, and how often it was non-null. -------
    counts, samples = {}, {}
    for _, full in details:
        for path, value in walk(full):
            if value in (None, "", [], {}):
                continue
            counts[path] = counts.get(path, 0) + 1
            samples.setdefault(path, value)

    print(f"Fields present across {len(details)} shops (path, count, example):")
    for path in sorted(counts, key=lambda p: (-counts[p], p)):
        example = samples[path]
        if isinstance(example, list):
            example = f"[{len(example)} items] {json.dumps(example[:2])[:60]}"
        else:
            example = str(example)[:60]
        print(f"  {counts[path]:>2}/{len(details)}  {path:<38}{example}")

    # ---- The verdict: do the fields we actually need exist? -------------------
    print("\n" + "=" * 68)
    print("VERDICT — Caffe gaps Fusion could fill:")
    print("=" * 68)
    found_any = False
    for want in FIELDS_WE_WANT:
        # Search every level, not just leaves: Ambience and BusinessParking come
        # back as nested objects, and checking only the last path segment would
        # report them missing when they are right there.
        present = [(name, find_key(full, want)) for name, full in details]
        hits = [(name, value) for name, value in present if value not in (None, "", [], {})]
        if hits:
            found_any = True
            example = json.dumps(hits[0][1])[:52]
            print(f"  FOUND    {want:<26}{len(hits)}/{len(details)} shops   e.g. {example}")
        else:
            print(f"  missing  {want}")
    if not found_any:
        print("\n  Fusion returned NONE of the attribute fields Caffe needs. The rich\n"
              "  attributes (WiFi, NoiseLevel, Ambience) live in the Yelp Open Dataset,\n"
              "  not in Fusion. Conclusion: Fusion adds nothing over Google Places here,\n"
              "  and every remaining gap stays a site visit.")
    print(f"\nRaw responses in {out} — read one in full before we write any mapper.")


# ----------------------------------------------------------------------------
# Mapping: Yelp attribute -> Caffe schema path.
#
# Only mappings that survive the "never fabricate" rule are here. Notable
# omission: BusinessParking. Yelp says street/lot/garage but not free vs paid,
# while access.parking_types needs free_street / paid_street — inventing the
# money half is exactly the guess the schema forbids, so parking is skipped.
#
# Also absent: anything for atmosphere.vibe_tags = quiet_study. Yelp's Ambience
# has no equivalent, and quiet_study is the tag that feeds work_friendly, so
# that judgment stays a site visit.
# ----------------------------------------------------------------------------
PRICE_MAP = {"$": 1, "$$": 2, "$$$": 3, "$$$$": 4}
# Yelp's scale is 4 buckets, Caffe's is 1-5. "quiet" maps to 2 rather than 1
# because 1 is reserved for genuinely silent, which Yelp never asserts.
NOISE_MAP = {"quiet": 2, "average": 3, "loud": 4, "very_loud": 5}
AMBIENCE_MAP = {"intimate": "cozy", "romantic": "cozy", "hipster": "aesthetic",
                "trendy": "aesthetic", "classy": "aesthetic", "upscale": "aesthetic",
                "casual": "casual_meeting"}


def clean(value):
    """The Open Dataset stores attributes as Python reprs (u'free'); Fusion may too."""
    if not isinstance(value, str):
        return value
    v = value.strip()
    for prefix in ("u'", 'u"', "'", '"'):
        if v.startswith(prefix):
            v = v[len(prefix):]
    return v.rstrip("'\"").strip().lower()


def map_business(full):
    """Yelp business detail -> {schema path: (value, note)}. Unknown stays absent."""
    out = {}
    attrs = find_key(full, "attributes") or {}

    wifi = clean(attrs.get("WiFi") if isinstance(attrs, dict) else None)
    if wifi in ("free", "paid"):
        out["amenities.wifi"] = (True, f"Yelp WiFi={wifi}")
    elif wifi == "no":
        out["amenities.wifi"] = (False, "Yelp WiFi=no")

    noise = clean(attrs.get("NoiseLevel") if isinstance(attrs, dict) else None)
    if noise in NOISE_MAP:
        out["atmosphere.noise_level"] = (NOISE_MAP[noise], f"Yelp NoiseLevel={noise}")

    ambience = attrs.get("Ambience") if isinstance(attrs, dict) else None
    if isinstance(ambience, dict):
        tags = sorted({AMBIENCE_MAP[k] for k, v in ambience.items()
                       if v is True and k in AMBIENCE_MAP})
        if tags:
            on = sorted(k for k, v in ambience.items() if v is True)
            out["atmosphere.vibe_tags"] = (tags, f"Yelp Ambience={','.join(on)}")

    for key, path in (("OutdoorSeating", "amenities.outdoor_seating"),
                      ("DogsAllowed", "amenities.pet_friendly")):
        raw = attrs.get(key) if isinstance(attrs, dict) else None
        if isinstance(raw, bool):
            out[path] = (raw, f"Yelp {key}={raw}")

    price = clean(full.get("price"))
    if price in PRICE_MAP:
        out["menu.price_level"] = (PRICE_MAP[price], f"Yelp price={price}")

    return out


def cmd_enrich(args):
    """
    Write out/yelp_enrichment.json — a SEPARATE layer that `collect_shops.py merge`
    applies at third_party_api / medium confidence. Nothing here touches
    annotations.csv, which stays what Karen observed with her own eyes.
    """
    if not API_KEY:
        sys.exit("Export YELP_API_KEY in your shell first (never put it in a file).")
    snap = Path(args.snapshot)
    if not snap.exists():
        sys.exit(f"{snap} not found — run collect_shops.py first.")
    records = json.loads(snap.read_text())["records"]

    session = requests.Session()
    enriched, no_match, filled = {}, [], {}
    for rec in records:
        business, dist = find_match(session, rec)
        time.sleep(0.2)
        if business is None:
            no_match.append(rec["name"])
            continue
        full = call(session, DETAILS_URL.format(business["id"]))
        time.sleep(0.2)
        fields = map_business(full)
        if not fields:
            continue
        enriched[rec["shop_id"]] = {
            "yelp_id": business["id"],
            "yelp_name": business.get("name"),
            "distance_ft": round(dist * 5280),
            "fields": {p: {"value": v, "note": n} for p, (v, n) in fields.items()},
        }
        for p in fields:
            filled[p] = filled.get(p, 0) + 1
        print(f"  {rec['name'][:34]:<36}{len(fields)} field(s): {', '.join(sorted(fields))}")

    out = HERE / "out" / "yelp_enrichment.json"
    out.write_text(json.dumps({
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "source": "yelp_fusion_places_api",
        "confidence": "medium",
        "records": enriched,
    }, indent=2))

    print(f"\n{len(enriched)} shops enriched, {len(no_match)} with no Yelp match.")
    print("Fields obtained (before precedence — merge only uses these where the "
          "value is still unknown):")
    for path, n in sorted(filled.items(), key=lambda kv: -kv[1]):
        print(f"  {n:>3}/{len(records)}  {path}")
    print(f"\nWrote {out}. Now run:  python collect_shops.py merge")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("probe", help="look at what Fusion returns; writes nothing")
    p.add_argument("--limit", type=int, default=3, help="how many shops to probe (default 3)")
    p.add_argument("--name", help="probe one shop whose name contains this")
    p.add_argument("--snapshot", default=str(HERE / "out" / "google_snapshot.json"))
    p.set_defaults(fn=cmd_probe)

    e = sub.add_parser("enrich", help="write out/yelp_enrichment.json for merge to apply")
    e.add_argument("--snapshot", default=str(HERE / "out" / "google_snapshot.json"))
    e.set_defaults(fn=cmd_enrich)

    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
