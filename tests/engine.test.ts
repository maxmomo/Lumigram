import { describe, expect, it } from 'vitest';
import { compileLevel, Cell, E, N, S, W } from '../src/engine/level';
import { Outcome, UNREACHED } from '../src/engine/beams';
import {
  place, move, remove, rotate, undo, canUndo, launch, step, backToPlan, clearBoard, applyHint, starsFor,
  isCorrect, Phase, Ev, Act, LIGHT_SPEED,
} from '../src/engine/game';
import { lvl, shine, outAt, placeAll, fire, stateOf } from './helpers';

describe('propagation', () => {
  it('a beam goes straight and leaves the board', () => {
    const { L, B } = shine(lvl({ sources: [{ at: [0, 2], dir: 'E', color: 'R' }], targets: [{ at: [4, 5], color: 'R' }] }));
    for (let x = 0; x < 5; x++) expect(outAt(L, B, x, 2, E)).toBe(1);
    expect(outAt(L, B, 2, 2, N)).toBe(0);
    expect(B.targetMask[0]).toBe(0);
  });

  it('mirrors reflect at right angles, both sides', () => {
    // '/' : travelling E -> N ; '\' : travelling E -> S
    const base = lvl({ sources: [{ at: [0, 2], dir: 'E', color: 'B' }], targets: [{ at: [2, 0], color: 'B' }] });
    const up = shine(base, [{ at: [2, 2], kind: 'mirror', o: '/' }]);
    expect(outAt(up.L, up.B, 2, 2, N)).toBe(4);
    expect(up.outcome).toBe(Outcome.Win);
    const down = shine(base, [{ at: [2, 2], kind: 'mirror', o: '\\' }]);
    expect(outAt(down.L, down.B, 2, 2, S)).toBe(4);
    expect(down.outcome).toBe(Outcome.Unlit);
    // travelling W into '/' goes S ; travelling N into '\' goes W
    const w = shine(lvl({ sources: [{ at: [4, 1], dir: 'W', color: 'G' }], targets: [{ at: [0, 0], color: 'G' }] }), [
      { at: [2, 1], kind: 'mirror', o: '/' },
    ]);
    expect(outAt(w.L, w.B, 2, 1, S)).toBe(2);
    const n = shine(lvl({ sources: [{ at: [2, 5], dir: 'N', color: 'G' }], targets: [{ at: [0, 2], color: 'G' }] }), [
      { at: [2, 2], kind: 'mirror', o: '\\' },
    ]);
    expect(outAt(n.L, n.B, 2, 2, W)).toBe(2);
    expect(n.outcome).toBe(Outcome.Win);
  });

  it('a single-sided mirror reflects on its face and blocks on its back', () => {
    // Beam travelling E into the cell (2, 2).
    const base = lvl({ sources: [{ at: [0, 2], dir: 'E', color: 'R' }], targets: [{ at: [2, 0], color: 'R' }] });
    const outs = (r: number) => {
      const { L, B } = shine(base, [{ at: [2, 2], kind: 'mirror1', r }]);
      return [N, E, S, W].map((d) => outAt(L, B, 2, 2, d));
    };
    expect(outs(0)).toEqual([1, 0, 0, 0]); // '/' facing up-left: comes from W, goes N
    expect(outs(1)).toEqual([0, 0, 0, 0]); // '\' facing up-right: hits the back
    expect(outs(2)).toEqual([0, 0, 0, 0]); // '/' facing down-right: hits the back
    expect(outs(3)).toEqual([0, 0, 1, 0]); // '\' facing down-left: comes from W, goes S
    // From the other side (travelling W) the '/' facing down-right reflects S.
    const w = shine(lvl({ sources: [{ at: [4, 2], dir: 'W', color: 'G' }], targets: [{ at: [2, 5], color: 'G' }] }), [
      { at: [2, 2], kind: 'mirror1', r: 2 },
    ]);
    expect(outAt(w.L, w.B, 2, 2, S)).toBe(2);
    expect(w.outcome).toBe(Outcome.Win);
  });

  it('a single-sided mirror turns through 4 positions, and undo turns it back', () => {
    const s = stateOf(lvl({
      sources: [{ at: [0, 2], dir: 'E', color: 'R' }], targets: [{ at: [2, 0], color: 'R' }],
      inventory: [{ kind: 'mirror1', n: 1 }],
    }));
    expect(place(s, 0, 12, 0)).toBe(Act.Ok);
    for (let k = 1; k <= 4; k++) {
      expect(rotate(s, 12)).toBe(Act.Ok);
      expect(s.param[12]).toBe(k % 4);
    }
    expect(s.type[12]).toBe(Cell.Mirror1);
    rotate(s, 12);
    undo(s);
    expect(s.param[12]).toBe(0);
  });

  it('a prism splits the beam to both sides', () => {
    const r = shine(
      lvl({ sources: [{ at: [2, 5], dir: 'N', color: 'G' }], targets: [{ at: [0, 2], color: 'G' }, { at: [4, 2], color: 'G' }] }),
      [{ at: [2, 2], kind: 'prism' }],
    );
    expect(outAt(r.L, r.B, 2, 2, E)).toBe(2);
    expect(outAt(r.L, r.B, 2, 2, W)).toBe(2);
    expect(outAt(r.L, r.B, 2, 2, N)).toBe(0);
    expect(r.outcome).toBe(Outcome.Win);
  });

  it('colours mix additively and must match exactly', () => {
    const json = lvl({
      sources: [{ at: [0, 3], dir: 'E', color: 'R' }, { at: [4, 0], dir: 'W', color: 'B' }],
      targets: [{ at: [1, 0], color: 'M' }],
    });
    expect(shine(json).outcome).toBe(Outcome.WrongColor); // blue only
    const ok = shine(json, [{ at: [1, 3], kind: 'mirror', o: '/' }]);
    expect(ok.B.targetMask[0]).toBe(5);
    expect(ok.outcome).toBe(Outcome.Win);
    // Too much colour is wrong too.
    const yellow = lvl({ sources: [{ at: [0, 1], dir: 'E', color: 'Y' }], targets: [{ at: [4, 1], color: 'R' }] });
    expect(shine(yellow).outcome).toBe(Outcome.WrongColor);
  });

  it('a filter keeps only its colour, and stops the light when nothing is left', () => {
    const json = lvl({ sources: [{ at: [0, 1], dir: 'E', color: 'W' }], targets: [{ at: [4, 1], color: 'R' }] });
    expect(shine(json, [{ at: [2, 1], kind: 'filter', color: 'R' }]).outcome).toBe(Outcome.Win);
    expect(shine(json, [{ at: [2, 1], kind: 'filter', color: 'M' }]).B.targetMask[0]).toBe(5);
    const blocked = shine(lvl({ sources: [{ at: [0, 1], dir: 'E', color: 'G' }], targets: [{ at: [4, 1], color: 'G' }] }), [
      { at: [2, 1], kind: 'filter', color: 'R' },
    ]);
    expect(blocked.B.targetMask[0]).toBe(0);
    expect(outAt(blocked.L, blocked.B, 1, 1, E)).toBe(2); // the light reaches the filter...
    expect(outAt(blocked.L, blocked.B, 2, 1, E)).toBe(0); // ...and stops there
  });

  it('crystals let light through and must receive their exact colour', () => {
    const json = lvl({
      sources: [{ at: [0, 1], dir: 'E', color: 'G' }],
      targets: [{ at: [4, 1], color: 'G' }],
      crystals: [{ at: [2, 1], color: 'G' }],
    });
    const r = shine(json);
    expect(r.B.crystalMask[0]).toBe(2);
    expect(r.outcome).toBe(Outcome.Win);
    const off = shine({ ...json, crystals: [{ at: [2, 3], color: 'G' }] });
    expect(off.outcome).toBe(Outcome.Unlit);
  });

  it('walls and sources stop the light; targets absorb it', () => {
    const r = shine(lvl({
      walls: [[3, 1]],
      sources: [{ at: [0, 1], dir: 'E', color: 'R' }, { at: [0, 3], dir: 'E', color: 'B' }],
      targets: [{ at: [2, 3], color: 'B' }],
    }));
    expect(outAt(r.L, r.B, 2, 1, E)).toBe(1);
    expect(outAt(r.L, r.B, 3, 1, E)).toBe(0);
    expect(outAt(r.L, r.B, 2, 3, E)).toBe(0); // absorbed
  });

  it('terminates on loops (a prism feeding itself through mirrors)', () => {
    const r = shine(lvl({ sources: [{ at: [0, 2], dir: 'E', color: 'W' }], targets: [{ at: [4, 5], color: 'W' }] }), [
      { at: [2, 2], kind: 'prism' },
      { at: [2, 0], kind: 'mirror', o: '/' },
      { at: [4, 0], kind: 'mirror', o: '\\' },
      { at: [4, 4], kind: 'mirror', o: '/' },
      { at: [2, 4], kind: 'mirror', o: '\\' },
    ]);
    expect(r.B.litCount).toBeGreaterThan(5);
    expect(Number.isFinite(r.B.duration)).toBe(true);
  });

  it('records when the light arrives (cells travelled)', () => {
    const r = shine(lvl({ sources: [{ at: [0, 2], dir: 'E', color: 'R' }], targets: [{ at: [2, 0], color: 'R' }] }), [
      { at: [2, 2], kind: 'mirror', o: '/' },
    ]);
    expect(r.B.targetTime[0]).toBe(4);
    expect(r.B.time[1 * r.L.cells * 4 + (2 * 5 + 2) * 4 + N]).toBe(UNREACHED); // no green anywhere
  });
});

