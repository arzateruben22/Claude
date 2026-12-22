# House Menu

A style study for UPSCALE Members Barber Suite, a real barbershop whose owner has agreed to be shown. The shop chose another design (`../../upscale-site/`); this one stays as a style of its own. It answers one question, "What does it cost?": ten prices painted big on one green wall. Tap a price and the shop's appointment card comes up, already filled in with that service and the first opening. Private: `noindex, nofollow`, `preview: true`.

Run it from the repo: serve `sites/` with any static server and open `upscale/house-menu/`. No build step.

| File | What it is |
|---|---|
| `shop.js` | A copy of `../../upscale-site/shop.js`. Never edit it here: change that one and run `bash sites/studio/build.sh` |
| `skin.js` | What is only this page's: links, console colors, which photos hang here and what the card says |
| `index.html`, `app.js` | The wall, the photos, the hours. `app.js` keeps what is open in one object and draws from it |
| `card.js` | The appointment card. `Wall.commit` at its end is where a choice becomes a booking |
| `account.html`, `account.js` | The page behind the emailed links |
| `shared.js` | What both pages use |
| `style.css` | The look |

**Prices, times, names:** in `../../upscale-site/shop.js`, then the same words in `index.html`. `node sites/core/tools/check-static.mjs sites/upscale/house-menu` names what was missed. **Photos:** `wall.photos` in `skin.js`, and the frame in `index.html`. A photo taken out of `shop.js` leaves nothing behind.

**The rare states** (preview only): `?times=full` (the first day is full), `?times=none` (nothing for four weeks), `?times=error` (times don't load), `?times=taken` (someone else took the time as you booked). A closed day is a line in "All times". Without hours the card says "Online booking isn't open yet."

**Sample, and marked so on the page:** hours and terms. **Still needed from the shop and the barber:** the lists in `../HANDOFF.md`.

**Taps on a phone, from the first screen:** the price of a cut 0, a service with its first free time 1, any other time 3, back to the wall 1, hours 1.

Fonts: Eczar and Instrument Sans, SIL Open Font License (`fonts/OFL.txt`). No outside component is used.
