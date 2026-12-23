# Route

A complete site for a made-up business: Marea Mobile Detail, one van that works a different stretch of the South Bay coast each weekday. Everything in it is sample, and every page says so. The city names and ZIP codes are real.

**Run it:** serve the repo folder (`python3 -m http.server`) and open `/sites/route/`. No build step.

**Where things are**
- `shop.js`: every fact. Prices, hours, days off, areas and their ZIPs, sizes, add-ons, plans, policy. The `site` block at the end is read by this page only: which area is which weekday, the city of each ZIP, the length of an arrival window, photos.
- `index.html` and `app.js`: the week, the day block, the booking sheet and paying. The page is readable with JavaScript off, so a price or an hour changed in `shop.js` is changed there too; `node sites/core/tools/check-static.mjs sites/route` names what differs.
- `account.html` and `account.js`: every link the shop's emails open. A visit, the customer's own page, something to pay, a place on the waiting list, gift cards.
- `owner.html`: the owner's console. The demo PIN is 2468.
- `shared.js`: what both pages use. `style.css`: the look.
- `coast.js`: where the coast and the road run, as lists of points at the top of the file. It measures the words, bends the road past them, and hands the result to the model. It also draws the flat map, which is what people see without WebGL, with data saver on, or before the model is ready.
- `model.js`: the living model of the coast. One WebGL canvas: the sea, the shore, the road with traffic, the houses, piers, harbor and port, and the van, which drives to the day or the arrival time that is pressed. Under reduced motion it is one still picture. `Model.strip()` is the same coast beside the words of `account.html`; the van stands in the driveway while a visit is coming up.
- `img/`: `sea.webp` and `town.webp` for the model, `yard.webp` and `yard-doors.webp` for the driveway under "What we need at your place". `fonts/` (Barlow, Open Font License).

**The pictures are modelled, not bought.** Everything on the map and in the driveway is built and rendered by the Python files in `tools/`, with Blender as a module (`pip install bpy`; Pillow, NumPy and fontTools too). No stock, nobody's photograph. To make them again, into a folder `out`:
- Parked cars and traffic are Skylark's: `python ../lane-board/tools/lanes.py sedan-white out/cars/white.png 84 40`, and the same for `silver` (suv-silver), `blue` (sedan-blue), `sky` (hatch-sky), `black` (suv-black), `red` (hatch-red) and `green` (hatch-green). Then `MAREA_CARS=out/cars python tools/town.py out/town.png 72 3` (the houses, piers, harbor and port, about 3 minutes on 4 cores), `python tools/van.py out/van.png 90 64`, `python tools/jet.py out/jet.png` and `python tools/sea.py out`. Last, `python tools/towebp.py out .` writes both sheets and the table of places in `model.js`.
- The driveway: `python tools/drive.py open out/dr-open.png 160 72`. Then, each with `CROP=6.2,3.1,11.9,7.8` in front: `bare`, `cast`, and `door0` to `door3`. Last, `python tools/yard.py out .` writes both pictures and the places of the doors in `style.css`.
- After a change to the points in `coast.js`: `node tools/flat.mjs <address of index.html>` writes the flat map into the page, for people without JavaScript.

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
