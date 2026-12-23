import {
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';
import readingList from './reading.json';

/** One record of src/reading.json, the page's Further reading list. That list is written into
 * index.html and README.md by scripts/reading-sync.mjs (npm run reading:write). Relevant library
 * sections were read before its notes were written. DOI metadata was checked against Crossref on
 * 12 December 2026. The Rabin report has no verified DOI and uses its official MIT handle. */
export interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  readonly doi: string | null;
  readonly catalogId: string | null;
  readonly checkedUtc: string;
  readonly officialSource?: string;
  readonly linkLabel?: string;
  readonly noDoiReason?: string;
  readonly note: string;
}

export const READING_LIST: readonly ReadingRecord[] = readingList;

/** The Challenge card also points at two sources from inside its own panel: the Further reading
 * entries with these keys, under the short names the card's links show. */
const GOLDWASSER_MICALI = '10.1016/0022-0000(84)90070-9';
const RABIN = 'https://hdl.handle.net/1721.1/149499';
const SHORT_NAMES: Readonly<Record<string, string>> = {
  [GOLDWASSER_MICALI]: 'Goldwasser and Micali (1984)',
  [RABIN]: 'Rabin (1979)',
};

function paperFromList(key: string): ReadingPaper {
  const record = READING_LIST.find((entry) => (entry.doi ?? entry.officialSource) === key);
  if (!record) throw new Error(`The Challenge cites ${key}, which is not in src/reading.json.`);
  return {
    ...(record.doi ? { doi: record.doi } : { url: record.officialSource }),
    cite: record.citation.replace(/\.$/, ''),
    short: SHORT_NAMES[key]!,
    library: record.catalogId ?? key,
    checkedUtc: record.checkedUtc,
  };
}

/** The Further reading entries each card cites, with the card's own sentence. The same sentences
 * close those entries' notes in src/reading.json. */
export const EXHIBIT_NOTES = {
  challenge: [
    { paper: GOLDWASSER_MICALI, why: 'Their encryption scheme rests on the question in this game: is a number with Jacobi symbol +1 a square or a pseudosquare? Without the factors, no fast way to answer it is known.' },
    { paper: RABIN, why: 'Rabin shows that anyone who can take square roots modulo n can factor n. Your program uses that idea with a single root.' },
  ],
} as const;

const CARD_READING: ReadingData = {
  papers: Object.fromEntries(Object.keys(SHORT_NAMES).map((key) => [key, paperFromList(key)])),
  exhibits: EXHIBIT_NOTES,
  labels: {},
};

export function withReading(id: keyof typeof EXHIBIT_NOTES, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(CARD_READING, id, card);
}
