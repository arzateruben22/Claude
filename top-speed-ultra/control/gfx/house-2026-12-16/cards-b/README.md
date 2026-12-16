# House card art, set B (2026-12-16)

The card-book art for four of the eight collections: **Freeway Signs, Orange Groves, Golden Hour, Night Drive**
(40 cards). Set A (Tyre Shop, Diamond Nights, Game Night, Coast Patrol) was drawn at the same time by another agent
to the same spec. Card ids, names, families and rarities come from `src/game/house/data.json`; what each card is
comes from `PROJECT_OC_HOUSE.md` §5.

## The files

`src/game/house/art/<collection>/<card id after the dot>.svg`, one per card. **40 files, 78,649 bytes (76.8 KB of
the 160 KB budget); the largest is 2,806 B (5 KB cap).**

| Collection | Bytes | Ground (top -> bottom) | Outline | Accent | Legendary glow |
| --- | ---: | --- | --- | --- | --- |
| freeway-signs | 18,084 | #1C7A57 -> #0B3D2E | #06241B | #F4F4F0 | 57 North Gantry Panel: one radialGradient halo |
| orange-groves | 20,988 | #FFD08A -> #F5A04A | #5A2E14 | #2F7A3E | Packing-House Crate Wall: one radialGradient halo |
| golden-hour | 19,147 | #FFC46B -> #E8683E | #5C2A1E | #FFF1C7 | Sunset Window: one radialGradient round the sun |
| night-drive | 20,430 | #1A1240 -> #07091A | #04050F | #FF5CC8, #5CF2FF | Midnight Neon Wall: one feGaussianBlur behind the tubes |

Per card (from `check.mjs`):

```
 1568 B  C decor  freeway-signs.mile-marker  text "26"
 1998 B  C decor  freeway-signs.reflector-lamp
 1485 B  R decor  freeway-signs.exit-number-plate  text "26A"
 1593 B  R decor  freeway-signs.route-shield-print  text "57"
 2376 B  L decor  freeway-signs.57-north-gantry-panel  text "57N"
 1562 B  C outfit freeway-signs.hi-vis-vest
 2326 B  E outfit freeway-signs.interchange-bomber
 2317 B  E poster freeway-signs.orange-crush
 1223 B  C emote  freeway-signs.point-the-way
 1636 B  R frame  freeway-signs.green-sign
 2364 B  C decor  orange-groves.orange-crate-shelf
 1919 B  C decor  orange-groves.grove-ladder
 2033 B  R decor  orange-groves.crate-label-print
 1811 B  R decor  orange-groves.smudge-pot-lamp
 2806 B  L decor  orange-groves.packing-house-crate-wall
 1824 B  C outfit orange-groves.pickers-cap
 2064 B  E outfit orange-groves.grove-field-jacket
 2401 B  E poster orange-groves.anaheim-valencias
 1880 B  C emote  orange-groves.toss-an-orange
 1886 B  R frame  orange-groves.crate-label
 2058 B  C decor  golden-hour.sunset-throw-rug
 2098 B  C decor  golden-hour.copper-planter
 2076 B  R decor  golden-hour.rattan-lounge-chair
 1499 B  R decor  golden-hour.amber-pendant
 2361 B  L decor  golden-hour.sunset-window
 1603 B  C outfit golden-hour.linen-shirt
 2404 B  E outfit golden-hour.golden-hour-overshirt
 2009 B  E poster golden-hour.sunset-on-the-57  text "57"
 1420 B  C emote  golden-hour.shade-your-eyes
 1619 B  R frame  golden-hour.amber-glow
 1844 B  C decor  night-drive.neon-clock
 2375 B  C decor  night-drive.cassette-shelf
 1740 B  R decor  night-drive.radio-dial-lamp
 2149 B  R decor  night-drive.night-map-light-box
 2382 B  L decor  night-drive.midnight-neon-wall
 2063 B  C outfit night-drive.night-hoodie
 1785 B  E outfit night-drive.reflective-track-jacket
 2266 B  E poster night-drive.lights-out
 2005 B  C emote  night-drive.key-toss
 1821 B  R frame  night-drive.neon-tube
```

## How they are drawn (the shared spec)

- `viewBox="0 0 240 240"`, full bleed, no width/height. A vertical linearGradient ground, a faint floor band from
  y 172 (the dark tone at 12-30%, with a 1 px light line), the subject centred on an ellipse shadow in the dark tone
  at 35%.
