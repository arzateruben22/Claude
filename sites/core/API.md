# The business core: contract

Version 2. Every site in `sites/` uses this one core for bookings, orders, payments and the client book.
This file is the contract between a site and the core, and between the parts of the core.
If the code and this file disagree, fix one of them in the same change.

Plain-words overview and the go-live steps are in `README.md`. This file is the reference.

## 1. The idea

1. A site includes three scripts and calls `Core.init(SHOP)`. It never talks to Stripe or a database itself.
2. The rules (prices, deposits, fees, free times) are written once, in `engine.js`, as pure functions.
3. The operations (take a booking, charge a card, refund, add a client note) are written once, in `ops-*.js`, against a small storage interface and a small payment interface.
4. **Demo:** the operations run in the page, on device storage, with a payment stand-in that charges nothing and never asks for card details.
5. **Live:** the same operations run on the server, on Postgres, with Stripe. The page only sends requests.
6. **One deployment serves one shop.** Each business has its own database project and its own Stripe account, in its own name. Money never passes through the studio, and no shop can reach another's data.

Because both modes run the same operations, the same test scenarios run against both.

## 2. Files

```
sites/core/
  API.md            this contract
  README.md         overview for the owner, go-live steps
  tables.js         CoreTables      every stored table and its fields. Both stores read it.
  engine.js         CoreEngine      rules: prices, deposits, fees, hours, free times, message texts. Pure.
  ops.js            CoreOps         registry, argument checks, permissions, sessions, tokens, views, messages, audit
  ops-pay.js                        payments, settle, refunds, fees, pay links, the sweep
  ops-book.js                       free times, bookings, manage links, forms, the waiting list
  ops-order.js                      the catalog a page reads, orders, stock, the live line, and the staff side of all three
  ops-extras.js                     gift cards, packs, plans, prepaid codes, discount codes, and the staff side of them
  ops-account.js                    client sign-in by emailed link, client account
  ops-clients.js                    the client book: list, detail, vehicles, notes, photos, visit record, gallery, export, erase
  ops-staff.js                      staff sign-in; the day, calendar, bookings, time off, checkout, the waiting list
  ops-owner.js                      prices and settings, refunds, money, messages, staff list, audit
  store-local.js    CoreStoreLocal  storage on the device (demo)
  gateway-demo.js   CoreGatewayDemo payment stand-in (demo)
  seed.js           CoreSeed        sample activity for the console in a demo
  core.js           Core            the facade a site uses. Loads what the mode needs.
  live.js           CoreLive        sends operations to the server; loads Stripe.js at the payment step only
  parts.js          CoreParts       headless parts: payment step, manage a booking, client account, order, gift
  qr.js             CoreQR          text to QR code (SVG)
  console/          the owner console, global CoreConsole: console.js, console.css, fonts, one file per group of screens
                    (loaded when a shop needs it) and vendor/ (the code reader for gift cards, with its licence).
                    Every site has a small owner.html that loads it, and its own owner.webmanifest and icons.
  kit/              CoreKit         two optional helpers for a site's look: gl.js (one drawing surface on the graphics chip), move.js (moving from one step to the next)
  example/          a bare site wired to the core, no design. Copy the wiring, not the look.
  test/             node tests, scenarios, browser run, run.sh
  tools/            check-static.mjs, seed-sql.mjs, package.sh
  server/           schema.sql, store-pg.mjs, gateway-stripe.mjs, http.mjs, mail.mjs, files.mjs, functions/, test/
```

`server/` is never served. Files in `server/`, `test/` and `tools/` are ES modules (`.mjs`) and run in Node 22 and Deno only. The showcase build leaves out every folder named `server`, `test` and `tools`.

### Script rules (every `.js` file in `sites/core/` outside `server/`, `test/`, `tools/`)

- A classic script, wrapped: `(function (root) { "use strict"; ... })(typeof globalThis !== "undefined" ? globalThis : this);`
- Attaches exactly one global (named above), or calls `CoreOps.register(...)`. No `import`, no `export`.
- Runs unchanged in a browser, in Node 22 and in Deno. So: no `window` or `document` at load time, web-standard APIs only (`fetch`, `crypto.subtle`, `crypto.getRandomValues`, `Intl`, `URL`, `TextEncoder`). `core.js`, `parts.js`, `live.js`, `console/` and `kit/` may use the DOM inside functions.
- ES2020. No dependencies. No build step.
- Node and Deno load them for their side effect: `import "../engine.js"; const E = globalThis.CoreEngine;`
- **Text goes on a page with `textContent`, `createElement` and `setAttribute` only.** `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` and `srcdoc` are never given a value that came from a view, the catalog, device storage or the address bar. Links are built only from `https:`, `tel:`, `mailto:`, `sms:` and same-site paths. This holds for the core, the console and every site.

## 3. What a site does

```html
<script defer src="shop.js"></script>
<script defer src="../core/engine.js"></script>
<script defer src="../core/core.js"></script>
<script defer src="app.js"></script>
```

```js
const core = Core.init(window.SHOP);      // sync. Throws a readable Error if shop.js is wrong.
core.mode                                 // "demo" | "live"
core.shop                                 // the normalized shop (section 4), read-only
await core.ready();                       // live: catalog fetched. demo: device storage loaded, sample activity seeded.
```

A real business in preview (`preview: true`) keeps every fact it has not confirmed as `null`. To let its booking or ordering run anyway, `sample` may hold stand-ins for whole top-level fields. `Core.init` lays them over the nulls, only while `preview` is true and `live` is null, and `core.sample` lists which ones (`["hours", "policy"]`). Wherever one of them shows, the page says so next to it ("Preview: sample times until the shop confirms its hours"). The parts draw that line themselves. Prices, names, reviews and people are never stand-ins.

Rules for sites:

- **Render from `core.shop` and `core.catalog()`**, never from a second copy of the facts. Re-render on `core.on("catalog")`: a price changed in the console shows on the site.
- The static HTML must still show names, prices and hours with JavaScript off. `node sites/core/tools/check-static.mjs sites/<id>` fails if a service or item name, a price or an hours row in `shop.js` is missing from `index.html`, if a page lacks `noindex, nofollow`, or if a script breaks the text rule above.
- All times come from the shop's time zone (`core.time`), never from the visitor's clock.
- Money is whole cents everywhere. Show it with `core.money(cents)`.
- Never draw a card form. The payment step is `core.pay.mount(...)` or `core.parts.pay(...)`.
- A demo site (`SHOP.demo === true`) shows its demo bar on every screen where sample facts are visible.
- `Core.init` throws if `live` is null and both `demo` and `preview` are false.
- Pages that read a link token carry `<meta name="referrer" content="no-referrer">`.
- `owner.html` in the site folder loads `shop.js`, the core and `../core/console/console.js`. Nothing on the public pages links to it except a small "Owner" link in a demo.

## 4. shop.js

One file per site. `window.SHOP`. Everything not marked required is optional. Prices are cents. Times of day are `"HH:MM"`, 24-hour, in the shop's zone. Weekdays are 0 (Sunday) to 6. Ids match `^[a-z0-9][a-z0-9-]{0,39}$` and never change once used.

