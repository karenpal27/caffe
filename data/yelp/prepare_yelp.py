#!/usr/bin/env python3
"""
Turn the Yelp Open Dataset into a coffee-shop evaluation corpus for CosRA/TECosRA.

Why this exists: Caffe has no users, no interactions and no social graph, so the
recommender cannot be evaluated on its own catalog. Yelp has all three AND real
coffee shops, so it is the evaluation corpus while the 58 collected shops stay
the deployment catalog. See docs/PROJECT_NOTES.md.

Download (needs a free licence agreement): https://business.yelp.com/data/resources/open-dataset/
Unzip next to this script; you want these three files:
    yelp_academic_dataset_business.json
    yelp_academic_dataset_review.json
    yelp_academic_dataset_user.json

Each is JSON-LINES: one JSON object per line, NOT one big array. They are large
(review is several GB), so everything here streams — nothing is loaded whole.

Usage:
    python prepare_yelp.py stats                      # what cities/categories exist
    python prepare_yelp.py build --city Philadelphia  # build a corpus
    python prepare_yelp.py match                      # do MY 58 shops appear in Yelp?

`build` writes out/selections.json, out/trust.json, out/businesses.json and
out/corpus_stats.json, which is the Table-1-style summary for the write-up.

Design notes:
  * Ratings are binarized, matching TECosRA's preprocessing: a review at or above
    --min-stars counts as "selected", everything else is dropped. The paper used
    >= 3 on a 5-point scale; the default here is 4, because a 3 on Yelp is closer
    to indifference than endorsement. Change it and say which you used.
  * k-core filtering keeps only users and items with at least --min-degree edges,
    also per the paper, so the bipartite graph stays connected and metrics are not
    dominated by users with a single review.
  * Trust edges are Yelp friendships, kept only when BOTH endpoints survive
    filtering. Yelp friendship is mutual, so each pair is emitted in both
    directions: TECosRA's b_ij is directed and should not silently assume symmetry.
"""
import argparse
import json
import math
import sys
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
BUSINESS = "yelp_academic_dataset_business.json"
REVIEW = "yelp_academic_dataset_review.json"
USER = "yelp_academic_dataset_user.json"

# Yelp categories are a single comma-separated string per business. "Coffee & Tea"
# is the one that matters; the others catch roasters and cafes that miss it.
DEFAULT_CATEGORIES = ["Coffee & Tea", "Coffee Roasteries", "Cafes"]

# Business attributes that overlap the Caffe annotation schema. Pulled through so
# the same feature design can be tested on Yelp before the site visits are done.
ATTRS_OF_INTEREST = ["WiFi", "OutdoorSeating", "RestaurantsPriceRange2", "NoiseLevel",
                     "GoodForKids", "DogsAllowed", "BusinessParking", "WheelchairAccessible"]


def stream(path):
    """Yield one parsed object per line, skipping blanks. Fails loudly and early."""
    if not path.exists():
        sys.exit(f"Missing {path.name}. Download the Yelp dataset into {path.parent} first.")
    with path.open(encoding="utf-8") as f:
        for lineno, line in enumerate(f, start=1):
            line = line.strip()
            if not line:
                continue
            try:
                yield json.loads(line)
            except json.JSONDecodeError as e:
                sys.exit(f"{path.name} line {lineno} is not valid JSON ({e}). "
                         "These files are JSON-lines; make sure the download is complete.")


def require_keys(record, keys, filename):
    missing = [k for k in keys if k not in record]
    if missing:
        sys.exit(f"{filename}: expected field(s) {missing} not found. Yelp changes its "
                 f"schema between releases — check the fields in your download and "
                 f"update this script. Got: {sorted(record)[:12]}")


def friends_of(user):
    """Yelp has shipped `friends` as both a list and a comma-separated string."""
    raw = user.get("friends") or []
    if isinstance(raw, str):
        if raw.strip().lower() in ("", "none"):
            return []
        return [f.strip() for f in raw.split(",") if f.strip()]
    return list(raw)


def categories_of(business):
    raw = business.get("categories") or ""
    if isinstance(raw, list):
        return [c.strip() for c in raw]
    return [c.strip() for c in raw.split(",") if c.strip()]


