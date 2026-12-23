"""The Residue Gate game, written again in Python for the take-home kit.

It follows src/residue-challenge.ts on the page: the same sizes, the same
order of checks and the same words. run_game.py keeps every game in its own
process; your program only gets an oracle with public and root.
"""

import json
import re
import secrets
from dataclasses import dataclass, field
from pathlib import Path

PRIME_BITS = 128
MODULUS_BITS = 2 * PRIME_BITS

# The words a student sees: the same file is checked against the page's text.
MESSAGES = json.loads((Path(__file__).resolve().parents[1] / "fixtures" / "messages.json").read_text(encoding="utf-8"))

_DECIMAL = re.compile(r"(?:0|[1-9][0-9]*)")


class GameError(Exception):
    """A broken rule. It ends the game; the game is never scored."""


def _gcd(a, b):
    a, b = abs(a), abs(b)
    while b:
        a, b = b, a % b
    return a


def legendre(value, prime):
    """Euler's criterion: 1 for a square, -1 for a non-square, 0 for a multiple of the prime."""
    result = pow(value % prime, (prime - 1) // 2, prime)
    return -1 if result == prime - 1 else result


def is_probable_prime(n, rounds=40):
    """Miller-Rabin with random bases."""
    if n < 5:
        return n in (2, 3)
    if n % 2 == 0:
        return False
    d, s = n - 1, 0
    while d % 2 == 0:
        d, s = d // 2, s + 1
    for _ in range(rounds):
        x = pow(2 + secrets.randbelow(n - 3), d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = x * x % n
            if x == n - 1:
                break
        else:
            return False
    return True


def blum_prime(bits=PRIME_BITS):
    """A fresh prime of exactly `bits` bits that is 3 modulo 4: the top two and the low two bits are set."""
    while True:
        value = secrets.randbits(bits) | (3 << (bits - 2)) | 3
        if is_probable_prime(value):
            return value


def _unit(n):
    while True:
        value = 1 + secrets.randbelow(n - 1)
        if _gcd(value, n) == 1:
            return value


def _pseudosquare(p, q):
    n = p * q
    while True:
        value = _unit(n)
        if legendre(value, p) == -1 and legendre(value, q) == -1:
            return value


def _crt(a, p, b, q):
    return (a + p * (((b - a) * pow(p, -1, q)) % q)) % (p * q)


def canonical_root(c, p, q):
    """The one square root of c modulo p*q that is itself a square (p and q are 3 modulo 4)."""
    rp, rq = pow(c, (p + 1) // 4, p), pow(c, (q + 1) // 4, q)
    roots = {_crt(sp * rp % p, p, sq * rq % q, q) for sp in (1, -1) for sq in (1, -1)}
    selected = [root for root in roots if root * root % (p * q) == c and legendre(root, p) == 1 and legendre(root, q) == 1]
    if len(selected) != 1:
        raise GameError(MESSAGES["rootSquare"])
    return selected[0]


def fixture_public(case):
    """The public view of a fixture case: n, x and the size of n."""
    p, q = int(case["p"]), int(case["q"])
    n = p * q
    square = int(case["representative"]) ** 2 % n
    z = int(case.get("pseudosquare", n - 1))
    x = square if case["bit"] == 0 else square * z % n
    return {"n": str(n), "x": str(x), "modulus_bits": n.bit_length()}


@dataclass
class Outcome:
    won: bool
    title: str
    detail: str
    bit: int
    guess: int
    queries: list = field(default_factory=list)


class ResidueGame:
    """One fresh game: a fair hidden bit, a new 256-bit Blum modulus and new random values.

    The keyword arguments are for tests only: they fix values that are normally fresh.
    """

    def __init__(self, p=None, q=None, bit=None, representative=None, pseudosquare=None):
        fixture = p is not None and q is not None
        if not fixture:
            p = blum_prime()
            q = blum_prime()
            while q == p:
                q = blum_prime()
        p, q = int(p), int(q)
        if p == q:
            raise GameError("The two Blum primes must differ.")
        if p % 4 != 3 or q % 4 != 3:
            raise GameError("Both factors must be 3 modulo 4.")
        if not is_probable_prime(p, 16) or not is_probable_prime(q, 16):
            raise GameError("Both factors must be prime.")
        n = p * q
        bit = secrets.randbelow(2) if bit is None else bit
        if type(bit) is not int or bit not in (0, 1):
            raise GameError("The hidden bit must be 0 or 1.")
        r = _unit(n) if representative is None else int(representative)
        if not 0 < r < n or _gcd(r, n) != 1:
            raise GameError("Challenge representative must be a unit.")
        if pseudosquare is not None:
            z = int(pseudosquare)
        else:  # as on the page: a fixture uses n - 1, a fresh game a fresh random pseudosquare
            z = n - 1 if fixture else _pseudosquare(p, q)
        if legendre(z, p) != -1 or legendre(z, q) != -1:
            raise GameError("Challenge pseudosquare has the wrong class.")
        square = r * r % n
        self._p, self._q, self._n, self._bit = p, q, n, bit
        self._x = square if bit == 0 else square * z % n
        self._public_calls = 0
        self._root_calls = 0
        self._closed = False
        self._failure = None
        self._queries = []

    # The page sends no argument as [], one argument as itself and several as a list.

    def _check_open(self):
        if self._failure is not None:
            raise self._failure
        if self._closed:
            raise GameError(MESSAGES["closed"])

    def _fail(self, message):
        if self._failure is None:
            self._failure = GameError(message)
        raise self._failure

    def public(self, argument=None):
        """n and x as decimal strings, and the size of n. Once per game."""
        self._check_open()
        if not (argument is None or (isinstance(argument, list) and len(argument) == 0)):
            self._fail(MESSAGES["publicArgument"])
        if self._public_calls >= 1:
            self._fail(MESSAGES["publicOnce"])
        self._public_calls += 1
        self._queries.append({"method": "public", "input": "none", "output": f"n={self._n}; x={self._x}; Jacobi(x,n)=+1"})
        return {"n": str(self._n), "x": str(self._x), "modulus_bits": self._n.bit_length()}

    def root(self, argument):
        """The square root of c that is itself a square, as a decimal string. Once per game."""
        self._check_open()
        if self._root_calls >= 1:
            self._fail(MESSAGES["rootOnce"])
        self._root_calls += 1
        if type(argument) is not str or not _DECIMAL.fullmatch(argument):
            self._fail(MESSAGES["rootFormat"])
        # More digits than n means at least n (no leading zeros). Checking the length first also
        # keeps Python's limit on very long int() conversions out of the way, as on the page.
        if len(argument) > len(str(self._n)) or not 0 < int(argument) < self._n:
            self._fail(MESSAGES["rootRange"])
        c = int(argument)
        if _gcd(c, self._n) != 1:
            self._fail(MESSAGES["rootUnit"])
        if legendre(c, self._p) != 1 or legendre(c, self._q) != 1:
            self._fail(MESSAGES["rootSquare"])
        root = canonical_root(c, self._p, self._q)
        self._queries.append({"method": "root", "input": f"c={c}", "output": f"r={root} (the square root of c that is itself a square)"})
        return str(root)

    def finish(self, answer):
        """Score the answer once: 0 for a square, 1 for a pseudosquare."""
        self._check_open()
        # run_game.py turns True and False into 1 and 0 first, as the page's Python runner does.
        if type(answer) is not int or answer not in (0, 1):
            self._fail(MESSAGES["answer"])
        self._closed = True
        won = answer == self._bit
        return Outcome(
            won=won,
            title="Correct class" if won else "Incorrect class",
            detail=f"Your answer was {answer}; x was {'a square (0)' if self._bit == 0 else 'a pseudosquare (1)'}.",
            bit=self._bit,
            guess=answer,
            queries=list(self._queries),
        )
