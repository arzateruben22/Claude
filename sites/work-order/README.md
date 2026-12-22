# Hilltop Detail Shop (style: Work Order)

A made-up drop-off detail shop in Signal Hill, California. The page is the shop's work order: tick the vehicle, tick the
service, and the price is typed at the bottom. Everything on it is sample, and every page says so.

**Run it.** From the repo root: `python3 -m http.server`, then open `/sites/work-order/`.

**Where things are**
- Prices, times, hours, address, terms, extras: `shop.js`. The plain page (`index.html`) repeats the names, prices and
  hours for visitors without JavaScript. Change both; `node sites/core/tools/check-static.mjs sites/work-order` compares them.
- The look: `style.css`. Colors and type are at the top.
- What the page does: `app.js`. `choice` is everything the customer has picked; `change()` is the one way to alter it.
- Rare states, to look at them: add `?look=full` to the address. The list is at the top of `looks.js`.
- Fonts: Sofia Sans, Sofia Sans Extra Condensed and Courier Prime, all under the Open Font License (`fonts/LICENSE.txt`).

**Taps.** Exact price of a service: 1 (tick the vehicle). Difference between two services: 0, full lists 1 each. Price sheet
to a ticked service: 1, back: 1. Hours and address: 1, directions: 1 more. Cold start to the terms: 6 plus typing.

**Before this could be a real shop's site**
- Its real name, address, phone, email, prices, times, hours, closed days and terms, confirmed by the owner.
- Whether its bookkeeper wants sales tax on this work. The sample charges none.
- A maps link (`mapsUrl`) and a privacy page (`privacyUrl`).
- Photographs. Until there are some, the Before and after section is not on the page. They go in `site.photos`.

**Photographs to take.** A phone is fine. Daylight, no filters, the same standing spot for before and after.
- A cloth seat before and after shampoo, same angle (4:3).
- A carpet footwell after extraction (4:3).
- Paint after an Exterior Detail, in sun, with a clear reflection (3:2).
- An engine bay before and after (4:3).
- One headlight before, one after (1:1).
- The counter with the work order pad on it (3:2).
- The two bay doors open, seen from the alley (16:9).
