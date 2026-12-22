# Route

A complete site for a made-up business: Marea Mobile Detail, one van that works a different stretch of the South Bay coast each weekday. Everything in it is sample, and every page says so. The city names and ZIP codes are real.

**Run it:** serve the repo folder (`python3 -m http.server`) and open `/sites/route/`. No build step.

**Where things are**
- `shop.js`: every fact. Prices, hours, days off, areas and their ZIPs, sizes, add-ons, plans, policy. The `site` block at the end is read by this page only: which area is which weekday, the city of each ZIP, the length of an arrival window, photos.
- `index.html` and `app.js`: the week, the day block, the booking sheet and paying. The page is readable with JavaScript off, so a price or an hour changed in `shop.js` is changed there too; `node sites/core/tools/check-static.mjs sites/route` names what differs.
- `account.html` and `account.js`: every link the shop's emails open. A visit, the customer's own page, something to pay, a place on the waiting list, gift cards.
- `owner.html`: the owner's console. The demo PIN is 2468.
- `shared.js`: what both pages use. `style.css`: the look. `coast.js`: the drawn coast and road, as lists of points at the top of the file.
- `img/`, `fonts/` (Barlow, Open Font License).

**How it takes money:** a $40 deposit that also saves the card, gift cards, a monthly plan, and a link for the rest with a tip. In the demo nothing is sent or charged, and everything is kept on the visitor's device. Going live changes `shop.js` only (`sites/core/README.md`).

**Small states to look at (demo only):** `?show=full`, `none`, `closed`, `slow`, `error`, `offline`, `usual`, `taken`. `?outcomes` lets you pick a declined card.

**Saved 21st.dev prompt used:** none.

**Photos.** The demo has none and draws no empty frame. Once real ones are in `site.photos` in `shop.js` (its comment shows the shape; the files go in `img/`), a section "Recent driveways" goes between Regulars and Reach us. To take, with a phone, in daylight, no filters:
- The van side-on, doors open, water tank in view (3:2)
- A car mid-rinse on a driveway (4:5)
- An interior before and after, same seat, same angle (two, 1:1)
- Water beading on a hood after sealant, close (1:1)
- Hands on a wash mitt or a brush at a wheel (4:5)

**For a real client:** their name, areas, ZIPs, hours, prices and terms; their bookkeeper's word on sales tax; a check that nobody else uses the name.

**Taps on a phone:** the lowest price 0, all prices 1; which day we come 0, or five digits; from the first screen to a paid deposit 8 and the typing (day, date, arrival, parking, Continue, Continue, the tick, Pay); the usual visit 1 to its time, 3 to the deposit; move a visit 4 from the email; text the shop 1.
