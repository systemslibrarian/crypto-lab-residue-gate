def adversary(oracle) -> int:
    view = oracle.public()          # call it once
    n = int(view["n"])              # n = p * q has 256 bits; p and q are secret
    x = int(view["x"])              # the Jacobi symbol of x is +1
    print("n has", n.bit_length(), "bits")
    # You may call oracle.root(str(c)) once. c must be a square modulo n,
    # for example c = a * a % n for a number a that you choose.
    # It returns str(r): the square root of c that is itself a square.
    # TODO: use one root query to decide whether x is a square.
    return 0                        # 0 = square, 1 = pseudosquare
