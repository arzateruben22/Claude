# Timetable: Layover Barbers

A made-up four-chair barbershop across from a commuter rail station. Everything on it is sample data, and every page says so.

**What it is.** The day is a diagram to scale: one line for each barber, one step for 20 minutes. Tap a stop and that barber's
color runs up the line into the block, which then says when you sit down, when you are out and what it costs.

**Run it.** Serve the repo root with any static server and open `/sites/timetable/`. No build step. The owner's page asks for the
code in `shop.js` (`demoPin`).

**Files.** `shop.js` facts. `shared.js` times, the sheet, form fields, the card step, one visit on its line. `app.js` the first
screen and the lists. `sheets.js` booking, waiting list, five cuts, gift card. `account.html` and `account.js` every emailed link
and the client's page. `owner.html` the console. `style.css` the look. `fonts/` Special Gothic (SIL OFL), Latin.

**Change things.** Prices, minutes, hours, people, their colors, the terms and the photos are all in `shop.js`. The same names,
prices and hours stand in `index.html` for visitors without JavaScript: change both, then run `core/tools/check-static.mjs`.
Going live is the `live` block in `shop.js` (see `core/README.md`); nothing else on the site changes.

**Look at a state** (demo only). `?demoTime=2026-12-22T16:24` sets the demo's clock on every page, `?demoTime=now` puts it back.
`?outcomes` lets the card step fail. `?show=full`, `checking`, `offline`, `broken` or `gone` shows the first screen in that state.

**Taps.** Next time and its price: 0. Booking form: 1. Card step: 2 and a name and email, booked: 3. Signed in with a saved card:
booked in 2. Prices: 1. From a price to the form: 2 more. Move: open the link, then 2. Cancel: open the link, then 2.

**Photos a real shop should take** (window light, a phone, no filters), and where they go in `shop.js` under `photos`:
each barber at their own chair, waist up, same distance, 3:4 (`people`); six finished cuts, one side and one neckline for each
barber, 4:5 (`cuts`); the shop from across the street, 16:9 (`front`). Without them nothing is drawn in their place.

**The shop supplies.** Name, people, prices, hours, terms, address and phone. All of these are samples now.
