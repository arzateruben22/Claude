# Damson (style: The Room)

A made-up 38-seat dinner restaurant in Orange, California. One question first: can we get a table tonight. The guest sees the free times, sees the room, picks the actual table and holds it with a card. Everything about the business is sample data.

- **Run it:** serve the repo and open `sites/the-room/`. It runs as a demo on the visitor's own device. The owner's page is `owner.html`, PIN 2468.
- **Files:** `shop.js` every fact, the floor plan and the sun's place. `room.js` the plan as a drawing and the light in it. `app.js` choosing a table. `book.js` details, card, confirmation, waiting list and buying a gift card. `desk.js` words and pieces both pages share. `account.js` the pages our emails open. `style.css` the look.
- **Change** prices, hours, words and terms in `shop.js`, then the same text in `index.html`. `node sites/core/tools/check-static.mjs sites/the-room` names what differs. Move a table by its `plan` in `shop.js`: the drawing and the light follow it. The still plan in `index.html` is for visitors without JavaScript.
- **The light** shows facts only: a lamp over every free table, the strongest over the chosen one, and the sun where it really is for that date and hour (`light` in `shop.js`).

## Money
A table holds $20 a guest. Within three days the hold is placed at once; further out the card is saved and the hold follows 72 hours before. Free to cancel until 3 hours before; after that, or for a no-show, the hold is taken. Dinner can be charged from the owner's page, to the card or by a pay link with a tip. Gift cards are paid in full and redeemed at the host stand.

## What an emailed link opens (account.html)
`#m=` one table: move, cancel, change how many, another card. `#in=` the guest's own page. `#g=` a gift card's receipt, `#c=` the card for the person who got it, `#p=` a pay link, `#w=` a place on the waiting list.

## To see a state (demo only)
`?look=full`, `?look=error`, `?look=offline`; `?outcomes` for a declined card; `?demoTime=2027-01-11T14:00` for a Monday; `?sun=2027-06-17` for the light of another day.

## Taps
1. Is there a table for two tonight, and when: 0
2. Window or banquette: 0 on the plan, 1 for the table's name
3. A dish and its price, and back to the chosen time: 1 and back
4. Two people become four, then the details: 4 (the 2, the 4, a time, "Hold table")
5. Address, hours, directions: 1, then 1

## For a real restaurant
Needed from the owner: a measured floor plan with table numbers, seats and chairs, which way the street wall faces, the hold and cancelling terms, the menu, hours and closed days.

Photos to take, all for the space after the menu. None is drawn until there is one: the room from the door at 6 PM with the lights as guests see them (3:2); table 2 set, from standing height (4:5); one dish as it lands on the table (4:5); the pass, with hands and plates (3:2); the front from across the street at dusk (3:2). The page has no photo section yet: add it with the first photo.

No saved component was used. The drawing surface is `core/kit/gl.js`. Fonts: Libre Caslon Display, Libre Caslon Text and Work Sans, under the SIL Open Font License (`fonts/`).
