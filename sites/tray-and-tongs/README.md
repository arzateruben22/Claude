# Tray and Tongs

La Vitrina, a made-up self-serve panadería in Santa Ana, California. The page is the case: every piece that is left is on its shelf, and a tap takes it. Every name, price, hour, address and count is a sample, and every page says so.

**Run it.** Serve the `sites/` folder and open `tray-and-tongs/`. The demo opens at the hour it is; `?demoTime=14:14` is a good one to look at.

**The one idea.** A piece you take leaves a gap on its shelf and lands on your tray. The count, the gap and the total always agree: 14 left is 14 conchas in the pan. Pay, and the tray becomes a paper bag with your name on it. The one exception is a page with JavaScript off, where each pan shows three and the words say to call.

**Files.** `shop.js` holds every fact. `index.html` reads as a finished page with JavaScript off. `app.js` draws it from the count and the tray, and takes the order or the box through its payment. `account.html` with `account.js` is the page behind every emailed link: a box, a gift card, a pay link, the client's own orders, and buying a gift card at `account.html#gift`. An order's own link opens `index.html`. `bag.js` is what the two pages share. `steps.css` dresses the shared payment, booking and account parts. `img/pan/` has one sheet of four pieces for each kind of bread, `img/` the pan, tray, tongs, box, cake and bag, and `piping.js` the letters for the words on a cake. All of them are 3D models of our own; `tools/README.md` says how to make them again. `owner.html` opens the owner's console.

**Change things.** Prices, hours, kinds, baking times and box rules: `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/tray-and-tongs` compares them). A new kind needs a model in `tools/pan.py`, its sheet in `img/pan/` and a line among the `.k` rules in `style.css`; `drawing` in `shop.js` is its number. The words of the payment and order steps: `bag.js` and `account.js`. The look: the top of `style.css`.

**Look at the rare states.** `?demoTime=21:00` closed, `?demoTime=19:10` the last hour, and `?show=` with `empty`, `full`, `counting`, `offline`, `again` or `problem`. They work in the demo only.

**Look at the payment.** Add `?outcomes` to try a declined card or a bank that asks for approval. The demo codes are `PAN10`, 10 percent off once from $10, and any gift card bought in the demo. The demo keeps everything on the device, and a new `?demoTime` starts it over.

**Tap counts.** What is left and what it costs: 0. When the next conchas come out: 0. One concha and the payment step: 3, and a name and an email. Six bolillos: 1. A box for another morning: 4 with the tick, and a name and an email. Address, hours and directions: 1, then 1. The same again on a phone that remembers it: 2.

**Photos to take when there is a shop.** The page leaves no room for one until then, and the bread stays modelled. Put them in `img/`: the case under the heading of `index.html`, the storefront next to the address, the box above "A box for another morning", the tongs next to the gift cards. The case at 7 in the morning from the front, all shelves full (3:2). A hand with tongs over the conchas (4:5). The storefront from across the street in daylight (3:2). A packed pink box, open, from above (4:3).

**A real shop has to say:** the bank account and card service it is paid through, how it counts what is left and how often, what is taxed, whether the last hour really is 30 percent off, how many boxes it can pack in a morning, and what is in each kind for people with allergies.

The idea of a thing that leaves its place and can go back came from the 21st.dev prompt `product-rail-gallery`; none of its code is here.

Type: Sansita and Asap, SIL Open Font License, in `fonts/`. The piped letters come from EMS Allure, same licence, `fonts/ems-allure-OFL.txt`.
