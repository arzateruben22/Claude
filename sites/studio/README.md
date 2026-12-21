# Studio showcase

Every site the studio has built, organised as **styles grouped by trade**, plus a
**live viewer** that opens any of them in a phone or desktop frame. Afterhours
direction (see the 21st.dev library: `design-notes/afterhours-design-guide`).

## Pages

| Page | What it's for |
|---|---|
| `index.html` | The studio: hero, **01 Work** (one card per style, filter by trade), **02 Process**, **03 Start a site**. |
| `viewer.html` | The live viewer. List of all work on the left, the site in a phone or desktop frame, notes on the right. ← → steps through every site, P / D switches phone and desktop. On a phone the list opens from the title button. |
| `styles.html` | Old link for the barber style switcher. It forwards to the same style in the viewer. |

Links you can hand out land on one site directly: `viewer.html#<style>/<page>`,
for example `viewer.html#studio-bay/site` or `viewer.html#cut-index/dashboard`.

## The work, as it's organised

| Trade | Style | Built for | Status |
|---|---|---|---|
| Barbers | Cut Index | UPSCALE (website, booking app, barber dashboard) | Client demo, shown with the owner's OK |
| Barbers | House Menu | UPSCALE's services | Style study |
| Barbers | Studio | UPSCALE's services | Style study |
| Barbers | Guard Steel | Fade District | Concept, made-up shop and prices |
| Car care | Studio Bay | MD Cleaning Solutions | Client preview, waiting on the owner's details |
| Restaurants | Candlelit | Taqueria Los Güeros | Client demo, not live |
| Spas | Linen | Lumevina | Shown on request (no live copy here) |

Shawarma Queen is in `work.js` with `off: true`, so it's on neither page.

## Files

- `work.js`: the only place to edit the studio name, the inquiry email, the trades and every style.
  Both pages read it. Status kinds: `client`, `study`, `concept`, `request`.
- `app.js`: the home page. `viewer.js` + `viewer.css`: the viewer. `style.css`: shared tokens, fonts and the home page.
- `swirl.js`: the rainbow ribbons that follow the cursor (WebGL2, no libraries).
  Still under reduced motion, paused off screen, 30fps on touch, CSS glow without WebGL2.
- `shots/`: card images. Phone shots are 390×844 at 2x (780×1688 JPEG).
- `build.sh`: makes `dist/` with copies of every live site under `dist/work/`.

## Add a new site

1. Build it in its own folder under `sites/`.
2. Add a `copy` line for it in `build.sh` (it lands in `dist/work/<name>/`).
3. Take a phone shot at 390×844, 2x, top of the page: save it as `shots/<name>-phone.jpg`.
4. Add an entry to `styles` in `work.js`: style name, trade, client, status, what it leads with,
   what's built, palette, type, and `pages` (the first page is the main site).
5. Run `bash sites/studio/build.sh`, then serve `dist/` and open `index.html` and `viewer.html`.

## Before sharing outside

- Get each client's OK to be shown: Los Güeros, MD Cleaning Solutions, Lumevina
  (UPSCALE is already OK'd; Fade District is a made-up shop and says so).
- Set the real studio name and email in `work.js`.
- Keep `noindex` until going public. `build.sh` stops if any page in `dist/` is missing it.
