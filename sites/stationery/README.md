# Stationery: Marchbank

A made-up day spa in Claremont, California. Everything on it is sample data, and every page says so.

- **What it is.** The page opens on a gift card you write on: who it is for, the words, what it is worth, your name or your own signature. The four treatment
rooms are papered, and each envelope is lined with one of the four papers.
- **Run it.** Serve the repo root with any static server and open `/sites/stationery/`. No build step. It runs as a demo on the visitor's own device.
`index.html?outcomes` adds "the card is declined" and "the bank asks" to the payment step. The owner's page is `owner.html`, PIN 2468. Going live is described
in `sites/core/README.md`; no page changes for it.
- **Files.** `shop.js` facts. `app.js` the card, the price list, the steps in the browser's history. `visit.js` using a code and booking. `checkout.js` everything
that asks for money. `gift.html`, `gift.js`, `sheet.js`, `print.css` the card once it is given, on the screen and on one sheet of letter paper. `account.html`,
`account.js`, `account.css` what the links in messages open: a visit, a place on the waiting list, a bill, signing in. `sign.js` the signature. `fold.js` the
envelope. `style.css` the look; the four papers are at its top.
- **Change things.** Prices, hours, rooms, gift amounts, terms and the owner page's colors are in `shop.js`. The same prices and hours stand in `index.html` for
visitors without JavaScript: change both, then run `check-static.mjs`.
- **Look at a state** (demo only). `index.html?show=` with `written`, `long`, `signed`, `treatment`, `where`, `later`, `pay`, `declined`, `sent`, `sent-later`,
`printed`, `offline`, `code-found`, `code-unknown`, `code-empty`, `code-tries`, `full`, `taken` or `booked`. `gift.html?show=` with `card`, `signed`, `long`,
`treatment`, `used`, `open`, `bought`, `bought-later`, `print`, `lost`, `none` or `server`.
- **Taps.** Price of a massage 1. Two facials side by side 1. From $150 to a treatment and its payment step 4. Directions 2. A gift: 2 and typing, then "Pay". A
card in the email to a visit it covers: 5 at most, with a name and an email.
- **Photos to take.** One of each room, 4:5, from the door with the lamp on: `photo` of the room in `shop.js`. A card being written at the desk, hands and pen,
3:2: `photos.desk`. The drawer of lined envelopes from above, 1:1: `photos.drawer`. The front door in daylight, 3:2: `photos.door`. Until there is one, a room
shows its paper and nothing stands empty.
- **Missing.** For a real spa: its name, treatments, prices, hours, terms, address, phone, and four patterns drawn from something it owns.
- **Component.** The signature that writes itself started from the saved prompt `neon-script-partners`.
