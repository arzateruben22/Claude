# Tray and Tongs

La Vitrina, a made-up self-serve panadería in Santa Ana, California. The page is the case: every piece that is left is on its shelf, and a tap takes it. Every name, price, hour, address and count is a sample, and every page says so.

**Run it.** Serve the `sites/` folder and open `tray-and-tongs/`. The demo opens at the hour it is; `?demoTime=14:14` is a good one to look at.

**The one idea.** A piece you take leaves a gap on its shelf and lands on your tray. The count, the gap and the total always agree. Nothing on the page is a picture of bread that isn't there.

**Files.** `shop.js` holds every fact. `index.html` reads as a finished page with JavaScript off. `app.js` draws it from the count and the tray. `pan.js` draws the bread once, with the graphics chip, and hands back one sheet; the flat drawings in `index.html` stand in until then, and for good where there is no chip.

**Change things.** Prices, hours, kinds, baking times and box rules: `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/tray-and-tongs` compares them). A new kind needs a drawing in `pan.js` and a flat one among the symbols in `index.html`; `drawing` in `shop.js` is its number. The look: the top of `style.css`.

**Look at the rare states.** `?demoTime=21:00` closed, `?demoTime=19:10` the last hour, and `?show=` with `empty`, `full`, `counting`, `offline`, `again` or `problem`. They work in the demo only.

**Tap counts.** What is left and what it costs: 0. When the next conchas come out: 0. One concha and the payment step: 3, and a name and an email. Six bolillos: 1. A box for another morning: 4 with the tick, and a name and an email. Address, hours and directions: 1, then 1. The same again on a phone that remembers it: 2.

**Photos to take when there is a shop.** The page leaves no room for one until then, and the bread stays drawn. The case at 7 in the morning from the front, all shelves full (3:2). A hand with tongs over the conchas (4:5). The storefront from across the street in daylight (3:2). A packed pink box, open, from above (4:3).

**A real shop has to say:** how it counts what is left and how often, what is taxed, whether the last hour really is 30 percent off, how many boxes it can pack in a morning, and what is in each kind for people with allergies.

The idea of a thing that leaves its place and can go back came from the 21st.dev prompt `product-rail-gallery`; none of its code is here.

Type: Sansita and Asap, SIL Open Font License, in `fonts/`.
