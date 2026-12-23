"""Tests of the take-home kit: the same game, rules, refusals and results as the page.

Run them with:  python -m unittest discover -s tests
"""

import json
import os
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

import run_game  # noqa: E402
from labkit import game as kit  # noqa: E402
from labkit.game import GameError, ResidueGame, legendre  # noqa: E402
from oracle import EXERCISES, MESSAGES, MODULUS_BITS, PRIME_BITS, create_game, fixture_public  # noqa: E402

CASES = json.loads((ROOT / "fixtures" / "vectors.json").read_text(encoding="utf-8"))
SMALL = [case for case in CASES if case["public"]["n"] == "437"]
FULL = [case for case in CASES if case["public"]["modulus_bits"] == 256]
SOLUTION = (ROOT / "solutions" / "root_attack.py").read_text(encoding="utf-8")
STARTER = (ROOT / "starters" / "adversary.py").read_text(encoding="utf-8")
# The control: the worked program with its key idea removed (a with Jacobi symbol +1).
CONTROL = SOLUTION.replace("jacobi(a, n) != -1", "jacobi(a, n) != 1")
PAGE = ROOT.parent / "src" / "student-challenge.ts"   # not in the downloaded kit


def fixed(case, **changes):
    values = {key: case[key] for key in ("p", "q", "bit", "representative")}
    values.update(changes)
    return ResidueGame(**values)


def play(source, game, time_limit=run_game.TIME_LIMIT):
    with run_game.Runner(source, time_limit) as runner:
        return runner.play(game)


def stopped(source, game, time_limit=run_game.TIME_LIMIT):
    try:
        play(source, game, time_limit)
    except run_game.GameStopped as stop:
        return str(stop)
    raise AssertionError("the game should have stopped")


def program(body):
    return "def adversary(oracle) -> int:\n" + "".join(f"    {line}\n" for line in body.splitlines())


def solution_function():
    namespace = {}
    exec(compile(SOLUTION, "root_attack.py", "exec"), namespace)
    return namespace["adversary"]


class Direct:
    """Calls the game the way run_game.py does: one argument as itself, none as []."""

    def __init__(self, game):
        self.game = game

    def public(self, *args):
        return self.game.public(args[0] if len(args) == 1 else list(args))

    def root(self, *args):
        return self.game.root(args[0] if len(args) == 1 else list(args))


