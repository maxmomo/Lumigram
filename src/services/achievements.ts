/**
 * Achievements (shown in the app, and sent to Game Center / Play Games when signed in), computed from the save only (no extra state): the leaderboard and the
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
  /** Hidden until earned (the riddle): no title, no description. */
  hidden?: boolean;
  /** Where the player stands: [done, needed]. Earned when done >= needed. */
  progress(stars: readonly number[], levelCount: number, secrets: Secrets): [number, number];
  earned(stars: readonly number[], levelCount: number, secrets: Secrets): boolean;
}

const done = (stars: readonly number[], id: number) => (stars[id - 1] ?? 0) > 0;
const doneCount = (stars: readonly number[], from: number, to: number) => {
  let n = 0;
  for (let id = from; id <= to; id++) if (done(stars, id)) n++;
  return n;
};
const perfectCount = (stars: readonly number[]) => stars.filter((s) => s >= 3).length;
/** The secret chapter (the Prism) follows the main levels: 6 levels. */
export const SECRET_LEVELS = 6;

export const TUTORIAL_LEVELS = 6;

type Progress = Achievement['progress'];
const make = (key: string, progress: Progress, hidden = false): Achievement => ({
  key,
  hidden,
  progress,
  earned: (s, n, x) => {
    const [a, b] = progress(s, n, x);
    return a >= b;
  },
});
const levels = (to: number): Progress => (s) => [doneCount(s, 1, to), to];
const perfect = (k: number): Progress => (s, n) => [Math.min(k, perfectCount(s.slice(0, n))), k];

export const ACHIEVEMENTS: readonly Achievement[] = [
  make('first_light', levels(1)),
  make('tutorial', levels(TUTORIAL_LEVELS)),
  make('level_10', levels(10)),
  make('level_20', levels(20)),
  make('level_60', levels(60)),
  make('level_120', levels(120)),
  make('level_30', (s, n) => [doneCount(s, 1, n), n]),
  make('perfect_10', perfect(10)),
  make('perfect_50', perfect(50)),
  make('all_stars', (s, n) => [perfectCount(s.slice(0, n)), n]),
  // Hidden: the riddle of the notebook, and the secret chapter it opens.
  make('eclipse', (_s, _n, x) => [x.prismOpen ? 1 : 0, 1], true),
  make('prism', (s, n, x) => [x.prismOpen ? doneCount(s, n + 1, n + SECRET_LEVELS) : 0, SECRET_LEVELS], true),
];

/** Stars of the main levels (`levelCount` first entries; the secret chapter does not count). */
export function totalStars(stars: readonly number[], levelCount = stars.length): number {
  return stars.slice(0, levelCount).reduce((sum, s) => sum + Math.max(0, Math.min(3, s || 0)), 0);
}

export function earnedAchievements(stars: readonly number[], levelCount: number, secrets: Secrets = {}): string[] {
  return ACHIEVEMENTS.filter((a) => a.earned(stars, levelCount, secrets)).map((a) => a.key);
}
