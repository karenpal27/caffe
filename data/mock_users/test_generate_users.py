#!/usr/bin/env python3
"""Tests for generate_users.py. Standard library only.

Run:  python3 test_generate_users.py
"""
import copy
import json
import os
import re
import tempfile
import unittest

import generate_users as g

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG_PATH = os.path.join(HERE, "persona_config.json")
SCHEMA_PATH = os.path.join(HERE, "mock_user.schema.json")

CFG, CFG_HASH = g.load_config(CONFIG_PATH)
USERS_200 = g.generate(200, 42, CFG)
USERS_2000 = g.generate(2000, 7, CFG)  # large sample for proportion checks


# ---------------------------------------------------------------------------
# Minimal JSON Schema checker: only the keywords mock_user.schema.json uses.
# (jsonschema is not guaranteed on the device, so we do not depend on it.)
# ---------------------------------------------------------------------------
def schema_errors(inst, sch, root, path="$"):
    if "$ref" in sch:
        node = root
        for part in sch["$ref"].lstrip("#/").split("/"):
            node = node[part]
        return schema_errors(inst, node, root, path)
    errs = []
    t = sch.get("type")
    types = {"object": dict, "array": list, "string": str, "boolean": bool}
    if t == "number" and (isinstance(inst, bool) or not isinstance(inst, (int, float))):
        return ["%s: expected number" % path]
    if t == "integer" and (isinstance(inst, bool) or not isinstance(inst, int)):
        return ["%s: expected integer" % path]
    if t in types and not isinstance(inst, types[t]):
        return ["%s: expected %s" % (path, t)]
    if "const" in sch and inst != sch["const"]:
        errs.append("%s: != const" % path)
    if "enum" in sch and inst not in sch["enum"]:
        errs.append("%s: %r not in enum" % (path, inst))
    if "pattern" in sch and not re.search(sch["pattern"], inst):
        errs.append("%s: pattern" % path)
    for kw, ok in (("minimum", lambda a, b: a >= b), ("maximum", lambda a, b: a <= b),
                   ("exclusiveMinimum", lambda a, b: a > b), ("exclusiveMaximum", lambda a, b: a < b)):
        if kw in sch and not ok(inst, sch[kw]):
            errs.append("%s: %s %s violated (%r)" % (path, kw, sch[kw], inst))
    if isinstance(inst, dict):
        for k in sch.get("required", []):
            if k not in inst:
                errs.append("%s: missing %s" % (path, k))
        props = sch.get("properties", {})
        for k, v in inst.items():
            if "propertyNames" in sch:
                errs += schema_errors(k, sch["propertyNames"], root, "%s.<key %s>" % (path, k))
            if k in props:
                errs += schema_errors(v, props[k], root, "%s.%s" % (path, k))
            elif sch.get("additionalProperties") is False:
                errs.append("%s: unexpected key %s" % (path, k))
            elif isinstance(sch.get("additionalProperties"), dict):
                errs += schema_errors(v, sch["additionalProperties"], root, "%s.%s" % (path, k))
    if isinstance(inst, list):
        if sch.get("uniqueItems") and len(inst) != len(set(map(json.dumps, inst))):
            errs.append("%s: items not unique" % path)
        if "items" in sch:
            for i, v in enumerate(inst):
                errs += schema_errors(v, sch["items"], root, "%s[%d]" % (path, i))
    return errs


def share(users, key_fn, value):
    return sum(1 for u in users if key_fn(u) == value) / len(users)


