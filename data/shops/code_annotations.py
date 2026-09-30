#!/usr/bin/env python3
"""
First-pass coding of free-text research notes into the annotation vocabulary.

Input:  a spreadsheet (xlsx or csv) with the annotations.csv columns, where cells
        hold prose ("moderate noise, gets crowded on weekends") instead of codes.
Output: out/coding_review.xlsx   — review sheet: your text | proposed code | why
        out/annotations_coded.csv — drop-in replacement for out/annotations.csv

It never overwrites out/annotations.csv. You review, then copy it in yourself.

The rule that governs everything here: **a guess is worse than a gap.** A cell is
only coded when the text supports the code outright. Anything unconfirmed,
hedged or conflicting is left BLANK in the coded file, and the best reading of it
is offered as a *suggestion* in the review sheet — one click to accept, but
never asserted by default. Blank means unknown, which the schema treats as
honest; a wrong code is a fabricated observation.

The rules below are the codebook. They are also written into the review
workbook's "codebook" sheet, so the thesis methods appendix and the code that
applied them cannot drift apart.

Usage:
  python code_annotations.py ~/Downloads/annotations.xlsx
  python code_annotations.py notes.csv --source owner_website
"""
import argparse
import csv
import datetime
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import collect_shops as c  # noqa: E402  (shared vocabulary and validators)

# ----------------------------------------------------------------------------
# Global screens, applied to every cell before any field rule.
# ----------------------------------------------------------------------------
CONFLICT = re.compile(r"conflicting|mixed (reports|signals?|info)|\bmixed\b", re.I)
UNKNOWN = re.compile(
    r"not (confirmed|mentioned|listed|available|applicable|flagged|explicitly|specified"
    r"|found|directly|stated|sure)|no info|\bunknown\b|\bn/a\b"
    r"|no [\w\s/&-]{0,30}(tags?|mentions?|amenit(y|ies))( tag)? (found|listed)|none found"
    r"|no specific (count|info)"
    # Absence of evidence is not evidence of absence: "no indication it serves
    # coffee" must not become specialty_coffee = no.
    r"|no (indication|evidence|sign|mention|record)s?\b", re.I)
HEDGE = re.compile(r"\blikely\b|assum|\bmaybe\b|possibly|probably|estimated|\?"
                   r"|\bunclear\b|\bmight\b|\bseems?\b|appears to", re.I)


# Coded, but resting on a single reviewer. Kept — one observation is still an
# observation — but flagged, because the schema's provenance gate treats a
# single mention as weak evidence for anything the app says out loud.
SINGLE = re.compile(r"(by|per|from|according to) (a|one) (recent )?review(er)?|one review(er)?"
                    r" (mentioned|noted|said|described)|\bone reviewer\b|per a review", re.I)

# Fields where the coding itself is a judgment call, so every code gets a look.
SUBJECTIVE = {"vibe_tags", "offering", "speed_of_service", "variety"}


def has(text, *words):
    return any(re.search(w, text, re.I) for w in words)


# ----------------------------------------------------------------------------
# Field rules. Each returns (code, note). code == "" means "no confident code".
# ----------------------------------------------------------------------------
def code_price(t):
    runs = re.findall(r"\${1,4}(?!\d)", t)  # "$$" counts; "$8" is a price, not a tier
    if not runs:
        if has(t, r"mid-?range", r"moderately priced"):
            return "2", "mid-range -> 2"
        return "", "no $-tier found"
    levels = sorted({len(r) for r in runs})
    if len(levels) > 1:
        return "", f"range {'-'.join('$' * n for n in levels)}: pick one"
    return str(levels[0]), f"{'$' * levels[0]} -> {levels[0]}"


NOISE_LEVELS = [(5, r"very loud|deafening"), (1, r"\bsilent\b"),
                (2, r"\bquiet|serene|calm|peaceful|hushed"),
                (3, r"moderate|average"),
                (4, r"\bloud|lively|noisy|busy|packed|bustling|crowded|buzzing")]


