# House card art, cards A (2026-12-16)

The card-book art for four of the eight collections in `PROJECT_OC_HOUSE.md` §5.2: **Tyre Shop, Diamond Nights,
Game Night, Coast Patrol**, 10 cards each, 40 SVGs. Another agent drew the other four collections (Freeway Signs,
Orange Groves, Golden Hour, Night Drive) to the same spec at the same time. Branch `claude/house-cards-a-2026-12-16`
(from `d890fa77c`); nothing outside `src/game/house/art/<my four collections>/` and this folder was touched, and
`data.json` was only read (its `art: "build"` flags are left for the economy agent to flip).

## What is here

- `src/game/house/art/<collection>/<card id after the dot>.svg`: the 40 cards. These files are the source of truth.
- `sheet.jpg`: the contact sheet, every card at 240 px and at 64 px, labelled with name, family and rarity (also
  copied to `/home/user/house/cards-a-sheet.jpg`).
- `cards.py`: the authoring aid. It holds the same hand-drawn bodies and wraps each in the shared card frame, so a
  change to the frame lands on all 40 at once. Run from the game folder: `python3 control/gfx/house-2026-12-16/cards-a/cards.py [collection ...]`.
  It rewrites the SVGs byte-for-byte; edit the SVG directly for a one-off fix, or the body here and rerun.
- `check.py`: holds the 40 files to the spec (exit 1 on any failure): viewBox `0 0 240 240` with no width/height,
  at most 5 KB each and 160 KB in all, no `<image>`/`<style>`/`<script>`/external refs, every id prefixed with the
  card's own `<collection>-<name>` (safe to inline many cards into one page), exactly one glow (one `feGaussianBlur`
  filter or one `radialGradient`) on each Legendary and none elsewhere, text at most 3 glyphs in system-ui 800, the
  2 px dark-tone round-join outline group, no pure black, no coordinate with more than one decimal. Last run: **ok**.
- `render.mjs`: the Playwright renders (headless Chromium, swiftshader args, falls back to `/opt/pw-browsers/chromium`).
  `review <collection> <out>` writes the collection at 240 px and 64 px on `#030915` and on `#E8ECEF`, plus the 64 px
  row enlarged x3 (nearest) to judge the phone thumbnail; `zoom <collection> <out.png> [names]` writes chosen cards at
  480 px; `sheet [out.jpg]` writes the contact sheet.

## How it was drawn and checked

One collection at a time: drew the 10 cards, rendered `review` (both backgrounds, both sizes, the x3 thumbnail row),
looked at every render, fixed what didn't read, zoomed the doubtful ones at 480 px, then committed the collection.
Fixes made from the renders:

- Restored TYRES Neon: a ring with three spokes read as a car-maker's star, and a plain double ring read as a target;
  now a neon tyre in three-quarter view with speed lines and a sparkle.
- Tyre-Stack Table: the tread dashes spilled past the tyre edges; the tyres now bulge at the sides, are a step
  lighter, and carry their grooves inside the band.
- Yard String-Light Canopy: the back post stood in the middle of the bistro table; the back run of bulbs now hangs
  between the two front posts.
- Booth Cushion: a lone tufted cushion read as a pouf; now a channel-tufted booth section (back, seat, plinth).
- Heat Plaque and Heat 5 Wall: stacked chevrons read as a military rank; both now use the HUD's own five skewed heat
  pips (`src/ui/styles.css` `.heat-pips`).
- Driving Gloves: one big dark oval on each glove read as a mouth; now four knuckle holes. Headlight Flash: a palm
  crease read as a smile; removed (no faces anywhere).
- Tread Mark: dark blocks on dark rubber vanished at 64 px; the border is now a chevron tread print.
- Wipe Your Hands: two flat hands sliding past each other read as pointing; now a fist wiping an open hand with a
  red shop rag.

## The shared frame (both agents)

Vertical `linearGradient` in the collection's two colours, a floor band from y=172 (dark tone at .28 plus a faint
horizon line), the subject centred at about 60-70% of the height on a dark-tone ellipse shadow at 35%, flat 2-3 tone
surfaces lit from the upper left, a 2 px outline in the collection's dark tone with round joins and caps.

