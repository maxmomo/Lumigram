/**
 * Game Center / Play Games content, computed from the save only (no extra state): the leaderboard and the
 * achievements are re-derived from the best stars per level, so progress made offline or before signing in
 * is reported as soon as the player is signed in.
 *
 * The keys are shared by both platforms; the native plugins turn them into store ids
 * (iOS: "lumigram.achievement.KEY", Android: res/values/game_services.xml). store/game-services.md lists them.
 */

/** Leaderboard: total of the best stars of every level (3 per level). */
export const LEADERBOARD_STARS = 'stars';

export interface Achievement {
  key: string;
  earned(stars: readonly number[], levelCount: number): boolean;
}

const done = (stars: readonly number[], id: number) => (stars[id - 1] ?? 0) > 0;
const allDone = (stars: readonly number[], from: number, to: number) => {
  for (let id = from; id <= to; id++) if (!done(stars, id)) return false;
  return true;
};
const perfectCount = (stars: readonly number[]) => stars.filter((s) => s >= 3).length;

export const TUTORIAL_LEVELS = 6;

export const ACHIEVEMENTS: readonly Achievement[] = [
  { key: 'first_light', earned: (s) => done(s, 1) },
  { key: 'tutorial', earned: (s) => allDone(s, 1, TUTORIAL_LEVELS) },
  { key: 'level_10', earned: (s) => allDone(s, 1, 10) },
  { key: 'level_20', earned: (s) => allDone(s, 1, 20) },
  { key: 'level_30', earned: (s, n) => allDone(s, 1, n) },
  { key: 'perfect_10', earned: (s) => perfectCount(s) >= 10 },
  { key: 'all_stars', earned: (s, n) => perfectCount(s.slice(0, n)) >= n },
];

export function totalStars(stars: readonly number[]): number {
  return stars.reduce((sum, s) => sum + Math.max(0, Math.min(3, s || 0)), 0);
}

export function earnedAchievements(stars: readonly number[], levelCount: number): string[] {
  return ACHIEVEMENTS.filter((a) => a.earned(stars, levelCount)).map((a) => a.key);
}
