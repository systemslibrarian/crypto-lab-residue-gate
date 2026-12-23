# Residue Gate Challenge: the Python kit

This kit is the page's Challenge on your own computer. It needs Python 3.10 or
newer and nothing else.

## Start here

```bash
python run_game.py starters/adversary.py              # the starter: about half right
python run_game.py solutions/root_attack.py --trials 100   # the worked attack
python -m unittest discover -s tests                  # the kit's own tests
```

Write your program in a file with `def adversary(oracle) -> int:` and run it
with `python run_game.py yourfile.py`. `--trials` sets the number of games
(default 50).

## The game

In every game the lab draws two new primes p and q of 128 bits each, both
3 modulo 4 (Blum primes). n = p · q has 256 bits. Then it tosses a fair coin:

- bit 0: x = r² mod n for a new random r, so x is a **square** modulo n;
- bit 1: x = r² · z mod n, where z is a square modulo neither prime, so x is a
  **pseudosquare**.

Both kinds of x have Jacobi symbol +1, so the Jacobi symbol, which anyone can
compute from n alone, does not tell them apart. With p and q the question is
easy: x is a square modulo n only if it is a square modulo p and modulo q.

Your program gets an `oracle` with two methods:

- `oracle.public()` returns `{"n": str, "x": str, "modulus_bits": 256}`.
  n and x are decimal strings: use `int(...)`. Call it once.
- `oracle.root(str(c))` returns `str(r)`: the square root of c modulo n that is
  itself a square (the breakable rule of experiment 5, Break the oracle, on
  the page). Call it once.
  c must be a decimal string with no sign, spaces or leading zeros, with
  0 < c < n, gcd(c, n) = 1, and c must be a square modulo n: send `a * a % n`
  for a number a that you chose.

Return the integer `0` if x is a square or `1` if x is a pseudosquare.
`True` and `False` count as 1 and 0, as on the page.

You win a game when your answer equals the hidden bit. The program that always
answers 0 wins about half of the games. Before you run the worked attack,
predict its success rate.

## The rules

These are the page's rules:

- Your program runs in a separate Python process. It sees only `public` and
  `root`; p, q and the hidden bit stay in the game's process.
- Each game starts your program again from a fresh start and may take at most
  4 seconds.
- The first broken rule (a second call, a wrong input, an error in your
  program or the time limit) stops the game and the whole batch, even if your
  program catches the error. Such a game is never counted as a win or a loss.
  The message says what went wrong; the words are the page's words.
- Numbers larger than 2^53 − 1 cannot be sent: send them as decimal strings,
  as `root` expects.
- The helpers of the page (`hex`, `xor`, `blocks`, `concat`, `equal`,
  `complement`, `fill`) are in scope here too. This game does not need them.

## What is in the kit

- `run_game.py`: plays games and prints the success rate, the signed
  advantage (2 × success rate − 1) and the guesses in each world, as the page does.
- `starters/adversary.py`: the starter from the page.
- `solutions/root_attack.py`: the worked attack from the page, with comments.
- `oracle.py` and `labkit/game.py`: the game. `labkit/helpers.py`: the helpers.
- `fixtures/vectors.json`: fixed games that the page's tests and these tests
  both reproduce. `fixtures/messages.json`: the refusal messages of both.
- `tests/test_kit.py`: tests of the game, its rules and `run_game.py`.

The 256-bit modulus is far smaller than the 2048-bit session key of the page's
experiments. It is large enough that searching for a factor without the oracle
(trial division, Pollard's rho, a table of moduli) does not work in 4 seconds.
The game shows one attack on one deliberately breakable oracle; it is not a
claim about any real system.
