# Route

A complete site for a made-up business: Marea Mobile Detail, one van that works a different stretch of the South Bay coast each weekday. Everything in it is sample, and every page says so. The city names and ZIP codes are real.

**Run it:** serve the repo folder (`python3 -m http.server`) and open `/sites/route/`. No build step.

**Where things are**
- `shop.js`: every fact. Prices, hours, days off, areas and their ZIPs, sizes, add-ons, plans, policy. The `site` block at the end is read by this page only: which area is which weekday, the city of each ZIP, the length of an arrival window, photos.
- `index.html`: the page, readable with JavaScript off. A price or an hour changed in `shop.js` has to be changed here too; `node sites/core/tools/check-static.mjs sites/route` names what differs.
- `style.css`: the look. `coast.js`: the drawn coast and road, as lists of points at the top of the file. `app.js`: choosing, the day block, the booking sheet.
- `img/icon.svg`, `fonts/` (Barlow, Open Font License).

**Small states to look at (demo only):** `?show=full`, `none`, `closed`, `slow`, `error`, `offline`, `usual`, `taken`.

**Saved 21st.dev prompt used:** none.

**Photos.** The demo has none and draws no empty frame. Once real ones are in `site.photos`, a section "Recent driveways" goes between Regulars and Reach us. To take, with a phone, in daylight, no filters:
- The van side-on, doors open, water tank in view (3:2)
- A car mid-rinse on a driveway (4:5)
- An interior before and after, same seat, same angle (two, 1:1)
- Water beading on a hood after sealant, close (1:1)
- Hands on a wash mitt or a brush at a wheel (4:5)

**For a real client:** their name, areas, ZIPs, hours, prices and terms; their bookkeeper's word on sales tax; a check that nobody else uses the name.

**Taps on a phone:** prices 1 (From $65); which day we come 0 with the city in the list, or a ZIP typed; a time picked in 3 (day, date, arrival), then Continue, Continue, the tick and Pay; the usual visit 1 tap to its time; text the shop 1.

**Not finished:** payment, bookings and the owner's page. `startBooking()` and `startPlan()` at the bottom of `app.js` say so on the page and stop there; `account.html` and `owner.html` are placeholders.
