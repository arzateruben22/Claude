# Cumulus: a hand car wash, seen from above

A made-up car wash by appointment, for the studio's showcase. Prices, hours, address and phone are samples, and the site says so.

**The idea.** You look straight down on one car on a sky-blue floor. A cloud of foam rolls over it, and a finger writes the next free time into the foam on its roof. Wipe it yourself, or scroll: the water runs, the camera moves over the hood, the roof opens over the four seats, and it ends close to the drops on the coat. The words always stand in the foam, so the car comes out of the page itself.

**One color that isn't ours.** The page is sky, white and ink. The accent is the paint of the visitor's own car, which they choose in the second step. Buttons, the chosen day and the car on the site plan wear it. Every button is a swipe through the foam.

| File | What is in it |
|---|---|
| `shop.js` | Every fact: washes, prices, sizes, hours, address, the seven paints. Change a price or an hour here, then run the check below: it lists what the page still says |
| `index.html` | The page, readable without JavaScript |
| `app.js` | The steps and the camera, the car picker, the handwriting, the booking |
| `foam.js` | The drawing (WebGL 2): foam that remembers where it was wiped, water, drops, paint, lamps, the open cabin |
| `account.html`, `account.js` | A visitor's own visits: move, cancel, another card |
| `owner.html` | The owner's console. Demo PIN 2468 |
| `img/` | Rendered from one 3D model, see `licences.txt`. `still-tall.webp` and `still-wide.webp` stand in when there is no WebGL |
| `tools/` | The scripts the pictures were made with, for the record |

Booking, paying and the owner's console come from the shared core (`../core/`). The day, the times, the form, the card and the confirmation are `../core/kit/book.js`.

## Check it

```
node core/tools/check-static.mjs cumulus
node tools/qa.js cumulus/index.html cumulus/account.html --at 11:20
```

Add `?demoTime=2027-01-05T11:20` to the address to see a busy weekday.

## Before a real shop uses it

- Its own name, washes, prices, hours, address, phone and site plan. The plan in `index.html` is a drawing of a shop that doesn't exist.
- Its policy for late cancellations: the demo charges $35 inside 12 hours.
- The claim that the coat lasts about six months is a sample. Use the maker's own figure for the product the shop uses.
- The car's maker asks to be named (CC BY 4.0). Keep the line in the footer as long as its pictures are used.
