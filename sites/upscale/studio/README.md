# UPSCALE Members Barber Suite: Studio

One of two designs made for a real barbershop that it did not choose, kept as a style of its own. The page asks one question, "What are you coming in for?", and answers it with one service, one price and the one it is mixed up with. Private: `noindex, nofollow` on every page, `preview: true` in `shop.js`.

Run it from the repo: serve `sites/` with any static server and open `upscale/studio/`. No build step. It needs `../../core/` and, for the logo, the icon and the photos, `../../upscale-site/`.

| File | What it is |
|---|---|
| `shop.js` | Every fact. **A copy.** Edit `../../upscale-site/shop.js`; `sites/studio/build.sh` copies it here. Change the same words in `index.html`, then run `node sites/core/tools/check-static.mjs sites/upscale/studio` |
| `skin.js` | Only this page's: the six questions and their sentences, and the colors of the owner's pages |
| `index.html`, `app.js` | The page. `app.js` keeps what is open in one object, `view`, and draws from it |
| `block.js` | What the olive block says: the answer, the days and times, who it is for. `Studio.commit` at its end is where a choice becomes a booking |
| `slide.js` | How the block opens out of a row and slides to the next one |
| `base.js` | The core, and small pieces every script uses |
| `account.html`, `account.js` | The page the emailed links open |
| `style.css` | The look. The colors are at the top |

**Looking at the rare states** (preview only): `?times=full` (a full day), `?times=none` (nothing for 30 days), `?times=error` (times don't load), `?times=closed` (no online booking), `?times=taken` (someone else took the time: pick one and press the last button). With JavaScript off the page is a finished price list.

**Sample, until the shop confirms it:** the hours, "the chair" and the terms, from `sample` in `shop.js`. The page says so beside them.

**The shop still has to give:** address, map link, phone, email, hours, terms, parking, walk-ins, Instagram handle, and how to book the Sunday and before or after hour cuts. The link at the top says Hours until there is an address, then Find us.

**The barber still has to check:** the six questions and their sentences in `skin.js`, the cut names and "Ask for" sentences, which services each photo points to, that everyone pictured agreed.

**Taps, from the first screen of a phone:** what it costs 1 (0 for the first two on the list below), the look-alike's price 1, free times 2, name and email 3, hours 1.

Fonts: Young Serif and Source Sans 3, SIL Open Font License (`fonts/OFL.txt`). Nothing on this page is ported from a component library.
