#!/usr/bin/env python3
"""
Fill unknown shop fields from OpenStreetMap, via the public Overpass API.

Why OSM and not a scraper: Overpass is free, needs no key, is meant to be
queried programmatically, and its data is ODbL licensed, so it can be used,
cited AND redistributed with attribution. Yelp's terms allow none of that.

The prize is `internet_access`, which maps to amenities.wifi — the field that
currently blocks the `work_friendly` tag for every shop in the catalog.

The catch: OSM tags are volunteer-contributed and sparse. Expect this to fill a
minority of the 58 shops. Everything it does fill is a shop you do not have to
walk to, and everything it does not is still yours to observe.

Usage:
  python osm_enrich.py                  # query Overpass, write out/osm_enrichment.json
  python osm_enrich.py --dry-run        # print the query, call nothing
  python collect_shops.py merge         # apply it (site visit > OSM > Google)

Provenance: `crowdsourced_app` at medium confidence. OSM is people volunteering
observations, which is real evidence and is not a site visit. Never recorded as
one, and never overwriting anything already known.

Attribution: OSM data is (c) OpenStreetMap contributors, ODbL. Say so anywhere
the data appears.
"""
import argparse
import json
import math
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from collect_shops import DIETARY, NEIGHBORHOODS  # noqa: E402  (shared config, one source of truth)

HERE = Path(__file__).resolve().parent
OVERPASS = "https://overpass-api.de/api/interpreter"
UA = "caffe-research/0.1 (Occidental College undergraduate thesis; contact via repo)"

MATCH_RADIUS_MI = 0.037   # ~60 m: same building, not the cafe next door
LONE_RADIUS_MI = 0.019    # ~30 m: close enough to accept without a name match

# OSM tag -> Caffe schema. Only mappings that survive "never fabricate".
#
# Deliberately NOT mapped:
#   opening_hours  - Google already supplies 56/58, and OSM's syntax is a parser
#                    of its own; no value for the risk.
#   cuisine        - cannot distinguish menu.offering's four levels.
#   takeaway=only  - suggestive of no seating, but suggestive is not observed.
WIFI_YES = {"wlan", "yes", "terminal", "wired"}
WIFI_NO = {"no", "none"}


def haversine_mi(a_lat, a_lng, b_lat, b_lng):
    radius = 3958.7613
    d_lat, d_lng = math.radians(b_lat - a_lat), math.radians(b_lng - a_lng)
    h = (math.sin(d_lat / 2) ** 2
         + math.cos(math.radians(a_lat)) * math.cos(math.radians(b_lat))
         * math.sin(d_lng / 2) ** 2)
    return 2 * radius * math.asin(math.sqrt(h))


def tokens(name):
    """Lowercase alphanumeric words, minus the noise every cafe name carries."""
    stop = {"the", "cafe", "café", "coffee", "co", "company", "roasters", "roastery",
            "shop", "house", "bar", "and", "llc", "inc"}
    words = "".join(ch if ch.isalnum() else " " for ch in (name or "").lower()).split()
    return {w for w in words if w not in stop} or set(words)


def build_query():
    """One Overpass QL query covering every configured neighborhood rectangle."""
    clauses = []
    for cfg in NEIGHBORHOODS.values():
        lo_lat, lo_lng, hi_lat, hi_lng = cfg["rect"]
        bbox = f"{lo_lat},{lo_lng},{hi_lat},{hi_lng}"
        clauses.append(f'  nwr["amenity"="cafe"]({bbox});')
        clauses.append(f'  nwr["shop"="coffee"]({bbox});')
    body = "\n".join(clauses)
    # `out center tags` gives ways and relations a single representative point,
    # so buildings mapped as polygons still match on coordinates.
    return f"[out:json][timeout:90];\n(\n{body}\n);\nout center tags;"


def element_point(el):
    if el.get("lat") is not None:
        return el["lat"], el["lon"]
    center = el.get("center") or {}
    if center.get("lat") is not None:
        return center["lat"], center["lon"]
    return None, None


