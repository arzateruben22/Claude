# Rewards · Wallet and new menu design

The pairs compare the public preview after the eligibility review (`6ce2f427`) with the redesigned Wallet. They use the same 128-mile save with 250 gems, season day, guest account, fonts, Retro Low and Ultra. The phone is 375 × 812 with the iPhone build flag. The wide view is 1440 × 810 with the public web flag. These are the actual React panel, bundled assets and CSS in an isolated Playwright Chromium fixture with SwiftShader. JPEG quality 80. No physical iPhone, GPU timings or live payments.

| Wallet check | Before | After |
| --- | ---: | ---: |
| Real-money review buttons | 0 | 0 |
| Visible Coming soon labels | 11 | 1 |
| Gems after loading the save | 250 | 250 |
| Horizontal overflow in 4 views | 0 | 0 |

The weekly shortcut opens Tonight. History goes to the existing receipts. Gem packs expand to all nine sizes. The four new views passed all three navigation checks. Use `node tests/ultra-preview.mjs` and `node tests/ultra-storeflow.mjs` to check preview and sandbox behavior. The earlier pricing and save-migration pairs are preserved in `6ce2f427`.

## 8A · Earlier gameplay checks

The game captures at commit `be39498e` compare the original Store with Store → Rewards → Cases. Both builds are frozen single-file artifacts. The after images use all five parts so the player can preview every reward. Retro Low and Ultra Standard each run at 375 × 812 and 1440 × 810. Images are JPEG at quality 80. SwiftShader is an estimate.

- Point `GAME_HTML` at the original build and run `node tests/ultra-rewards.mjs --before`.
- Point it at the integrated build and run `node tests/ultra-rewards.mjs --integrated`. The wardrobe and garage previews each return to the same item. Run without the flag to check just 8A.
- Run `node tests/ultra-rarity.mjs` for rank consistency and `node tests/ultra-storeflow.mjs` for keyboard navigation, scroll restoration, age and region gates, test payments, odds, guarantees and reveal. These passed. The ledger passed 23/23 checks and gameplay events passed 7/7. Test mode uses no real money.

Ranks use both words and bars. Common has one silver bar, Rare two blue, Epic three violet and Ultra four with a prismatic frame. Only rewards with assigned odds have tiers. Tonight shows three next steps and a separate button for all ten goals. No automatic checkout or repeat-open pop-up.

The earlier captured game includes the four ranks and tested both preview returns at scroll position 687 on both presets. The review adds a separate public-web and iPhone flag test, `node tests/ultra-preview.mjs`. It checks product availability, ownership-only paint, profile medals and legacy miles. Both paths passed. This review raised the ledger checks to 25/25.
