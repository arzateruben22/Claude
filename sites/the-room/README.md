# Damson (style: The Room)

A made-up 38-seat dinner restaurant in Orange, California. One question first: can we get a table tonight. The guest sees the free times, sees the room, and picks the actual table. Everything about the business is sample data.

- **Run it:** serve the repo and open `sites/the-room/`.
- **Files:** `shop.js` every fact, the floor plan and the sun's place; `room.js` the plan as a drawing and the light in it; `app.js` choosing a table; `style.css`; `account.html` and `owner.html`.
- **Change** prices, hours, words and terms in `shop.js`, then the same text in `index.html`. `node sites/core/tools/check-static.mjs sites/the-room` names what differs. Move a table by its `plan` in `shop.js`: the drawing and the light follow it. The still plan in `index.html` is for visitors without JavaScript.
- **The light** shows facts only: a lamp over every free table, the strongest over the chosen one, and the sun where it really is for that date and hour (`light` in `shop.js`: the place, and the way the street wall faces).

To see a state without waiting for it (demo only): `?look=full`, `?look=error`, `?look=offline`, and `?sun=2027-06-17` for the light of another day. Closed: pick a Monday.

## Taps
1. Is there a table for two tonight, and when: 0
2. Window or banquette: 0 on the plan, 1 for the table's name
3. A dish and its price, and back to the chosen time: 1 and back
4. Two people become four, then the details: 4 (the 2, the 4, a time, "Hold table")
5. Address, hours, directions: 1, then 1

## For a real restaurant
Needed from the owner: a measured floor plan with table numbers, seats and chairs, which way the street wall faces, the hold and cancelling terms, the menu, hours and closed days. Photos: the list is at the top of `shop.js`. No photo is drawn until there is one.

No saved component was used. The drawing surface is `core/kit/gl.js`. Fonts: Libre Caslon Display, Libre Caslon Text and Work Sans, under the SIL Open Font License (`fonts/`).
