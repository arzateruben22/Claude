# Stationery: Marchbank

A made-up day spa in Claremont, California. Everything on it is sample data, and every page says so.

- **What it is.** The page opens on a desk with a gift card you write on: who it is for, the words, what it is worth, your name or your own signature. The
envelope is lined with the wallpaper of one of the four treatment rooms. Further down are the rooms, four open doors on one corridor. The lamp is on in the one
whose paper lines the card. A visit shows the door of its own room, on the confirmation and on the visit's page.
- **No photographs.** The rooms and everything on the desk are models made for this site, lit and rendered in Blender. The wall, the carpet and the paper come out
in the exact colors of `style.css`, so a picture and the page it lies on are one surface.
- **Run it.** Serve the repo root with any static server and open `/sites/stationery/`. No build step. It runs as a demo on the visitor's own device.
`index.html?outcomes` adds "the card is declined" and "the bank asks" to the payment step. The owner's page is `owner.html`, PIN 2468. Going live is described
in `sites/core/README.md`; no page changes for it.
- **Files.** `shop.js` facts. `app.js` the card, the price list, the steps in the browser's history. `visit.js` using a code and booking. `checkout.js` everything
that asks for money. `gift.html`, `gift.js`, `sheet.js`, `print.css` the card once it is given, on the screen and on one sheet of letter paper. `account.html`,
`account.js`, `account.css` what the links in messages open: a visit, a place on the waiting list, a bill, signing in. `sign.js` the signature. `fold.js` the
envelope that opens and is sealed. `style.css` the look; the four papers are at its top.
- **Pictures** (`img/`). `leaf`, `trellis`, `ripple` and `ticking`, each `-off` and `-on`: the rooms, 760 by 1426. `flap`, `card`, `pocket`: the open envelope on
the front page (`flap-more` and `pocket-more` carry on downwards when the card is long). `lid`, `front`, `seal`: the envelope that opens. `post`: the one under
"Find us". `pen`, `wisteria`, `wood`: the desk. `shade-window`, `shade-leaves`: the light on it.
- **Making them again** (`tools/`, Blender 5 as the Python module `bpy`, plus cv2 and OpenEXR). In an empty folder:
  1. `node tiles.cjs tiles` takes the four papers out of `style.css`. `python cloth.py cloth` lets the sheets fall on the tables.
  2. `python rooms.py leaf on rooms/leaf-on.png 760 120` draws one room, with `MARCHBANK_TILES=tiles` and `MARCHBANK_CLOTH=cloth`. Eight of them, 3 to 6 minutes each
     on four cores.
  3. `python desk.py front desk/front.exr 3.4 96` draws one thing on the desk, with `MARCHBANK_FONT` set to a TTF of Rosarivo. Pixels per unit: 3 for `flap`, `card`,
     `pocket` and `post`, 3.4 for `front` and `lid`, 3.6 for `pen` and `wisteria`, 6 for `seal`.
  4. `python finish.py rooms desk tiles` brings the colors to the page's and writes `img/`. Names after it do only those.
- **Change things.** Prices, hours, rooms, gift amounts, terms and the owner page's colors are in `shop.js`. The same prices and hours stand in `index.html` for
visitors without JavaScript: change both, then run `check-static.mjs`.
- **Look at a state** (demo only). `index.html?show=` with `written`, `long`, `signed`, `treatment`, `where`, `later`, `pay`, `declined`, `sent`, `sent-later`,
`printed`, `offline`, `code-found`, `code-unknown`, `code-empty`, `code-tries`, `full`, `taken` or `booked`. `gift.html?show=` with `card`, `signed`, `long`,
`treatment`, `used`, `open`, `bought`, `bought-later`, `print`, `lost`, `none` or `server`.
- **Taps.** Price of a massage 1. Two facials side by side 1. From $150 to a treatment and its payment step 4. Directions 2. A gift: 2 and typing, then "Pay". A
card in the email to a visit it covers: 5 at most, with a name and an email.
- **Photos to take, for a real spa.** Each room from the corridor through its open door, the whole door frame in the picture, once with the lamp on and once with it
off, from the same spot on a tripod. Save them over the room pictures: same names, 760 by 1426. Then set `--hall` in `style.css` to the colors of that wall and
floor. A drawn room must never stand in for a real one.
- **Missing.** For a real spa: its name, treatments, prices, hours, terms, address, phone, and four patterns drawn from something it owns.
- **Component.** The signature that writes itself started from the saved prompt `neon-script-partners`.
