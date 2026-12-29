# The Garage: the decided design (main chat, Dec 27, 2026, 3:30 PM PT)

Three designers worked apart; **B, "Foil and Engraving" (collector's cards), is the base**, with three things from C. Everything B's mock-ups show
is wanted unless this page says otherwise. Mock-ups: `B/*.html` and the same names as `.jpg` (393 x 739 at 3x), its CSS in `B/css.mjs` (lift it),
its pictures in `B/assets/`; from C: `C/1-founder.html` + `C/build.mjs` (the speed dial's exact SVG) and `C/assets/fire-ring.webp`.
Look at, at full size: B/1-founder, B/1-founder-middle, B/1-founder-scrolled, B/2a, B/2b, B/2c, B/3-paint, B/3-paint-tray, B/3-paint-wheels, B/4-system,
C/1-founder-520 (the dial).

## The one idea
Every car and every colour is the same card on one of four stocks. **Rarity shows three ways at once:** the frame's metal (graphite, blue, violet,
shifting mint-ice-lilac), the slashes engraved in the frame (groups of 1, 2, 3, 4, as on the game's own badge), and a badge plate cut into the top right
corner with the badge and its word. **Foil means yours:** a card you don't own has the same frame, engraved only, on dark stock. No grey veil over a car.

## Cars, top to bottom (393 wide)
1. Header: "Garage", a thin rule, "Owner mode / test build" in two 12 px lines (private build only). Once the card's name has scrolled away: badge, car
   name, and "Driving it" / "On your Tempesta" / "Not yours yet". A 160 ms cross-fade.
2. Cars | Paint & Wheels.
3. The rail: one mini card a car, all on one row, frames in the rarity metals, a cyan tick on the one you drive, the shown one larger. Tap jumps, swipe on
   the card still works, arrow keys and `role=tablist` too. Order: `garageCars`, with each Ultra body right after its donor car (OC Vespera after the
   Tempesta). It must hold more cars later (scrolls sideways past seven).
4. The card: the live car in its window; name (30 px) and what it is under it; the badge plate; one pill on the picture (Replay reveal / Open doors / Close).
5. **Founder Edition:** the wheel emblem and the brushed plate "No. 0000 · TEST" across the metal rule (the hero). Then a small line "Unleashed, in Free
   Drive" over the four big figures (hp, 0-60 s, top mph, kg). Then "Driving it" (or Drive) with Paint & Wheels.
   Then **"Only on this car"**, whose top must peek above the tab bar at 393 x 739, so that a thumb wants to scroll:
   a. **C's speed dial, burning past 150** to the needle at 402, "Past 150 mph it runs on fire", "Hotter the faster you go", and the real flames switch
      beside it (the same setting as Settings, Graphics; 44 px to touch; switched off, the rim is plain ice blue). It replaces B's three fire pictures.
   b. Free Drive "Unleashed: all-wheel drive, fan downforce" | Pursuit "Race tune: at the Tempesta's level".
   c. Founder Ice lights: B's cut picture with Play (the existing wake on the live car, page scrolled so that it is seen), "They wake in a sweep when you
      choose it and on the start line". "On this car only" for Founder Ice and Glacier Silver.
   d. B's four tiles: 1 of 1 emblem · Your number · Glacier Silver · 333 "ever made". Every fact of today's page stays, in these words or fewer.
6. **OC Vespera,** in the same rotation. Not owned: what it is, "Drives like the Tempesta", the figures, "Collect both to unlock it" with its two small cards
   (each opens its own Rewards item; each says Yours or To collect), one filled button to Rewards; without a Tempesta it says "Needs the Tempesta" and how
   that comes. Owned: "Your Tempesta wears" with two pictures (its own body / OC Vespera) = Equip and Remove in one place; "You're driving the ..." and Drive.
   Doors: the pill, and the picture lower down with "Butterfly doors. Looks only: it drives like the Tempesta".
7. Every other car: the same card with its own facts (today's texts), Common to Epic. A locked car says how it opens (miles, After Hours Cases, its pack).
8. The character row and the footer line stay.

One filled button a screen. Figures come from the game's `figures()`, never typed in.

## Paint & Wheels
- The chosen colour's own card on top with the live car: name, "on the <car>", badge plate, "Trying it on" / "On your car", and the row below: "Not yours yet",
  how to get it **complete** (for Aurora: "1,500 gems, 500 Style Credits or After Hours Cases", read from the catalog, never typed) and one button.
- The tray: **every colour in one place**, five across, painted bodywork chips (one hex colour through two small shared shade pictures: no picture per
  colour), rarity frame and badge, lock when not yours, tick when worn, cyan ring when on the stage. Filter: All · Mine · Collection with counts.
  The Founders Collection's caliper slash is explained in one line under the tray when that filter is on or one of them is on the stage.
- Fix B's weak spot: on arrival all three rows are seen (shrink the car's card a little, or tighten the tray), and once you scroll it stays small.
- Wheels under it, as in B/3-paint-wheels, with the existing wheel pictures or icons.
- Trying never writes to the save; leaving, another car or Drive puts the worn colour back.

## The badge rule (one table in code, one line each in the guide; no word about odds anywhere)
A case item carries exactly the tier of the cases' table. Everything else: **Common** comes with the car or opens early as you drive · **Rare** earned: with cash,
at a venue, or by 300 miles · **Epic** packs, collections, Founders' Road · **Ultra** numbered, or made from Ultra items. So: Founder Edition and Glacier Silver
Ultra, the standard OC Hypercar and the Rovente Epic, Vela E Rare, Folata and Rossini GT by the miles rule. Tap any badge plate: "What the badges mean" (B/4-system).

**Changed by the owner, Dec 28, 2026, 4:51 PM PT** ("let's display these in order of rarity and make rovente ultra and the vespera epic instead"): the Rovente
is Ultra and the OC Vespera is Epic; the guide's lines are now Epic "collections, pack colours, Founders' Road, and Epic case items" and Ultra "numbered, a
pack's car, or an Ultra case item". The rail and the cards go by rarity, the rarest last; within a rank the order above (by speed, a body after its car).

## Routes
The "Ultra collection" button and its page go; nothing on it may be lost. Rewards' "see it on your car", the case reveal and the Store land on the right card or
colour, and Back returns where you came from. Every old route is checked by a test.

## Words
The footer's "nothing here costs real money" is no longer true once a colour shows a gem price: drop that part; keep cash, miles, "cars open by miles (the
Tempesta from After Hours Cases), cash buys looks". Numbers and prices from the game's data. Plain words, sentence case, nothing under 12 px, 4.5:1.

## Motion (transform and opacity only; none with reduced motion)
Swipe: the cards follow the finger with the present snap, a thin sheen crosses the frame with the swipe and rests with it. Becoming yours: the foil runs down
from the badge plate, one sheen, 600 ms, once. The dial's needle runs up once (about 700 ms) when it comes into view and the fire fades in as it passes 150.
Off-screen parts hold still. One live car, as now; neighbours show only their frame's edge.

## Limits
New pictures in the build: 250 KB together at most (the fire ring 70 KB, two shade pictures, the lights picture, the tiles: crops drawn from the live stage or
small WebP). The foil and engraving are CSS. Test hooks and ids that tests use stay. 375, 430, sideways and desktop: window left, facts right in the same frame.
Leave out: drop shadows on everything, more gradients than the foil and the one filled button, any bar that looks closed.