def code_noise(t):
    if re.fullmatch(r"\s*(good|great|nice|fine|ok(ay)?)\s*", t, re.I):
        return "", "'good' describes quality, not loudness (1 = silent, 5 = very loud)"
    hits = [lvl for lvl, rx in NOISE_LEVELS if re.search(rx, t, re.I)]
    if not hits:
        return "", "no loudness word"
    # Yelp's "moderate noise" is the base reading; "gets busy at peak" is
    # variability on top of it, not a contradiction.
    if 3 in hits:
        return "3", "moderate -> 3" + (" (peak-time caveat noted)" if len(hits) > 1 else "")
    if len(set(hits)) > 1:
        return "", f"several levels described ({sorted(set(hits))})"
    return str(hits[0]), f"-> {hits[0]}"


VIBE_RULES = [
    ("quiet_study", r"stud(y|ying)|laptop|good for (work|studying)|work spot|quiet"),
    ("casual_meeting", r"conversation|conversing|meet(ing)?\b|catch up|casual|with friends"
                       r"|laid-back|relaxed|\bchill\b"),
    ("social_lively", r"lively|social|energetic|buzzing|hangout|board games|groups"),
    ("quick_grab", r"grab[- ]and[- ]go|to-go|takeout focused|kiosk|pop-up|stand\b|quick stop"),
    ("aesthetic", r"aesthetic|minimalis|sleek|stylish|beautiful|photo|instagram|design"
                  r"|\bart\b|trendy|hipster|classy|elegant|moody|chic|greenery|natural light"
                  r"|sunlit|upscale|artisan|\bcute\b"),
    ("cozy", r"cozy|homey|warm|intimate|earthy|comfortable|charming|snug"),
    ("community_hub", r"community|neighborhood (\w+ )?(vibe|spot|staple|feel|hangout|shop|cafe)"
                      r"|regulars|beloved|local (art|staple|favorite)|old-school"),
]


def code_vibe(t):
    tags = [tag for tag, rx in VIBE_RULES if re.search(rx, t, re.I)]
    if not tags:
        return "", "no vibe keyword"
    return "|".join(tags), "keywords: " + ", ".join(tags) + " (subjective — check)"


def code_speed(t):
    fast = has(t, r"\bquick", r"\bfast", r"efficient", r"speedy", r"prompt", r"\bswift",
               r"snappy", r"under \d+ ?min", r"right away", r"quick and easy")
    # A "slight wait" is not slow service; only a real delay counts.
    slow = has(t, r"\bslow", r"long (line|wait)", r"not the quickest", r"over an hour",
               r"\d+\+? ?min(ute)?s? wait", r"takes a while")
    peak = has(t, r"can get", r"on busy", r"at peak", r"busy (morning|weekend|day)",
               r"weekends?", r"slight wait")
    if fast and slow:
        return "", "describes both fast and slow"
    if slow and peak:
        return "", "slow only at peak times — base speed not stated (suggest 3)"
    if fast:
        return "4", "fast -> 4"
    if slow:
        return "2", "slow -> 2"
    if has(t, r"friendly", r"attentive", r"kind", r"nice", r"knowledgeable", r"warm", r"good service"):
        return "", "describes friendliness, not speed"
    return "", "no speed word"


def code_capacity(t):
    if has(t, r"\bnone\b", r"no seating", r"no inside seating", r"kiosk", r"\bstand\b",
           r"standing", r"pop-up", r"essentially none", r"no tables"):
        return "1", "no/standing-only seating -> 1"
    if has(t, r"very large", r"huge", r"massive"):
        return "5", "very large -> 5"
    big = has(t, r"plent", r"\blarge\b", r"lots of", r"roomy", r"spacious", r"groups? of \d",
              r"fairly large", r"ample", r"big\b")
    small = has(t, r"\bfew\b", r"handful", r"\bsmall\b", r"limited", r"couple", r"sparse", r"tiny")
    mid = has(t, r"decent", r"moderate", r"typical", r"average")
    if big and not small:
        return "4", "roomy/large -> 4"
    if small and not big:
        return "2", "a handful of seats -> 2"
    if mid and not (big or small):
        return "3", "typical -> 3"
    if big or small or mid:
        return "", "size described inconsistently"
    return "", "no size word ('good' alone is not a size)"


