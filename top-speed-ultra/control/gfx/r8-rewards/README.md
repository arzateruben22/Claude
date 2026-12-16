# 8A · Rewards

Four before/after pairs compare the original Store with Store → Rewards → Cases. Both builds are frozen single-file artifacts. The after images use all five parts so the player can preview every reward. Retro Low and Ultra Standard each run at 375 × 812 and 1440 × 810. Images are JPEG at quality 80. SwiftShader is an estimate.

- Point `GAME_HTML` at the original build and run `node tests/ultra-rewards.mjs --before`.
- Point it at the integrated build and run `node tests/ultra-rewards.mjs --integrated`. The wardrobe and garage previews each return to the same item. Run without the flag to check just 8A.
- Run `node tests/ultra-rarity.mjs` for rank consistency and `node tests/ultra-storeflow.mjs` for keyboard navigation, scroll restoration, age and region gates, test payments, odds, guarantees and reveal. These passed. The ledger passed 23/23 checks and gameplay events passed 7/7. Test mode uses no real money.

Ranks use both words and bars. Common has one silver bar, Rare two blue, Epic three violet and Ultra four with a prismatic frame. Only rewards with assigned odds have tiers. Tonight shows three next steps and a separate button for all ten goals. No automatic checkout or repeat-open pop-up.

The captured game includes the four ranks and tested both preview returns at scroll position 687 on both presets. The review adds a separate public-web and iPhone flag test, `node tests/ultra-preview.mjs`. It checks product availability, ownership-only paint, profile medals and legacy miles. Both paths passed. This review raised the ledger checks to 25/25.
