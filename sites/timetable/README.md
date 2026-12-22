# Timetable: Layover Barbers

A made-up four-chair barbershop across from a commuter rail station. Everything on it is sample data, and every page says so.

**What it is.** The day is a diagram to scale: one line for each barber, one step for 20 minutes. Tap a stop and that barber's
color runs up the line into the block, which then says when you sit down, when you are out and what it costs.

**Run it.** Serve the repo root with any static server and open `/sites/timetable/`. No build step.

**Files.** `shop.js` facts. `app.js` the first screen, the diagram and the lists. `sheets.js` what opens over the page.
`style.css` the look. `fonts/` Special Gothic (SIL OFL), Latin, widths 75 to 100.

**Change things.** Prices, minutes, hours, people, their colors and the terms are all in `shop.js`. The same names, prices and
hours stand in `index.html` for visitors without JavaScript: change both, then run `check-static.mjs`.

**Look at a state** (demo only): `?at=2026-12-22T16:24` starts the shop's clock there. `?show=full`, `checking`, `offline`, `broken`
or `gone` shows the first screen in that state.

**Taps.** First chair to the booking form: 1. Another time: 2. Prices: 1. From a price to the form: 2 more. Your usual: 2.

**Missing.** `account.html` and `owner.html`, and the payment step: `startBooking`, `startPack` and `startGift` in `sheets.js` wait for it.
 No photos: the shot list is in `shop.js`, and the Cuts section appears with the first one. For a real shop: its name,
people, prices, hours, terms, address and phone.

No component from the prompt library is used.
