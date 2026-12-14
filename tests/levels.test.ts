import { describe, expect, it } from 'vitest';
import { LEVELS, BONUS } from '../src/levels';
import { extraBeam, looseEnd } from '../scripts/level-gen';
import { compileLevel, cellOf, COLOR_MASK, type LevelJSON } from '../src/engine/level';
import { Phase, Act, rotate, isCorrect } from '../src/engine/game';
import { compositions } from '../src/engine/beams';
import { CHAPTERS } from '../src/ui/workshop';
import { placeAll, fire, stateOf } from './helpers';

const has = (l: LevelJSON, k: string) => l.inventory.some((i) => i.kind === k) || (l.fixed ?? []).some((p) => p.kind === k);
/** Pieces (to place and pre-placed), plus the newer board objects: dark bulbs, fibres, relays. */
const objects = (l: LevelJSON) =>
  l.inventory.reduce((n, i) => n + i.n, 0) + (l.fixed ?? []).length + (l.darks ?? []).length + (l.portals ?? []).length + (l.relays ?? []).length;
const toPlace = (l: LevelJSON) => l.inventory.reduce((n, i) => n + i.n, 0);
const chapter = (n: number) => LEVELS.slice(6 * (n - 1), 6 * n);

describe('levels', () => {
  it('180 levels, numbered 1..180, in chapters of six that cover them all', () => {
    expect(LEVELS.length).toBe(180);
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
      // The board grows chapter by chapter: 6x9 from chapter 6, 7x9 from chapter 8, 7x10 from chapter 13.
      if (l.id >= 31) expect(l.cols * 10 + l.rows, `level ${l.id}`).toBeGreaterThanOrEqual(69);
      if (l.id >= 43) expect(l.cols * 10 + l.rows, `level ${l.id}`).toBeGreaterThanOrEqual(79);
      if (l.id >= 73) expect(l.cols * 10 + l.rows, `level ${l.id}`).toBe(80);
    }
    expect(LEVELS.filter((l) => l.cols === 7 && l.rows === 10).length).toBeGreaterThanOrEqual(60);
  });

  it('projectors are primary (red, green, blue) or white: mixed colours are made on the board', () => {
    for (const l of LEVELS) for (const src of l.sources) expect(['R', 'G', 'B', 'W'], `level ${l.id}`).toContain(src.color);
  });

  it('each chapter is about what its name says', () => {
    LEVELS.forEach((l) => expect(!!l.tutorial, `level ${l.id}`).toBe(l.id <= 6));
    // 2 Mirrors: mirrors only. 3 Prisms: a prism in each, no filter. 4 Filters: a filter in each.
    for (const l of chapter(2)) expect(has(l, 'prism') || has(l, 'filter'), `level ${l.id}`).toBe(false);
    for (const l of chapter(3)) expect(has(l, 'prism') && !has(l, 'filter'), `level ${l.id}`).toBe(true);
    for (const l of chapter(4)) expect(has(l, 'filter'), `level ${l.id}`).toBe(true);
    // 7 One-sided, 16 Hidden sides: one-sided mirrors in each.
    for (const l of [...chapter(7), ...chapter(16)]) expect(has(l, 'mirror1'), `level ${l.id}`).toBe(true);
    // 8 Three projectors, 18 Four projectors.
    for (const l of chapter(8)) expect(l.sources.length, `level ${l.id}`).toBe(3);
    for (const l of chapter(18)) expect(l.sources.length, `level ${l.id}`).toBe(4);
    // The new objects, each with its own chapter: 12 Night bulbs, 14 Dichroics, 17 Turn it,
    // 19 Optical fibres, 22 Relays; then mixed in.
    const dark = (l: LevelJSON) => (l.darks ?? []).length > 0;
    const turn = (l: LevelJSON) => (l.fixed ?? []).some((p) => p.turn);
    const fibre = (l: LevelJSON) => (l.portals ?? []).length > 0;
    const relay = (l: LevelJSON) => (l.relays ?? []).length > 0;
    for (const l of chapter(12)) expect(dark(l), `level ${l.id}`).toBe(true);
    for (const l of chapter(14)) expect(has(l, 'dichroic'), `level ${l.id}`).toBe(true);
    for (const l of [...chapter(17), ...chapter(20)]) expect(turn(l), `level ${l.id}`).toBe(true);
    for (const l of [...chapter(19), ...chapter(26)]) expect(fibre(l), `level ${l.id}`).toBe(true);
    for (const l of chapter(22)) expect(relay(l), `level ${l.id}`).toBe(true);
    for (const l of chapter(27)) expect(fibre(l) && relay(l), `level ${l.id}`).toBe(true);
    for (const l of chapter(25)) expect(dark(l) && has(l, 'dichroic'), `level ${l.id}`).toBe(true);
    // Never before their chapter.
    for (const l of LEVELS) {
      if (l.id < 67) expect(dark(l), `level ${l.id}`).toBe(false);
      if (l.id < 79) expect(has(l, 'dichroic'), `level ${l.id}`).toBe(false);
      if (l.id < 97) expect(turn(l), `level ${l.id}`).toBe(false);
      if (l.id < 109) expect(fibre(l), `level ${l.id}`).toBe(false);
      if (l.id < 127) expect(relay(l), `level ${l.id}`).toBe(false);
    }
    // 29 Chain reaction: at least three of the five new objects in each.
    for (const l of chapter(29)) expect([dark(l), has(l, 'dichroic'), turn(l), fibre(l), relay(l)].filter(Boolean).length, `level ${l.id}`).toBeGreaterThanOrEqual(3);
    // 9 White light: white projectors and filters.
    for (const l of chapter(9)) expect(l.sources.some((s) => s.color === 'W') && has(l, 'filter'), `level ${l.id}`).toBe(true);
    // 10 Blends: each level asks for a colour made of several beams.
    const mixedNeed = (c: string) => [3, 5, 6, 7].includes(COLOR_MASK[c as 'R']);
    for (const l of chapter(10)) expect([...l.targets, ...(l.crystals ?? [])].some((x) => mixedNeed(x.color)), `level ${l.id}`).toBe(true);
    // 11 Rings: three or more.
    for (const l of chapter(11)) expect((l.crystals ?? []).length, `level ${l.id}`).toBeGreaterThanOrEqual(3);
    // 21 Seven pieces: at least seven to place.
    for (const l of chapter(21)) expect(toPlace(l), `level ${l.id}`).toBeGreaterThanOrEqual(7);
  });

  it('more and more objects (chapters that introduce a new object start lighter)', () => {
    // Chapters that introduce an object start lighter; so does the letter C (57), drawn by hand
    // before night bulbs exist (nothing to add outside the letter but walls).
    const intro = (l: LevelJSON) => [12, 14, 17, 19, 22].includes(Math.ceil(l.id / 6)) || l.id === 57;
    for (const l of LEVELS.filter((x) => x.id >= 25 && !intro(x))) expect(objects(l), `level ${l.id}`).toBeGreaterThanOrEqual(5);
    for (const l of LEVELS.filter((x) => x.id >= 43 && !intro(x))) expect(objects(l), `level ${l.id}`).toBeGreaterThanOrEqual(6);
    for (const l of LEVELS.filter((x) => x.id >= 115 && !intro(x))) expect(objects(l), `level ${l.id}`).toBeGreaterThanOrEqual(7);
    for (const l of LEVELS.filter((x) => x.id >= 163)) expect(toPlace(l), `level ${l.id}`).toBeGreaterThanOrEqual(5);
    const after = LEVELS.filter((l) => l.id > 6);
    expect(after.filter((l) => has(l, 'prism')).length, 'levels with a prism').toBeGreaterThanOrEqual(140);
    expect(after.filter((l) => has(l, 'mirror1')).length, 'levels with a one-sided mirror').toBeGreaterThanOrEqual(20);
    expect(after.filter((l) => has(l, 'filter')).length, 'levels with a filter').toBeGreaterThanOrEqual(50);
    expect(after.filter((l) => (l.fixed ?? []).length > 0).length, 'levels with pre-placed pieces').toBeGreaterThanOrEqual(90);
  });

  it('bulbs and rings that must be composed show their parts, which add up to their colour', () => {
    let composed = 0;
    for (const l of LEVELS) {
      const k = compositions(compileLevel(l));
      const check = (parts: number[], need: number) => {
        if (!parts.length) return;
        composed++;
        expect(parts.length, `level ${l.id}`).toBeGreaterThanOrEqual(2);
        expect(parts.includes(need), `level ${l.id}`).toBe(false); // one beam would be enough
        expect(parts.reduce((m, p) => m | p, 0), `level ${l.id}`).toBe(need);
      };
      k.targets.forEach((p, i) => check(p, COLOR_MASK[l.targets[i].color]));
      k.crystals.forEach((p, i) => check(p, COLOR_MASK[l.crystals![i].color]));
    }
    expect(composed).toBeGreaterThan(100);
  });

  it('many levels ask for a mixed colour', () => {
    const mixed = LEVELS.filter((l) => l.targets.some((t) => [3, 5, 6, 7].includes(COLOR_MASK[t.color])));
    expect(mixed.length).toBeGreaterThanOrEqual(120);
  });

  it('the stored solution uses exactly the inventory, and wins when played', () => {
    for (const l of LEVELS) {
      const L = compileLevel(l);
      expect(l.solution.length, `level ${l.id}`).toBe(L.pieceCount);
      // Pieces that turn start the wrong way: the level is not won as it opens.
      expect((l.turned ?? []).length, `level ${l.id} turned`).toBe(L.turnCell.length);
      const s = stateOf(l);
      for (const p of l.turned ?? []) {
        const c = cellOf(L, p.at);
        let n = 0;
        while (!isCorrect(s, p) && n++ < 4) expect(rotate(s, c), `level ${l.id} turn`).toBe(Act.Ok);
        expect(isCorrect(s, p), `level ${l.id} turn`).toBe(true);
      }
      placeAll(s, l.solution);
      expect([...s.left].every((n) => n === 0), `level ${l.id} inventory used`).toBe(true);
      fire(s);
      expect(s.phase, `level ${l.id}`).toBe(Phase.Won);
    }
  });

  it('clean light: in every solution, each beam ends in a bulb (never in a wall, a projector or off the board)', () => {
    for (const l of [...LEVELS, ...BONUS]) {
      const L = compileLevel({ ...l, fixed: [...(l.fixed ?? []).filter((p) => !p.turn), ...(l.turned ?? []), ...l.solution], turned: [], inventory: [] });
      expect(looseEnd(L), `level ${l.id}`).toBe(false);
      // And every beam that enters a bulb is needed for its colour.
      expect(extraBeam(L), `level ${l.id}`).toBe(false);
    }
  });
});

