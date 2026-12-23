import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gcd } from './nt/bigint';
import { jacobi } from './nt/jacobi';
import { legendre } from './nt/legendre';
import {
  classifyWithFactors,
  createResidueChallenge,
  fixturePublic,
  MESSAGES,
  MODULUS_BITS,
  PRIME_BITS,
  type ResidueFixture,
  type ResiduePlatform,
} from './residue-challenge';
import { PYTHON_ROOT_ATTACK, PYTHON_STARTER } from './student-challenge';

interface Fixture extends ResidueFixture {
  public: { n: string; x: string; modulus_bits: number };
  root_input: string;
  root: string;
  factor: number | string;
}

const fixtures = JSON.parse(readFileSync('python/fixtures/vectors.json', 'utf8')) as Fixture[];
const small = fixtures.filter((fixture) => fixture.public.n === '437');
const full = fixtures.filter((fixture) => fixture.public.modulus_bits === MODULUS_BITS);
const kitMessages = JSON.parse(readFileSync('python/fixtures/messages.json', 'utf8')) as Record<string, string>;
type Game = Awaited<ReturnType<typeof createResidueChallenge>>;

function seededPlatform(seed = 0x72_65_73_69): ResiduePlatform {
  let state = seed >>> 0;
  return {
    randomBytes(length: number): Uint8Array {
      const out = new Uint8Array(length);
      for (let index = 0; index < length; index += 1) {
        state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
        out[index] = state >>> 24;
      }
      return out;
    },
  };
}

/** The worked attack. With wantedJacobi = 1 it is the control: the key idea (Jacobi -1) removed. */
async function rootAttack(game: Game, wantedJacobi: -1 | 1 = -1): Promise<0 | 1> {
  const view = await game.oracles.public(undefined) as { n: string; x: string };
  const n = BigInt(view.n);
  const x = BigInt(view.x);
  let a = 2n;
  while (gcd(a, n) !== 1n || jacobi(a, n) !== wantedJacobi) a += 1n;
  const root = BigInt(await game.oracles.root(String(a * a % n)) as string);
  let factor = gcd(root - a, n);
  if (factor === 1n || factor === n) factor = gcd(root + a, n);
  const other = n / factor;
  const square = pow(x, (factor - 1n) / 2n, factor) === 1n && pow(x, (other - 1n) / 2n, other) === 1n;
  return square ? 0 : 1;
}

/** Factor n with the root oracle and return the factor, as the worked attack does. */
async function rootFactor(game: Game, n: bigint): Promise<bigint> {
  let a = 2n;
  while (gcd(a, n) !== 1n || jacobi(a, n) !== -1) a += 1n;
  const root = BigInt(await game.oracles.root(String(a * a % n)) as string);
  return gcd(root - a, n);
}

/** Pollard's rho with Floyd cycle finding, for a fixed number of steps. */
function rho(n: bigint, steps: number): bigint {
  for (let c = 1n; c <= 3n; c += 1n) {
    let a = 2n;
    let b = 2n;
    for (let step = 0; step < steps; step += 1) {
      a = (a * a + c) % n;
      b = (b * b + c) % n;
      b = (b * b + c) % n;
      const g = gcd(a - b, n);
      if (g === n) break;
      if (g > 1n) return g;
    }
  }
  return 1n;
}

function pow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n;
  base %= modulus;
  while (exponent) {
    if (exponent & 1n) result = result * base % modulus;
    base = base * base % modulus;
    exponent >>= 1n;
  }
  return result;
}

