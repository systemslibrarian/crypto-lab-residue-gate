def _gcd(a, b):
    while b:
        a, b = b, a % b
    return abs(a)


def _jacobi(a, n):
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
    a = 2
    while _gcd(a, n) != 1 or _jacobi(a, n) != -1:
        a += 1
    root = int(oracle.root(str((a * a) % n)))
    factor = _gcd(root - a, n)
    if factor in (1, n):
        factor = _gcd(root + a, n)
    other = n // factor
    is_residue = pow(x, (factor - 1) // 2, factor) == 1
    is_residue = is_residue and pow(x, (other - 1) // 2, other) == 1
    return 0 if is_residue else 1
