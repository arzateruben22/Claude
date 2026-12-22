# MD Cleaning Solutions (Curbside)

A real mobile detailer in Los Angeles and Orange County. **Preview: the business has not approved it.** Every page is
`noindex`, nothing is sent, booked or charged, and the prewritten text message is the only route that reaches them today.

Run it: serve the repo from any web server and open `sites/md-cleaning/`. No build step.

| File | What it holds |
|---|---|
| `shop.js` | Every fact: phone, Instagram, packages and prices (from the business's flyer), area ZIPs, sample hours and deposit |
| `index.html` | The whole page as plain HTML, readable with JavaScript off, and the empty request sheet |
| `style.css` | Asphalt above, washed below, one ice line between them |
| `grime.js` | The dirt drawn over the photo and the squeegee: by hand, by keyboard, by the first scroll |
| `app.js` | Prices from the shared core, the ZIP check, the request sheet. Ends in `commit(choice)` |
| `account.html`, `account.js` | The page the emailed links open |

**Where to change things.** Prices, names, phone, hours, deposit: `shop.js`, and the same prices in `index.html`
(`node sites/core/tools/check-static.mjs sites/md-cleaning` compares the two). Colors: the top of `style.css`. Photo:
`img/mclaren-960.webp` and `img/mclaren-1600.webp`. Before and after: the section appears by itself when a before and an
after photo are shared from the owner's page with the same caption.

**What is sample.** Hours (Monday to Saturday, 9 to 5), the $25 deposit and its terms, how full the days are, and `minutes`,
which only keeps times from overlapping. All of it is marked where it shows, or never shown. Delete the `sample` block and it is gone.

**Taps.** A price: 0. What is in a package: 0 to 1. From a package to its times: 2. To the button that commits: 5 plus typing.
Call or text: 1. Change the package in the sheet: 1.

**Effects.** The wash, and the price that moves from the board into the sheet. The wash takes one idea from a saved 21st.dev
prompt, `morph-gallery`: one drawing surface, two pictures, one number between them.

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
