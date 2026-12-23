import { mountStudentWorkspace, type StudentExercise } from 'crypto-lab-hidden-bit/experiments';
import { createResidueChallenge, MODULUS_BITS, PRIME_BITS } from './residue-challenge';
import { withReading } from './reading';

/** The same text as python/starters/adversary.py (a kit test keeps them equal). */
export const PYTHON_STARTER = `def adversary(oracle) -> int:
    view = oracle.public()          # call it once
    n = int(view["n"])              # n = p * q has 256 bits; p and q are secret
    x = int(view["x"])              # the Jacobi symbol of x is +1
    print("n has", n.bit_length(), "bits")
    # You may call oracle.root(str(c)) once. c must be a square modulo n,
    # for example c = a * a % n for a number a that you choose.
    # It returns str(r): the square root of c that is itself a square.
    # TODO: use one root query to decide whether x is a square.
    return 0                        # 0 = square, 1 = pseudosquare
`;

/** The same text as python/solutions/root_attack.py (a kit test keeps them equal). */
export const PYTHON_ROOT_ATTACK = `from math import gcd


def jacobi(a, n):
    """The Jacobi symbol (a/n) for odd n > 0. It needs only n, not p and q."""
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

    # 1. Find a number a with Jacobi symbol -1. Then neither a nor -a is a square.
    a = 2
    while gcd(a, n) != 1 or jacobi(a, n) != -1:
        a += 1

    # 2. Ask for the square root r of a * a that is itself a square.
    #    r is not a or -a, so r = a modulo one prime and r = -a modulo the other.
    r = int(oracle.root(str(a * a % n)))

    # 3. So r - a is a multiple of exactly one of the two primes: gcd finds it.
    p = gcd(r - a, n)
    q = n // p

    # 4. With p and q, Euler's criterion decides: x is a square modulo n
    #    only if it is a square modulo p and modulo q.
    square = pow(x, (p - 1) // 2, p) == 1 and pow(x, (q - 1) // 2, q) == 1
    return 0 if square else 1
`;

const javascriptShape = `async function attack(oracle) {
  const view = await oracle.public();
  void view;
  return 0;
}`;

const exercise: StudentExercise<0 | 1> = {
  id: 'residue-root-oracle',
  label: 'One square root from the oracle',
  description:
    'Decide whether x is a square (answer 0) or a pseudosquare (answer 1) modulo n. You may ask the oracle for one square root.',
  inputHint:
    'public() gives n and x as decimal strings: turn them into numbers with int(...). Return the integer 0 for a square or 1 for a pseudosquare.',
  apiHint:
    'async function attack(oracle) returns 0 or 1. public() returns n and x as decimal strings. root(c) takes one decimal string c, a square modulo n, and returns the square root of c that is itself a square.',
  metric: {
    kind: 'distinguishing',
    explanation:
      'Success rate is the share of games in which your answer was right. Signed advantage is 2 × success rate − 1: 0 means no better than a coin toss, 1 means right every time. The interval is a 95% Wilson interval.',
  },
  card: withReading('challenge', {
    construction: `A Blum modulus n = p · q. The primes p and q have ${PRIME_BITS} bits each and are both 3 modulo 4, so n has ${MODULUS_BITS} bits. The oracle knows p and q. It uses the breakable rule from experiment 5 (Break the oracle): it returns the square root of c that is itself a square.`,
    game: 'The lab tosses a fair coin. Bit 0: x is a fresh square. Bit 1: x is a fresh pseudosquare. Both have Jacobi symbol +1, so the public test from experiment 2 cannot tell them apart. Your program answers 0 or 1.',
    budget: 'public() once and root(c) once in each game. c must be a square modulo n, with 0 < c < n and gcd(c, n) = 1. 4 seconds for each game.',
    predict:
      'Before you run: which number a should you square and send, so that the returned root cannot be a or −a? How often does that one query give a factor of n? And how often does a program that never calls root answer correctly?',
  }),
  starter: javascriptShape,
  python: {
    starter: PYTHON_STARTER,
    apiHint:
      'def adversary(oracle) -> int: return 0 for a square or 1 for a pseudosquare. oracle.public() returns {"n": str, "x": str, "modulus_bits": 256}. oracle.root(str(c)) takes a square c modulo n and returns str(r), the square root of c that is itself a square. Each may be called once.',
  },
  worked: {
    source: javascriptShape,
    pythonSource: PYTHON_ROOT_ATTACK,
    title: 'Turn one square root into the factors',
    prediction: 'Success rate 100% and advantage 1: every game is factored with one query.',
    explanation:
      'Pick a with Jacobi symbol −1 and send c = a² mod n. The oracle returns r, the square root of c that is itself a square, so r has Jacobi symbol +1. For a Blum modulus, a and −a both have Jacobi symbol −1, so r is neither of them. Then r = a modulo one prime and r = −a modulo the other, and gcd(r − a, n) is that prime. With p and q, Euler’s criterion shows whether x is a square modulo each prime. The redundancy rule in experiment 5 (the default there) usually refuses this c, because none of its four roots carries the repeated tail. That stops this attack; it does not prove that the scheme is secure.',
  },
  createGame: () => createResidueChallenge(),
};

