#!/usr/bin/env python3
"""Play the Residue Gate Challenge on your own computer and count the wins.

    python run_game.py starters/adversary.py
    python run_game.py solutions/root_attack.py --trials 100

As on the page, your program runs in a separate Python process. It gets an
`oracle` with two methods, public and root, and nothing else: the primes p and
q and the hidden bit stay in this process. Each game may take at most 4 seconds.
The first broken rule ends the game and the whole batch, even when your program
catches the error, and it is never counted as a loss.
"""

import argparse
import json
import math
import os
import queue
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
TIME_LIMIT = 4.0          # seconds per game, as on the page
START_LIMIT = 60.0        # seconds for the separate Python process to start
MAX_TRIALS = 10_000
METHODS = ("public", "root")
ENTRY_POINTS = ("adversary", "forge", "recover", "predict", "build_input", "attack")
PENDING_MESSAGE = "Await every oracle call before returning your result."


# ─── the separate process that runs your program ────────────────────────────

def child_main():
    """Run student programs, one game at a time, and talk to the game only through JSON lines."""
    import asyncio
    import inspect
    import io
    import traceback

    from labkit import helpers

    # Protocol lines use copies of the original stdin and stdout. Your print() goes to the
    # terminal (stderr), and input() reads nothing.
    link_in = os.fdopen(os.dup(0), "r", encoding="utf-8")
    link_out = os.fdopen(os.dup(1), "w", encoding="utf-8")
    os.dup2(2, 1)
    null = os.open(os.devnull, os.O_RDONLY)
    os.dup2(null, 0)
    sys.stdin = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
    sys.stdout = sys.stderr

    def send(message):
        link_out.write(json.dumps(message) + "\n")
        link_out.flush()

    def receive():
        line = link_in.readline()
        if not line:
            raise SystemExit(0)
        return json.loads(line)

    safe_int = 2**53 - 1
    filename = "<your program>"

    class StudentError(Exception):
        """An error whose message is already written for the student."""

    def encode(value, depth=0):
        """The page's conversion: plain values only, bytes as hex."""
        if depth > 8:
            raise StudentError("Your result is nested too deeply (more than 8 levels).")
        if value is None or isinstance(value, bool):
            return value
        if isinstance(value, str):
            return str.__str__(value)
        if isinstance(value, int):
            if abs(value) > safe_int:
                raise StudentError(f"The number {value} is too large to send; send bytes instead, e.g. value.to_bytes(16, 'big').")
            return int.__int__(value)
        if isinstance(value, float):
            if value != value or value in (float("inf"), float("-inf")):
                raise StudentError("Numbers sent to the lab must be finite.")
            return float.__float__(value)
        if isinstance(value, (bytes, bytearray, memoryview)):
            return {"__bytes__": bytes(value).hex()}
        if isinstance(value, (list, tuple)):
            return [encode(item, depth + 1) for item in value]
        if isinstance(value, dict):
            out = {}
            for key, item in value.items():
                if not isinstance(key, str) or key == "__bytes__":
                    raise StudentError(f"Dictionary keys must be plain strings, such as 'message' and 'tag'; got {key!r}.")
                out[str.__str__(key)] = encode(item, depth + 1)
            return out
        if inspect.isawaitable(value):
            raise StudentError("You passed or returned a coroutine. Oracle calls must be awaited: y = await oracle.f(m).")
        raise StudentError(f"The lab cannot send a value of type {type(value).__name__}. Use bytes, int, str, list or dict.")

    def decode(value):
        if isinstance(value, list):
            return [decode(item) for item in value]
        if isinstance(value, dict):
            if set(value) == {"__bytes__"}:
                return bytes.fromhex(value["__bytes__"])
            return {key: decode(item) for key, item in value.items()}
        return value

    def describe(error):
        if isinstance(error, StudentError):
            return str(error)[:500]
        line = None
        if isinstance(error, SyntaxError) and error.filename == filename:
            line = error.lineno
        else:
            for frame in reversed(traceback.extract_tb(error.__traceback__)):
                if frame.filename == filename:
                    line = frame.lineno
                    break
        text = f"{type(error).__name__}: {error}"
        return (f"Line {line}: {text}" if line is not None else text)[:500]

    def play_one(source):
        failures = []
        pending = set()

        def query(name, argument):
            try:
                send({"type": "query", "method": name, "argument": encode(argument)})
                reply = receive()
            except BaseException as error:
                failures.append(error)
                raise
            return decode(reply["value"])

        class Oracle:
            """Your view of the game: public and root, and nothing else."""

            __slots__ = ()

            def __getattr__(self, name):
                if name not in METHODS:
                    raise AttributeError(f"The oracle has no method {name!r}. This game offers: {', '.join(METHODS)}.")
                return lambda *args: query(name, args[0] if len(args) == 1 else list(args))

            def __setattr__(self, name, value):
                raise AttributeError("The oracle is read-only.")

            def __dir__(self):
                return list(METHODS)

            def __repr__(self):
                return f"<oracle: {', '.join(METHODS)}>"

        class AsyncOracle(Oracle):
            __slots__ = ()

            def __getattr__(self, name):
                method = Oracle.__getattr__(self, name)

                def call(*args):
                    async def complete():
                        try:
                            return method(*args)
                        finally:
                            pending.discard(awaitable)

                    awaitable = complete()
                    pending.add(awaitable)
                    return awaitable

                return call

        try:
            namespace = {"__name__": "__student__"}
            namespace.update({name: getattr(helpers, name) for name in helpers.__all__})
            exec(compile(source, filename, "exec"), namespace)
            entry = next((name for name in ENTRY_POINTS if callable(namespace.get(name))), None)
            if entry is None:
                raise StudentError("Define the exercise's entry point, def adversary(oracle) -> int:, at the top level of your program.")
            program = namespace[entry]
            asynchronous = inspect.iscoroutinefunction(program)
            oracle = AsyncOracle() if asynchronous else Oracle()
            namespace["oracle"] = oracle
            result = program() if entry == "build_input" and not inspect.signature(program).parameters else program(oracle)
            if inspect.isawaitable(result):
                async def wait(awaitable):
                    return await awaitable
                result = asyncio.run(wait(result))
            if failures:
                raise failures[0]
            if pending:
                raise StudentError(PENDING_MESSAGE)
            if result is None:
                raise StudentError(f"{entry}(oracle) finished without returning anything. End it with return 0 (square) or return 1 (pseudosquare).")
            if result is True or result is False:  # as on the page
                result = int(result)
            if not isinstance(result, int) or result not in (0, 1):
                raise StudentError(f"{entry}(oracle) must return the number 0 or 1.")
            return {"type": "done", "ok": True, "result": encode(result)}
        except BaseException as error:  # SystemExit and KeyboardInterrupt end the game too
            return {"type": "done", "ok": False, "message": describe(error)}
        finally:
            for awaitable in tuple(pending):
                if inspect.getcoroutinestate(awaitable) == inspect.CORO_CREATED:
                    awaitable.close()

    send({"type": "ready"})
    while True:
        message = receive()
        if message.get("type") != "run":
            return
        send(play_one(message["source"]))


