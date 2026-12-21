# 8E · Showcase

The earlier panel at `8b47e998` ranked shared collections by item count. Recent shares now lists the latest featured cars and wraps, newest first, with separate consent. Pursuit scores still live on the player's own device.

| View | 375 × 812 | 1440 × 810 |
|---|---|---|
| Retro · Link confirmation | [Before](before-low-375.jpg) · [After](after-low-375.jpg) | [Before](before-low-1440.jpg) · [After](after-low-1440.jpg) |
| Ultra · Boards | [Before](before-ultra-375.jpg) · [After](after-ultra-375.jpg) | [Before](before-ultra-1440.jpg) · [After](after-ultra-1440.jpg) |

The isolated fixture rendered the actual `Inventory`, `Links` and `Rankings` React components with the game CSS and local fonts. The earlier source came from Git. Both versions were bundled in memory and captured in headless Chromium with SwiftShader at JPEG quality 80. The 3D showroom was outside this comparison. Both versions opened privately offline. The signed-in comparison used mock account and board responses. All eight panels fit horizontally. The new listing box started clear and reset on link replacement at both widths. No link was published or sent to a server.

The eight local PostgreSQL and API tests passed, including forged garages, grant revocation, opt-in, chronology and request limits. Core, inventory and Photo Mode checks passed. The iPhone photo check used a simulated bridge. Run `npm test -- --only=ultra-showcase` with the fixture setup in `tests/round8.mjs`. Server and public link setup is in `server/README.md`.

The revised frames use the shared Profile heading and controls. A highlighted car and wrap sit above the public link consent. The local Pursuit board uses mint scores, while Recent shares lists no scores. The four revised views fit horizontally, and all 22 measured button, disclosure and label targets across the four screens were at least 44 × 44 CSS px.
