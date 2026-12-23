/**
 * Residue Gate Tier A evidence. Every mutation changes a challenger, oracle or
 * scoring condition that could change which Python attack wins. Each mutated
 * source must build, move the production bundle and fail its named unit owner.
 * Mutations run in a temporary copy and never touch the repository checkout.
 */
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = mkdtempSync(join(tmpdir(), 'residue-gate-challenge-mutations-'));
const sourceFile = 'src/residue-challenge.ts';
const testFiles = ['src/residue-challenge.test.ts'];
const digest = (value) => createHash('sha256').update(value).digest('hex');
const original = readFileSync(join(root, sourceFile), 'utf8');
const lockedRunner = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
  .packages['node_modules/crypto-lab-hidden-bit'];

const owners = {
  'inverted scorer': 'samples both fresh classes while the root attack wins every generated game',
  'reversed hidden classes': 'lets the independently written root attack classify every fixture exactly',
  'fixed class coin': 'samples both fresh classes while the root attack wins every generated game',
  'public factor exposed': 'exposes no factor or hidden class and budgets public and root to one call each',
  'public argument accepted': 'exposes no factor or hidden class and budgets public and root to one call each',
  'second public call permitted': 'exposes no factor or hidden class and budgets public and root to one call each',
  'second root call permitted': 'exposes no factor or hidden class and budgets public and root to one call each',
  'numeric root input accepted': 'refuses malformed, non-unit and non-square root inputs with sticky failures',
  'zero root input accepted': 'refuses malformed, non-unit and non-square root inputs with sticky failures',
  'non-unit root input accepted': 'refuses malformed, non-unit and non-square root inputs with sticky failures',
  'noncanonical root returned': 'reproduces the shared browser and native-Python fixture views and canonical root',
  'forgotten sticky failure': 'exposes no factor or hidden class and budgets public and root to one call each',
  'game remains open after scoring': 'accepts only exact integer bits, rejects booleans, and closes after scoring',
  'invalid answer accepted': 'accepts only exact integer bits, rejects booleans, and closes after scoring',
  'equal factors accepted': 'rejects invalid factors, representatives and pseudosquare classes before play',
  'non-Blum factor accepted': 'rejects invalid factors, representatives and pseudosquare classes before play',
  'composite factor accepted': 'rejects invalid factors, representatives and pseudosquare classes before play',
  'invalid representative accepted': 'rejects invalid factors, representatives and pseudosquare classes before play',
  'one-symbol pseudosquare accepted': 'rejects invalid factors, representatives and pseudosquare classes before play',
  'small fresh primes': 'draws two fresh 128-bit Blum primes for a 256-bit n in every game',
  'short fresh primes': 'draws two fresh 128-bit Blum primes for a 256-bit n in every game',
  'fixed fresh factor': 'draws two fresh 128-bit Blum primes for a 256-bit n in every game',
  'non-crypto game randomness': 'draws every fresh game from crypto.getRandomValues',
  'square check removed': 'refuses malformed, non-unit and non-square root inputs with sticky failures',
  'one-prime square check': 'refuses malformed, non-unit and non-square root inputs with sticky failures',
  'refusal words differ from the kit': 'uses the same refusal words as the Python kit',
};

