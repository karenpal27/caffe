#!/usr/bin/env python3
"""
generate_users.py -- synthetic ("mock") user profiles for the Caffe simulation study.

Caffe has no real users yet, so the trust-dynamics evaluation is a SIMULATION:
synthetic users + the real coffee-shop catalog. This script builds the users
ONLY. It never reads shop records and never creates interactions (visits,
ratings, check-ins); that is a later, separate step.

Each profile has three layers:
  1. onboarding   -- what the user TELLS the app (exact enums the app stores;
                     camelCase keys matching server/src/recommender/types.ts).
  2. hidden_taste -- what the user ACTUALLY wants, over the shop schema's
                     attribute vocabulary (data/shops/caffe_shop_schema.json).
                     The recommender never sees this. It includes factors the
                     onboarding does not ask about (noise, parking, speed,
                     pets, vibe), so evaluation is not circular.
  3. behavior + trust -- parameters for the later interaction simulation.

Onboarding is generated as a NOISY REPORT of hidden_taste (rates in
persona_config.json -> reporting_noise).

Every number comes from persona_config.json, where each block has a "source".

Usage:
    python3 generate_users.py --n 200 --seed 42 --config persona_config.json --out out/

Determinism: user i is drawn from its own random.Random seeded with
"<seed>:<i>" (string seeds are hashed with SHA-512 by the stdlib, so this is
stable across runs and machines). Same seed + same config -> byte-identical
files, and mu_001 is the same person whether you generate 200 or 2000 users.
Standard library only.
"""

import argparse
import csv
import hashlib
import json
import math
import os
import random
import statistics
from collections import Counter

SCHEMA_VERSION = "2.0"

# ---------------------------------------------------------------------------
# Allowed values. Onboarding enums mirror the app exactly
# (server/src/db/migrations user_preferences CHECK constraints).
# ---------------------------------------------------------------------------
# Onboarding v2 (Oct 2026): matcha and tea are separate, non-caffeinated added,
# cold brew dropped; roast, syrup, milk, hot/iced and strength are no longer asked.
BREW_PREFS = ("espresso", "pour_over_filter", "milk_based", "matcha", "tea", "non_caffeinated")
PRIMARY_USES = ("focus_work", "social", "quick_grab")
PRICE_TIERS = ("$", "$$", "$$$")
DIETARY = ("oat", "almond", "soy", "decaf")
NOISE_PREFS = ("quiet", "some_buzz", "lively", "any")
WORK_NEEDS = ("none", "wifi", "wifi_outlets")
FOOD_PREFS = ("coffee_only", "pastries", "meal", "any")
SWEETNESS = ("not_sweet", "a_little", "sweet")

# The hidden "favorite drink" an archetype draws (persona_config true_brew_weights).
# It sets which drink specialties a person loves; the stated v2 brewPref is then
# the v2 option they like most. Cold-brew lovers therefore state their next favorite.
HIDDEN_BREWS = ("espresso", "pour_over_filter", "milk_based", "matcha_tea", "cold_brew")

SEGMENTS = ("oxy_student", "local_resident")
NEIGHBORHOODS = ("Eagle Rock", "Highland Park", "Glassell Park", "Pasadena")
TRANSPORTS = ("walk", "drive", "bike", "transit")

# Shop-schema vocabularies (data/shops/caffe_shop_schema.json).
VIBE_TAGS = ("quiet_study", "casual_meeting", "social_lively", "quick_grab",
             "aesthetic", "cozy", "community_hub")
DRINK_SPECIALTIES = ("espresso", "pour_over", "cold_brew", "iced_drinks",
                     "matcha", "tea", "seasonal_specialty", "flavored_lattes", "non_caffeinated")

# Definitional bridge between the app's brew_pref enum (v2) and the shop schema's
# drink_specialties. A user's "true" brew_pref is the brew whose specialties
# they like most. iced_drinks is deliberately absent: an iced latte is still
# milk_based. cold_brew has no v2 option, so it never decides the stated answer.
BREW_TO_SPECIALTIES = {
    "espresso": ("espresso",),
    "pour_over_filter": ("pour_over",),
    "milk_based": ("flavored_lattes", "seasonal_specialty"),
    "matcha": ("matcha",),
    "tea": ("tea",),
    "non_caffeinated": ("non_caffeinated",),
}
# Which specialties the hidden favorite drink makes a person love.
HIDDEN_BREW_SPECIALTIES = {
    "espresso": ("espresso",),
    "pour_over_filter": ("pour_over",),
    "milk_based": ("flavored_lattes", "seasonal_specialty"),
    "matcha_tea": ("matcha", "tea"),
    "cold_brew": ("cold_brew",),
}