describe('Residue Gate Challenge fixtures', () => {
  it('reproduces the shared browser and native-Python fixture views and canonical root', async () => {
    expect(small).toHaveLength(2);
    expect(full).toHaveLength(2);
    for (const fixture of fixtures) {
      expect(fixturePublic(fixture)).toEqual(fixture.public);
      const game = await createResidueChallenge(fixture);
      expect(await game.oracles.public(undefined)).toEqual(fixture.public);
      const root = await game.oracles.root(fixture.root_input);
      expect(root).toBe(fixture.root);
      expect(gcd(BigInt(fixture.root) - 2n, BigInt(fixture.public.n))).toBe(BigInt(fixture.factor));
    }
  });

  it('keeps the public challenge Jacobi-positive while the hidden class follows the fair bit', () => {
    for (const fixture of fixtures) {
      const view = fixturePublic(fixture);
      expect(jacobi(BigInt(view.x), BigInt(view.n))).toBe(1);
      expect(classifyWithFactors(BigInt(view.x), BigInt(fixture.p), BigInt(fixture.q))).toBe(fixture.bit);
    }
    expect(small.map((fixture) => fixturePublic(fixture).x)).toEqual(['25', '412']);
  });

  it('lets the independently written root attack classify every fixture exactly', async () => {
    for (const fixture of fixtures) {
      const game = await createResidueChallenge(fixture);
      const answer = await rootAttack(game);
      expect((await game.finish(answer)).won).toBe(true);
    }
  });

  it('the control without the Jacobi -1 idea never finds a factor and so answers 1 every time', async () => {
    for (const fixture of fixtures) {
      const game = await createResidueChallenge(fixture);
      const answer = await rootAttack(game, 1);
      expect(answer).toBe(1);
      expect((await game.finish(answer)).won).toBe(fixture.bit === 1);
    }
    // The Python control in the browser test is the worked program with this one change.
    expect(PYTHON_ROOT_ATTACK.split('jacobi(a, n) != -1')).toHaveLength(2);
    expect(PYTHON_STARTER).toContain('# TODO');
  });

  it('gives an oracle-free constant guess exact one-half success under the paired fair prior', async () => {
    let wins = 0;
    for (const fixture of fixtures) {
      const game = await createResidueChallenge(fixture);
      wins += Number((await game.finish(0)).won);
    }
    expect(wins / fixtures.length).toBe(0.5);
  });

  it('samples both fresh classes while the root attack wins every generated game', async () => {
    const attackedPlatform = seededPlatform();
    for (let trial = 0; trial < 64; trial += 1) {
      const game = await createResidueChallenge(undefined, attackedPlatform);
      expect((await game.finish(await rootAttack(game))).won).toBe(true);
    }

    const controlPlatform = seededPlatform();
    let constantWins = 0;
    for (let trial = 0; trial < 64; trial += 1) {
      const game = await createResidueChallenge(undefined, controlPlatform);
      constantWins += Number((await game.finish(0)).won);
    }
    expect(constantWins).toBeGreaterThan(16);
    expect(constantWins).toBeLessThan(48);
  });
});

describe('Residue Gate Challenge size and randomness', () => {
  afterEach(() => vi.restoreAllMocks());

  it('draws two fresh 128-bit Blum primes for a 256-bit n in every game', async () => {
    expect(PRIME_BITS).toBe(128);
    expect(MODULUS_BITS).toBe(256);
    const moduli = new Set<string>();
    const primes = new Set<bigint>();
    for (let trial = 0; trial < 6; trial += 1) {
      const game = await createResidueChallenge();
      const view = await game.oracles.public(undefined) as { n: string; x: string; modulus_bits: number };
      const n = BigInt(view.n);
      expect(view.modulus_bits).toBe(MODULUS_BITS);
      expect(n.toString(2)).toHaveLength(MODULUS_BITS);
      const p = await rootFactor(game, n);
      const q = n / p;
      expect(p * q).toBe(n);
      for (const prime of [p, q]) {
        expect(prime.toString(2)).toHaveLength(PRIME_BITS);
        expect(prime % 4n).toBe(3n);
      }
      expect(p).not.toBe(q);
      moduli.add(view.n);
      primes.add(p).add(q);
    }
    expect(moduli.size).toBe(6);
    expect(primes.size).toBe(12);
  });

  it('draws every fresh game from crypto.getRandomValues', async () => {
    const lengths: number[] = [];
    const original = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
    vi.spyOn(globalThis.crypto, 'getRandomValues').mockImplementation(<T extends ArrayBufferView | null>(array: T): T => {
      lengths.push(array?.byteLength ?? 0);
      return original(array as never) as T;
    });
    await createResidueChallenge();
    // 1 byte for the hidden bit and 32 bytes for each value below n come from the game's own draws.
    expect(lengths).toContain(1);
    expect(lengths).toContain(MODULUS_BITS / 8);
    expect(lengths).toContain(PRIME_BITS / 8);
  });

  it('search without the root oracle finds no factor of a fresh n', async () => {
    for (let trial = 0; trial < 4; trial += 1) {
      const game = await createResidueChallenge();
      const n = BigInt((await game.oracles.public(undefined) as { n: string }).n);
      for (let d = 3n; d < 20_000n; d += 2n) expect(n % d).not.toBe(0n);
      expect(rho(n, 4_000)).toBe(1n);
    }
  });
});

