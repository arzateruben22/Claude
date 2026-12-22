# Low Guard Barbers (style: Guard Steel)

A made-up two-barber shop in Orange, California. Every price, hour, name and number is a sample, and every page says so.
The folder keeps its older name so that links do not break. The shop was renamed because real barbershops already use the first name.

**Run it:** serve the repo (`npx serve .` or any static server) and open `sites/fade-district/`. No build step.

**The idea:** barbers price a cut by the guard on the clipper. Five of them stand on the page in strips of hair, each cut to the length that guard leaves: the bare blade for 0, then clear blue plastic, each one deeper. The sun is behind them, and the prices stand in the light that falls through. White paper, black type, and no other color anywhere. Press a guard or a cut and its light spreads into the booking; what can be pressed inside the light is a white hole in it, and the tab at its foot, the one a thumb pushes to take the guard off, closes it. Services that need no guard have the shears.

| Change | Where |
|---|---|
| Prices, hours, barbers, deposit, codes, gift amounts | `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/fade-district` lists what differs) |
| Colors and type | the top of `style.css`. `--l0` to `--l4` are the light of each guard, measured in its picture |
| Where the guards stand | `.rack` in `style.css`: two in a row on a phone, three on a tablet, five on a wide screen. `--cm` is one centimetre of the guards, and everything around them is measured in it |
| Choosing, times, forms, paying, what was booked | `app.js` |
| The visit shown above the prices, before the page is drawn | `guard.js` |
| Every page an emailed link opens, and "Last time" | `account.html` with `visits.js` |
| What the barber writes down after a cut | `visitFields` in `shop.js` |
| The owner's side (demo PIN 2468) | `owner.html`, which only loads the shared console |

**What works in the demo, on the visitor's own device:** a booking with a $10 deposit, the code FIRSTCUT, gift cards and spending them, the waiting list for a full day, moving, canceling with the money shown first, another card, a pay link from the shop, signing in by an emailed link, "Same again". A visit booked on this device stands above the prices and on "Your visits" without the email. A reload or a closed tab at the payment step gives the time back and has it chosen again. Add `?outcomes` to the address to try a declined card or a bank that asks. Nothing is charged or sent until the shop is connected (`sites/core/README.md`); no file here changes for that except `demo` and `live` in `shop.js`.

**The pictures** are 3D models made for this site, not photographs, and the foot of the page says so. `tools/guards.py` holds the scene (the guards, the clipper blade, the hair, the shears, the sun) and lists the commands behind every file in `img/`; `tools/pictures.py` turns the renders into the files. White in them is the paper: the page multiplies them with it, so a guard can reach over its neighbor. Each guard has a second picture, lifted out of the hair (`-up`), which shows while it is pointed at or open.

**Photos of real work:** set `photo: { src, alt }` on a service in `shop.js` and the picture shows inside that open cut. To take: one head from the side for each guard, same chair, same light, same distance, 1200 px wide.

**Taps from the first screen:** a price 0 (the four cuts with no guard are one scroll away on a phone), times 1, the name field 2, hours and address 1. A new customer books in 4 taps and two fields: the cut, the time, "Pay $10 and book", "Pay $10 now". Someone signed in with a card on file: 3. Same cut again from "Your visits": 1 to the times.

**Missing until a real shop takes this style:** street address (then `Barbers in Orange, California` in `index.html` changes too), map link, phone that can be called, review link, photos.

**Motion:** the guard lifts, its light spreads, the pressed cut grows into its heading, and the chosen time moves into the form. All hold still under reduced motion. No component library is used.

Font: M PLUS Rounded 1c (OFL), cut down to Latin, in `fonts/`. The numbers on the guards are printed in it too.
