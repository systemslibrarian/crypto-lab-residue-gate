# Residue Gate Challenge kit

Python 3.11+ mirrors the browser’s toy quadratic-residuosity game and uses only
the standard library.

```bash
python run_game.py solutions/root_attack.py --trials 50
python run_game.py starters/adversary.py --trials 100
python -m unittest discover -s tests -v
```

Define `def adversary(oracle) -> int:`. Call `public()` once to receive decimal
strings `n` and `x`, where `x` has Jacobi symbol positive. You may call
`root(str(c))` once with a unit square and receive its canonical
quadratic-residue root. Return exactly integer `0` for a quadratic residue or
`1` for a pseudosquare.

Every trial samples fresh distinct toy Blum primes, a fair class bit and fresh
representatives. The root attack succeeds exactly in this declared toy game;
an oracle-free constant guess succeeds with probability one half. The result is
not a claim that a production modulus can be factored without a root oracle.
