# Halide Paint Studio (style: Paint Code)

A made-up two-bay paint correction and coating studio in Costa Mesa. Everything on it is sample: prices, hours, address, phone, the car in the sample record. The street does not exist.

Run it: serve the repo root with any static server and open `sites/paint-code/`. The owner's side is `owner.html` (the demo PIN is on the page). In the demo everything stays on the visitor's own device: no card is asked for and no email goes out, so the pages show the link the email would have carried. Going live changes `live` in `shop.js` and nothing else here (`sites/core/README.md`).

- **Prices, hours, days, colors, policy, the sample record:** `shop.js`. The same prices stand in `index.html` for visitors without JavaScript; `node sites/core/tools/check-static.mjs sites/paint-code` compares them.
- **Look:** `style.css`, colors at the top. **The painted panel:** `panel.js`, drawn through `core/kit/gl.js`; without WebGL2 it is two gradients and an SVG, without JavaScript four still drawings. The plumbing (one rectangle, one fragment shader, pointer input) is a port of `animated-shader-hero` from the studio's 21st.dev library. Its look is not used.
- **The five lines and the open plan:** `app.js`. **Dates, details, card, confirmation:** `sheet.js`. **One try at a booking:** `booking.js`.
- **Every link in an email:** `account.html` and `account.js` (`#m=` a booking, `#in=` signing in, `#p=` a pay link, `#w=` a place on the waiting list).
- **States that are hard to reach by hand (demo only):** `?look=full`, `nofit`, `error`, `offline`, `closed` or `plain` (no WebGL); `?outcomes` offers a declined card and a bank that asks; `?demoTime=2027-01-04T09:00` sets the clock.

## Missing

- Photos, from the client. There are none, and no empty frames. To take, indoors, one hard light, no flash, no filter, camera square to the panel: a hood taped down the middle, left untouched, right corrected (3:2); the gauge on a panel, reading sharp (4:5); the lamp's reflection on finished paint (1:1); water beading on a coated panel (1:1); a finished car in the bay, front three-quarter (3:2); the door of unit 9 from the lot (16:9). They go in `img/` and are listed in `site.photos` in `shop.js`. Photos of a client's own car are added in the owner's console and show on that car's record.
- The sales tax, from the client's bookkeeper, before launch. The page shows none.
- A check of the name before this is shown as anyone's real business.

## Taps

Starting price: 0. Exact price and days: 1. Another size: 1 more. Bay chart from a line: 2. Card step from a cold start: 5 and the typing; the sixth saves the card. Free inspection times: 1, booked in 4. Wash times: 1. Move or cancel from the email: 3 and 2. Address, hours, directions: 1, then 1.
