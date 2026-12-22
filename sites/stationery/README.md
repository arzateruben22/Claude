# Stationery: Marchbank

A made-up day spa in Claremont, California. Everything on it is sample data, and every page says so.

**What it is.** The page opens on a gift card you write on: who it is for, the words, what it is worth, your name or your own
signature. The four treatment rooms are papered, and each envelope is lined with one of the four papers. `gift.html` is the page
the card's owner gets: the envelope opens, the card comes up, the signature is written again at the speed it was signed.

**Run it.** Serve the repo root with any static server and open `/sites/stationery/`. No build step.

**Files.** `shop.js` facts. `app.js` the card, the amounts, the price list. `visit.js` using a code and booking. `checkout.js`
what the two last buttons do. `sign.js` the signature. `fold.js` the envelope. `gift.html`, `gift.js`, `sheet.js` and `print.css`
the card once it is given, on the screen and on one sheet of letter paper. `style.css` the look; the four papers are at its top.

**Change things.** Prices, hours, rooms, gift amounts and terms are in `shop.js`. The same prices and hours stand in `index.html`
for visitors without JavaScript: change both, then run `check-static.mjs`.

**Look at a state** (demo only). `index.html?show=` with `written`, `long`, `signed`, `treatment`, `where`, `later`, `pay`,
`declined`, `sent`, `sent-later`, `printed`, `offline`, `code-found`, `code-unknown`, `code-empty`, `code-tries`, `full`, `taken`
or `booked`. `gift.html?show=` with `card`, `signed`, `long`, `treatment`, `used`, `open`, `bought`, `bought-later`, `print`,
`lost`, `none` or `server`. They show how it looks and change nothing.

**Taps.** A priced gift: write two names, then 2 taps to the payment step. A visit: "Book" on a price, a day, a time.

**Missing.** Photos: the shot list is in `shop.js`, and a room without one shows its paper. For a real spa: its name, treatments,
prices, hours, terms, address, phone, and four patterns drawn from something it owns.

**Component.** The signature that writes itself started from the saved prompt `neon-script-partners`.