# ---------------------------------------------------------------------------
# Config loading and validation
# ---------------------------------------------------------------------------
def _is_numeric(v):
    if isinstance(v, bool):
        return False
    if isinstance(v, (int, float)):
        return True
    return isinstance(v, list) and len(v) > 0 and all(_is_numeric(x) for x in v)


def unsourced_blocks(node, path="$", inherited=False):
    """Return config paths that hold numbers without a traceable 'source'.

    Rule: a dict that directly contains numbers needs its own "source", unless
    it is a pure number map (e.g. a weights table) sitting under a sourced
    parent. Pure containers (no numbers of their own) pass the parent's
    sourced-ness down to their children.
    """
    if not isinstance(node, dict):
        return []
    sourced = "source" in node
    values = list(node.values())
    has_num = any(_is_numeric(v) for v in values)
    pure_map = bool(values) and all(_is_numeric(v) for v in values)
    bad = []
    if has_num and not sourced and not (pure_map and inherited):
        bad.append(path)
    child_inherited = sourced or (inherited and not has_num)
    for k, v in node.items():
        bad += unsourced_blocks(v, "%s.%s" % (path, k), child_inherited)
    return bad


def _weight_tables(node, path="$"):
    """Yield (path, dict) for every key named 'weights' or '*_weights'."""
    if isinstance(node, dict):
        for k, v in node.items():
            p = "%s.%s" % (path, k)
            if (k == "weights" or k.endswith("_weights")) and isinstance(v, dict):
                yield p, v
            yield from _weight_tables(v, p)


def assumption_paths(node, path="$"):
    """Config paths whose source says 'assumption' (listed in output meta)."""
    out = []
    if isinstance(node, dict):
        if "assumption" in str(node.get("source", "")).lower():
            out.append(path)
        for k, v in node.items():
            if k == "sources" and isinstance(v, dict):  # per-parameter sources
                out += ["%s.%s" % (path, p) for p, s in v.items() if "assumption" in s.lower()]
            else:
                out += assumption_paths(v, "%s.%s" % (path, k))
    return out


def validate_config(cfg):
    """Fail loudly rather than silently generate from a broken config."""
    bad = unsourced_blocks(cfg)
    if bad:
        raise ValueError("config blocks without a 'source': %s" % bad)
    for path, table in _weight_tables(cfg):
        total = sum(table.values())
        if abs(total - 1.0) > 1e-6:
            raise ValueError("%s sums to %.4f, expected 1" % (path, total))
    td = cfg["taste_defaults"]
    missing = (set(td["means"]) | set(td["vibe_means"])) - set(td["sources"])
    if missing:
        raise ValueError("taste_defaults.sources missing: %s" % sorted(missing))
    if set(td["vibe_means"]) != set(VIBE_TAGS):
        raise ValueError("vibe_means must cover exactly the shop schema vibe_tags")
    for seg in SEGMENTS:
        sp = cfg["segment_params"][seg]
        for a in sp["archetypes"]["weights"]:
            if a not in cfg["archetypes"]:
                raise ValueError("unknown archetype %r in %s" % (a, seg))
        if set(sp["neighborhood"]["weights"]) - set(NEIGHBORHOODS):
            raise ValueError("unknown neighborhood in %s" % seg)
    for name, arch in cfg["archetypes"].items():
        if set(arch["true_brew_weights"]) != set(HIDDEN_BREWS):
            raise ValueError("%s.true_brew_weights must cover every hidden brew" % name)
        if set(arch["price_weights"]) != set(PRICE_TIERS):
            raise ValueError("%s.price_weights must cover every price tier" % name)


