/**
 * Game Center (iOS) and Google Play Games (Android): one leaderboard (total stars) and the achievements of
 * achievements.ts. Both go through the "GameServices" plugin that lives in the native projects
 * (ios/App/App/GameServicesPlugin.swift, android/.../GameServicesPlugin.java).
 *
 * - Sign-in at launch (Apple asks for it; Play Games v2 signs in by itself), never blocking the game.
 * - Everything is derived from the save and reported again after each win and each sign-in: nothing is lost
 *   when the player was offline or signed out. Achievements already reported in this session are skipped.
 * - On the web, and on Android while Play Games is not configured, the service is unavailable: no buttons.
 */
import { Capacitor, registerPlugin } from '@capacitor/core';
import { earnedAchievements, LEADERBOARD_STARS, totalStars, type Secrets } from './achievements';

export interface GameServicesPlugin {
  isAvailable(): Promise<{ available: boolean; signedIn: boolean }>;
  signIn(options?: { interactive?: boolean }): Promise<{ signedIn: boolean }>;
  submitScore(options: { leaderboard: string; score: number }): Promise<void>;
  unlockAchievement(options: { achievement: string }): Promise<unknown>;
  showLeaderboard(options: { leaderboard: string }): Promise<void>;
  showAchievements(): Promise<void>;
}

const Native = registerPlugin<GameServicesPlugin>('GameServices');

/** Result of opening a native screen. */
export type ShowResult = 'shown' | 'signed-out' | 'unavailable';

const SIGN_IN_TIMEOUT_MS = 15_000;

export class GameServices {
  /** True once the native side says it can work (iOS always; Android when configured). */
  available = false;
  private signedIn = false;
  private reported = new Set<string>();
  private bestScore = -1;
  private syncing: Promise<void> = Promise.resolve();

  constructor(
    private readonly native = Capacitor.isNativePlatform(),
    private readonly plugin: GameServicesPlugin = Native,
  ) {}

  /** "Game Center" on iOS, "Play Games" on Android (used in messages). */
  get name(): string {
    return Capacitor.getPlatform() === 'ios' ? 'Game Center' : 'Play Games';
  }

  /** Checks availability and signs in. Resolves when done; never throws. */
  async start(): Promise<void> {
    if (!this.native) return;
    try {
      this.available = (await this.plugin.isAvailable()).available;
      if (!this.available) return;
      const r = await Promise.race([
        this.plugin.signIn(),
        new Promise<{ signedIn: boolean }>((resolve) => setTimeout(() => resolve({ signedIn: false }), SIGN_IN_TIMEOUT_MS)),
      ]);
      this.signedIn = r.signedIn;
    } catch (e) {
      console.warn('[games] start failed', e);
    }
  }

  /**
   * Reports the leaderboard score and the earned achievements from the best stars per level.
   * Calls are queued so two syncs never interleave.
   */
  sync(stars: readonly number[], levelCount: number, secrets: Secrets = {}): Promise<void> {
    this.syncing = this.syncing.then(() => this.doSync([...stars], levelCount, { ...secrets }));
    return this.syncing;
  }

  private async doSync(stars: number[], levelCount: number, secrets: Secrets): Promise<void> {
    if (!this.available) return;
    if (!this.signedIn) {
      // Signed in later (iOS Settings, Play Games app)? Ask quietly, without any screen.
      try {
        this.signedIn = (await this.plugin.isAvailable()).signedIn;
      } catch {
        return;
      }
      if (!this.signedIn) return;
    }
    const score = totalStars(stars, levelCount);
    if (score > this.bestScore) {
      try {
        await this.plugin.submitScore({ leaderboard: LEADERBOARD_STARS, score });
        this.bestScore = score;
      } catch (e) {
        this.onError(e);
      }
    }
    for (const key of earnedAchievements(stars, levelCount, secrets)) {
      if (this.reported.has(key)) continue;
      try {
        await this.plugin.unlockAchievement({ achievement: key });
        this.reported.add(key);
      } catch (e) {
        this.onError(e);
      }
    }
  }

  private onError(e: unknown): void {
    if ((e as { code?: string })?.code === 'NOT_SIGNED_IN') this.signedIn = false;
    else console.warn('[games]', e);
  }

  showLeaderboard(): Promise<ShowResult> {
    return this.show(() => this.plugin.showLeaderboard({ leaderboard: LEADERBOARD_STARS }));
  }

  showAchievements(): Promise<ShowResult> {
    return this.show(() => this.plugin.showAchievements());
  }

  private async show(open: () => Promise<void>): Promise<ShowResult> {
    if (!this.available) return 'unavailable';
    try {
      // Android shows Play's sign-in screen here if needed; iOS cannot ask twice per launch (Settings only).
      if (!this.signedIn) this.signedIn = (await this.plugin.signIn({ interactive: true })).signedIn;
      await open();
      this.signedIn = true;
      return 'shown';
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'NOT_SIGNED_IN') {
        this.signedIn = false;
        return 'signed-out';
      }
      console.warn('[games] show failed', e);
      return 'unavailable';
    }
  }
}