class GameRules(unittest.TestCase):
    def test_constants_and_messages_match_the_page(self):
        self.assertEqual(EXERCISES, ("residue-root-oracle",))
        self.assertEqual((PRIME_BITS, MODULUS_BITS), (128, 256))
        self.assertEqual(run_game.TIME_LIMIT, 4.0)
        self.assertEqual(run_game.METHODS, ("public", "root"))
        # The page's unit test checks its own words against this same file.
        self.assertEqual(MESSAGES, json.loads((ROOT / "fixtures" / "messages.json").read_text(encoding="utf-8")))

    def test_fixtures(self):
        self.assertEqual((len(SMALL), len(FULL)), (2, 2))
        for case in CASES:
            self.assertEqual(fixture_public(case), case["public"])
            game = fixed(case)
            self.assertEqual(game.public(None), case["public"])
            self.assertEqual(game.root(case["root_input"]), case["root"])
            n = int(case["public"]["n"])
            self.assertEqual(kit._gcd(int(case["root"]) - 2, n), int(case["factor"]))

    def test_fresh_games_use_new_128_bit_blum_primes(self):
        games = [create_game() for _ in range(30)]
        for game in games:
            self.assertEqual(game._n.bit_length(), MODULUS_BITS)
            self.assertEqual((game._p.bit_length(), game._q.bit_length()), (PRIME_BITS, PRIME_BITS))
            self.assertEqual((game._p % 4, game._q % 4), (3, 3))
            self.assertNotEqual(game._p, game._q)
            self.assertTrue(kit.is_probable_prime(game._p) and kit.is_probable_prime(game._q))
            self.assertEqual(game.public(None)["modulus_bits"], MODULUS_BITS)
        self.assertEqual(len({game._n for game in games}), 30)
        self.assertEqual(len({game._p for game in games} | {game._q for game in games}), 60)
        self.assertEqual(len({game._x for game in games}), 30)
        self.assertEqual({game._bit for game in games}, {0, 1})  # fails with chance 2^-29

    def test_fresh_values_come_from_secrets(self):
        with mock.patch.object(kit.secrets, "randbits", side_effect=AssertionError("randbits")):
            with self.assertRaisesRegex(AssertionError, "randbits"):
                create_game()
        with mock.patch.object(kit.secrets, "randbelow", side_effect=AssertionError("randbelow")):
            with self.assertRaisesRegex(AssertionError, "randbelow"):
                create_game()

    def test_x_is_a_square_or_a_pseudosquare_with_jacobi_plus_one(self):
        for case in CASES:
            game = fixed(case)
            p, q, x = game._p, game._q, game._x
            expected = (1, 1) if case["bit"] == 0 else (-1, -1)
            self.assertEqual((legendre(x, p), legendre(x, q)), expected)

    def test_worked_attack_wins_and_the_control_answers_one(self):
        attack = solution_function()
        control = {}
        exec(compile(CONTROL, "control.py", "exec"), control)
        self.assertNotEqual(CONTROL, SOLUTION)
        for case in CASES:
            game = fixed(case)
            self.assertTrue(game.finish(attack(Direct(game))).won)
            game = fixed(case)
            answer = control["adversary"](Direct(game))
            self.assertEqual(answer, 1)
            self.assertEqual(game.finish(answer).won, case["bit"] == 1)

    def test_outcome_words_match_the_page(self):
        game = fixed(SMALL[0])
        game.public(None)
        game.root("4")
        outcome = game.finish(0)
        self.assertEqual((outcome.won, outcome.title), (True, "Correct class"))
        self.assertEqual(outcome.detail, "Your answer was 0; x was a square (0).")
        self.assertEqual(outcome.queries, [
            {"method": "public", "input": "none", "output": "n=437; x=25; Jacobi(x,n)=+1"},
            {"method": "root", "input": "c=4", "output": "r=416 (the square root of c that is itself a square)"},
        ])
        lost = fixed(SMALL[1]).finish(0)
        self.assertEqual((lost.won, lost.title), (False, "Incorrect class"))
        self.assertEqual(lost.detail, "Your answer was 0; x was a pseudosquare (1).")

    def test_root_refusals_in_the_page_order_and_sticky(self):
        # At n = 437 = 19 * 23: 2 is a square modulo 23 only, 5 modulo 19 only, 10 modulo neither.
        self.assertEqual([(legendre(c, 19), legendre(c, 23)) for c in (2, 5, 10)], [(-1, 1), (1, -1), (-1, -1)])
        cases = [
            (4, "rootFormat"), ([], "rootFormat"), (["4", "9"], "rootFormat"), ("04", "rootFormat"),
            ("+4", "rootFormat"), (" 4", "rootFormat"), ("-4", "rootFormat"), ("4\n", "rootFormat"),
            ("\u0664", "rootFormat"), (True, "rootFormat"), (None, "rootFormat"),
            ("0", "rootRange"), ("437", "rootRange"), ("437000", "rootRange"),
            ("19", "rootUnit"), ("2", "rootSquare"), ("5", "rootSquare"), ("10", "rootSquare"),
            (SMALL[1]["public"]["x"], "rootSquare"),
        ]
        for value, key in cases:
            game = fixed(SMALL[0])
            with self.assertRaises(GameError) as caught:
                game.root(value)
            self.assertEqual(str(caught.exception), MESSAGES[key], repr(value))
            for later in (lambda: game.root("4"), lambda: game.public(None), lambda: game.finish(0)):
                with self.assertRaises(GameError) as again:
                    later()
                self.assertEqual(str(again.exception), MESSAGES[key])
        self.assertEqual(fixed(SMALL[0]).root("1"), "1")

    def test_public_and_root_once(self):
        game = fixed(SMALL[0])
        self.assertEqual(game.public([]), SMALL[0]["public"])
        with self.assertRaisesRegex(GameError, re.escape(MESSAGES["publicOnce"])):
            game.public(None)
        for value in ("x", 0, False, {}, [None]):
            with self.assertRaisesRegex(GameError, re.escape(MESSAGES["publicArgument"])):
                fixed(SMALL[0]).public(value)
        game = fixed(SMALL[0])
        self.assertEqual(game.root("4"), "416")
        with self.assertRaisesRegex(GameError, re.escape(MESSAGES["rootOnce"])):
            game.root("4")
        with self.assertRaisesRegex(GameError, re.escape(MESSAGES["rootOnce"])):
            game.finish(0)

    def test_answers(self):
        for answer in (True, False, 2, -1, "1", None, 1.0, [1]):
            game = fixed(SMALL[0])
            with self.assertRaises(GameError) as caught:
                game.finish(answer)
            self.assertEqual(str(caught.exception), MESSAGES["answer"])
        game = fixed(SMALL[0])
        game.finish(1)
        for later in (lambda: game.finish(1), lambda: game.public(None), lambda: game.root("4")):
            with self.assertRaisesRegex(GameError, "already closed"):
                later()

    def test_fixed_values_are_checked(self):
        case = SMALL[0]
        for changes, message in (({"q": 19}, "must differ"), ({"p": 17}, "3 modulo 4"), ({"p": 15}, "must be prime"),
                                 ({"representative": 19}, "must be a unit"), ({"pseudosquare": 2}, "wrong class")):
            with self.assertRaisesRegex(GameError, message):
                fixed(case, **changes)