def cmd_stats(args):
    """Look before you filter: which cities have how many coffee shops?"""
    path = HERE / BUSINESS
    cities, cats = Counter(), Counter()
    first = True
    for b in stream(path):
        if first:
            require_keys(b, ["business_id", "name", "city", "categories"], BUSINESS)
            first = False
        these = categories_of(b)
        for c in these:
            cats[c] += 1
        if any(c in these for c in args.categories):
            cities[f"{b.get('city', '?')}, {b.get('state', '?')}"] += 1

    print(f"Coffee businesses by city (categories: {', '.join(args.categories)}):")
    for city, n in cities.most_common(25):
        print(f"  {n:>6}  {city}")
    print(f"\n{sum(cities.values())} coffee businesses across {len(cities)} cities.")
    print("\nMost common categories overall (to check the names above are right):")
    for c, n in cats.most_common(15):
        print(f"  {n:>7}  {c}")


def cmd_build(args):
    out = HERE / "out"
    out.mkdir(exist_ok=True)

    # 1. Businesses: the item set.
    businesses = {}
    for b in stream(HERE / BUSINESS):
        these = categories_of(b)
        if not any(c in these for c in args.categories):
            continue
        if args.city and (b.get("city") or "").lower() != args.city.lower():
            continue
        attrs = b.get("attributes") or {}
        businesses[b["business_id"]] = {
            "item_id": b["business_id"],
            "name": b.get("name"),
            "city": b.get("city"),
            "state": b.get("state"),
            "latitude": b.get("latitude"),
            "longitude": b.get("longitude"),
            "stars": b.get("stars"),
            "review_count": b.get("review_count"),
            "categories": these,
            "attributes": {k: attrs.get(k) for k in ATTRS_OF_INTEREST if k in attrs},
        }
    if not businesses:
        sys.exit(f"No businesses matched. Run `stats` to see available cities, and check "
                 f"--city spelling (you passed {args.city!r}).")
    print(f"{len(businesses)} coffee businesses matched.")

    # 2. Reviews -> binary selections.
    raw_selections = set()
    kept = dropped = 0
    first = True
    for r in stream(HERE / REVIEW):
        if first:
            require_keys(r, ["user_id", "business_id", "stars"], REVIEW)
            first = False
        if r["business_id"] not in businesses:
            continue
        if float(r["stars"]) >= args.min_stars:
            raw_selections.add((r["user_id"], r["business_id"]))
            kept += 1
        else:
            dropped += 1
    print(f"{kept} reviews at >= {args.min_stars} stars kept, {dropped} dropped as negative.")

    # 3. k-core: iterate until every surviving user and item clears --min-degree.
    selections = set(raw_selections)
    while True:
        by_user, by_item = Counter(), Counter()
        for u, i in selections:
            by_user[u] += 1
            by_item[i] += 1
        weak = {(u, i) for u, i in selections
                if by_user[u] < args.min_degree or by_item[i] < args.min_degree}
        if not weak:
            break
        selections -= weak
    users = {u for u, _ in selections}
    items = {i for _, i in selections}
    if not selections:
        sys.exit("k-core filtering emptied the graph. Lower --min-degree or --min-stars, "
                 "or pick a city with more coffee reviews.")
    print(f"After {args.min_degree}-core: {len(users)} users, {len(items)} shops, "
          f"{len(selections)} edges.")

    # 4. Trust edges: friendships where both ends survived.
    trust = []
    first = True
    for u in stream(HERE / USER):
        if first:
            require_keys(u, ["user_id"], USER)
            first = False
        if u["user_id"] not in users:
            continue
        for friend in friends_of(u):
            if friend in users:
                trust.append({"from": u["user_id"], "to": friend})
    print(f"{len(trust)} directed trust edges among those users.")
    if not trust:
        print("  WARNING: no trust edges survived. TECosRA degenerates to CosRA on this\n"
              "  corpus — lambda will have no effect. Try a larger city or a lower\n"
              "  --min-degree so more of each friendship survives filtering.")

    # 5. Write everything, plus the stats table the write-up needs.
    sel = [{"userId": u, "itemId": i} for u, i in sorted(selections)]
    (out / "selections.json").write_text(json.dumps(sel))
    (out / "trust.json").write_text(json.dumps(trust))
    (out / "businesses.json").write_text(
        json.dumps([businesses[i] for i in sorted(items)], indent=2))

    n_u, n_i, n_e = len(users), len(items), len(selections)
    stats = {
        "city": args.city or "all",
        "categories": args.categories,
        "min_stars": args.min_stars,
        "min_degree": args.min_degree,
        "users": n_u,
        "items": n_i,
        "selections": n_e,
        # Sl in the TECosRA paper's Table 1: how full the user-item matrix is.
        "user_item_sparsity": n_e / (n_u * n_i),
        "trust_edges": len(trust),
        "trust_sparsity": len(trust) / (n_u * (n_u - 1)) if n_u > 1 else 0,
        "mean_selections_per_user": n_e / n_u,
        "users_with_trust_edge": len({e["from"] for e in trust}),
    }
    (out / "corpus_stats.json").write_text(json.dumps(stats, indent=2))
    print("\nCorpus summary (this is your Table 1):")
    for k, v in stats.items():
        print(f"  {k:<26}{v:.6g}" if isinstance(v, float) else f"  {k:<26}{v}")
    print(f"\nWrote {out}/selections.json, trust.json, businesses.json, corpus_stats.json")


