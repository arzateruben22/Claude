# UPSCALE Members Barber Suite

The website of a real one-chair barbershop. The page is a contact sheet of the shop's own cuts: ring one, see what to ask for, what it costs and when it is free. Private: `noindex, nofollow` on every page, `preview: true` in `shop.js`.

Run it from the repo: serve `sites/` with any static server and open `upscale-site/`. No build step.

| File | What it is |
|---|---|
| `shop.js` | Every fact. The only place to change a price, a time, a photo or a sentence. Change the same words in `index.html`, then run `node sites/core/tools/check-static.mjs sites/upscale-site` |
| `index.html`, `app.js` | The page. `app.js` keeps what is open in one object and draws from it |
| `account.html`, `account.js` | Your cuts: the customer's side, installable |
| `booking.js` | Choosing a time and leaving a name, on both pages. `Cut.commit` at its end is where a choice becomes a booking |
| `cut.js` | What both pages share |
| `ring.js` | The grease pencil. It marks two things only: a photo that is picked and an appointment that is booked |
| `style.css` | The look |
| `logo.svg` | The shop's logo as outlines |

**A new photo:** save it as `photos/<id>-480.jpg` and `photos/<id>-960.jpg` (4 to 5, untouched), add it to `photos` in `shop.js` and a frame to `index.html`. Taking one out of `shop.js` takes its frame off the page.

**Looking at the rare states** (preview only): `?times=full` (a full day), `?times=none` (nothing for two weeks), `?times=error` (times don't load). A closed day: any Sunday under "Another day". Without hours the page has no times and says "Online booking isn't open yet."

**Sample, until the shop confirms it:** hours (Tuesday to Saturday, 9 to 6), one chair, and the terms: card saved under $150, 20% deposit from $150, 24 hours' notice. They live in `sample` in `shop.js` and the page says so beside them.

**The shop still has to give:** address, map link, phone, email, hours, terms, parking, walk-ins, Instagram handle, how to book the Sunday and before or after hour cuts the Early Bird text mentions, an email for alerts, its own Stripe account and a mail service. The shop's old booking link is not verified.

**The barber still has to check:** the eight cut names and "Ask for" sentences; which services each photo points to (High Skin Fade, Low Taper and Burst Fade follow the shop's own tiles; the shop also used the Line Up photo for Early Bird, which the page does not show); the nine sentences that tell services apart; the line about hair units; the short service names; that everyone pictured agreed, and whether anyone is under 18.

**Taps, from the first screen of a phone:** price of the first cut 0, any other price 1, a photo and its service 1, a time 2, hours 1.

Fonts: Big Shoulders Display and Familjen Grotesk, SIL Open Font License (`fonts/OFL.txt`). The photo that grows out of its frame and goes back takes its idea from the "Flip gallery" prompt; no code of it is used.
