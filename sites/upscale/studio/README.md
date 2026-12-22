# UPSCALE Members Barber Suite: Studio

One of two designs made for a real barbershop that it did not choose, kept as a style of its own. The page asks one question, "What are you coming in for?", and answers it with one service, one price and the one it is mixed up with. Private: `noindex, nofollow` on every page, `preview: true` in `shop.js`. Nothing is sent, booked or charged until the shop is connected (`../../core/README.md`).

Run it from the repo: serve `sites/` with any static server and open `upscale/studio/`. No build step. It needs `../../core/` and, for the logo, the icon and the photos, `../../upscale-site/`. The owner's side is `owner.html`, PIN 2468 in the preview. Connected, the three UPSCALE designs share one book. In the preview the sample book on a device starts over when another of the three is opened, because each has its own colors for the owner's side and the core takes that for a changed shop.

| To change | Where |
|---|---|
| A price, time, photo, hour or term | `../../upscale-site/shop.js`. `shop.js` here is **a copy**, made by `sites/studio/build.sh`. Change the same words in `index.html`, then run `node sites/core/tools/check-static.mjs sites/upscale/studio` |
| The six questions and their sentences | `skin.js`, and the same words in `index.html` |
| The look | `style.css`, colors at the top; the colors of the owner's page in `skin.js` |
| The page, and what is open on it | `index.html`, `app.js`; `page.js` keeps what is open in one object, `view`, and the browser's Back in step with it |
| The answer, days and times, who it is for | `block.js` |
| The kept time, the card, the confirmation, moving | `book.js` |
| How the block opens out of a row | `slide.js` |
| Every link the shop's messages open (`#m=` visit, `#in=` sign in, `#p=` pay, `#w=` waiting list) | `account.html`, `account.js` |

**Sample until the shop confirms it:** hours (Tuesday to Saturday, 9 to 6), one chair, and the terms: card kept under $150 with half the price for a missed visit, 20% deposit from $150, 24 hours' notice. They live in `sample` in `shop.js`, and the page says so beside them. The clients on Your visits and in the owner's side are samples too.

**The shop has to give:** address, map link, phone, email, hours, terms, parking, walk-ins, Instagram handle, how to book the Sunday and before or after hour cuts, its own Stripe account and a mail service. The link at the top says Hours until there is an address, then Find us.

**The barber has to check:** the six questions and their sentences, the cut names and "Ask for" sentences, which services each photo points to, that everyone pictured agreed.

**Photos to take, upright (4 to 5), by the window, no filter:** a plain Haircut from the front and the side; a Kids cut, with a parent's yes in writing; an early cut at 6; one hair unit before, fitted and after. The early and hair unit answers have no photo today, and the kids answer has one. Files go in `../../upscale-site/photos/` as `<id>-480.jpg` and `<id>-960.jpg`, with a line in `photos` in the shared `shop.js` that names the service: the photo then shows in that answer and under Cuts from the chair by itself. The front door and the chair have no place on the page until there is an address.

**Taps on a phone, from the first screen:** a price and its time 1 (0 for the first two on the list below), the look-alike's price 1, free times 2, booked 5 with a card (4 for the free consultation), Book it again to a time 1, hours 1.

**Rare states, preview only:** `?outcomes` (declined card, bank approval), `?times=full`, `?times=none`, `?times=error`, `?times=closed`, `?times=taken`, `?demoTime=2027-01-05T14:00` (another day; starts the sample data over).

Fonts: Young Serif and Source Sans 3, SIL Open Font License (`fonts/OFL.txt`). Nothing on this page is ported from a component library.