def haversine_mi(a_lat, a_lng, b_lat, b_lng):
    r = 3958.7613
    d_lat, d_lng = math.radians(b_lat - a_lat), math.radians(b_lng - a_lng)
    h = (math.sin(d_lat / 2) ** 2
         + math.cos(math.radians(a_lat)) * math.cos(math.radians(b_lat)) * math.sin(d_lng / 2) ** 2)
    return 2 * r * math.asin(math.sqrt(h))


def norm_name(s):
    return "".join(ch for ch in (s or "").lower() if ch.isalnum())


def cmd_match(args):
    """
    Do the 58 collected shops exist in Yelp? If they do, the evaluation corpus and
    the deployment catalog are the same shops, and the whole "no users" problem
    goes away for evaluation purposes. Same matching rule as the Phase E ingest:
    coordinates within a threshold, plus a name check.
    """
    snap = Path(args.snapshot)
    if not snap.exists():
        sys.exit(f"{snap} not found. Run the collector first (data/shops/collect_shops.py).")
    mine = json.loads(snap.read_text())["records"]
    print(f"{len(mine)} collected shops to look for.\n")

    candidates = []
    for b in stream(HERE / BUSINESS):
        these = categories_of(b)
        if not any(c in these for c in args.categories):
            continue
        if b.get("latitude") is None or b.get("longitude") is None:
            continue
        candidates.append(b)
    print(f"{len(candidates)} coffee businesses in Yelp to match against.")

    matched, unmatched = [], []
    for rec in mine:
        loc = rec["location"]
        best, best_d = None, None
        for b in candidates:
            d = haversine_mi(loc["latitude"], loc["longitude"], b["latitude"], b["longitude"])
            if d <= args.radius_mi and (best_d is None or d < best_d):
                best, best_d = b, d
        if best is None:
            unmatched.append(rec["name"])
            continue
        a, c = norm_name(rec["name"]), norm_name(best["name"])
        name_ok = a in c or c in a
        matched.append((rec["name"], best["name"], best_d, best.get("review_count"), name_ok))

    print(f"\n{len(matched)} of {len(mine)} shops found in Yelp within {args.radius_mi} mi:\n")
    total_reviews = 0
    for mine_name, yelp_name, dist, reviews, name_ok in sorted(matched, key=lambda m: -(m[3] or 0)):
        flag = "" if name_ok else "   <-- names differ, check by hand"
        total_reviews += reviews or 0
        print(f"  {mine_name[:32]:<34}{yelp_name[:30]:<32}{dist * 5280:>5.0f} ft  "
              f"{reviews or 0:>5} reviews{flag}")
    print(f"\n{total_reviews} Yelp reviews attached to shops in your own catalog.")
    if unmatched:
        print(f"\nNot in Yelp ({len(unmatched)}): {', '.join(unmatched[:15])}"
              f"{' ...' if len(unmatched) > 15 else ''}")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--categories", nargs="*", default=DEFAULT_CATEGORIES)
    sub = ap.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("stats", help="list cities and categories before filtering")
    s.set_defaults(fn=cmd_stats)

    b = sub.add_parser("build", help="build the evaluation corpus")
    b.add_argument("--city", help="restrict to one city (see `stats`)")
    b.add_argument("--min-stars", type=float, default=4.0,
                   help="a review at or above this counts as a selection (default 4)")
    b.add_argument("--min-degree", type=int, default=2,
                   help="k-core threshold for users and items (default 2, as in the paper)")
    b.set_defaults(fn=cmd_build)

    m = sub.add_parser("match", help="check whether the 58 collected shops are in Yelp")
    m.add_argument("--snapshot", default=str(HERE.parent / "shops" / "out" / "google_snapshot.json"))
    m.add_argument("--radius-mi", type=float, default=0.06, help="~100 m, as in Phase E3")
    m.set_defaults(fn=cmd_match)

    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
