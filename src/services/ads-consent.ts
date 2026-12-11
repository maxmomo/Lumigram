/**
 * Ad consent (GDPR) window, shown by the LevelPlay plugin itself (consentProvider "custom").
 *
 * Same partners as pronoVelo: ironSource Ads (the LevelPlay mediation) and Unity Ads, the only two networks
 * plugged into LevelPlay. Plugin 1.x describes them in the IAB TCF model (purpose and data-category ids);
 * every text of the window comes from the plugin's built-in translations (fr and en included). They are kept
 * as they are: they say "vous" where the game says "tu", and partial overrides would mix both.
 * A refusal does not remove ads: they become non-personalised. Nothing here concerns the game data.
 */
import type { ConsentOptions, ConsentServicesConfig } from 'capacitor-levelplay-ads';
import { getLang } from '../i18n';

/**
 * Public privacy policy page. Required by both stores anyway; leave empty until it exists
 * (the consent window then simply shows no link).
 */
export const PRIVACY_URL = '';

const UNITY = { name: 'Unity Technologies', address: '30 3rd Street, San Francisco, CA 94103, USA' };
const UNITY_PRIVACY = 'https://unity.com/legal/game-player-and-app-user-privacy-policy';

// IAB TCF purposes: 1 store/access on device, 2 basic ads, 3-4 personalised ads profile and selection,
// 7 measure ad performance, 9 audience insights, 10 improve services.
const PURPOSES = [1, 2, 3, 4, 7, 9, 10];
// IAB data categories: 1 IP address, 2 device characteristics, 3 device identifiers,
// 6 interaction data, 8 non-precise location, 11 privacy choices.
const DATA = [1, 2, 3, 6, 8, 11];

/** Bump `revision` whenever the partner list changes: every player is asked again. */
export const CONSENT_SERVICES: ConsentServicesConfig = {
  revision: '1',
  tcfPolicyVersion: 5,
  publisherCC: 'FR',
  services: [
    {
      id: 'ironsource-ads',
      name: 'ironSource Ads (Unity LevelPlay)',
      network: 'IronSource',
      mediation: true,
      category: 'marketing',
      company: UNITY,
      consentPurposes: PURPOSES,
      dataCategories: DATA,
      locationCC: ['US'],
      urls: { privacy: UNITY_PRIVACY },
    },
    {
      id: 'unity-ads',
      name: 'Unity Ads',
      network: 'UnityAds',
      category: 'marketing',
      company: UNITY,
      consentPurposes: PURPOSES,
      dataCategories: DATA,
      locationCC: ['US'],
      urls: { privacy: UNITY_PRIVACY },
    },
  ],
};

/** Options for the first request and for "Ad choices" in the settings. */
export function consentOptions(): ConsentOptions {
  return {
    services: CONSENT_SERVICES,
    jurisdiction: 'opt_in', // strictest regime: the game ships first in France
    locale: getLang(),
    appName: 'Lumigram',
    // The plugin writes white on the accent colour, on a white window: the app's near-black stays readable
    // (the yellow accent would not).
    accentColor: '#0b0b0d',
    ...(PRIVACY_URL ? { privacyPolicyUrl: PRIVACY_URL } : {}),
  };
}
