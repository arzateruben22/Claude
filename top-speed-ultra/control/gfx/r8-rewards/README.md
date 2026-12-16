## Rewards review · Wallet

These four pairs show the Wallet at 375 × 812 with the iPhone build flag and 1440 × 810 with the public web flag. Each uses the game's Retro Low or Ultra settings, actual React panel, styles and bundled fonts, frozen at `2813394b` and `be39498e`. The fixture used the same 128-mile local save, guest account and season day in every run.

| Each of four comparisons | Before | After |
| --- | ---: | ---: |
| Real-money review buttons in Wallet | 11 | 0 |
| Wallet offers marked Coming soon | 0 | 11 |
| Gems after loading the old save | 0 | 250 |

All eight renders fit horizontally. The layout stays consistent across presets. Captures used one Playwright Chromium instance with SwiftShader, JPEG quality 80 and reduced motion. This isolated browser fixture includes no 3D scene or live payment service. For the associated checks, run `node tests/ultra-preview.mjs`. Physical iPhone behavior remains unverified.


## 8A · Earlier gameplay checks

The game captures at commit `be39498e` compare the original Store with Store → Rewards → Cases. Both builds are frozen single-file artifacts. The after images use all five parts so the player can preview every reward. Retro Low and Ultra Standard each run at 375 × 812 and 1440 × 810. Images are JPEG at quality 80. SwiftShader is an estimate.

- Point `GAME_HTML` at the original build and run `node tests/ultra-rewards.mjs --before`.
- Point it at the integrated build and run `node tests/ultra-rewards.mjs --integrated`. The wardrobe and garage previews each return to the same item. Run without the flag to check just 8A.
- Run `node tests/ultra-rarity.mjs` for rank consistency and `node tests/ultra-storeflow.mjs` for keyboard navigation, scroll restoration, age and region gates, test payments, odds, guarantees and reveal. These passed. The ledger passed 23/23 checks and gameplay events passed 7/7. Test mode uses no real money.

Ranks use both words and bars. Common has one silver bar, Rare two blue, Epic three violet and Ultra four with a prismatic frame. Only rewards with assigned odds have tiers. Tonight shows three next steps and a separate button for all ten goals. No automatic checkout or repeat-open pop-up.

The earlier captured game includes the four ranks and tested both preview returns at scroll position 687 on both presets. The review adds a separate public-web and iPhone flag test, `node tests/ultra-preview.mjs`. It checks product availability, ownership-only paint, profile medals and legacy miles. Both paths passed. This review raised the ledger checks to 25/25.
