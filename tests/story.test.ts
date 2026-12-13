import { describe, expect, it } from 'vitest';
import { LEVELS, BONUS, levelById } from '../src/levels';
import { compileLevel } from '../src/engine/level';
import { createBeams, propagate } from '../src/engine/beams';
import { CODE, LETTER_LEVELS, PAGES, codeOk } from '../src/ui/story';
import { LETTER_GLYPHS } from '../scripts/letter-levels';
import fr from '../src/i18n/fr.json';
import en from '../src/i18n/en.json';

/** The board as text once solved: '#' where light shines, '.' elsewhere. */
function litBoard(id: number): string[] {
  const l = levelById(id)!;
  const L = compileLevel({ ...l, fixed: [...(l.fixed ?? []).filter((p) => !p.turn), ...(l.turned ?? []), ...l.solution], turned: [], inventory: [] });
  const B = createBeams(L);
  propagate(L, L.type, L.param, B);
  const rows = Array.from({ length: l.rows }, () => Array(l.cols).fill('.'));
  for (let c = 0; c < L.cells; c++) for (let d = 0; d < 4; d++) if (B.out[c * 4 + d]) rows[Math.floor(c / l.cols)][c % l.cols] = '#';
  l.targets.forEach((t, i) => B.targetMask[i] && (rows[t.at[1]][t.at[0]] = '#'));
  return rows.map((r) => r.join(''));
}

/** The lit shape, cropped to its bounding box. */
function crop(rows: string[]): string[] {
  const ys = rows.map((r, y) => (r.includes('#') ? y : -1)).filter((y) => y >= 0);
  const xs = rows.flatMap((r) => [...r].map((ch, x) => (ch === '#' ? x : -1))).filter((x) => x >= 0);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  return rows.slice(ys[0], ys[ys.length - 1] + 1).map((r) => r.slice(x0, x1 + 1));
}

describe('the riddle: ECLIPSE', () => {
  it('seven levels spread over the game, not in the order of the word', () => {
    expect(LETTER_LEVELS.length).toBe(CODE.length);
    expect(new Set(LETTER_LEVELS).size).toBe(CODE.length);
    expect([...LETTER_LEVELS].sort((a, b) => a - b)).not.toEqual(LETTER_LEVELS);
    for (const id of LETTER_LEVELS) expect(id > 6 && id <= LEVELS.length, `level ${id}`).toBe(true);
  });

  it('the solved light of each draws its letter, and nothing else', () => {
    LETTER_LEVELS.forEach((id, i) => expect(crop(litBoard(id)), `level ${id}`).toEqual(LETTER_GLYPHS[CODE[i]]));
  });

  it('no other level spells a letter by chance in its light... at least not these shapes', () => {
    const shapes = new Set(Object.values(LETTER_GLYPHS).map((g) => g.join('/')));
    for (const l of LEVELS) if (!LETTER_LEVELS.includes(l.id)) expect(shapes.has(crop(litBoard(l.id)).join('/')), `level ${l.id}`).toBe(false);
  });

  it('the lock takes the word, whatever the case', () => {
    expect(codeOk('ECLIPSE')).toBe(true);
    expect(codeOk('eclipse')).toBe(true);
    expect(codeOk('ECLIPSA')).toBe(false);
  });

  it('every notebook page has its text, in both languages', () => {
    PAGES.forEach((_, i) => {
      for (const d of [fr, en] as Record<string, string>[]) {
        expect(d[`page_${i}_t`]).toBeTruthy();
        expect(d[`page_${i}`]).toBeTruthy();
      }
    });
    // A clue page comes with the chapter of each letter.
    for (const id of LETTER_LEVELS) expect(PAGES.some((p) => p.after === Math.ceil(id / 6)), `level ${id}`).toBe(true);
  });
});

describe('the Prism, the secret chapter', () => {
  it('follows the main levels and uses the true prism', () => {
    expect(BONUS.length).toBe(6);
    BONUS.forEach((l, i) => {
      expect(l.id).toBe(LEVELS.length + 1 + i);
      expect(levelById(l.id)).toBe(l);
      expect(l.inventory.some((p) => p.kind === 'rainbow') || (l.fixed ?? []).some((p) => p.kind === 'rainbow'), `level ${l.id}`).toBe(true);
    });
  });
});

describe('the clues', () => {
  it('each clue names its chapter (in bold) and slips in the place of the level in it (1 to 6)', () => {
    for (const d of [fr, en] as Record<string, string>[])
      LETTER_LEVELS.forEach((id, i) => {
        const text = d[`page_${i + 1}`];
        const chapter = d[`chap_${Math.ceil(id / 6)}`];
        expect(text, `page ${i + 1}`).toContain(`<b>${chapter}</b>`);
        const digits = text.match(/\d/g) ?? [];
        expect(digits, `page ${i + 1}`).toEqual([String(id - 6 * (Math.ceil(id / 6) - 1))]);
      });
  });
});