describe('game: planning', () => {
  const json = lvl({
    sources: [{ at: [0, 3], dir: 'E', color: 'R' }, { at: [4, 0], dir: 'W', color: 'B' }],
    targets: [{ at: [1, 0], color: 'M' }],
    walls: [[3, 5]],
    inventory: [{ kind: 'mirror', n: 1 }, { kind: 'prism', n: 1 }],
    solution: [{ at: [1, 3], kind: 'mirror', o: '/' }],
  });

  it('places pieces from the inventory, only on free cells', () => {
    const s = stateOf(json);
    expect(place(s, 0, 7)).toBe(Act.Ok);
    expect(s.left[0]).toBe(0);
    expect(place(s, 0, 8)).toBe(Act.NoPiece);
    expect(place(s, 1, 7)).toBe(Act.Occupied);
    expect(place(s, 1, 15)).toBe(Act.Occupied); // the red source
    expect(place(s, 1, 28)).toBe(Act.Occupied); // a wall
    expect(s.type[7]).toBe(Cell.Mirror);
  });

  it('moves, turns, takes back and undoes', () => {
    const s = stateOf(json);
    place(s, 0, 7);
    expect(move(s, 7, 12)).toBe(Act.Ok);
    expect(s.item[7]).toBe(-1);
    expect(s.item[12]).toBe(0);
    expect(rotate(s, 12)).toBe(Act.Ok);
    expect(s.param[12]).toBe(1);
    place(s, 1, 13);
    expect(rotate(s, 13)).toBe(Act.NotRotatable);
    expect(remove(s, 13)).toBe(Act.Ok);
    expect(s.left[1]).toBe(1);
    // undo: remove, rotate, move, place
    expect(undo(s)).toBe(13);
    expect(s.left[1]).toBe(0);
    undo(s); // place of the prism
    undo(s); // rotate
    expect(s.param[12]).toBe(0);
    undo(s); // move
    expect(s.item[7]).toBe(0);
    undo(s); // place
    expect(s.left[0]).toBe(1);
    expect(canUndo(s)).toBe(false);
  });

  it('fixed pieces cannot be touched', () => {
    const s = stateOf({ ...json, fixed: [{ at: [2, 2], kind: 'mirror', o: '/' }] });
    expect(rotate(s, 12)).toBe(Act.Locked);
    expect(move(s, 12, 13)).toBe(Act.Nothing);
  });
});

