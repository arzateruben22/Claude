# MD Cleaning Solutions (Curbside)

A real mobile detailer in Los Angeles and Orange County. **Preview: the business has not approved it.** Every page is
`noindex`. Nothing is sent, booked or charged: a request stays on the visitor's own device, and the prewritten text message is
the only route that reaches the business today.

Run it: serve the repo from any web server and open `sites/md-cleaning/`. No build step. The owner's side is `owner.html`
(linked in the footer while it is a preview, PIN 2468). Add `?outcomes` to try a declined card and a bank that asks.

**The money path.** Package, day and time, where the car is, name and number, deposit, done. `app.js` starts the booking with
`core.book.start` and takes the payment with `core.pay`; it works the same live, once `live` is filled in in `shop.js`
(`sites/core/README.md`). `account.html` opens every emailed link: move, cancel, another card, a pay link, the customer's visits.

**Where to change things.** Prices, names, phone, hours, deposit, ZIPs: `shop.js`, and the same prices in `index.html`
(`node sites/core/tools/check-static.mjs sites/md-cleaning` compares the two). The look: the top of `style.css`; the customer's
page: `account.css`; the film: `film.js` (`BEATS` is what happens when; the words over it are in `index.html`, `data-beat`).

**The film.** Scrolling washes one car: mud, a wall of water, closer, wash marks buffed out, a bead on the wax, the door up at
sunset with the prices beside it. One WebGL2 shader draws it from the stills in `img/film/`. The car is from a picture the
studio's owner supplied; the bay, the mud and the paint close-up were made for it in `tools/`: `enlarge.cjs`, `cut.py`, `cam.py`, `bay.py`, `macro.py`, `swirl.py`, `pack.py`, in that order; their paths are those of the session that ran them. It is an illustration, and the
footer says so. Without WebGL2 or script, or with less motion asked for, one still and the first words stand there instead.
On a phone the prices come up after the film; from 1024 px they slide in beside the car.

**What is sample.** Hours (Monday to Saturday, 9 to 5), the $25 deposit and its terms, how full the days are, and `minutes`,
which only keeps times from overlapping. All of it is marked where it shows, or never shown. When the business confirms, put the
real ones in `shop.js` and delete the `sample` block. Set `lengths: true` once `minutes` is right: calendar entries appear then.

**Taps.** A price: 0. What is in a package: 0 to 1. From a package to its times: 2. To the payment: 6 plus typing, and one more
to finish. Someone remembered on this phone: the same 6 with nothing to type. Change the package: 1. Call or text: 1.

**Photos to take** (landscape, 1600 px or wider, no filter, plates out of sight)
- One clean car, whole side, daylight, the van behind it if possible. Replaces `img/mclaren-960.webp` and
  `img/mclaren-1600.webp` by the Instagram link, whose use is still to be confirmed (question 11).
- Three before and after pairs, same spot and same light: seats, carpet, paint. Add them on the owner's page as before and after
  with the same caption and share them; the section then appears on the first page by itself.
- The logo as a file with a clear background, to replace `img/md-logo-white.png`.

**To ask the business**
1. What should the $50 package be called? The flyer says "Top tier". The preview calls it `Wash, wheels, vacuum`, which is what is in it.
2. Days and hours, and how far ahead people should ask.
3. About how long each package takes.
4. Same price for a truck or a three-row SUV?
5. A deposit? What happens if someone cancels late?
6. Do you bring water and power, or use the customer's?
7. How do people pay: cash, Zelle, card? Is there a Stripe account, or should there be one?
8. Any extras, with prices.
9. Which cities do you really cover? Known wrong answers of the ZIP check until then: 91710, 92880 and 91360 are let in, 93534 is turned away.
10. Is (916) 945-4843 the number to publish? May the Gmail address be shown?
11. Is the photo yours to use? Two or three before and after pairs, same angle, same light.
12. The flyer itself, as a file, to compare the prices and the wording.