def map_tags(tags):
    """OSM tags -> {schema path: (value, note)}. Absent or unclear stays absent."""
    out = {}

    access = (tags.get("internet_access") or "").strip().lower()
    if access in WIFI_YES:
        fee = (tags.get("internet_access:fee") or "").strip().lower()
        note = f"OSM internet_access={access}" + (f", fee={fee}" if fee else "")
        out["amenities.wifi"] = (True, note)
    elif access in WIFI_NO:
        out["amenities.wifi"] = (False, f"OSM internet_access={access}")

    outdoor = (tags.get("outdoor_seating") or "").strip().lower()
    if outdoor in ("yes", "no"):
        out["amenities.outdoor_seating"] = (outdoor == "yes", f"OSM outdoor_seating={outdoor}")

    dog = (tags.get("dog") or tags.get("dogs") or "").strip().lower()
    if dog in ("yes", "leashed"):
        out["amenities.pet_friendly"] = (True, f"OSM dog={dog}")
    elif dog == "no":
        out["amenities.pet_friendly"] = (False, "OSM dog=no")

    diets = sorted({
        name for name, key in (("vegan", "diet:vegan"), ("vegetarian", "diet:vegetarian"),
                               ("gluten_free", "diet:gluten_free"))
        if (tags.get(key) or "").strip().lower() in ("yes", "only", "limited")
        and name in DIETARY
    })
    if diets:
        got = [f"{d}={tags.get('diet:' + d)}" for d in diets]
        out["menu.dietary_options"] = (diets, "OSM " + ", ".join(got))

    chair = (tags.get("wheelchair") or "").strip().lower()
    if chair in ("yes", "designated"):
        out["access.wheelchair_accessible_entrance"] = (True, f"OSM wheelchair={chair}")
    elif chair == "no":
        out["access.wheelchair_accessible_entrance"] = (False, "OSM wheelchair=no")

    # capacity is a raw seat count; the schema wants a 1-5 ordinal anchored at
    # "1 = standing only ... 5 = large". These thresholds are a judgment call and
    # are recorded in the note so they can be audited or overridden on a visit.
    raw = (tags.get("capacity") or "").strip()
    if raw.isdigit():
        seats = int(raw)
        scale = 1 if seats <= 2 else 2 if seats <= 8 else 3 if seats <= 24 else 4 if seats <= 50 else 5
        out["amenities.seating_capacity"] = (scale, f"OSM capacity={seats} seats -> {scale}")

    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--snapshot", default=str(HERE / "out" / "google_snapshot.json"))
    ap.add_argument("--dry-run", action="store_true", help="print the query, call nothing")
    ap.add_argument("--out", default=str(HERE / "out" / "osm_enrichment.json"))
    args = ap.parse_args()

    query = build_query()
    if args.dry_run:
        print(query)
        print(f"\nWould POST the above to {OVERPASS} (free, no key) and match the result "
              f"against {args.snapshot}.")
        return

    snap = Path(args.snapshot)
    if not snap.exists():
        sys.exit(f"{snap} not found — run collect_shops.py first.")
    records = json.loads(snap.read_text())["records"]

    print(f"Querying Overpass for cafes in {', '.join(NEIGHBORHOODS)}...")
    try:
        r = requests.post(OVERPASS, data={"data": query},
                          headers={"User-Agent": UA}, timeout=120)
    except requests.RequestException as e:
        sys.exit(f"Overpass request failed: {e}\nIt is a free shared service — try again "
                 f"in a few minutes, or use a mirror such as https://overpass.kumi.systems/api/interpreter")
    if r.status_code == 429:
        sys.exit("429 from Overpass — the public instance is rate limited. Wait a few minutes.")
    if not r.ok:
        sys.exit(f"{r.status_code} from Overpass: {r.text[:300]}")

    elements = r.json().get("elements", [])
    tagged = [el for el in elements if el.get("tags")]
    print(f"{len(tagged)} cafe/coffee features returned by OSM.")
    enriched, unmatched, no_tags = {}, [], 0
    filled = {}

    for rec in records:
        loc = rec["location"]
        best, best_score = None, None
        near = 0
        for el in tagged:
            lat, lng = element_point(el)
            if lat is None:
                continue
            dist = haversine_mi(loc["latitude"], loc["longitude"], lat, lng)
            if dist > MATCH_RADIUS_MI:
                continue
            near += 1
            overlap = len(tokens(rec["name"]) & tokens(el["tags"].get("name")))
            score = (overlap, -dist)
            if best_score is None or score > best_score:
                best, best_score = el, score
        if best is None:
            unmatched.append(rec["name"])
            continue
        # A nameless or differently-named OSM node is only trusted when it is the
        # single candidate and very close; otherwise we risk the cafe next door.
        overlap = best_score[0]
        dist = -best_score[1]
        if overlap == 0 and not (near == 1 and dist <= LONE_RADIUS_MI):
            unmatched.append(rec["name"])
            continue

        fields = map_tags(best["tags"])
        if not fields:
            no_tags += 1
            continue
        enriched[rec["shop_id"]] = {
            "osm_type": best["type"], "osm_id": best["id"],
            "osm_name": best["tags"].get("name"),
            "distance_ft": round(dist * 5280),
            "fields": {p: {"value": v, "note": n} for p, (v, n) in fields.items()},
        }
        for p in fields:
            filled[p] = filled.get(p, 0) + 1
        print(f"  {rec['name'][:32]:<34}{', '.join(sorted(fields))}")

    out_path = Path(args.out)
    out_path.write_text(json.dumps({
        "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
        "source": "openstreetmap_overpass",
        "provenance_source": "crowdsourced_app",
        "confidence": "medium",
        "attribution": "(c) OpenStreetMap contributors, ODbL",
        "records": enriched,
    }, indent=2))

    print(f"\n{len(enriched)} of {len(records)} shops got at least one field.")
    print(f"  {len(unmatched)} had no confident OSM match, {no_tags} matched but carried "
          f"no useful tags.")
    if filled:
        print("\nFields obtained (merge will use these only where still unknown):")
        for path, n in sorted(filled.items(), key=lambda kv: -kv[1]):
            print(f"  {n:>3}/{len(records)}  {path}")
    else:
        print("\nNothing useful came back. OSM coverage for these blocks is thin — "
              "every field stays a site visit.")
    print(f"\nWrote {out_path}. Now run:  python collect_shops.py merge")


if __name__ == "__main__":
    main()
