import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from labkit.game import GameError, ResidueGame, fixture_public
from solutions.root_attack import adversary


class KitTests(unittest.TestCase):
    def setUp(self):
        self.cases = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))

    def game(self, case):
        return ResidueGame(
            p=case["p"],
            q=case["q"],
            bit=case["bit"],
            representative=case["representative"],
            pseudosquare=case.get("pseudosquare", case["p"] * case["q"] - 1),
        )

    def test_shared_browser_python_fixtures(self):
        for case in self.cases:
            self.assertEqual(fixture_public(case), case["public"])
            game = self.game(case)
            self.assertEqual(game.public(), case["public"])
            self.assertEqual(game.root(case["root_input"]), case["root"])

    def test_named_root_attack_is_exact_and_constant_control_is_half(self):
        root_wins = 0
        constant_wins = 0
        for case in self.cases:
            root_game = self.game(case)
            root_wins += int(root_game.finish(adversary(root_game)))
            constant_wins += int(self.game(case).finish(0))
        self.assertEqual(root_wins, len(self.cases))
        self.assertEqual(constant_wins, len(self.cases) // 2)

    def test_contract_and_sticky_failures(self):
        game = self.game(self.cases[0])
        with self.assertRaisesRegex(GameError, "canonical non-negative decimal string"):
            game.root(4)
        with self.assertRaisesRegex(GameError, "canonical non-negative decimal string"):
            game.root("4")
        for answer in (True, False, -1, 2, "0", None):
            invalid = self.game(self.cases[0])
            with self.assertRaisesRegex(GameError, "Return exactly integer 0"):
                invalid.finish(answer)

    def test_root_budget_and_domain_checks(self):
        game = self.game(self.cases[0])
        self.assertEqual(game.root("4"), "416")
        with self.assertRaisesRegex(GameError, "root may be called once"):
            game.root("4")
        for value, message in (("0", "strictly between"), ("19", "unit modulo"), ("2", "not a square")):
            invalid = self.game(self.cases[0])
            with self.assertRaisesRegex(GameError, message):
                invalid.root(value)


if __name__ == "__main__":
    unittest.main()
