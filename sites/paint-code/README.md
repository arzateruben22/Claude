# Halide Paint Studio (style: Paint Code)

A made-up two-bay paint correction and coating studio in Costa Mesa. Everything on it is sample: prices, hours, address, phone, the car in the record. The street does not exist.

Run it: serve the repo root with any static server and open `sites/paint-code/`.

- **The panel** (`panel.js`): paint under a lamp, drawn on the graphics chip through `core/kit/gl.js`. Without WebGL2 it is two gradients and an SVG. Without JavaScript it is four still drawings. The plumbing idea (one rectangle, one fragment shader, pointer input) is a port of `animated-shader-hero` from the studio's 21st.dev library. Its look is not used.
- **Prices, hours, days, colors, policy:** `shop.js`. The same prices stand in `index.html` for visitors without JavaScript; `node sites/core/tools/check-static.mjs sites/paint-code` compares them.
- **The five lines and the open plan:** `app.js`. **Dates, details, card terms:** `sheet.js`. **The last button:** `booking.js`.
- **Looks that are hard to reach by hand (demo only):** add `?look=full`, `nofit`, `error`, `offline`, `closed` or `plain` (no WebGL) to the address.

## Missing

- Photos. There are none, and no empty frames. To take, indoors, one hard light, no flash, no filter, camera square to the panel: a hood taped down the middle, left untouched, right corrected (3:2); the gauge on a panel, reading sharp (4:5); the lamp's reflection on finished paint (1:1); water beading on a coated panel (1:1); a finished car in the bay, front three-quarter (3:2); the door of unit 9 from the lot (16:9).
- A real client's bookkeeper confirms the sales tax before launch. The page shows none.
- Check the name again before this is shown as anyone's real business.

## Taps

Starting price: 0. Exact price and days: 1. Another size: 1 more. Bay chart from a line: 2. Free inspection times: 1. Wash times: 1. Address, hours, directions: 1, then 1.