describe('game: launch', () => {
  const json = lvl({
    sources: [{ at: [0, 3], dir: 'E', color: 'R' }, { at: [4, 0], dir: 'W', color: 'B' }],
    targets: [{ at: [1, 0], color: 'M' }],
    inventory: [{ kind: 'mirror', n: 1 }],
    solution: [{ at: [1, 3], kind: 'mirror', o: '/' }],
  });

  it('wins when every base receives its colour', () => {
    const s = stateOf(json);
    placeAll(s, json.solution);
    fire(s);
    expect(s.phase).toBe(Phase.Won);
    expect(s.attempts).toBe(1);
  });

  it('fails, then goes back to planning with the pieces kept and a ghost of the shot', () => {
    const s = stateOf(json);
    place(s, 0, 3 * 5 + 1, 1); // '\' : wrong way
    fire(s);
    expect(s.phase).toBe(Phase.Failed);
    backToPlan(s);
    expect(s.phase).toBe(Phase.Plan);
    expect(s.hasGhost).toBe(true);
    expect(s.item[16]).toBe(0);
    rotate(s, 16);
    fire(s);
    expect(s.phase).toBe(Phase.Won);
    expect(s.attempts).toBe(2);
  });

  it('pieces cannot be touched while the light runs', () => {
    const s = stateOf(json);
    launch(s);
    expect(place(s, 0, 16)).toBe(Act.Busy);
  });

  it('is frame-rate independent: same verdict, same moment at 30, 60 and 120 Hz', () => {
    const times = [30, 60, 120].map((hz) => {
      const s = stateOf(json);
      placeAll(s, json.solution);
      return fire(s, hz);
    });
    const expected = (stateOf(json), 0);
    void expected;
    for (const t of times) expect(Math.abs(t - times[2])).toBeLessThan(1 / 30 + 1e-9);
  });

  it('emits a hit event when the light reaches a base, at the right time', () => {
    const s = stateOf(json);
    placeAll(s, json.solution);
    launch(s);
    // The blue source is 3 cells from the base: nothing before 3 / LIGHT_SPEED s.
    step(s, 2.9 / LIGHT_SPEED);
    expect(s.evCount).toBe(0);
    step(s, 0.2 / LIGHT_SPEED);
    expect(s.evCount).toBe(1);
    expect(s.evType[0]).toBe(Ev.TargetHit);
  });
});

