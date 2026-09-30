#!/usr/bin/env python3
"""
Offline test for collect_shops.py using FAKE Google responses. No API key, no network, no cost.

  python test_collect_shops.py            # writes to a temp dir
  python test_collect_shops.py some_dir   # keep the output (fake shops!) to look at the viewer

The three shops below are invented test fixtures. They are not real data.
"""
import csv
import json
import os
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import collect_shops as c  # noqa: E402

c.API_KEY = "fake"


def rev(t):
    return {"originalText": {"text": t}}


def comp(z):
    return [{"longText": z, "types": ["postal_code"]}]


DETAILS = {
    "A": {"id": "A", "displayName": {"text": "TEST Cafe A"}, "formattedAddress": "1 Test Blvd, Eagle Rock", "addressComponents": comp("90041"),
          "location": {"latitude": 34.139, "longitude": -118.213}, "types": ["cafe", "food"], "priceLevel": "PRICE_LEVEL_MODERATE",
          "outdoorSeating": True, "allowsDogs": True, "servesCoffee": True, "servesBreakfast": True, "rating": 4.6, "userRatingCount": 339,
          "parkingOptions": {"freeStreetParking": True, "paidParkingLot": False},
          "accessibilityOptions": {"wheelchairAccessibleEntrance": True},
          "regularOpeningHours": {"periods": [{"open": {"day": 5, "hour": 7, "minute": 0}, "close": {"day": 6, "hour": 1, "minute": 0}},
                                              {"open": {"day": 1, "hour": 7, "minute": 30}, "close": {"day": 1, "hour": 18, "minute": 0}}]},
          "reviews": [rev("Great oat milk latte. Free WiFi too!"), rev("Sadly there aren't any outlets, and parking is rough"), rev("Lovely patio, brought my dog")]},
    "B": {"id": "B", "displayName": {"text": "TEST Cafe B"}, "formattedAddress": "2 Test Ave, Highland Park", "addressComponents": comp("90042"),
          "location": {"latitude": 34.112, "longitude": -118.19}, "types": ["coffee_shop", "coffee_roaster"], "servesCoffee": True,
          "servesBreakfast": False, "servesBrunch": False, "servesLunch": False, "servesDinner": False, "servesDessert": False,
          "reviews": [rev("wifi is great here"), rev("There is no wifi, don't come to study")]},
    "C": {"id": "C", "displayName": {"text": "TEST Cafe C (downtown, out of scope)"}, "addressComponents": comp("90012"),
          "location": {"latitude": 34.05, "longitude": -118.24}, "types": ["cafe"], "servesCoffee": True},
    "E": {"id": "E", "displayName": {"text": "TEST Closed E"}, "addressComponents": comp("90041"),
          "location": {"latitude": 34.13, "longitude": -118.2}, "types": ["cafe"], "businessStatus": "CLOSED_PERMANENTLY"},
    "F": {"id": "F", "displayName": {"text": "TEST Silent F"}, "formattedAddress": "3 Test St, Highland Park", "addressComponents": comp("90042"),
          "location": {"latitude": 34.115, "longitude": -118.195}, "types": ["cafe"], "servesCoffee": True},
}
SEARCH = {"places": [{"id": i, "displayName": DETAILS[i]["displayName"], "types": DETAILS[i]["types"]} for i in DETAILS]
          + [{"id": "R", "displayName": {"text": "TEST Steakhouse"}, "types": ["restaurant"]}]}


DETAIL_CALLS = []


def fake_call(session, method, url, mask, body=None, tries=4):
    if method == "POST":
        return SEARCH
    pid = url.rsplit("/", 1)[1]
    DETAIL_CALLS.append(pid)
    return DETAILS[pid]


c.call = fake_call


class Args:
    skip_existing = False


