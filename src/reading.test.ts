import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { readingEntries, renderReadingSection } from 'crypto-lab-hidden-bit/experiments';
import { READING_DATA } from './reading';

const sourceText = [readFileSync('src/main.ts', 'utf8'), readFileSync('src/student-challenge.ts', 'utf8')].join('\n');
const readme = readFileSync('README.md', 'utf8');

describe('Further reading data', () => {
  it('pins the reviewed DOI and official-source set in rendered order', () => {
    const papers = readingEntries(READING_DATA).map((entry) => entry.paper);
    expect(papers.flatMap((paper) => paper.doi ? [paper.doi] : [])).toEqual([
      '10.1016/0022-0000(84)90070-9',
      '10.1137/0215025',
      '10.1007/3-540-39568-7_23',
    ]);
    expect(papers.flatMap((paper) => paper.url ? [paper.url] : [])).toEqual([
      'https://hdl.handle.net/1721.1/149499',
    ]);
    const markup = renderReadingSection(READING_DATA);
    let previous = -1;
    for (const paper of papers) {
      const marker = paper.doi ? `doi:${paper.doi}` : paper.url!;
      const offset = markup.indexOf(marker);
      expect(offset).toBeGreaterThan(previous);
      previous = offset;
    }
  });

  it('maps each reading note to a real exhibit and keeps Challenge notes free of decimal fractions', () => {
    for (const id of Object.keys(READING_DATA.exhibits)) {
      expect(sourceText).toContain(id === 'challenge' ? "section.id = 'challenge'" : `id:'${id}'`);
    }
    for (const entry of READING_DATA.exhibits.challenge) expect(entry.why).not.toMatch(/\b\d+\.\d+\b/);
  });

  it('keeps the README source list synchronized with the data module', () => {
    for (const entry of readingEntries(READING_DATA)) {
      const marker = entry.paper.doi ? `doi:${entry.paper.doi}` : entry.paper.url!;
      expect(readme).toContain(marker);
    }
  });
});
