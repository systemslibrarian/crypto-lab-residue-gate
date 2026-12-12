def adversary(oracle) -> int:
    view = oracle.public()
    n = int(view["n"])
    x = int(view["x"])
    _ = (n, x)
    return 0
