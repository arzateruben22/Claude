# Rounds Bathhouse (hot-cold)

A made-up sauna and cold plunge in Long Beach. It sells places in a 75-minute session, twelve at a time. The board on the first screen is the times, the prices, the places left and the first step of booking. Every fact is sample data.

**Run it:** serve the repo (`python3 -m http.server`) and open `/sites/hot-cold/`.

| To change | Where |
|---|---|
| prices, times, hours, closed days, terms, codes | `shop.js`. `index.html` repeats them for people without JavaScript |
| the look | `style.css`. The six colors are at the top |
| what the page does | `app.js` |
| how full the sample week is | `seed.load` in `shop.js`, filled in by `sample.js` (demo only) |

**Every state, in the demo:** `?at=21:30` sets the shop's clock. `?look=` shows one of: `full` (today is full), `short` (two places left everywhere), `closed` (tomorrow is a closed day), `loading`, `error` (places did not load), `offline`, `filled` (the session fills when you press Book), `declined` (the card is refused), `credits` and `plan` (signed in, with five credits or a monthly plan). Opened from the disk of one device, the sample week is made once and then stays.

**Taps:** price and length 0. Open a session 1, to the payment step 2 and two fields. Prices 1. What "quiet" means 1. Directions 2 from the first screen.

**Missing:** real photos. List them in `photos` in `shop.js` and they appear; while the list is empty there is no gap. To take: the locker wall with towels (3:2), the sauna from the side, nobody in it (4:5), the plunge from above (4:5), the rest room (3:2), and the entrance from the street for "Find us" (3:2).

**Fonts:** Epilogue and Azeret Mono, both under the SIL Open Font License, in `fonts/`.
