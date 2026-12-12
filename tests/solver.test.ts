import { describe, expect, it } from 'vitest';
import { compileLevel, orientCount, orientName, Cell, MASK_NAME, type Level, type PieceJSON } from '../src/engine/level';
import { solve, pieceKey } from '../src/engine/solver';
import { createBeams, propagate, evaluate, litEmptyCells, Outcome } from '../src/engine/beams';
import { LEVELS } from '../src/levels';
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
    const res = solve(compileLevel(LEVELS[19]), { maxNodes: 5 });
    expect(res.exhausted).toBe(false);
  });

  it('finds the same solutions as a plain search, on random boards', () => {
    let rand = 12345;
    const R = () => ((rand = (Math.imul(rand, 1103515245) + 12345) >>> 0) >>> 8) / 16777216;
    const pick = <T>(a: readonly T[]): T => a[Math.floor(R() * a.length)];
    const colors = ['R', 'G', 'B', 'Y', 'M', 'C', 'W'] as const;
    let solvable = 0;
    for (let k = 0; k < 400; k++) {
      const cols = 4 + Math.floor(R() * 2);
      const rows = 4 + Math.floor(R() * 2);
      const used = new Set<number>();
      const free = (): [number, number] => {
        for (;;) {
          const c = Math.floor(R() * cols * rows);
          if (!used.has(c)) {
            used.add(c);
            return [c % cols, Math.floor(c / cols)];
          }
        }
      };
      const json = lvl({
        cols, rows,
        sources: Array.from({ length: 1 + Math.floor(R() * 2) }, () => ({ at: free(), dir: pick(['N', 'E', 'S', 'W'] as const), color: pick(colors) })),
        targets: Array.from({ length: 1 + Math.floor(R() * 2) }, () => ({ at: free(), color: pick(colors) })),
        crystals: R() < 0.4 ? [{ at: free(), color: pick(colors) }] : [],
        walls: R() < 0.5 ? [free()] : [],
        inventory: Array.from({ length: 2 + Math.floor(R() * 2) }, () => {
          const kind = pick(['mirror', 'mirror1', 'prism', 'filter', 'mirror'] as const);
          return kind === 'filter' ? { kind, color: pick(colors), n: 1 } : { kind, n: 1 };
        }),
      });
      const L = compileLevel(json);
      const a = minimalSets(solve(L, { maxSolutions: 1000 }).solutions);
      const b = minimalSets(plainSolve(L));
      expect(a, JSON.stringify(json)).toEqual(b);
      if (b.length) solvable++;
    }
    expect(solvable).toBeGreaterThan(10);
  });
});

/** Piece sets that contain no other one, sorted. */
function minimalSets(sols: PieceJSON[][]): string[] {
  const sets = [...new Set(sols.map((s) => s.map(pieceKey).sort().join('|')))];
  return sets.filter((x) => !sets.some((y) => y !== x && y.split('|').every((p) => x.split('|').includes(p)))).sort();
}

/** Reference: every set of pieces, each placed on a lit empty cell, without any pruning. */
function plainSolve(L: Level): PieceJSON[][] {
  const type = new Uint8Array(L.type);
  const param = new Uint8Array(L.param);
  const left = L.items.map((it) => it.count);
  const B = createBeams(L);
  const out: PieceJSON[][] = [];
  const placed: PieceJSON[] = [];
  const seen = new Set<string>();
  const dfs = (): void => {
    propagate(L, type, param, B);
    if (evaluate(L, B) === Outcome.Win) {
      out.push([...placed]);
      return;
    }
    const list = new Int16Array(L.cells);
    const n = litEmptyCells(L, type, B, list);
    for (let i = 0; i < n; i++) {
      const c = list[i];
      L.items.forEach((item, it) => {
        if (!left[it]) return;
        const orients = orientCount(item.cell);
        for (let o = 0; o < orients; o++) {
          type[c] = item.cell;
          param[c] = orients > 1 ? o : item.color;
          const p: PieceJSON = { at: [c % L.cols, Math.floor(c / L.cols)], kind: item.kind };
          if (item.kind === 'mirror') p.o = orientName(o);
          if (item.kind === 'mirror1') p.r = o;
          if (item.kind === 'filter') p.color = MASK_NAME[item.color] as PieceJSON['color'];
          placed.push(p);
          left[it]--;
          const key = placed.map(pieceKey).sort().join('|');
          if (!seen.has(key)) {
            seen.add(key);
            dfs();
          }
          left[it]++;
          placed.pop();
          type[c] = Cell.Empty;
          param[c] = 0;
        }
      });
    }
  };
  dfs();
  return out;
}
