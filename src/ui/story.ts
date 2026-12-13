/**
 * The thread through the game (see DECISIONS.md, "Le fil rouge"):
 * - the sky: every level won lights a star; a chapter is a constellation, named once complete;
 * - the notebook of the inventor who left the workshop: a page per milestone, some of them clues;
 * - a riddle: on seven levels, the solved light draws a letter on the board. Nothing records it:
 *   the player has to notice. Once every level is done, a lock appears in the notebook; the
 *   word (ECLIPSE) opens the secret chapter, the Prism.
 */

/** The word of the lock (the same in both languages). */
export const CODE = 'ECLIPSE';

/**
 * The level whose solved light draws each letter of the code, in the order of the word. Not in
 * the order of the game: playing through gives S, I, E, L, C, E, P; the notebook gives the order.
 */
export const LETTER_LEVELS = [76, 135, 87, 57, 166, 28, 141];

/** Normalise an answer typed or dialled on the lock. */
export const codeOk = (word: string): boolean => word.toUpperCase().replace(/[^A-Z]/g, '') === CODE;

/**
 * Notebook pages, in reading order: a foreword, one clue per letter of the code (page k = letter
 * k, unlocked with the chapter that hides it, so they come out of order), a final note.
 * `after` = the chapter to finish. Their text is in the i18n files (page_N_t / page_N).
 */
export type Sketch = 'mirror' | 'prism' | 'filter' | 'mix' | 'dark' | 'dichroic' | 'portal' | 'relay' | 'source' | 'rainbow' | 'turn';
export const PAGES: { after: number; sketch: Sketch; clue: boolean }[] = [
  { after: 1, sketch: 'source', clue: false },
  ...LETTER_LEVELS.map((id, i) => ({ after: Math.ceil(id / 6), sketch: (['prism', 'filter', 'mix', 'mirror', 'turn', 'dichroic', 'rainbow'] as Sketch[])[i], clue: true })),
  { after: 30, sketch: 'dark', clue: false },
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