SEAT_RULES = [("bar", r"\bbar\b|counter seat|bar counter|counter and"),
              ("communal_table", r"communal"),
              ("individual_tables", r"\btables?\b|booths?|2-seater|table seating|picnic"),
              ("couches", r"couch|sofa|lounge|armchair"),
              ("window_counter", r"window"),
              ("patio", r"outdoor|outside|patio|sidewalk|greenhouse|garden|back patio")]


def code_seat_types(t):
    types = [name for name, rx in SEAT_RULES if re.search(rx, t, re.I)]
    if not types:
        return "", "no seating type named"
    note = "types: " + ", ".join(types)
    if has(t, r"indoor") and types == ["patio"]:
        note += " (indoor type not specified)"
    return "|".join(types), note


def code_outlets(t):
    if has(t, r"plent", r"lots of outlets", r"many outlets", r"every (table|seat)"):
        return "plentiful", "plentiful"
    if has(t, r"no outlets", r"no power", r"none available"):
        return "none", "none"
    if has(t, r"\bfew\b", r"limited", r"\bsome\b", r"couple"):
        return "limited", "limited"
    if re.match(r"\s*yes\b", t, re.I):
        return "limited", "'yes' without a count -> limited, the conservative floor"
    return "", "no outlet quantity"


def code_wifi(t):
    no = has(t, r"\bno wi-?fi\b(?! (amenity|tag))", r"there is no wi-?fi", r"said no wi-?fi",
             r"says no wi-?fi", r"doesn'?t have wi-?fi", r"wi-?fi: no")
    yes = has(t, r"free wi-?fi", r"wi-?fi (listed|confirmed|available)", r"has wi-?fi",
              r"wi-?fi (is )?(listed|available|confirmed)", r"^\s*yes\b")
    # "Yes per Yelp, but the owner said no" is two sources disagreeing, not a no.
    if yes and no:
        return "", "one source says yes, another says no — confirm in person"
    if no:
        return "no", "explicit no wifi"
    if yes:
        return "yes", "wifi present"
    return "", "no clear wifi statement"


def code_bool(yes_cues, no_cues=()):
    def f(t):
        no = re.match(r"\s*no\b", t, re.I) or has(t, *no_cues)
        yes = re.match(r"\s*yes\b", t, re.I) or has(t, *yes_cues)
        if yes and no:
            return "", "both yes and no in the text"
        if no:
            return "no", "starts with no / explicit negative"
        if yes:
            return "yes", "starts with yes / explicit positive"
        return "", "no clear yes or no"
    return f


def code_specialty(t):
    if re.match(r"\s*no\b", t, re.I):
        return "no", "starts with no"
    if re.match(r"\s*yes\b", t, re.I) or has(t, r"third[- ]wave", r"specialty program",
                                              r"single[- ]origin", r"specialty roaster"):
        return "yes", "specialty signal"
    return "", "nuanced — your judgment"


def code_roasts(t):
    if re.match(r"\s*no\b", t, re.I) or has(t, r"sourced from", r"partner roaster",
                                             r"(carry|curate)s? beans", r"outside roasters",
                                             r"not on site", r"rather than roasting"):
        return "no", "beans sourced elsewhere"
    if re.match(r"\s*yes\b", t, re.I) or has(t, r"roasts? (on site|in[- ]house)", r"in-house roast",
                                              r"roasts? (its|their) own"):
        return "yes", "roasts on site"
    return "", "no roasting statement"


MILKS = {"oat": r"\boat", "almond": r"almond", "soy": r"\bsoy", "coconut": r"coconut",
         "macadamia": r"macadamia", "lactose_free": r"lactose"}


def negated(t, rx):
    return re.search(r"\b(no|not|without)\s+(\w+\s+){0,2}(" + rx.strip(r"\b") + ")", t, re.I)


