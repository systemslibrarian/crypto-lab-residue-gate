import {
  renderReadingSection,
  withReadingNotes,
  type ReadingData,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';

/** Relevant library sections were read before these notes were written.
 * DOI metadata was checked against Crossref on 12 December 2026. The Rabin
 * report has no verified DOI and uses its official MIT handle. */
export const READING_DATA = {
  papers: {
    gm: {
      doi: '10.1016/0022-0000(84)90070-9',
      cite: 'Shafi Goldwasser and Silvio Micali, “Probabilistic encryption,” Journal of Computer and System Sciences 28(2), 1984, pp. 270–299',
      short: 'Goldwasser and Micali (1984)',
      library: 'CL18657',
      checkedUtc: '2026-12-12',
    },
    rabin: {
      url: 'https://hdl.handle.net/1721.1/149499',
      cite: 'Michael O. Rabin, “Digitalized Signatures and Public-key Functions as Intractable as Factorization,” MIT Laboratory for Computer Science Technical Report MIT-LCS-TR-212, 1979',
      short: 'Rabin (1979)',
      library: 'CL18615',
      checkedUtc: '2026-12-12',
    },
    bbs: {
      doi: '10.1137/0215025',
      cite: 'L. Blum, M. Blum and M. Shub, “A Simple Unpredictable Pseudo-Random Number Generator,” SIAM Journal on Computing 15(2), 1986, pp. 364–383',
      short: 'Blum, Blum and Shub (1986)',
      library: 'CL23806',
      checkedUtc: '2026-12-12',
    },
    bg: {
      doi: '10.1007/3-540-39568-7_23',
      cite: 'Manuel Blum and Shafi Goldwasser, “An Efficient Probabilistic Public-Key Encryption Scheme Which Hides All Partial Information,” Lecture Notes in Computer Science 196, 1985, pp. 289–299',
      short: 'Blum and Goldwasser (1985)',
      library: 'CL22404',
      checkedUtc: '2026-12-12',
    },
  },
  exhibits: {
    grid: [
      { paper: 'gm', why: 'Read the construction and security sections for the public Jacobi-positive classes that the grid keeps visually indistinguishable until the factors are revealed.' },
    ],
    gm: [
      { paper: 'gm', why: 'The probabilistic-encryption construction explains why both plaintext classes have public Jacobi symbol positive while decryption with a factor separates them.' },
    ],
    attack: [
      { paper: 'rabin', why: 'The opening reduction connects a nontrivial square-root answer to factoring, which is the exact mechanism measured in the oracle break.' },
    ],
    bbs: [
      { paper: 'bbs', why: 'Sections on the generator and backward unpredictability define the repeated-squaring state chain and the distributional boundary used by the stream exhibit.' },
      { paper: 'bg', why: 'The encoding, encryption and decoding algorithms explain the masked blocks, transmitted final state and factor-assisted rewind.' },
    ],
    challenge: [
      { paper: 'gm', why: 'Their encryption scheme rests on the question in this game: is a number with Jacobi symbol +1 a square or a pseudosquare? Without the factors, no fast way to answer it is known.' },
      { paper: 'rabin', why: 'Rabin shows that anyone who can take square roots modulo n can factor n. Your program uses that idea with a single root.' },
    ],
  },
  labels: {
    grid: 'Jacobi-positive classes',
    gm: 'Goldwasser–Micali encryption',
    attack: 'Rabin root-oracle break',
    bbs: 'BBS and Blum–Goldwasser stream',
    challenge: 'Challenge',
  },
} as const satisfies ReadingData;

export function withReading(id: string, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(READING_DATA, id, card);
}

export function readingSectionMarkup(): string {
  return renderReadingSection(READING_DATA);
}
