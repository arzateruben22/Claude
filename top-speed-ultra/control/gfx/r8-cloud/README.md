# 8D · Account & saves

These pairs compare the account panel in `324c8547` with its revised controls. Retro shows the initial signed-in view. Ultra follows the new Delete account button to the confirmation, where the player can keep the account and review how to stop Apple renewals. The earlier build had no deletion action.

| View | 375 × 812 | 1440 × 810 |
|---|---|---|
| Retro · Wallet choice | [Before](before-low-375.jpg) · [After](after-low-375.jpg) | [Before](before-low-1440.jpg) · [After](after-low-1440.jpg) |
| Ultra · Account deletion | [Before](before-ultra-375.jpg) · [After](after-ultra-375.jpg) | [Before](before-ultra-1440.jpg) · [After](after-ultra-1440.jpg) |

The isolated fixture rendered the actual `CloudAccount` React component with game CSS and local fonts in headless Chromium with SwiftShader. The earlier source came from Git and both versions were bundled in memory. Sign-in and storage were simulated. Each run first opened the offline panel and checked that account actions were absent. All eight panels fit horizontally. The fixture made no external requests and deleted no account. JPEG quality 80.

`npm test -- --only=ultra-cloud` runs the account checks, including the full game's offline panel and a separate deletion fixture. See `server/supabase/ULTRA_ACCOUNTS.md` for sandbox setup. Apple credentials, native sheets and real device behaviour still require independent checks.

The revised frames include the shared Profile treatment, status shield, separate wallet and backup controls, and a grouped sign-out row. The 375 px dialog used 655 px of height on the wallet screen and 693 px for the deletion confirmation. Both fit within the 812 px viewport. The close target measures 46 × 46 px. The visual pass preserved every disclosure and left consent unchecked.
