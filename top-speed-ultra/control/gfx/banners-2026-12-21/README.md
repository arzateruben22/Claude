# Mode-card banners (Free Drive, Pursuit), 2026-12-21

Owner, 2026-12-17 (brief `owner-refs/briefs/sunday-list-2026-12-20.md` item 7, screenshot
`owner-refs/images/sunday-list-2026-12-17/menu-iphone-2026-12-17.png`): a better picture inside the Free Drive banner
(Vega & Vinnie's, the neon buildings, our characters socializing at Diamond Boulevard, the OC Hypercar), and a matching
one for Pursuit.

Everything in the pictures is a real frame from the game. Nothing is painted except the slanted dividers (dark gap,
2 px ice line, the menu's -10 degree slant) and a 6% contrast lift.

## Re-run

```
node control/gfx/banners-2026-12-21/capture.mjs dist/top-speed-ultra.html [--only=drive,pursuit,crowd]   # ~5 min per part
python3 control/gfx/banners-2026-12-21/compose.py [--q=72]          # layout.json -> src/ui/assets/banner-{free,pursuit}.webp
npm run build
node control/gfx/banners-2026-12-21/proof.mjs dist/top-speed-ultra.html   # menu frames + label contrast, exit 1 under 4.5:1
```

- `capture.mjs`: Ultra, HD look, night, clear, 1600 x 800 at DPR 1, notices and HUD hidden.
  - drive: owner mode's OC Hypercar, Free Drive from the menu, placed with the city graph's `locate` at the spots of
    `control/gfx/anaheim-neon2` (Harbor/Katella hologram plaza, Lincoln's towers, Vega & Vinnie's, Diamond), paused,
    framed with the photo camera (`game/photo.ts`) or the chase camera.
  - pursuit: the Rossini GT. The menu's Pursuit starts on the freeway, so the run is restarted on Anaheim's streets
    (`g.start('survival', 'Anaheim: Harbor Blvd', ...)`, as `tests/anaheim-pursuit.mjs`). Rolling at 20 m/s, two units
    put behind it by the traffic's own `spawnCop` (10 m and 34 m back), light bars on.
  - crowd: Diamond Boulevard's walking page (lot57, own vite dev server on port 5797), Saturday 9 PM, the camera on
    the three densest groups (`__onfoot.camera`).
  - `captures.json` lists each frame's car, road and position. Only the five frames the banners use are committed,
    as JPEG (quality 92) in `captures/`; fresh PNG captures are ignored by git. `compose.py` takes a PNG when there is
    one, else the JPEG. The shipped WebPs were composed from the PNGs; composing from the JPEGs gives a near-identical
    picture of 55,718 bytes in all instead of 56,460.
- `layout.json`: per banner, the panels left to right (capture, centre point, zoom, divider x).
- `compose.py`: one 840 x 350 WebP per card (2.4:1; the desktop card's 2x width), quality 72.

## What is in them

- Free Drive (`banner-free-preview.png`): Vega & Vinnie's front with its sign (`vv-chase.png`) | the OC Hypercar at
  the Harbor/Katella plaza under the neon hotel and signs (`hero-plaza-a.png`) | our blocky characters at a table
  under the string lights on Diamond Boulevard's lawn (`crowd-0-a.png`).
- Pursuit (`banner-pursuit-preview.png`): the Rossini GT on Lincoln with the units' lights behind it, the skyline and
  the Arcade sign (`pursuit-lincoln-a.png`) | from the side at the plaza, the Rossini GT with a unit behind it
  (`pursuit-plaza-e.png`). Correction after the review of 2026-12-21: the unit reads as an all-black sedan with an unlit
  roof light and two white headlight blobs, not "a black-and-white unit, light bar lit" as first written.
- Brands: only ours (Rossini, Folata on a sign, the OC Hypercar). No real car brands or logos.

## Card and sizes

- The picture sits inside the slanted card, straightened (`styles.css` `.mode-pic`), `object-fit: cover`, a dark
  fade under the label, the icon left out. The card not picked is dimmed.
- Cards measured (CSS px): 181 x 104 at 390 x 844, 335 x 120 at 1440 x 900.
- Bytes: banner-free.webp 31,618, banner-pursuit.webp 24,842 (56,460). Single-file build 14,902,865 (pop-ups commit,
  no banners) -> 14,979,523: +76,658 bytes (base64 adds a third). Before the whole branch: 14,897,557.
  After the review and repair (2026-12-21): banner-free.webp 30,734 (recomposed), banner-pursuit.webp unchanged;
  single file 14,980,812 (with the pop-up repairs).

## Label contrast (proof.mjs, `contrast.json`)

Label text made transparent, shadow off, the label's box read pixel by pixel at DPR 1; label colour against the
brightest pixel (worst) and the 95th percentile:

| size | picked | card | worst | p95 |
|---|---|---|---|---|
| 390 x 844 | Free Drive | Free Drive (#fff) | 6.27 | 14.2 |
| 390 x 844 | Free Drive | Pursuit (#dfe7f2) | 11.54 | 14.68 |
| 390 x 844 | Pursuit | Free Drive (#dfe7f2) | 9.18 | 13.78 |
| 390 x 844 | Pursuit | Pursuit (#fff) | 9.72 | 15.07 |
| 1440 x 900 | Free Drive | Free Drive | 8.49 | 12.41 |
| 1440 x 900 | Free Drive | Pursuit | 11.35 | 13.93 |
| 1440 x 900 | Pursuit | Free Drive | 10.61 | 12.94 |
| 1440 x 900 | Pursuit | Pursuit | 9.3 | 13.43 |

## Limits

- The Pursuit frames are a paused moment with units spawned behind the car, not a recorded chase.
- At 390 wide the card crops the picture's sides by about 34 CSS px each, about 115 of the 840 source px each side
  (the `.mode-pic img` is 124% wide plus object-fit: cover; corrected after the review of 2026-12-21, which measured it:
  the first version of this note said "about 50 px", which was wrong). The label and its fade cover the bottom.
- Review and repair (2026-12-21): the Free Drive picture was recomposed so what the owner named sits inside the middle
  source x 115-725 that a 390 card shows: the blocky crowd's panel is narrower and centred on the three at the table
  (it was a half figure at the card's edge), the dividers moved to 280 and 575, the OC Hypercar's panel is zoom 1.0 so
  the whole car fits. The Vega & Vinnie's sign still has the street lamp's light column through its last letters (the
  lamp is in the capture) and "Vega" starts just left of the 390 view. The Pursuit picture was not changed (see
  PROJECT_OC_HANDOFF.md: it needs a new capture with a lit black-and-white unit).
- Diamond Boulevard's crowd is from the walking page (its own renderer); the drive's view of Diamond (`diamond-chase.png`)
  shows the venue but no people, so it was not used.
- Headless software rendering (swiftshader), so no GPU differences were checked.

## Frames to look at

- `menu-390x844@2x.png`, `menu-1440x900@2x.png` (the menu with the new cards), `menu-390x844-pursuit@1x.jpg (the 1x frames are JPEG copies; proof.mjs writes PNG)`.
- `banner-free-preview.png`, `banner-pursuit-preview.png` (the full pictures).
