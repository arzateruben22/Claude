## Menu audit: OC Ultra (stable copy, headless Chromium with SwiftShader, 390x844 and 844x390 at DPR 2)

All files are under `control/ui/menu-audit-2026-12-21/`. Nothing was written under the repo.

**Files, contact sheets first**
- Portrait sheets: `control/ui/menu-audit-2026-12-21/sheet-portrait-01.jpg` to `sheet-portrait-07.jpg` (49 screens)
- Landscape sheets: `control/ui/menu-audit-2026-12-21/sheet-landscape-01.jpg` to `sheet-landscape-05.jpg` (40 screens)
- 89 single screens: `control/ui/menu-audit-2026-12-21/NN-screen-WxH.jpg`
- Both orientations, every column: `control/ui/menu-audit-2026-12-21/table.md`. Raw data, with the low-contrast items, overlaps and small controls listed one by one: `control/ui/menu-audit-2026-12-21/measurements.json`
- Scripts and log: `control/ui/menu-audit-2026-12-21/audit.mjs`, `analyse.py`, `probe.mjs`, `log.txt`

**Not captured**
- **Store checkout review.** The first two store items (Chad pack, Founders package) are "Coming soon" or far down the page. The first Buy button is at y=1999 and my click went to the wrong card.
- **Radio card and in-drive Go to.** `.tbtn.radio` and `.tbtn.goto` timed out on the phone HUD. They are offered through hold-Pause (the radial menu is captured as screen 44).
- **Overlays I did not try to open:** the Pursuit result card and its intro, the venue Park / Get out panel, the Founder reveal, PhotoMode, DeviceTest, ProximityChat, toasts, the loading screen and VenueTitle.

**Measurement caveats**
- Headless gives `env(safe-area-inset-*)` = 0, so I could not measure what runs under the notch or home bar.
- Contrast is read from screenshot pixels: the most common colour in each text box against the computed text colour. On large bold text the glyph pixels win, so every 1.0 reading at 24 px or more is a false positive and has been dropped.
- Home "overlaps" are probably screen-reader-only text. They are left unverified.

## Navigation tree (phone, portrait)

```
Home (Race tab): route chip, car name, car strip, Free Drive | Pursuit, Offline|Online, START, Founders' Road widget
├─ route chip → Start on → road → exit list ("Back" in panel); "‹ Menu"
│   └─ Anaheim activities card → Activities
├─ car name / locked car → Garage
├─ Founders' Road widget → Goals and passport
├─ gear → Settings (6 sections via dropdown): ‹ top-left, ✕ top-right, DONE bottom
├─ portrait (top right) → Character → Wardrobe ("‹ Menu", Cancel)
├─ "…" → Activities* | Profile | World Map | Lifestyle | Goals | Character | Store | Feedback | Loop Lab (external link)
│   ├─ Profile → [Profile | Messages | Club] tabs; Showcase → "Back to profile"; Goals and passport
│   ├─ Store (full-screen, no tab bar, sticky DONE) → Rewards
│   │   └─ Rewards [Tonight|Projects|Cases|Pass|Wallet] "‹ Store"; tile → item "‹ Cases"
│   ├─ World Map (full-screen) → BACK
│   └─ Lifestyle (full-screen) → DONE / "On the map" → World Map
├─ Garage tab → Vehicles | Paint & Wheels → Ultra collection "‹ Paint & Wheels" (Front/Rear/Skip)
├─ Bests tab → DONE
└─ START → drive: Pause (tap) → Resume | Map | Store | Settings | Restart | End drive → Result → Main menu
                  hold Pause → radial: Map, Radio, Go to, Camera, Garage, Settings
```
\*Activities appears in "…" only while Free Drive is selected (App.tsx:870).

- **Behind "…" only, in portrait:** Profile, Messages, Club, Showcase, World Map, Lifestyle, Store, Rewards and Feedback. Rewards Tonight takes 3 taps; any other Rewards tab takes 4.
- **Duplicate routes:**
  - Goals ×3: "…", the home widget, Profile.
  - Character ×3: the portrait, "…", the garage card.
  - Store ×3: "…", the pause tile, the garage.
  - Map ×4: "…", the pause tile, the radial, Lifestyle.
  - Activities ×2: "…", Start on.
- **Inconsistent back targets:**
  - Activities' "Back to starts" always goes to Start on, even when you came from "…" (App.tsx:650, Activities.tsx:42).
  - Settings has three exits.
  - Store and Lifestyle drop the tab bar.
- **Landscape:** the tab bar is `display:none`, so there is no Race or Home control. Garage and Bests have no back control in view; you leave by tapping the active dock link again (App.tsx:993).

## Measurements (portrait 390x844; landscape in table.md)

Taps are counted from Home. Ctl = controls visible at once. Len = scroll length of the main scroller, in screen heights.

