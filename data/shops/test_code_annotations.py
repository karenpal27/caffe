#!/usr/bin/env python3
"""
Regression tests for the first-pass coder. No network, no spreadsheet needed.

Most cases here are real notes from the September 2026 research pass that an
earlier version of the rules coded WRONGLY. Each one is pinned so the mistake
cannot come back: a wrong code is a fabricated observation, which is worse
than a blank.

  python test_code_annotations.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import code_annotations as ca  # noqa: E402
import collect_shops as c  # noqa: E402


def coded(field, text):
    """What the coder would put in the CSV: blank if any global screen fires."""
    if ca.screen(text)[0]:
        return ""
    return ca.FIELDS[field][0](text)[0]


# ---- Bugs the audit caught -------------------------------------------------
# Two sources disagreeing is not a "no".
assert coded("wifi", "yes per current Yelp listing, though an older owner Q&A said no wifi "
                     "at this location") == ""
# "Swift" is fast; a slow moment on top of it is mixed, not slow.
assert coded("speed_of_service", "mostly friendly and swift; one review noted an "
                                 "unfriendly/slow moment with a specific barista") == ""
# A slight wait at peak is not slow service.
assert coded("speed_of_service", "generally good, may see a slight wait on busy mornings") == ""
assert coded("speed_of_service", "staff described as welcoming and knowledgeable; can get slow "
                                 "with lines on busy weekends") == ""
# Absence of evidence is not evidence of absence.
assert coded("specialty_coffee", "no indication it serves coffee") == ""
print("audit regressions: fixed and pinned")

# ---- Unknown and hedged text stays blank -----------------------------------
for text in ("not confirmed", "not mentioned in reviews", "no info found", "not available",
             "no wifi amenity tag found - worth confirming in person"):
    assert ca.screen(text)[0] == "blank: unconfirmed", text
for text in ("likely yes given matcha drinks", "yes? serves non-caffenated options",
             "under assumption that it is good because there are no complaints"):
    assert ca.screen(text)[0] == "blank: hedged", text
assert ca.screen("conflicting info - Yelp lists Wi-Fi, owner says no")[0] == \
    "blank: conflicting sources"
print("unknown / hedged / conflicting: blank")

# ---- Field rules that must hold --------------------------------------------
assert coded("price_level", "$$ (drinks can run ~$7+)") == "2"      # "$7" is a price, not a tier
assert coded("price_level", "$") == "1"
assert coded("price_level", "$$-$$$ (entrees mostly $17-24)") == ""  # a range is your call
assert coded("price_level", "mid-range (breakfast burrito $13)") == "2"
assert coded("noise_level", "moderate noise, gets crowded on weekends") == "3"
assert coded("noise_level", "good") == ""                           # quality, not loudness
assert coded("roasts_in_house", "roasts its own coffee (locally roasted)") == "yes"
assert coded("roasts_in_house", "no - beans are roasted by partner roaster Unity Coffee") == "no"
assert coded("outdoor_seating", "no dedicated seating (pop-up stand)") == "no"
assert coded("seating_capacity", "indoor + outdoor") == ""          # says nothing about size
assert coded("seating_capacity", "a few tables inside") == "2"
assert coded("milk_alternatives", "almond milk and soy milk, plus non-dairy creamer") == "almond|soy"
assert coded("milk_alternatives", "dairy-free options offered") == ""   # which milk?
assert coded("dietary_options", "horchata concentrate is not vegan (contains milk)") == ""
assert coded("dietary_options", "gluten-free and vegan options offered") == "gluten_free|vegan"
assert coded("power_outlets", "yes") == "limited"                   # the conservative floor
print("field rules: hold")

# ---- Every code the rules can emit must pass merge's own validators ---------
samples = {
    "price_level": "$$", "noise_level": "moderate noise", "vibe_tags": "cozy, good for studying",
    "speed_of_service": "quick", "seating_capacity": "plenty of seating",
    "seating_types": "couches, communal tables, patio", "power_outlets": "plenty of outlets",
    "wifi": "free wifi", "outdoor_seating": "yes, back patio", "pet_friendly": "yes, dogs allowed",
    "serves_tea": "yes - matcha", "specialty_coffee": "yes", "roasts_in_house": "no",
    "milk_alternatives": "oat and almond", "dietary_options": "vegan options",
    "drink_specialties": "cortado, cold brew, lavender latte", "offering": "pastries and coffee",
    "variety": "great", "parking_ease": "free parking lot",
}
for field, text in samples.items():
    code = coded(field, text)
    assert code, f"{field} produced no code for {text!r}"
    c.ANNOT_MAP[field][2](code)  # raises if merge would reject it
print("every emitted code passes merge validation")

print("ALL CODER TESTS PASSED")