- Flat vector, base/shade/highlight per surface, light from the upper left, 2 px outlines in the collection's dark
  tone with round joins. Neon (Night Drive) is drawn as flat strokes: a wide 25-30% halo stroke, the tube, a thin
  pale core. Only the four Legendaries carry a glow, one each; no other filters.
- Outfits hang on a wooden hanger (Hi-Vis Vest, Grove Field Jacket, Linen Shirt, Reflective Track Jacket) or sit on a
  faceless dress-form bust (Interchange Bomber, Golden Hour Overshirt, Night Hoodie); the Picker's Cap sits on a
  faceless egg head form. Posters hang from a nail on the wall with an offset drop shadow (no title lettering, except
  the small "57" on our own shield in Sunset on the 57). Emotes are a hand/arm silhouette in the accent colour with
  three motion strokes (Toss an Orange and Key Toss share one hand pose, on purpose). Frames stand on the floor
  around an empty, softly lit centre (a two-stop linearGradient, not a glow).
- Text: only on signs, at most 3 glyphs, `font-family="system-ui, sans-serif" font-weight="800"`: Mile Marker "2 6",
  Exit-Number Plate "26A", Route Shield Print "57", the Gantry Panel "57" + "N", the poster's shield "57". Our own
  heater-shield design with an orange band; no Caltrans or Interstate shield artwork, no brands, no faces.
- Ids are prefixed per card (`fs-`, `og-`, `gh-`, `nd-` + the card slug), unique across all 40, so the SVGs can be
  inlined in one page without clashing. `<use href="#...">` (SVG 2, no `xlink:`) for repeated parts. No `<style>`, no
  rasters, no external refs, no coordinates past one decimal.

## Proof

- `sheet.jpg` (2560 x 1575): every card at 240 px and at 64 px (the card-book thumbnail), per collection, labelled
  with name, rarity and family. Copied to `/home/user/house/cards-b-sheet.jpg`.
- Each collection was also rendered on its own at 240 and 64 px on #030915 and on #E8ECEF and looked at before its
  commit; fixes from those looks: the gantry glow was too faint (raised), the bust's neck cap read as a hat (flattened),
  Toss an Orange's flat "stop" hand became a splayed release, the planter's leaves left the card (scaled), the chair
  cushion read as a target (redrawn), Shade Your Eyes read as reaching for the sun (hand moved under the sun, redrawn
  as one path), the hoodie's raised hood read as a head (hood laid down).
- `check.mjs` checks every file: viewBox, no width/height, 5 KB each and 160 KB in all, no raster/style/script/
  external refs, no pure black, at most one decimal, exactly one glow on a Legendary and none elsewhere, only
  feGaussianBlur as a filter, at most 3 text glyphs, unique ids. All 40 pass. Every file also parses as XML.

Rerun from `top-speed-ultra/` (headless Chromium through Playwright; falls back to `/opt/pw-browsers/chromium`):

```
node control/gfx/house-2026-12-16/cards-b/check.mjs
node control/gfx/house-2026-12-16/cards-b/render.mjs check night-drive /tmp/nd.png
node control/gfx/house-2026-12-16/cards-b/render.mjs sheet control/gfx/house-2026-12-16/cards-b/sheet.jpg
```

## The weakest cards

- **orange-groves.packing-house-crate-wall** (L): the spec puts the glow in the accent colour, and a green halo over
  the peach ground mixes to an olive haze. It reads as "special", but less cleanly than the other three Legendaries.
- **golden-hour.shade-your-eyes** (C emote): with no face, the gesture rests on the sun prop above a flat hand; it
  reads at 64 px, but it is the least self-explanatory emote.
- **orange-groves.smudge-pot-lamp** (R): true to a grove heater, but to anyone who has not seen one it reads as a
  lantern or a little lighthouse.
- **night-drive.lights-out** (E poster): the five switched-off lamps are dark discs with pink rings; at 64 px the
  poster reads mostly as "a road at night".
- **Night Drive shadows**: the spec's dark-tone ellipse at 35% is all but invisible on the near-black ground; the
  floor line (cyan at 18%) does the grounding there.
- **golden-hour.amber-pendant** (R): it hangs from the top edge, so its floor shadow sits well below it.

## Notes for whoever wires them in

- `data.json` still says `"art": "build"` for these cards; that file belongs to the economy agent, so it was left
  alone. Flip the 40 to done (or however the field is meant to be used) when the art is wired in.
- Sign glyphs use the device's system font (Inter ExtraBold here, SF on an iPhone); each has room for a wider face.
