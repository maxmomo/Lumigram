/**
 * Lives: pure functions over stored timestamps (no running timer), so the count stays right
 * after the app is closed or the phone restarts.
 */
export const MAX_LIVES = 5;
export const REGEN_MS = 20 * 60 * 1000;

export interface LivesData {
  lives: number;
  /** Start of the current regeneration period (ms since epoch). Meaningless when full. */
  since: number;
}

export const fullLives = (now: number): LivesData => ({ lives: MAX_LIVES, since: now });

/** Apply the regeneration that happened up to `now`. */
export function settle(d: LivesData, now: number): LivesData {
  let lives = Math.max(0, Math.min(MAX_LIVES, Math.floor(d.lives)));
  let since = d.since;
  if (lives >= MAX_LIVES) return { lives: MAX_LIVES, since: now };
  if (!Number.isFinite(since) || since > now) since = now; // clock moved backwards: restart the period
  const gained = Math.floor((now - since) / REGEN_MS);
  if (gained > 0) {
    lives = Math.min(MAX_LIVES, lives + gained);
    since = lives >= MAX_LIVES ? now : since + gained * REGEN_MS;
  }
  return { lives, since };
}

export function loseLife(d: LivesData, now: number): LivesData {
  const s = settle(d, now);
  if (s.lives <= 0) return s;
  // Losing a life from full starts the regeneration clock now.
  return { lives: s.lives - 1, since: s.lives >= MAX_LIVES ? now : s.since };
}

export function addLife(d: LivesData, now: number): LivesData {
  const s = settle(d, now);
  const lives = Math.min(MAX_LIVES, s.lives + 1);
  return { lives, since: lives >= MAX_LIVES ? now : s.since };
}

/** Milliseconds until the next life, or 0 when full. */
export function msToNext(d: LivesData, now: number): number {
  const s = settle(d, now);
  if (s.lives >= MAX_LIVES) return 0;
  return Math.max(0, s.since + REGEN_MS - now);
}

/** "mm:ss" */
export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}