def load_config(path):
    with open(path, "rb") as f:
        raw = f.read()
    cfg = json.loads(raw.decode("utf-8"))
    validate_config(cfg)
    return cfg, hashlib.sha256(raw).hexdigest()


# ---------------------------------------------------------------------------
# Small sampling helpers (all take an explicit rng; never the global one)
# ---------------------------------------------------------------------------
def clamp(x, lo, hi):
    return max(lo, min(hi, x))


def r3(x):
    return round(x, 3)


def weighted_choice(rng, weights):
    keys = list(weights)
    return rng.choices(keys, weights=[weights[k] for k in keys], k=1)[0]


def dirichlet(rng, alphas):
    draws = {k: rng.gammavariate(a, 1.0) for k, a in alphas.items()}
    total = sum(draws.values())
    return {k: v / total for k, v in draws.items()}


def unit_gauss(rng, mu, sd):
    """Normal draw clipped to [0, 1] -- used for all 0-1 importance weights."""
    return clamp(rng.gauss(mu, sd), 0.0, 1.0)


def round_half_mile(x):
    return max(0.5, round(x * 2) / 2)


def second_best(scores):
    """Key with the second-highest score (ties broken by key order)."""
    return sorted(scores, key=lambda k: -scores[k])[1]


# ---------------------------------------------------------------------------
# Layer 0: who and where
# ---------------------------------------------------------------------------
def sample_home(rng, cfg, seg_cfg):
    geo = cfg["geography"]
    hood = weighted_choice(rng, seg_cfg["neighborhood"]["weights"])
    lo_lat, lo_lng, hi_lat, hi_lng = geo["rectangles"][hood]
    near = False
    nc = seg_cfg.get("near_campus")
    if nc and hood == "Eagle Rock" and rng.random() < nc["share_of_eagle_rock"]:
        # On/next to campus: normal around the anchor, rejected into the rectangle.
        near = True
        a = geo["campus_anchor"]
        lat, lng = a["lat"], a["lng"]
        for _ in range(100):
            y, x = rng.gauss(a["lat"], nc["sd_deg"]), rng.gauss(a["lng"], nc["sd_deg"])
            if lo_lat <= y <= hi_lat and lo_lng <= x <= hi_lng:
                lat, lng = y, x
                break
    else:
        lat, lng = rng.uniform(lo_lat, hi_lat), rng.uniform(lo_lng, hi_lng)
    # Rectangle bounds have 3 decimals, so rounding cannot leave the rectangle.
    return {"lat": r3(lat), "lng": r3(lng), "neighborhood": hood, "near_campus": near}


