# Low Guard Barbers (style: Guard Steel)

A made-up two-barber shop in Orange, California. Every price, hour, name and number is a sample, and every page says so.
The folder keeps its older name so that links do not break. The shop was renamed because real barbershops already use the first name.

**Run it:** serve the repo (`npx serve .` or any static server) and open `sites/fade-district/`. No build step.

**The idea:** the page is the guard rack of a clipper. Five bands, 0 to 4, from pale steel to black. The orange comb slides from band to band, and the shop's name is cut again to that guard's length. Hair of each guard's own length grows over the edge of its band; on a wide screen it hangs from the foot of the column, an eighth of an inch to half an inch.

| Change | Where |
|---|---|
| Prices, hours, barbers, deposit, codes, gift amounts | `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/fade-district` lists what differs) |
| Colors and type | the top of `style.css` |
| The hair lettering, the comb, the visit shown above the prices | `guard.js`. The letters are outlines taken from the font, so the first frame does not wait for it. A new shop name needs new outlines (`LETTERS`) and the new `id` in `first()` |
| Choosing, times, forms, paying, what was booked | `app.js` |
| Every page an emailed link opens, and "Last time" | `account.html` with `visits.js` |
| What the barber writes down after a cut | `visitFields` in `shop.js` |
| The owner's side (demo PIN 2468) | `owner.html`, which only loads the shared console |

**What works in the demo, on the visitor's own device:** a booking with a $10 deposit, the code FIRSTCUT, gift cards and spending them, the waiting list for a full day, moving, canceling with the money shown first, another card, a pay link from the shop, signing in by an emailed link, "Same again". A visit booked on this device stands above the prices and on "Your visits" without the email. A reload or a closed tab at the payment step gives the time back and has it chosen again. Add `?outcomes` to the address to try a declined card or a bank that asks. Nothing is charged or sent until the shop is connected (`sites/core/README.md`); no file here changes for that except `demo` and `live` in `shop.js`.

**Photos:** none yet, and nothing stands in for them. To take: one head from the side for each guard, 0 to 4, same chair, same light, same distance, hair filling the frame, 1200 px wide. Put them in `img/` and set `photo: { src, alt }` on a service in `shop.js`. The picture shows inside that open band.

**Taps from the first screen:** a price 0 (the four cuts with no guard are one scroll away on a phone), times 1, the name field 2, hours and address 1. A new customer books in 4 taps and two fields: the cut, the time, "Pay $10 and book", "Pay $10 now". Someone signed in with a card on file: 3. Same cut again from "Your visits": 1 to the times.

**Missing until a real shop takes this style:** street address (then `Barbers in Orange, California` in `index.html` changes too), map link, phone that can be called, review link, photos.

**Effects:** the comb with the name recut under it (it slips once by itself on a first visit, to show that it moves), the pressed cut growing into its heading, and the chosen time moving into the form. All hold still under reduced motion. No component library is used.

Font: Bricolage Grotesque (OFL), cut down to Latin, in `fonts/`. Its numbers and heading letters are also inside `style.css` (3 KB), for the first frame.

## Photos

Sample photographs. Free to use under the Unsplash and Pexels licenses, and to be replaced by the shop's own before this is anybody's real site. Sources: Unsplash 1520338661084, 1622286342621, 1647140655214, 1517832606299; Pexels 1570807, 1570806, 1319460.

The look (photographs, colors, motion) is in `look.css`, loaded after `style.css`.
