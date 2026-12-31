# The business core: contract

Version 2. Every site in `sites/` uses this one core for bookings, orders, payments and the client book.
This file is the contract between a site and the core, and between the parts of the core.
Building a page? Read sections 3 and 10. The rest is to look things up.
If the code and this file disagree, fix one of them in the same change.

The go-live steps are in `README.md`.

## 1. The idea

1. A site includes `shop.js`, the engine and the core, and calls `Core.init(SHOP)`. It never talks to Stripe or a database itself.
2. The rules (prices, deposits, fees, free times) are written once, in `engine.js`, as pure functions.
3. The operations (take a booking, charge a card, refund, add a client note) are written once, in `ops-*.js`, against a small storage interface and a small payment interface.
4. **Demo:** the operations run in the page, on device storage, with a payment stand-in that charges nothing and never asks for card details.
5. **Live:** the same operations run on the server, on Postgres, with Stripe.
6. **One deployment serves one shop.** Each business has its own database project and its own Stripe account, in its own name.

The same tests run against both modes.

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
  parts.js          CoreParts       headless parts: free times, payment step, manage a booking, client account, order, gift
  qr.js             CoreQR          text to QR code (SVG)
  console/          the owner console, global CoreConsole. Every site has a small owner.html that loads it,
                    and its own owner.webmanifest and icons.
  kit/              CoreKit         two optional helpers for a site's look: gl.js (one drawing surface on the graphics chip), move.js (moving from one step to the next)
  example/          a bare site wired to the core, no design. Copy the wiring, not the look.
  test/             node tests, browser walks, the shared suites (section 13)
  tools/            check-static.mjs, package.sh (a folder that works by itself), seed-sql.mjs
  server/           schema.sql, store-pg.mjs, gateway-stripe.mjs, http.mjs, mail.mjs, files.mjs, functions/, test/
```

`server/` is never served. Files in `server/`, `test/` and `tools/` are ES modules (`.mjs`) and run in Node 22 and Deno only. The showcase build leaves out every folder named `server`, `test` and `tools`.

### Script rules (every `.js` file in `sites/core/` outside `server/`, `test/`, `tools/`)

- A classic script, wrapped: `(function (root) { "use strict"; ... })(typeof globalThis !== "undefined" ? globalThis : this);`
- Attaches exactly one global (named above), or calls `CoreOps.register(...)`. No `import`, no `export`.
- Runs unchanged in a browser, in Node 22 and in Deno. So: no `window` or `document` at load time, web-standard APIs only (`fetch`, `crypto.subtle`, `crypto.getRandomValues`, `Intl`, `URL`, `TextEncoder`). `core.js`, `parts.js`, `live.js`, `console/` and `kit/` may use the DOM inside functions.
- ES2020. No dependencies. No build step.
- Node and Deno load them for their side effect: `import "../engine.js"; const E = globalThis.CoreEngine;`
- **Text goes on a page with `textContent`, `createElement` and `setAttribute` only.** `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` and `srcdoc` are never given a value that came from a view, the catalog, device storage or the address bar. Links are built only from `https:`, `tel:`, `mailto:`, `sms:` and same-site paths.

## 3. What a site does

```html
<script defer src="shop.js"></script>
<script defer src="../core/engine.js"></script>
<script defer src="../core/core.js"></script>
<script defer src="app.js"></script>
```

```js
const core = Core.init(window.SHOP);  // sync. Throws a readable Error if shop.js is wrong.
core.mode                       // "demo" | "live"
core.shop                       // the normalized shop (section 4), read-only. Paint the page from it at once.
await core.ready();             // live: catalog fetched. demo: device storage loaded, sample activity of today and the next days there (the rest follows by itself).
```

`core.js` loads everything else itself. A page that shows a part (section 10) the moment it opens may load `../core/parts.js` with a tag of its own, before `app.js`.

A booking, from the choice to the confirmation:

```js
const lines = [{ id: "skin-fade", qty: 1, options: ["beard"], variants: {} }];

core.local.quote({ kind: "booking", lines });   // at once: { ok, totalCents, dueNowCents, policy: { type, sentences }, ... }
await core.days({ lines, count: 14 });   // { ok, days: [{ date, open, left, reason, message }] }
await core.slots({ lines, date });   // { ok, date, slots: [{ start, end, resourceId, left, label }], reason, message }

const idem = core.idem();   // one for each thing the customer is making. The same one when they press again.
const made = await core.book.start({
  lines, slot, client: { name, email },   // the slot as it came
  agreed: true,   // they were shown quote.policy.sentences and went ahead
  idem
});
if (!made.ok) core.parts.problem(box, made.error, { onNext: (slot) => again(slot) });   // { code, message, field }. "slot_taken" brings error.next
else if (!made.payment) core.parts.done(box, made);   // nothing to pay: it is confirmed already
else {
  const step = core.parts.pay(box, made.payment, { quote: made.quote, what: "booking", token: made.token });
  const paid = await step.promise;   // null: closed before it was paid
  if (paid && paid.ok) core.parts.done(box, paid, { token: made.token });
}

const back = await core.pay.resume();   // once, when the page opens: back from a bank's own page, or null
```

An order (`core.pickup`, `core.order.start`), a gift card, a pack, a plan and prepaid codes go the same way: `*.start` answers `{ ok, quote, payment, token }` with `booking`, `order` or `purchase`, and `payment` is null when there is nothing to do. `token` is the customer's own link to it.

A real business in preview (`preview: true`) keeps every fact it has not confirmed as `null`. To let its booking or ordering run anyway, `sample` may hold stand-ins for whole top-level fields. `Core.init` lays them over the nulls, only while `preview` is true and `live` is null, and `core.sample` lists which ones (`["hours", "policy"]`). Wherever one of them shows, the page says so next to it ("Preview: sample times until the shop confirms its hours"). The parts draw that line themselves. Prices, names, reviews and people are never stand-ins; a shop that has not named its people may have a neutral chair, bay or table in `sample.resources` ("The chair").

Rules for sites:

- **Render from `core.shop` and `core.catalog()`**, never from a second copy of the facts. Re-render on `core.on("catalog")`: a price changed in the console shows on the site.
- The static HTML must still show names, prices and hours with JavaScript off. `node sites/core/tools/check-static.mjs sites/<id>` fails if a service or item name, a price or an hours row in `shop.js` is missing from `index.html`, if a page lacks `noindex, nofollow`, or if a script breaks the text rule above.
- All times come from the shop's time zone (`core.time`), never from the visitor's clock.
- Money is whole cents everywhere. Show it with `core.money(cents)`.
- Ask for the ZIP before selling a pack or a plan for a service done at the customer's address, and send it as `postal`.
- What a page hides, it hides with the `hidden` attribute, and its CSS has `[hidden] { display: none !important; }`: a `display` of your own beats the attribute.
- Never draw a card form. The payment step is `core.pay.mount(...)` or `core.parts.pay(...)`.
- A demo site (`demo: true`) shows its demo bar on every screen with sample facts.
- `Core.init` throws if `live` is null and both `demo` and `preview` are false.
- Pages that read a link token (after the `#`) carry `<meta name="referrer" content="no-referrer">`.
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
  confirm: {},                     // what the shop still has to say yes to: { prices: false, hours: false, cards: false }. While one is false, normalize refuses preview: false. admin.status lists them
  tz: "America/Los_Angeles",       // required
  currency: "USD", locale: "en-US",
  phone: null, phoneLabel: null, email: null,   // null hides the matching UI. Never fill a null with a guess.
  address: null,                   // { line1, line2, city, region, postal }
  mapsUrl: null, privacyUrl: null, // https only. privacyUrl is required when live is set.
  reviewUrl: null,                 // https. Where a customer can leave a review. Set: a thank-you the day after a visit carries it.
  texts: false,                    // true: the shop has a texting service connected. While false a site says "we'll email you", never "text".
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },   // which page of the site opens each emailed link. `wait` too; without it, the manage page

  hours: { 0: null, 1: null, 2: ["10:00","19:00"], 5: [["11:00","14:30"],["17:00","22:00"]] },   // one range or a list of ranges. "24:00" and later ("26:00") mean after midnight.
  closed: ["2026-12-25"],          // whole days, YYYY-MM-DD
  hoursOn: { "2026-12-24": ["10:00","14:00"] },   // one-off hours for a date

  // What can be occupied: people, tables, vans, bays, rooms.
  resources: [
    { id: "ana", kind: "staff", name: "Ana", services: ["skin-fade"], hours: { /* same shape. Lists every day they work: a day left out is a day off */ }, off: ["2026-12-30"],
      priceCents: { "skin-fade": 5000 },   // this person's own price for a service
      seats: { min: 2, max: 4 },   // kind "table"
      zoneDays: { 1: ["north"], 2: ["south"] },  // kind "van": the zones it works on each weekday
      color: "#0a5a5a" }
  ],
  zones: [ { id: "north", name: "Torrance", zips: ["90501", "9050"] } ],   // full ZIPs or prefixes; the longest match wins

  // Price tables shared by services, for example vehicle size.
  variants: [ { id: "size", name: "Vehicle", choices: [ { id: "sedan", name: "Sedan or coupe", addCents: 0, addMinutes: 0 } ] } ],

  services: [ {
    id: "skin-fade",               // required, stable
    name: "Skin fade",             // required
    group: "Cuts", desc: "", includes: [],
    minutes: 45, priceCents: 4500, // required. A real shop may leave a price null until it gives one: the page shows a note and quote answers not_ready
    from: false,                   // true: the price is a starting price. The page says "from".
    mode: "appointment",           // see "Modes" below
    resourceKind: "staff",         // which kind of resource it occupies. default "staff"
    resources: ["ana"],            // only these can do it. default: every resource of that kind whose own list allows it
    buffer: { before: 0, after: 5 },
    options: ["beard"],            // add-ons offered with it
    groups: [ { id: "finish", name: "Finish", min: 0, max: 1, options: ["a","b"] } ],   // choice rules over options
    variants: ["size"], variantAdds: { suv: { addCents: 3000, addMinutes: 30 } },   // this service's own add for a choice
    qty: { min: 20, max: 300, step: 5, label: "guests" },   // how many one line may have. default 1 to 10; for sessions 1 to capacity
    tiers: [[20, 2400], [50, 2200], [100, 2000]],   // the price each, by quantity. Replaces priceCents from that quantity up
    only: { days: [6], from: "06:00", to: "08:00", outside: false /* true: open in this window although the weekly hours say closed. Never on a closed day, a day off or a date in hoursOn */ },
    dates: { from: "2027-01-02", until: "2027-01-06" },   // sold only between these days. Items may have it too
    questions: [ { id: "plate", label: "License plate", type: "text", required: false } ],  // type: text | long | choice | number | check | map
                                   // map: parts: [{ id, name }], marks: [{ id, name }]. The answer is { <part id>: <mark id> }, at most 40. With neither, the site draws the picture and knows its own places
                                   // visitFields and forms use the same types. No question, field, part or mark may be called card, number, cvc, cvv, exp, expiry or cardnumber: the server refuses those names
    policy: { /* with a type: instead of the shop's. Without one: laid over it */ },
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
             days: null, tags: [], hidden: false,   // days: sold only on these weekdays
             sell: true } ],       // false: on the menu, but not sold online
  pools: [ { id: "rolls", name: "rolls", stock: 60, showLeft: true } ],
  order: { leadMinutes: 15, slotMinutes: 10, perSlot: 6, baseMinutes: 10, perItemMinutes: 1, minCents: 0, maxCents: 50000, maxQty: 20,
           perAheadMinutes: 0 /* added for each order still to be made that is due before this one */,
           holdMinutes: 5, aheadDays: 1, firstNumber: null /* first order number of the day */, hours: null /* default: shop hours */ },
                                   // order: null = no online orders: order.start and order.times answer not_ready, the counter still sells. Left out: these defaults

  tax: { percent: 7.75, on: ["items"] },   // "items" | "services". Gift cards are never taxed.
  tips: { percents: [15, 18, 20] },
  booking: { slotMinutes: 15, leadMinutes: 60, horizonDays: 30, holdMinutes: 10, moveHours: null /* default: cancelHours */, moves: 2,
             travelMinutes: 0 /* vans: added before each job */, contact: "email" /* "email" | "phone" | "either": what a customer must give */,
             maxUpcoming: 4 /* per customer, when nothing is paid or saved */,
             pictures: { max: 3 /* 1 to 6 */, ask: "Pictures of what you want" } /* a customer may add pictures to a confirmed booking. Left out: not there at all */ },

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
    withCredit: { lateFee: { cents: 1200 }, noShow: { cents: 1200 } }   // instead, when paid with a pack or a plan
  },

  gift: { amountsCents: [5000, 10000, 15000], minCents: 2500, maxCents: 50000, services: [], designs: [ { id: "plain", name: "Plain" } ], expiresDays: null },
  packs: [ { id: "five", name: "Five sessions", priceCents: 12000, serviceId: "session", count: 5, expiresDays: 180, asCode: false /* true: one code with 5 uses */ } ],
  plans: [ { id: "monthly", name: "Monthly", priceCents: 8900, interval: "month", serviceId: "session", perPeriod: 8 /* null = no limit */,
             perDay: 1, asCode: false /* true: a pass code, scanned at the counter */, includes: [] } ],
  codes: [ { code: "FIRST10", percent: 10, on: "any", minCents: 0, until: null, once: true } ],   // or cents: 500. on: "any" (services, items, packs and prepaid codes), "booking", "order" or "code" (prepaid codes only). Never gift cards or plans. A demo's codes. Live codes live on the server.
  deals: [ { id: "early", name: "Early bird", percent: 20, on: "items", days: [1,2,3,4,5], from: "07:00", to: "09:00" } ],   // or cents. Applied by itself, by the time of purchase (orders, codes) or of the visit (bookings)
                                   // or bundle: { group: "Pan dulce" or items: [ids], count: 12, cents: 2700 }: any 12 of them for this price, dearest first, as often as it fits. A bundle is a price: different bundles in one order all count, a piece in one of them at most
  passes: { selfRefund: true, prefix: "SKY" },   // prepaid codes for items (car washes)
  queue: { lanes: [ { id: "paid", name: "Paid ahead" } ], perItemMinutes: 6, sample: true },   // shops with a live line

  visitFields: [ { id: "found", label: "What I found", type: "long", toClient: false } ],   // what staff fill in after a visit. toClient: the client sees it in their account
  forms: [ { id: "intake", name: "Health form", version: 1, sign: true, fields: [ { id: "allergies", label: "Any allergies?", type: "long", required: true } ] } ],
  preferences: [ { id: "no-scent", label: "No air freshener" } ],   // yes or no choices a client keeps in their account. Staff see them at check-in
  words: { visit: "visit" },   // another word for a visit, in small letters ("drop-off" at a car shop). The terms, the pages and the messages use it: "The rest is due at your drop-off."
  alerts: { email: null, on: ["booking", "cancel", "order"] },   // who at the shop is told. "booking": also moved, changed and waiting. "cancel": orders too. "order": also gifts, packs, plans and codes. Trouble with money or stock is always told. Never public
  seed: { busy: 0.65, clients: 50, gifts: 12, waits: 2 },   // hints for the sample activity of a demo: share of the day that is booked, and how many of each
                                   //   The first service on the list keeps a time today or tomorrow and, where the day has room, on each of the next three days (one van alone: from tomorrow on, today is for its stops),
                                   //   and has a full day or two further on, unless busy is under 0.2
                                   // load: how full the day is, start by start. A session: { <service id>: { weekday: [0.1, 0.35, ...], weekend: [...] } }, in the order of the schedule.
                                   //   Tables, chairs: { <service id>: { weekday: { "17:30": 0.2, "19:00": 0.95, "21:00": 0.3 }, weekend: {...} } }, the times in between are worked out
                                   // line: { serving: 46, waiting: 5 }: the order being made when the demo opens and how many are behind it (today, while the shop is open). With lanes and no
                                   //   line, one car stands in the first lane and three or four in each of the others
                                   // words: ["Same as last time."]: six to ten lines as this shop's customers type them with a booking or an order. Or by service, with "*" for the
                                   //   rest: { <service id>: [...], orders: [...], "*": [...] }. Without them only lines that suit any shop are used
                                   // answers: { <field id>: ["Skin up to 1.5", ...] }: what stands in a visit field, a question or a form field. Or by service: { <field id>: { <service id>: [...], "*": [...] } },
                                   //   and [] or a missing "*" leaves it empty for that work, as null in a list does for one visit. Lists are read at the same place for one person, so the third
                                   //   "sides" goes with the third "top". A field without its own answers gets one only where its label, choices, min or max say what fits, else it stays empty
                                   // notes: { visit: [...] (or by service), client: [...], tags: [...], extra: ["Styling clay", 1800] or null, reason: "..." }: what the staff writes, instead of the lines of the trade
                                   // skip: ["art"]: services nobody books by themselves
                                   // zones[].city: the town of a zone, for a shop outside Los Angeles and Orange County. Without it a sample address there has no town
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

