# Basalt (style: Walk In)

A made-up four-barber shop in Long Beach, California. Every price, hour, name and number is a sample, and every page says so.

**Run it:** serve the repo and open `sites/walk-in/`. No build step.

**The idea:** the opening of the owner's first reference reel. Scrolling is the camera: from the street, through the black steel doors, under the lit ceiling, past the rows of chairs, up to one that turns to face you. That chair is the next one that is free, and the button that takes it stays on the screen the whole way. Under it the prices are a wall of type as wide as the screen, and a visit is booked on the one white thing in the shop: the receipt, which adds itself up.

| Change | Where |
|---|---|
| Prices, extras, hours, barbers, deposit | `shop.js`, then the same words in `index.html` (`node sites/core/tools/check-static.mjs sites/walk-in` lists what differs) |
| Colors and type | the top of `style.css`. One family, Archivo, used by its width |
| How wide a name on the wall is | `--em` on its row in `index.html`: the width of the word in ems at 125% wide, weight 900. The last three share a row |
| The walk | `walk.js`. The section's length is `.js .walk` in `style.css` |
| The next open chair, the receipt, paying | `app.js`, on the shared parts |
| Every page an emailed link opens | `account.html` |
| The owner's side (demo PIN 2468) | `owner.html`, which only loads the shared console |

**The film:** a 3D model made for this site, not footage of a shop, and the foot of the page says so. `tools/basalt.py` builds the shop and moves the camera (Blender as the `bpy` module, helpers in `tools/scene.py`); `tools/film.sh` turns the frames into `img/`. It comes in two shapes: tall for phones, wide for the rest. It is fetched whole and searched, so it runs backwards too.

**Without the film** (still loading, Save-Data): the first still grows and gives way to the last one. **Reduced motion:** no walk, the street stands still. **No JavaScript:** the street, all prices, hours and the phone number.

**Taps from the first screen:** the next open chair 1, then name, email and "Pay $15". Prices 1. A chosen cut: Prices, the cut, the time.

**A real shop needs:** its name on the front (`text('sign', ...)` in `tools/basalt.py`) or a film of its own walk in, address and phone, real barbers and hours, its own policy.

Font: Archivo (OFL), Latin, both axes, in `fonts/`.

**The end of the page** (`section.last`): the street once more, doors open, and one button to the prices.
