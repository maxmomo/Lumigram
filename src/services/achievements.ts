/**
 * Game Center / Play Games content, computed from the save only (no extra state): the leaderboard and the
 * achievements are re-derived from the best stars per level, so progress made offline or before signing in
 * is reported as soon as the player is signed in.
 *
 * The keys are shared by both platforms; the native plugins turn them into store ids
 * (iOS: "lumigram.achievement.KEY", Android: res/values/game_services.xml). store/game-services.md lists them.
 */

/** Leaderboard: total of the best stars of the main levels (3 per level, 540 at most). */
export const LEADERBOARD_STARS = 'stars';

/** What the save knows beyond stars (the secrets of the notebook). */
export interface Secrets {
  /** The lock of the notebook opened (the word ECLIPSE). */
  prismOpen?: boolean;
}

export interface Achievement {
  key: string;
  earned(stars: readonly number[], levelCount: number, secrets: Secrets): boolean;
}

const done = (stars: readonly number[], id: number) => (stars[id - 1] ?? 0) > 0;
const allDone = (stars: readonly number[], from: number, to: number) => {
  for (let id = from; id <= to; id++) if (!done(stars, id)) return false;
  return true;
};
const perfectCount = (stars: readonly number[]) => stars.filter((s) => s >= 3).length;
/** The secret chapter (the Prism) follows the main levels: 6 levels. */
export const SECRET_LEVELS = 6;

export const TUTORIAL_LEVELS = 6;

export const ACHIEVEMENTS: readonly Achievement[] = [
  { key: 'first_light', earned: (s) => done(s, 1) },
  { key: 'tutorial', earned: (s) => allDone(s, 1, TUTORIAL_LEVELS) },
  { key: 'level_10', earned: (s) => allDone(s, 1, 10) },
  { key: 'level_20', earned: (s) => allDone(s, 1, 20) },
  { key: 'level_60', earned: (s) => allDone(s, 1, 60) },
  { key: 'level_120', earned: (s) => allDone(s, 1, 120) },
  { key: 'level_30', earned: (s, n) => allDone(s, 1, n) },
  { key: 'perfect_10', earned: (s, n) => perfectCount(s.slice(0, n)) >= 10 },
  { key: 'perfect_50', earned: (s, n) => perfectCount(s.slice(0, n)) >= 50 },
  { key: 'all_stars', earned: (s, n) => perfectCount(s.slice(0, n)) >= n },
  // Hidden: the riddle of the notebook, and the secret chapter it opens.
  { key: 'eclipse', earned: (_s, _n, x) => !!x.prismOpen },
  { key: 'prism', earned: (s, n, x) => !!x.prismOpen && allDone(s, n + 1, n + SECRET_LEVELS) },
];

/** Stars of the main levels (`levelCount` first entries; the secret chapter does not count). */
export function totalStars(stars: readonly number[], levelCount = stars.length): number {
  return stars.slice(0, levelCount).reduce((sum, s) => sum + Math.max(0, Math.min(3, s || 0)), 0);
}

export function earnedAchievements(stars: readonly number[], levelCount: number, secrets: Secrets = {}): string[] {
  return ACHIEVEMENTS.filter((a) => a.earned(stars, levelCount, secrets)).map((a) => a.key);
}
