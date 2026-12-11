/**
 * Rewarded ads ("+1 life", "Preview") behind an interface.
 *
 * Native: Unity LevelPlay (networks ironSource Ads and Unity Ads) through the capacitor-levelplay-ads plugin,
 * set up the same way as in pronoVelo (docs/LEVELPLAY.md there):
 *  - consent (the plugin's own window, see ads-consent.ts), then Apple's tracking prompt (ATT), then the SDK;
 *    a refusal still gives ads, non-personalised;
 *  - rewarded video only: the player chooses to watch it. No interstitial, no banner;
 *  - an ad never blocks the game: loading gives up after 10 s, a video that never reports its end after 3 min.
 * An id still set to "TODO" turns ads off on its platform (the buttons then say no ad is available).
 * Test build: VITE_ADS_TEST=1 (LevelPlay test mode). Never test real ads on a device not declared in
 * LevelPlay (Setup > Test devices), and never tap your own ads.
 *
 * Web / development: a fake ad (a 3-second overlay) that always rewards.
 */
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import type { LevelPlayAdsPlugin } from 'capacitor-levelplay-ads';
import { consentOptions } from './ads-consent';

/** rewarded: reward earned; dismissed: closed before the end; unavailable: no ad could be shown. */
export type RewardResult = 'rewarded' | 'dismissed' | 'unavailable';

export interface AdService {
  /** Consent, tracking prompt and SDK start. Never throws; safe to call again. */
  init(): Promise<void>;
  /** Shows a rewarded ad. Never throws. */
  showRewarded(): Promise<RewardResult>;
  /** True when the player can review their ad choices (settings row). */
  readonly hasPrivacyOptions: boolean;
  /** Reopens the consent window. */
  showPrivacyOptions(): Promise<void>;
}

// ---- LevelPlay ids (platform.ironsrc.com: Apps > Lumigram, Setup > Ad units). Not secrets: shipped in every app.
export const LEVELPLAY = {
  appKey: { ios: 'TODO', android: 'TODO' },
  rewarded: { ios: 'TODO', android: 'TODO' }, // "Vidéo" (rewarded video) ad unit
} as const;

const TESTING = import.meta.env.VITE_ADS_TEST === '1';
const LOAD_TIMEOUT_MS = 10_000;
const SHOW_MAX_MS = 3 * 60_000; // safety net if the "closed" event never arrives
const REWARD_GRACE_MS = 600; // the reward can arrive just after the close

type Platform = 'ios' | 'android';
const isReady = (id: string) => !!id && !id.startsWith('TODO');

/** True when LevelPlay is fully configured for this platform. */
export function levelPlayConfigured(platform: string): platform is Platform {
  return (platform === 'ios' || platform === 'android') && isReady(LEVELPLAY.appKey[platform]) && isReady(LEVELPLAY.rewarded[platform]);
}

const errText = (e: unknown) => {
  const o = e as { code?: string; message?: string } | null;
  return `${o?.code ?? ''} ${o?.message ?? String(e)}`.trim();
};

export class LevelPlayService implements AdService {
  readonly hasPrivacyOptions = true;
  // The plugin is a Capacitor proxy that exposes a fake `then`: never return it from an async function
  // (awaiting it would hang). It is always wrapped in an object.
  private plugin: { lp: LevelPlayAdsPlugin } | null | undefined;
  private initP: Promise<void> | null = null;
  private canRequestAds = false;

  constructor(private readonly platform: Platform) {}

  private async load(): Promise<{ lp: LevelPlayAdsPlugin } | null> {
    if (this.plugin !== undefined) return this.plugin;
    try {
      const mod = await import('capacitor-levelplay-ads');
      this.plugin = { lp: mod.LevelPlayAds };
    } catch (e) {
      console.warn('[ads] plugin missing', e);
      this.plugin = null;
    }
    return this.plugin;
  }

