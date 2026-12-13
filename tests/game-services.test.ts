import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ACHIEVEMENTS, earnedAchievements, SECRET_LEVELS, totalStars } from '../src/services/achievements';
import { GameServices, type GameServicesPlugin } from '../src/services/game-services';
import { createAdService, FakeAdService, LevelPlayService, levelPlayConfigured, NoAdService } from '../src/services/ads';
import { LEVELS } from '../src/levels';

const N = LEVELS.length;
const stars = (...s: number[]) => s;

describe('achievements', () => {
  it('derives everything from the best stars per level', () => {
    expect(earnedAchievements([], N)).toEqual([]);
    expect(earnedAchievements(stars(1), N)).toEqual(['first_light']);
    expect(earnedAchievements(stars(3, 3, 3, 3, 3, 1), N)).toEqual(['first_light', 'tutorial']);
    // A gap (level 3 not done) does not count as the tutorial.
    expect(earnedAchievements(stars(3, 3, 0, 3, 3, 3), N)).toEqual(['first_light']);
    expect(earnedAchievements(Array(N).fill(1), N)).toEqual(['first_light', 'tutorial', 'level_10', 'level_20', 'level_60', 'level_120', 'level_30']);
    expect(earnedAchievements(Array(10).fill(3), N)).toContain('perfect_10');
    // The riddle: the lock opened, then the secret chapter (after the main levels) finished.
    const all = Array(N).fill(3);
    expect(earnedAchievements(all, N)).not.toContain('eclipse');
    expect(earnedAchievements(all, N, { prismOpen: true })).toContain('eclipse');
    expect(earnedAchievements(all, N, { prismOpen: true })).not.toContain('prism');
    expect(earnedAchievements([...all, ...Array(SECRET_LEVELS).fill(1)], N, { prismOpen: true })).toEqual(ACHIEVEMENTS.map((a) => a.key));
    // Secret stars count for no main-level achievement.
    expect(earnedAchievements([...Array(N).fill(0), ...Array(SECRET_LEVELS).fill(3)], N)).toEqual([]);
  });

  it('counts the leaderboard score as the total of stars', () => {
    expect(totalStars([3, 2, 0, 1])).toBe(6);
    expect(totalStars(Array(N).fill(3))).toBe(3 * N);
    // The secret chapter stays out of the leaderboard: 540 at most.
    expect(totalStars([...Array(N).fill(3), ...Array(SECRET_LEVELS).fill(3)], N)).toBe(3 * N);
  });

  it('has an Android id slot for every key (res/values/game_services.xml)', () => {
    const xml = readFileSync('android/app/src/main/res/values/game_services.xml', 'utf8');
    expect(xml).toContain('name="gs_leaderboard_stars"');
    for (const a of ACHIEVEMENTS) expect(xml, a.key).toContain(`name="gs_achievement_${a.key}"`);
  });
});

/** In-memory plugin recording what reaches the native side. */
function fakePlugin(opts: { available?: boolean; signedIn?: boolean } = {}) {
  const calls = { scores: [] as number[], unlocked: [] as string[], shown: [] as string[] };
  let signedIn = opts.signedIn ?? true;
  const notSignedIn = () => Object.assign(new Error('Not signed in'), { code: 'NOT_SIGNED_IN' });
  const plugin: GameServicesPlugin = {
    isAvailable: async () => ({ available: opts.available ?? true, signedIn }),
    signIn: async () => ({ signedIn }),
    submitScore: async ({ score }) => {
      if (!signedIn) throw notSignedIn();
      calls.scores.push(score);
    },
    unlockAchievement: async ({ achievement }) => {
      if (!signedIn) throw notSignedIn();
      calls.unlocked.push(achievement);
    },
    showLeaderboard: async () => {
      if (!signedIn) throw notSignedIn();
      calls.shown.push('leaderboard');
    },
    showAchievements: async () => {
      if (!signedIn) throw notSignedIn();
      calls.shown.push('achievements');
    },
  };
  return { plugin, calls, setSignedIn: (v: boolean) => (signedIn = v) };
}

describe('GameServices', () => {
  it('reports the score and each achievement once', async () => {
    const f = fakePlugin();
    const gs = new GameServices(true, f.plugin);
    await gs.start();
    expect(gs.available).toBe(true);
    await gs.sync(stars(3), N);
    await gs.sync(stars(3), N); // nothing new
    await gs.sync(stars(3, 2, 3, 3, 3, 3), N);
    expect(f.calls.scores).toEqual([3, 17]);
    expect(f.calls.unlocked).toEqual(['first_light', 'tutorial']);
  });

  it('catches up after a late sign-in, without losing progress made signed out', async () => {
    const f = fakePlugin({ signedIn: false });
    const gs = new GameServices(true, f.plugin);
    await gs.start();
    await gs.sync(stars(3, 3), N);
    expect(f.calls.scores).toEqual([]);
    f.setSignedIn(true); // e.g. signed in from iOS Settings
    await gs.sync(stars(3, 3, 1), N);
    expect(f.calls.scores).toEqual([7]);
    expect(f.calls.unlocked).toEqual(['first_light']);
  });

  it('stays silent on the web and when the platform is not configured', async () => {
    const web = new GameServices(false, fakePlugin().plugin);
    await web.start();
    expect(web.available).toBe(false);
    expect(await web.showAchievements()).toBe('unavailable');

    const f = fakePlugin({ available: false });
    const android = new GameServices(true, f.plugin);
    await android.start();
    await android.sync(stars(3), N);
    expect(android.available).toBe(false);
    expect(f.calls.scores).toEqual([]);
  });

  it('opens the native screens, or says the player must sign in', async () => {
    const f = fakePlugin();
    const gs = new GameServices(true, f.plugin);
    await gs.start();
    expect(await gs.showLeaderboard()).toBe('shown');
    expect(await gs.showAchievements()).toBe('shown');
    f.setSignedIn(false);
    expect(await gs.showAchievements()).toBe('signed-out');
    expect(f.calls.shown).toEqual(['leaderboard', 'achievements']);
  });
});

describe('ads', () => {
  const overlay = async () => true;

  it('uses the fake ad on the web only', async () => {
    const web = createAdService(overlay, 'web');
    expect(web).toBeInstanceOf(FakeAdService);
    expect(await web.showRewarded()).toBe('rewarded');
  });

  it('keeps ads off on a platform whose LevelPlay ids are still TODO', async () => {
    for (const p of ['ios', 'android']) {
      const svc = createAdService(overlay, p);
      if (levelPlayConfigured(p)) {
        expect(svc).toBeInstanceOf(LevelPlayService);
      } else {
        expect(svc).toBeInstanceOf(NoAdService);
        expect(svc.hasPrivacyOptions).toBe(false);
        expect(await svc.showRewarded()).toBe('unavailable');
      }
    }
  });
});