| Collection | Background | Dark (outline) | Accent |
| --- | --- | --- | --- |
| Tyre Shop | #3A4250 to #1E232B | #12151A | #F2B33D |
| Diamond Nights | #3B2A6B to #1B1640 | #0F0B26 | #FFD27A |
| Game Night | #1C6178 to #0E2A3A | #071A24 | #5EE3C1 |
| Coast Patrol | #1A4478 to #0A1A33 | #06101F | #FF5A68 and #5AB0FF |

- **Legendaries (one glow each):** Restored TYRES Neon (one `feGaussianBlur` on a copy of the neon tubes), Yard
  String-Light Canopy, Corner Jukebox and Heat 5 Wall (one accent `radialGradient` each).
- **Glyphs (all ours):** "FT" on the Full Time poster, "57" on our own rounded shield on the Route Map Board, "5" on
  the Heat 5 Wall and the Heat 5 poster (system-ui 800); the Scoreboard Clock's "2" and "1" are drawn as
  seven-segment strokes. Restored TYRES Neon has no lettering (TYRES is 5 glyphs, over the cap of 3); the card's
  name carries the word. No brands, logos, team names, business names, real sign or police artwork, and no faces.
- **Families:** decor as the object; outfits on a wooden hanger (Shop Tee, Boulevard Varsity, House Jersey, Driving
  Gloves on clips) or a faceless dummy bust (Canvas Work Jacket, Boulevard Beanie on a dummy head, Match-Night Track
  Top, Night Run Jacket), in neutral grey or lilac, never skin; posters in a thin frame resting at the wall's foot;
  emotes as accent-coloured hands with 2-3 motion strokes; frames around an empty centre lit by a diagonal
  `linearGradient`.

## Sizes

**72,001 bytes (70.3 KiB) for the 40 files**, 44% of the 160 KB budget; the largest is 2,621 B (the canopy), the
smallest 1,114 B (Clap). Every file is under 5 KB.

**tyre-shop**

| File | Card | Family | Rarity | Bytes |
| --- | --- | --- | --- | ---: |
| `tyre-shop/hubcap-clock.svg` | Hubcap Clock | decor | C | 1,577 |
| `tyre-shop/shop-rag-curtains.svg` | Shop-Rag Curtains | decor | C | 2,177 |
| `tyre-shop/tyre-stack-table.svg` | Tyre-Stack Table | decor | R | 2,449 |
| `tyre-shop/compressor-lamp.svg` | Compressor Lamp | decor | R | 1,904 |
| `tyre-shop/restored-tyres-neon.svg` | Restored TYRES Neon | decor | L | 1,974 |
| `tyre-shop/shop-tee.svg` | Shop Tee | outfit | C | 1,512 |
| `tyre-shop/canvas-work-jacket.svg` | Canvas Work Jacket | outfit | E | 1,758 |
| `tyre-shop/mounted-and-balanced.svg` | Mounted and Balanced | poster | E | 1,976 |
| `tyre-shop/wipe-your-hands.svg` | Wipe Your Hands | emote | C | 1,625 |
| `tyre-shop/tread-mark.svg` | Tread Mark | frame | R | 1,499 |

**diamond-nights**

| File | Card | Family | Rarity | Bytes |
| --- | --- | --- | --- | ---: |
| `diamond-nights/yard-chair.svg` | Yard Chair | decor | C | 1,653 |
| `diamond-nights/lawn-game-set.svg` | Lawn-Game Set | decor | C | 1,487 |
| `diamond-nights/food-truck-menu-board.svg` | Food-Truck Menu Board | decor | R | 1,925 |
| `diamond-nights/picnic-lantern.svg` | Picnic Lantern | decor | R | 1,623 |
| `diamond-nights/yard-string-light-canopy.svg` | Yard String-Light Canopy | decor | L | 2,621 |
| `diamond-nights/boulevard-beanie.svg` | Boulevard Beanie | outfit | C | 1,597 |
| `diamond-nights/boulevard-varsity.svg` | Boulevard Varsity | outfit | E | 2,184 |
| `diamond-nights/last-call-on-the-boulevard.svg` | Last Call on the Boulevard | poster | E | 2,037 |
| `diamond-nights/cheers.svg` | Cheers | emote | C | 1,437 |
| `diamond-nights/bulb-marquee.svg` | Bulb Marquee | frame | R | 1,540 |

