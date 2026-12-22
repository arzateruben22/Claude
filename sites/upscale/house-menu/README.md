# House Menu

A style study for UPSCALE Members Barber Suite, a real barbershop whose owner has agreed to be shown. The shop chose another design (`../../upscale-site/`); this one stays as a style of its own. It answers one question, "What does it cost?": ten prices painted big on one green wall. Tap a price and the shop's appointment card comes up, already filled in with that service and the first opening. Private: `noindex, nofollow`, `preview: true`.

Run it from the repo: serve `sites/` with any static server and open `upscale/house-menu/`. No build step.

| File | What it is |
|---|---|
| `shop.js` | A copy of `../../upscale-site/shop.js`. Never edit it here: change that one and run `bash sites/studio/build.sh` |
| `skin.js` | What is only this page's: links, console colors, which photos hang here and what the card says |
| `index.html`, `app.js` | The wall, the photos, the hours. `app.js` keeps what is open in one object and draws from it |
| `card.js` | The appointment card: what is on it, and how it comes up, turns and goes down |
| `book.js` | From a filled-in card to a booked visit: the time that is kept, the payment step, the way back from a bank's own page |
| `account.html`, `account.js` | The page behind every emailed link: a visit to move or cancel, sign-in, your visits, something to pay, a place on the waiting list |
| `owner.html` | The shop's side, from `../../core/console/`. PIN 2468 while it is a preview |
| `shared.js` | What both pages use |
| `style.css` | The look |

**Prices, times, names:** in `../../upscale-site/shop.js`, then the same words in `index.html`. `node sites/core/tools/check-static.mjs sites/upscale/house-menu` names what was missed. **Photos:** `wall.photos` in `skin.js`, and the frame in `index.html`. A photo taken out of `shop.js` leaves nothing behind.

**How it books.** The card asks for a name and an email, prints the terms above the button, and the button says what it takes: "Save card and book" for a cut (a no-show fee on that card), "Pay $90 and book" for a unit installation (a 20% deposit), "Book it" for the free consultation. Someone signed in with a saved card books in one press. The shop has no gift cards, codes, packs or tips, so there are none here. Going live changes `live` in `shop.js` and nothing on these pages.

**The rare states** (preview only): `?outcomes` (choose a declined card or a bank that asks for approval at the payment step), `?times=full` (the first day is full), `?times=none` (nothing for four weeks), `?times=error` (times don't load), `?times=taken` (someone else took the time as you booked). A closed day is a line in "All times". Without hours the card says "Online booking isn't open yet."

**Sample, and marked so on the page:** hours and terms. **Still needed from the shop and the barber:** the lists in `../HANDOFF.md`.

**Taps on a phone, from the first screen:** the price of a cut 0, a service with its first free time 1, booked with that time 3 and a name and email, any other time 3, back to the wall 1, hours 1.

**Photos the shop could still give.** They go in `../../upscale-site/photos/` as `<id>-480.jpg` and `<id>-960.jpg` (4 by 5), with a line in `shop.js` and the id in `wall.photos` in `skin.js`:

- A beard line up from the side, for Haircut/Beard
- A line up from the front, for Line Up
- A hot towel or a wash in progress, for Full Service
- A hair unit before and after, with the client's written yes, for Hair unit systems
- The front of the shop, once the address is given

Fonts: Eczar and Instrument Sans, SIL Open Font License (`fonts/OFL.txt`). No outside component is used.
