# Menu navigation proposal: what lives where (OC Ultra)

This is a read-only design. I changed nothing in the repo. Code facts come from `src/ui/App.tsx`, `src/ui/styles.css`, `src/ultra/Rewards.tsx`, `src/ultra/CollectionStage.tsx`, `src/ui/Store.tsx`, `src/ui/WorldMap.tsx` and `tests/*.mjs`.

## Principles
1. **Every destination is at most three levels deep:** tab, then screen, then item.
2. **One way to get to each thing.** A second shortcut is allowed only on Race, where it shows a live number (for example the best-score card).
3. **One way back.**
   - Pushed screens: a "‹ Parent name" control, always top-left in a sticky 48 px header.
   - Modal sheets (Settings, Wardrobe edit, Store checkout): "Done" top-right.
   - No bottom-of-scroll exits.
4. **One filled (primary) button per screen.** Everything else is outline or text.
5. **Show less at once.** Fine print, long explanations and secondary options sit behind a "More about this" disclosure or an info button.
6. **The same tabs in both orientations.** Upright they are a bottom bar. Sideways they move into the top bar, where the dock's `.mp-link` buttons already sit (App.tsx:992-1011).

## The design
**Five tabs.** Today there are three: Race, Garage, Bests (App.tsx:1028-1032).

| Tab | Root | Inside it (level 2) |
|---|---|---|
| **Race** | Home: route chip, car strip, mode cards, Offline/Online, START, best-score card, Founders' Road card | Start on → exit list; Activities; Bests (from the best-score card) |
| **Garage** | Segments: Cars · Paint & Wheels · Collection | Ultra collection (level 3 from Paint & Wheels today; it becomes a segment) |
| **Driver** | Character portrait and name; Wardrobe as the primary button | Character picker, Wardrobe, Goals & passport, Showcase |
| **Rewards** | Segments: Tonight · Projects · Cases · Pass · Store | Item detail; checkout. Wallet opens from the gem-balance chip in the header. |
| **More** | The existing `.mp-more` list, now a full sheet | Profile (Messages, Club), World Map, Lifestyle, Feedback, Loop Lab |

The **gear** (Settings) and the **portrait** stay in the top bar. The portrait opens the Driver tab instead of the picker. The "…" button stops being a dropdown: on a phone it becomes the More tab. Sideways, it is the More link in the dock.

**What moves out of "…"**
- **Store** goes to Rewards. Store and Rewards are inverted: today Rewards is entered from the Store (Store.tsx:127).
- **Character** and **Goals** go to Driver.
- **Activities** goes to Race. App.tsx:870 shows it only in Free Drive; that rule stays.

**What merges**
- Goals: three routes become one (Driver). The Founders' Road card on Race stays, as the live-number shortcut.
- Character: three routes become one (Driver). The portrait is just the button for that tab.
- Store: three routes become one (Rewards). The pause tile stays, because in a drive it is the only way.
- Map: four routes become two (More, and Pause or the radial menu in a drive). Lifestyle's "On the map" opens the same map screen and returns to Lifestyle.

**Plain renames**
- "Bests" becomes "Best scores".
- "Lifestyle" becomes "Homes", which matches `Homes.tsx`. The accessible name "Lifestyle" stays on the button for the tests; only the visible label changes.
- "Paint & Wheels" stays.
- "Skip" in the collection becomes "Skip animation". It calls `game.skipStudy()` (CollectionStage.tsx:50), which jumps the camera animation to its end.
- "Back to starts" becomes "‹ Start on" when you came from Start on, and "‹ Race" when you came from Race.

**Back targets**
- Back follows a real stack: each screen records where it came from. This fixes Activities.tsx:42, App.tsx:650 and the Wardrobe route at App.tsx:336.
- Re-tapping the active tab pops to that tab's root.
- Sideways, there are tabs to leave by. Today Garage and Best scores can only be left by re-tapping their dock link (App.tsx:993).

## Numbers
- **Text sizes:** five only.
  - 12 px: legal and attribution text only, mono.
  - 14 px: body and labels.
  - 16 px: row titles.
  - 20 px: section heads.
  - 32/44 px: display.
- **Weights and colours:**
  - Three weights: 500, 600, 800 italic display.
  - Three text colours: ink, dim (at least 4.5:1 on the glass) and the accent. Red is for Pursuit only.
- **Bars and taps:**
  - Header: 48 px.
  - Tab bar: 64 px plus the bottom safe area; labels 11 px with an icon over them, 78 px wide each at 390.
  - Every tap target at least 44x44 px. Segment tabs 44 px tall, and the sliders get a 44 px hit area.
- **Budgets for each first view:**
  - At most 60 words.
  - At most 8 controls.
  - One primary button.
  - At most 2 screen heights of scroll.
  - Lists show 6 rows, then "Show all (n)".
- **Sideways (844x390):**
  - START is pinned in the right column, bottom-right, above the safe area. It must never be below the fold.
  - The Settings section rail scrolls on its own, and its footer moves into the header.

## Screen by screen
- **Home (Free Drive, Pursuit):** Keep.
  - Fold the credits paragraph (App.tsx:856) behind an "About the map" disclosure. Its text and the ODbL credit stay in the page.
  - Sideways, START moves to the right column.