  init(): Promise<void> {
    this.initP ??= (async () => {
      const p = await this.load();
      if (!p) return;
      try {
        // 1. Consent: the plugin's window the first time, the stored decision afterwards.
        const consent = await p.lp.requestConsentInfo(consentOptions());
        this.canRequestAds = consent?.canRequestAds !== false;
        // 2. iOS: Apple's tracking prompt (shown once by iOS, then returns the stored choice).
        if (this.platform === 'ios') {
          try {
            await p.lp.requestTrackingAuthorization();
          } catch (e) {
            console.warn('[ads] ATT skipped', e);
          }
        }
        // 3. SDK.
        await p.lp.initialize({ appKey: LEVELPLAY.appKey[this.platform], isTesting: TESTING });
      } catch (e) {
        console.warn('[ads] init failed', errText(e));
        this.initP = null; // retried on the next ad
      }
    })();
    return this.initP;
  }

  async showRewarded(): Promise<RewardResult> {
    await this.init();
    if (!this.canRequestAds) return 'unavailable';
    const p = await this.load();
    if (!p) return 'unavailable';
    const { lp } = p;
    let earned = false;
    let finish!: (how: 'closed' | 'failed' | 'timeout') => void;
    const finished = new Promise<'closed' | 'failed' | 'timeout'>((resolve) => (finish = resolve));
    const handles: PluginListenerHandle[] = [];
    try {
      handles.push(await lp.addListener('onRewardedAdRewarded', () => (earned = true)));
      handles.push(await lp.addListener('onRewardedAdClosed', () => finish('closed')));
      handles.push(await lp.addListener('onRewardedAdDisplayFailed', (e) => {
        console.warn('[ads] display failed', errText(e));
        finish('failed');
      }));
      let timer: ReturnType<typeof setTimeout> | undefined;
      const loaded = await Promise.race([
        lp.loadRewarded({ adUnitId: LEVELPLAY.rewarded[this.platform] }).then(
          () => true,
          (e) => (console.warn('[ads] load failed', errText(e)), false),
        ),
        new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), LOAD_TIMEOUT_MS))),
      ]);
      clearTimeout(timer);
      if (!loaded) return 'unavailable';
      await lp.showRewarded();
      const end = await Promise.race([finished, new Promise<'timeout'>((r) => setTimeout(() => r('timeout'), SHOW_MAX_MS))]);
      if (!earned && end === 'closed') await new Promise((r) => setTimeout(r, REWARD_GRACE_MS));
      if (earned) return 'rewarded';
      return end === 'failed' ? 'unavailable' : 'dismissed';
    } catch (e) {
      console.warn('[ads] rewarded failed', errText(e));
      return earned ? 'rewarded' : 'unavailable';
    } finally {
      for (const h of handles) await h.remove().catch(() => {});
    }
  }

  async showPrivacyOptions(): Promise<void> {
    const p = await this.load();
    if (!p) return;
    try {
      const consent = await p.lp.showPrivacyOptions(consentOptions());
      this.canRequestAds = consent?.canRequestAds !== false;
    } catch (e) {
      console.warn('[ads] privacy options failed', errText(e));
    }
  }
}

/** Native build whose LevelPlay ids are not filled in yet: no ad, no consent window. */
export class NoAdService implements AdService {
  readonly hasPrivacyOptions = false;
  async init(): Promise<void> {}
  async showRewarded(): Promise<RewardResult> {
    return 'unavailable';
  }
  async showPrivacyOptions(): Promise<void> {}
}

/** Development stand-in: shows an overlay for a few seconds, then grants the reward. */
export class FakeAdService implements AdService {
  readonly hasPrivacyOptions = false;
  constructor(private readonly overlay: (seconds: number) => Promise<boolean>) {}
  async init(): Promise<void> {}
  async showRewarded(): Promise<RewardResult> {
    return (await this.overlay(3)) ? 'rewarded' : 'dismissed';
  }
  async showPrivacyOptions(): Promise<void> {}
}

export function createAdService(fakeOverlay: (seconds: number) => Promise<boolean>, platform = Capacitor.getPlatform()): AdService {
  if (platform === 'web') return new FakeAdService(fakeOverlay);
  return levelPlayConfigured(platform) ? new LevelPlayService(platform) : new NoAdService();
}