Extra fields by mode. `table`: `minutesByParty: [[2,90],[4,105],[8,120]]`, `partyMin`, `partyMax`, `lastStart` (one time, or by weekday `{ 0: "20:30", 5: "22:30" }`; with it a table may be kept past closing, without it the visit ends by closing; with lunch and dinner hours, only the ones the last start is in may run over). `session`: `capacity`, `schedule: [{ days: [1,2], starts: ["10:00","11:30"], label: "Quiet", priceCents }]`. `day`: `perDay`, `leadDays`, `dayPool` (services with the same pool share its places, and must have the same `perDay`), `times: ["11:00", "11:30"]` (the hours to choose from; the slot then starts at that time, and the day still gives one place). `days`: `days`, `dropOff`, `pickUp`. A `days` service with `options` or `variants` may add whole days with `addDays`.

All lines of one booking must share a mode and a resource kind (`mixed_lines` otherwise).

For `session` and `day` the resource id is made by the engine: `session:<service id>` and `day:<service id>` (`day:<dayPool>` for a pool), with `capacity` units (`perDay` for `day`). With no `resourceId` the shop picks a free person, at the price the customer was shown.

## 5. The engine (`CoreEngine`)

Pure. No storage, no network, no `Date.now()` (the caller passes `nowMs`). Same answers in the page and on the server.

```
normalize(SHOP) -> config    throws Error("shop.js: services[2].priceCents must be whole cents")
publicConfig(config) -> the part a visitor may see (an allow-list: never codes, console, confirm, demoPin, live, visitFields, alerts, seed)
money(cents, config) -> "$45"  ("$45.50" when not whole)    moneyExact(cents, config) -> "$45.00"
time.parts(ms, tz) -> { date: "YYYY-MM-DD", minutes, dow, y, m, d, hh, mm }
time.toMs(date, minutes, tz) -> ms    DST-safe: a missing local time moves forward, a repeated one takes the first. minutes may pass 1440.
time.addDays(date, n) -> date    time.today(tz, nowMs) -> date
time.label(ms, tz, locale, style) -> text    style: "time" 2:30 PM | "day" Tue, Jan 5 | "date" January 5, 2027 | "full" Tue, Jan 5 at 2:30 PM
hoursOn(config, date) -> [[fromMinutes, toMinutes], ...]    weekly hours, one-off hours and closed days applied
open(config, nowMs) -> { open, until, next, label }    "Open until 7 PM" | "Closed. Opens Tuesday at 10 AM"
zoneFor(config, postal) -> zone id | null

quote(config, request, facts) -> quote
need(config, request) -> { mode, minutes, before, after, resourceKind, resourceIds, units, zone, days }
slots(config, query, state, nowMs) -> { date, slots: [{ start, end, resourceId, left, label }], reason }    a session's slot also has kind (the schedule entry's label, or null) and priceCents
days(config, query, state, nowMs) -> [{ date, open, left, reason }] | { ok: false, error }
place(config, request, state, nowMs) -> { ok, start_at, end_at, resource_id, reservations: [...] } | { ok: false, code, message, field, reason }
pickup(config, lines, state, nowMs, wanted) -> { ok, readyAt, earliest, slots } | { ok: false, code }
line(config, state, nowMs) -> { serving, next, ahead, readyAt, paused } | { lanes: [{ id, name, cars, waitMinutes }], paused }
cancelOutcome(booking, payments, nowMs, config, by, card) -> { free, feeCents, fromDepositCents, fromGiftCents, fromHoldCents, chargeCents, refundCents, refundTipCents, releaseHold, returnCredit, returnGiftCents, sentence }
                                              by "shop": everything goes back. card (optional): { brand, last4 } of the booking's card, which the sentence then names. releaseHold is also true for what is left of another hold after the fee
noShowOutcome(booking, payments, config, card) -> the same without `free`
feeOutcome(booking, payments) -> { feeCents, from, last4, waived } | null    what became of the fee: "Views" in section 9
termsToday(booking, payments, nowMs, config, card) -> { now, later, cancel }    the agreed terms as they read at this moment
cardTerms(booking, payments, nowMs, config) -> { now, later, cancel }    next to a step that only saves another card for a visit
planCardTerms({ priceCents, nextCents, interval, nextAt, unpaid }, config) -> { now, later, cancel }    the same for a plan
cardName(card) -> "Visa ending 4242" | ""    visitWord(config) -> words.visit
due(subject, payments) -> { totalCents, extrasCents, paidCents, heldCents, refundedCents, giftCents, creditCents, dueCents }
week(config) -> [{ dow, name, ranges, text }]    the weekly hours in words: "10 AM to 7 PM", "Closed"
message(template, data, config) -> { subject, text, sms }    templates: their names
```

`normalize` returns a new object and never changes its input. Giving it its own output changes nothing. It fills every default above, turns `hours`, `hoursOn` and resource hours into lists of minute ranges (`hours[2] = [[600, 1140]]`, `[]` when closed), turns `policy: null` into `{ type: "none" }`, and adds `config.index` (`services`, `items`, `options`, `resources`, `variants`, `zones`, `plans`, `packs`, `forms`, each by id). A service's own `policy` with a `type` stands alone; without a `type` its fields are laid over the shop's. Fields it does not know are kept as they are, so a site can add its own. `seed` is checked, not filled in. A copy of a config with `counter: true` gives the rules for staff (section 9) for that one call.

`state` is what already exists: `{ reservations: [{ resource_id, start_at, end_at, units, capacity }], orders: [{ pickup_at, status, number }], stock: { itemId: { left, sold_out } }, live_queue }`. Only active rows are passed in.

A `query` is a request (below) plus `date` (for `slots`) or `from` and `count` (for `days`), and optionally `resourceId`, `each: true` (one slot for every start and every person or table that is free then, not just the first) and `all: true` (also the starts still to come that are taken or full, with `left: 0`). `reason`, when there are no slots: `closed`, `full`, `short_day`, `too_soon`, `too_far`, `out_of_area`, `not_that_day`.

`short_day`: the shop is open and time is left, but not enough of it for this much work, whoever else has booked: three hours at 4 PM when closing is at 6, or a holiday with short hours. It is the only one that brings a `message`, made for that day: "That takes three hours, and we close at 6 PM that day." Show it as it is, and offer another day or less work, not the waiting list, because nobody cancelling would help. A day with a free time never says it, and a day whose hours are long enough but taken says `full`. `place` refuses such a time with the code `closed`, `reason: "short_day"` and the same sentence.

`pickup` adds `perAheadMinutes` for each order still to be made that is due no later than the time reached so far, walking through them by when they are due; `line().ahead` counts the same orders (more in section 6, "What `ahead` counts"). `queue.addMinutes` (section 9) comes on top.

### Request and quote

```
request = {
  kind: "booking" | "order" | "gift" | "pack" | "plan" | "code",
  lines: [{ id, qty: 1, options: [ids], variants: { variantId: choiceId }, note }],
  partySize, slot: { start, resourceId }, zone, postal,
  tipCents | tipPercent, code, giftCode, useCredit,
  amountCents    // kind "gift" with a custom amount
}
facts = { nowMs,    // required
          gift: { balanceCents, serviceId } | null, credits: [{ serviceId, left }], plan: { id, serviceId, left /* null = no limit */ } | null,
          codeUsedBefore: bool, code: { ...definition } | null,    // code: the live definition when there is one, else config.codes is used
          bookedAt }    // a new quote for a booking that exists: when it was made, so that graceMinutes does not start again

quote = {
  ok: true, kind,
  lines: [{ id, name, qty, unitCents, totalCents, minutes, options: [{ id, name, cents }], variants: [{ id, choice, name, cents }], note }],
  minutes, days,
  subtotalCents, discountCents, discountLabel /* all labels in one line; better list */, discounts: [{ kind: "bundle" | "deal" | "code", id, label, cents }],
  discountCode,    // the code, when it is the one that counted. Only then is its use written down
  taxCents, tipCents, totalCents,    // totalCents = dueNowCents + dueLaterCents + giftCents + creditCents, always
  giftCents,    // paid from a gift card, when confirmed
  creditCents, creditUsed: { serviceId, count, source: "plan" | "credits" } | null,    // paid with a pack or plan credit
  dueNowCents,    // charged at the payment step
  holdCents, holdWhen: "now" | "later" | null, holdAt,    // held on the card, not charged
  dueLaterCents, balanceAt,    // due at the visit, or charged to the saved card at balanceAt (ms) when the policy says so
  policy: { type, depositCents, holdCents, releaseOn, cancelHours, cancelBy /* ms or null */, lateFeeCents, noShowFeeCents, needsCard,
            sentences: { now, later, cancel } }
} | { ok: false, error: { code, message, field } }
```

Money rules, in order: line totals (`(unit price by tier + variants + options) x qty`, then `flat` options once) -> bundles (a price, not a discount: each one that fits counts, as often as it fits; a piece is in one bundle at most, by its base price, and its options are paid on top) -> the discount (a code or one other deal, whichever takes more off, never both; on what is in no bundle, never on tax or tip) -> tax (on taxable lines after discount, rounded half up, once per quote) -> tip (percent of subtotal minus discount) -> total -> credit (it pays for the service itself, with its tax, whoever does it; a bigger size and options are paid on top, and so is a tip) -> what is due now by policy -> gift card (first against what is due now, then against what is due later).

- `deposit`: `dueNow` = the deposit (percent of subtotal minus discount, or fixed, never above the total). The card is saved for the balance.
- `card`: `dueNow` = 0. A card is saved. Nothing is charged unless a fee applies later.
- `hold`: `dueNow` = 0, `holdCents` is authorized. When the visit starts within 5 days the hold is placed at the payment step (`holdWhen: "now"`). Otherwise the card is saved now and the hold is placed `holdLeadHours` before (`"later"`, `holdAt`; at most 96 hours). Bank holds last 5 to 7 days, so it is never placed earlier.
- `prepay`: `dueNow` = total. Orders, gift cards, packs, codes and plans are always prepay.
- `none`: no payment step.
- `policy.under` replaces the policy when the total is below `under.cents`. Lines with different policies: the strictest wins (`prepay`, `deposit`, `hold`, `card`, `none`).
- A card can not be charged less than 50 cents. When a gift card would leave 1 to 49 cents, the gift card pays less so that the card pays 50.
- A total of 0 with `deposit` or `prepay` needs no payment step.
- `code.minCents` and `order.minCents` look at the subtotal, before bundles and discounts. A tie between a code and a deal goes to the deal, and the code is not used up.
- A gift card for a service covers one place of it at today's price, or nothing when a credit covers every place already.
- A plan or a pack credit covers as many of a line's places as it has left (a plan: its `perDay` and `perPeriod`); the rest are at the normal price.
- Bounds, checked by `quote`: `qty` within the line's `qty` (whole steps, else `bad_request`; more than `order.maxQty` pieces in one order: `max_order`), at most 40 lines, `partySize` within the service's limits, `tipCents` 0 to the subtotal, `tipPercent` 0 to 100, gift amounts within `gift.minCents` and `gift.maxCents`.

`message(template, data, config)` owns every word that is sent. Templates, with what `data` carries (every one also gets `firstName`, `ref`, `links`, and `lang` for a site with words of its own: the engine writes English). A piece that is missing leaves its line out.

| template | data |
|---|---|
| `booking_confirmed` `booking_moved` `booking_reminder` | `when`, `who`, `where`, `lines`, `money` (label and amount rows), `policy.sentences`, `forms` still to fill in, `bring` |
| `booking_cancelled` | `when`, `outcome` (the sentence from `cancelOutcome`), `by` |
| `booking_on_the_way` `booking_late` `booking_ready` | `minutes`; `pickup`: it is their vehicle that is ready |
| `hold_placed` `hold_failed` `balance_failed` `plan_failed` | `cents`, `when`, `reason` |
| `payment_link` `receipt` `fee_charged` `refund` | `cents`, `money`, `reason`, `card` (brand and last four); `byHand` on a refund the shop gives back itself; `waiting` on a refund that waits for the shop's balance: it is on its way and takes longer, and a customer never reads why |
| `order_received` `order_ready` `order_cancelled` | `number`, `readyAt`, `lines`, `money`, `payBy`: `pickup` or `link` when it is not paid yet |
| `gift_delivery` `gift_sent` `code_ready` | `from`, `to`, `message`, `shown` (the code), `cents` or `service`, `expiresAt`. The person who gets a gift also gets `links.gift` with `#c=`. The buyer's `gift_sent` names the last four characters, never the code |
| `stock_back` | `service` (the item), `links.order` or `links.site` |
| `order_late` | `number`, `readyAt`, `where`, `links.order` |
| `sign_in` `staff_code` `email_changed` | `code` |
| `wait_open` `come_back` `thanks` | `service`, `when`; `wait_open` also `links.wait` |
| `owner_alert` | `what`, `when`, `who`, `cents`. The codes for `what` are in `ALERTS` in `engine.js`; an unknown one reads "Something needs a look" |

`links` is `{ manage, account, order, gift, pass, pay, wait, site }`, only the ones that exist. `sms` is the same message in one or two short sentences with one link.

**The terms follow the clock.** What was agreed stays on the booking, and staff see it as it was. The views for the customer (`manage.get`, `account.me`) give `quote.policy.sentences` as they are true now, from `termsToday`: once the free time to cancel is over, "The free time to cancel ended Thu, Dec 24 at 9:00 AM. Canceling now costs $65, charged to Visa ending 4242." So show them as they come, and do not keep an old copy. Wherever a fee or a charge to a saved card is announced and the card is known, it is named.

**A step that only saves another card says so.** `manage.card` and `account.plan.card` come with "Nothing is charged now." and what the card is for from then on: "From now on this card is used for the rest of $125 after your visit and a late fee, if one applies.", or "From now on this card is used for your plan: $69 a month, next on Thu, Jan 21." One exception, and it is said: a plan whose last bill is unpaid is billed on the new card at once. Do not replace or hide these sentences.

The three `policy.sentences` are complete, with the numbers in them. A site may write its own wording, but must not leave any number out. A length of time reads in hours up to 47 and in days from 48 on.

### Cancelling and no-shows

