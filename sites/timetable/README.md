# Layover Barbers (folder: timetable)

A made-up four-chair barbershop across from a commuter rail station in Fullerton. Everything on it is sample data, and every page says so.

**What it is.** You are in the shop with the lamps off. A lamp is on over every chair that is free at the time in the middle
of the dial, and that time stands in the barber's own mirror, in the letters of the window. Pull the dial and lamps go on and
off along the wall, the hands of the wall clock turn, and after sunset the street in the mirrors goes dark. Pick a name, or
swipe the picture, and you walk over to that chair. Press the button and the camera goes up to the mirror while the form
opens beside it. Below it, in the same light: the prices on the counter, the week, the punched card for five paid cuts, and
the shop from across the street at night. (Since January 2, 2027. Before that the first screen was a 3D model with the sun
moving through it, and the times stood in a table under each chair: commit 5d7853b1.)

**The pictures.** The four chairs, the counter and the card are generated (the owner made them in ChatGPT, December 30, 2026),
and the page says so. `img/stage.webp` is the photograph of the chairs in daylight, with the hands taken off its clock.
`stage.js` relights it in the browser: `img/stage-map.webp` tells it what is mirror (red), what stands in front of the wall
(green) and what is leather or chrome (blue). `stage-dark.webp` is the first frame, `stage-lit.webp` is for browsers without
WebGL or JavaScript and for the sign-in page, `visit-*.webp` are the four mirrors of the visit page, and `front.webp` has the
same room behind its window. `tools/` has the script behind each one: `maps.py`, `relight.py`, `stills.py`, `front.py`.

**Colors and type.** The shop in the dark (near black, with the brown of the counter in it), the letters in bone, and what you
press in the oxblood of the chairs. No other accent: what is lit is lit by a lamp. They stand at the top of `style.css`. Each barber's color is
in `shop.js` and is used in the owner's calendar. The name, the headings, the times and the prices are set in Manufacturing
Consent, as on the window and over the mirrors, everything else in Libre Franklin (both SIL OFL, in `fonts/`).

**Run it.** Serve the repo root with any static server and open `/sites/timetable/`. No build step. The owner's page asks for the
code in `shop.js` (`demoPin`, 2468 in the demo like every other site).

**The first screen.** `index.html` holds a finished first screen: the dark shop, the name, the haircut and its minutes, the price
and the button. The scripts then fill in the real next time, in the same space, so nothing moves. A press on the button or on
the cut before the scripts are in is kept (the short script in the head) and honored the moment they are. Without
JavaScript the lamps are on and the page asks people to call.

**After a price change.** A price the owner changes in the console shows everywhere the scripts draw. The first cut,
its price and the price list in `index.html` are a written copy
for the first frame and for visitors without JavaScript, and they do not change by themselves: edit them by hand after a
price change, then run `core/tools/check-static.mjs`. Until then the scripts correct them a moment after the page opens.
A device that has been here before shows the last prices it saw from the first frame (`keepFirst` in `shared.js`), and
the device the owner changed the price on has the new one from its very next open (`owner.html` keeps it too). Only a
first-time visitor on another device sees the written copy for that moment. The page description that link previews
show names no price, so it cannot go out of date.

**A visit booked on this device** is remembered there (`core.remember("visits")`: the link's token, the times, the barber, no
name or email). The first screen then opens at that chair with "You're booked" and the time in the mirror, the button says "See your booking", and the sign-in page lists it.
It is checked against the shop on every open and dropped once it is canceled, missed or over. A signed-in client's
next visits are remembered the same way wherever they were booked, and signing out forgets them.

**Files.** `shop.js` facts. `shared.js` times, the sheet, form fields, the card step, one visit on its line. `app.js` the choice, the
dial and the lists. `stage.js` the picture: the light, the camera, and what is written in the mirrors. `sheets.js` booking, waiting list, five cuts, gift card. `account.html` and `account.js` every emailed link
and the client's page. `owner.html` the console. `style.css` the look every page shares, `page.css` the front page's own. `NOTES.md` why the code is the way it is: the
longer explanations stand there and not in the scripts, because without a build step every comment is sent to every visitor.

**Change things.** Prices, minutes, hours, people, their colors and the terms are all in `shop.js`. The same names,
prices and hours stand in `index.html` for visitors without JavaScript: change both, then run `core/tools/check-static.mjs`.
Going live is the `live` block in `shop.js` (see `core/README.md`); nothing else on the site changes.

**Look at a state** (demo only). `?demoTime=2026-12-22T16:24` sets the demo's clock on every page, `?demoTime=now` puts it back.
`?outcomes` lets the card step fail. For a full day pick one in the calendar; for offline use the browser's own switch.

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

**Sizes, compressed** (`gzip -9`). The front page sends 41.1 KB of its own scripts, 14.2 KB of styles and two fonts of 53 KB
together. Its first picture is 19 KB. The photograph and its map follow while that one is on the screen (309 KB, in place of
a film of 4.3 MB).

**Photos a real shop should take** (window light, a phone, no filters): each barber at their own chair, waist up, same
distance, 3:4; six finished cuts, one side and one neckline for each barber, 4:5; the shop from across the street, 16:9.
There are none now, so nothing is drawn and no code for them is sent. With the first real photo comes its section: the
cuts under "Who's in when", the people beside their names there. A real shop also replaces the picture of the chairs: one
photograph of its own wall from straight ahead, in daylight with the lamps off, every chair in it. `tools/maps.py` makes the
map, and the places of the mirrors, lamps and clock stand at the top of `stage.js`. A wall with more or fewer chairs works the same way.

**The shop supplies.** Name, people, prices, hours, terms, address and phone. All of these are samples now.
