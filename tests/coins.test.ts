import { describe, expect, it } from 'vitest';
import { parseSave } from '../src/services/save';
import { LEVEL_REWARD } from '../src/engine/coins';
import { applyHint, createState, hintAvailable } from '../src/engine/game';
import { compileLevel } from '../src/engine/level';
import { LEVELS } from '../src/levels';

describe('coins', () => {
  it('pays an older save for the levels already finished', () => {
    expect(parseSave(JSON.stringify({ stars: [3, 2, 0, 1] }), 0).coins).toBe(3 * LEVEL_REWARD);
  });

  it('keeps the stored balance', () => {
    expect(parseSave(JSON.stringify({ stars: [3], coins: 5 }), 0).coins).toBe(5);
  });

  it('offers a hint only while something is left to put right', () => {
    const s = createState(compileLevel(LEVELS[12]));
    let n = 0;
    while (hintAvailable(s)) {
      expect(applyHint(s)).toBeGreaterThanOrEqual(0);
      expect(++n).toBeLessThan(20);
    }
    expect(applyHint(s)).toBe(-1);
  });
});
