# Words for players, 2026-12-27

Every sentence that sounded like a note from the builders, on top of 3709359c7. Line numbers are those from when each edit was made.

| Screen | Where | Old | New |
|---|---|---|---|
| Results / Personal bests | `src/ui/BestsCard.tsx:4` | Global boards need the hosted backend, which isn't built yet. | (dropped; "Your bests on this device." stays) |
| Results / Personal bests | `src/ui/BestsCard.tsx:78` | Global boards need the hosted backend, which isn't built yet. | (dropped; "Your bests on this device." stays) |
| Results / Personal bests | `src/ui/BestsCard.tsx:109` | Global boards need the hosted backend, which isn't built yet. | (dropped; "Your bests on this device." stays) |
| Results, best list | `src/ui/App.tsx:839` | Saved on this device · online boards aren't built yet | Saved on this device |
| Message after the graphics check | `src/ui/App.tsx:575` | `Graphics check: frames sat at ${r.cap ?? 30} fps in every round, so the check couldn't tell (the display may cap them). Your settings stay` | "Graphics check: it couldn't tell on this screen. Your settings stay as they are" |
| Message after the graphics check | `src/ui/App.tsx:577` | Graphics check: this device holds ${what} \u00b7 Ultra is an add-on | Graphics check: this device can run ${what} \u00b7 Ultra is an add-on |
| Message after the graphics check | `src/ui/App.tsx:580` | Graphics check: this device holds ${what}. ${now | Graphics check: this device can run ${what}. ${now |
| More | `src/ui/App.tsx:989` | Coming soon · an arcade preview, separate from OC | Coming soon · try an early look |
| Profile | `src/ui/App.tsx:1542` | Saved on this device only (profile v{PROFILE_VERSION}). | Saved on this device only. |
| Goals | `src/game/progress.ts:132` | 'Talk to someone at a venue (simulated)' | 'Talk to someone at a venue' |
| Goals and passport | `src/game/progress.ts:142` | Saved on this device until the hosted accounts exist. | Saved on this device. |
| Founders' Road, How it works | `src/ui/progress.tsx:56` | unpaused, above 40 mph, your hands on the car. | not paused, above 40 mph, with you at the wheel. |
| Settings, Graphics | `src/ui/Settings.tsx:64` | The graphics check found this device holds {what}.{graphics === 'retro' ? ' It measured the standard presets, not Retro\'s own picture.' : ''} | The graphics check says this device can run {what}. |
| Settings, Graphics | `src/ui/Settings.tsx:65` | The graphics check found this device holds {what}. {open | The graphics check says this device can run {what}. {open |
| Settings, Graphics | `src/ui/Settings.tsx:138` |  On a phone it keeps inside the phone's graphics memory: a 2K shadow map and up to 1.5x resolution. |  On a phone it runs a little lighter. |
| Settings, Graphics | `src/ui/Settings.tsx:138` |  Adaptive quality stays on behind it: it turns effects down one at a time when frames run long, and back up when there is room. |  If the drive stops running smoothly, the game turns effects down for a while, then back up. |
| Settings, Graphics | `src/ui/Settings.tsx:143` | A small frame counter on the drive's HUD. | A small counter on screen while you drive. |
| Settings, Graphics | `src/ui/Settings.tsx:145` | Frame times and what Adaptive quality is doing, over the drive. | How smoothly the game is running, over the drive. |
| Settings, Sky | `src/ui/Settings.tsx:169` | Weather is simulated here (no live weather feed). | This is the game's own weather, not today's forecast. |
| Settings, Sound | `src/ui/Settings.tsx:191` | Fictional stations, composed live in code. In the drive | The game's own made-up stations and music. In the drive |
| Settings, Sound | `src/ui/Settings.tsx:193` | The home screen's music and Pursuit's soundtrack. At 0 neither is loaded. | The home screen's music and Pursuit's soundtrack. |
| Settings, Credits | `src/ui/Settings.tsx:254` | everything you see are the game's own, made in code. | everything you see are the game's own. |
| Settings, Credits | `src/ui/Settings.tsx:252` | The radio's stations are original, composed live in code. | The radio's stations are original. |
| Settings, Graphics | `src/game/settings.ts:205` | The default: Low\'s world in the Retro style, cel-shaded with hard sun shadows, at full resolution; 0.9 km of road. Made for phones. | Bold colours and crisp shadows. Made for phones, and free. |
| Settings, Graphics | `src/game/settings.ts:206` | Everything: bloom, 4x MSAA, ambient occlusion, a 4K shadow map, denser scenery, 2.4 km of road. | The fullest picture: soft light, reflections, finer shadows, more scenery and a longer view. |
| Pursuit, Easy | `src/game/settings.ts:273` | Light traffic, simulated. The | Light traffic. The |
| Pursuit, Extreme | `src/game/settings.ts:275` | Heavy traffic, simulated: aggressive | Heavy traffic: aggressive |
| Radio | `src/ui/RadioCard.tsx:34` | Three stations, composed live in code | Three stations, made for OC Ultra |
| Radio | `src/ui/RadioCard.tsx:53` | Fictional stations; the music is composed live in code. Nothing is recorded, licensed or streamed. | The stations are made up, and the music is the game's own. |
| Garage (read aloud) | `src/ui/garage/CarCards.tsx:92` |  A procedural model built in code. | (dropped) |
| Garage (read aloud) | `src/ui/garage/CarCards.tsx:92` |  A model built in code. | (dropped) |
| Store (read aloud) | `src/ui/Store.tsx:311` |  A model built in code. | (dropped) |
| Store, iPhone app | `src/ui/Store.tsx:127` | Purchases in the app go through Apple's In-App Purchase, which this build doesn't connect yet: nothing can be bought and nothing is charged. | Apple's In-App Purchase is not connected yet: nothing can be bought and nothing is charged. |
| Store, iPhone app | `src/ui/Store.tsx:155` | Playing never needs an account. This build is in test mode. | Playing never needs an account. The store is in test mode. |
| Store, foot | `src/ui/Store.tsx:155` | This store build is in test mode: live payments need the owner\'s Stripe and Supabase accounts. | The store is in test mode: nothing is charged. |
| Store, item | `src/ui/Store.tsx:204` | The rest is saved to your account and shows once the game can fit it. | The rest is saved to your account and is not in the game yet. |
| Store, item | `src/ui/Store.tsx:204` | Saved to your account; it shows in the game once the game can fit it (test mode only until then). | Saved to your account; it is not in the game yet. |
| Store, your items | `src/ui/Store.tsx:420` | Your OC Hypercar Founder Edition has no number here: only the server numbers a sale, when a live payment succeeds, and test purchases have none. Its plaque reads TEST. | A test purchase gets no number, so your Founder Edition’s plaque reads TEST. |
| Store, your items | `src/ui/Store.tsx:420` | , given by the store's server when your payment went through. | . |
| Store, your items | `src/ui/Store.tsx:423` | Saved to your account, and shown in the game once it can fit them: | Saved to your account, not in the game yet: |
| Store, receipt | `src/ui/Store.tsx:452` | (after the owner approves it) | (we check each name first) |
| Store, checkout | `src/ui/Store.tsx:553` | (optional; the owner approves each name) | (optional; we check each name first) |
| Store, terms | `src/ui/Store.tsx:468` |  is refunded any time. Email (TODO: support email).</li> |  is refunded any time.</li> |
| Store, terms | `src/ui/Store.tsx:472` | A draft for the owner's lawyer to review before live mode (TODO). | These terms are a draft. The final ones come before anything is sold. |
| Store, iPhone app | `src/ui/Store.tsx:653` | In-App Purchase is not connected in this build yet, so nothing | In-App Purchase is not connected yet, so nothing |
| Store, iPhone app | `src/store/iap.ts:44` | In-App Purchase is not connected in this build yet (test mode). Nothing | Test mode: In-App Purchase is not connected yet. Nothing |
| Store, iPhone app | `src/store/iap.ts:218` | In-App Purchase is not connected in this build yet (test mode), so | It is not connected yet (test mode), so |
| Driver, Chad pack | `src/ui/CastPicker.tsx:148` | One more driver, planned to be sold together with the Rovente for | One more driver, coming together with the Rovente for |
| Driver, Chad pack | `src/ui/CastPicker.tsx:148` | The car is in the garage, locked the same way. You can look at him here. | The car is in the Garage, locked too. You can look at him here. |
| Driver | `src/ui/CastPicker.tsx:159` | Real-time 3D on your device: stylised, not a photograph. | (dropped) |
| Driver | `src/ui/CastPicker.tsx:105` | The 3D view couldn't start here ({err}). | The 3D view couldn't start on this device. |
| Club | `src/ui/Club.tsx:73` | Friends, shared leaderboards, live meet-ups and proximity chat are planned. Club runs are offline. | Friends, shared leaderboards and live meet-ups. For now, club runs are solo. |
| Garage, Founder Edition | `src/ui/garage/Founder.tsx:81` | '. Only the store’s server gives a real one' | '. A test car’s reads TEST' |
| Start | `src/ui/StartPicker.tsx:198` | You start 450 m before its sign, in the second lane, from the signs in the map data. | You start a little before its sign. |
| Rewards, Cases | `src/ultra/Rewards.tsx:92` | This build keeps cases on your account: sign in (free) to earn cases. | Your cases are kept on your account: sign in (free) to earn them. |
| Rewards, age check | `src/ultra/Rewards.tsx:327` | Only your age band and storefront region stay on this device. | Only your age group and store country are kept, on this device. |
| Rewards, checkout | `src/ultra/Rewards.tsx:333` | Apple checkout is unavailable. No charge has been made. | The App Store isn’t available right now. Nothing was charged. |
| Rewards, checkout | `src/ultra/Rewards.tsx:334` | <p>Checkout is closed in this build.</p> | <p>Checkout is closed right now.</p> |
| Rewards, Cases | `src/ultra/Rewards.tsx:467` | Cases stay sealed until both Wardrobe and Garage are available. Your progress is saved. | Cases can’t be opened right now. Yours are saved. |
| Rewards, checkout | `src/ultra/rules.ts:569` | 'Checkout is closed in this build' | 'Checkout is closed right now' |
| Rewards, checkout | `server/supabase/functions/_shared/rules.ts:569` | 'Checkout is closed in this build' | 'Checkout is closed right now' |
| Rewards, message | `src/ultra/wallet.ts:55` | Stale quote. Refresh and confirm again. | Your wallet changed. Check the price and confirm again. |
| Rewards, message | `src/ultra/wallet.ts:81` | The test wallet is unavailable in a live build. | This wallet isn’t available right now. |
| Account | `src/ultra/Account.tsx:93` | Cloud backup and Sign in with Apple are unavailable in this build. You can keep playing without an account. | You play without an account for now. |
| Account | `src/ultra/Account.tsx:94` | No gameplay data is sent to a server. Keep this device’s game data to retain your save. | Your progress stays on this device and is sent nowhere. Clearing the game’s data deletes it. |
| Test ad, iPhone app | `src/ads/test-provider.ts:48` | no ad company, nothing sent. Real ads come once the owner sets up AdMob. | no ad company, nothing sent. |
| Shared card | `src/ultra/ShowcasePanel.tsx:75` | Private preview · Sign in on a connected build to share or revoke a link. | Sharing a link isn’t open yet. This is only a preview. |
| Shared card | `src/ultra/ShowcasePanel.tsx:82` | Public links need a configured game address. | Public links aren’t open yet. |
| Garage, design studies (private) | `src/ui/garage/Study.tsx:31` | A private styling study. The body alone lifts 16 cm on the stand. No inventory or vehicle changes. | A design study to look at. You can’t collect or drive it. |
| Online room | `src/net/onlineTransport.ts:51` | No room server is set for this build. | Online rooms aren’t open yet. |
| Results | `src/game/Game.ts:5860` | Adaptive quality eased the traffic to hold your frame rate, so this run does not count. | The game thinned the traffic to keep running smoothly, so this run does not count. |
| Diamond Boulevard, opened by itself | `src/onfoot/lot57/doings.ts:239` | Diamond Boulevard is on its own page for now. Driving out comes when it joins the game. | To drive, open Diamond Boulevard from the game. |
| Vega & Vinnie's, opened by itself | `src/onfoot/venues/sportsbar/main.ts:740` | ${BAR_NAME} is on its own page for now. Driving out comes when it joins the game. | To drive, open ${BAR_NAME} from the game. |
| Vega & Vinnie's | `src/onfoot/venues/sportsbar/main.ts:1126` | That's the edge of the hangout area for now | That's as far as you can walk |
| Diamond Boulevard | `src/onfoot/main.ts:1123` | That's the edge of the hangout area for now | That's as far as you can walk |
| Vega & Vinnie's | `src/onfoot/venues/sportsbar/life.ts:866` | ${adv.label} comes with the crowd (S3a) | ${adv.label}: not open yet |
| Diamond Boulevard, loading | `src/onfoot/index.html:224` |  Built in code at load: the Shed, the yard, the lights and the lot. |  The Shed, the yard, the lights and the lot. |
| Diamond Boulevard, settings | `src/onfoot/index.html:209` | Ultra adds ambient occlusion, more lights and sharper shadows. | Ultra adds softer shade, more lights and sharper shadows. |
| Vega & Vinnie's, sound | `src/onfoot/sportsbar.html:584` | Every sound is made in code, and the commentary has no words. | The commentary has no words. |
| Account | `src/ultra/Account.tsx:118` | Switch to the cloud wallet to use Apple sandbox purchases and claim Club benefits. | Switch to the cloud wallet to test Apple purchases and claim Club benefits. |
| Account | `src/ultra/Account.tsx:110` | wallet, purchases in the sandbox and analytics. | wallet, test purchases and analytics. |
| Founders' Road card, when the car is yours | `src/ui/progress.tsx` | 87 / 400 mi · Heat 5 chase 3:10 / 4:00 to the OC Hypercar, with both meters, the rings and the miles line | Yours · The Founder Edition is in your garage (or: It’s in your garage, yours for good) |
