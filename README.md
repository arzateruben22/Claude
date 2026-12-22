# Taqueria Los Güeros

The site of a real taqueria, 628 W La Palma Ave, Anaheim, CA. A pickup order page in English and Spanish: the whole
menu is one table, and every price is the button that orders it. It is a private preview (`noindex, nofollow`): the
shop has confirmed nothing yet, its name and address included.

**Run it.** Serve this folder with any static server and open `index.html`. No build step. In the preview the orders
live in the browser: nothing is sent and nothing is charged. `account.html` opens an order, a pay link and the
customer's own page. `owner.html` is the shop's side (PIN 2468, preview only).

**See other days.** `?demoTime=12:05`, `07:00`, `20:58` or `now`. `?outcomes` picks what the bank says to a card.
`?show=out`, `full`, `paused`, `error`, or `cash` (the page if the shop takes no cards: a menu, no online orders).

| To change | Go to |
|---|---|
| prices, items, meats, hours, tax, tips, pickup rules | `shop.js`, and the same prices and hours in `index.html` for people without JavaScript |
| words, both languages | `js/words.js`; names and ingredients in Spanish are in `shop.js` under `es` |
| the look | the variables at the top of `css/styles.css` |

**Sample, until the shop confirms it:** the 16 items, what is in them, all prices, hours, sales tax, tip choices, pickup
times and how many orders fit in one. The page says "sample" wherever one shows.

**Needed from the shop:** which shops are theirs; cards or cash only; hours and holidays; phone; the menu with prices;
what comes on each item; salsas; how long an order takes at noon; whether they want orders ahead; the email that gets
the orders; someone to read the Spanish. **From the studio:** the shop's own Stripe account, the server
(`sites/core/server`), a privacy page (`privacyUrl`, needed before `live`), and the word to publish. Then `confirm`,
`live` and `preview: false` in `shop.js`, in that order.

**Photos to take** (none is shown until there is a real one): the trompo from the customer's side, 4:5; one taco of each
meat, same plate, from above, 1:1; the salsa bar, 3:2; the front from the street, 3:2; the people on the line, with
their consent, 3:2. They go in `media/`; the page has no place for a photo until the first one is there.

**Taps, on a phone.** Any price: 0. Three tacos: 3. A burrito to the payment: 3, a name and an email. Directions: 2.
The last order again, to the payment: 2.

**The studio's other sites** are in `sites/`: start with `sites/CLAUDE.md` and `sites/README.md`. The booking, order and
payment code this page runs on is `sites/core/`.
