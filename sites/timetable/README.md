# Layover Barbers (folder: timetable)

A made-up four-chair barbershop across from a commuter rail station in Fullerton. Everything on it is sample data, and every page says so.

**What it is.** The first screen is the shop, from opening to closing on one December day. The sun comes through the
front window and throws the name on the glass across the floor, so the hour is something you see. The rail under the
picture is that same day: its thick white parts are the open times, the knob stands at the next one, and pulling it
moves the sun. Pick a barber and the lamp over their chair comes on. Below it: the same wall with every open time under
its chair, the counter with the prices, the punched card for five paid cuts, and the front of the shop at dusk.

**The pictures** are one 3D model made for this site, not photographs, and the page says so. The wall of chairs, the counter and the card are
generated from the model's own pictures (the owner made them in ChatGPT, December 30, 2026); do not let `stills.py` write over them. `tools/build.sh` lists the
commands behind every file in `img/`; the room is in `tools/scene.py`, the sun's path in `tools/sun.py`, the front, the
counter and the card in `tools/stills.py`. `img/day.mp4` has a frame for every five minutes and is sought, never played.
`shop-0800.webp` to `shop-1800.webp` are the same hours for before the film is in, for reduced data and for browsers
that can not play it. `lamp-0..3.webp` are the four lamps on black, laid over the film.

**Colors and type.** Cocoa and chrome: the owner asked for it on December 30, 2026, in place of green tile. The model still has green
tile; `tools/cocoa.py` turns the pictures and the film. Walls, tile, chairs and brass of that room, named at the top of `style.css`. Each
barber's color is in `shop.js`: the band, the chosen time and the owner's calendar follow it. The name is set in
Manufacturing Consent as it stands on the window, everything else in Libre Franklin (both SIL OFL, in `fonts/`).

**Run it.** Serve the repo root with any static server and open `/sites/timetable/`. No build step. The owner's page asks for the
code in `shop.js` (`demoPin`, 2468 in the demo like every other site).

**The first screen.** `index.html` holds a finished first screen: the shop at opening time, the name, the haircut's price and
minutes, and the button. The scripts then fill in the real next time, in the same space, so nothing moves.
A press on the button or on "For Haircut" before the scripts are in is kept (the short script in the head) and honored
the moment they are. "Out by" is not underlined until there are times to pick from.

**After a price change.** A price the owner changes in the console shows everywhere the scripts draw. The first line
("Haircut $38. Out in 40 minutes.") and the price list in `index.html` are a written copy
for the first frame and for visitors without JavaScript, and they do not change by themselves: edit them by hand after a
price change, then run `core/tools/check-static.mjs`. Until then the scripts correct them a moment after the page opens.
A device that has been here before shows the last prices it saw from the first frame (`keepFirst` in `shared.js`), and
the device the owner changed the price on has the new one from its very next open (`owner.html` keeps it too). Only a
first-time visitor on another device sees the written copy for that moment. The page description that link previews
show names no price, so it cannot go out of date.

**A visit booked on this device** is remembered there (`core.remember("visits")`: the link's token, the times, the barber, no
name or email). The first screen then opens with "Dre has you, today" and "See your booking", and the sign-in page lists it.
It is checked against the shop on every open and dropped once it is canceled, missed or over. A signed-in client's
next visits are remembered the same way wherever they were booked, and signing out forgets them. On a phone "Your
visits" stands beside the name; from 960 px it is in the row of links.

**Files.** `shop.js` facts. `shared.js` times, the sheet, form fields, the card step, one visit on its line. `room.js` the shop at the
top: the film, the rail, the lamps. `app.js` the choice and the lists. `sheets.js` booking, waiting list, five cuts, gift card. `account.html` and `account.js` every emailed link
and the client's page. `owner.html` the console. `style.css` the look every page shares, `page.css` the front page's own. `NOTES.md` why the code is the way it is: the
longer explanations stand there and not in the scripts, because without a build step every comment is sent to every visitor.

**Change things.** Prices, minutes, hours, people, their colors and the terms are all in `shop.js`. The same names,
prices and hours stand in `index.html` for visitors without JavaScript: change both, then run `core/tools/check-static.mjs`.
Going live is the `live` block in `shop.js` (see `core/README.md`); nothing else on the site changes.

**Look at a state** (demo only). `?demoTime=2026-12-22T16:24` sets the demo's clock on every page, `?demoTime=now` puts it back.
`?outcomes` lets the card step fail. For a full day pick one in "More"; for offline use the browser's own switch.

**Taps.** Next time and its price: 0. Booking form: 1. Card step: 2 and a name and email, booked: 3. Signed in with a saved card:
booked in 2. Prices: 1. From a price to the form: 2 more. Your own booking, on the device you booked with: 1. Move: open the
visit, then 2. Cancel: open the visit, then 2.

**Hard cases that are handled.** Back, Escape or Close while the card step is waiting on the bank: the page waits for the
answer and shows the booking if it went through. A reload at the card step, or a tab closed there: the next time the page
opens on that device the held time is given back at once, and the page says so ("Nothing was booked or charged. 11:40 is
still open:"). A second tab that is still at its card step is left alone. A gift code typed and not applied is applied by
the main button. Another gift amount takes whole dollars within the shop's limits. A signed-in client with a paid cut
reads "a paid cut" where others read the price, on the first screen, in the form and while moving that visit, and
can move it to any barber, the apprentice included, because the paid cut covers the cut whoever does it.

**Sizes, compressed** (`gzip -9`). The front page sends 38.5 KB of its own scripts, 13.1 KB of styles and two fonts of 53 KB
together. Its first picture is about 110 KB; the film (4.3 MB) comes after the page is quiet, and not at all where the
visitor saves data.

**Photos a real shop should take** (window light, a phone, no filters): each barber at their own chair, waist up, same
distance, 3:4; six finished cuts, one side and one neckline for each barber, 4:5; the shop from across the street, 16:9.
There are none now, so nothing is drawn and no code for them is sent. With the first real photo comes its section: the
cuts under "Who's in when", the people beside their names there. A real shop also replaces the model: one fixed camera at
the window, a picture every five minutes for a day, and `tools/build.sh` shows how they become the film.

**The shop supplies.** Name, people, prices, hours, terms, address and phone. All of these are samples now.
