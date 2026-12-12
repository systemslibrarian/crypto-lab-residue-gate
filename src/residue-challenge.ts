import type { StudentGame, StudentQuery, WireValue } from 'crypto-lab-hidden-bit/experiments';
import { gcd } from './nt/bigint';
import { jacobi } from './nt/jacobi';
import { legendre } from './nt/legendre';
import { probablePrime } from './nt/primes';
import { canonicalRoot } from './rabin/rabin';

export interface ResiduePlatform {
  randomBytes(length: number): Uint8Array;
}

export interface ResidueFixture {
  p: number;
  q: number;
  bit: 0 | 1;
  representative: number;
  pseudosquare?: number;
}

const webPlatform: ResiduePlatform = {
  randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
};

const BLUM_PRIMES = [7n, 11n, 19n, 23n, 31n, 43n, 47n, 59n] as const;

function fresh(platform: ResiduePlatform, length: number): Uint8Array {
  const bytes = platform.randomBytes(length);
  if (!(bytes instanceof Uint8Array) || bytes.length !== length) {
    throw new Error('Random source returned an invalid byte string.');
  }
  return bytes;
}

function randomBelow(limit: bigint, platform: ResiduePlatform): bigint {
  if (limit < 1n) throw new RangeError('Random range must be positive.');
  const bits = limit.toString(2).length;
  const length = Math.ceil(bits / 8);
  const mask = (1 << (bits % 8 || 8)) - 1;
  for (;;) {
    const bytes = fresh(platform, length);
    bytes[0] &= mask;
    let value = 0n;
    for (const byte of bytes) value = (value << 8n) | BigInt(byte);
    if (value < limit) return value;
  }
}

function randomUnit(n: bigint, platform: ResiduePlatform): bigint {
  for (;;) {
    const value = 1n + randomBelow(n - 1n, platform);
    if (gcd(value, n) === 1n) return value;
  }
}

function validateFactors(p: bigint, q: bigint): void {
  if (p === q) throw new Error('The two Blum primes must differ.');
  if (p % 4n !== 3n || q % 4n !== 3n) throw new Error('Both factors must be 3 modulo 4.');
  if (!probablePrime(p, 16).prime || !probablePrime(q, 16).prime) throw new Error('Both factors must be prime.');
}

function drawFactors(platform: ResiduePlatform): [bigint, bigint] {
  const pIndex = Number(randomBelow(BigInt(BLUM_PRIMES.length), platform));
  let qIndex: number;
  do qIndex = Number(randomBelow(BigInt(BLUM_PRIMES.length), platform)); while (qIndex === pIndex);
  return [BLUM_PRIMES[pIndex]!, BLUM_PRIMES[qIndex]!];
}

function drawPseudosquare(p: bigint, q: bigint, platform: ResiduePlatform): bigint {
  const n = p * q;
  for (;;) {
    const value = randomUnit(n, platform);
    if (legendre(value, p) === -1 && legendre(value, q) === -1) return value;
  }
}

function parseDecimal(raw: unknown): bigint {
  if (typeof raw !== 'string' || !/^(0|[1-9][0-9]*)$/.test(raw)) {
    throw new TypeError('root expects one canonical non-negative decimal string.');
  }
  return BigInt(raw);
}

export function classifyWithFactors(value: bigint, p: bigint, q: bigint): 0 | 1 {
  return legendre(value, p) === 1 && legendre(value, q) === 1 ? 0 : 1;
}

export function fixturePublic(fixture: ResidueFixture): { n: string; x: string; modulus_bits: number } {
  const p = BigInt(fixture.p);
  const q = BigInt(fixture.q);
  validateFactors(p, q);
  const n = p * q;
  const r = BigInt(fixture.representative);
  if (r <= 0n || r >= n || gcd(r, n) !== 1n) throw new Error('Fixture representative must be a unit.');
  const square = r * r % n;
  const z = fixture.pseudosquare === undefined ? n - 1n : BigInt(fixture.pseudosquare);
  if (legendre(z, p) !== -1 || legendre(z, q) !== -1) throw new Error('Fixture pseudosquare has the wrong prime symbols.');
  const x = fixture.bit === 0 ? square : square * z % n;
  if (jacobi(x, n) !== 1 || classifyWithFactors(x, p, q) !== fixture.bit) {
    throw new Error('Fixture challenge does not match its declared class.');
  }
  return { n: String(n), x: String(x), modulus_bits: n.toString(2).length };
}