| screen | taps | min px | <12/<14 | sizes/wts/colours | words | blocks | ctl | <44 | len | back (position) |
|---|---|---|---|---|---|---|---|---|---|---|
| home free | 0 | 10 | 8/10 | 13/6/9 | 101 | 28 | 17 | 0 | 1 | Race tab |
| home pursuit | 1 | 10 | 7/9 | 12/6/8 | 115 | 25 | 15 | 0 | 1 | – |
| "…" menu | 1 | 9 | 5/17 | 8/3/5 | 96 | 20 | 17 | 0 | 1 | none |
| settings graphics | 1 | 12 | 0/7 | 7/4/4 | 74 | 15 | 12 | 0 | 1 | ‹ (4,8), ✕ (344,8), DONE (122,780) |
| settings HUD | 2 | 12 | 0/6 | 6/4/3 | 70 | 16 | 13 | 0 | 1 | same |
| settings world | 2 | 12 | 0/5 | 6/4/3 | 49 | 18 | 16 | 0 | 1 | same |
| settings driving | 2 | 12 | 0/15 | 6/4/4 | 75 | 16 | 10 | 1 | 1 | same |
| settings sound | 2 | 12 | 0/15 | 6/4/4 | 49 | 18 | 11 | 5 | 1 | same |
| settings testing | 2 | 12.5 | 0/3 | 5/4/4 | 53 | 6 | 6 | 0 | 1 | same |
| garage vehicles | 1 | 10 | 6/8 | 14/6/7 | 48 | 30 | 11 | 4 | 1.3 | tab bar only |
| garage paint | 2 | 8.5 | 8/21 | 10/5/8 | 59 | 27 | 17 | 2 | 1.6 | DONE at end of scroll |
| ultra collection | 3 | 10 | 4/8 | 9/5/11 | 44 | 17 | 11 | 0 | 1 | ‹ Paint & Wheels (17,98) |
| bests | 1 | 10 | 5/10 | 8/5/7 | 53 | 23 | 8 | 2 | 1 | DONE (53,439) |
| character | 1 | 10 | 14/26 | 8/5/5 | 79 | 19 | 14 | 0 | 2.0 | ‹ Menu (10,66) |
| character, scrolled | 1 | 10 | 19/30 | 7/4/6 | 127 | 22 | 13 | 0 | 2.0 | BACK (246,694) |
| wardrobe | 2 | 10 | 5/18 | 8/5/10 | 37 | 28 | 22 | 0 | 1 | ‹ Menu, Cancel |
| profile | 2 | 10 | 6/22 | 8/4/6 | 60 | 23 | 22 | 0 | 2.5 | ‹ Menu |
| messages | 3 | 10 | 4/17 | 10/4/6 | 84 | 22 | 24 | 0 | 1 | ‹ Menu, DONE |
| club | 3 | 10 | 2/17 | 9/4/7 | 50 | 20 | 22 | 0 | 2.2 | ‹ Menu |
| showcase | 3 | 10 | 3/6 | 10/5/5 | 46 | 24 | 12 | 0 | 1 | ‹ Menu, Back to profile |
| goals | 2 | 10 | 3/26 | 8/5/6 | 162 | 21 | 7 | 0 | 2.5 | ‹ Menu |
| world map | 2 | 11 | 12/18 | 4/3/4 | 28 | 24 | 12 | 6 | 3.4 | BACK (14,784) |
| lifestyle | 2 | 12 | 0/35 | 5/4/3 | 116 | 17 | 5 | 4 | 3.2 | DONE (20,800) |
| activities | 2 | 10 | 6/41 | 10/5/4 | 98 | 35 | 13 | 0 | 1.3 | ‹ Menu |
| feedback | 2 | 10 | 1/3 | 7/5/4 | 44 | 10 | 10 | 0 | 1.5 | ‹ Menu, BACK |
| start on | 1 | 10 | 1/13 | 8/5/5 | 79 | 35 | 18 | 0 | 2.5 | ‹ Menu |
| start exit | 2 | 10 | 1/33 | 6/4/4 | 123 | 31 | 19 | 0 | 4.5 | ‹ Menu |
| store | 2 | 11.5 | 1/3 | 7/5/7 | 180 | 10 | 3 | 0 | 3.7 | DONE (20,800), sticky |
| store item | 2 | 9.5 | 4/7 | 10/5/10 | 185 | 15 | 3 | 0 | 3.7 | same |
| rewards tonight | 3 | 11 | 7/16 | 8/3/9 | 125 | 26 | 9 | 0 | 1.5 | ‹ Store (19,30) 54x44 |
| rewards projects | 4 | 11 | 13/24 | 9/4/12 | 93 | 26 | 13 | 0 | 2.0 | same |
| rewards cases | 4 | 11 | 11/33 | 8/4/15 | 168 | 32 | 7 | 0 | 3.9 | same |
| rewards pass | 4 | 11 | 13/22 | 8/4/10 | 119 | 30 | 14 | 0 | 4.9 | same |
| rewards pass, scrolled | 4 | 11 | 30/39 | 6/2/7 | 116 | 45 | 21 | 0 | 4.9 | same |
| rewards wallet | 4 | 11 | 4/16 | 11/8/15 | 101 | 24 | 10 | 0 | 3.6 | same |
| rewards item | 5 | 11 | 3/12 | 7/4/11 | 32 | 15 | 10 | 0 | 1 | ‹ Cases, Back to Cases |
| radial | 2 | 11 | 9/11 | 6/2/3 | 15 | 13 | 11 | 0 | 1 | none |
| pause | 2 | 10 | 5/10 | 8/5/6 | 27 | 14 | 7 | 0 | 1 | Resume |
| pause map | 3 | 11 | 8/12 | 4/3/4 | 28 | 20 | 12 | 4 | 5.9 | BACK |
| result | 3 | 10 | 8/11 | 12/5/7 | 70 | 25 | 5 | 0 | 1.3 | Main menu |