```js
window.SHOP = {
  id: "timetable",                 // required. Device storage and the server row use it.
  name: "Sample Barbers",          // required
  trade: "barber",                 // "barber" | "carcare" | "restaurant" | "spa"
  demo: true,                      // a made-up business. Sample facts. The site says so.
  preview: false,                  // a real business that is not public yet: missing facts show as preview notes.
  sample: null,                    // only with preview: true. Stand-ins for facts the shop has not given yet: { hours: {...}, policy: {...} }
  confirm: {},                     // what the shop still has to say yes to: { prices: false, hours: false, cards: false }. normalize refuses preview: false while one of them is false; admin.status lists them
  tz: "America/Los_Angeles",       // required
  currency: "USD", locale: "en-US",
  phone: null, phoneLabel: null, email: null,          // null hides the matching UI. Never fill a null with a guess.
  address: null,                   // { line1, line2, city, region, postal }
  mapsUrl: null, privacyUrl: null, // https only. privacyUrl is required when live is set.
  reviewUrl: null,                 // https. Where a customer can leave a review. Set: a thank-you the day after a visit carries it.
  texts: false,                    // true: the shop has a texting service connected. While false a site says "we'll email you", never "text".
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },   // which page of the site opens each emailed link

  hours: { 0: null, 1: null, 2: ["10:00","19:00"], 5: [["11:00","14:30"],["17:00","22:00"]] },   // one range or a list of ranges. "24:00" and later ("26:00") mean after midnight.
  closed: ["2026-12-25"],          // whole days, YYYY-MM-DD
  hoursOn: { "2026-12-24": ["10:00","14:00"] },        // one-off hours for a date

  // What can be occupied: people, tables, vans, bays, rooms.
  resources: [
    { id: "ana", kind: "staff", name: "Ana", services: ["skin-fade"], hours: { /* same shape. Lists every day they work: a day left out is a day off */ }, off: ["2026-12-30"],
      priceCents: { "skin-fade": 5000 },         // this person's own price for a service
      seats: { min: 2, max: 4 },                 // kind "table"
      zoneDays: { 1: ["north"], 2: ["south"] },  // kind "van": the zones it works on each weekday
      color: "#0a5a5a" }
  ],
  zones: [ { id: "north", name: "Torrance", zips: ["90501", "9050"] } ],     // full ZIPs or prefixes; the longest match wins

  // Price tables shared by services, for example vehicle size.
  variants: [ { id: "size", name: "Vehicle", choices: [ { id: "sedan", name: "Sedan or coupe", addCents: 0, addMinutes: 0 } ] } ],

  services: [ {
    id: "skin-fade",               // required, stable
    name: "Skin fade",             // required
    group: "Cuts", desc: "", includes: [],
    minutes: 45, priceCents: 4500, // required
    from: false,                   // true: the price is a starting price. The page says "from".
    mode: "appointment",           // see "Modes" below
    resourceKind: "staff",         // which kind of resource it occupies. default "staff"
    resources: ["ana"],            // only these can do it. default: every resource of that kind whose own list allows it
    buffer: { before: 0, after: 5 },
    options: ["beard"],            // add-ons offered with it
    groups: [ { id: "finish", name: "Finish", min: 0, max: 1, options: ["a","b"] } ],   // choice rules over options
    variants: ["size"], variantAdds: { suv: { addCents: 3000, addMinutes: 30 } },       // this service's own add for a choice
    qty: { min: 20, max: 300, step: 5, label: "guests" },   // how many one line may have. default 1 to 10; for sessions 1 to capacity
    tiers: [[20, 2400], [50, 2200], [100, 2000]],           // the price each, by quantity. Replaces priceCents from that quantity up
    only: { days: [6], from: "06:00", to: "08:00", outside: false /* true: this window is open even when the shop is closed */ },
    dates: { from: "2027-01-02", until: "2027-01-06" },     // sold only between these days. Items may have it too
    questions: [ { id: "plate", label: "Licence plate", type: "text", required: false } ],  // type: text | long | choice | number | check | map
                                   // map: parts: [{ id, name }], marks: [{ id, name }]. The answer is { <part id>: <mark id> }, at most 40. visitFields and forms use the same types
    policy: { /* overrides the shop policy for this service */ },
    vehicle: false,                // true: ask for a vehicle and keep it in the client book
    address: false,                // true: the work happens at the customer's address. Asked for and required
    forms: ["intake"],             // forms to fill in before the visit
    againDays: 28,                 // a reminder to come back this many days after the visit, only to clients who said yes to reminders
    hidden: false
  } ],
  options: [ { id: "beard", name: "Beard lineup", priceCents: 1000, minutes: 10, desc: "", flat: false } ],   // flat: charged once per line, whatever the quantity

  // Things sold by the piece (dishes, pastries, products, washes).
  items: [ { id: "al-pastor", name: "Al pastor taco", group: "Tacos", desc: "", priceCents: 450,
             options: [], groups: [], variants: [], variantAdds: {}, taxable: true, prepMinutes: 6,
             stock: null,          // null = not counted. A number = the sample starting count in a demo.
             pool: null,           // items that share a count, for example every sandwich uses "rolls"
             showLeft: false,      // true: the public page may show the exact count
             bakes: ["07:00"],     // times more of it is ready. When it is sold out the page can say when it is back
             tiers: null, qty: null,
             days: null, tags: [], hidden: false,          // days: sold only on these weekdays
             sell: true } ],       // false: on the menu, but not sold online
  pools: [ { id: "rolls", name: "rolls", stock: 60, showLeft: true } ],
  order: { leadMinutes: 15, slotMinutes: 10, perSlot: 6, baseMinutes: 10, perItemMinutes: 1, minCents: 0, maxCents: 50000, maxQty: 20,
           perAheadMinutes: 0 /* added for each order still to be made that is due before this one */,
           holdMinutes: 5, aheadDays: 1, firstNumber: null /* first order number of the day */, hours: null /* default: shop hours */ },
                                   // order: null = no online orders. order.start and order.times answer not_ready

  tax: { percent: 7.75, on: ["items"] },         // "items" | "services". Gift cards are never taxed.
  tips: { percents: [15, 18, 20] },
  booking: { slotMinutes: 15, leadMinutes: 60, horizonDays: 30, holdMinutes: 10, moveHours: null /* default: cancelHours */, moves: 2,
             travelMinutes: 0 /* vans: added before each job */, contact: "email" /* "email" | "phone" | "either": what a customer must give */,
             maxUpcoming: 4 /* per customer, when nothing is paid or saved */ },

  // What a customer commits to when they book. Null for a real shop that has not given its terms.
  policy: {
    type: "deposit",               // "none" | "deposit" | "card" | "hold" | "prepay"
    depositPercent: 50,            // or depositCents
    holdCents: 5000,               // or holdPerGuestCents (type "hold")
    holdLeadHours: 72,             // a hold for a later visit is placed this long before it
    cancelHours: 24,               // free to cancel until this many hours before. 0 = until it starts
    graceMinutes: 0,               // always free to cancel for this long after booking, even inside cancelHours
    releaseOn: "checkout",         // type "hold": "arrived" lets the hold go when the guests sit down
    lateFee: "deposit",            // "deposit" | "hold" | { percent } | { cents } | { perGuestCents } | null
    noShow: "deposit",             // same choices
    balanceHours: null,            // the rest is charged to the saved card this long before the visit (catering). null: paid at the visit
    under: { cents: 15000, type: "card", lateFee: null, noShow: { cents: 2500 } },   // instead, when the total is below this
    withCredit: { lateFee: { cents: 1200 }, noShow: { cents: 1200 } }                // instead, when paid with a pack or a plan
  },

  gift: { amountsCents: [5000, 10000, 15000], minCents: 2500, maxCents: 50000, services: [], designs: [ { id: "plain", name: "Plain" } ], expiresDays: null },
  packs: [ { id: "five", name: "Five sessions", priceCents: 12000, serviceId: "session", count: 5, expiresDays: 180, asCode: false /* true: one code with 5 uses */ } ],
  plans: [ { id: "monthly", name: "Monthly", priceCents: 8900, interval: "month", serviceId: "session", perPeriod: 8 /* null = no limit */,
             perDay: 1, asCode: false /* true: a pass code, scanned at the counter */, includes: [] } ],
  codes: [ { code: "FIRST10", percent: 10, on: "any", minCents: 0, until: null, once: true } ],   // or cents: 500. A demo's codes. Live codes live on the server.
  deals: [ { id: "early", name: "Early bird", percent: 20, on: "items", days: [1,2,3,4,5], from: "07:00", to: "09:00" } ],   // or cents. Applied by itself, by the time of purchase (orders, codes) or of the visit (bookings)
                                   // or bundle: { group: "Pan dulce" or items: [ids], count: 12, cents: 2700 }: any 12 of them for this price, dearest first, as often as it fits. A bundle is a price: different bundles in one order all count, a piece in one of them at most
  passes: { selfRefund: true, prefix: "SKY" },         // prepaid codes for items (car washes)
  queue: { lanes: [ { id: "paid", name: "Paid ahead" } ], perItemMinutes: 6, sample: true },    // shops with a live line

  visitFields: [ { id: "found", label: "What I found", type: "long", toClient: false } ],      // what staff fill in after a visit. toClient: the client sees it in their account
  forms: [ { id: "intake", name: "Health form", version: 1, sign: true, fields: [ { id: "allergies", label: "Any allergies?", type: "long", required: true } ] } ],
  preferences: [ { id: "no-scent", label: "No air freshener" } ],                              // yes or no choices a client keeps in their account. Staff see them at check-in
  alerts: { email: null, on: ["booking", "cancel", "order"] },                                 // who at the shop is told. Never public
  seed: { busy: 0.65, clients: 50, gifts: 12, waits: 2 },                                      // hints for the sample activity of a demo: share of the day that is booked, and how many of each
                                   // load: how full the day is, start by start. A session: { <service id>: { weekday: [0.1, 0.35, ...], weekend: [...] } }, in the order of the schedule.
                                   //   Tables, chairs: { <service id>: { weekday: { "17:30": 0.2, "19:00": 0.95, "21:00": 0.3 }, weekend: {...} } }, the times in between are worked out
                                   // line: { serving: 46, waiting: 5 }: the order being made when the demo opens and how many are behind it (today, while the shop is open)
  console: { accent: "#3355ff", ink: "#111111", ground: "#ffffff", mark: null /* same-site image path */ },   // the owner console borrows these
  // Read by the console when they are there. normalize keeps them as they are, and none of them reaches a visitor but `figure`.
  //   tips.goesTo                 a sentence, only if the shop says it is true
  //   room                        { w, h, door: { x, y, side }, marks: [{ x, y, w, h, name }] } in feet, and on a table resource plan: { x, y, w, h, round }
  //   services[].prep, items[].prep   [{ id: "tri-tip", name: "tri-tip", unit: "lb", each: 0.45, round: 1 }]: what to prepare for the day, added up
  //   questions[].figure          { views: [{ id, name, viewBox, outline, parts: [{ id, name, d }] }], marks: [{ id, name, fill, rings }] }: the drawing of a map question, for the site and the console
  //   seed.first                  which sample person comes first in this shop's demo, 0 to 19
  demoPin: "2468",                 // console PIN in demo mode
  live: null                       // { api, stripeKey }: set at go-live. Publishable values only. Never in this repo.
};
```

### Modes (what booking a service occupies)

| mode | a slot is | occupies | used for |
|---|---|---|---|
| `appointment` | a start time on the grid | one resource of `resourceKind` for `minutes` plus buffers | cuts, facials, massages, details at a shop |
| `appointment` + `resourceKind: "van"` | a start time on a day the van works the customer's zone | the van, plus `booking.travelMinutes` before | mobile detailing |
| `table` | a start time | one table whose `seats` fit the party, for `minutesByParty` | reservations |
| `session` | a scheduled start (`schedule: [{ days, starts }]`) | `qty` places out of `capacity` | sauna sessions, classes |
| `day` | a date | one of `perDay` places that day, `leadDays` ahead at least | catering |
| `days` | a drop-off date | one resource from `dropOff` on day 1 to `pickUp` on day N (`days` open days) | paint correction |

Extra service fields by mode: `table`: `minutesByParty: [[2,90],[4,105],[8,120]]`, `partyMin`, `partyMax`, `lastStart` (one time, or by weekday `{ 0: "20:30", 5: "22:30" }`; with it a table may be kept past closing, without it the visit ends by closing). `session`: `capacity`, `schedule: [{ days: [1,2], starts: ["10:00","11:30"], label: "Quiet", priceCents }]`. `day`: `perDay`, `leadDays`, `dayPool` (services with the same pool share its places, and must have the same `perDay`), `times: ["11:00", "11:30"]` (the hours to choose from; the slot then starts at that time, and the day still gives one place). `days`: `days`, `dropOff`, `pickUp`. A `days` service with `options` or `variants` may add whole days with `addDays`.

All lines of one booking must share a mode and a resource kind (`mixed_lines` otherwise).

For `session` and `day` the resource id is made by the engine: `session:<service id>` and `day:<service id>`, with `capacity` units (`perDay` for `day`).

## 5. The engine (`CoreEngine`)

Pure. No storage, no network, no `Date.now()` (the caller passes `nowMs`). Same answers in the page and on the server.

```
normalize(SHOP) -> config                     throws Error("shop.js: services[2].priceCents must be whole cents")
publicConfig(config) -> the part a visitor may see (an allow-list: never codes, console, demoPin, live, visitFields, alerts, seed)
money(cents, config) -> "$45"  ("$45.50" when not whole)        moneyExact(cents, config) -> "$45.00"
time.parts(ms, tz) -> { date: "YYYY-MM-DD", minutes, dow, y, m, d, hh, mm }
time.toMs(date, minutes, tz) -> ms            DST-safe: a missing local time moves forward, a repeated one takes the first. minutes may pass 1440.
time.addDays(date, n) -> date                 time.today(tz, nowMs) -> date
time.label(ms, tz, locale, style) -> text     style: "time" 2:30 PM | "day" Tue, Jan 5 | "date" January 5, 2027 | "full" Tue, Jan 5 at 2:30 PM
hoursOn(config, date) -> [[fromMinutes, toMinutes], ...]          weekly hours, one-off hours and closed days applied
open(config, nowMs) -> { open, until, next, label }             "Open until 7 PM" | "Closed. Opens Tuesday at 10 AM"
zoneFor(config, postal) -> zone id | null

quote(config, request, facts) -> quote
need(config, request) -> { mode, minutes, before, after, resourceKind, resourceIds, units, zone, days }
slots(config, query, state, nowMs) -> { date, slots: [{ start, end, resourceId, left, label }], reason }     a session's slot also has kind (the schedule entry's label, or null) and priceCents
days(config, query, state, nowMs) -> [{ date, open, left }]
place(config, request, state, nowMs) -> { ok, start_at, end_at, resource_id, reservations: [...] } | { ok: false, code }
pickup(config, lines, state, nowMs, wanted) -> { ok, readyAt, earliest, slots } | { ok: false, code }
line(config, state, nowMs) -> { serving, next, ahead, readyAt, paused } | { lanes: [{ id, name, cars, waitMinutes }], paused }
cancelOutcome(booking, payments, nowMs, config) -> { free, feeCents, fromDepositCents, fromHoldCents, chargeCents, refundCents, releaseHold, returnCredit, returnGiftCents, sentence }
noShowOutcome(booking, payments, config) -> { feeCents, fromDepositCents, fromHoldCents, chargeCents, refundCents, sentence }
due(subject, payments) -> { totalCents, extrasCents, paidCents, heldCents, refundedCents, giftCents, dueCents }
week(config) -> [{ dow, name, ranges, text }]                    the weekly hours in words: "10 AM to 7 PM", "Closed"
message(template, data, config) -> { subject, text, sms }
```

`normalize` returns a new object and never changes its input. Giving it its own output changes nothing. It fills every default above, turns `hours`, `hoursOn` and resource hours into lists of minute ranges (`hours[2] = [[600, 1140]]`, `[]` when closed), turns `policy: null` into `{ type: "none" }`, and adds `config.index` (`services`, `items`, `options`, `resources`, `variants`, `zones`, `plans`, `packs`, `forms`, each by id). A service's own `policy` with a `type` stands alone; without a `type` its fields are laid over the shop's. Fields it does not know are kept as they are, so a site can add its own.

`state` is what already exists: `{ reservations: [{ resource_id, start_at, end_at, units, capacity }], orders: [{ pickup_at, status, number }], stock: { itemId: { left, sold_out } }, live_queue }`. Only active rows are passed in.

A `query` is a request (below) plus `date` (for `slots`) or `from` and `count` (for `days`), and optionally `resourceId`, `each: true` (one slot for every start and every person or table that is free then, not just the first) and `all: true` (also the starts still to come that are taken or full, with `left: 0`). `reason`, when there are no slots: `closed`, `full`, `too_soon`, `too_far`, `out_of_area`, `not_that_day`.

### Request and quote

