from math import gcd


def jacobi(a, n):
    """The Jacobi symbol (a/n) for odd n > 0. It needs only n, not p and q."""
    a %= n
    sign = 1
    while a:
        while a % 2 == 0:
            a //= 2
            if n % 8 in (3, 5):
                sign = -sign
        a, n = n, a
        if a % 4 == 3 and n % 4 == 3:
            sign = -sign
        a %= n
    return sign if n == 1 else 0


def adversary(oracle) -> int:
    view = oracle.public()
    n = int(view["n"])
    x = int(view["x"])

    # 1. Find a number a with Jacobi symbol -1. Then neither a nor -a is a square.
    a = 2
    while gcd(a, n) != 1 or jacobi(a, n) != -1:
        a += 1

    # 2. Ask for the square root r of a * a that is itself a square.
    #    r is not a or -a, so r = a modulo one prime and r = -a modulo the other.
    r = int(oracle.root(str(a * a % n)))

    # 3. So r - a is a multiple of exactly one of the two primes: gcd finds it.
    p = gcd(r - a, n)
    q = n // p

    # 4. With p and q, Euler's criterion decides: x is a square modulo n
    #    only if it is a square modulo p and modulo q.
    square = pow(x, (p - 1) // 2, p) == 1 and pow(x, (q - 1) // 2, q) == 1
    return 0 if square else 1