/** [name, [[before, after], ...]]; every anchor must occur exactly once. */
const mutations = [
  ['inverted scorer', [['won: guess === bit,', 'won: guess !== bit,']]],
  ['reversed hidden classes', [['const challenge = bit === 0 ? square : square * z % n;', 'const challenge = bit === 1 ? square : square * z % n;']]],
  ['fixed class coin', [['const bit = fixture?.bit ?? (Number(randomBelow(2n, platform)) as 0 | 1);', 'const bit = fixture?.bit ?? 0;']]],
  ['public factor exposed', [[
    'const view: WireValue = { n: String(n), x: String(challenge), modulus_bits: n.toString(2).length };',
    'const view: WireValue = { n: String(n), x: String(challenge), modulus_bits: n.toString(2).length, factor: String(p) };',
  ]]],
  ['public argument accepted', [['if (!noArgument) throw', 'if (false && !noArgument) throw']]],
  ['second public call permitted', [['if (publicCalls >= 1) throw', 'if (publicCalls >= 2) throw']]],
  ['second root call permitted', [['if (rootCalls >= 1) throw', 'if (rootCalls >= 2) throw']]],
  ['numeric root input accepted', [[
    "if (typeof raw !== 'string' || !/^(0|[1-9][0-9]*)$/.test(raw)) {",
    "if (false && typeof raw !== 'string' || !/^(0|[1-9][0-9]*)$/.test(String(raw))) {",
  ], ['return BigInt(raw);', 'return BigInt(String(raw));']]],
  ['zero root input accepted', [['if (c <= 0n || c >= n) throw', 'if (c < 0n || c >= n) throw']]],
  ['non-unit root input accepted', [['if (gcd(c, n) !== 1n) throw', 'if (false && gcd(c, n) !== 1n) throw']]],
  ['noncanonical root returned', [['const root = canonicalRoot(c, p, q);', 'const root = c + 0n * canonicalRoot(c, p, q);']]],
  ['forgotten sticky failure', [['if (failure) throw failure;', 'if (false) throw failure;']]],
  ['game remains open after scoring', [[
    'const guess = parseResult(answer);\n      closed = true;\n      return {',
    'const guess = parseResult(answer);\n      closed = false;\n      return {',
  ]]],
  ['invalid answer accepted', [
    ["if (raw !== 0 && raw !== 1) return fail", "if (raw !== 0 && raw !== 1 && raw !== 2) return fail"],
    ['    return raw;\n  };', '    return raw as 0 | 1;\n  };'],
  ]],
  ['equal factors accepted', [["if (p === q) throw", "if (false && p === q) throw"]]],
  ['non-Blum factor accepted', [[
    "if (p % 4n !== 3n || q % 4n !== 3n) throw",
    "if (false && (p % 4n !== 3n || q % 4n !== 3n)) throw",
  ]]],
  ['composite factor accepted', [[
    "if (!probablePrime(p, 16).prime || !probablePrime(q, 16).prime) throw",
    "if (false && (!probablePrime(p, 16).prime || !probablePrime(q, 16).prime)) throw",
  ]]],
  ['invalid representative accepted', [[
    "if (representative <= 0n || representative >= n || gcd(representative, n) !== 1n) {",
    "if (false && (representative <= 0n || representative >= n || gcd(representative, n) !== 1n)) {",
  ]]],
  ['one-symbol pseudosquare accepted', [[
    "if (legendre(z, p) !== -1 || legendre(z, q) !== -1) throw new Error('Challenge pseudosquare has the wrong class.');",
    "if (legendre(z, p) !== -1 && legendre(z, q) !== -1) throw new Error('Challenge pseudosquare has the wrong class.');",
  ]]],
  ['small fresh primes', [['export const PRIME_BITS = 128;', 'export const PRIME_BITS = 16;']]],
  ['short fresh primes', [['value |= (3n << BigInt(PRIME_BITS - 2)) | 3n;', 'value |= 3n;']]],
  ['fixed fresh factor', [['  const p = drawBlumPrime(platform);\n', '  const p = 336235855955175912627064326622611190883n;\n']]],
  ['non-crypto game randomness', [[
    'randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),',
    'randomBytes: (length) => Uint8Array.from({ length }, () => Math.floor(Math.random() * 256)),',
  ]]],
  ['square check removed', [['if (legendre(c, p) !== 1 || legendre(c, q) !== 1) throw new RangeError(MESSAGES.rootSquare);', '']]],
  ['one-prime square check', [[
    'if (legendre(c, p) !== 1 || legendre(c, q) !== 1) throw new RangeError(MESSAGES.rootSquare);',
    'if (legendre(c, p) !== 1 && legendre(c, q) !== 1) throw new RangeError(MESSAGES.rootSquare);',
  ]]],
  ['refusal words differ from the kit', [["rootSquare: 'root input c must be a square modulo n.", "rootSquare: 'root input c must be a square mod n."]]],
];

const evidence = {
  recordedAt: new Date().toISOString(),
  baselinePassed: 0,
  baselineBuildPassed: false,
  baselineBundle: null,
  sourceSha256: digest(original),
  testsSha256: Object.fromEntries(testFiles.map((file) => [file, digest(readFileSync(join(root, file), 'utf8'))])),
  runnerSha256: digest(readFileSync(fileURLToPath(import.meta.url), 'utf8')),
  sharedRunner: { resolved: lockedRunner.resolved, integrity: lockedRunner.integrity },
  mutations: [],
  restoredPassed: 0,
  restored: false,
  allKilled: false,
};

