# Menu system: calm, readable, one kit (design proposal)

I read these files: `src/ui/styles.css` (`:root` tokens, `.mp-tabs` at lines 722-741, `.eyebrow` and `.sect` at 305-308), `PROJECT_OC_STYLE_GUIDE.md` (the panel rules of 2026-12-16), `owner-refs/briefs/menu-style-2026-12-09.md`, `Store.tsx` (lines 129-170), `WorldMap.tsx:253`, `Rewards.tsx:43-87` and `CollectionStage.tsx:50`. I looked at the audit's contact sheets, at screens 02 (844x390) and 39, and at the owner's Skip screenshot. Nothing in the repo was changed.

## Principles
1. **One focal point per screen** (style guide, 2026-12-16). The car, the case or the balance is the focus, and everything else stays quiet.
2. **Fewer sizes and more air.** Hierarchy comes from size and spacing. It does not come from extra colours, boxes or capitals.
3. **Back is always in the same place:** top-left, 44 px, labelled with where it goes.
4. **Ice means "press this" and nothing else.** Tier colours appear only on rarity marks.
5. **Disclosures are always shown**, and they are made easier to read.

## The design (all inside today's ULTRA tokens)
- **Type.** Keep the three faces that exist: Big Shoulders Display, Chakra Petch and JetBrains Mono. Use six sizes only:
  - Display 34/28 (screen title, car name)
  - Title 20
  - Body 15
  - Label 13 (mono uppercase, tracking 0.14em, replacing today's 11-11.5 px `.eyebrow` and `.sect`)
  - Small 13 (regular)
  - Numeric 15 mono

  Use two weights per face. **Nothing on a phone is under 13 px.** Fine print and attribution go to 12 px only in footers.
- **Spacing.** A 4-based scale: 4, 8, 12, 16, 24, 32. Screen gutters are 16 px in portrait and 24 px in landscape. Rows sit 12 px apart and sections 24 px apart.
- **Colour.** Five ink roles:
  - `--ink` for primary text
  - `--dim` for secondary text
  - `--faint` for meta, and only at 13 px or more
  - `--ice-text` for actions and selection
  - `--good` and `--bad` for status

  Each screen gets one accent. Tier colours stay on the one-to-four bar mark and are never used for text or fills.
- **Surfaces.** One card: `--glass`, a 1 px `--line` border and `--r-card` (16 px corners). One sheet: `--glass-2` with the ice-edge hairline on top and `--r-sheet` (22 px corners). No card sits inside another card.
- **List row.** 56 px minimum height. Icon (24 px), then the title (Body), then one line of meta (Small), then a value or ›. Any explanation longer than about 12 words moves to the detail view.
- **Tab bar.** One component used for the bottom tabs, the Garage and Bests segments and the Rewards tabs. It is 48 px tall and shows the selected tab with an ice underline. At most five tabs; with more, it becomes a dropdown, as Settings does now.
- **Buttons.** Three kinds:
  - Primary: the slanted metal bar, one per screen.
  - Secondary: an outline, 44 px tall.
  - Tertiary: text only.

  "DONE" is removed everywhere. A sheet closes with the top-left back control or ✕.
- **Header.** One `ScreenHeader`:
  - left: `‹ <parent>`, 44x44, 15 px text
  - centre: the title in Display
  - right: one slot, either the wallet or ✕

  It respects `env(safe-area-inset-top)`.
- **Icons.** A single 1.5 px line set at 24 px. Every icon has a label, except the gear and the portrait.
- **Text over images.** A `--scrim-2` gradient goes under any text that sits on a render. Display type only goes on the 3D stage.
- **Motion.** Transitions are 180 ms opacity plus an 8 px slide. Nothing loops in a menu. Under reduced motion, transitions are opacity only.

## Numbers (budgets that can be tested on screen at 390x844)
Add a test that fails when any screen in view goes over these limits.

| Measure | Limit | Worst in the audit |
|---|---|---|
| Words | 90 | 185 |
| Text blocks | 20 | 45 |
| Controls | 16 | 24 |
| Font sizes | 6 | 14 |
| Text colours | 5 | 15 |
| Smallest text | 13 px (12 px for attribution) | 8.5 px |
| Tap targets | at least 44x44 | 30 px tall sliders |
| Scroll length | 2.5 screens (lists may scroll further if each row is a single line) | 5.9 screens |
| Contrast | 4.5:1 | 1.54:1 |

The test measures this the same way `audit.mjs` and `analyse.py` do.

## The ten worst problems: the fix for each
1. **Landscape home.** Use a two-column grid with no page scroll. The left column holds the car name, the car strip and the modes. The right column holds the route chip, Offline|Online, START and the Founders' Road widget. A left rail of 64 px icons (Race, Garage, Bests, More) replaces the hidden `.mp-tabs`.
2. **Landscape Settings.** The section rail scrolls on its own. FEEDBACK moves to the end of the rail, and DONE is removed.
3. **The store is a wall of text.** Lead with offer cards, each showing a title, one line, the price and a button. Descriptions move to the review sheet. Unavailable offers go under one "Coming soon" heading at the end, so the first Buy is above the fold.
4. **The sticky DONE.** Remove it. Back sits in the header. Any sticky bar adds `padding-bottom: env(safe-area-inset-bottom)`.
5. **The "…" menu.**
   - Make it a sheet of 56 px rows: icon and label only, with no paragraphs.
   - Add a fourth bottom tab, **More**, holding Profile, Store and Rewards, World Map, Lifestyle, Goals and Feedback. Store and Rewards are one row.
   - Rewards Tonight then takes 2 taps.
6. **Small text in Rewards.** Raise everything to the 13 px floor and three ink roles. Pass rows become list rows. The "PREMIUM · +100 GEMS" line becomes one chip per tier.
7. **The type scale.** Use the six-size scale above. Lint for `font-size` values outside the scale; today `styles.css` declares 145 of them.
8. **Back controls in different places.** Use `ScreenHeader` everywhere. Back goes to the screen the player came from: a small stack replaces the fixed target at `App.tsx:650` and `Activities.tsx:42`.
9. **Tap targets under 44 px.** Segments go to 48 px, map rows to 48 px, sliders to a 44 px hit area, and previous/next car to 44x44.
10. **Long scrolls and dense lists.**
    - Start exit: group exits by city and keep them collapsed.
    - Pause map: put the freeway list in a sheet over the map.
    - Character in landscape: two columns.
    - Goals: three goals shown, the rest behind "All goals".

**Skip** (`CollectionStage.tsx:50` calls `game.skipStudy()`). Rename it "Skip intro", move it to the stage's corner as a tertiary control, and take it out of the Front / Rear / Butterfly doors segment. It is not a view, so it should not sit among the views.

## Screen by screen
**Home, portrait:**
```
[OC ULTRA]                 [gear] [face]
[405] I-405 NORTH ›
ROSSINI GT              (Display 34)
 Folata / Rossini GT✓ / Vela E   (13 locks)
[ Free Drive ][ Pursuit ]
      ( Offline | Online )
[//  START RUN  › ]         primary
Founders' Road · 100 days     ›   (one line)
──────────────────────────────────
 Race  Garage  Bests  More   (48px+safe)
```
The attribution paragraph moves into More › About, and one 12 px "Map data: OpenStreetMap (ODbL)" line stays. That leaves about 55 words and 14 controls on screen.

**Rewards › Pass (the busiest screen):**
```
‹ Store        Rewards        [gem 0][key 0]
Tonight Projects Cases Pass Wallet
Level 1 · 0/30   [progress]
24  Boardwalk Blue badge   Free   ›
    Coastal Copper wrap    ◆ Pass ›
25  Fogbank wrap           Free   ›
...
```
Each level is one 56 px row per reward, and each reward shows one chip. "0 Style Credits" appears only in the detail view. That gives about 60 words and 18 blocks on screen.

The other screens apply the same kit: Garage and Wardrobe use the header and segment; Settings, the rail; Store, the cards; World Map, the header and a sheet.

## What must not change
- Every selector in `tests/regression.mjs` and in the audit scripts (`.mp-tabs` buttons, `.tbtn.*`, button names the suite finds by text such as "Garage", "Bests", "START RUN").
- The case odds, the guarantee counters, the real-money cost and the most to the next guarantee (`TempestaOdds`, `Odds` in `Rewards.tsx`).
- The store's test-mode notice and `TEST_TAG` (`Store.tsx:129-170`).
- The map's ODbL line (`WorldMap.tsx:253`).
- The 13+ and parent-consent wording.
- Online shown as roadmap only.
- Focus states and the reduced-motion paths.

## Build order
1. Tokens: the type and spacing scale in `:root`, plus the font-size lint.
2. `ScreenHeader`, the tab bar, the list row and the back stack.
3. Home in both orientations, with the More tab and the landscape rail.
4. Rewards and Store. Align with the other agent's branch here.
5. Garage, Wardrobe and Skip.
6. Settings, then World Map, then the rest.
7. The density-budget test in the suite.

## Risks
- Renaming DONE and back controls breaks selectors the suite finds by text, so keep the aria-labels.
- Raising text to 13 px lengthens some lists. Rows must move their detail into detail views, not shrink.
- This collides with the parallel Rewards, Garage and Wardrobe branch. Merge that branch first and then restyle it.
- Landscape safe areas were not measured (headless reports 0), so this needs a real iPhone check.
- The 2026-12-16 colours (#060d19, #30445c, #9be6ff) differ from the tokens in `styles.css`. The plan uses the tokens. Changing them is the owner's call.