describe('game: help and stars', () => {
  const json = lvl({
    sources: [{ at: [0, 5], dir: 'E', color: 'G' }],
    targets: [{ at: [4, 0], color: 'G' }],
    crystals: [{ at: [1, 2], color: 'G' }],
    inventory: [{ kind: 'mirror', n: 2 }],
    solution: [{ at: [1, 5], kind: 'mirror', o: '/' }, { at: [1, 0], kind: 'mirror', o: '/' }],
  });

  it('a hint puts one solution piece in place and locks it', () => {
    const s = stateOf(json);
    const c = applyHint(s);
    expect(c).toBe(26);
    expect(isCorrect(s, json.solution[0])).toBe(true);
    expect(s.locked[26]).toBe(1);
    expect(remove(s, 26)).toBe(Act.Locked);
    expect(s.hintsUsed).toBe(1);
  });

  it('a hint takes a misplaced piece back if the inventory is empty', () => {
    const s = stateOf(json);
    place(s, 0, 7);
    place(s, 0, 8);
    expect(applyHint(s)).toBe(26);
    expect(s.left[0]).toBe(0);
    expect(s.item[7] >= 0 && s.item[8] >= 0).toBe(false);
  });

  it('restarting keeps the tries count', () => {
    const s = stateOf(json);
    fire(s);
    backToPlan(s);
    clearBoard(s);
    expect(s.attempts).toBe(1);
  });

  it('stars: 3 on the first try, 2 on the second, 1 after; help caps at 2', () => {
    expect(starsFor(1, false)).toBe(3);
    expect(starsFor(2, false)).toBe(2);
    expect(starsFor(5, false)).toBe(1);
    expect(starsFor(1, true)).toBe(2);
  });

  it('compiles a level and rejects overlaps', () => {
    expect(() => compileLevel({ ...json, walls: [[0, 5]] })).toThrow();
  });
});
