import { describe, expect, it } from 'vitest';
import { settle, loseLife, addLife, msToNext, formatCountdown, MAX_LIVES, REGEN_MS } from '../src/engine/lives';

describe('lives', () => {
  const t0 = 1_700_000_000_000;

  it('starts the regen clock when losing a life from full', () => {
    const d = loseLife({ lives: 5, since: 0 }, t0);
    expect(d).toEqual({ lives: 4, since: t0 });
    expect(msToNext(d, t0)).toBe(REGEN_MS);
  });

  it('regenerates one life every 20 minutes, from timestamps', () => {
    let d = loseLife(loseLife(loseLife({ lives: 5, since: 0 }, t0), t0 + 1000), t0 + 2000);
    expect(d.lives).toBe(2);
    expect(settle(d, t0 + REGEN_MS - 1).lives).toBe(2);
    expect(settle(d, t0 + REGEN_MS).lives).toBe(3);
    d = settle(d, t0 + REGEN_MS + 5000);
    expect(msToNext(d, t0 + REGEN_MS + 5000)).toBe(REGEN_MS - 5000);
    expect(settle(d, t0 + 10 * REGEN_MS).lives).toBe(MAX_LIVES);
  });

  it('never goes below 0 or above 5, and survives a clock going backwards', () => {
    expect(loseLife({ lives: 0, since: t0 }, t0).lives).toBe(0);
    expect(addLife({ lives: 5, since: t0 }, t0).lives).toBe(5);
    expect(settle({ lives: 1, since: t0 + 1e9 }, t0)).toEqual({ lives: 1, since: t0 });
  });

  it('formats the countdown', () => {
    expect(formatCountdown(REGEN_MS)).toBe('20:00');
    expect(formatCountdown(61_500)).toBe('01:02');
  });
});