export async function createResidueChallenge(
  fixture?: ResidueFixture,
  platform: ResiduePlatform = webPlatform,
): Promise<StudentGame<0 | 1>> {
  const [p, q] = fixture ? [BigInt(fixture.p), BigInt(fixture.q)] : drawFactors(platform);
  validateFactors(p, q);
  const n = p * q;
  const bit = fixture?.bit ?? (Number(randomBelow(2n, platform)) as 0 | 1);
  const representative = fixture ? BigInt(fixture.representative) : randomUnit(n, platform);
  const z = fixture?.pseudosquare === undefined
    ? (fixture ? n - 1n : drawPseudosquare(p, q, platform))
    : BigInt(fixture.pseudosquare);
  if (representative <= 0n || representative >= n || gcd(representative, n) !== 1n) {
    throw new Error('Challenge representative must be a unit.');
  }
  if (legendre(z, p) !== -1 || legendre(z, q) !== -1) throw new Error('Challenge pseudosquare has the wrong class.');
  const square = representative * representative % n;
  const challenge = bit === 0 ? square : square * z % n;
  if (jacobi(challenge, n) !== 1 || classifyWithFactors(challenge, p, q) !== bit) {
    throw new Error('Challenge generation failed its class check.');
  }

  const transcript: StudentQuery[] = [];
  let publicCalls = 0;
  let rootCalls = 0;
  let closed = false;
  let failure: Error | undefined;
  const fail = (cause: unknown): never => {
    failure ??= cause instanceof Error ? cause : new Error('The oracle failed.');
    throw failure;
  };
  const checkOpen = (): void => {
    if (failure) throw failure;
    if (closed) throw new Error('This game is already closed.');
  };
  const parseResult = (raw: unknown): 0 | 1 => {
    checkOpen();
    if (raw !== 0 && raw !== 1) return fail(new TypeError('Return exactly integer 0 for a residue or 1 for a pseudosquare.'));
    return raw;
  };

  return {
    oracles: Object.freeze({
      public: async (raw?: unknown): Promise<WireValue> => {
        checkOpen();
        try {
          // The shared Python bridge encodes a zero-argument call as an empty
          // argument list; the JavaScript bridge supplies undefined.
          const noArgument = raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0);
          if (!noArgument) throw new TypeError('public takes no argument.');
          if (publicCalls >= 1) throw new RangeError('public may be called once.');
          publicCalls += 1;
          const view: WireValue = { n: String(n), x: String(challenge), modulus_bits: n.toString(2).length };
          transcript.push({ method: 'public', input: 'none', output: `n=${n}; x=${challenge}; Jacobi(x,n)=+1` });
          return view;
        } catch (error) {
          return fail(error);
        }
      },
      root: async (raw: unknown): Promise<WireValue> => {
        checkOpen();
        try {
          if (rootCalls >= 1) throw new RangeError('root may be called once.');
          rootCalls += 1;
          const c = parseDecimal(raw);
          if (c <= 0n || c >= n) throw new RangeError('root input must lie strictly between zero and n.');
          if (gcd(c, n) !== 1n) throw new RangeError('root input must be a unit modulo n.');
          const root = canonicalRoot(c, p, q);
          transcript.push({ method: 'root', input: `c=${c}`, output: `canonical QR root=${root}` });
          return String(root);
        } catch (error) {
          return fail(error);
        }
      },
    }),
    parseResult,
    finish: (answer: 0 | 1) => {
      const guess = parseResult(answer);
      closed = true;
      return {
        won: guess === bit,
        title: guess === bit ? 'Correct class' : 'Incorrect class',
        detail: `Your guess was ${guess}; the hidden class was ${bit === 0 ? 'quadratic residue' : 'pseudosquare'}.`,
        queries: transcript.map((entry) => ({ ...entry })),
        distinguishing: { bit, guess },
        record: { construction: 'toy Blum modulus', modulusBits: n.toString(2).length },
      };
    },
    dispose: () => {
      closed = true;
    },
  };
}
