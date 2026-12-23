import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXHIBIT_NOTES, READING_LIST } from './reading';

const sourceText = [readFileSync('src/main.ts', 'utf8'), readFileSync('src/student-challenge.ts', 'utf8')].join('\n');
const readme = readFileSync('README.md', 'utf8');
const page = readFileSync('index.html', 'utf8');

/** The exhibits the notes name, with the id each has in the lab's source. */
const EXHIBIT_IDS: Readonly<Record<string, string>> = {
  'Jacobi-positive classes': 'grid',
  'Goldwasser–Micali encryption': 'gm',
  'Rabin root-oracle break': 'attack',
  'BBS and Blum–Goldwasser stream': 'bbs',
  Challenge: 'challenge',
};

const generated = (text: string): string => {
  const start = text.indexOf('<!-- BEGIN GENERATED FURTHER READING -->');
  const end = text.indexOf('<!-- END GENERATED FURTHER READING -->');
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return text.slice(start, end);
};

describe('Further reading data', () => {
  it('pins the reviewed DOI and official-source set in rendered order', () => {
    expect(READING_LIST.flatMap((record) => record.doi ? [record.doi] : [])).toEqual([
      '10.1016/0022-0000(84)90070-9',
      '10.1145/103418.103474',
      '10.1145/100216.100273',
      '10.1137/0215025',
      '10.1007/3-540-39568-7_23',
      '10.1137/0217013',
      '10.1007/3-540-69710-1_12',
    ]);
    expect(READING_LIST.flatMap((record) => record.officialSource ? [record.officialSource] : [])).toEqual([
      'https://hdl.handle.net/1721.1/149499',
    ]);
    const markup = generated(page);
    let previous = -1;
    for (const record of READING_LIST) {
      const marker = record.doi ? `doi:${record.doi}` : record.officialSource!;
      const offset = markup.indexOf(marker);
      expect(offset).toBeGreaterThan(previous);
      previous = offset;
    }
  });

  it('maps each reading note to a real exhibit and keeps Challenge notes free of decimal fractions', () => {
    const named = new Set<string>();
    for (const record of READING_LIST) {
      for (const label of record.label.split(', ')) {
        named.add(label);
        expect(record.note).toContain(`${label}: `);
        const id = EXHIBIT_IDS[label];
        expect(id).toBeDefined();
        expect(sourceText).toContain(id === 'challenge' ? "section.id = 'challenge'" : `id:'${id}'`);
      }
    }
    expect([...named].sort()).toEqual(Object.keys(EXHIBIT_IDS).sort());
    for (const entry of EXHIBIT_NOTES.challenge) {
      expect(entry.why).not.toMatch(/\b\d+\.\d+\b/);
      // The Challenge card's sentence is the one that closes that source's Further reading note.
      const record = READING_LIST.find((item) => (item.doi ?? item.officialSource) === entry.paper);
      expect(record?.note.endsWith(entry.why)).toBe(true);
    }
  });

  it('keeps the README source list synchronized with the data module', () => {
    const list = generated(readme);
    for (const record of READING_LIST) {
      const marker = record.doi ? `doi:${record.doi}` : record.officialSource!;
      expect(list).toContain(marker);
    }
  });
});