def code_milk(t):
    got = [m for m, rx in MILKS.items() if re.search(rx, t, re.I) and not negated(t, rx)]
    if got:
        return "|".join(got), "named: " + ", ".join(got)
    if has(t, r"^\s*yes\b", r"dairy-free", r"alt(ernative)? milks? available", r"non-dairy"):
        return "", "alt milk offered but not which one"
    return "", "no milk named"


DIETS = {"gluten_free": r"gluten", "vegan": r"\bvegan", "vegetarian": r"vegetarian|veggie"}


def code_diet(t):
    got = [d for d, rx in DIETS.items() if re.search(rx, t, re.I) and not negated(t, rx)]
    if got:
        return "|".join(sorted(got)), "named: " + ", ".join(sorted(got))
    return "", "no dietary option named"


DRINKS = [("espresso", r"espresso|cortado|americano|con panna|macchiato|ristretto"),
          ("pour_over", r"pour[- ]over|chemex|v60|filter coffee|drip bar"),
          ("cold_brew", r"cold brew"),
          ("matcha", r"matcha"),
          ("tea", r"\btea\b|chai|hojicha|london fog|milk tea|boba"),
          ("seasonal_specialty", r"seasonal"),
          ("flavored_lattes", r"(lavender|rose|horchata|vanilla|banana|sesame|mocha|hazel|honey"
                              r"|caramel|turmeric|syrup|agave|miel|pistachio|ube)\w*\s+\w*\s*latte"
                              r"|latte \((signature|fan)")]


def code_drinks(t):
    if re.fullmatch(r"\s*none\s*", t, re.I):
        return "", "'none' — the CSV has no way to write an empty list; leave blank"
    got = [d for d, rx in DRINKS if re.search(rx, t, re.I)]
    if not got:
        return "", "no drink category matched"
    return "|".join(got), "matched: " + ", ".join(got)


def code_offering(t):
    if has(t, r"full menu", r"breakfast", r"\blunch", r"dinner", r"entr[eé]es", r"restaurant",
           r"diner", r"brunch", r"burrito", r"chilaquiles", r"loco moco", r"deli"):
        return "coffee_plus_full_menu", "meals -> full menu"
    if has(t, r"sandwich", r"bagel", r"toast", r"light food", r"salad", r"snacks", r"empanada"):
        return "coffee_plus_light_food", "light food"
    if has(t, r"pastr", r"bakery", r"donut", r"croissant", r"baked goods", r"churro", r"concha",
           r"\bcake", r"dessert", r"muffin", r"pan dulce"):
        return "coffee_plus_pastries", "pastries/bakery"
    if has(t, r"boba", r"milk tea", r"bubble tea", r"tea-only", r"tea house"):
        return "", "tea shop — the offering values are coffee-centric; your call"
    if has(t, r"coffee only", r"just coffee", r"coffee bar", r"coffee counter"):
        return "coffee_only", "coffee only"
    return "", "offering unclear"


def code_variety(t):
    pos = has(t, r"excellent", r"\bgreat\b", r"extensive", r"\bwide\b", r"huge", r"lots of")
    mid = has(t, r"decent", r"solid", r"\bgood\b", r"moderate", r"average")
    neg = has(t, r"limited", r"\bsimple\b", r"basic", r"\bfew\b", r"narrow")
    if sum([pos, mid, neg]) > 1:
        return "", "mixed (e.g. great pastries, limited coffee)"
    if pos:
        return "4", "great/extensive -> 4"
    if mid:
        return "3", "decent/solid -> 3"
    if neg:
        return "2", "limited -> 2"
    return "", "a list of items is not a rating"


def code_parking(t):
    easy = has(t, r"\beasy", r"plenty", r"plentiful", r"ample", r"free (parking|lot)",
               r"private lot", r"validated", r"parking lot", r"lot parking", r"\blot\b")
    hard = has(t, r"difficult", r"awful", r"challenge", r"blocks away", r"\bhard\b",
               r"nightmare", r"scarce")
    mid = has(t, r"limited", r"metered", r"street parking", r"residential")
    if hard and not easy:
        return "2", "hard -> 2"
    if easy and not (hard or mid):
        return "4", "easy/lot -> 4"
    if mid and not (easy or hard):
        return "3", "limited/metered/street -> 3"
    if easy or hard or mid:
        return "", "mixed (e.g. lot in back, limited street out front)"
    return "", "no parking-ease word"


