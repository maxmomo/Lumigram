import type { CapacitorConfig } from '@capacitor/cli';

/**
 * App display names are localized natively:
 *  - Android: android/app/src/main/res/values/strings.xml and values-fr/strings.xml
 *  - iOS: ios/App/App/en.lproj and fr.lproj InfoPlist.strings (CFBundleDisplayName)
 * The name is "Lumigram" in both languages (brand name, not translated).
 */
const config: CapacitorConfig = {
  appId: 'app.lumigram.game',
  appName: 'Lumigram',
  webDir: 'dist',
  backgroundColor: '#07070d',
  ios: { contentInset: 'never', backgroundColor: '#07070d' },
  android: { backgroundColor: '#07070d' },
  plugins: {
    SplashScreen: {
      launchAutoHide: false, // hidden by the app after its first frame (src/main.ts)
      launchShowDuration: 3000,
      launchFadeOutDuration: 250,
      backgroundColor: '#07070d',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    // Android edge-to-edge: the webview follows viewport-fit=cover and env(safe-area-inset-*);
    // 'css' also injects --safe-area-inset-* for older WebViews (see src/style.css).
    SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' },
    StatusBar: { style: 'DARK' },
  },
  // iOS (Swift Package Manager): the LevelPlay plugin pulls each mediation adapter through a package trait.
  // Must match package.json "levelplay.networks" (the plugin's sync hook fails the sync otherwise).
  experimental: {
    ios: { spm: { swiftToolsVersion: '6.1', packageTraits: { 'capacitor-levelplay-ads': ['unityads'] } } },
  },
};

export default config;
