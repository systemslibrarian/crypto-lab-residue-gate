"""Public constructor for the Residue Gate Challenge kit."""

from labkit.game import ResidueGame, fixture_public


def create_game():
    return ResidueGame()


__all__ = ["create_game", "fixture_public"]
