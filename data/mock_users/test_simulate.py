"""Tests for simulate.py (stdlib unittest). Run: python3 test_simulate.py"""
import unittest
import simulate as sim

APP_VOCAB = {'specialty', 'roaster', 'espresso_focus', 'pour_over', 'cold_brew', 'signature', 'matcha', 'tea',
             'cafe', 'bakery', 'food', 'aesthetic', 'cozy', 'work_friendly', 'wifi', 'spacious', 'tiny',
             'no_seating', 'grab_and_go', 'outdoor_seating', 'patio', 'open_late'}


class SimulateTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.a = sim.simulate(7)
        cls.b = sim.simulate(7)
        cls.c = sim.simulate(8)

    def test_deterministic(self):
        self.assertEqual(self.a, self.b)

    def test_seed_changes_output(self):
        self.assertNotEqual([u['history'] for u in self.a['users']], [u['history'] for u in self.c['users']])

    def test_shapes(self):
        shop_ids = {s['id'] for s in self.a['shops']}
        self.assertEqual(len(self.a['users']), 200)
        for u in self.a['users']:
            self.assertGreaterEqual(len(u['history']), 1)
            self.assertTrue(set(u['history']) <= shop_ids)
            self.assertEqual(len(u['relevant']), sim.RELEVANT_K)
            self.assertFalse(set(u['relevant']) & set(u['history']), 'relevant must exclude history')
            self.assertEqual(set(u['prefs']), {'brewPref', 'primaryUse', 'priceTolerance', 'maxDistanceMi',
                                               'dietary', 'needsWifiOutlets'})

    def test_relevant_are_top_unseen_by_utility(self):
        for u in self.a['users']:
            unseen = sorted((v for k, v in u['utility'].items() if k not in set(u['history'])), reverse=True)
            self.assertEqual([u['utility'][i] for i in u['relevant']], unseen[:sim.RELEVANT_K])

    def test_attrs_use_app_vocabulary(self):
        for s in self.a['shops']:
            self.assertTrue(set(s['attrs']) <= APP_VOCAB, s['attrs'])
            self.assertIn(s['price'], ('$', '$$', '$$$'))

    def test_history_favors_high_utility(self):
        # Across users, visited shops should score above the user's average shop.
        above = 0
        for u in self.a['users']:
            mean_u = sum(u['utility'].values()) / len(u['utility'])
            visited = [u['utility'][i] for i in u['history']]
            above += sum(visited) / len(visited) > mean_u
        self.assertGreater(above / len(self.a['users']), 0.8)


if __name__ == '__main__':
    unittest.main()
