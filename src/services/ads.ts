/**
 * Ads behind an interface: Google AdMob (plugin @capacitor-community/admob).
 *
 * Three formats:
 *  - rewarded video: the player chooses to watch it ("+1 life", extra hint, preview);
 *  - interstitial: after every 5th level, between the win screen and the next screen;
 *  - banner: at the bottom of the level list only, never over the board.
 *
 * Order at start: consent (Google's UMP form, only where the law asks for it), Apple's tracking prompt (ATT),
 * then the SDK. A refusal still gives ads, non-personalised. An ad never blocks the game: loading gives up
 * after a few seconds, an ad that never reports its end after 3 minutes.
 *
 * Ids: the AdMob ids are not secrets (they ship in every app). An ad unit still set to "TODO" turns ads off on
 * its platform (the buttons then say no ad is available). Test build: VITE_ADS_TEST=1 uses Google's test units.
 * The app ids themselves live in the native files (Info.plist, AndroidManifest.xml).
 *
 * Web / development: a fake ad (a 3-second overlay) that always rewards, no banner.
 */
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import type { AdMob as AdMobPlugin } from '@capacitor-community/admob';

/** rewarded: reward earned; dismissed: closed before the end; unavailable: no ad could be shown. */
export type RewardResult = 'rewarded' | 'dismissed' | 'unavailable';

export interface AdService {
  /** Consent, tracking prompt and SDK start. Never throws; safe to call again. */
  init(): Promise<void>;
  /** Shows a rewarded ad. Never throws. */
  showRewarded(): Promise<RewardResult>;
  /** Starts loading an interstitial, to be shown a moment later. */
  prepareInterstitial(): void;
  /** Shows the interstitial prepared before (nothing if it is not ready in time). Never throws. */
  showInterstitial(): Promise<void>;
  /** Banner at the bottom of the screen; hidden again with hideBanner(). */
  showBanner(): Promise<void>;
  hideBanner(): Promise<void>;
  /** True when the player can review their ad choices (settings row). */
  readonly hasPrivacyOptions: boolean;
  /** Reopens the consent window. */
  showPrivacyOptions(): Promise<void>;
}

// ---- AdMob ad units (admob.google.com: Apps > Lumigram > Ad units).
export const ADMOB = {
  banner: { ios: 'ca-app-pub-9866816597114383/5573345436', android: 'ca-app-pub-9866816597114383/9885317507' },
  interstitial: { ios: 'ca-app-pub-9866816597114383/9201278451', android: 'ca-app-pub-9866816597114383/9392850146' },
  rewarded: { ios: 'ca-app-pub-9866816597114383/6411463586', android: 'ca-app-pub-9866816597114383/5517505117' },
} as const;

// Google's public test units.
const TEST_UNITS = {
  banner: { ios: 'ca-app-pub-3940256099942544/2435281174', android: 'ca-app-pub-3940256099942544/9214589741' },
  interstitial: { ios: 'ca-app-pub-3940256099942544/4411468910', android: 'ca-app-pub-3940256099942544/1033173712' },
  rewarded: { ios: 'ca-app-pub-3940256099942544/1712485313', android: 'ca-app-pub-3940256099942544/5224354917' },
} as const;

const TESTING = import.meta.env.VITE_ADS_TEST === '1';
const LOAD_TIMEOUT_MS = 10_000;
const INTERSTITIAL_WAIT_MS = 4_000; // the player never waits longer than this for an interstitial
const SHOW_MAX_MS = 3 * 60_000; // safety net if the "closed" event never arrives
const REWARD_GRACE_MS = 600; // the reward can arrive just after the close

type Platform = 'ios' | 'android';
type Kind = keyof typeof ADMOB;
const isReady = (id: string) => !!id && !id.startsWith('TODO');
const unit = (kind: Kind, platform: Platform) => (TESTING ? TEST_UNITS[kind][platform] : ADMOB[kind][platform]);

