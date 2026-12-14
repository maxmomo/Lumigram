/**
 * Persistent save (progress, stars, lives, settings) through @capacitor/preferences
 * (UserDefaults on iOS, SharedPreferences on Android, localStorage on the web).
 */
import { Preferences } from '@capacitor/preferences';
import { fullLives, type LivesData } from '../engine/lives';
import { LEVEL_REWARD } from '../engine/coins';
import type { Lang } from '../i18n';
import type { ThemePref } from '../theme';

export interface SaveData {
  version: 1;
  /** Best stars per level id (index = id - 1), 0 = not completed. */
  stars: number[];
  /** Highest unlocked level id. */
  unlocked: number;
  /** Last level played (for "Continue"). */
  current: number;
  lives: LivesData;
  settings: { sound: boolean; haptics: boolean; lang: Lang | null; theme: ThemePref };
  /** Board elements already introduced to the player ("New" card). */
  seen: string[];
  /** Levels won in a row on the first try (any failed shot breaks it), and the record. */
  streak: number;
  bestStreak: number;
  /** Secrets found (easter eggs). */
  eggs: string[];
  /** The lock of the notebook opened with the right word: the secret chapter is there. */
  prismOpen: boolean;
  /** Last chapter whose first level refilled the lives (each new chapter starts with full lives). */
  chapterRefill: number;
  /** Notebook entries already read (pages, then the lock): the notebook shows a dot while something is new. */
  pagesRead: number;
  /** Spent on extra hints. */
  coins: number;
}

const KEY = 'lumigram.save.v1';

export function defaultSave(now: number): SaveData {
  return {
    version: 1,
    stars: [],
    unlocked: 1,
    current: 1,
    lives: fullLives(now),
    settings: { sound: true, haptics: true, lang: null, theme: 'night' },
    seen: [],
    streak: 0,
    bestStreak: 0,
    eggs: [],
    prismOpen: false,
    chapterRefill: -1,
    pagesRead: 0,
    coins: 0,
  };
}

/** Merge stored JSON with defaults, ignoring anything malformed. */
export function parseSave(raw: string | null, now: number): SaveData {
  const d = defaultSave(now);
  if (!raw) return d;
  try {
    const p = JSON.parse(raw) as Partial<SaveData>;
    if (Array.isArray(p.stars)) d.stars = p.stars.map((n) => (Number.isFinite(n) ? Math.max(0, Math.min(3, n)) : 0));
    if (Number.isFinite(p.unlocked)) d.unlocked = Math.max(1, p.unlocked!);
    if (Number.isFinite(p.current)) d.current = Math.max(1, p.current!);
    if (p.lives && Number.isFinite(p.lives.lives) && Number.isFinite(p.lives.since)) d.lives = { lives: p.lives.lives, since: p.lives.since };
    if (Array.isArray(p.seen)) d.seen = p.seen.filter((x): x is string => typeof x === 'string');
    if (Number.isFinite(p.streak)) d.streak = Math.max(0, p.streak!);
    if (Number.isFinite(p.bestStreak)) d.bestStreak = Math.max(d.streak, p.bestStreak!);
    if (Array.isArray(p.eggs)) d.eggs = p.eggs.filter((x): x is string => typeof x === 'string');
    d.prismOpen = p.prismOpen === true;
    if (Number.isInteger(p.chapterRefill)) d.chapterRefill = p.chapterRefill!;
    if (Number.isFinite(p.pagesRead)) d.pagesRead = Math.max(0, p.pagesRead!);
    // A save from before coins existed is paid for the levels already finished.
    d.coins = Number.isFinite(p.coins) ? Math.max(0, p.coins!) : d.stars.filter((n) => n > 0).length * LEVEL_REWARD;
    if (p.settings) {
      d.settings.sound = p.settings.sound !== false;
      d.settings.haptics = p.settings.haptics !== false;
      d.settings.lang = p.settings.lang === 'fr' || p.settings.lang === 'en' ? p.settings.lang : null;
      const th = p.settings.theme;
      d.settings.theme = th === 'day' || th === 'auto' ? th : 'night';
    }
  } catch {
    /* corrupted save: start fresh */
  }
  return d;
}

export class SaveStore {
  data: SaveData;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private constructor(data: SaveData) {
    this.data = data;
  }

  static async load(now = Date.now()): Promise<SaveStore> {
    let raw: string | null = null;
    try {
      raw = (await Preferences.get({ key: KEY })).value;
    } catch {
      raw = null;
    }
    return new SaveStore(parseSave(raw, now));
  }

  /** Write soon (coalesces bursts of changes). */
  save(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => void this.flush(), 250);
  }

  /** Write now (lives lost, level completed, app going to background). */
  async flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      await Preferences.set({ key: KEY, value: JSON.stringify(this.data) });
    } catch {
      /* storage unavailable: keep playing */
    }
  }
}