FIELDS = {
    "price_level": (code_price, "Count the $ tier. $=1, $$=2, $$$=3, $$$$=4. A price like '$8' "
                    "is not a tier. A range ($$-$$$) is left blank to decide."),
    "noise_level": (code_noise, "1 silent, 2 quiet/serene/calm, 3 moderate/average, 4 loud/lively/"
                    "busy/packed, 5 very loud. 'Moderate' wins over peak-time busyness. "
                    "'Good' is not a loudness."),
    "vibe_tags": (code_vibe, "Keyword match to the seven tags. Always flagged: vibe is the most "
                  "subjective field."),
    "speed_of_service": (code_speed, "Fast/quick/efficient -> 4, slow/long lines -> 2. "
                         "Friendliness is not speed."),
    "seating_capacity": (code_capacity, "1 standing/none, 2 a handful, 3 typical, 4 roomy/large, "
                         "5 very large. 'Good' is not a size."),
    "seating_types": (code_seat_types, "Named types only. 'Indoor seating' names no type."),
    "power_outlets": (code_outlets, "plentiful / limited / none. A bare 'yes' is coded limited, "
                      "the conservative floor."),
    "wifi": (code_wifi, "yes if wifi is listed or confirmed, no only if explicitly absent. "
             "An absent tag is not 'no'."),
    "outdoor_seating": (code_bool([r"patio", r"outdoor", r"sidewalk", r"outside", r"out front"],
                                  [r"no dedicated seating", r"no outdoor"]),
                        "yes if outdoor seating is described; no only if explicitly absent."),
    "pet_friendly": (code_bool([r"dogs? (allowed|friendly|park)", r"dog-friendly", r"pet-friendly"],
                               [r"no dogs", r"dogs not allowed"]),
                     "yes if dogs are allowed; no only if explicitly not."),
    "serves_tea": (code_bool([r"\btea\b", r"chai", r"matcha", r"hojicha", r"boba", r"london fog"]),
                   "yes if any tea (incl. matcha, chai, boba) is on offer."),
    "specialty_coffee": (code_specialty, "yes for third-wave/specialty signals, no if the text "
                         "says no. Nuanced prose is left to you."),
    "roasts_in_house": (code_roasts, "no if beans are sourced from another roaster; yes only if "
                        "roasted on site."),
    "milk_alternatives": (code_milk, "Only named milks. 'Alt milks available' without naming "
                          "one is left blank."),
    "dietary_options": (code_diet, "Named options only; 'not vegan' is a negation, not a vegan tag."),
    "drink_specialties": (code_drinks, "Map named drinks to the eight categories."),
    "offering": (code_offering, "Meals -> full menu; sandwiches/bagels -> light food; "
                 "pastries/bakery -> pastries."),
    "variety": (code_variety, "great/extensive 4, decent/solid 3, limited 2. A list of items is "
                "not a rating; mixed statements are left blank."),
    "parking_ease": (code_parking, "easy/lot 4, limited/metered/street 3, hard 2. Mixed "
                     "statements are left blank."),
}


def screen(text):
    """Global screens: returns (flag, note) if the whole cell must stay blank."""
    if CONFLICT.search(text):
        return "blank: conflicting sources", "sources disagree — confirm in person"
    if UNKNOWN.search(text):
        return "blank: unconfirmed", "text says it is not confirmed / not found"
    if HEDGE.search(text):
        return "blank: hedged", "hedged ('likely', 'assume', '?') — a guess is not an observation"
    return None, None


def cell_text(v):
    if v is None:
        return ""
    if isinstance(v, bool):
        return "yes" if v else "no"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    if isinstance(v, (datetime.date, datetime.datetime)):
        return v.strftime("%Y-%m-%d")
    return str(v).strip()