# ---------------------------------------------------------------------------
# Layer 2: hidden taste (the truth the recommender never sees)
# ---------------------------------------------------------------------------
def sample_hidden_taste(rng, cfg, arch, transport, has_dog):
    td, corr = cfg["taste_defaults"], cfg["correlations"]

    # What occasions this person really uses cafes for (sums to 1).
    occasion = dirichlet(rng, arch["occasion_alpha"])

    # Archetype shifts the population means...
    means = dict(td["means"])
    means.update(arch.get("taste_overrides", {}))
    # ...then correlations shift them again, per person.
    focus_dev = occasion["focus_work"] - 1.0 / 3
    quick_dev = occasion["quick_grab"] - 1.0 / 3
    means["wifi_importance"] += corr["focus_to_wifi_outlets_coef"] * focus_dev
    means["outlets_importance"] += corr["focus_to_wifi_outlets_coef"] * focus_dev
    means["speed_weight"] += corr["quick_to_speed_coef"] * quick_dev
    means["parking_weight"] += corr["parking_shift_by_transport"][transport]
    means["pet_friendly_importance"] = (corr["pet_importance_if_dog"] if has_dog
                                        else corr["pet_importance_if_no_dog"])

    noise_ideal = r3(clamp(rng.gauss(means.pop("noise_ideal"), td["noise_ideal_sd"]), 1.0, 5.0))
    weights = {k: r3(unit_gauss(rng, mu, td["sd"])) for k, mu in means.items()}

    vibe_means = dict(td["vibe_means"])
    vibe_means.update(arch.get("vibe_overrides", {}))
    vibe = {t: r3(unit_gauss(rng, vibe_means[t], td["sd"])) for t in VIBE_TAGS}

    # Dietary needs come first: a decaf need makes non-caffeinated drinks a favorite.
    dietary = [x for x in DIETARY if rng.random() < cfg["dietary"]["p"][x]]

    # Drinks: pick the hidden favorite, give its specialties a high affinity.
    da = cfg["drink_affinity"]
    hidden_brew = weighted_choice(rng, arch["true_brew_weights"])
    is_iced = rng.random() < cfg["temperature"]["p_iced"]
    drink = {}
    for s in DRINK_SPECIALTIES:
        if s == "iced_drinks":
            lo, hi = da["iced_if_iced"] if is_iced else da["iced_if_hot"]
        elif s == "non_caffeinated":
            lo, hi = da["non_caffeinated_if_decaf"] if "decaf" in dietary else da["non_caffeinated_background"]
        elif s in HIDDEN_BREW_SPECIALTIES[hidden_brew]:
            lo, hi = da["primary"]
        else:
            lo, hi = da["background"]
        drink[s] = r3(rng.uniform(lo, hi))
    brew_scores = {b: max(drink[s] for s in BREW_TO_SPECIALTIES[b]) for b in BREW_PREFS}
    true_brew = max(BREW_PREFS, key=lambda b: (brew_scores[b], -BREW_PREFS.index(b)))

    # Price: the highest tier they'd happily pay, plus how much price matters.
    true_price = weighted_choice(rng, arch["price_weights"])

    # Distance: comfortable radius depends on transport; quick-grab users go less far.
    d = cfg["distance"]["by_transport"][transport]
    comfortable = rng.triangular(d["min"], d["max"], d["mode"])
    if max(occasion, key=occasion.get) == "quick_grab":
        comfortable *= cfg["distance"]["quick_grab_multiplier"]
    comfortable = r3(clamp(comfortable, 0.25, cfg["distance"]["app_default_mi"]))

    ob = cfg["onboarding_v2"]
    wifi_high = max(weights["wifi_importance"], weights["outlets_importance"]) \
        >= cfg["reporting_noise"]["wifi_high_threshold"]
    work_need = ("none" if not wifi_high
                 else "wifi_outlets" if weights["outlets_importance"] >= ob["outlets_high_threshold"] else "wifi")

    # Noise: people who barely care say "don't mind"; the rest name their ideal level.
    if weights["noise_weight"] < ob["noise_any_below_weight"]:
        noise_pref = "any"
    else:
        quiet_max, buzz_max = ob["noise_ideal_cuts"]
        noise_pref = "quiet" if noise_ideal <= quiet_max else "some_buzz" if noise_ideal <= buzz_max else "lively"

    # Food: drawn by the person's main occasion (a social visit is more often a meal).
    primary_use = max(occasion, key=occasion.get)
    food_pref = weighted_choice(rng, ob["food_weights_by_occasion"][primary_use])

    # Sweetness from how much they like flavored lattes.
    a_little, sweet = ob["sweetness_cuts"]
    fl = drink["flavored_lattes"]
    sweetness = "sweet" if fl >= sweet else "a_little" if fl >= a_little else "not_sweet"

    # What a perfectly self-aware user would answer at onboarding. Kept so the
    # stated-vs-true disagreement is explicit and measurable.
    true_answers = {
        "brewPref": true_brew,
        "primaryUse": primary_use,
        "priceTolerance": true_price,
        "maxDistanceMi": round_half_mile(comfortable),
        "dietary": dietary,
        "needsWifiOutlets": work_need != "none",
        "noisePref": noise_pref,
        "workNeed": work_need,
        "transport": transport,
        "foodPref": food_pref,
        "sweetness": sweetness,
        # showVisited is filled in by make_user once exploration propensity is known.
    }
    idio_cfg = cfg["behavior"]["idiosyncratic_noise_sd"]
    return {
        "true_answers": true_answers,
        "occasion_mix": {k: r3(v) for k, v in occasion.items()},
        "has_dog": has_dog,
        "hidden_favorite_drink": hidden_brew,
        "noise_ideal": noise_ideal,
        "comfortable_distance_mi": comfortable,
        "max_price_level": PRICE_TIERS.index(true_price) + 1,
        "weights": weights,
        "vibe_affinity": vibe,
        "drink_affinity": drink,
        "brew_scores": {k: r3(v) for k, v in brew_scores.items()},
        "idiosyncratic_noise_sd": r3(rng.uniform(idio_cfg["low"], idio_cfg["high"])),
    }


