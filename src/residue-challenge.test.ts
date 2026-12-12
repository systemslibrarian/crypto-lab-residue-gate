import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gcd } from './nt/bigint';
import { jacobi } from './nt/jacobi';
import {
  createResidueChallenge,
  fixturePublic,
  type ResidueFixture,
  type ResiduePlatform,
} from './residue-challenge';

interface Fixture extends ResidueFixture {
  public: { n: string; x: string; modulus_bits: number };
  root_input: string;
  root: string;
  factor: number;
}

const fixtures = JSON.parse(readFileSync('python/fixtures/vectors.json', 'utf8')) as Fixture[];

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

async function rootAttack(game: Awaited<ReturnType<typeof createResidueChallenge>>): Promise<0 | 1> {
  const view = await game.oracles.public(undefined) as { n: string; x: string };
  const n = BigInt(view.n);
  const x = BigInt(view.x);
  let a = 2n;
  while (gcd(a, n) !== 1n || jacobi(a, n) !== -1) a += 1n;
  const root = BigInt(await game.oracles.root(String(a * a % n)) as string);
  let factor = gcd(root - a, n);
  if (factor === 1n || factor === n) factor = gcd(root + a, n);
  const other = n / factor;
  const square = pow(x, (factor - 1n) / 2n, factor) === 1n && pow(x, (other - 1n) / 2n, other) === 1n;
  return square ? 0 : 1;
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
      expect(view.x).toBe(fixture.bit === 0 ? '25' : '412');
    }
  });

  it('lets the independently written root attack classify every fixture exactly', async () => {
    for (const fixture of fixtures) {
      const game = await createResidueChallenge(fixture);
      const answer = await rootAttack(game);
      expect((await game.finish(answer)).won).toBe(true);
    }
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
    const cases: [unknown, string][] = [
      [4, 'canonical non-negative decimal string'],
      ['0', 'strictly between zero and n'],
      ['19', 'unit modulo n'],
      ['2', 'Not a square modulo'],
    ];
    for (const [input, message] of cases) {
      const game = await createResidueChallenge(fixtures[0]);
      await expect(game.oracles.root(input)).rejects.toThrow(message);
      await expect(game.oracles.root('4')).rejects.toThrow(message);
    }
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
