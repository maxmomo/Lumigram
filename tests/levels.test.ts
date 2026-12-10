import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { compileLevel, COLOR_MASK } from '../src/engine/level';
import { Phase } from '../src/engine/game';
import { placeAll, fire, stateOf } from './helpers';

describe('levels', () => {
  it('there are 30 levels, numbered 1..30', () => {
    expect(LEVELS.length).toBe(30);
    LEVELS.forEach((l, i) => expect(l.id).toBe(i + 1));
  });

  it('grids are between 5x6 and 6x8, in portrait', () => {
    for (const l of LEVELS) {
      expect(l.cols, `level ${l.id}`).toBeGreaterThanOrEqual(5);
      expect(l.cols).toBeLessThanOrEqual(6);
      expect(l.rows).toBeGreaterThanOrEqual(6);
      expect(l.rows).toBeLessThanOrEqual(8);
      expect(l.rows).toBeGreaterThan(l.cols);
    }
  });

  it('tutorials 1-6, then lots of objects: prisms, one-sided mirrors, filters, pre-placed pieces', () => {
    LEVELS.forEach((l) => expect(!!l.tutorial, `level ${l.id}`).toBe(l.id <= 6));
    const has = (l: (typeof LEVELS)[number], k: string) =>
      l.inventory.some((i) => i.kind === k) || (l.fixed ?? []).some((p) => p.kind === k);
    const after = LEVELS.filter((l) => l.id > 6);
    expect(after.filter((l) => has(l, 'prism')).length, 'levels with a prism').toBeGreaterThanOrEqual(18);
    expect(after.filter((l) => has(l, 'mirror1')).length, 'levels with a one-sided mirror').toBeGreaterThanOrEqual(8);
    expect(after.filter((l) => (l.fixed ?? []).length > 0).length, 'levels with pre-placed pieces').toBeGreaterThanOrEqual(10);
    for (let id = 19; id <= 24; id++) expect(has(LEVELS[id - 1], 'filter'), `level ${id}`).toBe(true);
    // Late levels have many objects to place or read.
    for (const l of LEVELS.filter((x) => x.id >= 25)) {
      const objects = l.inventory.reduce((n, i) => n + i.n, 0) + (l.fixed ?? []).length;
      expect(objects, `level ${l.id}`).toBeGreaterThanOrEqual(6);
    }
  });

  it('many levels ask for a mixed colour', () => {
    const mixed = LEVELS.filter((l) => l.targets.some((t) => [3, 5, 6, 7].includes(COLOR_MASK[t.color])));
    expect(mixed.length).toBeGreaterThanOrEqual(16);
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