# ---------------------------------------------------------------------------
# Layer 1: onboarding = noisy report of the hidden truth
# ---------------------------------------------------------------------------
def report_onboarding(rng, cfg, hidden):
    """Every random draw happens unconditionally so the RNG stream (and thus
    every other field) does not shift when a noise rate is changed."""
    rn = cfg["reporting_noise"]
    t = hidden["true_answers"]

    # brew_pref: misreport -> the brew they actually like second-best.
    u = rng.random()
    brew = second_best(hidden["brew_scores"]) if u < rn["brew_pref_misreport"] else t["brewPref"]

    u = rng.random()
    use = second_best(hidden["occasion_mix"]) if u < rn["primary_use_misreport"] else t["primaryUse"]

    # price: misreport -> an adjacent tier (inward at the ends).
    u, up = rng.random(), rng.random() < 0.5
    i = PRICE_TIERS.index(t["priceTolerance"])
    if u < rn["price_misreport"]:
        i = i + 1 if (up and i < 2) or i == 0 else i - 1
    price = PRICE_TIERS[i]

    # wifi/outlets: mostly agrees with true importance, not always. A "yes" from
    # someone who doesn't really need it is reported as plain wifi.
    u = rng.random()
    p_yes = rn["wifi_says_yes_if_high"] if t["needsWifiOutlets"] else rn["wifi_says_yes_if_low"]
    work_need = (t["workNeed"] if t["workNeed"] != "none" else "wifi") if u < p_yes else "none"

    # distance: some users never touch the slider (app default 15 mi);
    # the rest report their comfortable radius with multiplicative error.
    u, err = rng.random(), rng.gauss(0.0, rn["distance_report_sd_frac"])
    default_mi = cfg["distance"]["app_default_mi"]
    if u < rn["distance_left_at_default_p"]:
        max_mi = default_mi
    else:
        max_mi = min(default_mi, round_half_mile(hidden["comfortable_distance_mi"] * max(0.2, 1 + err)))

    dietary = [x for x in t["dietary"] if rng.random() >= rn["dietary_omit_p"]]

    # noise: misreport -> an adjacent level; "don't mind" misreports as "some buzz".
    u, up = rng.random(), rng.random() < 0.5
    noise = t["noisePref"]
    if u < rn["noise_pref_misreport"]:
        levels = NOISE_PREFS[:3]
        if noise == "any":
            noise = "some_buzz"
        else:
            i = levels.index(noise)
            noise = levels[i + 1 if (up and i < 2) or i == 0 else i - 1]

    # food: misreport -> "doesn't matter" (or "just coffee" if they truly don't mind).
    u = rng.random()
    food = t["foodPref"]
    if u < rn["food_pref_misreport"]:
        food = "coffee_only" if food == "any" else "any"

    # sweetness: misreport -> an adjacent level.
    u, up = rng.random(), rng.random() < 0.5
    i = SWEETNESS.index(t["sweetness"])
    if u < rn["sweetness_misreport"]:
        i = i + 1 if (up and i < 2) or i == 0 else i - 1
    sweetness = SWEETNESS[i]

    u = rng.random()
    show_visited = t["showVisited"] if u >= rn["show_visited_misreport"] else not t["showVisited"]

    return {
        "brewPref": brew,
        "primaryUse": use,
        "priceTolerance": price,
        "maxDistanceMi": float(max_mi),
        "dietary": dietary,
        "needsWifiOutlets": work_need != "none",
        "noisePref": noise,
        "workNeed": work_need,
        # People know how they get around; transport is reported as-is.
        "transport": t["transport"],
        "foodPref": food,
        "sweetness": sweetness,
        "showVisited": show_visited,
    }


