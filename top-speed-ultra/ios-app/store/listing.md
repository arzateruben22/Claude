# The App Store page's words (A13)

Every line here is something the app build does today; nothing about multiplayer (roadmap only), live weather or live
traffic (both simulated), and no claim about purchases beyond what `products.md` ships. Re-read it against the build
before each submission. Character counts are measured (Apple's limits in brackets).

## Name (30): 19 characters

    Top Speed OC: Ultra

(The game's own screens say "OC Ultra: Top Speed": settle one name before submitting, `name-check.md`.)

## Subtitle (30): 29 characters

    Orange County freeway driving

## Promotional text (170; can change without a new version): 142 characters

    Twelve Orange County freeways from real map data, from the seat of your own car. Free Drive at your pace, or run
    from Coast Patrol in Pursuit.

## Description (4000)

    Drive Orange County's freeways from the driver's seat.

    Top Speed OC: Ultra is a first-person driving game built on the real shape of the county's freeway network: the
    405, the 5, the 55, the 91, the 57, the 22, the 73 and the 241 toll road, from Huntington Beach to Anaheim Hills.
    The roads, ramps and interchanges come from OpenStreetMap map data, laid over real elevation, so the hills,
    the curves and the connectors are where you know them.

    TWO WAYS TO DRIVE
    • Free Drive: no clock and no rivals. Pick a freeway and an exit, set the time of day and the weather, choose the
      traffic, and cruise, or set a destination and let Auto-drive take it.
    • Pursuit: Coast Patrol is on you. The heat climbs fast, to Heat 5 in about a minute;
      stay over its minimum speed, keep ahead, weave through traffic and use the pickups on the road. How long can
      you last?

    YOUR GARAGE
    Earn cars by driving: miles unlock the Folata and the Vela E, and the Tempesta comes only from After Hours
    Cases, earned free or opened with gems, at the odds shown before you open one. Each car has its own paints and wheels. Every car is our own design,
    made in code.

    GET OUT OF THE CAR
    Pull off and walk into Lot 57, a taproom and yard on Orangewood Avenue, or Vega & Vinnie's sports bar, with pool,
    darts and shuffleboard to play against the house. Pick who you are from six characters; the one you choose is who
    you see on the wheel and on foot.

    MADE FOR YOUR PHONE
    • Plays offline: everything is inside the app.
    • Touch controls built for a phone, upright or sideways.
    • Two picture modes: Retro Low, free, and Ultra, the full-detail one. Ultra graphics is sold separately, once, after a
      free three-minute try. It changes looks only.
    • Never an ad while you drive, apart from a few freeway billboards in Free Drive. After the police stop you in Pursuit you can
      choose to watch one to keep the chase going, and after every fifth finished run one ad can show on the results
      screen. Any purchase ends that last one; the Founders Package turns all ads off.
    • No account needed. Your progress stays on your phone.

    Traffic and weather are simulated, not live. Every freeway, mode and score is free to play. Optional purchases are
    looks, the OC Hypercar (also free by driving) and Ultra graphics.

    Map data © OpenStreetMap contributors, via Overture Maps, ODbL.

**Ads (2026-12-09):** App Store Connect asks "Does your app contain ads?" in the app's information: answer **Yes** once
AdMob or any ad is live (the house ads on the billboards count as ads too). The wording above says what the app does;
don't call the billboards "real" ads while they carry only our own house ads. (2026-12-23: the full-screen ad after every fifth
run was added on the owner's "Yes"; it is our own test ad until AdMob is connected, and no live ad exists yet.)

**Check before submitting (TODO):** each feature named above against the build on the phone: the twelve starts are
`src/game/settings.ts` STARTS; Auto-drive needs a destination (`Game.setAutoDrive`); the earnable cars are
`src/game/progress.ts` CAR_MILES (the Vela E may be hidden from new players: `catalog.json` caveat, so it is not named);
Ultra graphics is a paid add-on ($9.99 once, owner, 2026-12-21; `products.md`), so the description says "sold separately".
If any App Store screenshot or preview video was taken in Ultra, put "Ultra graphics sold separately" on it: Apple's rule
2.3.2 asks a listing to say when what it shows must be bought. The last sentence of "Traffic and weather" stays as long as the store sells
anything; if version 1 has no products, drop "optional cosmetic items may be offered in the store".

## Keywords (100, commas, no spaces needed): 97 characters

    driving,car,racing,freeway,highway,California,Anaheim,Irvine,police,chase,drift,traffic,simulator

(Words in the name and subtitle are already searched; don't repeat them. No other companies' or games' names.)

## What's new (version 1.0)

    The first version on iPhone.

## Category

Primary: Games > Racing. Secondary: Games > Simulation.

## Support URL, privacy policy URL, marketing URL

TODO (owner): the public addresses where `../pages/support.html` and `../pages/privacy.html` are hosted (B4).
Marketing URL optional.

## Copyright line

    © 2026 TODO (owner: the legal name on the developer account)

## Notes for App Review

    Top Speed OC: Ultra is a complete offline driving game: the whole game (3D world, map data, music and fonts) is
    inside the app, rendered with WebGL. Playing needs no network and no account.

    How to try it: tap Start run on the menu for Free Drive (touch controls on screen; pull the brake up to drift),
    or choose Pursuit and tap Start run for the police chase mode. Pause is the button at the top left during a drive.
    Settings > Credits lists the map data's licence (OpenStreetMap, ODbL) and the open-source code.

    Purchases: TODO (owner, after the Mac step) either "This version offers no In-App Purchases. The Store screen
    shows only Restore Purchases." or the list of non-consumable cosmetic items, each bought with In-App Purchase,
    with Restore Purchases in the Store. The app has no other way to pay and links to no web store.

    TODO (owner, for a build that has accounts; leave it out of one that doesn't): "Sign in with Apple is optional and is
    never needed to play. It is needed only for cloud saves and for purchases that belong to an account: Ultra Gems, the
    Starter, the Pass, the Club and the numbered OC Hypercar Founder Edition. Account & saves > Delete account removes it."

    The store asks the player's birth month and year before any purchase and is for players 13 and over.

    Ads: the app contains ads (Google AdMob). Some freeway billboards in Free Drive show ads (in this build our own
    house ads, labelled "Ad"); after the police stop the player in Pursuit they may choose to watch a rewarded ad to continue
    the chase once per run ("No thanks" ends the run as usual; a continued run is not ranked). After
    every fifth finished Pursuit run one full-screen ad can appear, on the results screen only, never during a drive and
    never for a player who has bought anything. Before the first ad request the app explains tracking and shows the App Tracking Transparency
    prompt; anyone who declines gets non-personalized ads. "Remove ads" (non-consumable) turns ads off.
    To see the full-screen ad: finish five Pursuit runs (Pause, End drive ends one) and wait on the fifth's results.
    To see the rewarded ad: choose Pursuit, Start run, slow down with a patrol car behind you until "Busted".

    Contact for review: TODO (owner: name, phone, email in App Store Connect's App Review Information).

The demo account fields: empty for a build without accounts. A build that sells anything tied to an account (see `products.md`)
has Sign in with Apple, so say there that the reviewer can sign in with their own Apple ID (TODO, owner: or give a test
account).