- `cancelBy` is `cancelHours` before the visit, or `graceMinutes` after booking when that is later, and never after the visit starts.
- Up to `cancelBy`: free. The deposit is refunded in full, a hold is released, a credit goes back, a gift card gets its money back.
- After `cancelBy`: the late fee applies. It is taken from the deposit first, then from the gift card it was paid with, then from a hold, then charged to the card saved for that booking (a part under 50 cents is dropped). Anything left of the deposit is refunded. A credit used is not returned.
- Moving: up to its `cancelBy`, a booking gets a new one worked out from the new time. Moved by the customer after its `cancelBy`, it keeps the old one, so it still owes the late fee if it is then cancelled. Moved by the shop, the customer gets the later of the two. A hold or a balance that was due before the visit moves with it.
- A customer can move `booking.moves` times, until `booking.moveHours` before the visit (default: `cancelHours`, and the grace minutes count here too), and only to a time that costs the same; a visit paid with a credit may go to any price. The shop can always move, and the price stays.
- A visit paid by a plan can not be moved to a day on which the plan's `perDay` is already used up, by anyone (`conflict`, with the reason in words).
- One fee per booking, ever. A fee the owner let go, waived or refunded is not charged again.
- When the shop cancels, everything goes back and there is no fee.
- **Money given back: is it still to be paid?** What the owner says counts at any time, for visits and orders: `stillOwed: true`, they pay it another way; `stillOwed: false`, the shop owes them this. When the owner says nothing:
  - a visit that has not happened yet: still to be paid, its deposit went back;
  - an order given back in part before pickup: not owed, something was missing or wrong;
  - an order given back in full and not canceled: still to be paid, all of it, also when it went back bit by bit. Only a part the owner called not owed stays that way;
  - after the visit or the pickup (`done`, `picked_up`, `no_show`, `cancelled`): nothing is owed again.

  A fee, and money that came in twice or for something that could not be kept, is never owed again and never forgiven: it paid for nothing. What is not owed goes into `payments.goodwill_cents` as well as `refunded_cents`, and `due` leaves that part out: no alert, no balance, nothing that stands in the way of a pickup or of erasing a client. `due` is the one place where this is worked out: an order's page, the console and the alerts all show what it says, so never take `refunded_cents` off it again.
- **A tip paid on its own** goes back with a cancelled visit, whatever the fee is, and never pays for the fee. `refundTipCents` is that part of `refundCents`; `refundCents` and the sentence have the whole sum. A no-show keeps its tip, and `noShowOutcome` has no such field.
- A visit paid with a credit, at a shop whose `withCredit` has a fee, needs a card on file whatever the shop's usual policy is: `needsCard` is true and the payment step saves it (`setup`). Nothing says that a fee is charged to a card when there is none.
- No-show: only ever applied by a person pressing the button in the console, which shows the amount first. From the start of the visit on, for a `confirmed` booking, and it can not be undone.
- Prepaid sessions and tickets: refunded in full up to `cancelBy`, not after, unless the owner refunds in the console.

## 6. Records

Stored rows use snake_case and are the same in device storage and in Postgres. **`tables.js` is the exact field list**; the table below is the reading version. Times are epoch milliseconds in rows and in every API value (`timestamptz` in Postgres, converted by the store). Ids are text: a prefix, an underscore, 20 random base32 characters (`bk_...`). Every row has `id`, `shop_id`, `created_at`, `updated_at`.

Rows made by `seed.js` carry `sample: true`. The console labels them; nothing sample is sent to the payment provider or mailed.

| table | prefix | what it holds |
|---|---|---|
| `shops` | | `id` = SHOP.id, `config` (the shop as edited in the console), `live_queue` |
| `staff` | `st` | the people who may sign in to the console: email, name, role owner or staff, their `resource_id`, `active` |
| `clients` | `cl` | the client book. `provisional` until something they made is confirmed. `prefs`: the choices a client keeps |
| `vehicles` | `vh` | a client's cars: year, make, model, color, plate, size, paint code, `data` |
| `cards` | `cd` | saved cards: the provider's id, brand, last four, expiry. Never a card number. `guest`: saved by someone who was not signed in |
| `client_notes` | `nt` | staff notes. Never shown to the client |
| `photos` | `ph` | before, after and reference photos. Staff only, unless `to_client` (that client sees it in their account) or `public` (the gallery, with consent). One without `by_staff` came from the client, with the link of the booking in `booking_id`: always `reference`, for the staff and the holder of that link only, and never public |
| `bookings` | `bk` | `ref`, status, times, lines, the quote as agreed, `contact` as typed, `card_id`, answers, visit notes and data |
| `reservations` | `rs` | what is occupied: a resource, a stretch of time, `units` out of `capacity` |
| `orders` | `od` | `number` and `day`, status, pickup time, lines, quote, `contact` |
| `purchases` | `pu` | gift cards, packs, plans and prepaid codes being bought |
| `payments` | `py` | one row per attempt to take, hold or save a card, and per cash payment. `goodwill_cents`: the part of `refunded_cents` that is not owed again. `settled_at`: when the money moved, so for a hold the moment it was taken, not the moment it was placed |
| `refunds` | `rf` | each time money went back, one made in the Stripe dashboard too (`reason` `made_at_provider`). `refund_ref`: the gateway's number, or `by_hand:<id>` when the shop gave it back itself. Failed with a `refund_ref`: the gateway had it and it came back |
| `stock` | | `id` = the item or pool id, or `option:<option id>` for a choice that has run out: `left` (null = not counted), `sold_out`, `next_at` |
| `vouchers` | `vc` | gift cards, service vouchers, prepaid codes and member passes. Only a hash of the code |
| `voucher_moves` | `vm` | append-only ledger |
| `credits` | `cr` | append-only ledger of pack and plan credits. `ref` is unique, so a renewal can not be counted twice |
| `memberships` | `mb` | a plan someone has: which, until when it is paid, its card, its vehicle |
| `code_uses` | `cu` | who used a once-only code: their email, or `tel:` and the digits |
| `form_answers` | `fa` | a filled-in form, with its version, the name signed and when |
| `waits` | `wt` | people waiting for an opening (`kind` `visit`) on a `day`, or on any day up to `until_day`; or for a sold-out item (`stock`) |
| `messages` | `ms` | what was or will be sent: the template and the ids it is about. **Never the text, a link or a code** |
| `sessions` | `ss` | sign-in links, staff codes and signed-in sessions, hashed |
| `audit` | `au` | append-only: who did what |
| `events` | | what must happen once. `id` = the payment provider's event id (`evt_...`), so that webhook replays are dropped; marks of the core's own have other prefixes |
| `counters` | | order numbers by day, and `sweeps` |
| `rate` | | `id` = the limiter key |

`shops.live_queue` is `{ paused, reason, until, addMinutes, entries: [{ id, lane, itemId, label, status: "in_line" | "working" | "ready", at, startedAt, readyAt, voucherId, note }], updatedAt }`. The public sees counts and waits, and of a pause its `reason` and `until`; never labels or notes, and never the `until` of a busy hour. The holder of a pass sees their own entry. `reason` is one line of at most 140 characters, and public, so nothing goes into it that a customer should not read.

**What `ahead` counts.** The paid orders that are made before this one: `received` or `making`, and due earlier, or due at the same time with a lower number. The one in the cook's hands is not finished, so it counts. One that is `ready`, one that is not paid, one that is due later, and one that nobody closed last night do not. In `queue.get` it is what somebody who orders now would find: when the next pickup time is full, `readyAt` is a later one, and the orders for the time in between are counted as well. (`engine.line` alone stops at the time the kitchen could have it.) `order.get` counts the same way for an order that is there already, so the number does not jump when it is paid. A number from `admin.order.number` moves `next` and is not in `ahead`: the shop does not know what that person asked for.

Statuses:

- booking: `pending` (slot held until `hold_until` while the payment step is open) -> `confirmed` -> `arrived` -> `done`; or `cancelled`, `no_show`, `expired`.
- order: `pending` -> `received` -> `making` -> `ready` -> `picked_up`; or `cancelled`, `expired`.
- purchase: `pending` -> `paid`; or `cancelled`, `refunded`.
- voucher: `active`, `used`, `void`, `frozen`. membership: `incomplete`, `active`, `past_due`, `stopping` (ends at `ends_at`), `ended`. wait: `waiting`, `told`, `booked`, `gone`.
- payment `kind`: `deposit`, `hold`, `card_setup`, `prepay`, `balance`, `fee_late_cancel`, `fee_no_show`, `tip`, `order`, `gift`, `pack`, `plan`, `code`.
- payment `mode`: `pay` (charge now), `hold` (keep an amount on the card), `setup` (save a card), `saved` (charge the saved card, customer not present), `cash`, `reader` (taken on the shop's own card reader), `gift`, `credit`.
- payment `status`: `open` (waiting for the customer), `processing`, `authorized`, `succeeded`, `failed`, `canceled`. Refunds are tracked in `refunded_cents` and `refunds`. A refund: `pending`, `succeeded`, `failed`.
- staff `role`: `owner`, `staff`, or `station` (a counter tablet or kitchen screen, not a person: no email, signed in by the owner).
- voucher `kind`: `gift` (an amount), `service` (one service), `code` (prepaid uses of an item or a service), `pass` (a plan's code). A message: `queued`, `sent`, `held`, `failed`, `dropped`.
- session `kind`: `client`, `staff` (signed in), `sign_in` (an emailed link not used yet), `staff_code` (a 6-digit code not used yet). Holding one of the last two is not being signed in.
- A voucher's first `voucher_moves` row is its starting value (reason `issued`), and every later change of `balance_cents` or `uses_left` has a row in the same transaction. The balance is always the sum of its moves. `reason` in an append-only table, and `audit.detail`, hold short codes and ids, never a name, an address or free text: those rows can not be blanked when a client is erased.

### Links and codes

- **Tokens are derived, not stored.** The token in a manage, order, purchase or pay link is `base64url(HMAC-SHA-256(link key, shop id | kind | row id | link_v))`. The row keeps only the SHA-256 of the token. A reminder can carry the link again without it ever having been stored, and raising `link_v` voids it. The link key is `CORE_LINK_KEY` on the server and a random value kept on the device in a demo.
- **Gift cards, prepaid codes and passes** are derived the same way: 16 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (80 bits), shown as `XXXX-XXXX-XXXX-XXXX`, with the shop's prefix in front if it has one. The row keeps `HMAC-SHA-256(link key, "code|" + code)` and the last four characters. There is no shorter code of any kind.
- Sign-in links and staff codes are derived too, from the random id of their `sessions` row. A link: single use, 15 minutes. A staff code: 6 digits, 10 minutes, 5 tries.
- Lifetimes: manage link until 24 hours after the visit ends (a car that stays for days: after the last one); order link until 24 hours after pickup; pay link 7 days or until paid; purchase link 1 year, a plan's for as long as the plan runs; waiting list link two days past the last day asked for; client session 30 days; staff session 12 hours, and 30 minutes without use (`keep: true` on the person's own phone: 14 days, and 3 days without use); a station 16 hours. After that the answer is `expired`.
- **Links are built from the shop's own address** (`ctx.siteUrl`, set in the environment at go-live) plus `shop.links`, never from a request header or an argument. The token travels after the `#` (`#m=` manage, `#in=` sign-in, `#o=` order, `#g=` purchase, `#p=` pay, `#w=` waiting list, `#c=` a gift card's own code, in the message to the person who gets it), so it never reaches a web server's log. The part that reads it removes it from the address bar with `history.replaceState`.

## 7. The storage interface

Implemented twice: `store-local.js` (device) and `server/store-pg.mjs` (Postgres). Same behavior, checked by the same suite (`test/store-contract.mjs`). The comment at the top of that file settles the small questions (nulls, order, nested transactions) and is part of this contract.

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
      There is no upper limit: add first, look at what comes back, and stop the transaction when it is too much.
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
files.put(path, bytes, type) -> { path }     files.url(path) -> an address that works for 5 minutes, or null when there is no such photo
files.copy(from, to) -> { path }             files.remove(path)          paths under gallery/ are public, all others private
mail.send({ channel: "email" | "sms", to, subject, text, template }) -> { ok: true } | { ok: false, held: "reason" } | { ok: false, error: "reason" }
      template: the name of the message. come_back and thanks get the header with which a mail program shows its own "unsubscribe".
```

Photos: JPEG, PNG or WebP by their first bytes, 5 MB at most. The console redraws them at 1600 px, which drops the location data phones add; the server refuses a JPEG that still carries it. A picture from a customer passes the same checks. The path is made by the operation (`<client id>/<photo id>.<ext>`), never by the caller.

`store-local.js`: one JSON document per shop in `localStorage` under `core:<shop id>:v2`, written at the end of each transaction; listens for `storage` events so the site and the console stay in step across tabs. Photos go to IndexedDB (`core-files`). If storage is not available it runs in memory and says so through `core.on("notice")`. A demo's data is made again from the sample when it is more than 24 hours old (`store.info().startedAt`). On top of the interface it has `store.onChange(fn)`, `store.info()`, `store.reset()` and `store.close()`.

## 8. The payment interface

Implemented twice: `gateway-demo.js` and `server/gateway-stripe.mjs`. Checked by the same suite (`test/gateway-contract.mjs`), whose opening comment is part of this contract.

```
gateway.customer({ client }) -> { customerId }
gateway.open({ id, mode, amountCents, currency, customerId, saveCard, description, meta }) -> { intentId, clientSecret, status }
      mode "pay": charge now. "hold": keep an amount on the card, capture later. "setup": save a card, no money. The last two need a customer.
      `id` is our payment id and is the idempotency key.
gateway.get(intentId) -> state
gateway.charge({ id, amountCents, currency, customerId, pm, hold, description, meta }) -> state     saved card, customer not present
gateway.capture(intentId, amountCents) -> state        amount may be less than the hold; the rest is released
gateway.cancel(intentId) -> state
gateway.refund({ id, intentId, amountCents, reason }) -> { refundRef, status, failure, waitsFor }     as in state.refunds below
gateway.forget(pm)                                     detach a saved card
gateway.subscribe({ id, customerId, plan, meta }) -> { subscriptionId, intentId, clientSecret, status }
gateway.subscription(subscriptionId) -> { status, periodEnd, invoices: [{ id, paid, amountCents, intentId }] }     newest first, at most 5
gateway.changeSubscription(subscriptionId, { plan, pm })      a different plan from the next bill on (same interval only), or a different card. No proration.
      A new card on a plan that is past due is charged for the unpaid bill at once.
gateway.unsubscribe(subscriptionId, { atPeriodEnd })      not paid yet: its first bill is voided too
gateway.event(rawBody, signature) -> { id, type, intentId, subscriptionId } | throws { code: "bad_signature" }
gateway.public() -> { stripeKey, livemode } | { demo: true }

state = { intentId, status: "open" | "needs_action" | "processing" | "authorized" | "succeeded" | "failed" | "canceled",
          amountCents, capturableCents, capturedCents,
          refundedCents,        // failed refunds are not in it
          refunds: [{ refundRef, refundId, amountCents, status, failure, waitsFor }],     // every refund, oldest first
          captureBefore,        // ms: when a hold lapses, or null
          card: { pm, brand, last4, expMonth, expYear } | null,
          paymentId,        // meta.payment_id as it was given, or null
          chargeId, attemptId,        // which try this is. A new one for every try, also when it is declined
          disputed: bool, failure: { code, message } | null }
