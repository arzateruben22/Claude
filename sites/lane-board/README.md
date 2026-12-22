# Lane Board

Skylark Hand Car Wash: a made-up drive-up hand wash in Van Nuys with two pay lanes and a lane for people who have already paid. Prices, hours, address, phone and the live line are samples, and every page says so.

**Run it:** serve the repo root (`python3 -m http.server`) and open `/sites/lane-board/`. The core in `sites/core/` has to be next to it.

**The idea:** you order by number, and the greeter writes the number on your windshield. The first screen shows the line, the four prices and how soon each wash would be done. Tapping a number writes it on the glass.

| File | What it holds |
|---|---|
| `shop.js` | every price, time, hour, policy and sentence about a wash |
| `index.html` | the whole page, complete without JavaScript |
| `app.js` | the live line, the board, the monthly rows, the gift amounts |
| `glass.js` | the drawn windshield and the soap marker. `SkylarkGlass(host).write(3)` |
| `checkout.js` | the checkout sheet for a wash, a month, a book and a gift card |
| `style.css`, `fonts/`, `img/` | the look. Shrikhand sets the name only, Figtree sets the rest |

**Change prices or hours** in `shop.js`, then repeat them in `index.html` for visitors without JavaScript. `node sites/core/tools/check-static.mjs sites/lane-board` names what differs.

**See the states of the line:** add `?look=busy`, `long`, `empty`, `closed`, `paused`, `stale`, `offline`, `counting`, `declined` or `canceled` to the address (demo only).

**Taps:** a price and a time, 0. The difference between a No. 2 and a No. 3, 0, or 1 for the full list. From the board to checkout, 2. A changed mind in checkout, 1. Directions or a call, 2.

**Library:** no saved prompt was used. The marker and the lanes were written for this site.

**Missing until a real shop supplies it**
- A bookkeeper's word on sales tax.
- Photos. With none the section "On the lot" is not on the page. Add them to `site.photos` in `shop.js` as `{ src, alt, w, h, wash }`. Phone camera, a bright day, no filters:
  - the three lanes from the driveway with cars in them, the Paid ahead lane visible (16:9)
  - the greeter writing a number on a windshield (4:5)
  - the crew drying a car, towels in motion (3:2)
  - the street sign against the sky (4:5)
  - the patio where people wait (3:2)
  - a finished car pulling out in the sun (3:2)
  - no close portraits of staff or customers without their written yes