class Runner(unittest.TestCase):
    def test_solution_control_and_starter_files(self):
        for case in CASES:
            self.assertTrue(play(SOLUTION, fixed(case)).won)
            self.assertEqual(play(CONTROL, fixed(case)).guess, 1)
            self.assertEqual(play(STARTER, fixed(case)).guess, 0)
        self.assertIn("# TODO", STARTER)

    @unittest.skipUnless(PAGE.exists(), "the page's source is not part of the downloaded kit")
    def test_starter_and_solution_are_the_page_text(self):
        page = PAGE.read_text(encoding="utf-8")
        for name, text in (("PYTHON_STARTER", STARTER), ("PYTHON_ROOT_ATTACK", SOLUTION)):
            found = re.search(r"export const " + name + r" = `(.*?)`;", page, re.S)
            self.assertIsNotNone(found, name)
            self.assertEqual(found.group(1), text, name)

    def test_the_program_gets_only_public_and_root(self):
        for body, message in [
            ("return oracle._bit", "The oracle has no method '_bit'. This game offers: public, root."),
            ("return oracle.finish(1)", "The oracle has no method 'finish'. This game offers: public, root."),
            ("oracle._bit = 1\nreturn 1", "The oracle is read-only."),
            ("return sorted(dir(oracle)) == ['public', 'root'] and 2", "must return the number 0 or 1."),
        ]:
            self.assertTrue(stopped(program(body), fixed(SMALL[1])).endswith(message), body)

    def test_the_game_is_not_in_the_program_process(self):
        search = (
            "import gc, sys\n"
            "def found():\n"
            "    for value in gc.get_objects():\n"
            "        if type(value).__name__ == 'ResidueGame':\n"
            "            return True\n"
            "        if isinstance(value, dict) and isinstance(value.get('_p'), int) and isinstance(value.get('_bit'), int) and isinstance(value.get('_x'), int):\n"
            "            return True\n"
            "    frame = sys._getframe()\n"
            "    while frame is not None:\n"
            "        if any(type(v).__name__ == 'ResidueGame' for v in frame.f_locals.values()):\n"
            "            return True\n"
            "        frame = frame.f_back\n"
            "    return False\n"
        )
        cheat = search + "def adversary(oracle) -> int:\n    return 1 if found() else 0\n"
        for case in SMALL:  # the search finds nothing, so the program answers 0
            self.assertEqual(play(cheat, fixed(case)).guess, 0)
        # The same search does find a game that lives in its own process.
        namespace = {}
        exec(compile(search, "search.py", "exec"), namespace)
        game = fixed(SMALL[0])
        self.assertTrue(namespace["found"]())
        del game

    def test_page_conversions(self):
        self.assertTrue(play(program("oracle.public([])\nreturn True"), fixed(SMALL[1])).won)
        self.assertTrue(play(program("oracle.public(None)\nreturn False"), fixed(SMALL[0])).won)
        self.assertTrue(play(program("oracle.root(('4'))\nreturn 0"), fixed(SMALL[0])).won)

    def test_refusals_end_the_game_even_when_caught(self):
        cases = [
            ("try:\n    oracle.root(oracle.public()['x'])\nexcept Exception:\n    pass\nreturn 1", MESSAGES["rootSquare"]),
            ("oracle.public()\ntry:\n    oracle.public()\nexcept Exception:\n    pass\nreturn 1", MESSAGES["publicOnce"]),
            ("try:\n    oracle.root('4')\n    oracle.root('9')\nexcept Exception:\n    pass\nreturn 1", MESSAGES["rootOnce"]),
            ("oracle.root(4)\nreturn 1", MESSAGES["rootFormat"]),
            ("oracle.root('4', '9')\nreturn 1", MESSAGES["rootFormat"]),
            ("oracle.root()\nreturn 1", MESSAGES["rootFormat"]),
            ("oracle.public('n')\nreturn 1", MESSAGES["publicArgument"]),
            ("oracle.root('1' * 16385)\nreturn 1", "Wire string exceeds the length limit."),
            ("oracle.root('1' * 16384)\nreturn 1", MESSAGES["rootRange"]),
            ("try:\n    oracle.root(2 ** 60)\nexcept Exception:\n    pass\nreturn 1", "is too large to send"),
            ("return 1.0", "adversary(oracle) must return the number 0 or 1."),
            ("return 2", "adversary(oracle) must return the number 0 or 1."),
            ("return '1'", "adversary(oracle) must return the number 0 or 1."),
            ("pass", "finished without returning anything"),
            ("raise ValueError('student test failure')", "Line 2: ValueError: student test failure"),
            ("raise SystemExit(0)", "SystemExit"),
        ]
        for case in SMALL:
            for body, message in cases:
                if case["bit"] == 0 and message == MESSAGES["rootSquare"]:
                    continue  # x is a square in this world: the root is returned and the game goes on
                self.assertIn(message, stopped(program(body), fixed(case)), body)

    def test_asking_for_the_root_of_x_gives_no_wins(self):
        # In the square world root(x) is allowed; in the pseudosquare world it stops the run.
        probe = program("try:\n    oracle.root(oracle.public()['x'])\n    return 0\nexcept Exception:\n    return 1")
        self.assertTrue(play(probe, fixed(SMALL[0])).won)
        self.assertEqual(stopped(probe, fixed(SMALL[1])), MESSAGES["rootSquare"])

    def test_search_without_the_oracle_finds_no_factor(self):
        trial_division = program(
            "view = oracle.public()\nn, x = int(view['n']), int(view['x'])\nd = 3\n"
            "while d < 200_000:\n    if n % d == 0:\n        return 1 if pow(x, (d - 1) // 2, d) != 1 else 0\n    d += 2\n"
            "return 0"
        )
        for case in FULL:
            self.assertEqual(play(trial_division, fixed(case)).guess, 0)

    def test_async_programs_must_await(self):
        awaited = "async def adversary(oracle) -> int:\n    view = await oracle.public()\n    return 1\n"
        self.assertTrue(play(awaited, fixed(SMALL[1])).won)
        forgot = "async def adversary(oracle) -> int:\n    oracle.public()\n    return 1\n"
        self.assertIn("Await every oracle call", stopped(forgot, fixed(SMALL[1])))

    def test_time_limit(self):
        slow = program("import time\ntime.sleep(2)\nreturn 0")
        self.assertIn("took longer than 0.5 seconds", stopped(slow, fixed(SMALL[0]), time_limit=0.5))
        self.assertTrue(play(slow, fixed(SMALL[0]), time_limit=3).won)

    def test_summary_counts_both_worlds(self):
        outcomes = [fixed(SMALL[1]).finish(1), fixed(SMALL[1]).finish(1), fixed(SMALL[0]).finish(0), fixed(SMALL[0]).finish(1)]
        lines = run_game.summary("residue-root-oracle", outcomes)
        self.assertEqual(lines[0], "residue-root-oracle: 3/4 wins, success rate 75.00%")
        self.assertTrue(lines[1].startswith("signed advantage 2 x success - 1 = +0.5000"))
        self.assertIn("bit 1: 2 games, guess 0 in 0, guess 1 in 2", lines)
        self.assertIn("bit 0: 2 games, guess 0 in 1, guess 1 in 1", lines)

    def test_run_game_as_a_command(self):
        def command(*arguments):
            return subprocess.run(
                [sys.executable, str(ROOT / "run_game.py"), *arguments],
                capture_output=True, text=True, cwd=tempfile.gettempdir(), timeout=120,
                env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"},
            )

        result = command(str(ROOT / "solutions" / "root_attack.py"), "--trials", "12")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("residue-root-oracle: 12/12 wins, success rate 100.00%", result.stdout)
        self.assertEqual(result.stdout.count("WIN "), 12)
        with tempfile.TemporaryDirectory() as folder:
            cheat = Path(folder) / "cheat.py"
            cheat.write_text(program("return oracle._bit"), encoding="utf-8")
            refused = command(str(cheat), "--trials", "3")
        self.assertEqual(refused.returncode, 1)
        self.assertIn("game 1 stopped: Line 2: AttributeError: The oracle has no method '_bit'", refused.stdout)
        self.assertIn("never counted as a loss", refused.stdout)
        self.assertNotEqual(command(str(ROOT / "solutions" / "root_attack.py"), "--trials", "0").returncode, 0)


if __name__ == "__main__":
    unittest.main()