```

In `refunds`, `refundId` is our own id, or null for one made elsewhere. `status`: `pending`, `succeeded` or `failed`; `failure`: the gateway's word for why, or null. `waitsFor: "balance"`: accepted, and it leaves by itself when the shop's balance covers it; else null. A gateway that can not give the whole list leaves `refunds` out. Then only the sum is used, and a refund that came back can not be seen.

Stripe mapping (`gateway-stripe.mjs`, plain `fetch`, form-encoded, `Idempotency-Key` on every write):

- `open` pay: PaymentIntent. When `saveCard`: `allowed_payment_method_types[]=card` (Apple Pay and Google Pay included) and `setup_future_usage=off_session`. When not: `automatic_payment_methods[enabled]=true`. hold: cards only, `capture_method=manual`, `setup_future_usage=off_session`. setup: SetupIntent, cards only, `usage=off_session`.
- `charge`: PaymentIntent with `customer`, `payment_method`, `allowed_payment_method_types[]=card`, `off_session=true`, `confirm=true` (and `capture_method=manual` when `hold`). A card that needs the customer's bank returns `failed` with code `authentication_required`; the operation then makes a pay link.
- `get` expands the latest charge, so that `refundedCents`, `captureBefore` and `disputed` are Stripe's own. Taking part of a hold or letting it go makes no refund at Stripe and does not touch `amount_refunded` (since version 2025-03-31.basil; every call names its version), so `refundedCents` is that sum, and never more than what was taken.
- `get`, `capture`, `cancel` and `charge` expand `latest_charge.refunds` too. When a charge has more refunds than come with it, `GET /v1/refunds` is read for all of them.
- A card refund above the available balance is answered `pending` with `pending_reason` `insufficient_funds` (`waitsFor: "balance"`). Stripe sends it when the balance covers it, and gives up after 45 days with `failure_reason` `insufficient_funds`. Other ways of paying fail at once.
- `event`: checks the `Stripe-Signature` header (HMAC-SHA256 of `t.payload`, 5 minute tolerance, constant-time compare).
- The server takes only the id from an event, calls `gateway.get` or `gateway.subscription`, and settles from that.
- **What Stripe is told:** the amount, the currency, the customer's name and email, `description` = shop name and booking ref, `meta` = `{ shop_id, payment_id, booking_id | order_id | purchase_id }`, a mark on a charge of a saved card, and `refund_id`, our own meaningless id, on a refund: that is how one is found again when the answer was lost. Never notes, answers, addresses, service names or staff names. Plans hang on one product called "Membership"; the plan's own name is not sent.
- **Errors:** `{ code: "gateway", status }`. 400 to 499 means nothing was done, except 409 and 429. Those two, 0 (no answer) and 500 up mean it is not known whether money moved: look with `get` before trying again. Stripe refuses a repeat with the same id and any other difference, wording included (the stand-in does not notice), and forgets an id after about a day.
- `subscription().status` is one of `incomplete`, `active`, `past_due`, `canceled`. A bill Stripe has not asked the card for yet is left out of `invoices`, so `paid: false` always means it did not go through.
- `capture` that the bank refuses gives the state back with `failure` filled in: the hold still stands.

Demo gateway: intents live in device storage. The page never collects a card. `CoreGatewayDemo.finish(intentId, outcome)` stands in for the customer completing the step, `outcome` = `"ok"` | `"declined"` | `"needs_bank"`. For tests and rehearsals a demo gateway also has `failRefund(refundRef, why)` (the bank sends it back, days later too), `slowRefunds(on)` (refunds start `pending`), `lowBalance(on)` (they wait for the balance), `passRefund(refundRef)` (it arrives), `dispute(intentId)` and `forgetKeys()` (what Stripe does after a day). Saved cards are fake rows (`brand: "visa", last4: "4242"`), labelled sample wherever they show.

## 9. Operations (`CoreOps`)

```
CoreOps.register({ "book.start": { who: "public", limit: "start", args: {...}, writes: true, run: async (ctx, args) => result }, ... })
CoreOps.call(ctx, name, args) -> { ok: true, ... } | { ok: false, error: { code, message, field } }
```

`ctx = { shopId, config, store, gateway, mail, files, now(), id(prefix), secret(bytes), hash(text), hmac(text), auth, ip, demo, siteUrl }`
`auth = { kind: "public" | "client" | "staff" | "system", client, staff, session }`

`CoreOps.call`, in order: the operation exists; the caller is allowed (`who`); the limits are not used up; the arguments fit; then `run`. An operation with `writes: true` called by staff gets an audit row from `call` itself (the names of the arguments, never what was in them), in addition to anything it writes. Anything thrown that is not an expected failure becomes `server`, and its details go to `ctx.log` only.

**`who`:** `public` (anyone), `client` (signed-in client), `staff`, `owner` (staff with role owner). A station may only call operations registered with `station: true` (`admin.orders`, `admin.order.*` except `.cancel`, `admin.stock*`, `admin.queue*`, `admin.voucher.look`, `.redeem` and `.raincheck`, `staff.me`, `staff.out`), and is a plain visitor in a public one. It sees no client, receipt or card on an order, and 12 hours after the order is over only the name; it works with codes, not with a `voucherId`. Also `system` (the cron and the webhook; never reachable through `/api`). Token-guarded operations are `public` and check the token hash themselves.

**`ctx.demo`** is true only when `core.js` builds the context in the page on the device store. `http.mjs` always sets it false. `staff.pin`, `admin.demo.reset`, `demoLink` and `CoreGatewayDemo.finish` work only when `ctx.demo` is true. No operation reads `config.demo` or `config.demoPin` to decide what it may do, except `staff.pin` when `ctx.demo` is true.

**`args`** is a small schema. `call` checks it before `run`, refuses unknown keys, and hands `run` the cleaned values. An operation without one can not be registered.

```
"id" "uuid" "token" "code" "name" "email" "phone" "postal" "date" "ms" "bool"
"text:500"  "int:1:50"  "cents:0:5000000"  "enum:a|b|c"  "json:4000"
add "?" for optional: left out stays out, null and "" clear a value ("" stays a text).    [spec] or ["id", 40] = a list with a cap.    { a: spec } = an object, unknown keys refused.
"lines" = [{ id, qty, options, variants, note }]     "slot" = { start, resourceId? }     "person" = { name, email?, phone? }
"person" may also carry lang: "es" or "es-US", the language they asked for. It is kept on what they made.
"address" = { line1, line2?, city?, region?, postal?, note? }     "vehicle" = { id?, year?, make?, model?, color?, plate?, size?, paintCode? }     "file" = { type, base64 }
```

Text rules: `name` 80 characters, no control characters, no `<` or `>`, no web address. `text:N` keeps line breaks, drops other control characters, and refuses 13 to 19 digits that pass the card-number check ("Please don't type card numbers here. Send a pay link instead."). `email` one address up to 254. `phone` 7 to 15 digits, with space and `+()-.`. Numbers must be safe whole numbers. The server refuses a body over 64 KB (7 MB for a photo from signed-in staff, or for `manage.picture.add` with the working link of a booking as its first argument) and any argument named `card`, `number`, `cvc`, `cvv`, `exp`, `expiry` or `cardnumber`, at any depth.

Operations never throw for an expected failure. Error codes (stable; `message` is a plain sentence a customer can read, and a site may replace it by code):

`bad_request` `not_found` `mixed_lines` `closed` `too_soon` `too_far` `out_of_area` `slot_taken` `sold_out` `min_order` `max_order` `paused` `code_invalid` `gift_invalid` `gift_empty` `no_credit` `payment_failed` `needs_action` `expired` `not_allowed` `sign_in` `rate_limited` `conflict` `not_ready` `server`

Some bring more, inside `error`: `slot_taken` `next` (bookings) or `slots` (orders); `closed` and `too_soon` `slots`, `opensAt`, and `closed` also `reason: "short_day"` when the day is open but too short for the work (section 5); `paused` `reason` and `until` (null: nobody said when); `sold_out` `items: [{ id, name, left, nextAt }]`, or `dates` and `days`; `server` `requestId`.

**`expectCents`** (optional) is the amount the person in the console saw when they pressed: at the checkout all that this press takes, tip included; for a cancellation or a no-show `outcome.feeCents`; for an order made at the counter what is due now. If it is no longer the right amount, nothing happens and the answer is `conflict` with `error.cents`.

On the site `book.start`, `order.start`, `gift.start`, `pack.start`, `plan.start` and `code.start` take it too, and answer with the new quote as well: see "The price they saw" below the table for the customer.

`preview: true`, where there is one, answers what would happen and changes nothing.

**`idem`:** what creates something or moves money takes a UUID made by the page (`*.start`, `wait.join`, `stock.wait`, and in the console wherever a row below names it: it may be left out for a refund, an extra, a closed day, `.redeem`, `.adjust`, `admin.queue.add`, a client, a note and a photo, but send it). It is stored as its SHA-256. Sending it again returns the first answer (tokens derived again) while the row is still pending, and only the views afterwards. For something that was not paid in time the answer is `expired`: the page starts again with a new one. The same `idem` with different arguments answers `conflict`.

**Limits** (`limit` names one of these; per IP unless said):

| name | limit |
|---|---|
| `read` | 240 a minute |
| `start` | 20 per 10 minutes and 100 a day, shared by every `*.start`; also 6 per 10 minutes per contact |
| `link` | 5 an hour; also 1 a minute and 3 an hour per email |
| `token` | 60 a minute; also 30 a minute per token |
| `picture` | 40 per 10 minutes and 120 a day; also 20 per 10 minutes and 40 a day per token, and 500 a day for the whole shop |
| `guess` | wrong gift, pass, discount and staff codes: 10 per 10 minutes, shared by every operation that takes one. Signed-in staff are counted by person, not by the address they share with the customers |
| `staff` | 600 a minute per session |

At most 2 pending bookings and 2 pending orders per contact at one time, and 5 per IP (customers share the shop's Wi-Fi). The rows keep a hash of the address (`ip_hash`) for this, cleared once they are no longer pending; giving one up makes room at once. If the limiter can not be read, operations that write or take a code are refused.

### Giving up what was not paid

One rule for bookings, orders and purchases. Whoever holds the token may let go of what is still `pending`, at once: `manage.cancel`, `order.cancel` and `purchase.cancel` do exactly this for something unpaid. For a visitor who goes back from the payment step and changes something: give up first, then `*.start` again with a new `idem`.

- In the same moment the time or the stock, a once-only code, credits and gift card money are free again, and the payment is canceled at the provider. When the provider does not answer, they are free all the same, and the sweep closes the payment later.
- It is not a cancellation. The row ends as it would have when its minutes ran out (`expired`, a purchase `cancelled`), no message is sent, and `account.me` lists it nowhere. It does not count against them: neither toward the two unfinished ones nor toward the tries per contact (`start`). The tries per address stay counted.
- Nobody else's is touched. The token is the only way to say which one.
- **When the money arrived in the meantime, it stands.** The answer is `ok: true`, with the booking, order or purchase as it is now, and a `message` that says so. While the bank is still thinking it stays `pending`, and `message` says that too.
- The payment step sends `unpaid: true` with the token. Then something that was paid a second before is never canceled, whatever the page thought, and something whose minutes ran out answers like one given up. Without it, `*.cancel` on what is paid is a cancellation, with its fee.
- So read the status in the answer: `expired` (a purchase: `cancelled`) is gone, `pending` waits for the bank, anything else stands. Pressed twice, the answer is the same.

Inside: `CoreOps.giveUp(ctx, { booking_id | order_id | purchase_id }) -> { row, state: "gone" | "stands" | "bank" }`. The caller has checked the token.

### Who is a client

- A visitor who types an email is not that person. **A caller who is not signed in can only add to a client record.** `CoreOps.client` finds the row by email (or by phone when there is no email) or makes one, and for a public caller never changes a row that exists. What they typed is kept on the booking, order or purchase (`contact`).
- Views for the public and for token holders are built from `contact`, never from the client row.
- `useCredit`, a plan's price and a saved card need the signed-in client. Otherwise the answer is `sign_in`.
- A walk-in with a first name alone gets no client row; the name is on the booking or the order.
- A client row made by a visitor is `provisional` until something of theirs is confirmed. The console does not list provisional rows, and the sweep removes them after 24 hours.
- `marketing_ok` is set true only by the signed-in client, by staff, or by a new client on their own first booking. `marketing_at` and `marketing_source` record it.

### Which card

- The card saved or used in a booking's own payment step is that booking's card (`bookings.card_id`). **A fee, a later hold or a balance is charged only to that card**, never to another. If it is gone or fails, the core makes a pay link.
- A signed-in client may choose one of their own saved cards in place of the payment step (`cardId`).
- **A card saved by someone who was not signed in is a `guest` card.** Anyone can type a client's email, so it may belong to a stranger. It serves its own booking and nothing else: `account.me` leaves it out, `cardId` refuses it, and the console offers it only at that booking's checkout. The sweep forgets it 60 days after the booking is over. Only a payment step opened signed in saves a card of their own. A plan bought signed out shows `plan.card: { id: null, brand, last4 }`: there is a card, but not one to choose or remove.
- A card can not be removed while a coming booking or an unpaid amount depends on it; the message names the date.

### What staff may charge

The server caps every charge made without the customer present: a fee can not be more than the fee in the booking's stored quote; `saved_card` and `capture_hold` can not be more than what is due; all tips on a saved card or a hold together can not be above the largest `tips.percents` value. Custom extras above $200 on one booking, a negative extra and waiving a late fee need the owner. Over a cap answers `not_allowed`. Every charge, capture, fee and refund queues a receipt to the customer with the amount and the reason.

### Views

Operations return camelCase views, never raw rows. `CoreOps.view.booking(row, audience, extra)` and friends keep an allow-list of fields per audience (`public`, `client`, `staff`).

- Booking for a token holder: `ref`, `status`, `mode`, `start`, `end`, `resourceId`, `resourceName`, `partySize`, `lines`, `quote` (totals and policy), `contact` (first name, masked email, last two phone digits), `address`, `answers`, `vehicle`, `paid`, `due`, `fee`. Never the client id, tags, notes, visit notes, visit data, staff ids, hashes or `idem`.
- `fee` says what a visit that was missed or cancelled came to: `{ feeCents, from, last4, waived }`, null for every other visit. `from`: `deposit`, `hold`, `card` or `gift`, where most of it came from; `last4` of that card. With an amount and `from: null` nothing was taken: `waived: true`, the shop let it go; `waived: false`, it is still to be paid. `feeCents: 0`: there was no fee.
- `client` adds the full contact and receipts. `staff` adds everything except hashes and card provider ids.
- `left` is given for `session` and `day` modes; for others it is null. An item's `left` is given when it is 5 or less or the item says `showLeft`; `countedAt` says when that number last changed.

### Inside the operations (the seams between the `ops-*.js` files)

`ops.js` owns the registry and these helpers. Every `ops-*.js` file uses them and none re-implements them. In this part, `of` stands for `booking_id | order_id | purchase_id`.

```
CoreOps.context({ config, store, gateway, mail, files, now, auth, ip, demo, siteUrl, linkKey, log }) -> ctx   adds id(), secret(), hash(), hmac()
CoreOps.fail(code, message, field, more) -> { ok: false, error }  CoreOps.ok(fields) -> { ok: true, ...fields }
CoreOps.stop(code, message, field, more)   throws an expected failure from inside a tx; call() turns it into fail()
CoreOps.token(ctx, kind, row) -> { token, hash }   kind: "manage" | "order" | "purchase" | "pay" | "wait" | "sign_in". Staff codes: CoreOps.signInCode(ctx, sessionRow)
CoreOps.byToken(ctx, store, kind, token, { paid }) -> row | null  looks up by hash and checks the lifetime (null = not found; stops with "expired"). paid: a pay link that is paid still counts
CoreOps.voucherCode(ctx, voucher) -> { code, shown, hash, hint }  derived; code is the 16 characters, shown has dashes and prefix
CoreOps.link(ctx, what, token) -> url   what: "manage" | "account" | "order" | "gift" | "gift_code" | "pass" | "pay" | "wait"
CoreOps.client(ctx, tx, person, { marketingOk }) -> client row    find or make, under the rules in "Who is a client"
CoreOps.settled(ctx, tx, clientId)   clears provisional and sets last_visit_at when something is confirmed
CoreOps.say(ctx, tx, template, ids, { sendAfter, to, once, data }) queue a message. data: amounts, ids (wait_id, refund_id, membership_id) and reason codes; the rest is dropped. once: a key so it is queued one time only. ids: { of | payment_id | client_id | voucher_id | session_id }
CoreOps.compose(ctx, message) -> { to, subject, text }   reads the rows, derives the links, calls engine.message. Used by the sweep when it sends.
CoreOps.audit(ctx, tx, action, target, detail)
CoreOps.state(ctx, store, { resourceIds, from, to, except }) -> engine state   active reservations (not those of booking `except`), stock, order load, line
CoreOps.idem(ctx, store, table, idem, args) -> { hash, argsHash, row | null }   stops with "conflict" when the arguments differ
CoreOps.signIn(ctx, tx, kind, subjectId, { keep }) -> { token, expiresAt }   kind: "client" | "staff". Makes a session
CoreOps.whoIs(ctx, token) -> auth   the caller behind a session token, or { kind: "public" }. Reads the staff row again every time
CoreOps.signOut(ctx, tx, { subjectId })   ends every session of a person
CoreOps.onSweep(name, order, fn)   fn(ctx) -> count. sys.sweep runs them by order; one that throws does not stop the rest
CoreOps.onAnswer(name, fn)   fn(ctx, answer) adds to a good answer of an operation in another file, before it leaves
CoreOps.people.pictures(ctx, bookings) -> null, or a Map of booking id -> pictures   what clients added to them. null: the shop does not ask
CoreOps.list() -> [{ name, who, limit, args, writes, station }]   for tests
CoreOps.view.{booking, order, purchase, payment, client, voucher, card, photo, message, vehicle, wait, staff, quote}(row, audience, extra)
CoreOps.valid(spec, value) -> { ok, value | message, field }
```

`ops-pay.js` owns money. Other files never call the gateway and never write a `payments` or `refunds` row themselves.

```
CoreOps.pay.start(ctx, tx, { kind, mode, amountCents, tipCents, client, of, dueAt }) -> payment row (status "open")
      Call inside the caller's transaction.
