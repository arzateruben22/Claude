# UPSCALE Members Barber Suite

The website of a real barbershop: a haircut chart made of the shop's own cuts, prices, booking, the client's page and the owner's console. Private: `noindex, nofollow` on every page, `preview: true` in `shop.js`. Nothing is sent, booked or charged until the shop is connected (`../core/README.md`).

Run it from the repo: serve `sites/` with any static server and open `upscale-site/`. No build step. The owner's side is `owner.html`, PIN 2468 in the preview.

| To change | Where |
|---|---|
| A price, time, photo, hour, term or sentence | `shop.js`. Change the same words in `index.html`, then run `node sites/core/tools/check-static.mjs sites/upscale-site` |
| The look | `style.css`; the pencil ring in `ring.js`, which marks a picked photo or a booked appointment and nothing else |
| The page, and what is open on it | `index.html`, `app.js`; what the pages share is in `cut.js` |
| Times, details, card, confirmation, moving | `booking.js` |
| Your cuts: every link the shop's messages open (`#m=` visit, `#in=` sign in, `#p=` pay, `#w=` waiting list) | `account.html`, `account.js`; `sw.js` keeps it readable without a signal |

**A new photo:** `photos/<id>-480.webp` and `-960.webp` (4 to 5, untouched), a line in `photos` in `shop.js`, and its button in the chart in `index.html`. That is enough: it stands on the line as a print with its room around it, like Line Up. To let the head stand free like the others, run the three scripts in `tools/` (`mask.py`, `cutout.py` with the neck and cape drawn by hand, `reach.py`) and put the four numbers of the last one under `cut`. Out of `shop.js`, a photo is gone from the chart. The `.jpg` copies and `logo.svg` are for the two studies in `../upscale/`, which read them from here; the logo of these pages is drawn at the top of each page. The first photo also has a tiny blurred copy of itself inside `index.html`: make it again if that photo changes.

**Sample until the shop confirms it:** hours (Tuesday to Saturday, 9 to 6), one chair, and the terms: card kept under $150 with half the price for a missed visit, 20% deposit from $150, 24 hours' notice; closed on December 25 and January 1. They live in `sample` in `shop.js`, and the page says so beside them. The clients in the console and on Your cuts are samples too; no photo is ever attached to one.

**The shop has to give:** address, map link, phone, email, hours, terms, parking, walk-ins, Instagram handle, how to book the Sunday and before or after hour cuts the Early Bird text mentions, how many weeks between cuts for reminders (`againDays`), an email for alerts, its own Stripe account and a mail service. Its old booking link is not verified.

**The barber has to check:** the eight cut names and "Ask for" sentences; which services each photo points to (the shop also used the Line Up photo for Early Bird, which the page does not show); the nine sentences that tell services apart; the line about hair units; the short service names; that everyone pictured agreed, and whether anyone is under 18.

**Photos to take, upright, by the window, no filter:** a head-on and a side view of a plain Haircut; a Kids cut (with a parent's yes in writing); a Scissor Haircut; a hot towel in use; one hair unit before, fitted and after; for the chart. The front door with its sign, the chair and the parking have no place on the page yet; they belong beside Hours once there is an address. Pictures of a client's own visit are added in the console and show on that client's page only.

**Taps on a phone:** first price 0, any other price 1 or 2 (haircuts and hair units each fold into one row), a photo with its services 1, a time 2, hours 1, "Same again" to a time 2, the visit booked on this phone 1.

**What the phone keeps:** a booking made on it (time, service, link) stands at the top of the first screen and on Your cuts without signing in, until it is over, canceled or signed out. A time held for a card step that was closed or lost is given back the next time the page opens. A payment the bank is still checking is never dropped: Back and Close wait for it.

**The word in each price row** is the next free time of that service. It is asked for when the list comes on the screen, and again after a booking.

**Rare states, preview only:** `?times=full`, `?times=none`, `?times=error`, `?outcomes` (declined card, bank approval), `?demoTime=2027-01-05T14:00` (another day; starts the sample data over).

Fonts: Big Shoulders Display and Familjen Grotesk, SIL Open Font License (`fonts/OFL.txt`).

## The look

The chart on a barbershop's wall, made of this shop's own work. The page is the grey of its walls (`#DFE2E4`), the type is black, and the people are the only color. One client stands in the middle of the first screen with the name of the cut on both sides of the head; press another in the row below and that one comes up from behind the line. On the left it says what to ask for, on the right what it costs and the next free time.

Only the room is cut away. Nobody's face, hair, body or clothes are changed, nobody is mirrored, and the whole photo is one press away. There are no stock photographs and no generated pictures here, and none may be added: people would take them for this shop's work.
