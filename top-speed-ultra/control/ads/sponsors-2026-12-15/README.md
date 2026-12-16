# The first three sponsor billboards (owner, 2026-12-15)

Free Drive billboards in the iPhone app build only (the web game has no ads). Each face carries the "Ad" label.
Sponsors take the odd atlas slots (every other board; `adSlots()` in `src/ads/creatives.ts`).

| Sponsor | Board | Made from |
| --- | --- | --- |
| Lumevina.com | `src/ads/boards/lumevina.jpg` (1024 x 320) | the owner's screenshot of the home page (`owner-refs/images/lumevina-2026-12-15/homepage.webp`: the close-up photo, blurred and cropped clear of the page's text), the vector logo `lumevina/img/logo-full.svg` (branch `claude/lumevina-skin-intelligence`, recoloured cream), the site's type (Cormorant Garamond, Jost), the page's lines; "Shop at lumevina.com" (owner) |
| steveeeyyy (Twitch) | `src/ads/boards/steveeeyyy.jpg` | two photos of Steve cropped from his channel banner (`owner-refs/images/steveeeyyy-2026-12-15/banner-hd.jpg`), chosen to show no other company's marks (the banner's team logo, clothing brands, caps, car and social-network logos are left out); "Watch live nightly on Twitch" (owner) |
| Bite Club | drawn in code (`creatives.ts`) | text board with a burger icon (owner); "Join the club and let's bite" (owner); joinbiteclubusa.com (owner) |

Each photo board falls back to its text version until the image decodes. `boards.jpg` is the three faces as drawn;
`in-game-lumevina.jpg` is the Lumevina photo board on the 405 in the app build (High, 390 x 844).
