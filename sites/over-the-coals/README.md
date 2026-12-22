# Over the Coals: Pinquito Barbecue Co.

A made-up Santa Maria style barbecue caterer in Fullerton, California, with a weekend counter. The page answers one question: how much food for 40 people, and what does it cost. Everything on it is sample data and the page says so.

Run it from the repo root with any static server, for example `npx http-server . -p 8080`, then open `/sites/over-the-coals/`.

## Where things are

- `shop.js`: prices, price steps, hours, terms, extras, the counter, what one person eats (`perHead`, and the same pounds in `prep` for the console), how each way of serving is worded, directions, photos. Change facts here, and the same words in `index.html`, which is what shows with JavaScript off. `node sites/core/tools/check-static.mjs sites/over-the-coals` finds a difference.
- `app.js`: one object, `choice`, and `paint()`, which writes the page from it. `checkout.js`: holding the date, paying, the confirmation, the counter's order, the list for a full day. `food.js`: people into pounds, for every page.
- `account.html`: the page behind every emailed link (booking, order, gift card, pay link, list, sign-in). `gift.html`: selling a gift card. `owner.html`: the console, PIN 2468 in the demo.
- `pit.js`: the roasts, the grate and the coals. The number of roasts is real: one for every `perHead.roastLb` pounds. Without WebGL the same outlines stand there in black.
- `style.css`: four colors at the top, two typefaces in `fonts/` (Dela Gothic One for figures, Zilla Slab for words, both under the SIL Open Font License).

## States that are hard to reach by hand

Add to the address, in the demo only: `?show=full` (first month full), `?show=error`, `?show=offline`, `?show=closed` (counter), `?show=soldout`, `?show=last` (a returning customer), `?show=plain` (no canvas).
`?people=75&way=delivered` opens the page on that quote; "Copy this quote" writes such a link.
`?outcomes` lets you choose what the bank says at the payment. `?demoTime=2027-01-16T13:20` opens the demo on a Saturday at 1:20 PM, with the counter open; `?demoTime=now` goes back.

## Taps

What 40 people cost and get: none. Each other way of serving: none for the price, one to choose it. All the prices: one, and back with the number kept. From 40 to 75 people brought to you, up to the payment: seven and the typing (type a number, "We bring it", "Check your date", a day, a time, the terms, "Go on to pay"). Hours and address: one, and one more to call. A returning customer: two to the open days.

## Before a real shop uses it

Still missing, from the shop: its Stripe account, a mail service for the emails, a map address (`mapsUrl`), and the sales tax rule for catering and gift cards. The shop signs off the arithmetic in `perHead`, its prices, terms, hours and delivery ZIPs. Photos to take: the grate full of tri-tip from the side with the flame visible (3:2), hands on the wheel (4:5), one plate from above (1:1), the pit at an event before guests arrive (3:2), the crew at work (3:2). A photo that is not set in `shop.js` is not drawn.
