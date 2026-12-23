# Halide Paint Studio (style: Paint Code)

A made-up two-bay paint correction and coating studio in Costa Mesa. Everything on it is sample: prices, hours, address, phone, the car in the sample record. The street does not exist.

Run it: serve the repo root with any static server and open `sites/paint-code/`. The owner's side is `owner.html` (the demo PIN is on the page). In the demo everything stays on the visitor's own device: no card is asked for and no email goes out, so the pages show the link the email would have carried. Going live changes `live` in `shop.js` and nothing else here (`sites/core/README.md`).

- **Prices, hours, days, colors, policy, the sample record:** `shop.js`. The same prices stand in `index.html` for visitors without JavaScript; `node sites/core/tools/check-static.mjs sites/paint-code` compares them.
- **Look:** `style.css`, colors at the top. Nothing on the page has a frame: the floor of the studio is the page, and the car, the taped panel, the cut piece of paint and the model of the lot stand on it.
- **The car under the lamp:** `panel.js`, drawn through `core/kit/gl.js`. The car, the bay and the tools are one rendered picture (`img/hood.webp`); the paint on it is worked out live, so the lamp, the marks and the visitor's color are real answers. `img/paint.webp` says where the paint is. Without WebGL2 or JavaScript the page lays three pictures over each other in CSS: the car in gray, the same car multiplied by the color, and what the paint reflects (`img/gloss.webp`).
- **The other pictures** work the same way and take the visitor's color too: `stages*.webp` (one panel after each stage), `limits*.webp` (paint cut through), `lot*.webp` (the lot; `lot.webp` with door 9 up while the studio is open, `lot-closed.webp` with it down).
- **How they were made:** `tools/`, all modelled in Blender's Python (`bpy`), nothing bought or downloaded. `hood.py`, `stages.py`, `limits.py`, `lot.py` and `props.py` render; `trade.py` holds the polisher, clay, foam, bottle and applicator; `gloss.mjs` runs the page's own paint program for the still reflections; `finish.py` turns it all into `img/`. Each file says at the top how to run it.
- **The five lines and the open plan:** `app.js`. **Dates, details, card, confirmation:** `sheet.js`. **One try at a booking:** `booking.js`.
- **Every link in an email:** `account.html` and `account.js` (`#m=` a booking, `#in=` signing in, `#p=` a pay link, `#w=` a place on the waiting list).
- **States that are hard to reach by hand (demo only):** `?look=full`, `nofit`, `error`, `offline`, `closed` or `plain` (no WebGL); `?outcomes` offers a declined card and a bank that asks; `?demoTime=2027-01-04T09:00` sets the clock.

## Missing

- Photos, from the client. The page doesn't need them to stand, and it says that its car is a 3D model. Worth taking for a real studio, indoors, one hard light, no flash, no filter: a hood taped down the middle, left untouched, right corrected; the gauge on a panel, reading sharp; a finished car in the bay. Photos of a client's own car are added in the owner's console and show on that car's record.
- The sales tax, from the client's bookkeeper, before launch. The page shows none.
- A check of the name before this is shown as anyone's real business.

## Taps

Starting price: 0. Exact price and days: 1. Another size: 1 more. Bay chart from a line: 2. Card step from a cold start: 5 and the typing; the sixth saves the card. Free inspection times: 1, booked in 4. Wash times: 1. Move or cancel from the email: 3 and 2. Address, hours, directions: 1, then 1.
