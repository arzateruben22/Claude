# Top Speed OC: Ultra, the iPhone app

The game wrapped as an iPhone app with [Capacitor](https://capacitorjs.com) 8.6.2. The checklist this belongs to is
`../PROJECT_OC_APP_STORE.md`; this file is item A17, the steps on the Mac.

## What is here

| Path | What it is |
| --- | --- |
| `capacitor.config.ts` | The app's id (`com.topspeedoc.ultra`, the owner's, 2026-12-15), its name, the web folder, the launch colour |
| `package.json` | Capacitor's three packages, as this folder's own dev dependencies (not the game's) |
| `scripts/copy-web.mjs` | Builds the game's app build (`npm run build:ios` in `../`) and copies it to `www/index.html`, and the menu's film (`dist/film/`, 40 pictures, 26.7 MB) to `www/film/`. Refuses a web build |
| `scripts/check-shell.mjs` | Checks the shell on any machine: config, Info.plist, device family, icon, launch screen, `www/` |
| `scripts/make-icons.py` | Makes the icon and the launch screen from the game's OC mask (Pillow) |
| `assets/icon-1024.png` | The icon master: 1024 x 1024, square corners, no transparency (App Store Connect takes this) |
| `assets/splash-2732.png` | The launch screen's mark on the loading screen's night blue (`#060d18`) |
| `fonts/` | The game's five font families (SIL Open Font License, Latin subsets), put inside the app build's page so it starts with no network |
| `ios/` | The Xcode project, made by `npx cap add ios` **on Linux** (Capacitor 8 uses Swift Package Manager, so no CocoaPods was needed). `ios/App/App/public/` (the copied game) is not committed: `cap sync` writes it |
| `store/` | The App Store Connect paperwork: products, privacy label, age rating, listing, name check, screenshots |
| `pages/` | The privacy policy and support page, ready to host (the policy has an Ads section since 2026-12-09) |
| `PERF.md` | What the app build costs a phone, measured in the test browser, and where to cut |

What the app build changes from the web game (`../src/platform.ts`): owner mode can't be turned on and there are no
TEST switches (it is the public build underneath); coming-soon items are hidden (`SHOW_COMING_SOON`); the store pays
through Apple's In-App Purchase only (`../src/store/iap.ts` and `ios/App/App/OCStore.swift`, step 7 below), with Restore Purchases and no
email sign-in, no card form and no Stripe; links to other sites open in Safari; the fonts are inside the page.
The web builds are byte-for-byte what they were (the switch is a build-time constant).

## On the Mac, from clone to TestFlight

You need: a Mac with the current Xcode (from the Mac App Store) and its command-line tools, Node 22 or newer, an
iPhone with a cable, and the Apple Developer Program membership (checklist B1) with the tax and bank forms done in
App Store Connect (B2; needed before anything can be sold, not for TestFlight).

1. **Get the code and the tools.**
   ```sh
   git clone <the repository> && cd <repository>/top-speed-ultra
   npm install                 # the game
   cd ios-app && npm install   # Capacitor
   ```
2. **Set the real bundle id** (TODO for the owner). Register an App ID in the developer account (Certificates,
   Identifiers & Profiles > Identifiers > +, explicit, with In-App Purchase ticked). If it isn't
   `com.topspeedoc.ultra`, change it in five places: `capacitor.config.ts` `appId`, `../src/store/iap.ts`
   `BUNDLE_ID` (the product ids start with it), `ios/App/App/OCStore.swift`, `ios/App/App/OCUltra.storekit` and `store/products.md`; then in Xcode (step 4) the target's Bundle
   Identifier.
3. **Build the game into the app.**
   ```sh
   npm run sync                # = node scripts/copy-web.mjs (npm run build:ios in ../) && npx cap sync ios
   node scripts/check-shell.mjs  # every line should PASS
   ```
4. **Open it in Xcode.** `npx cap open ios` (or open `ios/App/App.xcodeproj`). Xcode fetches
   `capacitor-swift-pm` 8.6.2 by Swift Package Manager on first open; wait for "Resolving packages" to finish.
   Select the **App** target > **Signing & Capabilities**: tick *Automatically manage signing*, choose the team,
   check the Bundle Identifier, and press **+ Capability > In-App Purchase**. On the **General** tab set Version
   (1.0) and Build (1; raise it for every upload).
5. **Run on a phone.** Plug the iPhone in, trust the Mac, turn on Settings > Privacy & Security > Developer Mode
   (it restarts), pick the phone as the run destination and press Run. The first launch may need Settings > General
   > VPN & Device Management > trust the developer. Check, at least: the launch screen goes straight into the game's
   own loading screen with no white flash; the menu, a Free Drive run, a Pursuit run (its music), the garage and the
   store, upright and sideways; nothing under the Dynamic Island or the home bar; the store shows prices and Buy
   opens Xcode's own purchase sheet (step 7); the sound plays after the first tap. Write what you find in
   `../PROJECT_OC_PROGRESS.md` (checklist C2).
6. **Products in App Store Connect.** My Apps > + > New App (iOS, the name from `store/listing.md`, the bundle id,
   a SKU such as `topspeedocultra`). Then Monetization > In-App Purchases: create **exactly the three** in
   `store/products.md` (OC Hypercar, Ultra graphics, Founders Package), each **Non-Consumable**, copying every field from
   there. Add the privacy policy URL (checklist B4) under App Privacy, and fill the privacy label from
   `store/privacy-label.md` and the age rating from `store/age-rating.md`.
7. **Try In-App Purchase** (checklist C3). The code is in the project; there is nothing to write. `ios/App/App/OCStore.swift`
   is a Capacitor plugin named `OcStore` (StoreKit 2, in Debug and Release), registered by `OCGameController`
   (`OCFileShare.swift`); the page's side and the contract are `../src/store/iap.ts`. It sells three products and no others,
   needs no server and no account, and works the same with Xcode's StoreKit file, in Sandbox, TestFlight and the App Store.
   **It was written without a Mac: it has not been compiled, and no real purchase sheet has been opened.** If Xcode reports an
   error in it, send the exact message. What was run is `node ../tests/iap-v1.mjs`: the built page against a stand-in.
   1. *In Xcode, no Apple account needed.* The shared scheme **App** already uses `ios/App/App/OCUltra.storekit` (check:
      Product > Scheme > Edit Scheme > Run > Options > StoreKit Configuration). Run and buy each of the three: nothing is charged.
      Then, in Debug > StoreKit > Manage Transactions: refund one (it leaves the garage or the paints while the app is open);
      turn on Ask to Buy (Editor menu with the `.storekit` file open), buy, approve; delete the app, run again, and see that
      the purchases come back.
   2. *Sandbox.* Set that StoreKit Configuration to **None**, or the phone never asks App Store Connect. Make a tester (App
      Store Connect > Users and Access > Sandbox), sign in on the iPhone (Settings > Developer, or App Store > Sandbox
      Account), run, buy, and use Restore Purchases after reinstalling. New products can take up to an hour or so to appear.
   3. *TestFlight.* The same with the uploaded build; purchases there are free and use the tester's own Apple ID.
   Prices are Apple's, in the player's currency, on the receipt too. If the Store shows no Apple price and Buy says "The App
   Store can't be reached right now. Nothing was charged.", look at: the Paid Apps agreement, the product ids, the In-App
   Purchase capability (step 4), and the connection.
8. **Upload to TestFlight.** In Xcode choose *Any iOS Device (arm64)*, then Product > Archive. In the Organizer:
   Distribute App > App Store Connect > Upload. When the build has processed (an email arrives), App Store Connect >
   TestFlight: add yourself and friends as internal testers (up to 100, no review needed) or make an external group
   (a short beta review). Export compliance is already answered in Info.plist (`ITSAppUsesNonExemptEncryption` =
   false: the app has no encryption of its own; live mode's HTTPS calls are exempt).
9. **Submit** (checklist C5) once TestFlight is clean: the screenshots (`store/screenshots/`), the words
   (`store/listing.md`), the review notes in that file, then select the
   three In-App Purchases on the version's page (the first ones are reviewed with a version), then Add for Review.

10. **Ads** (checklist C6, after the owner's AdMob account, B7): `npm install @capacitor-community/admob@8.5.1 &&
    npx cap sync ios` here (the 8.x line matches Capacitor 8.6.2; 9.x needs Capacitor 9). Then the owner's AdMob app id in
    `ios/App/App/Info.plist` (`GADApplicationIdentifier`, now Google's sample id), Google's full SKAdNetwork list there,
    and the rewarded unit id in `../src/ads/admob.ts`. Test with Google's test unit first (`USE_GOOGLE_TEST_UNIT`).
    The whole list, and what to check on the phone, is `../PROJECT_OC_ADS.md` part 5. Not run here: no Mac.

11. **Holding the screen upright or sideways** (Settings > HUD & Map > Screen). Info.plist already allows both ways, so
    *Auto* needs nothing. For *Vertical* and *Sideways* to hold the screen, the app needs Capacitor's own plugin and no
    Swift of ours: `npm install @capacitor/screen-orientation@8.0.3 && npx cap sync ios` here (the 8.x line matches
    Capacitor 8.6.2). `../src/ui/turn.ts` looks for `Capacitor.Plugins.ScreenOrientation` and calls
    `lock({ orientation: 'portrait' | 'landscape' })` and `unlock()`; without the plugin the setting says "This app can't
    hold the screen for you". The plugin sets `supportedOrientations` on the bridge's controller, so
    `OCGameController` must not override `supportedInterfaceOrientations`. **Not installed, built or tried on a phone.**
    Check there: pick each choice at the menu and mid-drive, with the Portrait lock on and off; back to *Auto* turns
    freely again; the choice holds after a restart; Sideways holds one side only (the plugin asks for
    `landscapeRight`), so see that it is the side players expect. An iPad may ignore a lock while the app
    supports multitasking.

To update the app after a change to the game: `npm run sync` again, raise the Build number, archive, upload.

## Known unknowns (only a real iPhone answers these)

- **Frame rate and heat.** The game renders WebGL in WKWebView. Measured only in a software renderer here
  (`PERF.md`); a real phone is the test (checklist C2).
- **Memory.** iOS kills a web view's content process that grows too large, with no warning to the page (the app
  shows a blank screen). `PERF.md` has the measured start and Pursuit numbers and the cuts to make first.
- **Sound.** WKWebView, like Safari, starts audio only after a tap; the game already waits for one on the web.
  Check that the radio and Pursuit's music start, and what happens when the phone's silent switch is on (the web
  view follows the ringer's audio session; a plugin can change that if the owner wants sound in silent mode).
- **Storage.** Saves, bests and the store ledger are the page's `localStorage`. In a Capacitor app it lives in the
  app's own data and survives updates, but it is deleted with the app, and iCloud backup of it is not verified.
- **Review risk: "minimum functionality" (guideline 4.2).** Apple rejects apps that are a website in a wrapper. This
  one is a full offline game with no browsing, which is the usual case Apple accepts; the review notes in
  `store/listing.md` say so. Not something we can check before submitting.
- **Review risk: payments (guideline 3.1.1).** Digital items in an iPhone app must be sold with In-App Purchase, and
  the app must not point players to the web store. The app build has no Stripe, no card form and no link to a web
  store; keep it that way. Apple keeps 15 % (Small Business Program, under $1M a year; apply for it) or 30 %.
- **Accounts.** Web purchases (Stripe, by email) and app purchases (by Apple ID) are separate today: an item bought on
  the web does not appear in the app. Joining them needs the server (Supabase) to record App Store transactions, a
  later decision for the owner.
- **Capacitor.** Pinned at 8.6.2 (released 2026-11-12). Version 9 came out on 2026-11-30; move to it only on purpose.

## Device tracing and native file sharing

For opt-in Debug measurements see the [device procedure](PERF.md#physical-device-pass--december-13-2026-pt). The trace never runs in Release.

The app uses `OCGameController`, a subclass of Capacitor's controller, as the root of its scene. Its local WebKit message handler `ocShare` presents one temporary file through the system share sheet. A name chosen by the game identifies a photo, driver card, completed run or mile ghost. The native handler accepts only the main frame at the default `capacitor://localhost` origin. A custom server or hostname needs a separate review. No network call, contact access, account or automatic upload is involved. Completion, cancellation and errors have distinct replies. The temporary file and directory are removed on sheet completion.

### Verification on the Mac and phone

After `npm run sync` inside `ios-app/`, build both configurations. A simulator build checks integration with the SDK. Use a signed physical-device run for the actual share destinations.

```sh
for configuration in Debug Release
do
  xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration "$configuration" \
    -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build || exit 1
done
```

1. In portrait, pause a drive and take a filtered photo. Cancel the sheet. Verify the game acknowledges the cancellation, saves no file, and still responds. Repeat and select **Save to Files → On My iPhone**. Confirm `oc-ultra-photo.png` opens, retains the watermark and has a long edge of at most 1,920 pixels.
2. In landscape, use the driver card and then a completed freeway run. Verify `oc-ultra-driver.png` at 1,080 × 720 and `oc-ultra-run.png` at 1,080 × 1,350. Check both Free Drive and Pursuit. Double taps should never present two sheets.
3. Finish a valid Rossini GT standing mile. Share the best run to Files. Import `oc-ultra-mile.json` through **Load ghost** and check the replay. No access to another account or external sharing destination is needed.
4. Try a repeat after rotating and after returning from the background. Check the cancellation and success messages, game audio and ability to resume. Use a Debug app container to confirm temporary files disappear on completion. Verify that an unavailable sheet never produces a false saved message.

The web browser continues to use Web Share, the host viewer or a download. The iOS HTML can use Web Share when the new native handler is unavailable. It reports failure if neither path works. Run `node tests/ios-share.mjs` and `node tests/share-files.mjs` from the game folder for the simulated messaging and web checks. Neither test opens an Apple share sheet.

## Ads keys taken out for version 1 (2026-12-28)

Version 1 has no ad company connected, so `Info.plist` no longer carries the AdMob sample app id, the tracking
question's text (`NSUserTrackingUsageDescription`) or the `SKAdNetworkItems` list. An app that carries the tracking text
but never asks is a known App Review rejection. Put all three back (PROJECT_OC_ADS.md part 5) in the same change that
adds an ad plugin.
