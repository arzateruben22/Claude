# Rounds Bathhouse (hot-cold)

A made-up sauna and cold plunge in Long Beach. It sells places in a 75-minute session, twelve at a time. The board on the first screen is the times, the prices, the places left and the first step of booking. Every fact is sample data.

**Run it:** serve the repo (`python3 -m http.server`) and open `/sites/hot-cold/`. Nothing leaves the device, and no card is asked for.

| Page | What it does |
|---|---|
| `index.html` | the board, booking and paying, five sessions, the monthly plan, the waiting list |
| `account.html` | every link in the shop's emails: a booking (move, add a place, cancel, sign the house rules), a pay link, the waiting list, sign-in, and the client's own page |
| `owner.html` | the shared owner's console, PIN 2468 in the demo |

| To change | Where |
|---|---|
| prices, times, hours, closed days, terms, codes | `shop.js`. `index.html` repeats them for people without JavaScript, so change both |
| the look | `style.css` (the six colors are at the top), `account.css` |
| what the pages do | `app.js`, `account.js`, and what both use in `pieces.js` |
| how full the sample week is | `seed.load` in `shop.js`, filled in by `sample.js` (demo only) |

**Paying:** in full when booking, with a credit from five sessions, or on Monthly. Free to cancel until 4 hours before, and for 10 minutes after booking. Code to try: `LOCALS10`.

**To look at every state in the demo:** `?outcomes` offers a declined card and a bank check in the payment step. `?demoTime=21:30` sets the shop's clock (no sessions left today), `?demoTime=now` puts it back. `?look=` shows one of `full`, `short`, `closed`, `loading`, `error`, `offline`, `filled` (press Book), `credits`, `plan`.

**Taps:** price and length 0. Five sessions against Monthly 1, what "quiet" means 1. Open a session and close it 1 and 1. Another session and on to paying 1 and 1. Directions 2. From the first screen to the payment step 2, plus a name and an email the first time.

**Missing, and who has it:** the shop has to supply real photos, its own terms, and wording for the house rules that its insurer agrees with. While `photos` in `shop.js` is empty the page shows no gap. To take: the locker wall with towels (3:2), the sauna from the side with nobody in it (4:5), the plunge from above (4:5), the rest room (3:2), and the entrance from the street for "Find us" (3:2). Put them in `img/`, about 1600 px wide.

**Fonts:** Epilogue and Azeret Mono, both under the SIL Open Font License, in `fonts/`.