/** True when the three ad units are filled in (or the test build is on) for this platform. */
export function admobConfigured(platform: string): platform is Platform {
  if (platform !== 'ios' && platform !== 'android') return false;
  return (['banner', 'interstitial', 'rewarded'] as Kind[]).every((k) => isReady(unit(k, platform)));
}

const errText = (e: unknown) => {
  const o = e as { code?: string | number; message?: string } | null;
  return `${o?.code ?? ''} ${o?.message ?? String(e)}`.trim();
};

type Plugin = typeof AdMobPlugin;
type Mod = typeof import('@capacitor-community/admob');

export class AdMobService implements AdService {
  // The plugin is a Capacitor proxy that exposes a fake `then`: never return it from an async function
  // (awaiting it would hang). It is always wrapped in an object.
  private mod: { m: Mod; ad: Plugin } | null | undefined;
  private initP: Promise<void> | null = null;
  private canRequestAds = false;
  private privacyOptions = false;
  private interstitial: Promise<boolean> | null = null;
  private bannerOn = false;
  private bannerSize: PluginListenerHandle | null = null;

  constructor(private readonly platform: Platform) {}

  get hasPrivacyOptions(): boolean {
    return this.privacyOptions;
  }

  private async load(): Promise<{ m: Mod; ad: Plugin } | null> {
    if (this.mod !== undefined) return this.mod;
    try {
      const m = await import('@capacitor-community/admob');
      this.mod = { m, ad: m.AdMob };
    } catch (e) {
      console.warn('[ads] plugin missing', e);
      this.mod = null;
    }
    return this.mod;
  }

