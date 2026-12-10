import { expect, it } from 'vitest';
import { LEVELS } from '../src/levels';
import { compileLevel } from '../src/engine/level';
import { solve, pieceKey } from '../src/engine/solver';

/** Exhaustive check: a single solution, which needs every piece (split in files to run in parallel). */
export function uniqueness(from: number, to: number): void {
  for (const l of LEVELS) {
    if (l.tutorial || l.id < from || l.id > to) continue;
    it(`level ${l.id}: a single solution, and it needs every piece`, { timeout: 120_000 }, () => {
      const res = solve(compileLevel(l), { maxNodes: 4_000_000, maxSolutions: 4 });
      expect(res.exhausted, 'exhaustive').toBe(true);
      expect(res.solutions.length, 'solutions').toBe(1);
      expect(new Set(res.solutions[0].map(pieceKey))).toEqual(new Set(l.solution.map(pieceKey)));
    });
  }
}
