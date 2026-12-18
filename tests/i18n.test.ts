import { describe, expect, it } from 'vitest';
import { detectLang, DICTS, LANGS } from '../src/i18n';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const tags = (s: string) => [...s.matchAll(/<\/?(b|s)>/g)].map((m) => m[0]);

describe('i18n', () => {
  const fr = DICTS.fr;
  for (const lang of LANGS) {
    it(`${lang} has every key of fr, with the same placeholders and tags`, () => {
      const d = DICTS[lang];
      expect(Object.keys(fr).filter((k) => !(k in d))).toEqual([]);
      expect(Object.keys(d).filter((k) => !(k in fr))).toEqual([]);
      for (const k of Object.keys(fr)) {
        expect(placeholders(d[k]), `${lang}.${k}`).toEqual(placeholders(fr[k]));
        expect(tags(d[k]), `${lang}.${k} tags`).toEqual(tags(fr[k]));
        expect(d[k], `${lang}.${k} dash`).not.toMatch(/[—–]/);
      }
    });
  }

  it('picks the first language of the device that the game has', () => {
    expect(detectLang(['de-AT', 'en'])).toBe('de');
    expect(detectLang(['nl-NL', 'pt-BR'])).toBe('pt');
    expect(detectLang(['ja'])).toBe('en');
    expect(detectLang([])).toBe('en');
  });
});
