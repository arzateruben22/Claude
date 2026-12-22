# Over the Coals: Pinquito Barbecue Co.

A made-up Santa Maria style barbecue caterer in Fullerton, California, with a weekend counter. The page answers one question: how much food for 40 people, and what does it cost. Everything on it is sample data and the page says so.

Run it from the repo root with any static server, for example `npx http-server . -p 8080`, then open `/sites/over-the-coals/`.

## Where things are

- `shop.js`: prices, price steps, hours, terms, extras, the counter, what one person eats (`perHead`), how each way of serving is worded, directions, photos. Change facts here, and the same words in `index.html`, which is what shows with JavaScript off. `node sites/core/tools/check-static.mjs sites/over-the-coals` finds a difference.
- `app.js`: one object, `choice`, and `paint()`, which writes the page from it. The money starts in `startBooking` and `startOrder` at the end.
- `pit.js`: the roasts, the grate and the coals. The number of roasts is real: one for every `perHead.roastLb` pounds. Without WebGL the same outlines stand there in black.
- `style.css`: four colors at the top, two typefaces in `fonts/` (Dela Gothic One for figures, Zilla Slab for words, both under the SIL Open Font License).

## States that are hard to reach by hand

Add to the address, in the demo only: `?show=full` (first month full), `?show=error`, `?show=offline`, `?show=closed` (counter), `?show=soldout`, `?show=last` (a returning customer), `?show=plain` (no canvas).
The counter takes orders from two days ahead, so on some weekdays it is closed by itself. Set the computer's date to a Friday or Saturday to see it open.

## Taps

What 40 people cost and get: none. Each other way of serving: none for the price, one to choose it. All the prices: one, and back with the number kept. From 40 to 75 people brought to you, up to the payment button: the number, "We bring it", "Check your date", a day, a time, "Hold", then the form. Hours and address: one.

## Before a real shop uses it

The shop signs off the arithmetic in `perHead`, its prices, terms, hours and delivery ZIPs. Photos to take: the grate full of tri-tip from the side with the flame visible (3:2), hands on the wheel (4:5), one plate from above (1:1), the pit at an event before guests arrive (3:2), the crew at work (3:2). A photo that is not set in `shop.js` is not drawn.
