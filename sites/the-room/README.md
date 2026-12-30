# Damson (style: The Room)

A made-up 38-seat dinner restaurant in Orange, California. One question first: can we get a table tonight. The guest sees the free times, sees the room, picks the actual table and holds it with a card. Everything about the business is sample data.

- **Run it:** serve the repo and open `sites/the-room/`. It runs as a demo on the visitor's own device. The owner's page is `owner.html`, PIN 2468.
- **Files:** `shop.js` every fact, the floor plan and the sun's place. `room.js` the picture of the room, its light, and a place to tap over every table. `app.js` choosing a table. `book.js` details, card, confirmation, waiting list and buying a gift card. `desk.js` words and pieces both pages share. `account.js` the pages our emails open. `style.css` the look. `tools/` the model of the room and how its pictures are made.
- **Change** prices, hours, words and terms in `shop.js`, then the same text in `index.html`. `node sites/core/tools/check-static.mjs sites/the-room` names what differs.
- **The light** shows facts only: a lamp on every free table, the strongest on the chosen one, and the sun where it really is for that date and hour (`light` in `shop.js`).

## The room
The room is a model we built, seen from 14 meters up with the walls cut at 1.5 meters. It is not a photograph of a real place. Each lamp was photographed on its own in the dark, and the page adds them up, so any mix of tables can be lit:
`img/room.webp` the room by its house lights, and under it one crop for each lamp; `img/more.webp` the light from the street, and how far each lamp reaches; `img/stuff.webp` what everything is made of and how high it stands, for the sun; `img/still.webp` one ready picture with every lamp on, for the small pictures of a table and for visitors without WebGL or JavaScript.

**Moving a table** means a new picture. Change its `plan` in `shop.js`, then (about 25 minutes on four cores):
```
python tools/cloth.py /tmp/cloth                      # the linen falls on the tables; then DAMSON_CLOTH=/tmp/cloth
python tools/passes.py /tmp/passes                    # the house lights, the street, eleven lamps
python tools/sheet.py /tmp/passes 88                  # packs them into img/ and writes the numbers into room.js
python tools/still.py bar /tmp/pics/bar.png 1900 84   # also long, cloth, gift, wall
python tools/finish.py /tmp/pics                      # writes those five into img/
```
It needs Blender as a Python module (`pip install bpy`), numpy, Pillow, OpenEXR and opencv-python-headless. The still plan in `index.html` holds the table names for visitors without JavaScript: write the new places there too.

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

The pictures here belong to a made-up place. For a real restaurant, build its own room from the measured plan, or photograph it from above: one picture by the house lights, then one for each lamp, camera fixed. Never show this room as theirs. Photos to take as well: the bar and the longest table from straight above (5:2), one dish on the restaurant's own cloth (16:9, the left half empty), its gift card (4:3), the front from across the street at dusk (3:2).

No saved component was used. The drawing surface is `core/kit/gl.js`. Fonts: Libre Caslon Display, Libre Caslon Text and Work Sans, under the SIL Open Font License (`fonts/`).

**The end of the page** (`section.last`): the lit room from above on night, and one button back to it.
