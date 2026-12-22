# How a site is built here

For whoever builds or edits a site in `sites/`. The owner's standing rules are in `CLAUDE.md` and win over anything below. The backend is `core/`; its contract is `core/API.md`.

Every site shares the same wiring and the same checks. Nothing else. Its look, layout, type, words and way of choosing are its own.

## 1. The folder

```
sites/<id>/
  index.html      the site. Complete and readable before any script runs
  account.html    booking links, order status, sign-in, receipts (whatever this site's emailed links open)
  owner.html      loads the shared owner console. Not linked from the public pages, except a small "Owner" link in a demo
  shop.js         every business fact, once (core/API.md section 4)
  style.css       this site's look
  app.js          this site's behaviour
  <effect>.js     the signature effect, if it is big enough to deserve a file
  fonts/          woff2 files and their licence
  img/            optimised pictures, if there are any
  README.md       what it is, how to run it, what is sample, what is missing, where to change things
```

Plain HTML, CSS and JavaScript. No framework, no build step, no library for one effect. Nothing loads from another host.

## 2. Facts live in one place

- `shop.js` holds every name, price, time, hour, address and policy, with ids that never change.
- The HTML repeats what a visitor needs with JavaScript off: every service or dish with its price, the hours, the address, how to book. `node sites/core/tools/check-static.mjs sites/<id>` compares the two and fails on a difference.
- Scripts render from `core.shop` and `core.catalog()`, and render again on `core.on("catalog")`. A price the owner changes in the console shows on the page.
- A made-up shop has `demo: true` and says so on every page: "Demo site: sample prices, hours and address".
- A real shop has `preview: true` until its owner approves. A fact it has not confirmed is `null` and its piece of the page is left out. Stand-in hours and terms go in `sample`, and the page says "Preview: sample times until the shop confirms its hours" next to them. Never a made-up review, rating, award, person or number.

## 3. Wiring

```html
<script defer src="shop.js"></script>
<script defer src="../core/engine.js"></script>
<script defer src="../core/core.js"></script>
<script defer src="app.js"></script>
```

```js
const core = Core.init(window.SHOP);
paintPrices();                                   // from core.shop: instant
core.ready().then(paintOpenings);                // openings, stock and the live line need the store
core.on("catalog", paintPrices);
```

**Booking, end to end:**

```js
const days = await core.days({ lines, count: 14, resourceId });       // which dates have room
const day = await core.slots({ lines, date, resourceId });            // the times on one date
const total = core.local.quote({ kind: "booking", lines, slot });     // instant total while choosing
const res = await core.book.start({ lines, slot, client: { name, email, phone }, agreed: true, idem });
if (!res.ok) return showError(res.error);                             // slot_taken carries error.next: three more times
if (res.payment) await core.parts.pay(el, res.payment, { text }).promise;   // the only payment step there is
showConfirmation(res.booking);
```

Orders (`core.order.start`), gift cards (`core.gift.start`), prepaid codes, packs and plans follow the same shape. The page a link opens uses `core.parts.manage`, `account`, `order`, `purchase` or `paylink`, or its own version of them on the same calls.

Rules that save an afternoon:

- One `idem` per attempt: `core.idem()` when the form opens, a new one only after a success or a change of what is being bought.
- Show `quote.policy.sentences` (or your own words with the same numbers) right above the button that commits. `agreed: true` means the customer saw them.
- The label of the paying button carries the amount: "Pay $22.50 and book".
- Times come from `core.time`, never from the visitor's clock. "Today" is the shop's today.
- Handle these errors by name: `slot_taken`, `sold_out`, `closed`, `too_soon`, `out_of_area`, `code_invalid`, `gift_empty`, `payment_failed`, `expired`, `rate_limited`, `server`. Say what happened and what to do next. The sentence in `error.message` is fine as it is.
- Text goes on the page with `textContent` or built elements. Never `innerHTML` with a value.
- Never draw a card field. Never ask for a card number in any other field.

## 4. The design standard

The owner's words: "it should come close to as a fully edited from scratch impression", "every website has its own vibe", "removing any cheap or ai slop designs you catch".

**Lead with one question.** The first screen on a phone answers the question this customer came with. Prices are one tap away at most, booking or ordering two taps from a service. A returning customer goes straight to it.

**One real detail** of the business shapes the page. Everything else stays quiet.

**One great moment.** Each site has one interaction or drawn surface a visitor would describe to a friend, made with real craft, on the first screen or one thumb-scroll away. It never delays a price or the Book button.

**Not the same bones.** Twenty sites stand next to each other. A name on the left, two links on the right, a headline, a framed row of four cells with one filled, ruled rows with the price on the right and a dark bar pinned to the bottom: that is a template with a new font. Change the bones, not the paint.

**Cut on sight:**