function requireBuild(label) {
  const result = spawnSync('npm', ['run', 'build'], {
    cwd: temporary,
    encoding: 'utf8',
    timeout: 300_000,
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.error || result.status !== 0) {
    throw new Error(`${label} did not typecheck and build: ${result.error ?? result.stdout + result.stderr}`);
  }
}

function productionBundle() {
  const assets = join(temporary, 'dist', 'assets');
  const candidates = readdirSync(assets)
    .filter((name) => /^index-[A-Za-z0-9_-]+\.js$/.test(name))
    .map((name) => join(assets, name))
    .filter((file) => statSync(file).isFile());
  if (candidates.length !== 1) throw new Error(`Expected one production index bundle; found ${candidates.length}.`);
  return { file: candidates[0].slice(temporary.length + 1), sha256: digest(readFileSync(candidates[0])) };
}

function runTests() {
  const reportPath = join(temporary, 'mutation-test-report.json');
  rmSync(reportPath, { force: true });
  const result = spawnSync(
    process.execPath,
    [join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...testFiles, '--reporter=json', `--outputFile=${reportPath}`, '--maxWorkers=2'],
    { cwd: temporary, encoding: 'utf8', timeout: 600_000, maxBuffer: 16 * 1024 * 1024 },
  );
  if (result.error) throw result.error;
  let report;
  try {
    report = JSON.parse(readFileSync(reportPath, 'utf8'));
  } catch {
    throw new Error(`Vitest did not return a test report: ${result.stderr}\n${result.stdout.slice(-1500)}`);
  }
  const failedAssertions = report.testResults.flatMap((file) => file.assertionResults
    .filter((entry) => entry.status === 'failed')
    .map((entry) => ({ name: entry.fullName, messages: entry.failureMessages })));
  return { code: result.status, report, failedAssertions };
}

const restore = () => writeFileSync(join(temporary, sourceFile), original);
const skip = new Set(['node_modules', '.git', 'dist', 'test-results', 'playwright-report']);

try {
  cpSync(root, temporary, {
    recursive: true,
    filter: (source) => !skip.has(source.slice(root.length + 1).split(/[\\/]/)[0]),
  });
  symlinkSync(join(root, 'node_modules'), join(temporary, 'node_modules'), 'dir');
  requireBuild('Baseline');
  evidence.baselineBuildPassed = true;
  const baselineBundle = productionBundle();
  evidence.baselineBundle = baselineBundle;
  const baseline = runTests();
  if (baseline.code !== 0 || baseline.report.numPassedTests < 1) throw new Error('Baseline tests must pass first.');
  evidence.baselinePassed = baseline.report.numPassedTests;
  console.log(`Baseline: ${baseline.report.numPassedTests} tests passed.`);

  for (const [name, edits] of mutations) {
    restore();
    for (const [before, after] of edits) {
      const current = readFileSync(join(temporary, sourceFile), 'utf8');
      if (current.split(before).length !== 2) throw new Error(`Mutation anchor must occur exactly once: ${name}`);
      writeFileSync(join(temporary, sourceFile), current.replace(before, after));
    }
    requireBuild(`Mutation ${name}`);
    const mutatedBundle = productionBundle();
    if (mutatedBundle.sha256 === baselineBundle.sha256) throw new Error(`Mutation ${name} did not change the bundle.`);
    const result = runTests();
    if (result.code === 0) throw new Error(`SURVIVED: ${name}`);
    const owner = result.failedAssertions.find((entry) => entry.name.endsWith(owners[name]));
    if (!owner) {
      throw new Error(`Mutation ${name} did not fail ${owners[name]}; failures: ${result.failedAssertions.map((entry) => entry.name).join(' | ')}`);
    }
    evidence.mutations.push({
      name,
      owner: owner.name,
      failureMessages: owner.messages.map((message) => message.slice(0, 600)),
      otherFailures: result.failedAssertions.filter((entry) => entry !== owner).map((entry) => entry.name),
      typecheckPassed: true,
      buildPassed: true,
      baselineBundleSha256: baselineBundle.sha256,
      mutatedBundleSha256: mutatedBundle.sha256,
      mutatedSourceSha256: digest(readFileSync(join(temporary, sourceFile), 'utf8')),
      killed: true,
    });
    console.log(`KILLED: ${name} (${owner.name}).`);
  }

  restore();
  requireBuild('Restoration');
  const restoredBundle = productionBundle();
  const restored = runTests();
  evidence.restoredPassed = restored.report.numPassedTests;
  evidence.restoredBundle = restoredBundle;
  evidence.restoredBundleMatchesBaseline = restoredBundle.sha256 === baselineBundle.sha256;
  evidence.restored = restored.code === 0
    && evidence.restoredPassed === evidence.baselinePassed
    && evidence.restoredBundleMatchesBaseline
    && digest(readFileSync(join(temporary, sourceFile), 'utf8')) === digest(original)
    && digest(readFileSync(join(root, sourceFile), 'utf8')) === digest(original);
  if (!evidence.restored) throw new Error('Restored source, bundle or tests did not return to baseline.');
  evidence.allKilled = evidence.mutations.length === mutations.length;
  console.log(`All ${mutations.length} Challenge conditions were killed; restored source passes ${evidence.restoredPassed} tests.`);
} finally {
  mkdirSync(join(root, 'test-results'), { recursive: true });
  writeFileSync(join(root, 'test-results/student-challenge-mutations.json'), `${JSON.stringify(evidence, null, 2)}\n`);
  rmSync(temporary, { recursive: true, force: true });
}