CoreOps.pay.open(ctx, payment, quote) -> handle    after the transaction: gateway.customer + gateway.open. Returns the page's handle.
CoreOps.pay.settle(ctx, paymentId) -> { payment, subject }   gateway.get -> update -> run the hooks below, once
CoreOps.pay.charge(ctx, { kind, amountCents, tipCents, booking_id | order_id, card_id, hold }) -> { payment, state }   a saved card
CoreOps.pay.record(ctx, tx, { kind, mode: "cash" | "reader" | "gift" | "credit", amountCents, tipCents, booking_id | order_id }) -> payment row
CoreOps.pay.capture(ctx, paymentId, amountCents)   CoreOps.pay.release(ctx, paymentId)
CoreOps.pay.refund(ctx, paymentId, amountCents, reason, { stillOwed, asked, byHand }) -> { refund, payment, message, story }
      stillOwed: true, false or left out (section 5). byHand: written down only, nothing is sent. asked: a person asked for exactly this.
      Without any of the three, money the bank sent back is not refunded again: not_allowed, or only the rest goes. Never for a disputed payment.
CoreOps.pay.stories(store, refunds) -> Map(refund id -> { byHand, waiting, cameBack, why })   where each one stands, beside its status
CoreOps.pay.returns(store, payments) -> Map(payment id -> { cents, refunds: [{ refund, cents }] })   what came back and is not with the customer yet
CoreOps.pay.link(ctx, tx, { kind, amountCents, booking_id | order_id, client }) -> { payment, token }   a pay link for the owner to send
CoreOps.pay.apply(ctx, booking, outcome, kind, { by }) -> { refunds, payments, link }   carries out a cancelOutcome or noShowOutcome: refund,
      release, capture, charge, or a pay link when the card fails. Safe to call twice.
CoreOps.pay.forSubject(store, { of }) -> payment rows
CoreOps.pay.waive(ctx, paymentId)   lets a fee go, or gives it back. Also the hold a fee is being taken from: it is let go of, and what was taken anyway goes back
CoreOps.pay.forget(ctx, pm)   a saved card, at the provider too
CoreOps.pay.unsubscribe(ctx, subscriptionId, { atPeriodEnd })   CoreOps.pay.changeSubscription(ctx, subscriptionId, { plan, pm })

CoreOps.onPaid(subject, fn)   subject: "booking" | "order" | "purchase". fn(ctx, tx, payment, row, plan) runs once, inside settle's
                                   transaction, the first time a payment reaches a final good state. plan: null, or { subscriptionId, invoiceId,
                                   periodEnd, renewal }. It may answer { undo: "refund" | "release", message } when what was paid for can not
                                   be given any more: the money goes back at once and the page gets that message.
CoreOps.onFailed(subject, fn)   fn(ctx, tx, payment, row), at a final bad state.
CoreOps.onExpired(subject, fn)   fn(ctx, tx, row), run by sys.sweep when a pending row passes hold_until. ops-pay.js marks the row and frees its time.
CoreOps.onRefunded(subject, fn)    fn(ctx, tx, payment, row, refund), inside the refund's transaction.
```

`amountCents` is everything the customer pays, the tip included; `tipCents` says how much of it is tip. `link` does not send anything: the caller queues `payment_link`. A charge that fails is an answer (`payment.status` is `failed`, `link` is set), not an error. Lock `money:<id of the booking, order or purchase>` before changing a row together with its money.

`ops-extras.js` owns gift cards, credits and codes. Bookings and orders use:

```
CoreOps.value.facts(ctx, store, request, client, contact) -> facts   everything `quote` needs: nowMs, the gift card, credits, the plan, the code and whether it was used
CoreOps.value.take(ctx, tx, { quote, request, client, of })   stops with gift_empty, no_credit or code_invalid
CoreOps.value.giveBack(ctx, tx, { of, giftCents, credit })   returns what take() took: all of it, or giftCents of
      the gift card, or everything but the credit (credit: false). Safe to call twice
CoreOps.value.freeze(ctx, tx, purchaseId)   after a dispute
CoreOps.value.spend(ctx, tx, { code, maxCents, booking_id | order_id }) -> { voucher_id, cents }   a gift card used at the counter, up to maxCents
CoreOps.value.takeBack(ctx, tx, { purchase_id, cents }) -> cents   before a refund of a gift card, pack or prepaid code: takes that value off the
      voucher or the credits first, and answers how much may go back. putBack(ctx, tx, { purchase_id, cents }) undoes it when the refund is refused