- hero slogans, copy that could sit on another business's page, exclamation marks, long dashes
- a small capitals or mono label above every heading; numbered sections ("01 Prices") that count nothing
- the second half of a heading in grey or italic
- grids of rounded cards; pills on everything; floating badges; soft shadows on white cards; glass
- a centred hero with two stacked buttons; bento grids; logo rows; marquees
- a dark page with one neon accent; purple to blue; default gradients; blurry colour clouds
- icons that decorate; emoji; stock or generated photos passed off as the shop's
- made-up proof: reviews, ratings, counters, "trusted by", "most popular"
- empty photo frames, grey boxes, "photo goes here". A photo that is not there is not drawn, and a section that holds only photos, heading included, is not there until one is set in `shop.js`. The list of photos to take lives in the site's README
- costume: a theme worn like fancy dress (rubber stamps, saloon type, fake torn paper) instead of one real detail used with restraint
- loading intros; scroll effects that hold the page; a hover state that hides information
- type pairs every template uses (Inter, Playfair, Poppins, Montserrat, Space Grotesk, Instrument Serif, Cormorant with Jost)

**Type set by hand:** apostrophes and quotes are the curved ones in everything people read (’ “ ”), feet and inches excepted; no single short word left alone on a headline's last line; a price, a time and its AM or PM never break apart. Text messages keep the straight ones: one curved mark halves what fits in a message and doubles its price.

**Craft that shows:** figures that line up; prices set with as much care as the name; optical sizes and tight tracking on big type, looser on small; a grid that means something; one easing curve and two or three durations for the whole site; what opens grows from what was pressed; a chosen thing keeps its look everywhere it appears (list, summary, confirmation, receipt).

**Small states, all designed:** selected, pressed, keyboard focus, loading, empty, error, sold out, fully booked, long names, missing photo, back from payment, offline, reduced motion.

## 5. Effects

- At most three on a site. Each explains something, confirms something, or shows the work.
- Runs on a mid-range phone: only `transform` and `opacity` for things that move, no scroll listeners that lay the page out again, canvas and WebGL stop when off screen, and there is a still version when WebGL is missing.
- `prefers-reduced-motion`: the page holds still and every state still reads.
- `core/kit/move.js` moves a chosen thing from where it was pressed to where it lands (`CoreKit.swap`), and page to page. `core/kit/gl.js` is the one drawing surface for a shader (`CoreKit.gl`). Both hold still by themselves under reduced motion. Use them instead of writing your own.
- Every step answers at once. The new price, time and button are there on the first frame; the movement is on top of that, 320 ms at most, and nothing waits for the network.
- A saved 21st.dev prompt may be ported when it passes all four checks in the library (speed, brand, the real thing, phones). Restyle it until it belongs to the site. Say in the site's README which one it was. The library is private: never copy its text or files into this repo.

Budgets, compressed: the site's own scripts 45 KB, its styles 25 KB, fonts 160 KB in at most five files, the first screen's pictures 200 KB.

## 6. Everyone can use it

- Tap targets 44 px or more. Body text 16 px or more; nothing a person must read under 13 px. Contrast 4.5 to 1.
- Real `button`, `a`, `input`, `select`, `fieldset`, `table`. A label on every field. `autocomplete`, `inputmode` and `enterkeyhint` where they help.
- Everything works with a keyboard, in an order that makes sense, with a focus ring designed for this site. A sheet or dialog traps focus, closes with Escape and with the phone's Back button, and gives focus back.
- What changes is announced (`aria-live`, or focus moves to it).
- Fonts and pictures keep their space while loading. No jump.
- Sizes in `rem` where text is involved, so the page survives a doubled text size: stack instead of squeezing, never break a word in the middle.
- Phone safe areas. A pinned bar never covers the last thing on the page.

## 7. Fonts

`npm pack @fontsource/<font>` or `@fontsource-variable/<font>` in a temporary folder, copy the Latin woff2 files you use and the licence into `fonts/`. Preload the one the first screen needs. `font-display: swap` with a fallback tuned with `size-adjust` so nothing jumps.

## 8. Checks before it is done

```
node sites/core/tools/check-static.mjs sites/<id>
node sites/tools/qa.js sites/<id>/ --quick          while working: 390 and 1440
node sites/tools/qa.js sites/<id>/ sites/<id>/account.html          before saying it is done: every size, 200% text, no script, reduced motion
```

Then, in Chromium at 390 and 1440, by script and by eye:

1. The five customer tasks, with the tap counts written down: find a price and a time; tell apart the two things easiest to confuse; go from the site's signature to the right service and back without losing your place; change your mind and finish with nothing left over from the first choice; find the shop, its hours and how to get there.
2. The whole money path: book or order, the payment step, a declined card (`?outcomes`), the confirmation, the emailed link, moving, cancelling with the outcome shown first.
3. The same booking in `owner.html`: it is there, it can be checked in, charged and refunded, and the client is in the client book.
4. Screenshots of every screen at 390 and 1440, looked at one by one, next to the other sites. If it could be mistaken for one of them, it is not done.

Read the copy aloud. Rewrite any line the owner of this business would feel awkward saying.

## 9. The site's README

Ten to thirty lines: what the business is (made up or real), how to run it, what is sample, what is missing and who has to supply it, the tap counts, and where to change prices, hours, photos and the look.