def load_rows(path):
    if path.suffix.lower() in (".xlsx", ".xlsm"):
        import openpyxl
        ws = openpyxl.load_workbook(path, data_only=True).worksheets[0]
        rows = list(ws.iter_rows(values_only=True))
        header = [cell_text(h) for h in rows[0]]
        return [{h: cell_text(v) for h, v in zip(header, r)}
                for r in rows[1:] if any(v not in (None, "") for v in r)]
    with path.open(newline="", encoding="utf-8-sig") as f:
        return [{k: (v or "").strip() for k, v in row.items()} for row in csv.DictReader(f)]


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", help="the spreadsheet of prose notes (xlsx or csv)")
    ap.add_argument("--source", default="crowdsourced_app", choices=sorted(c.ANNOT_SOURCES),
                    help="provenance for every coded row (default crowdsourced_app: desk "
                         "research from listings and reviews). Use site_visit only for "
                         "things you observed in person.")
    ap.add_argument("--out", default=str(HERE / "out"))
    args = ap.parse_args()

    src = Path(args.input).expanduser()
    if not src.exists():
        sys.exit(f"{src} not found.")
    rows = load_rows(src)
    excluded = c.load_excluded()
    snap = {r["shop_id"] for r in json.loads((Path(args.out) / "google_snapshot.json")
                                             .read_text())["records"]}

    review, coded_rows = [], []
    stats = {"coded": 0, "suggested": 0, "blank": 0}
    for row in rows:
        pid = row.get("place_id", "")
        if pid in excluded:
            continue
        if pid not in snap:
            print(f"  skipping {row.get('name')!r}: place_id not in the snapshot")
            continue
        out_row = {col: "" for col in c.ANNOT_COLS}
        for keep in ("place_id", "name", "neighborhood", "review_hints", "neighborhood_override",
                     "visited_on", "notes"):
            out_row[keep] = row.get(keep, "")
        any_code = False
        for field, (coder, _rule) in FIELDS.items():
            text = row.get(field, "")
            if not text:
                continue
            flag, note = screen(text)
            suggestion = ""
            if flag:
                code = ""
                suggestion, why = coder(text)
                note = f"{note}" + (f"; reading: {why}" if suggestion else "")
            else:
                code, note = coder(text)
                if not code:
                    flag = "blank: no confident code"
                elif field in SUBJECTIVE:
                    flag = "coded — check"
                elif SINGLE.search(text):
                    flag = "coded — one review"
                else:
                    flag = "coded"
            if code:
                c.ANNOT_MAP[field][2](code)  # must pass the same validator merge uses
                out_row[field] = code
                any_code = True
                stats["coded"] += 1
            elif suggestion:
                stats["suggested"] += 1
            else:
                stats["blank"] += 1
            review.append({"place_id": pid, "shop": row.get("name", ""), "field": field,
                           "your_text": text, "proposed_code": code, "suggestion": suggestion,
                           "flag": flag, "why": note})
        if any_code:
            out_row["source"] = args.source
        coded_rows.append(out_row)

    out = Path(args.out)
    csv_path = out / "annotations_coded.csv"
    with csv_path.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=c.ANNOT_COLS)
        w.writeheader()
        w.writerows(coded_rows)

    write_workbook(out / "coding_review.xlsx", review, coded_rows, stats, args.source)

    total = sum(stats.values())
    print(f"{len(coded_rows)} shops, {total} filled cells:")
    print(f"  {stats['coded']:>4} coded with confidence")
    print(f"  {stats['suggested']:>4} left blank, with a suggestion to accept or reject")
    print(f"  {stats['blank']:>4} left blank (nothing codable)")
    print(f"\nWrote {out / 'coding_review.xlsx'} and {csv_path}.")
    print("annotations.csv was NOT touched. Review first, then copy annotations_coded.csv over it.")


