# Back by One

A made-up facial bar in El Segundo, California. The page asks how much time you have, draws the facial on the hour you'd be there, takes the deposit and books the chair.

Run it: from the repo root, `python3 -m http.server`, then open `/sites/the-hour/`. It needs `sites/core/` beside it. As it is, everything runs on the visitor's own device: nothing is sent and no card is asked for. `live` in `shop.js` connects it to a server and a card processor; the pages stay as they are.

**What is sample.** Everything: the name, prices, hours, address, phone, staff, openings and clients.

**What is missing, and who supplies it.** The shop's owner: real facts, an email address, the card processor account, photos. None are in the page yet and it leaves no gap for them. Worth taking, for the section "Who's at the chairs" and "Find us" in `index.html`, saved in `img/`:
- the four chairs in a row from the door, in daylight (3:2), and the door from the pavement at noon (3:2)
- each esthetician at their chair, tools down (4:5)
- a cart from above with the seven products in order, left to right (3:2)

**Files**
- `shop.js`: prices, hours, people, steps, deposit, cancelling, the four questions before a peel. A facial's steps must add up to its minutes. The same facts are written out in `index.html` for people without JavaScript, so change both.
- `common.js`: words for times and terms, the button with the ring, the fields. `app.js`: choosing, on the clock and in the form. `finish.js`: paying and the confirmation. `account.js`: what the emailed links open. `dial.js`: the clock.
- `style.css`: colors and type at the top. `account.html` is one page for a visit, sign-in, a pay link and the waiting list. `owner.html` is the shop's own side; the demo's PIN is 2468.

**Try:** `?outcomes` for a declined card, `?demoTime=11:20` for another time of day, `?show=full`, `closed`, `none`, `gone`, `error` or `offline` for the first screen on such a day.

**Taps** (typing not counted): the suggested facial at the next opening, booked and paid, 3. Signed in with a card on file, 2. Another length, 4. Prices, 1. Directions, 2. Cancel from the confirmation, 2.

**Library prompt:** the finish of the spinner in `loader-set`, redrawn as a clock hand going round inside the booking button.