```
request = {
  kind: "booking" | "order" | "gift" | "pack" | "plan" | "code",
  lines: [{ id, qty: 1, options: [ids], variants: { variantId: choiceId }, note }],
  partySize, slot: { start, resourceId }, zone, postal,
  tipCents | tipPercent, code, giftCode, useCredit,
  amountCents                                  // kind "gift" with a custom amount
}
facts = { nowMs,                               // required
          gift: { balanceCents, serviceId } | null, credits: [{ serviceId, left }], plan: { id, serviceId, left /* null = no limit */ } | null,
          codeUsedBefore: bool, code: { ...definition } | null }      // code: the live definition when there is one, else config.codes is used

quote = {
  ok: true, kind,
  lines: [{ id, name, qty, unitCents, totalCents, minutes, options: [{ id, name, cents }], variants: [{ id, choice, name, cents }], note }],
  minutes, days,
  subtotalCents, discountCents, discountLabel, discounts: [{ kind: "bundle" | "deal" | "code", id, label, cents }],
  discountCode,                                // the code, when it is the one that counted. Only then is its use written down
  taxCents, tipCents, totalCents,              // totalCents = dueNowCents + dueLaterCents + giftCents + creditCents, always
  giftCents,                                   // paid from a gift card, when confirmed
  creditCents, creditUsed: { serviceId, count, source: "plan" | "credits" } | null,     // paid with a pack or plan credit
  dueNowCents,                                 // charged at the payment step
  holdCents, holdWhen: "now" | "later" | null, holdAt,      // authorised, not charged
  dueLaterCents, balanceAt,                    // due at the visit, or charged to the saved card at balanceAt (ms) when the policy says so
  policy: { type, depositCents, holdCents, cancelHours, cancelBy /* ms or null */, lateFeeCents, noShowFeeCents, needsCard,
            sentences: { now, later, cancel } }
} | { ok: false, error: { code, message, field } }
```

Money rules, in order: line totals (`(unit price by tier + variants + options) x qty`, then `flat` options once) -> bundles (a price, not a discount: each one that fits counts, as often as it fits; a piece is in one bundle at most, by its base price, and its options are paid on top) -> the discount (a code or one other deal, whichever takes more off, never both; on what is in no bundle, never on tax or tip) -> tax (on taxable lines after discount, rounded half up, once per quote) -> tip (percent of subtotal minus discount) -> total -> credit (it pays for the service itself, with its tax, whoever does it; a bigger size and options are paid on top, and so is a tip) -> what is due now by policy -> gift card (first against what is due now, then against what is due later).

- `deposit`: `dueNow` = the deposit (percent of subtotal minus discount, or fixed, never above the total). The card is saved for the balance.
- `card`: `dueNow` = 0. A card is saved. Nothing is charged unless a fee applies later.
- `hold`: `dueNow` = 0, `holdCents` is authorised. When the visit starts within 5 days the hold is placed at the payment step (`holdWhen: "now"`). Otherwise the card is saved now and the hold is placed `holdLeadHours` before (`"later"`, `holdAt`; at most 96 hours). Bank holds last 5 to 7 days, so a hold is never placed earlier than that.
- `prepay`: `dueNow` = total. Orders, gift cards, packs, codes and plans are always prepay.
- `none`: no payment step.
- `policy.under` replaces the policy when the total is below `under.cents`. Lines with different policies: the strictest wins (`prepay`, `deposit`, `hold`, `card`, `none`).
- A card can not be charged less than 50 cents. When a gift card would leave 1 to 49 cents, the gift card pays less so that the card pays 50.
- A total of 0 with `deposit` or `prepay` needs no payment step.
- A plan or a pack credit covers as many of a line's places as it has left (a plan: its `perDay` and `perPeriod`); the rest are at the normal price.
- Bounds, checked by `quote`: `qty` within the line's `qty` (whole steps; `order.maxQty` pieces in one order), at most 40 lines, `partySize` within the service's limits, `tipCents` 0 to the subtotal, `tipPercent` 0 to 100, gift amounts within `gift.minCents` and `gift.maxCents`, every number a safe whole number.

`message(template, data, config)` owns every word that is sent. Templates, with what `data` must carry (every one also gets `firstName`, `ref`, `links`):

| template | data |
|---|---|
| `booking_confirmed` `booking_moved` `booking_reminder` | `when`, `who`, `where`, `lines`, `money` (label and amount rows), `policy.sentences`, `forms` still to fill in, `bring` |
| `booking_cancelled` | `when`, `outcome` (the sentence from `cancelOutcome`), `by` |
| `booking_on_the_way` `booking_late` `booking_ready` | `minutes` |
| `hold_placed` `hold_failed` `balance_failed` `plan_failed` | `cents`, `when`, `reason` |
| `payment_link` `receipt` `fee_charged` `refund` | `cents`, `money`, `reason`, `card` (brand and last four) |
| `order_received` `order_ready` `order_cancelled` | `number`, `readyAt`, `lines`, `money` |
| `gift_delivery` `gift_sent` `code_ready` | `from`, `to`, `message`, `shown` (the code), `cents` or `service`, `expiresAt`. The person who gets a gift also gets `links.gift` with `#c=`. The buyer's `gift_sent` names the last four characters, never the code |
| `stock_back` | `service` (the item), `links.order` or `links.site` |
| `order_late` | `number`, `readyAt`, `where`, `links.order` |
| `sign_in` `staff_code` `email_changed` | `code` |
| `wait_open` `come_back` `thanks` | `service`, `when` |
| `owner_alert` | `what`, `when`, `who`, `cents` |

`links` is `{ manage, account, order, gift, pass, pay, site }`, only the ones that exist. `sms` is the same message in one or two short sentences with one link.

The three `policy.sentences` are plain and complete, with the numbers in them. A site may write its own wording from the numbers; it must not leave any number out. A length of time reads in hours up to 47 and in days from 48 on: "less than 14 days away", never "336 hours".

### Cancelling and no-shows

- `cancelBy` is `cancelHours` before the visit, or `graceMinutes` after booking when that is later, and never after the visit starts.
- Before `cancelBy`: free. The deposit is refunded in full, a hold is released, a credit goes back, a gift card gets its money back.
- After `cancelBy`: the late fee applies. It is taken from the deposit first, then from a hold, then charged to the card saved for that booking. Anything left of the deposit is refunded. A credit used is not returned.
- A visit paid by a plan can not be moved to a day on which the plan's `perDay` is already used up (`conflict`, with the reason in words).
- Moving: before its `cancelBy`, a booking gets a new one worked out from the new time (the customer could have cancelled free and booked again, so this gives nothing away). Moved by the customer after its `cancelBy`, it keeps the old one, so it still owes the late fee if it is then cancelled. Moved by the shop, it always gets a new one. A hold or a balance that was due before the visit moves with it.
- One fee per booking, ever. A fee the owner waived or refunded is not charged again.
- When the shop cancels, everything goes back and there is no fee.
- **Money given back after a visit is over is not owed again.** A refund on a booking or an order that is `done`, `picked_up`, `no_show` or `cancelled` goes into `payments.goodwill_cents` as well as `refunded_cents`, and `due` leaves that part out: no alert, no balance at the checkout, nothing that keeps a client from being erased or from removing a card. What is given back before the visit counts as not paid. `admin.refund { stillOwed: true }` says the opposite for the one case where it is true: they are going to pay another way.
- A visit paid with a credit, at a shop whose `withCredit` has a fee, needs a card on file whatever the shop's usual policy is: `needsCard` is true and the payment step only saves the card (`setup`). No page and no message says that a fee is charged to a card when there is none.
- No-show: only ever applied by a person pressing the button in the console, which shows the amount first.
- Prepaid sessions and tickets: refunded in full before `cancelBy`, not after, unless the owner refunds in the console.

## 6. Records

Stored rows use snake_case and are the same in device storage and in Postgres. **`tables.js` is the exact field list**; the table below is the reading version. Times are epoch milliseconds in rows and in every API value (`timestamptz` in Postgres, converted by the store). Ids are text: a prefix, an underscore, 20 random base32 characters (`bk_...`). Every row has `id`, `shop_id`, `created_at`, `updated_at`.

Rows made by `seed.js` carry `sample: true`. The console labels them, and nothing sample is ever sent to the payment provider or mailed.

| table | prefix | what it holds |
|---|---|---|
| `shops` | | `id` = SHOP.id, `config` (the shop as edited in the console), `live_queue` |
| `staff` | `st` | the people who may sign in to the console: email, name, role owner or staff, their `resource_id`, `active` |
| `clients` | `cl` | the client book. `provisional` until something they made is confirmed. `prefs`: the choices a client keeps |
| `vehicles` | `vh` | a client's cars: year, make, model, colour, plate, size, paint code, `data` |
| `cards` | `cd` | saved cards: the provider's id, brand, last four, expiry. Never a card number. `guest`: saved by someone who was not signed in |
| `client_notes` | `nt` | staff notes. Never shown to the client |
| `photos` | `ph` | before, after and reference photos. Staff only, unless `to_client` (that client sees it in their account) or `public` (the gallery, with consent) |
| `bookings` | `bk` | `ref`, status, times, lines, the quote as agreed, `contact` as typed, `card_id`, answers, visit notes and data |
| `reservations` | `rs` | what is occupied: a resource, a stretch of time, `units` out of `capacity` |
| `orders` | `od` | `number` and `day`, status, pickup time, lines, quote, `contact` |
| `purchases` | `pu` | gift cards, packs, plans and prepaid codes being bought |
| `payments` | `py` | one row per attempt to take, hold or save a card, and per cash payment. `goodwill_cents`: the part of `refunded_cents` that is not owed again. `settled_at`: when the money moved, so for a hold the moment it was taken, not the moment it was placed |
| `refunds` | `rf` | |
| `stock` | | `id` = the item or pool id, or `option:<option id>` for a choice that has run out: `left` (null = not counted), `sold_out`, `next_at` |
| `vouchers` | `vc` | gift cards, service vouchers, prepaid codes and member passes. Only a hash of the code |
| `voucher_moves` | `vm` | append-only ledger |
| `credits` | `cr` | append-only ledger of pack and plan credits. `ref` is unique, so a renewal can not be counted twice |
| `memberships` | `mb` | |
| `code_uses` | `cu` | |
| `form_answers` | `fa` | a filled-in form, with its version, the name signed and when |
| `waits` | `wt` | people waiting for an opening on a day (`kind` `visit`), or for a sold-out item (`stock`) |
| `messages` | `ms` | what was or will be sent: the template and the ids it is about. **Never the text, a link or a code** |
| `sessions` | `ss` | sign-in links, staff codes and signed-in sessions, hashed |
| `audit` | `au` | append-only: who did what |
| `events` | | `id` = the payment provider's event id. Webhook replays are dropped here |
| `counters` | | |
| `rate` | | `id` = the limiter key |

`shops.live_queue` is `{ paused, reason, until, entries: [{ id, lane, itemId, label, status: "in_line" | "working" | "ready", at, startedAt, voucherId, note }], updatedAt }`. The public sees counts and waits, never labels or notes. The holder of a pass sees their own entry.

Statuses:

