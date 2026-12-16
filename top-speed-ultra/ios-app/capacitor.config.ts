// Top Speed OC: Ultra, the iPhone app: Capacitor's settings (README.md has the steps on the Mac).
// The web content is the game's app build (`npm run build:ios` in ../: owner mode off, no TEST switches, coming-soon
// items hidden, Apple's In-App Purchase in place of Stripe, the fonts inside the page), copied to www/index.html by
// scripts/copy-web.mjs. Everything the game needs is in that one file, so the app starts with no network.
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // The bundle id, the owner's (2026-12-15: "keep com.topspeedoc.ultra"). Register it in the Apple Developer account
  // (Identifiers, explicit App ID, In-App Purchase on). The product ids start with it (../src/store/iap.ts BUNDLE_ID).
  appId: 'com.topspeedoc.ultra',
  appName: 'Top Speed OC: Ultra',
  webDir: 'www',
  // the game's loading-screen night blue (../src/ui/styles.css .loading-screen), so no white flash before it draws
  backgroundColor: '#060d18',
  ios: {
    // the page lays itself out round the notch, the Dynamic Island and the home bar (viewport-fit=cover and
    // env(safe-area-inset-*), checked by ../tests/safe-areas.mjs); the web view must not add its own insets
    contentInset: 'never',
    backgroundColor: '#060d18',
    scrollEnabled: false,
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
  },
};

export default config;
