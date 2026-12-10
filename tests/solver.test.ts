import { describe, expect, it } from 'vitest';
import { compileLevel } from '../src/engine/level';
import { solve } from '../src/engine/solver';
import { lvl } from './helpers';

describe('solver', () => {
  it('finds the single solution of a small level', () => {
    const res = solve(compileLevel(lvl({
      sources: [{ at: [0, 5], dir: 'E', color: 'G' }],
      targets: [{ at: [4, 0], color: 'G' }],
      crystals: [{ at: [1, 2], color: 'G' }],
      inventory: [{ kind: 'mirror', n: 2 }],
    })));
    expect(res.exhausted).toBe(true);
    expect(res.solutions).toEqual([[{ at: [1, 5], kind: 'mirror', o: '/' }, { at: [1, 0], kind: 'mirror', o: '/' }]]);
    expect(res.minPieces).toBe(2);
  });

  it('reports the cheapest solution when pieces are spare', () => {
    const res = solve(compileLevel(lvl({
      sources: [{ at: [0, 4], dir: 'E', color: 'R' }],
      targets: [{ at: [3, 1], color: 'R' }],
      inventory: [{ kind: 'mirror', n: 3 }],
    })));
    expect(res.minPieces).toBe(1);
  });

  it('uses prisms and filters', () => {
    const res = solve(compileLevel(lvl({
      sources: [{ at: [0, 2], dir: 'E', color: 'W' }],
      targets: [{ at: [2, 0], color: 'R' }, { at: [2, 5], color: 'B' }],
      inventory: [{ kind: 'prism', n: 1 }, { kind: 'filter', color: 'R', n: 1 }, { kind: 'filter', color: 'B', n: 1 }],
    })));
    expect(res.solutions.length).toBeGreaterThan(0);
    expect(res.minPieces).toBe(3);
  });

  it('says when there is no solution', () => {
    const res = solve(compileLevel(lvl({
      sources: [{ at: [0, 2], dir: 'E', color: 'R' }],
      targets: [{ at: [2, 0], color: 'B' }],
      inventory: [{ kind: 'mirror', n: 2 }],
    })));
    expect(res.solutions).toEqual([]);
    expect(res.exhausted).toBe(true);
  });

  it('flags a search cut short by its budget', () => {
    const res = solve(compileLevel(lvl({
      sources: [{ at: [0, 2], dir: 'E', color: 'R' }],
      targets: [{ at: [2, 0], color: 'B' }],
      inventory: [{ kind: 'mirror', n: 3 }],
    })), { maxNodes: 5 });
    expect(res.exhausted).toBe(false);
  });
});