class Determinism(unittest.TestCase):
    def test_same_seed_same_users(self):
        self.assertEqual(g.generate(50, 42, CFG), g.generate(50, 42, CFG))

    def test_different_seed_different_users(self):
        self.assertNotEqual(g.generate(50, 42, CFG), g.generate(50, 43, CFG))

    def test_user_stable_when_n_changes(self):
        # mu_001..mu_200 are identical whether you generate 200 or 2000.
        self.assertEqual(USERS_200, g.generate(2000, 42, CFG)[:200])

    def test_output_files_byte_identical(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            g.main(["--n", "40", "--seed", "42", "--config", CONFIG_PATH, "--out", a])
            g.main(["--n", "40", "--seed", "42", "--config", CONFIG_PATH, "--out", b])
            for name in ("mock_users.json", "mock_users_onboarding.csv", "mock_users_summary.md"):
                with open(os.path.join(a, name), "rb") as fa, open(os.path.join(b, name), "rb") as fb:
                    self.assertEqual(fa.read(), fb.read(), name)
            with open(os.path.join(a, "mock_users.json"), encoding="utf-8") as f:
                doc = json.load(f)  # custom layout is still valid JSON
            self.assertEqual(len(doc["users"]), 40)
            self.assertTrue(doc["meta"]["synthetic"])


class Structure(unittest.TestCase):
    def test_exactly_n_users_unique_ids(self):
        self.assertEqual(len(USERS_200), 200)
        ids = [u["id"] for u in USERS_200]
        self.assertEqual(len(set(ids)), 200)
        self.assertEqual((ids[0], ids[-1]), ("mu_001", "mu_200"))

    def test_every_profile_matches_json_schema(self):
        with open(SCHEMA_PATH, encoding="utf-8") as f:
            schema = json.load(f)
        for u in USERS_2000:
            self.assertEqual(schema_errors(u, schema, schema), [], u["id"])

    def test_onboarding_values_in_app_enums(self):
        allowed = {"brewPref": g.BREW_PREFS, "primaryUse": g.PRIMARY_USES, "priceTolerance": g.PRICE_TIERS,
                   "noisePref": g.NOISE_PREFS, "workNeed": g.WORK_NEEDS, "transport": g.TRANSPORTS,
                   "foodPref": g.FOOD_PREFS, "sweetness": g.SWEETNESS}
        for u in USERS_2000:
            o = u["onboarding"]
            self.assertEqual(set(o), set(g.ONBOARDING_FIELDS))
            for k, vals in allowed.items():
                self.assertIn(o[k], vals, (u["id"], k))
            self.assertIsInstance(o["needsWifiOutlets"], bool)
            self.assertEqual(o["needsWifiOutlets"], o["workNeed"] != "none")
            self.assertIsInstance(o["showVisited"], bool)
            self.assertIsInstance(o["maxDistanceMi"], float)
            self.assertTrue(0 < o["maxDistanceMi"] <= 15)
            # dietary: a valid subset, no duplicates
            self.assertTrue(set(o["dietary"]) <= set(g.DIETARY), u["id"])
            self.assertEqual(len(o["dietary"]), len(set(o["dietary"])))

    def test_dropped_v1_questions_are_gone(self):
        for u in USERS_200:
            for gone in ("coffeeStrength", "temp", "syrup", "milk", "roast"):
                self.assertNotIn(gone, u["onboarding"])
                self.assertNotIn(gone, u["hidden_taste"]["true_answers"])

    def test_schema_enums_match_app_enums(self):
        with open(SCHEMA_PATH, encoding="utf-8") as f:
            d = json.load(f)["$defs"]
        self.assertEqual(tuple(d["brewPref"]["enum"]), g.BREW_PREFS)
        self.assertEqual(tuple(d["primaryUse"]["enum"]), g.PRIMARY_USES)
        self.assertEqual(tuple(d["priceTier"]["enum"]), g.PRICE_TIERS)
        self.assertEqual(tuple(d["dietary"]["items"]["enum"]), g.DIETARY)

    def test_home_inside_sampled_rectangle(self):
        rects = CFG["geography"]["rectangles"]
        for u in USERS_2000:
            h = u["home"]
            lo_lat, lo_lng, hi_lat, hi_lng = rects[h["neighborhood"]]
            self.assertTrue(lo_lat <= h["lat"] <= hi_lat and lo_lng <= h["lng"] <= hi_lng, u["id"])

    def test_no_interaction_data(self):
        # Parameters such as visits_per_week or rating_sensitivity are allowed;
        # containers of interaction DATA are not.
        banned = re.compile(r"^(interactions?|visits|visit_(log|history)|ratings|reviews|"
                            r"check_?ins?|history|events|shop_ids?|user_shop.*)$", re.I)

        def walk(node, path):
            if isinstance(node, dict):
                for k, v in node.items():
                    self.assertIsNone(banned.match(k), "%s.%s" % (path, k))
                    self.assertNotIn("shop_id", k.lower(), "%s.%s" % (path, k))
                    walk(v, "%s.%s" % (path, k))
            elif isinstance(node, list):
                for v in node:
                    self.assertNotIsInstance(v, dict, path)  # no lists of records
        for u in USERS_200:
            walk(u, u["id"])


class Distributions(unittest.TestCase):
    TOL = 0.035  # ~3.5 standard errors at N=2000 for p near 0.5

    def test_segment_proportions(self):
        for seg, p in CFG["segments"]["weights"].items():
            self.assertAlmostEqual(share(USERS_2000, lambda u: u["segment"], seg), p, delta=self.TOL, msg=seg)

    def test_archetype_proportions_within_segment(self):
        for seg in g.SEGMENTS:
            grp = [u for u in USERS_2000 if u["segment"] == seg]
            for arch, p in CFG["segment_params"][seg]["archetypes"]["weights"].items():
                tol = self.TOL * 1.5 if seg == "local_resident" else self.TOL  # smaller group
                self.assertAlmostEqual(share(grp, lambda u: u["archetype"], arch), p, delta=tol, msg=(seg, arch))

    def test_neighborhood_proportions_within_segment(self):
        for seg in g.SEGMENTS:
            grp = [u for u in USERS_2000 if u["segment"] == seg]
            for hood, p in CFG["segment_params"][seg]["neighborhood"]["weights"].items():
                self.assertAlmostEqual(share(grp, lambda u: u["home"]["neighborhood"], hood), p,
                                       delta=self.TOL * 1.5, msg=(seg, hood))

    def test_iced_share(self):
        # Iced vs hot is no longer asked, but it still shapes the hidden iced_drinks affinity.
        p = CFG["temperature"]["p_iced"]
        lo_iced = CFG["drink_affinity"]["iced_if_iced"][0]
        got = sum(u["hidden_taste"]["drink_affinity"]["iced_drinks"] >= lo_iced for u in USERS_2000) / len(USERS_2000)
        self.assertAlmostEqual(got, p, delta=self.TOL + 0.03)

    def test_v2_noise_rates(self):
        rn = CFG["reporting_noise"]
        rate = lambda f: sum(u["onboarding"][f] != u["hidden_taste"]["true_answers"][f] for u in USERS_2000) / len(USERS_2000)
        self.assertAlmostEqual(rate("noisePref"), rn["noise_pref_misreport"], delta=0.03)
        self.assertAlmostEqual(rate("foodPref"), rn["food_pref_misreport"], delta=0.03)
        self.assertAlmostEqual(rate("sweetness"), rn["sweetness_misreport"], delta=0.03)
        self.assertAlmostEqual(rate("showVisited"), rn["show_visited_misreport"], delta=0.03)
        self.assertTrue(all(u["onboarding"]["transport"] == u["transport"] for u in USERS_2000))

    def test_cold_brew_lovers_state_a_v2_drink(self):
        cb = [u for u in USERS_2000 if u["hidden_taste"]["hidden_favorite_drink"] == "cold_brew"]
        self.assertTrue(cb)
        for u in cb:
            self.assertIn(u["onboarding"]["brewPref"], g.BREW_PREFS)

    def test_decaf_need_favors_non_caffeinated(self):
        decaf = [u for u in USERS_2000 if "decaf" in u["hidden_taste"]["true_answers"]["dietary"]]
        rest = [u for u in USERS_2000 if "decaf" not in u["hidden_taste"]["true_answers"]["dietary"]]
        share_nc = lambda grp: sum(u["hidden_taste"]["true_answers"]["brewPref"] == "non_caffeinated" for u in grp) / len(grp)
        self.assertGreater(share_nc(decaf), 0.5)
        self.assertLess(share_nc(rest), 0.02)  # only cold-brew lovers with no strong v2 favorite

    def test_explorers_want_only_new_places(self):
        thr = CFG["onboarding_v2"]["only_new_if_exploration_above"]
        for u in USERS_2000:
            self.assertEqual(u["hidden_taste"]["true_answers"]["showVisited"],
                             u["behavior"]["exploration_propensity"] < thr)

    def test_brew_pref_noise_rate(self):
        target = CFG["reporting_noise"]["brew_pref_misreport"]
        got = sum(u["onboarding"]["brewPref"] != u["hidden_taste"]["true_answers"]["brewPref"]
                  for u in USERS_2000) / len(USERS_2000)
        self.assertAlmostEqual(got, target, delta=0.03)

    def test_true_brew_is_argmax_of_brew_scores(self):
        for u in USERS_2000:
            h = u["hidden_taste"]
            self.assertEqual(max(h["brew_scores"], key=h["brew_scores"].get), h["true_answers"]["brewPref"])

    def test_wifi_report_mostly_agrees(self):
        rn = CFG["reporting_noise"]
        high = [u for u in USERS_2000 if u["hidden_taste"]["true_answers"]["needsWifiOutlets"]]
        low = [u for u in USERS_2000 if not u["hidden_taste"]["true_answers"]["needsWifiOutlets"]]
        yes = lambda grp: sum(u["onboarding"]["needsWifiOutlets"] for u in grp) / len(grp)
        self.assertAlmostEqual(yes(high), rn["wifi_says_yes_if_high"], delta=0.05)
        self.assertAlmostEqual(yes(low), rn["wifi_says_yes_if_low"], delta=0.05)

    def test_correlations_have_expected_direction(self):
        mean = lambda xs: sum(xs) / len(xs)
        w = lambda u, k: u["hidden_taste"]["weights"][k]
        drivers = [u for u in USERS_2000 if u["transport"] == "drive"]
        walkers = [u for u in USERS_2000 if u["transport"] == "walk"]
        self.assertGreater(mean([w(u, "parking_weight") for u in drivers]),
                           mean([w(u, "parking_weight") for u in walkers]) + 0.2)
        self.assertGreater(mean([u["onboarding"]["maxDistanceMi"] for u in drivers]),
                           mean([u["onboarding"]["maxDistanceMi"] for u in walkers]))
        dogs = [u for u in USERS_2000 if u["hidden_taste"]["has_dog"]]
        no_dogs = [u for u in USERS_2000 if not u["hidden_taste"]["has_dog"]]
        self.assertGreater(mean([w(u, "pet_friendly_importance") for u in dogs]),
                           mean([w(u, "pet_friendly_importance") for u in no_dogs]) + 0.5)
        focus = [u for u in USERS_2000 if u["onboarding"]["primaryUse"] == "focus_work"]
        other = [u for u in USERS_2000 if u["onboarding"]["primaryUse"] != "focus_work"]
        self.assertGreater(mean([u["onboarding"]["needsWifiOutlets"] for u in focus]),
                           mean([u["onboarding"]["needsWifiOutlets"] for u in other]) + 0.3)
        quick = [u for u in USERS_2000 if u["hidden_taste"]["true_answers"]["primaryUse"] == "quick_grab"]
        self.assertGreater(mean([w(u, "speed_weight") for u in quick]),
                           mean([w(u, "speed_weight") for u in other]))

    def test_hidden_taste_has_factors_onboarding_never_asks(self):
        # Guards against circular evaluation: truth depends on things the app can't see.
        for k in ("noise_weight", "parking_weight", "speed_weight", "pet_friendly_importance"):
            vals = {u["hidden_taste"]["weights"][k] for u in USERS_200}
            self.assertGreater(len(vals), 20, k)  # real variation, not constants


class Trust(unittest.TestCase):
    def test_trust_parameters_valid(self):
        for u in USERS_2000:
            t = u["trust"]
            self.assertGreater(t["kappa"], 0)
            self.assertTrue(0 < t["churn_threshold"] < t["initial_trust"] < 1, u["id"])
            self.assertTrue(0 <= t["recovery_rate"] <= 1)
            self.assertTrue(t["kappa_is_assumption"])

    def test_kappa_centered_in_target_band(self):
        ks = sorted(u["trust"]["kappa"] for u in USERS_2000)
        median = ks[len(ks) // 2]
        self.assertTrue(1.5 <= median <= 2.5, median)


class Config(unittest.TestCase):
    def test_every_numeric_block_has_a_source(self):
        self.assertEqual(g.unsourced_blocks(CFG), [])

    def test_missing_source_is_rejected(self):
        bad = copy.deepcopy(CFG)
        del bad["trust"]["kappa"]["source"]
        with self.assertRaises(ValueError):
            g.validate_config(bad)

    def test_weights_that_do_not_sum_to_one_are_rejected(self):
        bad = copy.deepcopy(CFG)
        bad["segments"]["weights"]["oxy_student"] = 0.9
        with self.assertRaises(ValueError):
            g.validate_config(bad)

    def test_kappa_is_flagged_as_assumption(self):
        self.assertIn("$.trust.kappa", g.assumption_paths(CFG))


if __name__ == "__main__":
    unittest.main(verbosity=2)
