# Low Guard Barbers (style: Guard Steel)

A made-up two-barber shop in Orange, California. Every price, hour, name and number is a sample, and every page says so.
The folder keeps its older name so that links do not break. The shop was renamed because real barbershops already use the first name.

**Run it:** serve the repo (`npx serve .` or any static server) and open `sites/fade-district/`. No build step.

**The idea:** the page is the guard rack of a clipper. Five bands, 0 to 4, from pale steel to black. The orange comb slides from band to band, and the shop's name is cut again to that guard's length.

| Change | Where |
|---|---|
| Prices, hours, barbers, deposit, codes, gift amounts | `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/fade-district` lists what differs) |
| Colors and type | the top of `style.css` |
| The hair lettering and the comb | `guard.js` |
| Choosing, times, forms | `app.js` |

**Photos:** none yet, and nothing stands in for them. To take: one head from the side for each guard, 0 to 4, same chair, same light, same distance, hair filling the frame, 1200 px wide. Put them in `img/` and set `photo: { src, alt }` on a service in `shop.js`. The picture shows inside that open band.

**Taps from the first screen:** a price 0 (the four cuts with no guard are one scroll away on a phone), times 1, the name field 2, hours and address 1.

**Missing until a real shop takes this style:** street address, map link, phone that can be called, review link, photos.

**Effects:** the comb with the name recut under it, and the chosen time growing into the heading. No component library is used.

Font: Bricolage Grotesque (OFL), cut down to Latin, in `fonts/`.
