// Which page this is: the web game (the default, the public and the owner's test builds) or the iPhone app build
// (`npm run build:ios`, wrapped by ios-app/ with Capacitor). Read in this one place.
//
// IOS_APP is a build-time constant (vite.config.ts turns VITE_IOS_APP=true into __IOS_APP__), so in a web build every
// `if (IOS_APP)` branch is folded away and the web page is byte for byte what it was before this file existed
// (PROJECT_OC_APP_STORE.md A2). The app build is the public build (owner mode can't be turned on, no TEST switches)
// plus these differences:
//   - the store pays through Apple's In-App Purchase (src/store/iap.ts), never Stripe or our own card fields;
//   - coming-soon placeholders are hidden (SHOW_COMING_SOON below): Apple rejects apps that show unfinished items;
//   - links to other sites open in the phone's own browser, not inside the app (openExternal below).
// The game itself has no service worker, web-app manifest or install prompt, so there is nothing of that to remove.
declare const __IOS_APP__: boolean;

/** the iPhone app build (npm run build:ios) */
export const IOS_APP: boolean = typeof __IOS_APP__ !== 'undefined' && __IOS_APP__;

/** A build made for our own tests, never for a player (`npm run build:test`, scripts/build-test.mjs, VITE_OUR_TESTS=true): the
 *  web page then has the demo checkout, the app page has our own practice ads. A build-time constant that is false in the
 *  owner's page, the public site and the iPhone app, so none of them carries a card field or a word about testing. */
declare const __OUR_TESTS__: boolean;
export const OUR_TESTS: boolean = typeof __OUR_TESTS__ !== 'undefined' && __OUR_TESTS__;
/** the demo checkout (Stripe's published practice cards, nothing charged): our own tests' web build only */
export const DEMO_CHECKOUT: boolean = OUR_TESTS && !IOS_APP;
/** may this build mark a purchase that wasn't real money? Our own tests, and a live build while its server still has
 *  Stripe's practice keys. In every other build those words are not in the page at all */
declare const __SAYS_TEST__: boolean;
export const SAYS_TEST: boolean = typeof __SAYS_TEST__ !== 'undefined' && __SAYS_TEST__;

/** the owner's 10-minute measured drive (src/ui/DeviceTest.tsx, five taps on "Graphics" in Settings). A build-time constant that
 *  is false in the public site and the iPhone app: no hidden tool and none of its words are in those pages (App Review) */
declare const __DRIVE_TOOL__: boolean;
export const DRIVE_TOOL: boolean = typeof __DRIVE_TOOL__ !== 'undefined' && __DRIVE_TOOL__;

/** Show coming-soon items (the Chad Pack's store card, its section in the character picker, the Rovente's locked
 *  garage entry, Online Free Drive, Loop Lab)? The web builds show them; the app build doesn't, because App Review
 *  rejects placeholders. The owner's decision for the app (PROJECT_OC_APP_STORE.md B5) is this one line. An item that
 *  is owned, or on sale, always shows. */
export const SHOW_COMING_SOON: boolean = !IOS_APP;

/** Cops & Robbers rests (owner, 2026-12-27: "put cops and robbers like in a grey or static filter etc and put COMING
 *  SOON"): its card is grey under static and says so, and no menu, pause screen or activity list starts a round. The mode
 *  itself is untouched: false here brings it all back. Its own tests open it with window.__copsOpen before the page loads. */
export const COPS_SOON: boolean = (globalThis as { __copsOpen?: boolean }).__copsOpen !== true;

/** Gems, After Hours Cases, Style Credits, the Rewards pages and the Wardrobe rest until the server is live (owner, 2026-12-29: "shouldn't
 *  we take off gems all entirely ? And wardrobe as well too since we're not implementing any of that ?"). Nothing is deleted: true here
 *  brings it all back (then decide what becomes of a Tempesta earned by miles: progress.ts). Their own tests open them with
 *  window.__gemsOpen before the page loads. */
export const GEMS_ON: boolean = (globalThis as { __gemsOpen?: boolean }).__gemsOpen === true;

/** open a page on another site: in the app, in the phone's browser (Safari), so the game is never replaced by it */
export function openExternal(url: string): void {
  if (!/^https?:\/\//i.test(url)) return;
  const cap = (globalThis as unknown as { Capacitor?: { Plugins?: { Browser?: { open(o: { url: string }): Promise<void> } } } }).Capacitor;
  const browser = cap?.Plugins?.Browser;
  if (browser) { void browser.open({ url }).catch(() => window.open(url, '_blank', 'noopener')); return; }
  // (Capacitor's iOS web view hands a new-window or off-site navigation to the system browser itself)
  window.open(url, '_blank', 'noopener');
}

/** the app build: every link to another site goes through openExternal (installed once by main.tsx) */
export function routeExternalLinks(): void {
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
    if (!a || !/^https?:\/\//i.test(a.href) || a.href.startsWith(location.origin + '/')) return;
    e.preventDefault();
    openExternal(a.href);
  }, true);
}

/** a short buzz where the device has one (owner's Sunday list, 2026-12-17: pickups you can feel). In the app build,
 *  Capacitor's Haptics plugin when it is installed (ios-app: `@capacitor/haptics`, not yet added: a Mac step); in a
 *  browser, the Vibration API (Android Chrome; iPhone Safari has none, so nothing happens there). Never throws. */
export function haptic(pattern: number[] = [18, 40, 28]): boolean {
  try {
    const cap = (globalThis as unknown as { Capacitor?: { Plugins?: { Haptics?: { impact(o: { style: string }): Promise<void> } } } }).Capacitor;
    const h = cap?.Plugins?.Haptics;
    if (h) { void h.impact({ style: 'HEAVY' }).catch(() => undefined); return true; }
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { vibrate?: (p: number[]) => boolean }) : null;
    return !!nav?.vibrate?.(pattern);
  } catch { return false; }
}