- booking: `pending` (slot held until `hold_until` while the payment step is open) -> `confirmed` -> `arrived` -> `done`; or `cancelled`, `no_show`, `expired`.
- order: `pending` -> `received` -> `making` -> `ready` -> `picked_up`; or `cancelled`, `expired`.
- purchase: `pending` -> `paid`; or `cancelled`, `refunded`.
- voucher: `active`, `used`, `void`, `frozen`. membership: `incomplete`, `active`, `past_due`, `stopping` (ends at `ends_at`), `ended`. wait: `waiting`, `told`, `booked`, `gone`.
- payment `kind`: `deposit`, `hold`, `card_setup`, `prepay`, `balance`, `fee_late_cancel`, `fee_no_show`, `tip`, `order`, `gift`, `pack`, `plan`, `code`.
- payment `mode`: `pay` (charge now), `hold` (authorise), `setup` (save a card), `saved` (charge the saved card, customer not present), `cash`, `reader` (taken on the shop's own card reader), `gift`, `credit`.
- payment `status`: `open` (waiting for the customer), `processing`, `authorized`, `succeeded`, `failed`, `canceled`. Refunds are tracked in `refunded_cents` and `refunds`. A refund: `pending`, `succeeded`, `failed`.
- staff `role`: `owner`, `staff`, or `station` (a counter tablet or kitchen screen, not a person: no email, signed in by the owner).
- voucher `kind`: `gift` (an amount), `service` (one service), `code` (prepaid uses of an item or a service), `pass` (a plan's code). A message: `queued`, `sent`, `held`, `failed`, `dropped`.
- session `kind`: `client`, `staff` (signed in), `sign_in` (an emailed link not used yet), `staff_code` (a 6-digit code not used yet). Holding one of the last two is not being signed in.
- A voucher's first `voucher_moves` row is its starting value (reason `issued`), and every later change of `balance_cents` or `uses_left` has a row in the same transaction. The balance is always the sum of its moves. `reason` in an append-only table, and `audit.detail`, hold short codes and ids, never a name, an address or free text: those rows can not be blanked when a client is erased.

### Links and codes

- **Tokens are derived, not stored.** The token in a manage, order, purchase or pay link is `base64url(HMAC-SHA-256(link key, shop id | kind | row id | link_v))`. The row keeps only the SHA-256 of the token. A reminder can carry the link again without it ever having been stored, and raising `link_v` voids it. The link key is `CORE_LINK_KEY` on the server and a random value kept on the device in a demo.
- **Gift cards, prepaid codes and passes** are derived the same way: 16 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (80 bits), shown as `XXXX-XXXX-XXXX-XXXX`, with the shop's prefix in front if it has one. The row keeps `HMAC-SHA-256(link key, "code|" + code)` and the last four characters. There is no shorter code of any kind.
- Sign-in links are random, single use, 15 minutes. Staff sign-in codes are 6 digits, 10 minutes, 5 tries.
- Lifetimes: manage link until 24 hours after the visit ends; order link until 24 hours after pickup; pay link 7 days or until paid; purchase link 1 year; client session 30 days; staff session 12 hours, and 30 minutes without use (`keep: true` on the person's own phone: 14 days, and 3 days without use); a station 16 hours. After that the answer is `expired`.
- **Links are built from the shop's own address** (`ctx.siteUrl`, set in the environment at go-live) plus `shop.links`, never from a request header or an argument. The token travels after the `#` (`#m=` manage, `#in=` sign-in, `#o=` order, `#g=` purchase, `#p=` pay, `#w=` waiting list, `#c=` a gift card's own code, in the message to the person who gets it), so it never reaches a web server's log. The part that reads it removes it from the address bar with `history.replaceState`.

## 7. The storage interface

Implemented twice: `store-local.js` (device) and `server/store-pg.mjs` (Postgres). Same behaviour, checked by the same suite (`test/store-contract.mjs`). The long comment at the top of that file settles every small question (nulls, order, nested transactions) and is part of this contract.

A store is opened for one shop and can only see and write that shop's rows: `CoreStoreLocal.open(shopId, { memory, now })` and `makeStore(sql, shopId, { now })`. It stamps `shop_id`, `created_at` and `updated_at`, applies the defaults from `tables.js`, and refuses a field that `tables.js` does not list.

```
store.tx(fn)                                   run fn(tx) atomically. tx has this same interface. A throw rolls everything back.
store.get(table, id) -> row | null
store.find(table, where, { order, limit }) -> rows
      where: { field: value | { in: [...] } | { gte, gt, lte, lt, ne } | { has: "text" } }, all ANDed. order: "field" or "-field".
      has: a case-insensitive search inside a text field, 2 characters or more. % and _ are ordinary characters.
store.insert(table, row) -> row                unique clash -> throws { code: "conflict", field }
store.update(table, id, patch, guard) -> row | null
      guard: { status: "pending" } or { status: ["pending","confirmed"] }. Returns null if the row is missing or not in a guarded status.
store.bump(table, id, field, delta, { min }) -> row | null
      adds delta to an int field in one step. Returns null (and changes nothing) if the result would go below min.
      Used for voucher balances, refunded_cents and captured_cents, so two requests can never both spend the same money.
store.remove(table, id)
store.reserve(rows) -> rows                    inserts reservations if capacity allows. Otherwise throws { code: "slot_taken" }.
      checked under a lock per resource: units of active overlapping rows + new units <= the new row's `capacity`.
      Two ranges overlap when a.start_at < b.end_at and b.start_at < a.end_at.
store.release(booking_id)                      marks that booking's reservations inactive
store.takeStock(lines) / store.giveStock(lines)   lines: [{ id, qty }]. Items with no stock row or left = null are not counted.
      takeStock is all or nothing and throws { code: "sold_out", items: [{ id, left }] }. A row with sold_out = true has 0 left.
store.next(name) -> integer                    counter, starts at 1
store.lock(key)                                only inside tx: waits until no other transaction holds the same key. Held until the
                                               transaction ends. For checks that read several rows (a client's credits, pending bookings).
store.hit(key, windowSeconds, max) -> boolean  false when over the limit
```

**Inside `store.tx(fn)`:** write only through the `tx` you are given, never through the store (on the device it would wait for itself for ever). `fn` may run again after a collision (Postgres, up to 4 times), so it must not call the gateway, send anything, or change a variable outside it that a second run would add to. One nested `tx` at a time. Time is taken with `reserve` only, never by inserting a reservation or switching one back to active.

**Append-only tables** (`append: true` in `tables.js`: `audit`, `voucher_moves`, `credits`, `events`): `update`, `bump` and `remove` are refused as misuse, in both stores.

Postgres adds, as a second line of defence: an exclusion constraint on exclusive active reservations; `check` constraints on money and stock (never below zero); every table in a schema of its own (`core`) that the public API does not serve; row level security on every table with a policy for one role only; and that role, `core_app`, which the functions connect as, can read and write these tables and nothing else: it owns nothing, can not change a table, can not see the auth or storage schemas, and has no `UPDATE` or `DELETE` on the append-only tables. All SQL is in `store-pg.mjs`: values are always bound parameters, and table and field names only ever come from `tables.js`.

Storage for photos, and sending messages, are separate small interfaces passed in `ctx`:

```
files.put(path, bytes, type) -> { path }     files.url(path) -> url that works for 5 minutes     files.remove(path)
mail.send({ channel: "email" | "sms", to, subject, text }) -> { ok: true } | { ok: false, held: "reason" } | { ok: false, error: "reason" }
```

Photos: JPEG, PNG or WebP by their first bytes, 5 MB at most. The console redraws them through a canvas at 1600 px, which drops the location data phones add; the server refuses a JPEG that still carries it. The path is made by the operation (`<client id>/<photo id>.<ext>`), never by the caller.

`store-local.js`: one JSON document per shop in `localStorage` under `core:<shop id>:v2`, written at the end of each transaction; listens for `storage` events so the site and the console stay in step across tabs. Photos go to IndexedDB (`core-files`). If storage is not available it runs in memory and says so through `core.on("notice")`. A demo's data is made again from the sample when it is more than 24 hours old (`store.info().startedAt`). On top of the interface it has `store.onChange(fn)`, `store.info()`, `store.reset()` and `store.close()`.

## 8. The payment interface

Implemented twice: `gateway-demo.js` and `server/gateway-stripe.mjs`. Checked by the same suite (`test/gateway-contract.mjs`), whose opening comment is part of this contract.

```
gateway.customer({ client }) -> { customerId }
gateway.open({ id, mode, amountCents, currency, customerId, saveCard, description, meta }) -> { intentId, clientSecret, status }
      mode "pay": charge now. "hold": authorise, capture later. "setup": save a card, no money.
      `id` is our payment id and is the idempotency key.
gateway.get(intentId) -> state
gateway.charge({ id, amountCents, currency, customerId, pm, hold, description, meta }) -> state     saved card, customer not present
gateway.capture(intentId, amountCents) -> state        amount may be less than authorised; the rest is released
gateway.cancel(intentId) -> state
gateway.refund({ id, intentId, amountCents, reason }) -> { refundRef, status }
gateway.forget(pm)                                     detach a saved card
gateway.subscribe({ id, customerId, plan, meta }) -> { subscriptionId, intentId, clientSecret, status }
gateway.subscription(subscriptionId) -> { status, periodEnd, invoices: [{ id, paid, amountCents, intentId }] }     newest first, at most 5
gateway.changeSubscription(subscriptionId, { plan, pm })      a different plan from the next bill on (same interval only), or a different card. No proration.
      A new card on a plan that is past due is charged for the unpaid bill at once.
gateway.unsubscribe(subscriptionId, { atPeriodEnd })
gateway.event(rawBody, signature) -> { id, type, intentId, subscriptionId } | throws { code: "bad_signature" }
gateway.public() -> { stripeKey, livemode } | { demo: true }

state = { intentId, status: "open" | "needs_action" | "processing" | "authorized" | "succeeded" | "failed" | "canceled",
          amountCents, capturableCents, capturedCents, refundedCents,
          captureBefore,                                  // ms: when an authorised hold lapses, or null
          card: { pm, brand, last4, expMonth, expYear } | null,
          chargeId, attemptId,                            // which try this is. A new one for every try, also when it is declined
          disputed: bool, failure: { code, message } | null }
```

Stripe mapping (`gateway-stripe.mjs`, plain `fetch`, form-encoded, `Idempotency-Key` on every write):

- `open` pay: PaymentIntent. When `saveCard`: `allowed_payment_method_types[]=card` (which includes Apple Pay and Google Pay; the older name `payment_method_types` is gone from intents in this version) and `setup_future_usage=off_session`. When not: `automatic_payment_methods[enabled]=true`. hold: cards only, `capture_method=manual`, `setup_future_usage=off_session`. setup: SetupIntent, cards only, `usage=off_session`.
- `charge`: PaymentIntent with `customer`, `payment_method`, `allowed_payment_method_types[]=card`, `off_session=true`, `confirm=true` (and `capture_method=manual` when `hold`). A card that needs the customer's bank returns `failed` with code `authentication_required`; the operation then makes a pay link.
- `get` expands the latest charge, so that `refundedCents`, `captureBefore` and `disputed` are Stripe's own.
- `event`: checks the `Stripe-Signature` header (HMAC-SHA256 of `t.payload`, 5 minute tolerance, constant-time compare).
- The server never trusts the event body. It takes the id, calls `gateway.get` or `gateway.subscription`, and settles from that.
- **What Stripe is told:** the amount, the currency, the customer's name and email, `description` = shop name and booking ref, `meta` = `{ shop_id, payment_id, booking_id | order_id | purchase_id }`. Never notes, answers, addresses, service names or staff names. Plans hang on one product called "Membership"; the plan's own name is not sent.
- **Errors:** `{ code: "gateway", status }`. 400 to 499 means nothing was done, except 409 and 429. Those two, 0 (no answer) and 500 up mean it is not known whether money moved: look with `get` before trying again. Stripe refuses a repeat with the same id and any other difference, wording included, and forgets an id after about a day.
- `subscription().status` is one of `incomplete`, `active`, `past_due`, `canceled`. A bill Stripe has not asked the card for yet is left out of `invoices`, so `paid: false` always means it did not go through.
- `capture` that the bank refuses gives the state back with `failure` filled in: the hold still stands.

Demo gateway: intents live in device storage. The page never collects a card. `CoreGatewayDemo.finish(intentId, outcome)` stands in for the customer completing the step, `outcome` = `"ok"` | `"declined"` | `"needs_bank"`. Saved cards are fake rows (`brand: "visa", last4: "4242"`), labelled sample wherever they show.

## 9. Operations (`CoreOps`)

```
CoreOps.register({ "book.start": { who: "public", limit: "start", args: {...}, writes: true, run: async (ctx, args) => result }, ... })
CoreOps.call(ctx, name, args) -> { ok: true, ... } | { ok: false, error: { code, message, field } }
```

`ctx = { shopId, config, store, gateway, mail, files, now(), id(prefix), secret(bytes), hash(text), hmac(text), auth, ip, demo, siteUrl }`
`auth = { kind: "public" | "client" | "staff" | "system", client, staff, session }`

`CoreOps.call`, in order: the operation exists; the caller is allowed (`who`); the limits are not used up; the arguments fit; then `run`. An operation with `writes: true` called by staff gets an audit row from `call` itself, in addition to anything it writes. Anything thrown that is not an expected failure becomes `{ code: "server" }` with a request id, and its details go to `ctx.log` only.

**`who`:** `public` (anyone), `client` (signed-in client), `staff`, `owner` (staff with role owner). A station may only call operations registered with `station: true`: orders, stock, the line, and scanning a code. Also `system` (the cron and the webhook; never reachable through `/api`). Token-guarded operations are `public` and check the token hash themselves.

**`ctx.demo`** is true only when `core.js` builds the context in the page on the device store. `http.mjs` always sets it false. `staff.pin`, `admin.demo.reset`, `demoLink` and `CoreGatewayDemo.finish` work only when `ctx.demo` is true. No operation reads `config.demo` or `config.demoPin` to decide what it may do, except `staff.pin` when `ctx.demo` is true.

**`args`** is a small schema. `call` checks it before `run`, refuses unknown keys, and hands `run` the cleaned values. An operation without one can not be registered.

```
"id" "uuid" "token" "code" "name" "email" "phone" "postal" "date" "ms" "bool"
"text:500"  "int:1:50"  "cents:0:5000000"  "enum:a|b|c"  "json:4000"
add "?" for optional.    [spec] or ["id", 40] = a list with a cap.    { a: spec } = an object, unknown keys refused.
"lines" = [{ id, qty, options, variants, note }]     "slot" = { start, resourceId? }     "person" = { name, email?, phone? }
"person" may also carry lang: "en" | "es", the language of the messages to them.
"address" = { line1, line2?, city?, region?, postal?, note? }     "vehicle" = { id?, year?, make?, model?, color?, plate?, size?, paintCode? }     "file" = { type, base64 }
```

Text rules: `name` 80 characters, no control characters, no `<` or `>`, no web address. `text:N` keeps line breaks, drops other control characters, and refuses 13 to 19 digits that pass the card-number check ("Please don't type card numbers here. Send a pay link instead."). `email` one address up to 254. `phone` digits, space and `+()-.` up to 20. Numbers must be safe whole numbers. The server refuses a body over 64 KB (6 MB for a photo) and any argument named `card`, `number`, `cvc`, `cvv` or `exp`.

Operations never throw for an expected failure. Error codes (stable; `message` is a plain sentence a customer can read, and a site may replace it by code):

`bad_request` `not_found` `mixed_lines` `closed` `too_soon` `too_far` `out_of_area` `slot_taken` `sold_out` `min_order` `max_order` `paused` `code_invalid` `gift_invalid` `gift_empty` `no_credit` `payment_failed` `needs_action` `expired` `not_allowed` `sign_in` `rate_limited` `conflict` `not_ready` `server`

**`expectCents`:** every operation in the console that charges, takes from a hold or refunds takes the amount the person saw (`expectCents`, optional). If it is no longer the right amount, nothing happens and the answer is `conflict` with `error.cents`.

**`idem`:** every operation that creates something or moves money takes a UUID made by the page (`*.start`, `admin.booking.new`, `admin.order.new`, `admin.checkout.pay`, `admin.checkout.extra`, `admin.refund`, `admin.purchase.new`, `admin.credit.adjust`, `admin.voucher.issue`, `.redeem`, `.adjust`). It is stored as its SHA-256. Sending it again returns the first answer (tokens derived again) while the row is still pending, and only the views afterwards. The same `idem` with different arguments answers `conflict`.

**Limits** (`limit` names one of these; per IP unless said):

| name | limit |
|---|---|
| `read` | 240 a minute |
| `start` | 20 per 10 minutes and 100 a day, shared by every `*.start`; also 6 per 10 minutes per contact |
| `link` | 5 an hour; also 1 a minute and 3 an hour per email |
| `token` | 60 a minute; also 30 a minute per token |
| `guess` | wrong gift, pass, discount and staff codes: 10 per 10 minutes, shared by every operation that takes one |
| `staff` | 600 a minute per session |

At most 2 pending bookings and 2 pending orders per contact at one time, and 5 per IP (customers share the shop's Wi-Fi). The rows keep a hash of the address (`ip_hash`) for this, cleared once they are no longer pending. If the limiter can not be read, operations that write are refused.

### Who is a client

- A visitor who types an email is not that person. **A caller who is not signed in can only add to a client record.** `CoreOps.client` finds the row by email (or by phone when there is no email) or makes one, and for a public caller never changes a row that exists. What they typed is kept on the booking, order or purchase (`contact`).
- Views for the public and for token holders are built from `contact`, never from the client row.
- `useCredit`, a plan's price and a saved card need the signed-in client. Otherwise the answer is `sign_in`.
- A client row made by a visitor is `provisional` until something of theirs is confirmed. The console does not list provisional rows, and the sweep removes them after 24 hours.
- `marketing_ok` is set true only by the signed-in client, by staff, or by a new client on their own first booking. `marketing_at` and `marketing_source` record it.

### Which card

- The card saved or used in a booking's own payment step is that booking's card (`bookings.card_id`). **A fee, a later hold or a balance is charged only to that card.** If it is gone or fails, the core makes a pay link. It never falls back to another card.
- A signed-in client may choose one of their own saved cards in place of the payment step (`cardId`).
- **A card saved by someone who was not signed in is a `guest` card.** Anyone can type a client's email, so the card may belong to a stranger. It serves its own booking and nothing else: it is not in `account.me`, `cardId` refuses it, and the console offers it only at the checkout of that booking. The sweep forgets it, at the provider too, 60 days after the booking is over. When the same person has signed in, the next card they save is theirs.
- A card can not be removed while a coming booking or an unpaid amount depends on it; the message names the date.

### What staff may charge

The server caps every charge made without the customer present: a fee can not be more than the fee in the booking's stored quote; `saved_card` and `capture_hold` can not be more than what is due; a tip on a saved card can not be above the largest `tips.percents` value. A custom extra above $200, a negative extra and waiving a late fee need the owner. Over a cap answers `not_allowed`. Every charge, capture, fee and refund queues a receipt to the customer with the amount and the reason.

### Views

Operations return camelCase views, never raw rows. `CoreOps.view.booking(row, audience, extra)` and friends keep an allow-list of fields per audience (`public`, `client`, `staff`).

- Booking for a token holder: `ref`, `status`, `mode`, `start`, `end`, `resourceId`, `resourceName`, `partySize`, `lines`, `quote` (totals and policy), `contact` (first name, masked email, last two phone digits), `address`, `answers`, `vehicle`, `paid`, `due`. Never the client id, tags, notes, visit notes, visit data, staff ids, hashes or `idem`.
- `client` adds the full contact and receipts. `staff` adds everything except hashes and card provider ids.
- `left` is given for `session` and `day` modes; for others it is null. An item's `left` is given when it is 5 or less or the item says `showLeft`; `countedAt` says when it was last counted.

### Inside the operations (the seams between the `ops-*.js` files)

`ops.js` owns the registry and these helpers. Every `ops-*.js` file uses them and none re-implements them.

```
CoreOps.context({ config, store, gateway, mail, files, now, auth, ip, demo, siteUrl, linkKey, log }) -> ctx     adds id(), secret(), hash(), hmac()
CoreOps.fail(code, message, field) -> { ok: false, error }        CoreOps.ok(fields) -> { ok: true, ...fields }
CoreOps.stop(code, message, field)                                throws an expected failure from inside a tx; call() turns it into fail()
CoreOps.token(ctx, kind, row) -> { token, hash }                  kind: "manage" | "order" | "purchase" | "pay" | "wait"
CoreOps.byToken(ctx, store, kind, token) -> row | null            looks up by hash and checks the lifetime (null = not found; stops with "expired")
CoreOps.voucherCode(ctx, voucher) -> { code, shown, hash, hint }  derived; code is the 16 characters, shown has dashes and prefix
CoreOps.link(ctx, what, token) -> url                             what: "manage" | "account" | "order" | "gift" | "pass" | "pay" | "wait"
CoreOps.client(ctx, tx, person, { marketingOk }) -> client row    find or make, under the rules in "Who is a client"
CoreOps.settled(ctx, tx, clientId)                                clears provisional and sets last_visit_at when something is confirmed
CoreOps.say(ctx, tx, template, ids, { sendAfter, to, once, data }) queue a message. data: amounts and reason codes only. once: a key so it is queued one time only. ids: { booking_id | order_id | purchase_id | payment_id | client_id | voucher_id | session_id }
CoreOps.compose(ctx, message) -> { to, subject, text }            reads the rows, derives the links, calls engine.message. Used by the sweep when it sends.
CoreOps.audit(ctx, tx, action, target, detail)
CoreOps.state(ctx, store, { resourceIds, from, to, except }) -> engine state       active reservations (not those of booking `except`), stock, order load, line
CoreOps.idem(ctx, store, table, idem, args) -> { hash, argsHash, row | null }       stops with "conflict" when the arguments differ
CoreOps.signIn(ctx, tx, kind, subjectId) -> { token, expiresAt }                    kind: "client" | "staff". Makes a session
CoreOps.whoIs(ctx, token) -> auth                                                   the caller behind a session token, or { kind: "public" }. Reads the staff row again every time
CoreOps.signOut(ctx, tx, { subjectId })                                             ends every session of a person
CoreOps.onSweep(name, order, fn)                                                    fn(ctx) -> count. sys.sweep runs them by order; one that throws does not stop the rest
CoreOps.list() -> [{ name, who, limit, args, writes }]                              for tests
CoreOps.view.{booking, order, purchase, payment, client, voucher, card, photo, message, vehicle}(row, audience, extra)
CoreOps.valid(spec, value) -> { ok, value | message, field }
```

`ops-pay.js` owns money. Other files never call the gateway and never write a `payments` or `refunds` row themselves.

```
CoreOps.pay.start(ctx, tx, { kind, mode, amountCents, tipCents, client, booking_id | order_id | purchase_id, dueAt }) -> payment row (status "open")
      Call inside the caller's transaction.
CoreOps.pay.open(ctx, payment, quote) -> handle    after the transaction: gateway.customer + gateway.open. Returns the page's handle.
CoreOps.pay.settle(ctx, paymentId) -> { payment, subject }     gateway.get -> update -> run the hooks below, once
CoreOps.pay.charge(ctx, { kind, amountCents, tipCents, booking_id | order_id, card_id, hold }) -> { payment, state }   a saved card
CoreOps.pay.record(ctx, tx, { kind, mode: "cash" | "reader" | "gift" | "credit", amountCents, tipCents, booking_id | order_id }) -> payment row
CoreOps.pay.capture(ctx, paymentId, amountCents)   CoreOps.pay.release(ctx, paymentId)
CoreOps.pay.refund(ctx, paymentId, amountCents, reason) -> { refund }
CoreOps.pay.link(ctx, tx, { kind, amountCents, booking_id | order_id, client }) -> { payment, token }     a pay link for the owner to send
CoreOps.pay.apply(ctx, booking, outcome, kind, { by }) -> { refunds, payments, link }     carries out a cancelOutcome or noShowOutcome: refund,
      release, capture, charge, or a pay link when the card fails. Safe to call twice: `fee_done` lets a fee through once.
CoreOps.pay.forSubject(store, { booking_id | order_id | purchase_id }) -> payment rows
CoreOps.pay.waive(ctx, paymentId)                  lets a fee go, or gives it back
CoreOps.pay.forget(ctx, pm)                        a saved card, at the provider too
CoreOps.pay.unsubscribe(ctx, subscriptionId, { atPeriodEnd })   CoreOps.pay.changeSubscription(ctx, subscriptionId, { plan, pm })

CoreOps.onPaid(subject, fn)        subject: "booking" | "order" | "purchase". fn(ctx, tx, payment, row, plan) runs once, inside settle's
                                   transaction, the first time a payment reaches a final good state. plan: null, or { subscriptionId, invoiceId,
                                   periodEnd, renewal }. It may answer { undo: "refund" | "release", message } when what was paid for can not
                                   be given any more: the money goes back at once and the page gets that message.
CoreOps.onFailed(subject, fn)      fn(ctx, tx, payment, row), at a final bad state.
CoreOps.onExpired(subject, fn)     fn(ctx, tx, row), run by sys.sweep when a pending row passes hold_until. ops-pay.js marks the row and frees its time.
CoreOps.onRefunded(subject, fn)    fn(ctx, tx, payment, row, refund), inside the refund's transaction.
```

`amountCents` is everything the customer pays, the tip included; `tipCents` says how much of it is tip. `link` does not send anything: the caller queues `payment_link`. A charge that fails is an answer (`payment.status` is `failed`, `link` is set), not an error. Lock `money:<id of the booking, order or purchase>` before changing a row together with its money.

`ops-extras.js` owns gift cards, credits and codes. Bookings and orders use:

```
CoreOps.value.facts(ctx, store, request, client) -> facts     everything `quote` needs: nowMs, the gift card, credits, the plan, the code and whether it was used
CoreOps.value.take(ctx, tx, { quote, request, client, booking_id | order_id | purchase_id })     stops with gift_empty, no_credit or code_invalid
CoreOps.value.giveBack(ctx, tx, { booking_id | order_id | purchase_id, giftCents, credit })     returns what take() took: all of it, or giftCents of
      the gift card, or everything but the credit (credit: false). Safe to call twice
CoreOps.value.freeze(ctx, tx, purchaseId)     after a dispute
CoreOps.value.spend(ctx, tx, { code, maxCents, booking_id | order_id }) -> { voucher_id, cents }     a gift card used at the counter, up to maxCents
CoreOps.value.takeBack(ctx, tx, { purchase_id, cents }) -> cents     before a refund of a gift card, pack or prepaid code: takes that value off the
      voucher or the credits first, and answers how much may go back. putBack(ctx, tx, { purchase_id, cents }) undoes it when the refund is refused
```

`ops-book.js` owns bookings. The public operations and the console's (`ops-staff.js`) are thin wrappers over the same functions, so a booking made at the counter follows the same rules as one made on the site.

```
CoreOps.book.make(ctx, args, { by: "public" | "client" | "staff", pay: "site" | "none" | "link" | "cash", source, repeatOf }) -> { booking, quote, payment, token }
CoreOps.book.cancel(ctx, row, { by: "client" | "shop", fee: "policy" | "none", reason }) -> { booking, outcome }
CoreOps.book.move(ctx, row, slot, { by: "client" | "shop" }) -> { booking }
CoreOps.book.change(ctx, row, { lines, partySize }) -> { booking, quote }
CoreOps.book.outcome(ctx, row) -> what cancelling now would mean (engine.cancelOutcome)
CoreOps.book.slots(ctx, args) -> { date, slots, reason }          the one place that turns arguments into an engine query and a state
```

`ops-order.js` owns orders, stock and the live line.

```
CoreOps.order.make(ctx, args, { by: "public" | "client" | "staff", pay: "site" | "none" | "cash" | "reader" | "link" }) -> { order, quote, payment, token }
CoreOps.order.cancel(ctx, row, { by: "client" | "shop", refund: true | false, reason }) -> { order, refundedCents }
CoreOps.line.add(ctx, tx, { lane, itemId, label, voucherId, note }) -> entry
CoreOps.line.place(ctx, liveQueue, voucherId) -> { status, lane, ahead, waitMinutes } | null
```

A payment is "good" when: mode `pay` or `saved` reached `succeeded`; mode `hold` reached `authorized`; mode `setup` reached `succeeded`. `settle` is safe to call any number of times, from the page, the webhook and the sweep at once: it updates under `store.update(..., { status: [...] })` guards and runs each hook only when its own update changed the row. It also brings in what happened on Stripe's own site: a refund made in the Stripe dashboard becomes a `refunds` row, and a dispute sets `disputed` and freezes vouchers and credits from that purchase.

A hook that needs to undo money (the slot was lost while the customer paid) returns `{ undo: "refund" | "release", message }`; `settle` does it after the transaction, and the page is told.

### Public

| op | args | returns |
|---|---|---|
| `catalog.get` | | `{ shop /* publicConfig */, stock, line, pay: gateway.public() }` |
| `slots.day` | `{ lines, date, resourceId, partySize, postal or zone, each, all, moving }` | `{ date, slots, reason }`. `moving`: the manage token of the visit being moved (staff: its id). Its own time does not stand in the way, so a visit can move by half an hour. The same on `slots.days` and `slots.next` |
| `slots.days` | `{ lines, from, count /* 1 to 42 */, resourceId, partySize, postal or zone }` | `{ days: [{ date, open, left }] }` |
| `slots.next` | `{ lines, resourceId, partySize, postal or zone, scan /* 1 to 30 */, count /* 1 to 6 */ }` | `{ slots: [{ date, start, end, resourceId }] }` |
| `quote.get` | request | quote |
| `queue.get` | | `engine.line` |
| `book.start` | `{ lines, slot, partySize, postal, address, client: person, vehicle, answers, note, code, giftCode, useCredit, cardId, marketingOk, agreed, idem }` | `{ booking, quote, payment, token }` |
| `order.start` | `{ lines, pickup: "asap" or ms, client: person, tipCents, tipPercent, code, giftCode, note, idem }` | `{ order, quote, payment, token }` |
| `order.times` | `{ lines, wanted }` | `{ readyAt, earliest, slots: [{ start, date, left, label }] }` when an order placed now would be ready, and the pickup times to choose from. A refusal carries `error.slots`, `error.opensAt` or `error.until` when there are any |
| `stock.wait` | `{ id, client: person, idem }` | `{ ok }` one email when a sold-out item is back that day |
| `order.get` `order.cancel` | `{ token }` | `{ order, line }` `{ order, refundedCents }` (cancel works until the kitchen starts) |
| `gift.start` | `{ amountCents or serviceId, to: { name, email? }, from: { name, email }, message, sign, deliverAt, design, idem }` | `{ purchase, quote, payment, token }`. Without `to.email` the buyer gets the code and prints it. `sign`: a signature as strokes, `[[[x, y], ...], ...]`, whole numbers 0 to 1000, at most 40 strokes and 800 points |
| `gift.open` | `{ code }` | `{ from, to, message, sign, design, service, balanceCents, expiresAt, shown }` what the person who got it sees |
| `gift.check` | `{ code }` | `{ balanceCents, service, expiresAt }` |
| `pack.start` `plan.start` `code.start` | `{ packId or planId or lines, client: person, vehicle, tipCents, code, giftCode, postal, idem }` | `{ purchase, quote, payment, token }`. When the service it is for is done at the customer's address (its resources have zones), `postal` is required and an address outside the area is refused with `out_of_area`, before any money |
| `purchase.get` | `{ token }` | `{ purchase, vouchers: [{ code, shown, usesLeft, item, status, place }] }`. `place`: its spot in the live line, `{ status, lane, ahead, waitMinutes }`, or null. For a gift sent to someone else: the hint, never the code or the balance |
| `purchase.cancel` | `{ token }` | a full refund of an unused prepaid code, when `passes.selfRefund` |
| `pay.settle` | `{ paymentId, token }` | `{ status, booking or order or purchase, message }` asks the gateway and applies the result |
| `pay.link` | `{ token }` | `{ payment view, tips, summary }` a pay link sent by the shop |
| `pay.link.start` | `{ token, tipCents }` | `{ payment }` the handle for the payment step |
| `manage.get` | `{ token }` | `{ booking, can: { cancel, move, card }, cancelOutcome, forms: [{ id, name, done }] }` |
| `manage.cancel` | `{ token }` | `{ booking, outcome }` |
| `manage.move` | `{ token, slot }` | `{ booking }` |
| `manage.change` | `{ token, lines, partySize }` | `{ booking, quote }` the same services in another quantity or for another party size, before `cancelBy`. Priced again; what was paid stays paid |
| `manage.card` | `{ token }` | `{ payment }` a setup step: a different card for this booking. It takes over any fee, hold or balance still to come |
| `manage.form` | `{ token, formId, answers, signedName }` | `{ forms }` |
| `wait.join` | `{ lines, date, until, resourceId, partySize, postal, client: person, idem }` | `{ wait }` tell me if something opens on this day, or, with `until`, on any day from `date` to `until` (60 days at most). They are told once, about the first opening that fits |
| `wait.get` | `{ token }` | `{ wait: { lines, date, resourceId, partySize, status }, slots }` what they asked for, and the free times on that day now |
| `wait.leave` | `{ token }` | `{ ok }` |
| `account.link` | `{ email }` | `{ sent: true }` always, whether or not the email is known. An unknown email gets nothing and makes no row (demo adds `demoLink`) |
| `account.open` | `{ token }` | `{ session, client }` |
| `gallery.get` | | `{ photos: [{ url, kind, width, height, caption }] }` shared photos only |

`payment` (the handle a page gets): `{ id, token, mode: "pay" | "hold" | "setup", amountCents, holdCents, summary: [{ label, cents }], sentences, clientSecret /* live */, demo /* true in demo */ }`, or `null` when nothing is needed and the booking is already `confirmed`.

**Bookings and orders made by staff** follow the same rules with these differences. Staff may take any free time inside the resource's hours: no lead time (the slot that has just begun is fine for a walk-in), no `only` window, any five minutes instead of the shop's grid, up to a year ahead, and no limits per contact. A first name is enough: a walk-in need not give an email or a phone. `pay: "none"`: confirmed at once; the stored policy is `none`, because the customer agreed to nothing, so no fee can ever be charged for it. `"link"`: confirmed at once and the time is kept; the customer gets a pay link for what is due now, sees the terms there, and paying is agreeing to them. `"cash"` or `"reader"`: what is due now is recorded as paid at the counter.

`agreed: true` means the customer was shown `quote.policy.sentences` and went ahead. It is required when the policy type is not `none`. The booking keeps the sentences and the time (`agreed_at`): that is the shop's evidence in a dispute.

`book.start`, step by step (the others follow the same shape):

1. Build the request. `quote`. Refuse on any quote error.
2. In one transaction: expire stale `pending` bookings for these resources, find or make the client, `engine.place` against current reservations, insert the booking as `pending` with `hold_until = now + holdMinutes`, `store.reserve`, take the gift card money, the credits and the use of a once-only code (`CoreOps.value.take`; they come back if the booking expires or fails), insert the payment row as `open`. A `slot_taken` here is the answer to two people booking at once, and carries the next three free times (`error.next`).
3. Outside the transaction: `gateway.customer`, `gateway.open`. Save `intent_id`. If the gateway fails, expire the booking and release.
4. If no payment is needed, confirm at once (step 5 without the gateway).
5. `pay.settle` (called by the page after the payment step, by the webhook, and by the sweep): if the payment is good, save the card and set `card_id`, confirm the booking, queue the confirmation, the reminder and the note to the shop. If the hold on the slot had expired, try to reserve it again; if someone else has it, refund or release at once and say so.

### Client (signed in)

`account.me` -> `{ client, upcoming /* each with its manage token */, past /* each with the visit fields and photos marked for the client */, receipts, cards, credits, plan, vehicles, orders, passes }`. `account.save { name, phone, address, prefs, marketingOk }`. `account.vehicle.save { vehicle }` `account.vehicle.remove { id }`. `account.card.forget { id }`. `account.plan.stop` `account.plan.change { planId, vehicleId }` (from the next bill on) `account.plan.card` -> `{ payment }` (a setup step). `account.again { bookingId or orderId }` -> `{ lines, dropped, lastCents }`: the lines to start again with, what is no longer offered, and what it cost last time. `account.out`.

### Staff

| op | what it does |
|---|---|
| `staff.pin { pin }` | demo only |
| `staff.link { email }` -> `staff.open { email, code, keep }` | live: a 6-digit code by email. `{ session, staff }`. `keep`: this is my own phone, keep me signed in |
| `staff.me` `staff.out { everywhere }` | |
| `admin.today { date }` | `{ date, next, bookings, orders, alerts, totals }`. alerts: failed charges, holds about to lapse, low stock, messages held, disputes. `totals` for the owner only |
| `admin.calendar { from, to, resourceId }` | `{ resources, bookings, blocks }` |
| `admin.booking.get { id }` | `{ booking, client, payments, timeline, outcomes: { cancelByClient, cancelByShop, noShow } }`. outcomes: what each would mean in money right now, with its sentence, or null |
| `admin.booking.new { ...book.start args, pay: "none" or "link" or "cash" }` | a booking made at the counter or by phone |
| `admin.booking.edit { id, address, vehicle, note, answers, contact }` | corrects what was typed. A new email gets the confirmation |
| `admin.booking.send { id, what }` | `what`: `confirmation`, `forms` or `pay`. Sends it again and answers with the link, so it can be shown as a code or sent by hand. Audited |
| `admin.booking.status { id, status }` | `arrived`, `done`, `confirmed` (undo) |
| `admin.booking.cancel { id, by: "shop" or "client", fee: "policy" or "none" }` | `none` after the deadline is for the owner |
| `admin.booking.noShow { id, fee: "policy" or "none" }` | marks no-show, applies the fee shown |
| `admin.booking.move { id, slot }` | free for the customer, whenever |
| `admin.booking.change { id, lines, partySize }` | other services, size or party. Priced again under the same policy; what was paid stays paid; the new length must fit |
| `admin.booking.repeat { id, everyWeeks, count }` | up to 12 more at the same time with the same person. `{ made, clashes: [{ start, why }] }`. A visit that was booked with a credit is repeated with credits, soonest first. When they run out, the rest is not made and comes back in `clashes` with `why: "no_credit"`: nobody is asked to pay for a visit their plan covers |
| `admin.booking.say { id, what, minutes }` | `on_the_way`, `late` or `ready` to the customer |
| `admin.block.add { resourceId, start, end, note }` `admin.block.remove { id }` | time off. Over bookings it answers `conflict` with `error.bookings` |
| `admin.day.close { date, resourceId, then, reason, preview, expectCents, idem }` | owner. No new bookings that day, for everyone or one person. `then`: `keep` the visits that are booked, or `cancel` them and give everything back. `preview: true` only lists them: `{ bookings: [{ id, start, client, returnsCents }], returnsCents }`. `expectCents` is the `returnsCents` the owner was shown: another sum answers `conflict` with `error.cents` and changes nothing. The console moves visits one by one with `admin.booking.move` |
| `admin.checkout.get { bookingId }` | `{ lines, extras, paid, held, dueCents, tips, card }` |
| `admin.checkout.extra { bookingId, id or name + cents, qty }` `admin.checkout.extra.remove` | add something at the chair |
| `admin.checkout.pay { bookingId, method, tipCents, amountCents, code }` | `method`: `saved_card`, `capture_hold`, `cash`, `reader`, `link`, `gift` |
| `admin.checkout.release { bookingId }` | release a hold |
| `admin.clients { q, sort, page }` | `{ rows, total }`. For role staff: `q` of 2 characters or more, 25 rows, no spending figures |
| `admin.client.get { id }` | `{ client, vehicles, upcoming, visits, notes, photos, payments, cards, credits, vouchers, forms }`. Writes an audit row |
| `admin.client.save` `admin.client.vehicle.save` `admin.client.note.add` `admin.client.note.remove` | changing a client's email ends their sessions and tells the old address. An email or phone that another client already has answers `conflict` with `error.clientId`; the owner may then join the two records with `mergeId`: visits, money, cards, credits, notes and photos move to the one that stays |
| `admin.client.photo.add { clientId, bookingId, kind, caption, file }` `admin.client.photo.remove` | |
| `admin.visit.save { bookingId, notes, data }` | the visit record that lands in the client book |
| `admin.orders { date }` | `{ later, received, making, ready, done }` |
| `admin.order.new { ...order.start args, pay: "none" or "cash" or "reader" or "link" }` | an order taken by phone or at the counter |
| `admin.order.get { id }` | `{ order, client, payments, timeline }` |
| `admin.order.status { id, status, pay, expectCents }` | an order that is paid at pickup is paid with the same press: `pay` is `cash` or `reader`, `expectCents` what the customer was told |
| `admin.order.time { id, minutes }` | later than promised: the new time, and an email to the customer |
| `admin.order.number { }` | the next number for someone at the counter who has not ordered online, so that both stand in one line |
| `admin.stock` `admin.stock.set { id, left, soldOut, nextAt }` | |
| `admin.queue` `admin.queue.add { lane, itemId, label }` `admin.queue.step { id, status }` `admin.queue.remove { id }` `admin.queue.pause { on, reason, minutes, addMinutes }` | the live line; `pause` also stops online orders. Gift cards, packs and prepaid codes can still be bought. `addMinutes` with `on: false`: open, but every new order takes this much longer (a busy hour) |
| `admin.waits { date }` `admin.wait.remove { id }` | who is waiting for an opening on that day, those who wait over several days included |
| `admin.voucher.look { code }` `admin.voucher.redeem { code or voucherId, uses, amountCents, bookingId, orderId, lane, idem }` | gift cards, passes and prepaid codes at the counter. `voucherId` from the client's page, for someone whose phone is dead |
| `admin.purchase.new { packId or planId or lines, clientId or client, pay, idem }` | a pack or prepaid codes sold at the counter (`cash`, `reader`), or a link to pay for them. A plan needs a card, so only `link` |
| `admin.plans { status }` | who has a plan: name, plan, status, next bill, uses left |
| `admin.money.mine { from, to }` | a person's own visits, sales and tips, for whoever is signed in |

### Owner

| op | what it does |
|---|---|
| `admin.refund { paymentId, amountCents, reason, stillOwed, expectCents, idem }` | without an amount, all that is left. `stillOwed`: section 5. `expectCents`: what the owner was shown as still refundable. A refund of a gift card, pack or prepaid code first takes the same value off the voucher or the credits; if less is left, less is refunded |
| `admin.fee.waive { paymentId }` | refunds a fee, or marks it so it is never charged |
| `admin.order.cancel { id, refund }` | |
| `admin.client.photo.share { id, on, how, caption }` | `how` the client agreed: form, message or spoken. Off removes the public copy at once |
| `admin.catalog.get` `admin.catalog.save { set, add, remove }` | `set: { "services.skin-fade.priceCents": 4800, "hours.2": ["10:00","19:00"] }`, `add: { services: [...] }`, `remove: { services: ["id"] }`. Checked by `engine.normalize`. Refuses `id`, `demo`, `preview`, `demoPin`, `live`, `tz`, `currency`. The old values go in the audit row |
| `admin.vouchers { q, kind }` `admin.voucher.issue` `admin.voucher.adjust` `admin.voucher.void` `admin.voucher.resend` | resend goes only to the first recipient |
| `admin.voucher.raincheck { code or voucherId, reason: "rain" or "again", idem }` | staff, and stations. One more of the same wash or visit, on the same code, for someone whose last one went wrong: only for a use taken in the last 48 hours, once per use, and written in the audit. `{ voucher, left }` |
| `admin.money { from, to }` | `{ salesCents, refundsCents, tipsCents, taxCents, netCents, depositsHeldCents, giftOwedCents, creditsOwed, byDay, byHour, byMethod, byLine, byResource /* with tips */ }` |
| `admin.payments { from, to, status }` | rows |
| `admin.messages` | template, masked recipient, status and time, and the text as it would read with links hidden |
| `admin.credit.adjust { clientId, serviceId, delta, reason, idem }` | a free session, or taking one back. `reason`: goodwill, correction, other |
| `admin.plan.stop { id }` `admin.plan.cardLink { id }` | stops a plan at the end of its period for someone who asks in person; sends them the link to use another card |
| `admin.staff` `admin.staff.save { id, email, name, role, resourceId, active }` | switching someone off ends their sessions |
| `admin.station.open { name }` | makes this device a station: `{ session }` for 16 hours |
| `admin.clients.import { rows }` | up to 200 people from the old booking system: name, email, phone, note, tags, lastVisit. Joined by email or phone, never marked as agreeing to reminders. `{ added, updated, skipped: [{ row, why }] }` |
| `admin.export { what, from, to }` | `bookings`, `orders`, `payments` or `clients` as CSV text |
| `admin.status` | what is connected and when it last worked: payments (test or live), email, texts, the last event from Stripe, the last sweep; and `confirm`, what the shop still has to say yes to before it opens |
| `admin.audit { from, to, staffId, action }` | |
| `admin.client.export { id }` `admin.client.erase { id }` | everything held on a client; and removing it, keeping amounts and dates for the books |
| `admin.demo.reset` | demo only |

Status messages (`booking_on_the_way`, `booking_late`, `booking_ready`, `order_ready`) are queued 20 seconds ahead, and dropped if the status is undone before that. When something is paid in full, by any means, pay links still open for it are closed.

### System

`sys.sweep`: settle, then expire, `pending` bookings, orders and purchases past `hold_until` (cancel their intents, release slots and stock); place holds and charge balances that are due (a failure tells the customer, with a link to change the card, and the shop); tell the next person waiting when an opening fits them; queue nothing twice; send queued messages (a sign-in message older than 15 minutes, a reminder past its visit, or anything older than 48 hours is marked `dropped`, not sent late); deliver gift cards that are due; settle payments stuck in `processing`; remove provisional clients, old sessions, old limiter rows and message rows older than 90 days. Every step is safe to run twice and at the same time as anything else.
`sys.event { id, type, intentId, subscriptionId }`: drop if `events` has the id; otherwise settle. The event id is written in the same transaction as the result. A renewal adds that period's credits once, keyed by the invoice id.

## 10. The facade (`Core`)

`Core.init(SHOP)` returns `core`. Every method that touches data returns a promise and resolves to the operation's result (`{ ok, ... }`).

```
core.catalog()                      { shop, stock, line }. Cached; refreshed on "catalog", "stock" and "line" events
core.slots(q) core.days(q) core.next(q) core.quote(request) core.line()
core.pickup({ lines, wanted }) -> { readyAt, earliest, slots }      `order.times`
core.book.start(args)   core.order.start(args)   core.order.get(token)   core.order.cancel(token)   core.order.watch(token, fn) -> stop()
core.gift.start(args)   core.gift.check(code)    core.gift.open(code)     core.pack.start(args)   core.plan.start(args)   core.code.start(args)
core.purchase.get(token) core.purchase.cancel(token)
core.pay.mount(el, payment, { appearance, fonts, text }) -> Promise
core.pay.confirm() -> { ok, status, booking | order | purchase } | { ok: false, error }
core.pay.unmount()
core.pay.resume() -> result | null          call once on load: finishes a payment after a bank redirect
core.pay.link(token) core.pay.linkStart(token, tipCents)
core.manage.get(token) core.manage.cancel(token) core.manage.move(token, slot) core.manage.card(token) core.manage.form(token, formId, answers, signedName) core.manage.change(token, { lines, partySize })
core.stockWait(id, client)
core.wait.join(args) core.wait.get(token) core.wait.leave(token)
core.account.link(email) core.account.open(token) core.account.me() core.account.save(patch) core.account.out()   core.account.signedIn() -> bool, sync
core.account.saveVehicle(v) core.account.forgetCard(id) core.account.stopPlan() core.account.changePlan(args) core.account.planCard() core.account.again(id)
core.gallery()
core.staff.<name>(args) core.admin.<name>(args)          the console only. admin("booking.status", args) also works
core.token(name) -> token | null            reads #m= #in= #o= #g= #p= #w= #c= from the address once, removes it, keeps it for this page
core.remember(key, value) / core.recall(key)             small things on this device: last order, last vehicle size. Never contact details unless the customer ticked "remember me"
core.on(name, fn) -> off()                  "catalog" "stock" "line" "booking" "order" "account" "notice"
core.sample                                 the top-level facts that are stand-ins in a preview, for example ["hours", "policy"]. [] otherwise
core.money(cents) core.moneyExact(cents)
core.time.now() core.time.today() core.time.label(ms, style) core.time.parts(ms) core.time.toMs(date, minutes)
core.open()                                 open now, in the shop's zone
core.local.quote(request)                   sync engine quote for instant totals while choosing. The server's quote decides.
core.qr(text) -> SVG element
core.ics(booking) -> a calendar file as a data: URL
core.idem()                                 a fresh idempotency key
```

`core.shop` is the site's own `shop.js`, normalized, with the values from the catalog laid over it, thing by thing by id. So a price changed in the console shows, and fields a site added for itself are still there.

**The clock of a demo.** `?demoTime=11:20` in the address of any page opens the demo at 11:20 of the shop's day: today, or the next day on which the shop is open then (`?demoTime=2027-01-05T11:20` names the day). The clock goes on from there and is kept with the demo's data, so the site, the customer's page and the owner's console agree, with or without the parameter. A different time starts the demo again; `?demoTime=now` goes back to the real time. For showing a shop open late at night, and for pictures that can be compared. Live mode ignores it. A page that follows this rule needs nothing else: ask `core.time.now()`, never the visitor's clock.

Demo: `core.js` loads `tables.js`, `ops*.js`, `store-local.js`, `gateway-demo.js` and `seed.js` from its own folder, then runs operations in the page. Live: it loads `live.js`, which posts `{ op, args, shop }` to `SHOP.live.api` with the session token if there is one. The client session is kept in `localStorage` under `core:<shop id>:session`, the staff session in `sessionStorage` (in `localStorage` for a station and for `keep: true`).

### The payment step

`core.pay.mount(el, payment, opts)` fills `el` with:

- **live:** Stripe's Payment Element (card, Apple Pay, Google Pay), themed from `opts.appearance` and `opts.fonts`. Stripe.js is loaded from Stripe at this moment and at no other.
- **demo:** a labelled preview. It lists what would be charged now, held, and due later, then says: "Preview. Nothing is charged and no card is asked for. On the live site, the card field from Stripe appears here." It never shows a card input. With `?outcomes` in the address it also offers "Card declined" and "Bank asks for approval", so every site's error states can be seen.

`core.pay.confirm()` finishes the step (live: `stripe.confirmPayment` or `confirmSetup` with `redirect: "if_required"`; demo: `CoreGatewayDemo.finish`), then calls `pay.settle` and returns its result.

Whenever `core.mode` is `"demo"`, the payment step, the confirmation, and the manage, account, order and gift parts draw a line the site can style but not remove: "Preview. This is not sent to the shop. Nothing is booked or charged."

### Parts (`core.parts`)

Headless: semantic markup with class hooks, behaviour, focus handling and messages. No colours, no fonts, no layout. The site styles them. All wording can be replaced through `opts.text`. A site may build its own version of any part on the facade; the payment step always goes through `core.pay.mount` or `core.parts.pay`.

```
core.parts.pay(el, payment, opts)      summary lines, policy sentences, the payment step, the button, the error line. -> { promise, destroy }
core.parts.manage(el, opts)            reads #m=: the booking, cancel with the outcome shown first, move, a different card, forms to fill in
core.parts.account(el, opts)           sign in by emailed link; upcoming, past, receipts, saved cards, credits, plan, vehicles
core.parts.order(el, token, opts)      order status that updates itself
core.parts.purchase(el, token, opts)   a gift card or a prepaid code: code, QR, uses left, print
core.parts.paylink(el, opts)           reads #p=: what it is for, the tip, the payment step
core.parts.gift(el, opts)              reads #c=: a gift card, for the person who got it
core.parts.wait(el, opts)              reads #w=: a place on the waiting list, and the openings to take
core.parts.fromLink(el, opts)          the right one of the above for the link the page was opened with. One page for every emailed link
core.parts.times(el, query, opts)      the days and the free times. opts.onPick(slot, date), opts.onWait(date)
core.parts.fields(el, list, opts)      questions or a form from shop.js as fields. -> { read, check, showError }
core.parts.done(el, result, opts)      what was just booked, ordered or bought
core.parts.problem(el, error, opts)    a refusal in words, with the next free times as buttons
```

Class hooks are `c-<part>` and `c-<part>__<element>`, listed at the top of `parts.js`. Every interactive element is a real `button`, `a`, `input` or `select` with a label. Errors are announced (`role="alert"`), and focus moves to what changed.

## 11. The server

`server/http.mjs` exports `handle(request, env, deps)`; the three functions are thin wrappers.

- `POST /api` body `{ op, args, shop }`. `shop` must equal `CORE_SHOP_ID`. The caller comes from the bearer token alone: a core session, looked up by hash (`sessions`, kind `client` or `staff`), and for staff the `staff` row must be `active`, read again on every request. Builds `ctx`, runs `CoreOps.call`. Answers carry `Cache-Control: no-store`.
- `POST /stripe-webhook` raw body, 256 KB at most. `gateway.event` then `sys.event`. On a failure it answers 500, so that Stripe sends it again. An event about something the core does not know answers 200 and changes nothing.
- `POST /cron` with the header `x-cron-secret`, compared in constant time. Runs `sys.sweep`. Answers with counts only.

Rules: a request whose `Origin` is present and not in `CORE_ALLOWED_ORIGINS` gets 403; the content type must be `application/json`; the one matching origin is echoed with `Vary: Origin`, never `*`. CORS is not an access control: every rule in section 9 holds without it. `ctx.ip` is the address the hosting platform reports (`CORE_IP_HEADER`, default `cf-connecting-ip`), never a value the caller can choose; IPv6 is cut to /64; limiter keys hold a hash, not the address. One log line per request: op, caller kind, result code, milliseconds, request id. Never arguments, tokens, emails or message text.

Environment names (values are never in the repo, never in chat):

| name | what |
|---|---|
| `CORE_SHOP_ID` `CORE_SITE_URL` `CORE_ALLOWED_ORIGINS` | which shop, its address, who may call |
| `CORE_DB_URL` | the database, as the role `core_app` |
| `CORE_LINK_KEY` `CORE_CRON_SECRET` | random, 32 characters or more |
| `STRIPE_SECRET_KEY` `STRIPE_PUBLISHABLE_KEY` `STRIPE_WEBHOOK_SECRET` | the shop's own Stripe account |
| `RESEND_API_KEY` `MAIL_FROM` | optional: without them messages stay `held` and the console says "not sent: no mail service connected" |
| `TWILIO_ACCOUNT_SID` `TWILIO_AUTH_TOKEN` `TWILIO_FROM` | optional: text messages. Without them a text goes by email when there is an address, else it stays `held` |
| `SUPABASE_URL` `SUPABASE_SERVICE_ROLE_KEY` | photo storage only, used by `files.mjs` and never put in `ctx` |
| `CORE_ENV` `STRIPE_API_BASE` | tests only. An address for Stripe is used only when `CORE_ENV` is `test` and the key starts with `sk_test_` |

It fails closed: with a required value missing or too short, every request gets 500 and one fixed line.

## 12. Keeping and deleting

- `admin.client.export` returns everything held on a client as JSON.
- `admin.client.erase` answers `conflict` while there is a coming booking, an unpaid amount or an active plan. It removes notes, photos and their files, vehicles, form answers, sessions, messages and saved cards (at Stripe too); blanks the client row and the contact, notes, answers, address and visit record on their bookings and orders; and keeps bookings, orders, payments and refunds as amounts and dates.
- Never stored anywhere: a card number, an expiry or a security code typed by a person, a token, a code, a password.
- Staff notes, answers, visit notes and visit data never go into a message, a subject line, Stripe or a log. Message subjects never name a service.

## 13. Tests

- `test/engine.test.mjs`: prices, tax, tips, deposits, fees, every mode's free times, DST days, bad shop files.
- `test/store-contract.mjs`, `test/gateway-contract.mjs`: one suite each, run against both implementations.
- `test/scenarios.mjs`: named scenarios written once against a harness `{ ctx(auth), finish(intentId, outcome), clock }`.
- `test/local.test.mjs` runs the scenarios on the device store and demo gateway. `server/test/pg.test.mjs` runs the same scenarios on Postgres and a Stripe stand-in, then the server-only ones: 20 customers booking one slot at once (exactly one wins), the last item in stock, webhook signature and replay, who-may-call-what for every operation, closed tables.
- `test/browser.mjs`: the example site in Chromium, demo mode, the five customer tasks and the console.

Run everything with `bash sites/core/test/run.sh`.

## 14. Words

Everything a customer or the owner reads is plain: short sentences, the number in the sentence, no slogans, no exclamation marks, no long dashes. Say what happened and what to do next: "That time was just taken. Here are the next three."

## 15. What was added on December 22

After the thirteen new designs were drawn, their needs were checked against this contract. The additions are in the sections above. Listed once more by file, for whoever built the first version:

- `engine.js`: `order: null`, `items[].sell`, `dates`, `only.outside`, `lastStart` by weekday, `dayPool`, `times`, `order.perAheadMinutes`, `live_queue.addMinutes`, bundles, sold-out options, `graceMinutes`, `releaseOn`, map questions, `each` and `all` in `slots`, `off` in `publicConfig`.
- `ops.js`: stations, `keep`, `lang` in person, `expectCents`.
- `ops-pay.js`: closing open links when something is paid in full.
- `ops-book.js`: `each` and `all`, `manage.change`, staff bookings on any five minutes with only a first name.
- `ops-order.js`: `order.times`, `stock.wait`, `admin.order.get`, `.time`, `.number`, `addMinutes`, sold-out options, `countedAt` in the public stock.
- `ops-extras.js`: `gift.open`, `sign`, no email for the other person, `voucherId`, `admin.purchase.new`, `admin.credit.adjust`, `admin.plans`, `admin.plan.stop`, `admin.plan.cardLink`.
- `ops-account.js`, `ops-clients.js`: `account.again` with `lastCents`, `admin.clients.import`, number plates in the client search.
- `ops-staff.js`: `outcomes`, `admin.booking.edit`, `.send`, `admin.day.close`, `error.bookings`, `idem` and `expectCents` at the checkout, the hold let go on arrival, status messages 20 seconds ahead.
- `ops-owner.js`, `seed.js`: `admin.money.mine`, `admin.export`, `admin.status`, `admin.station.open`, `idem` and `expectCents` on refunds, the `seed` hints; in a preview of a real shop every sample person is called "Sample client 1" and so on, and nothing reads as if the shop had written it.
- `core.js`: `core.pickup`, `core.gift.open`, `core.manage.change`, `core.stockWait`, `core.token("c")`, own fields kept in `core.shop`, where the staff session is kept.

A preview of a real shop that has not named its people may have a neutral chair, bay or table in `sample.resources` ("The chair"). A person is never made up.

## 16. Decided after the first build

Questions the first builders raised, settled. The rules are in the sections above; here is who has to act.

- `engine.js`: a credit pays for the service itself, not for its size and options; bundles add up and are listed in `discounts`; `perAheadMinutes` counts only orders due before this one (sort them by when they are due and walk: an order counts when it is due no later than the time reached so far), and `line().ahead` is the same number; a session's slots carry `kind` and `priceCents`; no question, form field or visit field may be called `card`, `number`, `cvc`, `cvv`, `exp` or `expiry`; the last four characters in `gift_sent`; `links.gift` with `#c=` in `gift_delivery`.
- `tables.js`, `schema.sql`: `cards.guest`.
- `ops.js`: stations (role, `station: true` in `register` and `list`, refused everywhere else, 16 hours), `keep` and `sessions.idle_minutes`, `lang` in person; wrong codes typed by signed-in staff count against that person and not against the shop's address, which the customers on its Wi-Fi share; `compose` gives the engine what the two gift messages need.
- `ops-pay.js`: `guest` cards and the sweep that forgets them; a try is counted by `attemptId`; a message waits for its `send_after` however far ahead that is.
- `gateway-demo.js`, `gateway-stripe.mjs`: `attemptId`; in the demo too a new card pays an open plan bill at once. The shared suite sends the same `meta` when it repeats a call.
- `ops-extras.js`: `admin.voucher.look` and `admin.voucher.redeem` are open to stations.
- `ops-account.js`, `ops-clients.js`: `guest` cards are left out of the account, refused by `cardId`, and marked in the client book.
- `ops-book.js`: a plan's `perDay` holds when a visit is moved.
- `ops-order.js`: staff may sell an item with `sell: false`; stations may work the orders, the stock and the line.
- `ops-staff.js`: `expectCents` on `admin.day.close`.
- `engine.js`, `ops-owner.js`: `confirm`.
- `ops-extras.js`: `postal` on `pack.start` and `plan.start`, `admin.voucher.raincheck`.
- `ops-book.js`, `tables.js`, `schema.sql`: `until` on `wait.join` (`waits.until_day`).
- `ops-staff.js`: `admin.booking.repeat` books with the plan or pack credit when the first visit did, and lists what has no credit left as `no_credit`.
- `seed.js`: `seed.load` for timed sessions and for tables by the clock, `seed.line`. In a preview of a real shop: past visits at today's prices, sample people by number, notes that begin with "Sample note", and never one of the shop's photos on a sample person.
- `ops-book.js`, `parts.js`: `moving` on the three `slots` operations, and changing how many people come (`manage.change`) in the manage part.
- `http.mjs`: a photo's body may be 7 MB (5 MB as it was, a third more as text). Messages that are due are sent right after a sign-in link or a staff code is asked for.