**game-night**

| File | Card | Family | Rarity | Bytes |
| --- | --- | --- | --- | ---: |
| `game-night/team-pennant.svg` | Team Pennant | decor | C | 1,401 |
| `game-night/booth-cushion.svg` | Booth Cushion | decor | C | 1,592 |
| `game-night/dartboard-cabinet.svg` | Dartboard Cabinet | decor | R | 2,286 |
| `game-night/scoreboard-clock.svg` | Scoreboard Clock | decor | R | 1,803 |
| `game-night/corner-jukebox.svg` | Corner Jukebox | decor | L | 2,040 |
| `game-night/house-jersey.svg` | House Jersey | outfit | C | 1,847 |
| `game-night/match-night-track-top.svg` | Match-Night Track Top | outfit | E | 1,842 |
| `game-night/full-time.svg` | Full Time | poster | E | 1,762 |
| `game-night/clap.svg` | Clap | emote | C | 1,114 |
| `game-night/chalk-score.svg` | Chalk Score | frame | R | 1,651 |

**coast-patrol**

| File | Card | Family | Rarity | Bytes |
| --- | --- | --- | --- | ---: |
| `coast-patrol/scanner-radio.svg` | Scanner Radio | decor | C | 1,919 |
| `coast-patrol/cone-stack.svg` | Cone Stack | decor | C | 1,224 |
| `coast-patrol/heat-plaque.svg` | Heat Plaque | decor | R | 1,830 |
| `coast-patrol/route-map-board.svg` | Route Map Board | decor | R | 1,908 |
| `coast-patrol/heat-5-wall.svg` | Heat 5 Wall | decor | L | 2,267 |
| `coast-patrol/driving-gloves.svg` | Driving Gloves | outfit | C | 1,985 |
| `coast-patrol/night-run-jacket.svg` | Night Run Jacket | outfit | E | 2,237 |
| `coast-patrol/heat-5.svg` | Heat 5 | poster | E | 1,616 |
| `coast-patrol/headlight-flash.svg` | Headlight Flash | emote | C | 1,579 |
| `coast-patrol/light-bar.svg` | Light Bar | frame | R | 1,543 |

## The weakest cards

- **Tyre Shop, Wipe Your Hands:** the hardest gesture to draw without a face or body. The open hand is narrow (seen
  side-on) and the action reads mostly from the red rag and the motion arcs.
- **Game Night, Clap:** two raised hands meeting at the thumbs, with impact lines; at 64 px it can read as "hands up"
  rather than a clap.
- **Tyre Shop, Tyre-Stack Table:** dark rubber on the slate background is the lowest-contrast subject of the 40 at
  64 px; the amber top carries the thumbnail.
- **Coast Patrol, Cone Stack:** reads as one cone on three stacked bases; the nested cones show only as flanges.
- **Tyre Shop, Restored TYRES Neon:** right by the rules, but the TYRES lettering the name promises isn't drawn (see
  above); if the owner wants the word, it needs a 5-glyph exception for this one sign.

## For whoever wires these in

- The cards use SVG 2 `href` on `<use>` (no `xlink:`); fine in every current browser and WKWebView.
- Four cards use `<text>` in `system-ui, sans-serif` 800 ("FT", "57", "5", "5"), so those glyphs follow the device's
  system font; convert them to paths if pixel-identical rasters are ever needed.
- Ids are scoped per card, so the cards can be inlined into one document or loaded as `<img>`/data URIs alike.
- Level colourways (§5.4: levels 2-5 change the look) are not drawn; the colours sit in a few fills per card, so a
  colourway is a find-and-replace on a copy.