```

`ops-book.js` owns bookings. The console's operations (`ops-staff.js`) are thin wrappers over the same functions.

```
CoreOps.book.make(ctx, args, { by: "public" | "client" | "staff", pay: "site" | "none" | "link" | "cash", source, repeatOf }) -> { booking, quote, payment, token }
CoreOps.book.cancel(ctx, row, { by: "client" | "shop", fee: "policy" | "none", reason }) -> { booking, outcome }
CoreOps.book.move(ctx, row, slot, { by: "client" | "shop" }) -> { booking }
CoreOps.book.change(ctx, row, { lines, partySize }) -> { booking, quote }
CoreOps.book.outcome(ctx, row, by) -> what cancelling now would mean (engine.cancelOutcome)
CoreOps.book.waitSlots(ctx, waitRow) -> [{ date, start, end, resourceId }]   the free times somebody waits for
CoreOps.book.slots(ctx, args) -> { date, slots, reason }   with .days and .next the one place that turns arguments into an engine query and a state
```

`ops-order.js` owns orders, stock and the live line.

```
CoreOps.order.make(ctx, args, { by: "public" | "client" | "staff", pay: "site" | "none" | "cash" | "reader" | "link" }) -> { order, quote, payment, token }
CoreOps.order.cancel(ctx, row, { by: "client" | "shop", refund: true | false, reason }) -> { order, refundedCents }
CoreOps.line.add(ctx, tx, { lane, itemId, label, voucherId, note }) -> entry
CoreOps.line.place(ctx, liveQueue, voucherId) -> { status, lane, ahead, waitMinutes } | null
```

The rest is listed at the top of each file. `ops-account.js` keeps the helpers for the client book on `CoreOps.people`; load it before `ops-clients.js`.

A payment is "good" when: mode `pay` or `saved` reached `succeeded`; mode `hold` reached `authorized`; mode `setup` reached `succeeded`. `settle` is safe to call any number of times, from the page, the webhook and the sweep at once: it updates under `store.update(..., { status: [...] })` guards and runs each hook only when its own update changed the row. It also brings in what happened on Stripe's own site: a refund made in the Stripe dashboard becomes a `refunds` row, and a dispute sets `disputed` and freezes vouchers and credits from that purchase.

**Refunds that do not arrive.** A bank can send a refund back days later. The `refunds` row is then `failed`, with its `refund_ref`; `refunded_cents` and its part of `goodwill_cents` go back down, and nothing sends it again by itself: not the sweep, not cancelling again, not waiving again. What came off a gift card, a pack or a prepaid code stays off. The shop is told (`refund_returned`), and gives it back another way. It is dealt with when the owner refunds that payment again, or writes down with `byHand` that it was given by hand. A refund that waits for the shop's balance is told once (`refund_waiting`), and once more when Stripe gave up (`refund_failed`). Refunded on Stripe's site and by hand: `refund_twice`, with what went out on top. When the customer disputed the payment, the bank decides: `refund_disputed`, and the shop is told not to give it back another way. These are codes of `owner_alert`. The customer only reads that a refund was made, never that it has arrived; a refund by hand sends them nothing.

**Declined, and the time is over.** `pay.settle` after a decline: while the minutes to pay last, `message` says to try again or use another card. After `hold_until` it ends the booking, order or purchase at once (`expired`, the payment `canceled`), and `message` says that the time ran out, nothing was charged, and to start again. A page shows `message` and offers its first step, not the card form.

### Public

An answer's `ok` is left out below, and so is the money in views (section "Views").

| op | args | returns |
|---|---|---|
| `catalog.get` | | `{ shop /* publicConfig */, stock, line, pay: gateway.public() }` |
| `slots.day` | `{ lines, date, resourceId, partySize, postal or zone, each, all, moving }` | `{ date, slots: [{ start, end, resourceId, left, label, kind, priceCents }], reason, message }`. `each`, `all`, `kind`, `reason`: section 5. `message`: a sentence for the customer, only with `reason: "short_day"`. `moving`: the manage token of the visit being moved (staff: its id). Its own time does not stand in the way, and what is on it may be asked for although the shop has hidden it since. The same on the next two |
| `slots.days` | `{ lines, from, count /* 1 to 42 */, resourceId, partySize, postal or zone, moving }` | `{ days: [{ date, open, left, reason, message }] }` |
| `slots.next` | `{ lines, resourceId, partySize, postal or zone, moving, scan /* 1 to 30 */, count /* 1 to 6 */ }` | `{ slots: [{ date, start, end, resourceId, left, label }], reason, message }`. `reason` is null when there are slots; else what stood in the way on the days looked at, `full` before anything else |
| `quote.get` | request (section 5), with `serviceId`, `packId` or `planId` for what is not in `lines` | quote. Worked out anew each time and never kept, so ask again right before paying when somebody comes back after a while: `discounts` and `totalCents` are then without a deal that ended or a code that is used up |
| `queue.get` | | what `core.line()` reads, the same as `line` in `catalog.get`. A shop that takes orders: `{ serving, next, ahead, readyAt }`, the highest number being made or ready, the next number, how many are made before it, and when something small ordered now would be ready (null while closed or paused). A shop with a `queue` block: `{ lanes: [{ id, name, cars, waitMinutes }] }`. A shop with both gets both. Always with them `{ paused, reason, until }`: `reason` is what staff typed for the pause and **everyone can read it**, one line, cut at 140 characters; null when there is no pause, it has ended, or nobody said why. `until`: when it ends, null when nobody said. During a busy hour (`addMinutes`) `readyAt` is later and `reason` and `until` stay null. The counts are explained under "What `ahead` counts" in section 6 |
| `book.start` | `{ lines, slot, partySize, postal, address, client: person, vehicle, answers, note, code, giftCode, useCredit, cardId, marketingOk, agreed, expectCents, idem }` | `{ booking, quote, payment, token }`. `expectCents`: see "The price they saw" below |
| `order.start` | `{ lines, pickup: "asap" or ms, client: person, tipCents, tipPercent, code, giftCode, note, expectCents, idem }` | `{ order, quote, payment, token }` |
| `order.times` | `{ lines, wanted, token }` | `{ readyAt, earliest, slots: [{ start, date, left, label }] }` when an order placed now would be ready, and the pickup times to choose from. `token`: the order they are paying for right now. While it is unpaid its place and what it took from the stock are left out, so it does not stand in front of itself; one that is paid counts like any other |
| `stock.wait` | `{ id, client: { name?, email?, phone?, lang? }, idem }` | `{ }` one message when a sold-out item is back that day (closed now: the next day it is sold). An email address is enough. A phone alone only in a shop that sends texts (`texts: true`); otherwise `bad_request` on `client.email`. The name is never needed |
| `order.get` | `{ token }` | `{ order, line: { ahead, readyAt } or null, can: { cancel } }`. `can.cancel`: it is paid and the kitchen has not started |
| `order.cancel` | `{ token, unpaid }` | `{ order, refundedCents, message }`. Not paid yet: "Giving up what was not paid" above; the status is then `expired`, or the order stands and `message` says why. Paid: all of it goes back, until the kitchen starts, and `message` is null |
| `gift.start` | `{ amountCents or serviceId, to: { name, email? }, from: person with an email, message, sign, deliverAt, design, expectCents, idem }` | `{ purchase, quote, payment, token }`. Without `to.email` the buyer gets the code and prints it, and `deliverAt` is refused. `sign`: a signature as strokes, `[[[x, y], ...], ...]`, whole numbers 0 to 1000, at most 40 strokes and 800 points |
| `gift.open` | `{ code }` | `{ from, to, message, sign, design, service, serviceId, balanceCents, usesLeft, expiresAt, shown, works, left, why }` what the person who got it sees. `service`: the name of the treatment it is for, or null. `serviceId`: that treatment, to open the booking with it chosen; null when there is none or the shop does not offer it any more. `left`: what is on it, in words. `works: false`: `why` says why not |
| `gift.check` | `{ code }` | `{ kind, balanceCents, service, serviceId, usesLeft, expiresAt, works, left, why }`. `serviceId`: as in `gift.open` |
| `pack.start` `plan.start` `code.start` | `{ packId or planId or lines, client: person, vehicle, tipCents, code, giftCode, postal, expectCents, idem }` | `{ purchase, quote, payment, token }`. When the service it is for is done at the customer's address (its resources have zones), `postal` is required and an address outside the area is refused with `out_of_area`, before any money |
| `purchase.get` | `{ token }` | `{ purchase, vouchers: [{ code, shown, qr, usesLeft, item, status, place, lastUsedAt, usedToday }], plan, canCancel, sign }`. `purchase.paidAt`: when it was paid, for a plan its newest bill, null before that. `lastUsedAt`: when that code or card was last used, or null. `usedToday`: how often on the shop's day, less what was given again; null for a card with money. So a pass opened on another phone can say "Washed today at 10:40". There is no plate and no whole name in this answer: whoever has the link can read it. `sign`: the signature the buyer drew on a gift card, as `gift.start` got it, to print the card with; else null. No other answer gives it to them, and `gift.open` gives it to the one who got the card. `place`: its spot in the live line, `{ status, lane, ahead, waitMinutes }`, or null. Of a gift for someone else: the hint, never the code or the balance, and not whether it was used (`lastUsedAt` and `usedToday` are null). In a demo, where no email is sent, there is `demoLink` as well: what that person would open. A server never answers with it |
| `purchase.cancel` | `{ token, unpaid }` | `{ purchase, refundedCents, giftReturnedCents, message }`. Not paid yet, whatever it is: "Giving up what was not paid" above; the status is then `cancelled`, or the purchase stands and `message` says why. Paid: a full refund of an unused prepaid code, when `passes.selfRefund` |
| `pay.settle` | `{ paymentId, token }` | `{ status, booking or order or purchase, message, failure: { code, message } or null }` asks the gateway and applies the result. `status`: the payment's own (section 6), `needs_action`, or `undone` |
| `pay.link` | `{ token }` | `{ payment, paid, tips: [{ percent, cents }], summary: [{ label, cents }], sentences, message }` a pay link sent by the shop. `sentences`: the terms, when paying is agreeing to them |
| `pay.link.start` | `{ token, tipCents }` | `{ payment }` the handle for the payment step; null with `paid: true` when it is paid already |
| `manage.get` | `{ token }` | `{ booking, can: { cancel, move, change, card }, cancelOutcome, forms: [{ id, name, done }] }`. `cancelOutcome`: section 5, null when it can not be cancelled. With `booking.pictures` in `shop.js` also `pictures: [{ id, url, caption, width, height }]`, what was added with this link; `url` is null when the file is missing. A booking without a client (somebody who is not in the client book) takes no pictures and has no `pictures`, because nobody could find or erase them later |
| `manage.cancel` | `{ token, unpaid }` | `{ booking, outcome, message }`. Not paid yet: "Giving up what was not paid" above. `outcome` is null when the booking stands |
| `manage.move` | `{ token, slot }` | `{ booking }` |
| `manage.change` | `{ token, lines, partySize, agreed }` | `{ booking, quote, payment }` the same services in another quantity or for another party size, up to `cancelBy`. Priced again, with the discounts that are true at that moment; what was paid stays paid, and a change to less than that is for the shop (`not_allowed`). More guests at a shop with terms by the guest: "More guests, more terms" below |
| `manage.card` | `{ token }` | `{ payment }` a setup step: a different card for this booking. It takes over any fee, hold or balance still to come |
| `manage.form` | `{ token, formId, answers, signedName }` | `{ forms }` |
| `wait.join` | `{ lines, date, until, resourceId, partySize, postal or zone, client: person, idem }` | `{ wait, token }` tell me if something opens on this day, or, with `until`, on any day from `date` to `until` (60 days at most). They are told once, about the first opening that fits, and the next person hears of the same one after two hours. When there is a free time already: `conflict` with `error.slots`. When the day is too short for the work: `closed` with `error.reason: "short_day"` |
| `wait.get` | `{ token }` | `{ wait: { lines, date, until, resourceId, resourceName, partySize, status, toldAt }, slots: [{ date, start, end, resourceId, label }] }` what they asked for, and the free times on those days now |
| `wait.leave` | `{ token }` | `{ }` |
| `account.link` | `{ email }` | `{ sent: true }` always, whether or not the email is known. An unknown email gets nothing and makes no row (demo adds `demoLink`, as often as it is asked: no mail is sent there, so the limit on links does not count) |
| `account.sample` | | `{ sent, demoLink }` only in a demo: the sign-in link of the sample client with the fullest page (something coming up, past visits, a plan, a card), so that a visitor can see what a regular sees. `null` when nobody has anything yet |
| `account.open` | `{ token }` | `{ session: { token, expiresAt }, client }` |
| `manage.picture.add` | `{ token, file, caption, idem }` | `{ picture: { id, url, caption, width, height }, left }` a picture of what the customer wants. Only for a booking that is confirmed and not over (`not_allowed`), and up to `booking.pictures.max` (`conflict`). `file` is what `core.photo` gives. A caller of its own writes `token` first in the body, or the server stops it at the size of an ordinary request; `core.js` does |
| `manage.picture.remove` | `{ token, id }` | `{ removed: true }` only a picture that came with this link, and only until the visit is over |
| `gallery.get` | | `{ photos: [{ url, kind, width, height, caption, pair }] }` shared photos only. A before and an after of the same visit have the same small number in `pair`, so that a page can lay one over the other; null for the others. It counts within this one answer and names no visit |

`payment` (the handle a page gets): `{ id, token, mode: "pay" | "hold" | "setup", amountCents, holdCents, summary: [{ label, cents }], sentences, clientSecret /* live */, demo /* true in demo */ }`, or `null` when nothing is needed and the booking is already `confirmed`.

**Bookings and orders made by staff** follow the same rules with these differences. Staff may take any free time inside the resource's hours: no lead time (a slot that has just begun is fine), no `only` window, any five minutes instead of the shop's grid, up to a year ahead, no limits per contact. A first name is enough. `pay: "none"`: confirmed at once; the customer agreed to nothing, so the stored policy is `none` and no fee can ever be charged. `"link"`: confirmed at once and the time is kept; the customer gets a pay link for what is due now, sees the terms there, and paying is agreeing to them; until then no fee applies. `"cash"` or `"reader"`: what is due now is recorded as paid at the counter; there is no card, so a fee can not be more than what was paid.

`agreed: true` means the customer was shown `quote.policy.sentences` and went ahead. It is required when the policy type is not `none`. The booking keeps the sentences and the time (`agreed_at`): that is the shop's evidence in a dispute.

`book.start`, step by step (the others follow the same shape):

1. `quote`. Refuse on any error.
2. In one transaction: expire stale `pending` bookings for these resources, find or make the client, `engine.place` against current reservations, insert the booking as `pending` with `hold_until = now + holdMinutes`, `store.reserve`, `CoreOps.value.take` (gift card money, credits, a once-only code; they come back if the booking expires), insert the payment row as `open`. A `slot_taken` here is the answer to two people booking at once.
3. Outside the transaction: `gateway.customer`, `gateway.open`. Save `intent_id`. If the gateway fails, expire the booking and release.
4. If no payment is needed, confirm at once (step 5 without the gateway).
5. `pay.settle` (called by the page after the payment step, by the webhook, and by the sweep): if the payment is good, save the card and set `card_id`, confirm the booking, queue the confirmation, the reminder and the note to the shop. If the hold on the slot had expired, try to reserve it again; if someone else has it, refund or release at once and say so.

**The price they saw.** `book.start`, `order.start` and the four sales take `expectCents`: what the page showed as due now (`quote.dueNowCents`). When it is another amount by then, nothing is written and the answer is `conflict`, field `expectCents`, with `error.cents` (due now) and `error.quote` (the new quote): show it and let them press again. Left out, nothing is compared. `core.*.start` sends it by itself when it is given the quote. `quote.get` can not know that somebody who is not signed in has used a once-only code before; `book.start` then refuses with `code_invalid`.

**More guests, more terms.** With a fee or a hold by the guest, the terms follow the number of guests, down as well as up. When it goes up and money is at stake, the change is asked for first: without `agreed: true` the answer is `bad_request`, field `agreed`, and `error.quote` has the new terms with the card named. Show them with a button, and send the same again with `agreed: true`. When more has to be held than is held already, the answer then has a `payment` for the difference, a payment step like any other, and `booking` is still the old one: the change stands when that hold is good, and is forgotten when it is left. Without one, `payment` is null and the change is made. Fewer guests are changed at once. The shop's own change in the console never raises what a customer agreed to.

### Client (signed in)

`account.me` -> `{ client, upcoming /* each with its manage token */, past /* past and canceled, each with `cancelledAt` (ms, or null when it was not canceled; its date can still be to come), the visit fields and photos marked for the client; with `booking.pictures` upcoming and past visits also have `pictures`, as in manage.get */, photos /* of no listed visit */, receipts, cards, credits, plan, plans, vehicles, orders /* the open ones with their token */, passes }`. `plan` is the first of `plans`: `{ id, planId, name, priceCents, status, nextBillAt, endsAt, nextPlan, left: { period, today }, card, vehicleId, token, used }`. What was bought opens its own page (`purchase.get`) with `token`, null once that link is over: on a plan, on a pass, on each of `credits[].packs`, and on a receipt with a `purchaseId`, so that a gift card they bought can be opened and printed again. These tokens are in the buyer's own answer only. A pass also has `planId` or `packId` and `name`, all null for codes bought one by one. `credits[]` have `packs: [{ packId, name, left, expiresAt, token }]`. `used`, on passes, plans and `credits[]`: the last twenty times, newest first, `[{ at, uses, bookingId }]`, without what was given back; used by booking, it counts on the day of the visit. A booking that was given up or ran out unpaid is in neither list. `account.save { name, phone, address, prefs, marketingOk }`. `account.vehicle.save { vehicle }` `account.vehicle.remove { id }`. `account.card.forget { id }`. `account.plan.stop { id }` `account.plan.change { id, planId, vehicleId }` (a plan with the same interval from the next bill on, a vehicle at once) `account.plan.card { id }` -> `{ payment }` (a setup step, with its own terms: section 5). Without `id`: the first plan. `account.again { bookingId or orderId }` -> `{ kind, lines, answers, resourceId, partySize, vehicleId, dropped: [{ id, name }], lastCents, message }`: the lines to start again with, what is no longer offered, and what it cost last time. `answers` (visits only): what they answered then to the questions these lines still ask, without a choice that is no longer offered. `account.out { everywhere }`.

### Staff

| op | what it does |
|---|---|
| `staff.pin { pin }` | demo only |
| `staff.link { email }` -> `staff.open { email, code, keep }` | live: a 6-digit code by email. `{ session, staff }`. `keep`: this is my own phone, keep me signed in |
| `staff.me` `staff.out { everywhere }` | `{ staff, role, can: { refund, waiveFee, money, ... } }` |
| `admin.today { date }` | `{ date, next, bookings, orders, alerts: [{ kind, text, bookingId, orderId, paymentId, at }], totals }`. A booking has `people`, how many are coming, whatever kind it is: the party at a table, the places in a session or at an event, the guests of a catering day, else 1. `partySize` is only what a table was booked for, so show `people`. alerts: money that needs a look (`refund_returned` until it is dealt with, 14 days at most; `refund_waiting` until it has left), forms missing, an opening for someone waiting, low stock, messages not sent. `totals` for the owner only. The day ends at the last closing, so at 1 AM it is still the evening before |
| `admin.calendar { from, to, resourceId }` | `{ from, to, resources: [{ id, kind, name, capacity, days: [{ date, open, zones }] }], bookings, blocks }`. `bookings` have `people` too |
| `admin.booking.get { id }` | `{ booking, client, payments, forms, messages, timeline: [{ at, kind, text, by }], outcomes: { cancelByClient, cancelByShop, noShow } }`. outcomes: what each would mean in money right now, with its sentence, or null |
| `admin.booking.new { ...book.start args but cardId, zone, clientId, source, pay: "none" or "link" or "cash" or "reader" }` | a booking made at the counter or by phone: `{ booking, quote, link: { paymentId, cents, until, url } or null, message }`. `source`: `phone`, `walk_in` or `counter` |
| `admin.booking.edit { id, address, vehicle, note, answers, contact }` | corrects what was typed, on this booking only. A new email gets the confirmation, and the old link stops working |
| `admin.booking.send { id, what }` | `what`: `confirmation`, `forms` or `pay`. Sends it again and answers `{ sent, url, cents, text }`, so it can be shown as a code or sent by hand |
| `admin.booking.status { id, status }` | `arrived`, `done`, `confirmed` (undo) |
| `admin.booking.cancel { id, by: "shop" or "client", fee: "policy" or "none", reason, preview, expectCents }` | `{ preview, booking, outcome, money: { text, refundedCents, chargedCents, ... }, link }`. `link`: the card failed, so the fee is asked for this way. `none` after the deadline is for the owner. Messages still to go out about the visit are dropped |
| `admin.booking.noShow { id, fee: "policy" or "none", preview, expectCents }` | the same answer. Marks the no-show, applies the fee shown |
| `admin.booking.move { id, slot }` | free for the customer, whenever |
| `admin.booking.change { id, lines, partySize }` | other services, size or party. Priced again under the same policy; what was paid stays paid; the new length must fit. `{ booking, quote, overpaidCents }`: what to give back by hand |
| `admin.booking.repeat { id, everyWeeks, count }` | up to 12 more at the same time with the same person. `{ made, clashes: [{ date, start, why, message }] }`. A visit booked with a credit is repeated with credits, soonest first; what has no credit left is not made and is in `clashes` as `no_credit` |
| `admin.booking.say { id, what, minutes }` | `on_the_way`, `late` or `ready` to the customer |
| `admin.block.add { resourceId, start, end, note }` `admin.block.remove { id }` | time off. Over bookings it answers `conflict` with `error.bookings` |
| `admin.checkout.get { bookingId }` | `{ bookingId, lines, extras, subtotalCents, taxCents, totalCents, paid: [{ paymentId, how, cents, at }], held, dueCents, tips: [{ percent, cents }], maxCardTipCents, card: { brand, last4, mayCharge, why }, link }` |
| `admin.checkout.extra { bookingId, id or name + cents, qty, idem }` `admin.checkout.extra.remove { bookingId, id }` | add something at the chair. Both answer the checkout as it is now. Something typed by hand is not taxed |
| `admin.checkout.pay { bookingId, method, tipCents, amountCents, code, expectCents, idem }` | `method`: `saved_card`, `capture_hold`, `cash`, `reader`, `link`, `gift`. `{ status: "paid" or "processing" or "link_sent" or "failed", message, payment, releasedCents, checkout }`. A card that is declined is an answer, not an error: `link_sent` |
| `admin.checkout.release { bookingId }` | release a hold |
| `admin.clients { q, sort, page }` | `{ rows, total, page, pages }`. For role staff: `q` of 2 characters or more, 25 rows, no spending figures. A row says how often they came: `visits`, `orders` picked up, and `scans`, a code or pass shown at the counter with no bill behind it, which is how a shop with a line knows a visit |
| `admin.client.get { id }` | `{ client, vehicles, upcoming, visits, orders, notes, photos, payments, cards, credits, plan, vouchers, forms }`. Each photo says who it came from: `from: "client"` or `"staff"`. Writes an audit row |
| `admin.client.save { id, mergeId, name, email, phone, address, summary, tags, prefs, marketingOk, idem }` `admin.client.vehicle.save { clientId, vehicle, note, data }` `admin.client.note.add { clientId, body, pinned, idem }` `admin.client.note.remove { id }` | no `id`: a new client. `similar` lists who it may already be. Changing a client's email ends their sessions and tells the old address. An email or phone that another client already has answers `conflict` with `error.clientId`; the owner may then join the two with `mergeId`: everything moves to the one that stays |
| `admin.client.photo.add { id, clientId, bookingId, vehicleId, kind, caption, toClient, file, idem }` `admin.client.photo.remove { id }` | `kind`: `before`, `after`, `reference`. With `id` and no `file` it changes what is said about a photo; of a picture from the client only `vehicleId` can change |
| `admin.visit.save { bookingId, notes, data, toClient }` | the visit record that lands in the client book. `toClient: false` hides all of it from the client |
| `admin.orders { date }` | `{ date, later, received, making, ready, done, cancelled }`, lists of orders. |
| `admin.order.new { ...order.start args, pay: "none" or "cash" or "reader" or "link", expectCents }` | an order taken by phone or at the counter, things with `sell: false` too: `{ order, quote, link: { url, amountCents } or null }`. One for a day beyond `order.aheadDays` leaves the stock alone |
| `admin.order.get { id }` | `{ order, client, payments, timeline }` |
| `admin.order.status { id, status, pay, expectCents }` | paid at pickup: the same press takes it. `pay` is `cash` or `reader`, `expectCents` what the customer was told |
| `admin.order.time { id, minutes, from }` | later than promised: the new time, and an email to the customer. `from`: the `pickupAt` on the screen, so that a second tap adds nothing |
| `admin.order.number` | `{ number, day }` the next number for someone at the counter who has not ordered online, so that both stand in one line |
| `admin.stock` `admin.stock.set { id, left, soldOut, nextAt }` | `{ items: [{ id, kind, name, pool, counted, left, soldOut, nextAt, soldToday }] }` `{ item }` |
| `admin.queue` `admin.queue.add { lane, itemId, label, note, idem }` `admin.queue.step { id, status }` `admin.queue.remove { id }` `admin.queue.pause { on, reason, minutes, addMinutes }` | the live line, each answered with `{ lanes, entries, paused, reason, until, addMinutes }`. `pause` also stops online orders; gift cards, packs and prepaid codes can still be bought, and staff can still put a car in the line. `addMinutes` with `on: false`: open, but every new order takes this much longer (a busy hour). `reason` is public (`queue.get`): in the console say so beside the field |
| `admin.waits { date }` `admin.wait.remove { id }` | who is waiting for an opening on that day, those who wait over several days included, each with the free times (`slots`) |
| `admin.voucher.look { code or voucherId }` `admin.voucher.redeem { code or voucherId, uses, amountCents, bookingId, orderId, lane, idem }` | gift cards, passes and prepaid codes at the counter: `{ voucher, left }`, and `{ uses, cents, entry /* in the line */, payment }`. `voucherId` from the client's page, for someone whose phone is dead. The same one again within 10 seconds answers `conflict`; two washes are one call with `uses: 2`. Both also bring what the person at the car needs, on a counter tablet too: `preferences: [{ id, label }]`, the choices the holder said yes to, and `car: { year, make, model, color, plate, size, sizeName }` or null: the car a plan is for, or the one a pack or codes were bought for. When only the size is known the rest is null |
| `admin.voucher.raincheck { code or voucherId, reason: "rain" or "again", idem }` | one more of the same wash or visit, on the same code, for someone whose last one went wrong: for a use of the last 48 hours, once per use. `{ voucher, left }` |
| `admin.purchase.new { packId or planId or lines, clientId or client, pay, idem }` | a pack or prepaid codes sold at the counter (`cash`, `reader`), or a link to pay for them: `{ purchase, quote, vouchers, link, sentTo }`. A plan needs a card, so only `link` |
| `admin.plans { status }` | who has a plan: `{ rows: [{ id, clientName, name, status, nextBillAt, left, usedToday }], more }` |
| `admin.money.mine { from, to }` | the same for the person who is signed in: their own `visits`, sales and tips, `byDay` |

### Owner

| op | what it does |
|---|---|
| `admin.refund { paymentId, amountCents, reason, stillOwed, byHand, expectCents, idem }` | without an amount, all that is left. `stillOwed`: true, false or left out, section 5. `byHand: true`: the shop gave it back itself; it is written down, nothing is sent, and it is never more than what is left (not for a gift card or a credit: `not_allowed`). `expectCents`: what was shown as still refundable. A refund of a gift card, pack or prepaid code first takes the same value off the voucher or the credits; if less is left, less is refunded. `{ payment, refund: { ..., byHand, waiting, returned }, refundedCents, askedCents, leftCents, message }`; show `message`, it says where the refund stands. The same press again (same `idem`, two days) sends nothing: one that came back meanwhile is answered with `returned: true` and `refundedCents: 0` |
| `admin.fee.waive { paymentId or bookingId }` | refunds a fee, or marks it so it is never charged. `bookingId`: a deposit that was kept, or a hold, also one the fee is being taken from right now. A fee that is being charged to a card this minute: `conflict`, and nothing is touched |
| `admin.day.close { date, resourceId, then, reason, preview, expectCents, idem }` | no new bookings that day, for everyone or one person. `then`: `keep` the visits that are booked, or `cancel` them and give everything back. `{ preview, bookings: [{ id, start, client, returnsCents }], returnsCents, failed, message }`. `expectCents` is the `returnsCents` the owner was shown (0 for `keep`). Visits that have begun stay; one that could not be cancelled is in `failed` |
| `admin.order.cancel { id, refund, reason, expectCents }` | `{ order, refundedCents }` |
| `admin.client.photo.share { id, on, how, caption }` | `how` the client agreed: form, message or spoken. Off removes the public copy at once. A picture that came from the client is refused (`not_allowed`): the work in it is somebody else's |
| `admin.catalog.get` `admin.catalog.save { set, add, remove }` | `set: { "services.skin-fade.priceCents": 4800, "hours.2": ["10:00","19:00"] }`, `add: { services: [...] }`, `remove: { services: ["id"] }`. Checked by `engine.normalize`. Refuses what is in `locked` (`id`, `demo`, `preview`, `live`, `tz` and more). `{ config, changes, added, removed, ignored, locked, message }`; the old values go in the audit row |
| `admin.vouchers { q, kind }` `admin.voucher.issue { amountCents or serviceId or itemId, to, client, message, expiresAt, pay, idem }` `admin.voucher.adjust { id, amountCents or uses, reason, idem }` `admin.voucher.void { id, reason }` `admin.voucher.resend { id, newCode }` | `{ rows, more }`, `{ voucher, shown, qr, emailed }`, then `{ voucher }`. `pay`: `none`, `cash`, `reader`. `reason`: `goodwill`, `correction`, `replaced`, `other`. Resend goes only to the first recipient; `newCode` ends the old code. A card for an item (`itemId`, anything from `items` that is not hidden) is one of it, priced as it is today: `kind: "service"`, `serviceId: null`, the thing in `item`. It is used at the counter, on a bill or into a lane; online it is refused with words that say so. `demoLink`, only in a demo: as in `purchase.get` |
| `admin.money { from, to }` | `{ salesCents, taxCents, tipsCents, feesCents, soldCents /* gift cards and packs */, refundsCents, netCents, takenCents, depositsHeldCents, giftOwedCents, creditsOwed, byDay, byHour, byMethod, byLine, byResource }`. A sale is a visit or an order that is paid and has taken place, or a plan's paid bill. A deposit for a visit to come is held; a gift card is owed. `byMethod` has a row `hand` for card payments given back by hand, so that `card` matches Stripe |
| `admin.payments { from, to, status, page }` | `{ rows, total, page, pages }`; `status` also `refunded` and `disputed`. A row has `refunds` (as in `admin.refund`) and `returnedCents`: sent back by the bank and not with the customer yet |
| `admin.messages { page }` | `{ rows, total, page, pages }`: template, masked recipient, status and time, and the text with links hidden |
| `admin.credit.adjust { clientId, serviceId, delta, reason, idem }` | a free session, or taking one back. `reason`: goodwill, correction, other |
| `admin.plan.stop { id }` `admin.plan.cardLink { id }` | stops a plan at the end of its period for someone who asks in person; emails them a sign-in link, to use another card |
| `admin.staff` `admin.staff.save { id, email, name, role, resourceId, active }` | `{ rows, resources }` `{ staff }`. Switching someone off ends their sessions |
| `admin.station.open { name }` | makes this device a station: `{ session }` for 16 hours |
| `admin.clients.import { rows }` | up to 200 people from the old booking system: name, email, phone, note, tags, lastVisit. Joined by email or phone, never marked as agreeing to reminders. `{ added, updated, unchanged, skipped: [{ row, why }] }` |
| `admin.export { what, from, to }` | `bookings`, `orders`, `payments` or `clients` as CSV text |
| `admin.status` | what is connected and when it last worked: payments (test or live), email, texts, the last event from Stripe, the last sweep; and `confirm`, what the shop still has to say yes to |
| `admin.audit { from, to, staffId, action, page }` | `{ rows: [{ at, who, did, about, changes }], total, page, pages }` |
| `admin.client.export { id }` `admin.client.erase { id }` | section 12 |
| `admin.demo.reset` | demo only |

Status messages (`booking_on_the_way`, `booking_late`, `booking_ready`, `order_ready`) are queued 20 seconds ahead, and dropped if the status is undone before that. When something is paid in full, by any means, pay links still open for it are closed.

### System

`sys.sweep`: settle, then expire, `pending` bookings, orders and purchases past `hold_until` (cancel their intents, release slots and stock); place holds and charge balances that are due (a failure tells the customer and the shop); tell the next person waiting when an opening fits them; send queued messages (too late to be of use: `dropped`, not sent); deliver gift cards that are due; settle payments stuck in `processing`; remove provisional clients, old sessions, old limiter rows and message rows older than 90 days. Every step is safe to run twice, and at the same time as anything else. `{ counts, failed }`.
`sys.event { id, type, intentId, subscriptionId }`: drop if `events` has the id; otherwise settle. The event id is written in the same transaction as the result. A renewal adds that period's credits once, keyed by the invoice id.

## 10. The facade (`Core`)

`Core.init(SHOP)` returns `core`. Every method that touches data returns a promise and resolves to the operation's answer: `{ ok: true, ... }` or `{ ok: false, error: { code, message, field } }`. It does not reject, offline included. What an operation takes and answers is in section 9, under the name in the comment.

```
core.catalog() -> { ok, shop, stock, line, pay }          cached; fresh on "catalog", "stock" and "line" events
core.days(q) -> { days: [{ date, open, left, reason, message }] }  slots.days. `from` is today when left out
core.slots(q) -> { date, slots, reason, message }         slots.day
core.next(q) -> { slots, reason, message }                slots.next. A slot, or a time of core.pickup(), goes back the way it came
core.quote(request) -> quote                              quote.get
core.local.quote(request) -> quote                        sync, for instant totals while choosing. `partial: true` when a code, a gift card or a
                                                          credit is not in it. The server's quote decides.
