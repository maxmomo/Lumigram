/**
 * Exhaustive solver.
 *
 * A piece that no light reaches does nothing, so a minimal solution only uses lit pieces. Such a
 * solution can always be built one piece at a time, each new piece going on a cell the light
 * reaches at that moment (take the first unplaced piece along a beam of the final solution: the
 * path leading to it only crosses pieces already placed). So the search only tries lit empty
 * cells, which keeps it small, and stays complete. Already seen piece sets are skipped.
 */
import { Cell, orientName, orientCount, MASK_NAME, cellX, cellY, type Level, type PieceJSON, type ColorName } from './level';
import { createBeams, propagate, evaluate, litEmptyCells, Outcome, UNREACHED } from './beams';

export interface SolveOptions {
  /** Stop after this many search nodes (the result is then not exhaustive). */
  maxNodes?: number;
  /** Stop after this many solutions. */
  maxSolutions?: number;
}

export interface SolveResult {
  /** Solutions found (each a minimal-for-its-branch piece list, in beam order). */
  solutions: PieceJSON[][];
  /** Fewest pieces among the solutions (Infinity if none). */
  minPieces: number;
  nodes: number;
  /** True if the whole search space was explored. */
  exhausted: boolean;
}

export function solve(L: Level, opts: SolveOptions = {}): SolveResult {
  const maxNodes = opts.maxNodes ?? 3_000_000;
  const maxSolutions = opts.maxSolutions ?? 50;
  const type = new Uint8Array(L.type);
  const param = new Uint8Array(L.param);
  const left = Int16Array.from(L.items.map((it) => it.count));
  const itemAt = new Int8Array(L.cells).fill(-1);
  const B = createBeams(L);
  const placed: number[] = [];
  const depthMax = L.pieceCount;
  const cand: Int16Array[] = Array.from({ length: depthMax + 1 }, () => new Int16Array(L.cells));
  const seen = new Set<string>();
  const solutions: PieceJSON[][] = [];
  let nodes = 0;
  let aborted = false;

  // Exact key of a piece set: one character per cell (0 = empty), no sorting needed.
  const codes = new Uint16Array(L.cells);
  const key = (): string => String.fromCharCode.apply(null, codes as unknown as number[]);

  const record = () => {
    // Beam order: when light first leaves each piece.
    const order = placed.map((c) => {
      let best = UNREACHED;
      for (let p = 0; p < 3; p++) for (let d = 0; d < 4; d++) best = Math.min(best, B.time[p * L.cells * 4 + c * 4 + d]);
      return { c, best };
    });
    order.sort((a, b) => a.best - b.best || a.c - b.c);
    solutions.push(order.map(({ c }) => describe(L, c, type[c], param[c])));
  };

  const dfs = (depth: number): void => {
    if (aborted) return;
    if (++nodes > maxNodes) {
      aborted = true;
      return;
    }
    propagate(L, type, param, B);
    if (evaluate(L, B) === Outcome.Win) {
      record();
      if (solutions.length >= maxSolutions) aborted = true;
      return;
    }
    if (depth >= depthMax) return;
    const list = cand[depth];
    const n = litEmptyCells(L, type, B, list);
    for (let i = 0; i < n && !aborted; i++) {
      const c = list[i];
      for (let it = 0; it < L.items.length && !aborted; it++) {
        if (left[it] <= 0) continue;
        const item = L.items[it];
        const orients = orientCount(item.cell);
        for (let o = 0; o < orients && !aborted; o++) {
          type[c] = item.cell;
          param[c] = orients > 1 ? o : item.color;
          itemAt[c] = it;
          codes[c] = 1 + it * 4 + o;
          left[it]--;
          placed.push(c);
          const k = key();
          if (!seen.has(k)) {
            seen.add(k);
            dfs(depth + 1);
          }
          placed.pop();
          left[it]++;
          itemAt[c] = -1;
          codes[c] = 0;
          type[c] = Cell.Empty;
          param[c] = 0;
        }
      }
    }
  };

  dfs(0);
  // Only keep minimal solutions per branch: drop any solution that strictly contains another.
  const sets = solutions.map((sol) => new Set(sol.map(pieceKey)));
  const minimal = solutions.filter((_, i) => !sets.some((o, j) => j !== i && o.size < sets[i].size && [...o].every((k) => sets[i].has(k))));
  return {
    solutions: minimal,
    minPieces: minimal.reduce((m, s) => Math.min(m, s.length), Infinity),
    nodes,
    exhausted: !aborted,
  };
}

export const pieceKey = (p: PieceJSON): string => `${p.at[0]},${p.at[1]}:${p.kind}:${p.o ?? ''}:${p.r ?? ''}:${p.color ?? ''}`;

function describe(L: Level, c: number, t: number, prm: number): PieceJSON {
  const at: [number, number] = [cellX(L, c), cellY(L, c)];
  if (t === Cell.Mirror) return { at, kind: 'mirror', o: orientName(prm) };
  if (t === Cell.Mirror1) return { at, kind: 'mirror1', r: prm };
  if (t === Cell.Filter) return { at, kind: 'filter', color: MASK_NAME[prm] as ColorName };
  return { at, kind: 'prism' };
}