- **"…" menu:** Becomes the More tab or sheet.
  - Each row is one line: an icon, a label and a 14 px subline.
  - The 40-word Store paragraph leaves More with the Store. The Store opens with that line in its own header, folded.
- **Settings:** Keep the sections.
  - Remove the ‹ control. ✕ and Done merge into one "Done" top-right.
  - Feedback moves to More.
  - Sideways: the section rail sits on the left and scrolls, nothing is pinned over it, and "Testing" is reachable.
- **Garage:**
  - Three 44 px segments.
  - Previous and next car grow to 48 px.
  - Bottom DONE removed.
  - The finish labels go from 8.5 px to 12 px.
- **Ultra collection:** Move it to a Garage segment, then remove its own "‹ Paint & Wheels" bar.
- **Best scores:** Move it under Race, reached from the best-score card, with "‹ Race".
- **Character and Wardrobe:** Move both to Driver.
  - Wardrobe edit is modal: Cancel top-left, Done top-right.
  - The disabled "Jordy is driving" text is raised to the dim colour, so it reads at 4.5:1 or better.
- **Profile, Messages, Club, Showcase:** Under More. Profile keeps its three segments. Showcase is pushed and returns with "‹ Profile".
- **Goals:** Move to Driver. Each goal is one row; its explanation sits behind its row.
- **World Map:**
  - Becomes a pushed screen with "‹ More". The bottom BACK is removed.
  - Freeway rows go to 48 px, the first 6 shown and the rest behind "Show all".
- **Homes (Lifestyle):** "‹ More". Buttons 44 px. The locked price meets 4.5:1.
- **Activities:** Under Race, with a real back target.
- **Start on and exit list:** Group by freeway, collapsed, so the page is about 1.5 screens instead of 4.5.
- **Store:** Becomes a Rewards segment.
  - One card per item: name, price and one Buy.
  - Its description sits behind "Details".
  - The sticky bar is removed, so nothing covers the home bar.
- **Rewards tabs:**
  - Header: "‹" only on item and review screens; the gem chip opens Wallet.
  - Nothing under 12 px, and the 12 px size is for odds and legal text only.
- **Pause:** Keep. Resume is the primary button. The Map, Store and Settings tiles keep their order.
- **Radial menu and Result:** Keep. Result's "Main menu" goes to Race.

## What must not change
- **Accessible names and selectors the tests use:**
  - Accessible names: "More", "Settings", "Profile", "Lifestyle", "Done".
  - The `.mp-more` list and its items `.cast-pick-btn`, `.store-open` and `[data-goals]`.
  - `[data-activities]`, `.club-tab`, `.mp-link` and `.mp-tabs`.
  - `.btn.go`, `.mp-pb`, `[data-ultra-back]` and `.venue-prompt`.
  - The `.getout` and `.driveon` buttons.
  - Where these are used: `tests/regression.mjs` (131-162, 2505, 6051-6161, 8185, 9954), `tests/app-build.mjs`, `tests/safe-area-tour.mjs`, `tests/showcase.mjs`, `tests/social.mjs` and the `tests/club-*.mjs` files.
  - Keep `.mp-more` as the More sheet's element. Move the items into it; do not rename them.
- **Required disclosures:**
  - The Store's "Test mode" notes (Store.tsx:129-152, `TEST_TAG` at 170).
  - The case odds, the guarantee counters, the real-money cost and the most it can take to reach the next guarantee. These appear before every case purchase and open, and are never folded away.
  - The 13+ and parent-or-guardian line.
  - The Tempesta's case-4 guarantee text.
- **Attributions:**
  - The map's ODbL line (WorldMap.tsx:253).
  - The home credits. They may be folded, but must stay in the page and readable without JS.
- **Copy rules:** "Optional" on the Store; honest Online text with no multiplayer claim; reduced motion still hides Skip.

## Build order
1. A navigation stack and back-target helper (`setPanel` with a `from`), plus the shared sticky header component.
2. The five-tab bar upright, and the same set in the sideways dock. START pinned sideways.
3. Move the More items into the sheet, keeping their selectors.
4. Garage segments, with Collection as a segment.
5. The Driver tab: Character, Wardrobe, Goals.
6. Rewards with Store as a segment. Wallet in the header.
7. The type and colour tokens in `styles.css`. The 44 px pass.
8. Disclosures: credits, the Store item text, the Start on groups, Goals.
9. Re-run the menu audit at 390x844 and 844x390 and compare it with `table.md`.

## Risks
- The Bests tab disappears. The 9 "Bests" references in `regression.mjs` and `.mp-link` Bests need checking. Mitigation: keep the dock link sideways and an `aria-label` that starts "Best scores".
- Turning Store and Rewards inside out touches `returnToRewards()` (App.tsx:338) and the Rewards `initial` prop (Store.tsx:120).
- The other agent's branch also restyles Rewards, the Hypercar card, Skip and the Garage and Wardrobe navigation. The final pass must apply this system's tokens and header to its work, not a third style.
- Safe areas can't be measured headless. The tab bar and the pinned START sideways need a check on a real iPhone.
- Five tabs at 390 leave 78 px each. With the 11 px labels, "Rewards" is the longest and fits only without extra letter-spacing.
- None of this changes the drive, so there are no loading-screen risks. The Pause tiles stay in place.