/**
 * The Challenge is mounted once. The lab's tab bar empties the shared panel on
 * every tab change, so the same section is put back each time the Challenge tab
 * opens: the student's program and results survive a visit to another tab.
 */
let mounted: HTMLElement | undefined;

export function mountResidueChallenge(panel: HTMLElement): void {
  if (mounted) {
    panel.append(mounted);
    return;
  }
  const section = document.createElement('section');
  section.id = 'challenge';
  section.className = 'student-workspace';
  section.setAttribute('aria-label', 'Challenge');
  panel.append(section);
  mounted = section;
  mountStudentWorkspace(section, {
    exercises: [exercise],
    kind: 'Distinguish',
    level: 'Intermediate',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Write a Python program that decides whether x is a square or a pseudosquare modulo n. It may ask the oracle for one square root.',
    intro:
      'Every x in this game has Jacobi symbol +1, so the public test from experiment 2 (Jacobi’s blind spot) cannot tell a square from a pseudosquare. With the two prime factors of n the question is easy. The oracle knows the factors and gives you one square root. Experiment 5 (Break the oracle) shows what one well-chosen root query can reveal; now write that attack yourself.',
    rules:
      `Every game draws a new n from two new ${PRIME_BITS}-bit primes, a new hidden bit and new random values. Your program may call public() once and root(c) once, and has 4 seconds. The first broken rule (a wrong input, a second call, an error or the time limit) stops the run with a message, even if your program catches the error. It is never counted as a win or a loss.`,
    worlds: [
      { label: 'b = 0', title: 'Square', description: 'x = s² mod n for a fresh random s. x is a square modulo p and modulo q.' },
      { label: 'b = 1', title: 'Pseudosquare', description: 'x = s² · z mod n, where z is a square modulo neither prime. x is not a square, but its Jacobi symbol is still +1.' },
    ],
    runtimeHint:
      'Your program runs in a separate Python worker and starts again from the top in every game. The factors and the hidden bit stay on the page. A game that takes longer than 4 seconds is stopped.',
    traceHint:
      'After your program answers, you see that game’s result and its queries: n, x, the c you sent and the root r. The factors p and q are never shown.',
    classroom: {
      steps: [
        'Run the starter, which always answers 0. Write down its success rate and explain it.',
        'On paper: if a has Jacobi symbol −1, why can the oracle’s root of a² not be a or −a modulo n?',
        'Write the attack: one root query, one gcd, then Euler’s criterion for x modulo each prime. Run 50 games.',
        'Change one line so that a has Jacobi symbol +1 instead. Predict its success rate, then measure it.',
        'Open experiment 5 (Break the oracle) with the redundancy rule and send the same kind of query. Explain why it is usually refused there.',
      ],
      handIn: 'Hand in your program, the success rates from steps 1, 3 and 4, and two or three sentences each for steps 2 and 5.',
    },
    languages: ['python'],
    defaultTrials: 50,
    maxTrials: 1000,
    pythonKit: { href: 'residue-gate-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'residue-gate-classification-experiment.json',
  });
}