# ─── this process: it holds every game ──────────────────────────────────────

class GameStopped(Exception):
    """A game ended as an error. The batch stops, and the game is not counted as a loss."""


def check_wire(value):
    """The page's size limits for one value sent to the lab, with the page's words."""
    total = 0
    nodes = 0

    def charge(amount):
        nonlocal total
        total += amount
        if total > 65_536:
            raise GameStopped("Wire value exceeds the total size limit.")

    def walk(item, depth):
        nonlocal nodes
        if depth > 8:
            raise GameStopped("Wire value exceeds the nesting limit.")
        nodes += 1
        if nodes > 8_192:
            raise GameStopped("Wire value exceeds the value-count limit.")
        if item is None or isinstance(item, bool):
            charge(1)
        elif isinstance(item, (int, float)):
            charge(8)
        elif isinstance(item, str):
            length = len(item.encode("utf-16-le", "surrogatepass")) // 2
            if length > 16_384:
                raise GameStopped("Wire string exceeds the length limit.")
            charge(length * 2)
        elif isinstance(item, bytes):
            if len(item) > 16_384:
                raise GameStopped("Wire byte array exceeds the length limit.")
            charge(len(item))
        elif isinstance(item, list):
            if len(item) > 4_096:
                raise GameStopped("Wire array exceeds the length limit.")
            charge(8)
            for element in item:
                walk(element, depth + 1)
        elif isinstance(item, dict):
            if len(item) > 128:
                raise GameStopped("Wire record exceeds the property-count limit.")
            charge(8)
            for key, element in item.items():
                if key in ("__proto__", "prototype", "constructor"):
                    raise GameStopped("Wire record contains an unsafe property key.")
                charge(len(key) * 2)
                walk(element, depth + 1)

    walk(value, 0)


def decode(value):
    if isinstance(value, list):
        return [decode(item) for item in value]
    if isinstance(value, dict):
        if set(value) == {"__bytes__"} and isinstance(value["__bytes__"], str):
            return bytes.fromhex(value["__bytes__"])
        return {key: decode(item) for key, item in value.items()}
    return value


