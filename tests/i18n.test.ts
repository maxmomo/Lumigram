import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import fr from '../src/i18n/fr.json';
import en from '../src/i18n/en.json';
import { detectLang, setLang, t, type Key } from '../src/i18n';

describe('i18n', () => {
  it('has exactly the same keys in French and English', () => {
    const missingInEn = Object.keys(fr).filter((k) => !(k in en));
    const missingInFr = Object.keys(en).filter((k) => !(k in fr));
    expect(missingInEn, 'missing in en.json').toEqual([]);
    expect(missingInFr, 'missing in fr.json').toEqual([]);
  });

  it('has no empty string', () => {
    for (const [k, v] of [...Object.entries(fr), ...Object.entries(en)]) expect(v.trim(), k).not.toBe('');
  });

  it('matches the reference texts', () => {
    setLang('fr');
    expect(t('objectif')).toBe('Allume chaque ampoule avec sa couleur exacte');
    expect(t('pub_vie')).toBe('Regarder une pub pour +1 vie');
    setLang('en');
    expect(t('objectif')).toBe('Light every bulb with its exact colour');
    expect(t('surexpose')).toBe('Overexposed');
    expect(t('pub_recompense', { s: 3 })).toBe('Reward in 3 s');
  });

  it('follows the device language: French if French, English otherwise', () => {
    expect(detectLang(['fr-FR'])).toBe('fr');
    expect(detectLang(['fr-CA', 'en'])).toBe('fr');
    expect(detectLang(['de-DE'])).toBe('en');
    expect(detectLang([])).toBe('en');
  });

  it('every key used in the source code exists', () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, f.name);
        if (f.isDirectory()) walk(p);
        else if (/\.(ts|html)$/.test(f.name)) files.push(p);
      }
    };
    walk('src');
    files.push('index.html');
    const used = new Set<string>();
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/\bt\('([a-z_]+)'/g)) used.add(m[1]);
      for (const m of src.matchAll(/data-i18n(?:-aria)?="([a-z_]+)"/g)) used.add(m[1]);
    }
    const unknown = [...used].filter((k) => !(k in fr) || !(k in en));
    expect(unknown).toEqual([]);
    expect(used.size).toBeGreaterThan(20);
    void ({} as Key);
  });
});
