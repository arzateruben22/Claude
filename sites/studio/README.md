# The studio's own page

What the studio shows a shop owner: pick a trade, its working sites stand edge to edge, open one and use it. The
studio adds no color of its own. Its one thin line of light and its one button take the color of the open site.

| File | What it is |
|---|---|
| `work.js` | Every word and number about the studio and the sites. Both pages, the build and the camera read it. |
| `links.js` | How an address of the viewer is read and made, and where each page of a site is. |
| `index.html` `home.js` | The home page: a shelf for each trade under a bar that stays on the screen, one visit seen from both sides with the sentence about what every site does, the form. |
| `viewer.html` `viewer.js` `viewer.css` | The live viewer. |
| `studio.css` `fonts/` `icon.svg` `icon-180.png` | The look. Mona Sans, and Sorts Mill Goudy for the one italic word. |
| `shots/` | Pictures, all taken by `tools/shoot.mjs`. Only Linen's were made by hand. |
| `styles.html` | Sends an old link on to the list of all sites. |
| `build.sh` `tools/fill.mjs` | Make `dist/`, write the links into the pages so they read without scripts, and check. |
| `tools/pack.mjs` | After `build.sh`: makes `dist-link/`, the same showcase in fewer files, for a private Claude link. One link holds at most 512 files |

## Two placeholders

`name` and `email`, at the top of `work.js` and nowhere else. While `email` is empty, the form gives the visitor the
message to copy. With an address it opens their mail app.

## Build and look

```
bash sites/studio/build.sh          # makes sites/studio/dist, or says what is missing
npx http-server sites/studio/dist   # any plain file server will do
```

Look at the built copy. The source folder has no sites in it and no words between its comment marks.

## The private link

One artifact holds at most 512 files and `dist/` has more. `node sites/studio/tools/pack.mjs` makes `dist-link/` from it:
the same pages in fewer files, and it stops when there are too many. It joins scripts that stand next to each other, puts
small pictures and fonts into the stylesheets that ask for them, a stylesheet that only one page uses into that page, and
all licences into one file. What only matters at a real address (manifests, icons, service workers) stays out. Look at
`dist-link/` in a browser before it goes on the link. An update needs only the files that changed; name the ones that are
gone, so that they leave the link too.

The frame a link is shown in saves no files and prints nothing, so "Add to calendar", "Print the card" and the owner's
exports can not work there. `tools/frame.js` goes into every site's page when packing and says so where it is pressed.
On a real address they work.

`dist/` and `dist-link/` are made, not written: change the site, then build and pack again.

## The public copy

The owner agreed on December 30, 2026 to have twelve sites open to anybody, on GitHub Pages: the folder `studio/` on `main`
(`/studio/` for the showcase, `/studio/work/<folder>/` for one site). MD Cleaning, Los Güeros and Lumevina are not in it, not even
by name, until their owners agree. `STUDIO_OUT=<empty folder> bash sites/studio/build.sh --public` makes it; copy the result over
`studio/` on `main` and nothing else. Ask the owner before each update. Every page still says `noindex`.

## Links to hand out

`viewer.html#timetable` is the website, `#timetable-client` the client's page, `#timetable-owner` the shop's side,
`#timetable-both` the two next to each other, `#timetable-owner-payments` one screen of the shop's side, `#all` every
site. On the home page, `index.html#spas` is a trade and `index.html#the-hour` a site. A plain name only: a slash or an
equals sign does not survive a page that runs inside another one. Old links with a slash still work, and names that
changed are in `moved`.

Some screens are about one thing: `visit`, `checkout`, `refund`, `client`, `order`. `#timetable-owner-refund` opens on a
payment that can be refunded, because the numbers in a demo are different on every device.

A demo keeps its bookings in the browser, and both sides read the same ones. When a booking, an order or a sale goes
through on the website, the viewer finds it on the shop's side and says so. "Try it with a declined card", behind the
site's name, opens the website with a card step where the bank's answer is picked by hand.

## The pictures

They go out of date when a site's first screen changes. Take them again after a round of changes:

```
bash sites/studio/build.sh --no-pictures
node sites/studio/tools/shoot.mjs             # or: shoot.mjs the-room route, shoot.mjs behind-5 both
bash sites/studio/build.sh
```

Every picture is taken at the hour in that site's `at`, the same hour the live page opens at, so the page can fade in
over its picture. Then look at them. `strip` and `slice` in `work.js` say where the small pictures of the viewer are cut:
through its largest lettering or its one odd object. No picture may show a rating or a sale.

The second section is one visit, booked on Layover's website and seen on its owner's side a moment later. `shoot.mjs both`
books it and takes both pictures; `shots/both.json` says at which heights the line between them runs. Take them again
when Layover's first screen or the owner's day changes. The sentence below links a phrase to a screen of a shop's side
only when `shoot.mjs` could open and photograph that screen, and says why when it could not. The phrase is a plain word
then. `behind-5` is the fifth phrase.

## Add a new site

1. Build it in its own folder under `sites/`, and add a line for it to the list in `build.sh`.
2. Add it to `styles` in `work.js`. A shelf shows the sites of its trade in that order, four beside each other on a computer.
   `pages` holds only pages that exist. `try` is one thing anybody can do on the first screen, 34 characters at most,
   and has to be true at the hour in `at`: open the page and do it.
3. Take its pictures, look at them, build.

`off: true` takes a site off both pages, out of the count and out of the links.

## Before it is shown outside

- Lumevina (Linen) is off until its owner agrees. Los Güeros and MD Cleaning Solutions have not said yes yet either:
  ask before the page goes to anyone. `off: true` takes one down.
- Every page says `noindex, nofollow`, and the build stops if one does not.