class Runner:
    """One separate Python process for a batch, as the page keeps one Python worker."""

    def __init__(self, source, time_limit=TIME_LIMIT):
        self.source = source
        self.time_limit = time_limit
        self.process = subprocess.Popen(
            [sys.executable, str(HERE / "run_game.py"), "--child"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, cwd=str(HERE),
            text=True, encoding="utf-8", bufsize=1,
        )
        self.lines = queue.Queue()
        self.reader = threading.Thread(target=self._read, daemon=True)
        self.reader.start()
        if self._next(START_LIMIT, "Python did not start").get("type") != "ready":
            raise GameStopped("The separate Python process did not start correctly.")

    def _read(self):
        for line in self.process.stdout:
            self.lines.put(line)
        self.lines.put(None)

    def _next(self, seconds, late):
        try:
            line = self.lines.get(timeout=max(0.0, seconds))
        except queue.Empty:
            self.close()
            raise GameStopped(late) from None
        if line is None:
            self.close()
            raise GameStopped("Your program ended its Python process. Return 0 or 1 instead.")
        try:
            message = json.loads(line)
        except ValueError:
            self.close()
            raise GameStopped("The Python runner sent an invalid oracle request.") from None
        if not isinstance(message, dict):
            self.close()
            raise GameStopped("The Python runner sent an invalid oracle request.")
        return message

    def _send(self, message):
        self.process.stdin.write(json.dumps(message) + "\n")
        self.process.stdin.flush()

    def play(self, game):
        """Run the program once against `game` and return the game's Outcome."""
        deadline = time.monotonic() + self.time_limit
        late = f"Your program took longer than {self.time_limit:g} seconds in one game. The Python process was stopped."
        self._send({"type": "run", "source": self.source})
        queries = 0
        while True:
            message = self._next(deadline - time.monotonic(), late)
            if message.get("type") == "query":
                queries += 1
                try:
                    if queries > 1_024:
                        raise GameStopped("The Python runner sent an invalid oracle request.")
                    name = message.get("method")
                    if name not in METHODS:
                        raise GameStopped("Your program asked for an oracle method this game does not have.")
                    argument = message.get("argument")
                    check_wire(argument)
                    reply = getattr(game, name)(decode(argument))
                except Exception as error:  # the game is over at the first broken rule
                    self.close()
                    raise GameStopped(str(error)) from None
                self._send({"type": "reply", "value": reply})
            elif message.get("type") == "done":
                if not message.get("ok"):
                    self.close()
                    raise GameStopped(str(message.get("message", "Your program failed.")))
                try:
                    result = message.get("result")
                    check_wire(result)
                    return game.finish(decode(result))
                except Exception as error:
                    self.close()
                    raise GameStopped(str(error)) from None
            else:
                self.close()
                raise GameStopped("The Python runner sent an invalid oracle request.")

    def close(self):
        if self.process.poll() is None:
            self.process.kill()
        self.process.wait()
        self.reader.join(timeout=5)
        for stream in (self.process.stdin, self.process.stdout):
            try:
                stream.close()
            except OSError:
                pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()


def wilson(wins, trials):
    """The 95% Wilson interval for the success rate, as on the page."""
    z = 1.959963984540054
    rate = wins / trials
    scale = 1 + z * z / trials
    center = (rate + z * z / (2 * trials)) / scale
    radius = z * math.sqrt(rate * (1 - rate) / trials + z * z / (4 * trials * trials)) / scale
    return center - radius, center + radius


def summary(exercise, outcomes):
    """The page's numbers for one complete batch, as lines of text."""
    trials = len(outcomes)
    wins = sum(outcome.won for outcome in outcomes)
    rate = wins / trials
    low, high = wilson(wins, trials)
    lines = [
        f"{exercise}: {wins}/{trials} wins, success rate {100 * rate:.2f}%",
        f"signed advantage 2 x success - 1 = {2 * rate - 1:+.4f}, "
        f"Wilson 95% interval for advantage {max(-1.0, 2 * low - 1):+.4f} to {min(1.0, 2 * high - 1):+.4f}",
    ]
    worlds = {bit: [outcome.guess for outcome in outcomes if outcome.bit == bit] for bit in (0, 1)}
    for bit in (1, 0):
        guesses = worlds[bit]
        lines.append(f"bit {bit}: {len(guesses)} games, guess 0 in {guesses.count(0)}, guess 1 in {guesses.count(1)}")
    if worlds[0] and worlds[1]:
        gap = worlds[1].count(1) / len(worlds[1]) - worlds[0].count(1) / len(worlds[0])
        lines.append(f"signed conditional gap P(guess 1 | bit 1) - P(guess 1 | bit 0) = {gap:+.4f}")
    lines.append("A sample is not a proof. Compare it with your own calculation.")
    return lines


def main(argv=None):
    import oracle as lab

    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("program", type=Path, help="the Python file with def adversary(oracle) -> int:")
    parser.add_argument("--trials", type=int, default=50, help="how many fresh games to play (default 50)")
    args = parser.parse_args(argv)
    if not 1 <= args.trials <= MAX_TRIALS:
        parser.error(f"--trials must be from 1 to {MAX_TRIALS}")
    source = args.program.read_text(encoding="utf-8")
    exercise = lab.EXERCISES[0]

    outcomes = []
    try:
        with Runner(source) as runner:
            for number in range(1, args.trials + 1):
                outcome = runner.play(lab.create_game(exercise))
                outcomes.append(outcome)
                if args.trials <= 20:
                    print(f"game {number}: {'WIN ' if outcome.won else 'loss'}  {outcome.title}. {outcome.detail}")
    except GameStopped as stop:
        print(f"game {len(outcomes) + 1} stopped: {stop}")
        print(f"The batch stops here, as on the page: {len(outcomes)} games were completed, and a broken rule is never counted as a loss.")
        return 1
    for line in summary(exercise, outcomes):
        print(line)
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--child"]:
        child_main()
    else:
        sys.exit(main())