# ---------------------------------------------------------------------------
# Layer 3: behavior and trust parameters (no interactions generated here)
# ---------------------------------------------------------------------------
def sample_behavior(rng, cfg, arch):
    b = cfg["behavior"]
    vpw = b["visits_per_week"]
    shape = vpw["shape"]
    visits = rng.gammavariate(shape, arch["visits_per_week_mean"] / shape)
    ea, eb = arch["exploration_beta"]
    return {
        "visits_per_week": round(clamp(visits, vpw["min"], vpw["max"]), 2),
        "exploration_propensity": r3(rng.betavariate(ea, eb)),
        "acceptance_threshold": r3(rng.uniform(b["acceptance_threshold"]["low"], b["acceptance_threshold"]["high"])),
        "feedback_propensity": r3(rng.betavariate(b["feedback_propensity"]["a"], b["feedback_propensity"]["b"])),
    }


def sample_trust(rng, cfg):
    t = cfg["trust"]
    churn = rng.uniform(t["churn_threshold"]["low"], t["churn_threshold"]["high"])
    it = t["initial_trust"]
    floor = churn + it["min_gap_above_churn"]
    initial = floor
    for _ in range(100):  # resample so nobody starts already churned
        x = rng.betavariate(it["a"], it["b"])
        if floor < x < 1.0:
            initial = x
            break
    k = t["kappa"]
    kappa = rng.lognormvariate(math.log(k["median"]), k["sigma"])
    gain = rng.uniform(t["gain_rate"]["low"], t["gain_rate"]["high"])
    return {
        "initial_trust": r3(initial),
        "kappa": r3(kappa),
        "gain_rate": r3(gain),
        "loss_rate": r3(kappa * gain),
        "recovery_rate": r3(rng.betavariate(t["recovery_rate"]["a"], t["recovery_rate"]["b"])),
        "churn_threshold": r3(churn),
        "kappa_is_assumption": True,
    }


# ---------------------------------------------------------------------------
# One user, many users
# ---------------------------------------------------------------------------
def make_user(index, seed, cfg):
    rng = random.Random("%s:%d" % (seed, index))  # per-user stream
    segment = weighted_choice(rng, cfg["segments"]["weights"])
    seg_cfg = cfg["segment_params"][segment]
    archetype = weighted_choice(rng, seg_cfg["archetypes"]["weights"])
    arch = cfg["archetypes"][archetype]

    home = sample_home(rng, cfg, seg_cfg)
    transport = arch.get("transport_override") or weighted_choice(rng, seg_cfg["transport"]["weights"])
    has_dog = rng.random() < arch.get("dog_owner_p", seg_cfg["dog_owner"]["p"])

    hidden = sample_hidden_taste(rng, cfg, arch, transport, has_dog)
    behavior = sample_behavior(rng, cfg, arch)
    # Truly exploratory people want only new places recommended.
    hidden["true_answers"]["showVisited"] = (
        behavior["exploration_propensity"] < cfg["onboarding_v2"]["only_new_if_exploration_above"])
    onboarding = report_onboarding(rng, cfg, hidden)
    return {
        "id": "mu_%03d" % (index + 1),
        "synthetic": True,
        "archetype": archetype,
        "segment": segment,
        "home": home,
        "transport": transport,
        "onboarding": onboarding,
        "hidden_taste": hidden,
        "behavior": behavior,
        "trust": sample_trust(rng, cfg),
    }


def generate(n, seed, cfg):
    return [make_user(i, seed, cfg) for i in range(n)]


# ---------------------------------------------------------------------------
# Outputs
# ---------------------------------------------------------------------------
ONBOARDING_FIELDS = ("brewPref", "primaryUse", "priceTolerance", "maxDistanceMi", "dietary",
                     "needsWifiOutlets", "noisePref", "workNeed", "transport", "foodPref", "sweetness",
                     "showVisited")


def disagreement_rates(users):
    """Share of users whose stated answer differs from their hidden truth."""
    n = len(users)
    rates = {}
    for f in ("brewPref", "primaryUse", "priceTolerance", "needsWifiOutlets", "noisePref", "workNeed",
              "foodPref", "sweetness", "showVisited", "dietary"):
        rates[f] = sum(u["onboarding"][f] != u["hidden_taste"]["true_answers"][f] for u in users) / n
    return rates


