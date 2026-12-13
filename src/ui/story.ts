/**
 * The thread through the game (see DECISIONS.md, "Le fil rouge"):
 * - the sky: every level won lights a star; a chapter is a constellation, named once complete;
 * - the notebook of the inventor who left the workshop: a page per milestone;
 * - a message hidden in the light: on some levels, once won, the light draws a letter. The
 *   letters, in the notebook, spell a sentence; complete, it opens the secret chapter, the Prism.
 */
import type { Lang } from '../i18n';

/** The hidden sentence (same number of letters in both languages: one per slot). */
export const PHRASE: Record<Lang, string> = {
  fr: 'LE BLANC CACHE UN ARC EN CIEL',
  en: 'WHITE LIGHT HIDES A RAINBOW',
};
const letters = (lang: Lang) => PHRASE[lang].replace(/ /g, '');

/** The level that reveals each letter (slot i of the sentence, spaces skipped). Spread over the game. */
export const LETTER_LEVELS = [9, 17, 24, 32, 40, 47, 55, 63, 71, 78, 86, 94, 102, 109, 117, 125, 133, 140, 148, 156, 164, 171, 179];

/** Slot revealed by a level, -1 if none. */
export const letterSlot = (id: number): number => LETTER_LEVELS.indexOf(id);
/** Letter of a slot in a language. */
export const letterAt = (lang: Lang, slot: number): string => letters(lang)[slot];

/** The sentence as found so far: one entry per character, null for a letter not found yet. */
export function phraseState(lang: Lang, found: readonly number[]): (string | null)[] {
  let slot = 0;
  return [...PHRASE[lang]].map((ch) => (ch === ' ' ? ' ' : found.includes(slot++) ? ch : null));
}

/** 5 x 7 pixel letters drawn by the light (rows top to bottom, '#' = lit). */
export const GLYPHS: Record<string, string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
};

/**
 * Notebook pages: unlocked when a chapter is finished (`after` = chapter number). Their text
 * is in the i18n files (page_N_t / page_N).
 */
export const PAGES: { after: number; sketch: 'mirror' | 'prism' | 'filter' | 'mix' | 'dark' | 'dichroic' | 'portal' | 'relay' | 'source' | 'rainbow' }[] = [
  { after: 1, sketch: 'mirror' },
  { after: 3, sketch: 'prism' },
  { after: 4, sketch: 'filter' },
  { after: 10, sketch: 'mix' },
  { after: 12, sketch: 'dark' },
  { after: 14, sketch: 'dichroic' },
  { after: 19, sketch: 'portal' },
  { after: 22, sketch: 'relay' },
  { after: 27, sketch: 'source' },
  { after: 30, sketch: 'rainbow' },
];

/** Tiny deterministic random in [0, 1) (layout of the sky). */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return (s >>> 8) / 16777216;
  };
}

/** Width of the sky drawing (SVG units); its height follows the number of chapters. */
export const SKY_W = 360;
export const SKY_STEP = 112;

/**
 * Where the stars of chapter `c` (0-based) sit, and in which order they are joined. Chapters
 * wind down the sky like a river of constellations.
 */
export function constellation(c: number): { cx: number; cy: number; stars: [number, number][]; order: number[] } {
  const R = rng(9173 + c * 7919);
  const cx = SKY_W / 2 + Math.sin(c * 1.37 + 0.6) * 92;
  const cy = 76 + c * SKY_STEP;
  const stars: [number, number][] = [];
  for (let i = 0; i < 6; i++) {
    // Keep stars apart: retry a few times if too close to another one.
    let p: [number, number] = [0, 0];
    for (let tries = 0; tries < 20; tries++) {
      const a = R() * Math.PI * 2;
      const r = 14 + R() * 40;
      p = [cx + Math.cos(a) * r * 1.25, cy + Math.sin(a) * r * 0.85];
      if (stars.every(([x, y]) => Math.hypot(x - p[0], y - p[1]) > 18)) break;
    }
    stars.push([Math.max(14, Math.min(SKY_W - 14, p[0])), p[1]]);
  }
  // Join them along a path: start from the leftmost, always the nearest star not yet joined.
  const order = [stars.reduce((m, s, i) => (s[0] < stars[m][0] ? i : m), 0)];
  while (order.length < 6) {
    const [x, y] = stars[order[order.length - 1]];
    let best = -1;
    for (let i = 0; i < 6; i++) {
      if (order.includes(i)) continue;
      if (best < 0 || Math.hypot(stars[i][0] - x, stars[i][1] - y) < Math.hypot(stars[best][0] - x, stars[best][1] - y)) best = i;
    }
    order.push(best);
  }
  return { cx, cy, stars, order };
}