describe('Residue Gate Challenge contract', () => {
  it('exposes no factor or hidden class and budgets public and root to one call each', async () => {
    const game = await createResidueChallenge(fixtures[0]);
    const view = await game.oracles.public(undefined) as Record<string, unknown>;
    expect(Object.keys(view).sort()).toEqual(['modulus_bits', 'n', 'x']);
    await expect(game.oracles.public(undefined)).rejects.toThrow('public may be called once');
    await expect(game.oracles.root('4')).rejects.toThrow('public may be called once');

    const rootGame = await createResidueChallenge(fixtures[0]);
    expect(await rootGame.oracles.root('4')).toBe('416');
    await expect(rootGame.oracles.root('4')).rejects.toThrow('root may be called once');

    const bridge = await createResidueChallenge(fixtures[0]);
    expect(await bridge.oracles.public([])).toEqual(fixtures[0]!.public);
    const malformed = await createResidueChallenge(fixtures[0]);
    await expect(malformed.oracles.public('unexpected')).rejects.toThrow('public takes no argument');
  });

  it('refuses malformed, non-unit and non-square root inputs with sticky failures', async () => {
    // At n = 437 = 19 * 23: 2 is a square modulo 23 only, 5 modulo 19 only, 10 modulo neither.
    expect([2n, 5n, 10n].map((c) => [legendre(c, 19n), legendre(c, 23n)])).toEqual([[-1, 1], [1, -1], [-1, -1]]);
    const cases: [unknown, string][] = [
      [4, MESSAGES.rootFormat],
      [[], MESSAGES.rootFormat],
      [['4', '9'], MESSAGES.rootFormat],
      ['04', MESSAGES.rootFormat],
      ['+4', MESSAGES.rootFormat],
      [' 4', MESSAGES.rootFormat],
      ['-4', MESSAGES.rootFormat],
      ['0', MESSAGES.rootRange],
      ['437', MESSAGES.rootRange],
      ['437000', MESSAGES.rootRange],
      ['19', MESSAGES.rootUnit],
      ['2', MESSAGES.rootSquare],
      ['5', MESSAGES.rootSquare],
      ['10', MESSAGES.rootSquare],
      [fixtures[1]!.public.x, MESSAGES.rootSquare],
    ];
    for (const [input, message] of cases) {
      const game = await createResidueChallenge(fixtures[0]);
      await expect(game.oracles.root(input)).rejects.toThrow(message);
      await expect(game.oracles.root('4')).rejects.toThrow(message);
      expect(() => game.parseResult(0)).toThrow(message);
    }
    const accepted = await createResidueChallenge(fixtures[0]);
    expect(await accepted.oracles.root('1')).toBe('1');
  });

  it('explains each result and records only public values', async () => {
    const won = await createResidueChallenge(small[0]);
    await won.oracles.public(undefined);
    await won.oracles.root('4');
    const outcome = await won.finish(0);
    expect([outcome.won, outcome.title, outcome.detail]).toEqual([true, 'Correct class', 'Your answer was 0; x was a square (0).']);
    expect(outcome.queries).toEqual([
      { method: 'public', input: 'none', output: 'n=437; x=25; Jacobi(x,n)=+1' },
      { method: 'root', input: 'c=4', output: 'r=416 (the square root of c that is itself a square)' },
    ]);
    expect(outcome.distinguishing).toEqual({ bit: 0, guess: 0 });
    expect(outcome.record).toEqual({ construction: 'Blum modulus with a square-root oracle', modulusBits: 9 });
    const lost = await (await createResidueChallenge(small[1])).finish(0);
    expect([lost.won, lost.title, lost.detail]).toEqual([false, 'Incorrect class', 'Your answer was 0; x was a pseudosquare (1).']);
    expect(JSON.stringify([outcome, lost])).not.toMatch(/"(19|23)"|p=|q=/);
  });

  it('uses the same refusal words as the Python kit', () => {
    expect(MESSAGES).toEqual(kitMessages);
  });

  it('accepts only exact integer bits, rejects booleans, and closes after scoring', async () => {
    for (const bad of [true, false, -1, 2, '0', null]) {
      const game = await createResidueChallenge(fixtures[0]);
      expect(() => game.parseResult(bad)).toThrow('Return exactly integer 0');
    }
    const game = await createResidueChallenge(fixtures[0]);
    await game.finish(0);
    await expect(game.oracles.public(undefined)).rejects.toThrow('already closed');
  });

  it('rejects invalid factors, representatives and pseudosquare classes before play', async () => {
    for (const [fixture, message] of [
      [{ ...fixtures[0]!, q: fixtures[0]!.p }, 'must differ'],
      [{ ...fixtures[0]!, p: 17 }, '3 modulo 4'],
      [{ ...fixtures[0]!, p: 15 }, 'must be prime'],
      [{ ...fixtures[0]!, representative: 19 }, 'must be a unit'],
      [{ ...fixtures[0]!, pseudosquare: 2 }, 'wrong class'],
    ] as const) {
      await expect(createResidueChallenge(fixture)).rejects.toThrow(message);
    }
  });
});