- **Horizontal scroll:** no page-level horizontal scroll on any screen. The only horizontal scrollers are the car strip and carousels.
- **Contrast below 4.5:1, normal-size text only:**
  - Settings sound, "Plays while you drive", 12.5 px: 2.83:1.
  - Lifestyle, the locked "Buy · 22,000", 12 px: 1.74:1.
  - Character, the disabled "Jordy is driving", 14 px: 1.54:1.

## Ten worst problems, ranked

1. **Landscape home hides the main action.** START RUN is at y=448 in a 390 px viewport, entirely below the fold (scroll length 1.4). There is no tab bar either (`.mp-tabs` is `display:none`).
2. **Landscape Settings: the pinned footer covers the section rail.** FEEDBACK (40,314, 94x44) sits on the "Driving" and "Sound" tabs, so a tap at their centres lands on FEEDBACK. "Testing" starts at y=390, off-screen. DONE (584,310) covers the World section's "Changing" control.
3. **Store is a wall of text.** Portrait: 180 words and 10 text blocks in view, but only 3 controls; 3.7 screens long (6.9 in landscape). The first Buy is at y=1999.
4. **The store's sticky DONE overlaps content and the home bar.** It is at (20,800), 46 px tall, so its bottom is at 846 in an 844 px window. It overlaps the Founders text (store-item, and store at 844x390).
5. **Most of the menu sits behind "…".** Nine destinations live there. The Store entry alone carries a 40-word paragraph, and the "…" menu has 17 of its 96 text nodes under 14 px.
6. **Small text across Rewards.** Rewards Pass, scrolled: 30 text nodes under 12 px and 39 under 14 px. Every tab's minimum is 11 px, and Wallet uses 11 sizes, 8 weights and 15 colours.
7. **The type scale is not a scale.**
   - Home: 13 font sizes, 6 weights and 9 colours on one screen.
   - Garage vehicles: 14 sizes, 6 weights and 7 colours.
   - The smallest text anywhere is 8.5 px (the Founders finish labels in Paint & Wheels).
   - Character has 26 nodes under 14 px.
8. **Back controls are in a different place on every screen.** They include:
   - "‹ Menu" top-left at (10,66)
   - "‹ Store" at (19,30), as 11 px text
   - a full-width BACK at the bottom (map)
   - a DONE at the bottom-left (store and lifestyle)
   - DONE only at the end of the scroll (garage)
   - three exits in Settings

   Activities goes back to Start on regardless of where you came from.
9. **Tap targets under 44 px.**
   - The garage and Bests segment tabs are 38 to 40 px tall.
   - Previous and next car are 58x42.
   - The map's freeway rows are 362x40 (6 on screen).
   - The Lifestyle buttons are 38 px tall (4 on screen).
   - The volume sliders are 30 px tall (5 in Sound).
10. **Long scrolls and dense lists.**
    - Start exit: 123 words, 31 blocks, 4.5 screens.
    - Pause map: 5.9 screens (7.5 in landscape).
    - Character in landscape: 6.1 screens, with 47 words in view.
    - Goals: 162 words in one view.
    - Garage vehicles in landscape shows 10 words and 3.5 screens of scroll, mostly the 3D stage.

On the user's question about the Skip button: in the Ultra collection, Skip calls `game.skipStudy()` (src/ultra/CollectionStage.tsx:50, Game.ts:1714). It jumps the stage's camera animation to its end. Nothing on screen says so.
Note (2026-12-21): the 89 single screens named here (NN-screen-WxH.jpg) were not copied into the repo; the twelve contact sheets hold all of them. The audit was run on the build of ~2:05 PM PT (v91 code plus the menu car pictures fix), headless Chromium on SwiftShader.