  init(): Promise<void> {
    this.initP ??= (async () => {
      const p = await this.load();
      if (!p) return;
      try {
        // 1. Consent (Google's UMP form): shown only where it is required, once.
        let info = await p.ad.requestConsentInfo();
        if (info.isConsentFormAvailable && info.status === p.m.AdmobConsentStatus.REQUIRED) info = await p.ad.showConsentForm();
        this.canRequestAds = info.canRequestAds !== false;
        this.privacyOptions = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
        // 2. iOS: Apple's tracking prompt (shown once by iOS, then returns the stored choice).
        if (this.platform === 'ios') {
          try {
            await p.ad.requestTrackingAuthorization();
          } catch (e) {
            console.warn('[ads] ATT skipped', e);
          }
        }
        // 3. SDK.
        await p.ad.initialize({ initializeForTesting: TESTING });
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
    const { ad, m } = p;
    let earned = false;
    let finish!: (how: 'closed' | 'failed' | 'timeout') => void;
    const finished = new Promise<'closed' | 'failed' | 'timeout'>((resolve) => (finish = resolve));
    const handles: PluginListenerHandle[] = [];
    try {
      handles.push(await ad.addListener(m.RewardAdPluginEvents.Rewarded, () => (earned = true)));
      handles.push(await ad.addListener(m.RewardAdPluginEvents.Dismissed, () => finish('closed')));
      handles.push(
        await ad.addListener(m.RewardAdPluginEvents.FailedToShow, (e) => {
          console.warn('[ads] display failed', errText(e));
          finish('failed');
        }),
      );
      let timer: ReturnType<typeof setTimeout> | undefined;
      const loaded = await Promise.race([
        ad.prepareRewardVideoAd({ adId: unit('rewarded', this.platform), isTesting: TESTING }).then(
          () => true,
          (e) => (console.warn('[ads] load failed', errText(e)), false),
        ),
        new Promise<boolean>((resolve) => (timer = setTimeout(() => resolve(false), LOAD_TIMEOUT_MS))),
      ]);
      clearTimeout(timer);
      if (!loaded) return 'unavailable';
      await ad.showRewardVideoAd();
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

  prepareInterstitial(): void {
    this.interstitial = (async () => {
      await this.init();
      if (!this.canRequestAds) return false;
      const p = await this.load();
      if (!p) return false;
      try {
        await p.ad.prepareInterstitial({ adId: unit('interstitial', this.platform), isTesting: TESTING });
        return true;
      } catch (e) {
        console.warn('[ads] interstitial load failed', errText(e));
        return false;
      }
    })();
  }

  async showInterstitial(): Promise<void> {
    const ready = this.interstitial;
    this.interstitial = null;
    if (!ready) return;
    const ok = await Promise.race([ready, new Promise<boolean>((r) => setTimeout(() => r(false), INTERSTITIAL_WAIT_MS))]);
    const p = await this.load();
    if (!ok || !p) return;
    const { ad, m } = p;
    let finish!: () => void;
    const closed = new Promise<void>((resolve) => (finish = resolve));
    const handles: PluginListenerHandle[] = [];
    try {
      handles.push(await ad.addListener(m.InterstitialAdPluginEvents.Dismissed, () => finish()));
      handles.push(await ad.addListener(m.InterstitialAdPluginEvents.FailedToShow, () => finish()));
      await ad.showInterstitial();
      await Promise.race([closed, new Promise<void>((r) => setTimeout(r, SHOW_MAX_MS))]);
    } catch (e) {
      console.warn('[ads] interstitial failed', errText(e));
    } finally {
      for (const h of handles) await h.remove().catch(() => {});
    }
  }

  async showBanner(): Promise<void> {
    if (this.bannerOn) return;
    await this.init();
    if (!this.canRequestAds) return;
    const p = await this.load();
    if (!p) return;
    try {
      this.bannerOn = true;
      this.bannerSize ??= await p.ad.addListener(p.m.BannerAdPluginEvents.SizeChanged, (size) =>
        document.documentElement.style.setProperty('--banner-h', `${this.bannerOn ? size.height : 0}px`),
      );
      await p.ad.showBanner({
        adId: unit('banner', this.platform),
        adSize: p.m.BannerAdSize.ADAPTIVE_BANNER,
        position: p.m.BannerAdPosition.BOTTOM_CENTER,
        margin: 0,
        isTesting: TESTING,
      });
    } catch (e) {
      this.bannerOn = false;
      console.warn('[ads] banner failed', errText(e));
    }
  }

  async hideBanner(): Promise<void> {
    if (!this.bannerOn) return;
    this.bannerOn = false;
    document.documentElement.style.setProperty('--banner-h', '0px');
    const p = await this.load();
    try {
      await p?.ad.removeBanner();
      await this.bannerSize?.remove();
      this.bannerSize = null;
    } catch (e) {
      console.warn('[ads] banner remove failed', errText(e));
    }
  }

  async showPrivacyOptions(): Promise<void> {
    const p = await this.load();
    if (!p) return;
    try {
      await p.ad.showPrivacyOptionsForm();
    } catch (e) {
      console.warn('[ads] privacy options failed', errText(e));
    }
  }
}

/** Native build whose AdMob units are not filled in yet: no ad, no consent window. */
export class NoAdService implements AdService {
  readonly hasPrivacyOptions = false;
  async init(): Promise<void> {}
  async showRewarded(): Promise<RewardResult> {
    return 'unavailable';
  }
  prepareInterstitial(): void {}
  async showInterstitial(): Promise<void> {}
  async showBanner(): Promise<void> {}
  async hideBanner(): Promise<void> {}
  async showPrivacyOptions(): Promise<void> {}
}

/** Development stand-in: shows an overlay for a few seconds, then grants the reward. */
export class FakeAdService extends NoAdService {
  constructor(private readonly overlay: (seconds: number) => Promise<boolean>) {
    super();
  }
  override async showRewarded(): Promise<RewardResult> {
    return (await this.overlay(3)) ? 'rewarded' : 'dismissed';
  }
  override async showInterstitial(): Promise<void> {
    await this.overlay(2);
  }
}

export function createAdService(fakeOverlay: (seconds: number) => Promise<boolean>, platform = Capacitor.getPlatform()): AdService {
  if (platform === 'web') return new FakeAdService(fakeOverlay);
  return admobConfigured(platform) ? new AdMobService(platform) : new NoAdService();
}
