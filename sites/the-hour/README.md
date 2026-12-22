# Back by One

A made-up facial bar in El Segundo, California. The page asks how much time you have and draws the facial on the hour you'd be there.

Run it: from the repo root, `python3 -m http.server`, then open `/sites/the-hour/`. It needs `sites/core/` beside it.

**What is sample.** Everything: the name, prices, hours, address, phone, staff and openings.

**What is missing, and who supplies it**
- `account.html` ("My visits") and `owner.html`: linked from the footer, not built yet.
- Sending the booking: `startBooking(order)` at the bottom of `app.js` only says that online booking isn't switched on.
- A real shop's facts and its card processor's test link: the shop's owner.

**Where to change things**
- Prices, hours, people, policies, and how long each step takes: `shop.js`. A facial's steps must add up to its minutes. The same facts are written out in `index.html` for people without JavaScript, so change both.
- Colors and type: the top of `style.css`. The product surfaces in the dial: `surface` in `dial.js`.
- What the page says and when: `app.js`. `change(next)` is the only way a choice changes, and `see(choice)` works out everything on the screen from it.

**States you can look at:** add `?show=full`, `closed`, `none`, `gone`, `error` or `offline` to the address.

**Taps from arriving to a booking sent** (typing a name and an email not counted): the 30 minute facial at the next opening, 2. Another length, 3. A chosen day, time and person, 5 (starting from "another day").

**Library prompt:** the finish of the spinner in `loader-set`, redrawn as a clock hand going round inside the booking button.
