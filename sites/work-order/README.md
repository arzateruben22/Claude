# Hilltop Detail Shop (style: Work Order)

A made-up drop-off detail shop in Signal Hill, California. The page is the shop's work order: tick the vehicle, tick the
service, and the price is typed at the bottom. All of it is sample, every page says so, and nothing is charged or sent.

**Run it.** From the repo root: `python3 -m http.server`, then open `/sites/work-order/`. The shop's side is `owner.html`, PIN 2468.
To look at rare states: `?outcomes` (declined card, bank approval), `?look=full` (list in `looks.js`), `?demoTime=2026-12-28T17:00` (another clock).

**Where things are**
- Prices, times, hours, address, terms, extras, gift amounts: `shop.js`. `index.html` repeats names, prices and hours for
  visitors without JavaScript. Change both; `node sites/core/tools/check-static.mjs sites/work-order` compares them.
- The look: `style.css`, colors and type at the top. `account.css` adds only what the account page needs.
- The form: `app.js`. `choice` is everything picked; `change()` is the one way to alter it. Shared helpers: `paper.js`.
- Deposit, card on file, confirmation, gift cards: `pay.js`. The pages behind every emailed link: `account.html`, `account.js`.
- Fonts: Sofia Sans, Sofia Sans Extra Condensed and Courier Prime, Open Font License (`fonts/LICENSE.txt`).

**Taps.** Exact price: 1. Two full lists side by side: 2. Price sheet to a ticked service: 1, back: 1. Hours and address: 1,
directions: 1 more. Empty page to a booked detail: 8 plus typing (6 to fill it in, the deposit button, the payment). Same again from the account: 1 to a filled form.

**Before this could be a real shop's site**, the owner supplies: name, address, phone, email, prices, times, hours, closed
days and terms; whether sales tax applies (the sample charges none); a maps link (`mapsUrl`) and privacy page (`privacyUrl`);
photographs for `site.photos` (until then there is no Before and after section). Then connect it as `core/README.md` describes.

**Photographs to take.** A phone is fine: daylight, no filters, the same standing spot for before and after.
A cloth seat and a carpet footwell before and after (4:3). Paint in sun after an Exterior Detail (3:2). An engine bay before
and after (4:3). One headlight before, one after (1:1). The counter with the order pad (3:2). Both bay doors open (16:9).