def _table(title, counts, n, order=None):
    keys = order if order else sorted(counts, key=lambda k: -counts[k])
    lines = ["### %s" % title, "", "| value | n | % |", "|---|---:|---:|"]
    for k in keys:
        lines.append("| %s | %d | %.1f |" % (k, counts.get(k, 0), 100.0 * counts.get(k, 0) / n))
    return lines + [""]


def _quartiles(title, xs):
    q1, q2, q3 = statistics.quantiles(xs, n=4)
    return ["### %s" % title, "", "| min | Q1 | median | Q3 | max |", "|---:|---:|---:|---:|---:|",
            "| %.2f | %.2f | %.2f | %.2f | %.2f |" % (min(xs), q1, q2, q3, max(xs)), ""]


def summary_markdown(users, cfg, seed, config_hash):
    n = len(users)
    ob = [u["onboarding"] for u in users]
    rn = cfg["reporting_noise"]
    L = ["# Mock users summary (SYNTHETIC)", "",
         "%d synthetic profiles, seed %s, config sha256 `%s`." % (n, seed, config_hash[:12]),
         "These are not real people. Any result computed with them is a simulation / "
         "sensitivity analysis and must be labeled that way.", ""]
    L += ["## Who", ""]
    L += _table("Segment", Counter(u["segment"] for u in users), n, SEGMENTS)
    L += _table("Archetype", Counter(u["archetype"] for u in users), n)
    L += _table("Neighborhood", Counter(u["home"]["neighborhood"] for u in users), n, NEIGHBORHOODS)
    L += _table("Transport", Counter(u["transport"] for u in users), n, TRANSPORTS)
    L += ["## Stated onboarding answers", ""]
    L += _table("brewPref", Counter(o["brewPref"] for o in ob), n, BREW_PREFS)
    L += _table("primaryUse", Counter(o["primaryUse"] for o in ob), n, PRIMARY_USES)
    L += _table("priceTolerance", Counter(o["priceTolerance"] for o in ob), n, PRICE_TIERS)
    L += _table("needsWifiOutlets", Counter(str(o["needsWifiOutlets"]).lower() for o in ob), n, ("true", "false"))
    L += _table("noisePref", Counter(o["noisePref"] for o in ob), n, NOISE_PREFS)
    L += _table("workNeed", Counter(o["workNeed"] for o in ob), n, WORK_NEEDS)
    L += _table("transport", Counter(o["transport"] for o in ob), n, TRANSPORTS)
    L += _table("foodPref", Counter(o["foodPref"] for o in ob), n, FOOD_PREFS)
    L += _table("sweetness", Counter(o["sweetness"] for o in ob), n, SWEETNESS)
    L += _table("showVisited", Counter(str(o["showVisited"]).lower() for o in ob), n, ("true", "false"))
    L += _quartiles("maxDistanceMi (stated)", [o["maxDistanceMi"] for o in ob])
    L += ["## Trust", ""]
    L += _quartiles("kappa (loss/gain ratio) -- ASSUMPTION, replace with survey data",
                    [u["trust"]["kappa"] for u in users])
    L += _quartiles("initial_trust", [u["trust"]["initial_trust"] for u in users])
    L += ["kappa < 1 (good recs help more than bad recs hurt): %d users" %
          sum(u["trust"]["kappa"] < 1 for u in users), ""]

    rates = disagreement_rates(users)
    high = [u for u in users if u["hidden_taste"]["true_answers"]["needsWifiOutlets"]]
    low = [u for u in users if not u["hidden_taste"]["true_answers"]["needsWifiOutlets"]]
    frac = lambda grp: (sum(u["onboarding"]["needsWifiOutlets"] for u in grp) / len(grp)) if grp else float("nan")
    L += ["## Stated vs true disagreement", "",
          "| field | configured | observed |", "|---|---:|---:|",
          "| brewPref | %.2f | %.3f |" % (rn["brew_pref_misreport"], rates["brewPref"]),
          "| primaryUse | %.2f | %.3f |" % (rn["primary_use_misreport"], rates["primaryUse"]),
          "| priceTolerance | %.2f | %.3f |" % (rn["price_misreport"], rates["priceTolerance"]),
          "| noisePref | %.2f (adjacent level) | %.3f |" % (rn["noise_pref_misreport"], rates["noisePref"]),
          "| foodPref | %.2f | %.3f |" % (rn["food_pref_misreport"], rates["foodPref"]),
          "| sweetness | %.2f (adjacent level) | %.3f |" % (rn["sweetness_misreport"], rates["sweetness"]),
          "| showVisited | %.2f | %.3f |" % (rn["show_visited_misreport"], rates["showVisited"]),
          "| workNeed | - | %.3f |" % rates["workNeed"],
          "| dietary (any item omitted) | %.2f per item | %.3f |" % (rn["dietary_omit_p"], rates["dietary"]),
          "| needsWifiOutlets overall | - | %.3f |" % rates["needsWifiOutlets"],
          "| P(says wifi yes \\| truly high) | %.2f | %.3f |" % (rn["wifi_says_yes_if_high"], frac(high)),
          "| P(says wifi yes \\| truly low) | %.2f | %.3f |" % (rn["wifi_says_yes_if_low"], frac(low)),
          "| maxDistanceMi left at app default 15 | %.2f | %.3f |" % (
              rn["distance_left_at_default_p"],
              sum(o["maxDistanceMi"] == cfg["distance"]["app_default_mi"] for o in ob) / n),
          "",
          "Onboarding v2 asks about noise, wifi/outlets, transport (parking), food and sweetness. "
          "It never asks about speed of service, pets, outdoor seating, late hours or vibe; "
          "those live only in hidden_taste.", ""]
    return "\n".join(L)