def write_rows(path, fields, rows):
    with open(path, "w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=fields)
        w.writeheader()
        w.writerows(rows)


def main():
    keep = sys.argv[1] if len(sys.argv) > 1 else None
    tmp = None if keep else tempfile.TemporaryDirectory()
    out = Path(keep or tmp.name) / "out"
    a = Args(); a.out = str(out); a.dry_run = False; a.max_details = 80; a.max_pages = 3; a.queries = ["coffee shop"]
    c.cmd_collect(a)

    snap = {r["shop_id"]: r for r in json.load(open(out / "google_snapshot.json"))["records"]}
    assert set(snap) == {"A", "B", "F"}, set(snap)
    A, B, F = snap["A"], snap["B"], snap["F"]
    assert A["amenities"]["wifi"] is True
    assert A["amenities"]["power_outlets"] == "none"                       # "aren't any outlets" is negated
    assert A["menu"]["milk_alternatives"] == ["oat"]
    assert A["menu"]["price_level"] == 2 and A["menu"]["offering"] == "coffee_plus_light_food"
    assert A["quality"] == {"rating": 4.6, "rating_count": 339}
    assert A["access"]["parking_types"] == ["free_street"]
    assert A["hours"]["periods"][0] == {"day": 5, "open": "07:00", "close": "01:00", "close_next_day": True}
    assert A["amenities"]["pet_friendly"] is True and A["amenities"]["outdoor_seating"] is True
    assert A["neighborhood"] == "Eagle Rock" and B["neighborhood"] == "Highland Park"
    assert "latitude" in A["location"] and "distance_to_oxy_m" not in A["location"]
    assert B["amenities"]["wifi"] is None, "conflicting evidence must stay unknown"
    assert B["menu"]["offering"] == "coffee_only" and B["menu"]["roasts_in_house"] is True
    assert B["menu"]["price_level"] is None and B["quality"] == {"rating": None, "rating_count": None}
    assert F["amenities"]["wifi"] is None and F["menu"]["offering"] is None and F["amenities"]["outdoor_seating"] is None
    print("collect checks passed")

    # the readable views exist and contain the shops
    rows = list(csv.DictReader(open(out / "shops_overview.csv", encoding="utf-8-sig")))
    assert {r["name"] for r in rows} == {"TEST Cafe A", "TEST Cafe B", "TEST Silent F"}
    a_row = next(r for r in rows if r["name"] == "TEST Cafe A")
    assert a_row["wifi"] == "yes" and a_row["lat"] == "34.139" and a_row["hours"].startswith("Mon 07:30-18:00")
    assert next(r for r in rows if r["name"] == "TEST Silent F")["wifi"] == ""       # unknown stays blank
    html = (out / "shops_view.html").read_text(encoding="utf-8")
    assert "TEST Cafe A" in html and "__DATA__" not in html
    print("views checks passed")

    # hand annotation: a bad value must be refused, a good one applied
    ann = out / "annotations.csv"
    rows = list(csv.DictReader(open(ann)))
    fields = list(rows[0].keys())
    for r in rows:
        if r["place_id"] == "A":
            r.update(noise_level="2", vibe_tags="quiet_study|cozy", speed_of_service="4", seating_capacity="3",
                     power_outlets="limited", wifi="yes", parking_ease="2", variety="3", visited_on="2026-09-20", specialty_coffee="yes")
        if r["place_id"] == "B":
            r.update(noise_level="9")
    write_rows(ann, fields, rows)
    m = Args(); m.out = str(out); m.schema = str(HERE / "caffe_shop_schema.json")
    try:
        c.cmd_merge(m)
        raise AssertionError("bad annotation was not caught")
    except SystemExit:
        print("merge correctly refused a bad annotation")
    for r in rows:
        if r["place_id"] == "B":
            r.update(noise_level="4", neighborhood_override="Mt. Washington")
    write_rows(ann, fields, rows)
    c.cmd_merge(m)
    shops = {s["shop_id"]: s for s in json.load(open(out / "shops.json"))}
    assert shops["A"]["atmosphere"]["noise_level"] == 2 and shops["A"]["amenities"]["power_outlets"] == "limited"
    assert shops["A"]["provenance"]["amenities.power_outlets"]["source"] == "site_visit"   # human beats keyword guess
    assert shops["A"]["menu"]["specialty_coffee"] is True and shops["A"]["meta"]["site_visited_on"] == "2026-09-20"
    assert shops["B"]["neighborhood"] == "Mt. Washington"
    print("merge checks passed")

    # Third-party enrichment layer: site visit > third party > Google, and a
    # third-party value must NEVER be recorded as a site visit.
    (out / "yelp_enrichment.json").write_text(json.dumps({
        "source": "yelp_fusion_places_api", "confidence": "medium",
        "records": {
            "A": {"fields": {
                # A already has noise_level 4 from the hand annotation above
                "atmosphere.noise_level": {"value": 1, "note": "Yelp NoiseLevel=quiet"},
                # and outdoor_seating from Google
                "amenities.outdoor_seating": {"value": False, "note": "Yelp says no"},
            }},
            "B": {"fields": {
                "amenities.wifi": {"value": True, "note": "Yelp WiFi=free"},
            }},
        },
    }))
    c.cmd_merge(m)
    shops = {s["shop_id"]: s for s in json.load(open(out / "shops.json"))}
    assert shops["A"]["atmosphere"]["noise_level"] == 2, "hand annotation must beat Yelp"
    assert shops["A"]["provenance"]["atmosphere.noise_level"]["source"] == "site_visit"
    assert shops["A"]["amenities"]["outdoor_seating"] is True, "Google must beat Yelp"
    assert shops["B"]["amenities"]["wifi"] is True, "Yelp should fill an unknown"
    prov = shops["B"]["provenance"]["amenities.wifi"]
    assert prov["source"] == "third_party_api" and prov["confidence"] == "medium", prov
    (out / "yelp_enrichment.json").unlink()
    print("enrichment precedence: site visit > third party > Google, provenance honest")

    # A desk-research row must record its real source and must NOT stamp a
    # visit date, as though someone had gone there.
    rows = list(csv.DictReader(open(ann)))
    fields = list(rows[0].keys())
    for r in rows:
        if r["place_id"] == "F":
            r.update(source="crowdsourced_app", price_level="2", visited_on="")
    write_rows(ann, fields, rows)
    c.cmd_merge(m)
    shops = {s["shop_id"]: s for s in json.load(open(out / "shops.json"))}
    assert shops["F"]["provenance"]["menu.price_level"] == {"source": "crowdsourced_app",
                                                           "confidence": "medium"}
    assert not shops["F"]["meta"].get("site_visited_on"), "desk research stamped a visit date"
    print("desk research: honest source, no fake visit date")

    # excluded.csv removes a shop from the catalog entirely, even though its
    # annotation row is still sitting in annotations.csv.
    original = c.EXCLUDED_PATH
    c.EXCLUDED_PATH = out / "excluded_test.csv"
    c.EXCLUDED_PATH.write_text("place_id,name,reason\nB,TEST Cafe B,out of scope\n")
    try:
        c.cmd_merge(m)
        ids = {s["shop_id"] for s in json.load(open(out / "shops.json"))}
        assert "B" not in ids and {"A", "F"} <= ids, ids
    finally:
        c.EXCLUDED_PATH.unlink()
        c.EXCLUDED_PATH = original
    print("excluded.csv drops a shop from the catalog")

    # Desk research (medium) must not overwrite a Google API fact (high). A site
    # visit may — that tie goes to the person who was standing there.
    rows = list(csv.DictReader(open(ann)))
    for r in rows:
        if r["place_id"] == "A":
            r.update(source="crowdsourced_app", outdoor_seating="no")
    write_rows(ann, fields, rows)
    c.cmd_merge(m)
    shops = {s["shop_id"]: s for s in json.load(open(out / "shops.json"))}
    assert shops["A"]["amenities"]["outdoor_seating"] is True, "desk research overwrote Google"
    assert shops["A"]["provenance"]["amenities.outdoor_seating"]["source"] == "google_places"
    for r in rows:
        if r["place_id"] == "A":
            r.update(source="site_visit")
    write_rows(ann, fields, rows)
    c.cmd_merge(m)
    shops = {s["shop_id"]: s for s in json.load(open(out / "shops.json"))}
    assert shops["A"]["amenities"]["outdoor_seating"] is False, "a site visit should beat Google"
    print("precedence by confidence: desk research < Google <= site visit")
    try:
        import jsonschema
        if hasattr(jsonschema, "Draft202012Validator"):
            schema = json.load(open(HERE / "caffe_shop_schema.json"))
            for s in shops.values():
                jsonschema.Draft202012Validator(schema).validate(s)
            print("schema validation checked")
        else:
            print("WARNING: jsonschema is too old (pip install -U jsonschema); schema validation NOT exercised")
    except ImportError:
        print("WARNING: jsonschema not installed (pip install jsonschema); schema validation NOT exercised")

    # re-running collect must never clobber hand work
    c.cmd_collect(a)
    assert next(r for r in csv.DictReader(open(ann)) if r["place_id"] == "A")["noise_level"] == "2"
    print("re-collect preserved annotations")

    # --skip-existing: everything is already in the snapshot, so nothing is re-fetched
    a.skip_existing = True
    DETAIL_CALLS.clear()
    c.cmd_collect(a)
    assert DETAIL_CALLS == [], f"skip-existing still fetched {DETAIL_CALLS}"
    after = {r["shop_id"] for r in json.load(open(out / "google_snapshot.json"))["records"]}
    assert after == {"A", "B", "F"}, after
    assert next(r for r in csv.DictReader(open(ann)) if r["place_id"] == "A")["noise_level"] == "2"
    print("skip-existing made 0 detail calls and kept every shop")

    # a shop missing from the snapshot IS fetched, and the known ones still are not
    snap_path = out / "google_snapshot.json"
    data = json.load(open(snap_path))
    data["records"] = [r for r in data["records"] if r["shop_id"] != "B"]
    snap_path.write_text(json.dumps(data))
    DETAIL_CALLS.clear()
    c.cmd_collect(a)
    assert DETAIL_CALLS == ["B"], DETAIL_CALLS
    after = {r["shop_id"] for r in json.load(open(snap_path))["records"]}
    assert after == {"A", "B", "F"}, after
    print("skip-existing fetched only the one new shop")

    # expanding NEIGHBORHOODS must re-open candidates rejected for being out of area,
    # while genuinely dead ones (closed permanently) stay rejected
    c.NEIGHBORHOODS = dict(c.NEIGHBORHOODS, Downtown={"rect": (34.0, -118.3, 34.1, -118.2), "zips": {"90012"}})
    c.ZIP_TO_HOOD = {z: h for h, cfg in c.NEIGHBORHOODS.items() for z in cfg["zips"]}
    DETAIL_CALLS.clear()
    c.cmd_collect(a)
    assert DETAIL_CALLS == ["C"], DETAIL_CALLS
    after = {r["shop_id"] for r in json.load(open(out / "google_snapshot.json"))["records"]}
    assert after == {"A", "B", "C", "F"}, after
    print("adding a ZIP re-opened the out-of-area shop, left the closed one rejected")
    a.skip_existing = False
    print("ALL TESTS PASSED")
    if tmp:
        tmp.cleanup()


if __name__ == "__main__":
    main()
