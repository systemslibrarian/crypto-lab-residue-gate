import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import { createResidueChallenge } from './residue-challenge';
import { withReading } from './reading';

export const PYTHON_STARTER = `def adversary(oracle) -> int:
    view = oracle.public()
    n = int(view["n"])
    x = int(view["x"])
    # TODO: use at most one root(str(c)) query to classify x.
    _ = (n, x)
    return 0
`;

export const PYTHON_ROOT_ATTACK = `def _gcd(a, b):
    while b:
        a, b = b, a % b
    return abs(a)

def _jacobi(a, n):
    a %= n
    sign = 1
    while a:
        while a % 2 == 0:
            a //= 2
            if n % 8 in (3, 5):
                sign = -sign
        a, n = n, a
        if a % 4 == 3 and n % 4 == 3:
            sign = -sign
        a %= n
    return sign if n == 1 else 0

def adversary(oracle) -> int:
    view = oracle.public()
    n = int(view["n"])
    x = int(view["x"])

    a = 2
    while _gcd(a, n) != 1 or _jacobi(a, n) != -1:
        a += 1
    root = int(oracle.root(str((a * a) % n)))
    factor = _gcd(root - a, n)
    if factor in (1, n):
        factor = _gcd(root + a, n)
    other = n // factor

    is_residue = pow(x, (factor - 1) // 2, factor) == 1
    is_residue = is_residue and pow(x, (other - 1) // 2, other) == 1
    return 0 if is_residue else 1
`;

const javascriptShape = `async function attack(oracle) {
  const view = await oracle.public();
  void view;
  return 0;
}`;

const exercise: StudentExercise<0 | 1> = {
  id: 'residue-root-oracle',
  label: 'Canonical root oracle',
  description: 'Classify one public Jacobi-positive value after at most one canonical square-root query on the same toy Blum modulus.',
  inputHint:
    'Each trial samples fresh distinct toy Blum primes, a fair hidden class and fresh representatives. Return exactly integer zero for a quadratic residue or one for a pseudosquare.',
  apiHint:
    'async function attack(oracle) returns 0 or 1. public() returns decimal strings n and x. root(c) accepts one decimal-string unit square and returns its canonical quadratic-residue root once.',
  metric: {
    kind: 'distinguishing',
    explanation:
      'Success is the fraction of correct class guesses; signed advantage is twice that rate minus one. The interval is Wilson’s success interval transformed to the advantage scale.',
  },
  card: withReading('challenge', {
    construction: 'Toy Blum modulus with a canonical quadratic-residue root oracle',
    game: 'Receive a Jacobi-positive challenge, use at most one root query, and return whether the hidden class is a square or a pseudosquare.',
    budget: 'One public view and one root query. Malformed, repeated or post-close calls fail the trial closed.',
    predict: 'The root-oracle attack succeeds exactly; a program that ignores the oracle has success exactly one half under the fair class prior.',
  }),
  starter: javascriptShape,
  python: {
    starter: PYTHON_STARTER,
    apiHint:
      'def adversary(oracle) -> int returns exactly 0 for a quadratic residue or 1 for a pseudosquare. public() returns {"n": str, "x": str, "modulus_bits": int}; root(str(c)) may be called once with a unit square.',
  },
  worked: {
    source: javascriptShape,
    pythonSource: PYTHON_ROOT_ATTACK,
    title: 'Turn one nontrivial root into the factors',
    prediction: 'Success exactly 1 and signed advantage 1 for every valid toy trial.',
    explanation:
      'A Jacobi-negative unit cannot equal either sign of the canonical quadratic-residue root of its square. Their gcd therefore exposes a nontrivial factor, and the two prime symbols classify the challenge.',
  },
  createGame: () => createResidueChallenge(),
};

export function mountResidueChallenge(panel: HTMLElement): void {
  const section = document.createElement('section');
  section.id = 'challenge';
  section.className = 'student-workspace';
  section.setAttribute('aria-label', 'Challenge');
  panel.append(section);
  mountStudentWorkspace(section, {
    exercises: [exercise],
    kind: 'Distinguish',
    level: 'Intermediate',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Write a Python distinguisher that turns one square-root answer into the factors, then uses them to classify a Jacobi-positive challenge.',
    intro:
      'A public Jacobi symbol leaves two hidden classes that look alike without the factors. The oracle answers one carefully chosen square-root query using the same toy modulus. Your program can turn that answer into the missing factors and measure how completely the secret changes the game.',
    rules:
      'Every trial samples fresh toy factors, a fair class and fresh representatives. The score and signed advantage come only from the current run. Invalid input, a repeated call, an exception or a timeout fails closed.',
    worlds: [
      { label: 'b = 0', title: 'Quadratic residue', description: 'The challenge is a fresh square modulo both hidden primes.' },
      { label: 'b = 1', title: 'Pseudosquare', description: 'The challenge is a fresh square multiplied by a value that is a non-residue modulo both hidden primes.' },
    ],
    runtimeHint:
      'Every trial gets a fresh Python namespace, toy modulus, class bit and representatives. Python runs in a dedicated worker with an external deadline; a timeout terminates that worker and a later Run starts clean.',
    traceHint:
      'The transcript reveals only the copied public values, submitted square and returned canonical root after scoring. It never exports the factors or hidden class before the game closes.',
    languages: ['python'],
    defaultTrials: 50,
    maxTrials: 1000,
    pythonKit: { href: 'residue-gate-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'residue-gate-classification-experiment.json',
  });
}