def write_outputs(users, cfg, seed, config_hash, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    doc = {
        "meta": {
            "synthetic": True,
            "warning": "SYNTHETIC USERS. Results computed with these profiles are a simulation / "
                       "sensitivity analysis, not evidence about real users.",
            "schema_version": SCHEMA_VERSION,
            "generator": "data/mock_users/generate_users.py",
            "n": len(users),
            "seed": seed,
            "config_version": cfg.get("config_version"),
            "config_sha256": config_hash,
            "assumption_parameters": assumption_paths(cfg),
        },
        "users": users,
    }
    # Pretty meta, then ONE USER PER LINE: keeps the file small and makes
    # per-user diffs readable. Still plain JSON (json.load reads it).
    meta_txt = json.dumps(doc["meta"], indent=2, ensure_ascii=False).replace("\n", "\n  ")
    user_lines = ",\n    ".join(json.dumps(u, ensure_ascii=False) for u in users)
    with open(os.path.join(out_dir, "mock_users.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write('{\n  "meta": %s,\n  "users": [\n    %s\n  ]\n}\n' % (meta_txt, user_lines))
    with open(os.path.join(out_dir, "mock_users_onboarding.csv"), "w", encoding="utf-8", newline="") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(("id", "segment", "archetype") + ONBOARDING_FIELDS)
        for u in users:
            o = u["onboarding"]
            row = [u["id"], u["segment"], u["archetype"]]
            for k in ONBOARDING_FIELDS:
                v = o[k]
                if isinstance(v, list):
                    v = ";".join(v)
                elif isinstance(v, bool):
                    v = str(v).lower()
                row.append(v)
            w.writerow(row)
    with open(os.path.join(out_dir, "mock_users_summary.md"), "w", encoding="utf-8", newline="\n") as f:
        f.write(summary_markdown(users, cfg, seed, config_hash))


def main(argv=None):
    here = os.path.dirname(os.path.abspath(__file__))
    ap = argparse.ArgumentParser(description="Generate synthetic Caffe user profiles (profiles only, no interactions).")
    ap.add_argument("--n", type=int, default=200, help="number of users (default 200)")
    ap.add_argument("--seed", type=int, default=42, help="random seed (default 42)")
    ap.add_argument("--config", default=os.path.join(here, "persona_config.json"))
    ap.add_argument("--out", default=os.path.join(here, "out"))
    args = ap.parse_args(argv)
    if args.n < 1:
        ap.error("--n must be at least 1")
    cfg, config_hash = load_config(args.config)
    users = generate(args.n, args.seed, cfg)
    write_outputs(users, cfg, args.seed, config_hash, args.out)
    print("wrote %d users to %s" % (len(users), args.out))


if __name__ == "__main__":
    main()
