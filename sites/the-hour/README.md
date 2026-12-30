# Back by One

A made-up facial bar in El Segundo, California. The page asks how much time you have, lays the facial out in a dish that is also the clock, takes the deposit and books the chair.

Run it: from the repo root, `python3 -m http.server`, then open `/sites/the-hour/`. It needs `sites/core/` beside it. As it is, everything runs on the visitor's own device: nothing is sent and no card is asked for. `live` in `shop.js` connects it to a server and a card processor; the pages stay as they are.

**What is sample.** Everything: the name, prices, hours, address, phone, staff, openings and clients.

**What is missing, and who supplies it.** The shop's owner: real facts, an email address, the card processor account, photos. The dish, the products and the four chairs are models made for this shop, not photos of a real one; a real shop's own chairs should replace them. Worth taking, for "Who's at the chairs" and "Find us" in `index.html`, saved in `img/`:
- each chair made up and bare, from the same spot above (5:6), so the weekday buttons keep working
- each esthetician at their chair, tools down (4:5), and the door from the pavement at noon (3:2)
- a cart from above with the seven products in order, left to right (3:2)

**The look.** One apricot, plum for words and the hands, cream for the pages under it, and otherwise only the colors of the seven products. The clock is a molded dish. Each step lies in it as itself, five minutes to a twelfth of the round: foam, a steamed glass, cotton rounds, fruit jelly, clay, oil, sunscreen. Turn the hand and the slices move with it, with the light still coming from the upper left. Minutes left over are fine lines. The price list and the suggestions are the same dish, small, printed by the clock itself, so a changed price list needs no new pictures. The seven steps are seven little dishes. A weekday lights the lamps and lays the cloths on the chairs of the people who are in.

**Files**
- `shop.js`: prices, hours, people, steps, deposit, canceling, the four questions before a peel. A facial's steps must add up to its minutes. The same facts are written out in `index.html` for people without JavaScript, so change both.
- `common.js`: words for times and terms, the button with the ring, the fields. `app.js`: choosing, on the clock and in the form. `finish.js`: paying and the confirmation. `account.js`: what the emailed links open. `dial.js`: the clock, drawn on the graphics chip from the pictures of the products; without one it stays a plain drawing with the same colors and words.
- `style.css`: colors and type at the top. `account.html` is one page for a visit, sign-in, a pay link and the waiting list. `owner.html` is the shop's own side; the demo's PIN is 2468.
- `img/`: `dish` the empty clock, `products` and `lean` the seven surfaces and which way they face, `steps` the little dishes, `chairs` the four chairs and a bare one. Each has a smaller `-s` for phones.
- `tools/`: how those were made, in Blender's Python (`pip install bpy`). `products.py` models the seven surfaces, `dish.py` the dish, `steps.py` the little dishes, `chairs.py` the room; `finish.py` turns their output into the files in `img/`. A new step needs a surface in `products.py`, its two lines in the shader in `dial.js`, a color in `style.css` and a new run of `finish.py` and `steps.py`.

**Try:** `?outcomes` for a declined card, `?demoTime=11:20` for another time of day, `?show=full`, `closed`, `none`, `gone`, `error` or `offline` for the first screen on such a day.

**Taps** (typing not counted): the suggested facial at the next opening, booked and paid, 3. Signed in with a card on file, 2. Another length, 4. Prices, 1. Directions, 2. Cancel from the confirmation, 2.

**Library prompt:** the finish of the spinner in `loader-set`, redrawn as a clock hand going round inside the booking button.

**The end of the page** (`section.last`): the empty dish with the four lengths on it. One of them sets the dial at the top.
