import { describe, expect, it } from 'vitest';
import { LEVELS, BONUS, levelById } from '../src/levels';
import { GLYPHS, LETTER_LEVELS, PAGES, PHRASE, letterAt, letterSlot, phraseState } from '../src/ui/story';
import fr from '../src/i18n/fr.json';
import en from '../src/i18n/en.json';

describe('the message in the light', () => {
  it('has one letter per letter level, in both languages', () => {
    for (const lang of ['fr', 'en'] as const) {
      expect(PHRASE[lang].replace(/ /g, '').length, lang).toBe(LETTER_LEVELS.length);
    }
  });

  it('can draw every letter', () => {
    for (const lang of ['fr', 'en'] as const)
      for (const ch of PHRASE[lang].replace(/ /g, '')) {
        expect(GLYPHS[ch], ch).toBeDefined();
        expect(GLYPHS[ch].length).toBe(7);
        for (const row of GLYPHS[ch]) expect(row).toMatch(/^[#.]{5}$/);
      }
  });

  it('hides its letters in main levels, one per level, spread over the game', () => {
    expect(new Set(LETTER_LEVELS).size).toBe(LETTER_LEVELS.length);
    expect([...LETTER_LEVELS].sort((a, b) => a - b)).toEqual(LETTER_LEVELS);
    for (const id of LETTER_LEVELS) {
      expect(id).toBeGreaterThan(6);
      expect(id).toBeLessThanOrEqual(LEVELS.length);
      expect(LEVELS[id - 1].tutorial ?? false).toBe(false);
    }
    LETTER_LEVELS.forEach((id, i) => expect(letterSlot(id)).toBe(i));
    expect(letterSlot(1)).toBe(-1);
  });

  it('reveals the letters found and only those', () => {
    const state = phraseState('fr', [0, 2]);
    expect(state[0]).toBe('L');
    expect(state[1]).toBeNull();
    expect(state[2]).toBe(' ');
    expect(state[3]).toBe('B');
    expect(letterAt('fr', 0)).toBe('L');
  });

  it('has a text for every notebook page', () => {
    PAGES.forEach((_, i) => {
      for (const d of [fr, en] as Record<string, string>[]) {
        expect(d[`page_${i + 1}_t`]).toBeTruthy();
        expect(d[`page_${i + 1}`]).toBeTruthy();
      }
    });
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
