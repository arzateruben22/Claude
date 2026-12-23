# The game page as three files

For updates over the one-file page's 16,777,216 bytes. The same build, cut into index.html, game.js and parts.js; starts and drives on the owner's
iPhone (2026-12-22, test page).

- `node tools/three-file-page/split.mjs dist/artifact.html <out folder> ["Page title"]` makes the three files.
- `node tools/three-file-page/check.mjs <out folder>` serves them locally and waits for the menu (or, for the Vega & Vinnie's page, for the room it opens in), listing page errors and missing files.
- Update the live link with all three files in one go (index.html, game.js, parts.js), each time. Going back to a one-file build: replace the lot, so
  no old game.js or parts.js stays behind.