core.pickup({ lines, wanted }) -> { readyAt, earliest, slots }      order.times
core.line() -> the live line, with readAt                 queue.get
core.gallery() -> { photos }                              gallery.get

core.book.start(args)   core.order.start(args)   core.gift.start(args)   core.pack.start(args)   core.plan.start(args)   core.code.start(args)
core.order.get(token)   core.order.cancel(token) core.order.watch(token, fn) -> stop()      fn gets each new answer of order.get; stops by itself
core.gift.check(code)   core.gift.open(code)     core.purchase.get(token)     core.purchase.cancel(token)
core.stockWait(id, client)
core.manage.get(token)  core.manage.cancel(token) core.manage.move(token, slot) core.manage.change(token, { lines, partySize })
core.manage.card(token) core.manage.form(token, formId, answers, signedName)
core.manage.picture.add(token, file, { caption }) core.manage.picture.remove(token, id)      file: a File as an input gives it; it goes through core.photo
core.photo(file) -> { type, base64 }        any photo from an input as a JPEG for `file`: upright, 1600 px at most, without the place it was taken.
                                            { ok: false, error } in plain words when it can not be read. For the console too
core.wait.join(args)    core.wait.get(token)     core.wait.leave(token)

core.pay.mount(el, payment, { appearance, fonts, text, summary, keep }) -> { ok }
core.pay.confirm() -> { ok: true, status: "succeeded" | "authorized" | "processing", booking | order | purchase, message }
                    | { ok: false, error: { code, message, field, final } }
core.pay.unmount()
core.pay.leave(started) -> { ok, left, paid, message }      someone goes back from the payment step: see "Going back" below
core.pay.resume() -> the same as confirm(), with `kept`, or null      call once when the page opens: finishes a payment after a bank's own page
core.pay.link(token)    core.pay.linkStart(token, tipCents)

core.account.link(email) core.account.open(token) core.account.me() core.account.save(patch) core.account.out({ everywhere })
core.account.signedIn() -> bool, sync
core.account.sample() -> { ok, client }      only in a demo: signs in as the sample client with the fullest page, or as shop.js `sampleRegular`
core.account.saveVehicle(v) core.account.removeVehicle(id) core.account.forgetCard(id)
core.account.stopPlan({ id }) core.account.changePlan({ id, planId, vehicleId }) core.account.planCard({ id })      id: for someone with more than one plan
core.account.again(id)                                    a booking's or an order's id

core.staff.<name>(args) core.admin.<name>(args)           the console only. core.admin("booking.status", args) also works
core.staff.signedIn() -> bool, sync
core.admin.slots(q) core.admin.days(q) core.admin.next(q) the free times by the rules for staff

core.token(name) -> token | null            reads "m" "in" "o" "g" "p" "w" "c" from the address once, removes it, keeps it for this page
core.remember(key, value, { personal }) -> bool    small things on this device: last order, last vehicle size. Anything that looks like a contact detail
                                            is refused (false) without personal: true, which is for a customer who ticked "remember me"
core.recall(key) -> value | null            core.forget(key)      without a key: everything
core.on(name, fn) -> off()                  "catalog" "stock" "line" "booking" "order" "account": fn({ name, elsewhere /* another tab did it */ })
                                            "line_read": fn({ name, at }), each time the line was read, changed or not
                                            "notice": fn({ name, message }), a sentence to show. One that stands is told to late listeners too
core.sample                                 the facts that are stand-ins in a preview. [] otherwise
core.previewLine() -> text                  the line under "The payment step". "" when live
core.money(cents) core.moneyExact(cents)
core.time.now() core.time.today() core.time.label(ms, style) core.time.parts(ms) core.time.toMs(date, minutes) core.time.addDays(date, n)
core.open() -> { open, until, next, label } open now, in the shop's zone
core.qr(text) -> SVG element
core.ics(booking or order, { title, note }) -> a calendar file as a data: URL. After a move it replaces the first entry. `title` and `note` are the
                                            page's own words for it. A stay of days with an hour to bring it in is an entry at that hour, else it takes the whole day
