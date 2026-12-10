/**
 * Rewarded ads behind an interface. On native platforms: AdMob with Google's official TEST ids only.
 * On the web / in development: a fake ad (a 3-second overlay) that always rewards.
 * No real ad unit id is written anywhere in this project.
 */
import { Capacitor } from '@capacitor/core';

export interface AdService {
  init(): Promise<void>;
  /** Shows a rewarded ad. Resolves true if the reward was earned. */
  showRewarded(): Promise<boolean>;
}

/** Google's public test ids (https://developers.google.com/admob/android/test-ads, .../ios/test-ads). */
export const TEST_IDS = {
  android: { rewarded: 'ca-app-pub-3940256099942544/5224354917' },
  ios: { rewarded: 'ca-app-pub-3940256099942544/1712485313' },
} as const;

export class AdMobService implements AdService {
  private ready = false;

  async init(): Promise<void> {
    try {
      const { AdMob } = await import('@capacitor-community/admob');
      await AdMob.initialize({ initializeForTesting: true });
      this.ready = true;
    } catch (e) {
      console.warn('AdMob init failed', e);
    }
  }

  async showRewarded(): Promise<boolean> {
    if (!this.ready) await this.init();
    try {
      const { AdMob } = await import('@capacitor-community/admob');
      const adId = Capacitor.getPlatform() === 'ios' ? TEST_IDS.ios.rewarded : TEST_IDS.android.rewarded;
      await AdMob.prepareRewardVideoAd({ adId, isTesting: true });
      const reward = await AdMob.showRewardVideoAd();
      return !!reward && reward.amount > 0;
    } catch (e) {
      console.warn('Rewarded ad failed', e);
      return false;
    }
  }
}

/** Development stand-in: shows an overlay for a few seconds, then grants the reward. */
export class FakeAdService implements AdService {
  constructor(private readonly overlay: (seconds: number) => Promise<boolean>) {}
  async init(): Promise<void> {}
  showRewarded(): Promise<boolean> {
    return this.overlay(3);
  }
}

export function createAdService(fakeOverlay: (seconds: number) => Promise<boolean>): AdService {
  return Capacitor.isNativePlatform() ? new AdMobService() : new FakeAdService(fakeOverlay);
}
