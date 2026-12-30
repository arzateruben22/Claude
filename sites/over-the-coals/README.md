# Over the Coals: Pinquito Barbecue Co.

A made-up Santa Maria style barbecue caterer in Fullerton, California, with a weekend counter. The page answers one question: how much food for 40 people, and what does it cost. Everything on it is sample data and the page says so.

Run it from the repo root with any static server, for example `npx http-server . -p 8080`, then open `/sites/over-the-coals/`.

## Where things are

- `shop.js`: prices, price steps, hours, terms, extras, the counter, what one person eats (`perHead`, and the same pounds in `prep` for the console), how each way of serving is worded, directions. Change facts here, and the same words in `index.html`, which is what shows with JavaScript off. `node sites/core/tools/check-static.mjs sites/over-the-coals` finds a difference.
- `app.js`: one object, `choice`, and `paint()`, which writes the page from it. `checkout.js`: holding the date, paying, the confirmation, the counter's order, the list for a full day. `food.js`: people into pounds, for every page.
- `account.html`: the page behind every emailed link (booking, order, gift card, pay link, list, sign-in). `gift.html`: selling a gift card. `owner.html`: the console, PIN 2468 in the demo.
- `pit.js`: the grill on every page. Live coals behind a steel grate, a roast laid on for every `perHead.roastLb` pounds (the number is real), and the count of people standing behind it in steel. `Pit.make(host, canvas)` gives `load`, `number`, `fit` and `light`. Past two rows the view steps back. The fire rests a few seconds after the last touch, so an open page costs nothing. Without WebGL, and with `?show=plain`, the same parts are laid together once and stand still; without JavaScript a still picture of 40 stands there.
- `wheel.js`: the pit after dark. The wheel is a slider: drag it round, tap it, or use the arrow keys, and the cables lift the grate off the coals.
- `style.css`: four colors at the top, two typefaces in `fonts/` (Dela Gothic One for figures, Zilla Slab for words, both under the SIL Open Font License). Everything about the grill is sized from `--s`, pixels to the millimeter, and `--n`, the height of the figures.

## The pictures

Nothing here is a photo. The pit, the meat, the figures, the red front and the board at the counter were modelled for this site and rendered with Blender; the page says it is a demo. A real shop should replace `img/board.webp` with its own plate. The scripts are in `tools/`: `pit.py` (coals, grate, roasts), `front.py`, `night.py`, `board.py`, all sharing `shoot.py`, and `finish.py`, which grades the renders and packs them into `img/`. `pit.webp` holds what daylight shows and `fire.webp` what the coals light, in the same places, so the page can turn the fire up and down by itself. The same goes for `night.webp` and `night-fire.webp`. The `-s` files are the small ones for phones.

## States that are hard to reach by hand

Add to the address, in the demo only: `?show=full` (first month full), `?show=error`, `?show=offline`, `?show=closed` (counter), `?show=soldout`, `?show=last` (a returning customer), `?show=plain` (the grill without its canvas).
`?people=75&way=delivered` opens the page on that quote; "Copy this quote" writes such a link.
`?outcomes` lets you choose what the bank says at the payment. `?demoTime=2027-01-16T13:20` opens the demo on a Saturday at 1:20 PM, with the counter open; `?demoTime=now` goes back.

## Taps

What 40 people cost and get: none. Each other way of serving: none for the price, one to choose it. All the prices: one, and back with the number kept. From 40 to 75 people brought to you, up to the payment: seven and the typing (type a number, "We bring it", "Check your date", a day, a time, the terms, "Go on to pay"). Hours and address: one, and one more to call. A returning customer: two to the open days.

## Before a real shop uses it

Still missing, from the shop: its Stripe account, a mail service for the emails, a map address (`mapsUrl`), and the sales tax rule for catering and gift cards. The shop signs off the arithmetic in `perHead`, its prices, terms, hours and delivery ZIPs. Photos worth taking: one plate as served, from above and a little to the side, for the counter; the pit at an event before the guests arrive; the crew at work.

**The end of the page** (`section.last`): the pit after closing. A number pressed there sets the number at the top, where the price is.
