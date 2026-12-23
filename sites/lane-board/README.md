# Lane Board

Skylark Hand Car Wash: a made-up drive-up hand wash in Van Nuys with two pay lanes and a lane for people who have already paid. Prices, hours, address, phone and the live line are samples, and every page says so.

**Run it:** serve the repo root (`python3 -m http.server`) and open `/sites/lane-board/`. The core in `sites/core/` has to be next to it.

**The idea:** the page is the lot seen from above. The roof carries the name, the cars in the three lanes are the live count, and the four bays are the four washes. The yellow car is the visitor's: it stands in every bay the way that wash leaves it, in the size they drive. You order by number, and the greeter writes the number on your windshield: pick one and it is written on the glass, and your car joins the Paid ahead lane.

**The pictures** are 3D models of our own, made by the scripts in `tools/`. No photo, no real make of car.

| File | What it holds |
|---|---|
| `shop.js` | every price, time, hour, policy and sentence about a wash |
| `index.html` | the main page, complete without JavaScript |
| `app.js` | the live line, the board, the monthly rows, the gift amounts |
| `checkout.js`, `pay.js` | the checkout sheet for a wash, a month, a book and a gift card, then the payment step |
| `pass.html`, `pass.js` | the page a code opens on. It follows the car through the wash. Also what someone sees who got a gift card |
| `account.html`, `account.js` | sign in by emailed link: codes, books, the monthly plan, receipts, cars. Payment links the shop sends open here too |
| `owner.html` | the owner's side: scan a code, move a car along the line, refund, clients, money. The demo's PIN is 2468 |
| `common.js` | starts the core, and what the pages share |
| `glass.js` | the soap marker on the windshield. `SkylarkGlass(host).write(3)` |
| `style.css`, `fonts/`, `img/` | the look. Shrikhand sets the name only, Figtree sets the rest |
| `tools/` | how every picture is made, with its own README |

**In the demo** everything stays on the visitor's own device. No card is asked for, nothing is charged and no email goes out: where the real site sends one, the page shows the link that would be in it.

**Change prices or hours** in `shop.js`, then repeat them in `index.html` for visitors without JavaScript. `node sites/core/tools/check-static.mjs sites/lane-board` names what differs.

**See the states of the line:** add `?look=busy`, `long`, `empty`, `closed`, `paused`, `stale`, `offline`, `counting`, `declined` or `canceled` to the address (demo only).

**See the rest of a payment:** `?outcomes` adds the choices "declined" and "the bank asks for approval" to the payment step. `?demoTime=2027-01-04T14:15` sets the clock, for example to the early bird hours.

**Taps:** a price and a time, 0. The difference between a No. 2 and a No. 3, 0, or 1 for the full list. From the board to checkout, 2. A changed mind in checkout, 1. Directions or a call, 2. A returning customer, from `No. 3 again` to the payment step, 2.

**Library:** no saved prompt was used. The marker and the lanes were written for this site.

**Missing until a real shop supplies it**
- The legal name, the real address, phone and hours, and the prices.
- Stripe, email and the server, connected as `sites/core/README.md` describes. No page changes for it.
- A bookkeeper's word on sales tax.
- Photos. With none the section "On the lot" is not on the page. Add them to `site.photos` in `shop.js` as `{ src, alt, w, h, wash }`. Phone camera, a bright day, no filters:
  - the three lanes from the driveway with cars in them, the Paid ahead lane visible (16:9)
  - the greeter writing a number on a windshield (4:5)
  - the crew drying a car, towels in motion (3:2)
  - the street sign against the sky (4:5)
  - the patio where people wait (3:2)
  - a finished car pulling out in the sun (3:2)
  - no close portraits of staff or customers without their written yes
