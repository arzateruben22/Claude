# Ultra graphics as a paid add-on (2026-12-21)

## The owner's words

> Let's also charge ultra as an add on. Like only for that graphic mode

So one purchase unlocks one thing: the Ultra graphics mode. Retro Low stays free, and everything else about the game is the same in
both: cars, modes, streets, venues, rewards, speed, handling and scores. It is looks only, never power.

## Decided by the session (the owner can change any of these)

- **Price: $9.99, once, yours for good** (set by the owner, 2026-12-21 ~8:37 PM PT: "9.99 for the price"). Keep it in one place.
- **The $24.99 OC Hypercar Founder Edition includes it free** (owner, 2026-12-21 ~8:38 PM PT: "yes ... that's a free add on"). The Founder
  purchase grants `graphics-ultra` too, on the server, the web and the iPhone app, for founders who already own the car as well. Its
  card and purchase screen say "Ultra graphics included". Refunding the Founder Edition takes Ultra away only if it was not also
  bought by itself. A founder never sees a price for Ultra. Someone who already bought Ultra is told, before paying for the Founder
  Edition, that it includes the Ultra they own and the price stays $24.99.
- Nothing else includes it: not the regular OC Hypercar, any pack, pass or club. Gems do not buy it.
- **Try it first:** one free 3-minute Ultra drive per device, in Free Drive, before anyone is asked to pay. At the end the picture
  returns to Retro Low without stopping the drive, and one quiet card offers the add-on. Never offered again as a pop-up.
- **Only offered to a phone that can run it.** Use the game's own device check and its record of a memory crash. If the phone is
  likely to struggle, say so before the price and do not show Buy until the free try has run without a step-down.
- Car pictures in the menu, garage and case reveals stay at full quality for everybody: they sell the game and are not the mode.
- Test builds (every build today, the owner's links included) stay unlocked, as now, so nobody loses Ultra while the store is in test
  mode. A test switch shows the locked state, and the test card can buy it.

## What to build

1. One product in the catalogue and the server's copy, granting the existing `graphics-ultra` entitlement
   (`src/store/entitlements.ts`), as a non-consumable for the iPhone app and a one-time item on the web. Bought, restored, refunded
   and signed out all behave like the shop's other one-time items. Offline keeps what the device already knows you own.
2. One gate. Every route to Ultra asks the same function: Settings, a saved setting, the graphics check, the page address, both
   walking pages, a cloud save, coming back after a crash. The internal `high` preset counts as Ultra. Locked means Retro Low, with
   the player's choice remembered so a purchase applies it at once.
3. The switch happens in place, with no loading screen, fade or restart of the drive.
4. Settings > Graphics shows Ultra with its lock and price; tapping it opens one sheet: a true Retro and Ultra comparison of the
   same spot (our own captures), what it is in one line, that it changes looks only, the free try, the price, Buy, Restore.
   13+, with a parent's or guardian's yes under 18, like every purchase.
5. True words everywhere. Find every place that says the graphics are free or shows Ultra pictures (shop, store page text, trailers'
   captions list, `PROJECT_OC_MONETIZATION.md`, App Store notes) and list those that need "Ultra graphics sold separately". Apple
   asks that screenshots and previews make clear what costs extra.

## Proof

- Node: each route to Ultra while locked ends on Retro Low; owned, refunded, signed out, offline, restored; the free try runs once
  and cannot be restarted by reloading, a new tab or changing the clock; the same-drive trace is identical in both modes.
- `npm run store:sync`, `npm run store:check`, the store, economy, modes and phone regression groups, `tests/transitions.mjs`.
- Pictures at 390x844 and 844x390: Settings locked and owned, the sheet, the end of the try, a phone that cannot run it.
- What the owner types into App Store Connect: product id, name, price tier, description, review note.
