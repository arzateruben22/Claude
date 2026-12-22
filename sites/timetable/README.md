# Timetable: Layover Barbers

A made-up four-chair barbershop across from a commuter rail station. Everything on it is sample data, and every page says so.

**What it is.** The day is a diagram to scale: one line for each barber, one step for 20 minutes. Tap a stop and that barber's
color runs up the line into the block, which then says when you sit down, when you are out and what it costs.

**Run it.** Serve the repo root with any static server and open `/sites/timetable/`. No build step. The owner's page asks for the
code in `shop.js` (`demoPin`, 2468 in the demo like every other site).

**The first screen.** `index.html` holds a finished first screen: the name, the place, the haircut's price and minutes, the
button, the four barbers and their prices. The scripts then fill in the real next time, in the same space, so nothing moves.
A press on the button or on "For Haircut" before the scripts are in is kept (the short script in the head) and honored
the moment they are. "Out by" is not underlined until there are times to pick from.

**After a price change.** A price the owner changes in the console shows everywhere the scripts draw. The first line
("Haircut $38. Out in 40 minutes."), the four prices under the names and the price list in `index.html` are a written copy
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

**Files.** `shop.js` facts. `shared.js` times, the sheet, form fields, the card step, one visit on its line. `app.js` the first
screen and the lists. `sheets.js` booking, waiting list, five cuts, gift card. `account.html` and `account.js` every emailed link
and the client's page; a gift card there is the core's own part, drawn by `style.css` as a stop on a line. `owner.html` the
console. `style.css` the look. `fonts/` Special Gothic (SIL OFL), Latin. `NOTES.md` why the code is the way it is: the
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

**Sizes, compressed** (`gzip -9`). The five scripts together are 44.8 KB, under the budget of 45: `shop.js` 2.7,
`shared.js` 7.8, `sheets.js` 11.2, `app.js` 14.8, `account.js` 8.3. No page loads all five: the first screen sends 36.4 KB
of them and `account.html` 18.8 KB. There is about 0.2 KB of room, so a new feature has to pay for itself.
`style.css` 12.5 KB, one font file of 53 KB.

**Photos a real shop should take** (window light, a phone, no filters): each barber at their own chair, waist up, same
distance, 3:4; six finished cuts, one side and one neckline for each barber, 4:5; the shop from across the street, 16:9.
There are none now, so nothing is drawn and no code for them is sent. With the first real photo comes its section: the
cuts under "Who's in when", the people beside their names there, the front under "Find us".

**The shop supplies.** Name, people, prices, hours, terms, address and phone. All of these are samples now.

## Photos

Sample photographs. Free to use under the Unsplash and Pexels licenses, and to be replaced by the shop's own before this is anybody's real site. Sources: Unsplash 1536520002442, 1585747860715, 1622286342621, 1647140655214, 1512690459411, 1519500528352; Pexels 1570807, 1319460, 1319459, 1319461, 1570806.

The look (photographs, colors, motion) is in `look.css`, loaded after `style.css`.
