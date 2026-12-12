"""Native mirror of the Residue Gate distinguishing game."""

import secrets

BLUM_PRIMES = (7, 11, 19, 23, 31, 43, 47, 59)


class GameError(Exception):
    """A fail-closed game contract violation."""


def _gcd(a, b):
    while b:
        a, b = b, a % b
    return abs(a)


def _legendre(value, prime):
    result = pow(value % prime, (prime - 1) // 2, prime)
    return -1 if result == prime - 1 else result


def _unit(n):
    while True:
        value = 1 + secrets.randbelow(n - 1)
        if _gcd(value, n) == 1:
            return value


def _pseudosquare(p, q):
    n = p * q
    while True:
        value = _unit(n)
        if _legendre(value, p) == -1 and _legendre(value, q) == -1:
            return value


def _crt(a, p, b, q):
    return (a + p * (((b - a) * pow(p, -1, q)) % q)) % (p * q)


def _canonical_root(c, p, q):
    roots_p = (pow(c, (p + 1) // 4, p),)
    roots_q = (pow(c, (q + 1) // 4, q),)
    roots = {
        _crt(sp * roots_p[0] % p, p, sq * roots_q[0] % q, q)
        for sp in (1, -1)
        for sq in (1, -1)
    }
    selected = [root for root in roots if root * root % (p * q) == c and _legendre(root, p) == 1 and _legendre(root, q) == 1]
    if len(selected) != 1:
        raise GameError("No unique QR root; the ciphertext is not a square.")
    return selected[0]


def fixture_public(case):
    p, q = case["p"], case["q"]
    n = p * q
    square = case["representative"] ** 2 % n
    z = case.get("pseudosquare", n - 1)
    x = square if case["bit"] == 0 else square * z % n
    return {"n": str(n), "x": str(x), "modulus_bits": n.bit_length()}


class ResidueGame:
    """One fresh fair-bit root-oracle classification experiment."""

    def __init__(self, p=None, q=None, bit=None, representative=None, pseudosquare=None):
        if p is None:
            p = secrets.choice(BLUM_PRIMES)
        if q is None:
            q = secrets.choice(tuple(value for value in BLUM_PRIMES if value != p))
        if p == q or p % 4 != 3 or q % 4 != 3:
            raise GameError("The factors must be distinct Blum primes.")
        self.p, self.q, self.n = p, q, p * q
        self.bit = secrets.randbits(1) if bit is None else bit
        if type(self.bit) is not int or self.bit not in (0, 1):
            raise GameError("The fixture bit must be 0 or 1.")
        self.representative = _unit(self.n) if representative is None else representative
        if type(self.representative) is not int or not 0 < self.representative < self.n or _gcd(self.representative, self.n) != 1:
            raise GameError("Challenge representative must be a unit.")
        self.z = _pseudosquare(p, q) if pseudosquare is None else pseudosquare
        if _legendre(self.z, p) != -1 or _legendre(self.z, q) != -1:
            raise GameError("Challenge pseudosquare has the wrong class.")
        square = self.representative * self.representative % self.n
        self.x = square if self.bit == 0 else square * self.z % self.n
        self.public_calls = 0
        self.root_calls = 0
        self.closed = False
        self.failure = None

    def _fail(self, error):
        if self.failure is None:
            self.failure = error if isinstance(error, GameError) else GameError(str(error))
        raise self.failure

    def _open(self):
        if self.failure is not None:
            raise self.failure
        if self.closed:
            raise GameError("This game is already closed.")

    def public(self, raw=None):
        self._open()
        try:
            if raw is not None:
                raise GameError("public takes no argument.")
            if self.public_calls >= 1:
                raise GameError("public may be called once.")
            self.public_calls += 1
            return {"n": str(self.n), "x": str(self.x), "modulus_bits": self.n.bit_length()}
        except Exception as error:
            self._fail(error)

    def root(self, raw):
        self._open()
        try:
            if self.root_calls >= 1:
                raise GameError("root may be called once.")
            self.root_calls += 1
            if type(raw) is not str or not raw.isascii() or not raw.isdigit() or (len(raw) > 1 and raw[0] == "0"):
                raise GameError("root expects one canonical non-negative decimal string.")
            c = int(raw)
            if not 0 < c < self.n:
                raise GameError("root input must lie strictly between zero and n.")
            if _gcd(c, self.n) != 1:
                raise GameError("root input must be a unit modulo n.")
            return str(_canonical_root(c, self.p, self.q))
        except Exception as error:
            self._fail(error)

    def finish(self, answer):
        self._open()
        if type(answer) is not int or answer not in (0, 1):
            self._fail(GameError("Return exactly integer 0 for a residue or 1 for a pseudosquare."))
        self.closed = True
        return answer == self.bit
