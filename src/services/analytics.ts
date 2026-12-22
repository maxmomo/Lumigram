/**
 * Anonymous usage statistics (PostHog, EU cloud): which levels are started, won, and where the hints go.
 *
 * Nothing personal: a random id made on the device, the level number, the app version. No advertising id,
 * no tracking across apps, so no Apple tracking prompt. The player can switch it off in the settings.
 * Without VITE_POSTHOG_KEY (dev, tests) it does nothing at all.
 */
import { Capacitor } from '@capacitor/core';

const KEY = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
const HOST = (import.meta.env.VITE_POSTHOG_HOST as string | undefined) ?? 'https://eu.i.posthog.com';
const ID_KEY = 'lumigram.aid';

export type AnalyticsEvent = 'app_open' | 'level_start' | 'level_complete' | 'hint_used' | 'ad_rewarded';

class Analytics {
  enabled = true;
  private id = '';

  private anonId(): string {
    if (this.id) return this.id;
    try {
      let v = localStorage.getItem(ID_KEY);
      if (!v) {
        v = crypto.randomUUID();
        localStorage.setItem(ID_KEY, v);
      }
      this.id = v;
    } catch {
      this.id = crypto.randomUUID();
    }
    return this.id;
  }

  /** Fire and forget: a failing network never reaches the game. */
  track(event: AnalyticsEvent, props: Record<string, string | number | boolean> = {}): void {
    if (!KEY || !this.enabled) return;
    try {
      void fetch(`${HOST}/capture/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          api_key: KEY,
          event,
          distinct_id: this.anonId(),
          properties: { ...props, $process_person_profile: false, $ip: null, platform: Capacitor.getPlatform() },
        }),
      }).catch(() => {});
    } catch {
      /* ignore */
    }
  }
}

export const analytics = new Analytics();
