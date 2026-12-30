# UPSCALE Members Barber Suite

The website of a real barbershop: the services, the shop's own work, booking, the client's page and the owner's console. Private: `noindex, nofollow` on every page, `preview: true` in `shop.js`. Nothing is sent, booked or charged until the shop is connected (`../core/README.md`).

Run it from the repo: serve `sites/` with any static server and open `upscale-site/`. No build step. The owner's side is `owner.html`, PIN 2468 in the preview.

| To change | Where |
|---|---|
| A price, time, photo, hour, term or sentence | `shop.js`. Change the same words in `index.html`, then run `node sites/core/tools/check-static.mjs sites/upscale-site` |
| The look | `style.css`; the pencil ring in `ring.js`, which marks a picked photo or a booked appointment and nothing else |
| The page, and what is open on it | `index.html`, `app.js`; what the pages share is in `cut.js` |
| Times, details, card, confirmation, moving | `booking.js` |
| Your cuts: every link the shop's messages open (`#m=` visit, `#in=` sign in, `#p=` pay, `#w=` waiting list) | `account.html`, `account.js`; `sw.js` keeps it readable without a signal |

**A new photo:** `photos/<id>-480.webp` and `-960.webp` (4 to 5, in color, untouched), a line in `photos` in `shop.js` with its label (`look`) and what to ask for (`finish`), and its button in See the work in `index.html`. The page turns it black and white by itself; the files stay as they were taken. The first photo in `shop.js` is the large one. Out of `shop.js`, a photo is gone from the page. The `.jpg` copies and `logo.svg` are for the two studies in `../upscale/`, which read them from here; the logo of these pages is drawn at the top of each page.

**Sample until the shop confirms it:** hours (Tuesday to Saturday, 9 to 6), one chair, and the terms: card kept under $150 with half the price for a missed visit, 20% deposit from $150, 24 hours' notice; closed on December 25 and January 1. They live in `sample` in `shop.js`, and the page says so beside them. The clients in the console and on Your cuts are samples too; no photo is ever attached to one.

**The shop has to give:** address, map link, phone, email, hours, terms, parking, walk-ins, Instagram handle, how to book the Sunday and before or after hour cuts the Early Bird text mentions, how many weeks between cuts for reminders (`againDays`), an email for alerts, its own Stripe account and a mail service. Its old booking link is not verified.

**The barber has to check:** the eight cut names and "Ask for" sentences; which services each photo points to (the shop also used the Line Up photo for Early Bird, which the page does not show); the nine sentences that tell services apart; the line about hair units; the short service names; that everyone pictured agreed, and whether anyone is under 18.

**Photos to take, upright, by the window, no filter:** a head-on and a side view of a plain Haircut; a Kids cut (with a parent's yes in writing); a Scissor Haircut; a hot towel in use; one hair unit before, fitted and after. The front door with its sign, the chair and the parking have no place on the page yet; they belong beside Hours once there is an address. Pictures of a client's own visit are added in the console and show on that client's page only.

**Taps on a phone:** first price 0, any other price 1 (haircuts and hair units each fold into one line), a photo with its services 1, a time 2, hours 1, "Same again" to a time 2, the visit booked on this phone 1.

**What the phone keeps:** a booking made on it (time, service, link) stands at the top of the first screen and on Your cuts without signing in, until it is over, canceled or signed out. A time held for a card step that was closed or lost is given back the next time the page opens. A payment the bank is still checking is never dropped: Back and Close wait for it.

**The word in each price row** is the next free time of that service. It is asked for when the list comes on the screen, and again after a booking.

**Rare states, preview only:** `?times=full`, `?times=none`, `?times=error`, `?outcomes` (declined card, bank approval), `?demoTime=2027-01-05T14:00` (another day; starts the sample data over).

Fonts: Big Shoulders Display and Familjen Grotesk, SIL Open Font License (`fonts/OFL.txt`).

## The look

A quiet list, then a gallery. The first screen is the grey of the shop's walls (`#DFE2E4`) and nothing but the services: three lines in large, light type, the next free chair beside them. No photo stands there.

**See the work** is a black room of its own. One photo is large; the other seven stand beside it, each with its own name under it. Press one and the two trade places. Next to the large one: its name, what to ask the barber for, and the services that make it, with a time. The photos are black and white here so that eight pictures taken on eight days belong together; press the large one and it opens in full, in color. The gallery is the owner's saved "Flip gallery" prompt from 21st.dev, written again in plain JavaScript (`put()` in `app.js`). Its autoplay is left out on purpose: somebody may be reading or booking.

The corners around the large photo are the corners of the shop's logo. They are the only ornament.

Nobody's face, hair, body or clothes are changed, and nobody is mirrored. There are no stock photographs and no generated pictures here, and none may be added: people would take them for this shop's work.
