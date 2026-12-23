"""The game of this kit: create_game() makes one fresh game, as the page does for every game.

run_game.py calls create_game() and keeps the game in its own process. Your
program only gets an oracle with two methods, public and root.
"""

from labkit.game import MESSAGES, MODULUS_BITS, PRIME_BITS, GameError, ResidueGame, fixture_public

EXERCISES = ("residue-root-oracle",)


def create_game(exercise="residue-root-oracle"):
    """A fresh game: a new fair bit, two new 128-bit Blum primes and new random values."""
    if exercise not in EXERCISES:
        raise ValueError(f"Unknown exercise {exercise!r}; this kit has {', '.join(EXERCISES)}.")
    return ResidueGame()


__all__ = ["EXERCISES", "MESSAGES", "MODULUS_BITS", "PRIME_BITS", "GameError", "ResidueGame", "create_game", "fixture_public"]
