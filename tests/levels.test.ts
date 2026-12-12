import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { compileLevel, COLOR_MASK, type LevelJSON } from '../src/engine/level';
import { Phase } from '../src/engine/game';
import { CHAPTERS } from '../src/ui/workshop';
import { placeAll, fire, stateOf } from './helpers';

const has = (l: LevelJSON, k: string) => l.inventory.some((i) => i.kind === k) || (l.fixed ?? []).some((p) => p.kind === k);
const objects = (l: LevelJSON) => l.inventory.reduce((n, i) => n + i.n, 0) + (l.fixed ?? []).length;
const toPlace = (l: LevelJSON) => l.inventory.reduce((n, i) => n + i.n, 0);
const chapter = (n: number) => LEVELS.slice(6 * (n - 1), 6 * n);

describe('levels', () => {
  it('132 levels, numbered 1..132, in chapters of six that cover them all', () => {
    expect(LEVELS.length).toBe(132);
    LEVELS.forEach((l, i) => expect(l.id).toBe(i + 1));
    expect(CHAPTERS.length * 6).toBe(LEVELS.length);
    CHAPTERS.forEach((c, i) => {
      expect(c.from).toBe(6 * i + 1);
      expect(c.to).toBe(6 * i + 6);
    });
  });

  it('grids are between 5x6 and 7x10, in portrait, and grow with the levels', () => {
    for (const l of LEVELS) {
      expect(l.cols, `level ${l.id}`).toBeGreaterThanOrEqual(5);
      expect(l.cols).toBeLessThanOrEqual(7);
      expect(l.rows).toBeGreaterThanOrEqual(6);
      expect(l.rows).toBeLessThanOrEqual(10);
      expect(l.rows).toBeGreaterThan(l.cols);
      // The board grows chapter by chapter: 6x9 from chapter 6, 7x9 from chapter 8, 7x10 from chapter 12.
      if (l.id >= 31) expect(l.cols * 10 + l.rows, `level ${l.id}`).toBeGreaterThanOrEqual(69);
      if (l.id >= 43) expect(l.cols * 10 + l.rows, `level ${l.id}`).toBeGreaterThanOrEqual(79);
      if (l.id >= 67) expect(l.cols * 10 + l.rows, `level ${l.id}`).toBe(80);
    }
    expect(LEVELS.filter((l) => l.cols === 7 && l.rows === 10).length).toBeGreaterThanOrEqual(60);
  });

  it('each chapter is about what its name says', () => {
    LEVELS.forEach((l) => expect(!!l.tutorial, `level ${l.id}`).toBe(l.id <= 6));
    // 2 Mirrors: mirrors only. 3 Prisms: a prism in each, no filter. 4 Filters: a filter in each.
    for (const l of chapter(2)) expect(has(l, 'prism') || has(l, 'filter'), `level ${l.id}`).toBe(false);
    for (const l of chapter(3)) expect(has(l, 'prism') && !has(l, 'filter'), `level ${l.id}`).toBe(true);
    for (const l of chapter(4)) expect(has(l, 'filter'), `level ${l.id}`).toBe(true);
    // 7 One-sided, 14 Hidden sides: one-sided mirrors in each.
    for (const l of [...chapter(7), ...chapter(14)]) expect(has(l, 'mirror1'), `level ${l.id}`).toBe(true);
    // 8 Three projectors, 15 Four projectors.
    for (const l of chapter(8)) expect(l.sources.length, `level ${l.id}`).toBe(3);
    for (const l of chapter(15)) expect(l.sources.length, `level ${l.id}`).toBe(4);
    // 9 White light: white projectors and filters.
    for (const l of chapter(9)) expect(l.sources.some((s) => s.color === 'W') && has(l, 'filter'), `level ${l.id}`).toBe(true);
    // 10 Mixed colours: only yellow, magenta, cyan... projectors with a mixed colour.
    for (const l of chapter(10)) expect(l.sources.some((s) => ['Y', 'M', 'C'].includes(s.color)), `level ${l.id}`).toBe(true);
    // 11 Rings: three or more.
    for (const l of chapter(11)) expect((l.crystals ?? []).length, `level ${l.id}`).toBeGreaterThanOrEqual(3);
    // 17 Seven pieces: at least seven to place.
    for (const l of chapter(17)) expect(toPlace(l), `level ${l.id}`).toBeGreaterThanOrEqual(7);
  });

  it('more and more objects', () => {
    for (const l of LEVELS.filter((x) => x.id >= 25)) expect(objects(l), `level ${l.id}`).toBeGreaterThanOrEqual(5);
    for (const l of LEVELS.filter((x) => x.id >= 43)) expect(objects(l), `level ${l.id}`).toBeGreaterThanOrEqual(7);
    for (const l of LEVELS.filter((x) => x.id >= 67)) expect(objects(l), `level ${l.id}`).toBeGreaterThanOrEqual(8);
    for (const l of LEVELS.filter((x) => x.id >= 97)) expect(toPlace(l), `level ${l.id}`).toBeGreaterThanOrEqual(6);
    const after = LEVELS.filter((l) => l.id > 6);
    expect(after.filter((l) => has(l, 'prism')).length, 'levels with a prism').toBeGreaterThanOrEqual(100);
    expect(after.filter((l) => has(l, 'mirror1')).length, 'levels with a one-sided mirror').toBeGreaterThanOrEqual(20);
    expect(after.filter((l) => has(l, 'filter')).length, 'levels with a filter').toBeGreaterThanOrEqual(50);
    expect(after.filter((l) => (l.fixed ?? []).length > 0).length, 'levels with pre-placed pieces').toBeGreaterThanOrEqual(90);
  });

  it('many levels ask for a mixed colour', () => {
    const mixed = LEVELS.filter((l) => l.targets.some((t) => [3, 5, 6, 7].includes(COLOR_MASK[t.color])));
    expect(mixed.length).toBeGreaterThanOrEqual(90);
  });

  it('the stored solution uses exactly the inventory, and wins when played', () => {
    for (const l of LEVELS) {
      const L = compileLevel(l);
      expect(l.solution.length, `level ${l.id}`).toBe(L.pieceCount);
      const s = stateOf(l);
      placeAll(s, l.solution);
      expect([...s.left].every((n) => n === 0), `level ${l.id} inventory used`).toBe(true);
      fire(s);
      expect(s.phase, `level ${l.id}`).toBe(Phase.Won);
    }
  });
});
