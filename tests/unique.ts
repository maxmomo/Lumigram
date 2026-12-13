import { expect, it } from 'vitest';
import { LEVELS, BONUS } from '../src/levels';
import { compileLevel } from '../src/engine/level';
import { solve as solveTs, pieceKey } from '../src/engine/solver';
import { solve } from '../scripts/solver-native';

/**
 * Exhaustive check: a single solution, which needs every piece (split in files to run in parallel).
 * Runs the native port of the solver (scripts/solver-native.c, ~10x faster; the TypeScript solver
 * when there is no C compiler). `tsCheck` also runs the TypeScript solver and checks both agree.
 */
export function uniqueness(from: number, to: number, tsCheck = false): void {
  for (const l of [...LEVELS, ...BONUS]) {
    if (l.tutorial || l.id < from || l.id > to) continue;
    it(`level ${l.id}: a single solution, and it needs every piece`, { timeout: 300_000 }, () => {
      const L = compileLevel(l);
      const res = solve(L, { maxNodes: 20_000_000, maxSolutions: 4 });
      expect(res.exhausted, 'exhaustive').toBe(true);
      expect(res.solutions.length, 'solutions').toBe(1);
      expect(new Set(res.solutions[0].map(pieceKey))).toEqual(new Set([...l.solution, ...(l.turned ?? [])].map(pieceKey)));
      if (tsCheck) expect(solveTs(L, { maxNodes: 20_000_000, maxSolutions: 4 }), 'TypeScript solver').toEqual(res);
    });
  }
}