def write_workbook(path, review, coded_rows, stats, source):
    import openpyxl
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = openpyxl.Workbook()
    fills = {"coded": "E8F5E9", "coded — check": "FFF8E1", "coded — one review": "E3F2FD",
             "blank: conflicting sources": "FFEBEE", "blank: unconfirmed": "F5F5F5",
             "blank: hedged": "FFF3E0", "blank: no confident code": "EEEEEE"}
    order = {"blank: conflicting sources": 0, "blank: hedged": 1, "coded — check": 2,
             "coded — one review": 3, "blank: no confident code": 4, "blank: unconfirmed": 5,
             "coded": 6}

    ws = wb.active
    ws.title = "summary"
    lines = [("Caffe annotation coding — first pass", ""),
             ("Generated", datetime.date.today().isoformat()),
             ("Source recorded for coded rows", source),
             ("", ""),
             ("Coded with confidence", stats["coded"]),
             ("Blank, with a suggestion", stats["suggested"]),
             ("Blank, nothing codable", stats["blank"]),
             ("", ""),
             ("How to review", "Open 'review'. Sort or filter by flag. For any row you "
                               "agree with, copy the suggestion into the 'coded' sheet. "
                               "Correct anything wrong. Blank is always allowed."),
             ("Rule", "A guess is worse than a gap: nothing uncertain is coded by default.")]
    for r in lines:
        ws.append(list(r))
    ws["A1"].font = Font(bold=True, size=13)
    ws.column_dimensions["A"].width = 34
    ws.column_dimensions["B"].width = 90

    rv = wb.create_sheet("review")
    cols = ["shop", "field", "your_text", "proposed_code", "suggestion", "flag", "why", "place_id"]
    rv.append(cols)
    for item in sorted(review, key=lambda r: (order.get(r["flag"], 9), r["shop"], r["field"])):
        rv.append([item[k] for k in cols])
        fill = fills.get(item["flag"])
        if fill:
            for cell in rv[rv.max_row]:
                cell.fill = PatternFill("solid", start_color=fill)
    for cell in rv[1]:
        cell.font = Font(bold=True)
    for col, width in zip("ABCDEFGH", (30, 18, 60, 22, 22, 26, 50, 30)):
        rv.column_dimensions[col].width = width
    for row in rv.iter_rows(min_row=2):
        row[2].alignment = Alignment(wrap_text=True, vertical="top")
        row[6].alignment = Alignment(wrap_text=True, vertical="top")
    rv.freeze_panes = "A2"
    rv.auto_filter.ref = rv.dimensions

    cd = wb.create_sheet("coded")
    cd.append(c.ANNOT_COLS)
    for r in coded_rows:
        cd.append([r.get(k, "") for k in c.ANNOT_COLS])
    for cell in cd[1]:
        cell.font = Font(bold=True)
    cd.freeze_panes = "C2"

    cb = wb.create_sheet("codebook")
    cb.append(["field", "allowed values", "coding rule"])
    allowed = {"price_level": "1-4", "noise_level": "1-5", "speed_of_service": "1-5",
               "seating_capacity": "1-5", "variety": "1-5", "parking_ease": "1-5",
               "vibe_tags": " | ".join(c.VIBE_TAGS), "seating_types": " | ".join(c.SEATING_TYPES),
               "power_outlets": " | ".join(c.OUTLETS), "milk_alternatives": " | ".join(c.MILK),
               "dietary_options": " | ".join(c.DIETARY), "drink_specialties": " | ".join(c.SPECIALTIES),
               "offering": " | ".join(c.OFFERING)}
    for field, (_coder, rule) in FIELDS.items():
        cb.append([field, allowed.get(field, "yes | no"), rule])
    cb.append([])
    cb.append(["global", "", "Before any field rule: text that is conflicting, unconfirmed "
                             "('not confirmed', 'not mentioned', 'no info') or hedged ('likely', "
                             "'assume', '?') is left blank. The field rule's reading is shown as "
                             "a suggestion only."])
    for cell in cb[1]:
        cell.font = Font(bold=True)
    cb.column_dimensions["A"].width = 20
    cb.column_dimensions["B"].width = 50
    cb.column_dimensions["C"].width = 90
    for row in cb.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(wrap_text=True, vertical="top")

    wb.save(path)


if __name__ == "__main__":
    main()