core.sentence(error) -> text                a plain sentence for any refusal: its message when it has one a visitor can read, else ours for its code
core.idem()                                 a fresh idempotency key
```

**The page shows sentences, never codes.** Every answer of the facade that is a refusal has a `message` that can be shown as it is, also when a server, a script or a thrown error had none. `code` is for the program: a page that has only that asks `core.sentence({ code })`. `core.time.label` puts a no-break space before AM and PM, so the two never end up on two lines; compare times by their `start` and not by their label, and split a label at `/\s/`. Messages, calendar files and all that the server writes keep the plain space.

**The price they saw.** `core.book.start`, `core.order.start`, `core.gift.start`, `core.pack.start`, `core.plan.start` and `core.code.start` take the quote the page showed as `quote` and send its `dueNowCents` as `expectCents` (section 9). The quote itself stays on the page. A quote that is `partial` is not sent along, because it left something out; `expectCents` given by the page itself wins.

```js
let quote = await core.quote(wanted);                 // shown: the price and quote.policy.sentences
const answer = await core.book.start({ lines, slot, client, agreed: true, quote, idem });
if (!answer.ok && answer.error.field === "expectCents") {
  quote = answer.error.quote;                         // nothing was booked: show error.message with the new price and terms
}
```

The next press sends the new quote, with the same `idem`.

`core.ready()` resolves to `{ ok: true }`, or to `{ ok: false, error }` when the server does not answer. It rejects, with one plain sentence, only when a script of the core did not load or the address is not https. A read that got no answer is asked once more by itself; a write never is, except `pay.settle`.

`core.shop` is the site's own `shop.js`, normalized, with the values from the catalog laid over it, thing by thing by id. A price changed in the console shows, and fields a site added for itself are still there.

**The clock of a demo.** `?demoTime=11:20` in the address of any page opens the demo at 11:20 of the shop's day: today, or the next day on which the shop is open then (`?demoTime=2027-01-05T11:20` names the day). The clock goes on from there and is kept with the demo's data, so every page of the site and the console agree. A different time starts the demo again, and what was booked in it is gone with it: the sample day is made for one moment (who is in the chair, what is paid, which visits are over), and at another hour it would show finished visits ahead or missed ones behind. So one walk through the site and the console uses one `?demoTime`, or names it on the first page only: a page opened without it keeps the clock, and so do the site's own links. `?demoTime=now` goes back to the real time. Live mode ignores it. `?demo=in` in the address of `owner.html` opens a demo's console signed in, for a showcase; a real shop's asks for the code by email as ever. `sites/tools/qa.js --at 11:20` takes its pictures at that hour.

Demo: `core.js` loads the operations, the device's storage, the payment stand-in and `seed.js`, and runs in the page. They come in two parts, so that a first screen shows its real times after less than half of them: first `tables.js`, `ops.js`, `ops-book.js`, `ops-order.js`, `store-local.js`, `gateway-demo.js` and `seed.js`, which is all that `catalog.get`, `slots.day`, `slots.days`, `slots.next`, `queue.get` and `order.times` read from; then, as soon as the demo is open and without anybody waiting for it, `ops-pay.js`, `ops-extras.js`, `ops-account.js`, `ops-clients.js`, `ops-staff.js` and `ops-owner.js`. Every other operation waits for the second part by itself, and so do those six when the owner has changed the shop in the console, so a page never has to know which part it is in. Only code that reaches past `core` into `CoreOps` must not count on the second part right after `ready()`. The data is made again after 24 hours, and when `shop.js` has changed. It is made in the order a visitor needs it: today and the next three days with the orders, the shelf and the line, then `ready()` answers; then the days to come; then four months of past while the page is idle. An operation that reads what is not there yet waits for it, so nothing ever answers from half a shop: a signed-in caller, a link and everything that writes wait for all of it. A page that is closed in the middle leaves a mark, and the next one makes the same shop whole. Live: it loads `live.js`, which posts `{ op, args, shop }` to `SHOP.live.api` with the session token if there is one. The client session is kept in `localStorage` under `core:<shop id>:session`, the staff session in `sessionStorage` (in `localStorage` for a station and for `keep: true`).

### The payment step

`core.pay.mount(el, payment, opts)` fills `el` with:

- **live:** Stripe's Payment Element (card, Apple Pay, Google Pay), themed from `opts.appearance` and `opts.fonts`. Stripe.js is loaded from Stripe at this moment and at no other.
- **demo:** a labelled preview. It lists what would be charged now, held, and due later, then says once: "Preview. This is not sent to the shop. Nothing is booked or charged. No card is asked for: on the live site, the card field from Stripe appears here." A site's own words for it (`text.preview_note`) take its place, and nothing is added to them. It never shows a card input. With `?outcomes` in the address it also offers "Card declined" and "Bank asks for approval" (the next press approves), so every site's error states can be seen.

The name of the preview box (`text.preview_title`) is a `legend`: a label, not a heading. `legend: false` keeps it for screen readers only, for a page that has a heading over the step. A card that is only saved reads "Your card is kept on file. Nothing is charged now." until it is saved.

`summary: false` leaves its own price rows out, for a page that shows them already. `keep` is a small value that `resume()` gives back as `kept`.

`core.pay.confirm()` finishes the step (live: `stripe.confirmPayment` or `confirmSetup` with `redirect: "if_required"`; demo: `CoreGatewayDemo.finish`), then calls `pay.settle`. `processing` is good news that is not final yet: say that an email follows. Codes: `payment_failed` (declined), `needs_action` (the bank wants to ask the customer), `slot_taken` (someone else has it; the money is on its way back), `bad_request`, `not_ready`, `server`. Without `final: true` the same step can be tried again; with it, start again from the form. When the bank said no on its own page, `resume()` also brings `payment`, to mount again.

**Going back.** `core.pay.leave(started)` gives up what a `*.start` made and nobody paid for: the time, the stock, a code, credits and gift card money are free again at once, not after ten minutes. `started` is the answer of the `*.start`, or what `resume()` gave back.

- Call it when the customer leaves the payment step on purpose: Back, Escape, a close button, another service or another step of the page. Call it before the step is taken off the page. After it, a new `*.start` needs a new `idem`: the old one would find what was given up.
- Do not call it on a reload, on `pagehide`, `beforeunload` or `visibilitychange`, and not when the page opens with `resume()` on its way. An approval on the bank's own page looks just like that, and the customer comes back to pay. What nobody comes back to ends by itself after `holdMinutes`.
- It first asks whether the money is in. Something that was paid, held or is on its way is never touched: `left` is false, and `paid` brings the same as `confirm()` for the last page. `message` is there when it has to be told, for example that the bank is still looking. A new card for a booking that stands, a pay link, or something without a payment: `left` false, nothing happens.
- Pressed twice it is done once, with the same answer. While `confirm()` is running it answers `conflict` and changes nothing. After `ok: false` it can be called again.

Whenever `core.mode` is `"demo"`, the payment step, the confirmation, and the manage, account, order and gift parts draw a line the site can style but not remove: "Preview. This is not sent to the shop. Nothing is booked or charged." It is on the page once: a part that is open inside another one leaves it to the outer one, and while the payment step shows its note, the line waits.

### Parts (`core.parts`)

Semantic markup with class hooks, behavior, focus handling and messages. No colors, no fonts, no layout: the site styles them. A site may build its own version of any part on the facade; the payment step always goes through `core.pay.mount` or `core.parts.pay`.

```
core.parts.times(el, query, opts)      the days and the free times. With ../core/calendar.js on the page: a month calendar to open (opts.calendar: false for the list). query: { lines, resourceId, partySize, postal, zone, moving }.
                                       opts: onPick(slot, date), onWait(date, until), waitUntil, date, short
core.parts.fields(el, list, opts)      questions or a form from shop.js as fields; also the types "name", "email" and "phone".
                                       opts: map(field, box) -> read(), sign. The handle adds { read, check, showError, signedName }
core.parts.pay(el, payment, opts)      summary lines, policy sentences, the payment step, the button, the error line.
                                       opts: what ("booking" | "order" | "gift" | "pack" | "plan" | "code" | "card"), quote, token, query, onNext(slot), onRestart(),
                                       heading: false when the page has its own over it (the name then goes to screen readers).
                                       promise: the good answer of confirm(); { ok: false, error } when it can not be finished; null when closed first
core.parts.done(el, result, opts)      what was just booked, ordered or bought. opts: token, calendar (as for manage)
core.parts.problem(el, error, opts)    a refusal in words, with the next free times as buttons. opts: onNext(slot), onRestart(), query
core.parts.manage(el, opts)            reads #m=: the booking, cancel with the outcome shown first, move, how many are coming, a different card, forms to fill in, and pictures when the shop asks for them
                                       opts: calendar. false leaves "Add to calendar" out; a function(booking) gives { title, note } for the entry
core.parts.pictures(el, token, opts)   the pictures a customer adds to a booking: what shop.js asks, a button, what is there with a way to take it away,
                                       how many are left. Draws nothing when the shop does not ask. For a page that wants it by itself: after booking, say.
                                       opts: known (an answer of core.manage.get). Tells on: "picture", "picture_removed"
core.parts.account(el, opts)           reads #in=, or signs in by emailed link; upcoming, past, receipts, saved cards, credits, plan, vehicles.
                                       opts: onAgain(answer, visit)
core.parts.order(el, token, opts)      order status that updates itself. token null: reads #o=
core.parts.purchase(el, token, opts)   a gift card or a prepaid code: code, QR, uses left, print. token null: reads #g=
core.parts.paylink(el, opts)           reads #p=: what it is for, the tip, the payment step
core.parts.gift(el, opts)              reads #c=: a gift card, for the person who got it
core.parts.wait(el, opts)              reads #w=: a place on the waiting list, and the openings to take. opts: onPick(slot, wait)
core.parts.fromLink(el, opts)          the right one of the above for the link the page was opened with. One page for every emailed link.
                                       opts for one of them go under its name: { manage: {...} }
core.parts.load()                      a part stands in for itself until parts.js is there; this waits for the file
```

Every part gives its handle back at once: `{ destroy }`, with `promise`, `refresh()` and `root` where they apply. Every part takes `text` (`{ key: "sentence" }`; `error_<code>` for a refusal), `on(what, detail)` (what happened), `level` (of its heading, 2 unless told), `focus`, `inner` (options for the parts it opens), and `appearance` and `fonts` for the payment step.

Class hooks are `c-<part>` and `c-<part>__<element>`; they, the text keys and what each part tells `on` are listed in `parts.js`.

What the parts do by themselves, so that a site does not have to:

- **pay**: the amount and the terms once. A row of the summary whose amount the terms already say is left out. When the time to pay has run out there is one sentence and one button, and the prices and terms are gone. `what: "booking"` offers the next free times only when the time went to someone else.
- **paylink**: one heading, "Balance (ABC234)" or "Deposit (ABC234)", from the first row of the payment (`title_for`), and "Paid" once it is (`title_paid`). A site that sets `title` keeps its own.
- **times**, **wait** and **manage**: when nothing is free they say `answer.message`, the shop's own reason. A day that has one can be opened to read it. A site's own `reason_<reason>` wins over it.
- **account**: no "Coming up" for a shop without services. A visit that is checked in says so and what is left to pay, and has no "Change or cancel". With a canceled visit among the past ones the list is called "Past and canceled" (`past_cancelled`), and each says when it was canceled; a site's own `past` stays.
- **purchase**, **gift**: only the buyer (#g=) sees what a gift card cost, and it is left off the printed card. The page of the one who gets it (#c=) has no money rows.

Every interactive element is a real `button`, `a`, `input` or `select` with a label. Errors are announced (`role="alert"`), and focus moves to what changed.

## 11. The server

`server/http.mjs` exports `handle(request, env, deps)`; the three functions are thin wrappers.

- In the page `live.js` posts to it: `CoreLive.make(shop, { fetch, sentence })`. An answer that can not be read, or a refusal whose message is empty or a code word, gets a plain sentence from `sentence(error)` before the page sees it.
- `POST /api` body `{ op, args, shop }`. `shop` must equal `CORE_SHOP_ID`. The caller comes from the bearer token alone: a core session, looked up by hash (`sessions`, kind `client` or `staff`), and for staff the `staff` row must be `active`, read again on every request. Builds `ctx`, runs `CoreOps.call`. Answers carry `Cache-Control: no-store`.
- `POST /stripe-webhook` raw body, 256 KB at most. `gateway.event` then `sys.event`. On a failure it answers 500, so that Stripe sends it again. An event about something the core does not know answers 200 and changes nothing.
- Messages that are due are sent right after a request that queued one, so a sign-in link does not wait for the cron.
- `POST /cron` with the header `x-cron-secret`, compared in constant time. Runs `sys.sweep`. Answers with counts only.

Rules: a request whose `Origin` is present and not in `CORE_ALLOWED_ORIGINS` gets 403; the content type must be `application/json`; the one matching origin is echoed with `Vary: Origin`, never `*`. CORS is not an access control: every rule in section 9 holds without it. `ctx.ip` is the address the hosting platform reports (`CORE_IP_HEADER`, default `cf-connecting-ip`), never a value the caller can choose; IPv6 is cut to /64; limiter keys hold a hash, not the address. One log line per request, never with arguments, tokens, emails or message text.

Environment names (their values never go in the repo or a chat):

| name | what |
|---|---|
| `CORE_SHOP_ID` `CORE_SITE_URL` `CORE_ALLOWED_ORIGINS` | which shop, its address, who may call |
| `CORE_DB_URL` `CORE_DB_CA` | the database, as the role `core_app`; optional: the certificate it has to show |
| `CORE_LINK_KEY` `CORE_CRON_SECRET` | random, 32 characters or more, and not the same |
| `STRIPE_SECRET_KEY` `STRIPE_PUBLISHABLE_KEY` `STRIPE_WEBHOOK_SECRET` | the shop's own Stripe account |
| `RESEND_API_KEY` `MAIL_FROM` | optional: without them messages stay `held`, and the console says so |
| `TWILIO_ACCOUNT_SID` `TWILIO_AUTH_TOKEN` `TWILIO_FROM` | optional: text messages. Without them a text goes by email when there is an address, else it stays `held` |
| `SUPABASE_URL` `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEYS` | photo storage only, used by `files.mjs` and never put in `ctx` |
| `CORE_ENV` `STRIPE_API_BASE` | tests only. An address for Stripe is used only when `CORE_ENV` is `test` and the key starts with `sk_test_` |

It fails closed: with a value missing or wrong, every request gets 500 and one fixed line.

## 12. Keeping and deleting

- `admin.client.export` returns everything held on a client as JSON. Its photos say who they came from.
- `admin.client.erase` answers `conflict` while there is a coming booking, an unpaid amount or an active plan. It removes notes, photos and their files (the pictures the client added to a booking too), vehicles, form answers, sessions, messages and saved cards (at Stripe too; Stripe keeps its own customer record); blanks the client row and the contact, notes, answers, address and visit record on their bookings and orders; and keeps bookings, orders, payments and refunds as amounts and dates. Prepaid visits are given up; a gift card keeps its money without the names. When a photo arrives at the same moment it answers `conflict` as well, and is run again. `{ erased, removed, givenUp, kept, message }`.
- Never stored anywhere: a card number, an expiry or a security code typed by a person, a token, a code, a password.
- Staff notes, answers, visit notes and visit data never go into a message, a subject line, Stripe or a log. Message subjects never name a service.

## 13. Tests

- `test/*.test.mjs`, one per file of the core (`node --test sites/core/test/ops-book.test.mjs`). `harness.mjs` opens a shop from `shops.mjs` with a clock, a mailbox and people to call as. `ops-pay.test.mjs` also runs with `CORE_TEST_PG=1` (Postgres), `CORE_TEST_STRIPE=1` (the Stripe adapter), and both.
- `test/store-contract.mjs`, `test/gateway-contract.mjs`: one suite each, run against both implementations.
- `server/test/*.test.mjs`: Postgres (20 customers booking one slot at once, closed tables), the Stripe adapter against `stripe-stub.mjs`, signatures and replays, `http.mjs`, mail and files. They need Postgres 16 (`server/test/pg.mjs`).
- A test of speed uses `quick(name, most, work)` from `test/pace.mjs`, which allows for a busy machine. `CORE_TEST_PACE=1` prints the numbers; set `most` from those.
- `test/seed.test.mjs`: the rules of the sample activity, on the four test shops. `seed-parts.test.mjs`: a page closed halfway, two at once, questions asked early. `seed-sites.test.mjs`: the `shop.js` of every site next to `core/`: a time for the first service today or tomorrow and three soon, a full day further on, every payment against the shop's own terms, and answers that fit their fields (`CORE_TEST_SHOP=<shop id>` for one). Run it after a change to a site's `shop.js`.
- `test/core-browser.mjs`, `seed-browser.mjs`, `parts-browser.mjs`, `console-browser.mjs`, `kit-browser.mjs`: in Chromium, run with `node`.
- `test/console-words.test.mjs`: the words of `console/*.js` and `parts.js` as text. No straight apostrophe in what a person reads, and a card keeps its name after a payment.

## 14. Words

Everything a customer or the owner reads is plain: short sentences, the number in the sentence, no slogans, no exclamation marks, no long dashes. Say what happened and what to do next: "That time was just taken. Here are the next three."

## 16. Still to do

- Whoever connects the first shop, in Stripe's test mode, where the stand-in had to guess: have the bank refuse a charge of a saved card, and see whether a failed charge is left; pay a bill that is paid already. Both answers are handled.
- The studio's owner decides: staff may cancel with `by: "shop"`, which is free for the customer after the deadline too. The audit log has it.
