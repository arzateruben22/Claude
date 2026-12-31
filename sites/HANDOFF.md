# Where this stands, 30 December 2026

**A month calendar, 30 days ahead.** `core/calendar.js` is a month to open, without colors: each site styles `c-cal`. Basalt, Layover, UPSCALE and MD Cleaning load it with a tag of their own and all have `horizonDays: 30`; `core.parts.times` uses it by itself where it is loaded, the archived sites keep the two-week list. **Layover is cocoa and chrome** since the same day (the owner's words, in place of green): `timetable/tools/cocoa.py` turned the pictures and the film. The four Postgres tests in `core/test` were not run then: no database here.

**Tiles open the site itself.** On the public page every picture, name and link of a tile opens the real page in its own tab, over the whole window. Inside another page (the private link) they still go to the viewer, because nothing can open a tab there.

**Newest: one car wash.** Later on December 30 the owner asked for only one car wash: Marea, Halide and Skylark are `off: true` too. The private link shows Basalt, UPSCALE, Layover and MD Cleaning. MD Cleaning's owner has not agreed to be public, so the public build (`build.sh --public`) shows the same film as a made-up shop, Last Rinse: `md-cleaning/tools/sample.mjs` makes it from `md-cleaning/` at build time and stops when anything of the real shop is left. The table below is the older set of twelve.

**Before that.** The owner asked on December 30 to archive the spas and the restaurants: they are `off: true` in `studio/work.js`, with their files kept. The showcase is barbers and car care. The car washes are to be revised "in the same style as the reference video" (a film you scroll: dirty car, a wall of water, closer, swirl marks buffed out, sunset, prices). MD Cleaning Solutions (`md-cleaning/`) is the first one done that way, with the black Mercedes coupe the owner sent; it is on the private link only. Halide, Skylark and Marea are still as they were. The public copy (`studio/` on `main`, GitHub Pages) still has the twelve sites of the table below: ask before changing it.

For the next Claude. Read `CLAUDE.md` here first; this only says what is true today. All work is on the branch `claude/loving-darwin-3co2wp`, which goes on from `claude/modest-rubin-jigqrj`. `main` does not have it.

## What the owner asked for

"3 for each genre having all maximum quality and push the ones that ready live for me to access". That is these twelve:

| Trade | Sites |
|---|---|
| Barbers | Basalt (`walk-in/`), Layover (`timetable/`), UPSCALE (`upscale-site/`, a real shop) |
| Car care | Halide (`paint-code/`), Skylark (`lane-board/`), Marea (`route/`) |
| Restaurants | Damson (`the-room/`), Pinquito (`over-the-coals/`), La Vitrina (`tray-and-tongs/`) |
| Spas | Slow Magnet (`cat-eye/`), Back by One (`the-hour/`), Marchbank (`stationery/`) |

All twelve are finished and on the owner's private link: the showcase, as an artifact only they can open. It belongs to the Claude account that made it ("Storefront Studio — showcase"). From another account, build it again and make a new one (`studio/README.md`). MD Cleaning and Los Güeros are on it as well, as previews for those two clients. The other seven styles are switched off with `off: true` in `studio/work.js`, not deleted.

"Live" was read as: on a link for the owner. Nothing is public and nothing was merged.

## The look: what the owner said, and what was done about it

- A first Layover, flat color and no photographs, was rejected in strong words, with "never waste my usage".
- A second one, dark with stock photographs: "this just looks ai".
- "Needs to look more organized and ways to navigate - and if we can implement the original style of the zooming in chairs etc", then "it was from the original reference we had" and "I believe it was basalt". So the showcase's home page is now four shelves under a trade bar that stays on the screen, and Basalt came back as a fourth barber (`walk-in/`): the walk in from the street to a chair, as in the first reference reel, made as a film from a 3D model. Still to hear: is it right, and does one of the four barbers step out.
- Since then every one of the twelve opens on one scene that was made for that shop, and the page's own control changes it: the sun crosses Layover's floor with the hour, the lamp finds the scratches in Halide's paint, Pinquito's wheel lifts the grate. No stock photographs are left in them.
- Basalt's walk-in is approved ("yes", December 24). Then "remove the worse one to only have 3": Low Guard (`fade-district/`) is switched off in `studio/work.js` and kept in the repo. Barbers list one "Haircut", not every kind of cut.
- **The owner has not said a word about the other new looks yet.** Before a big change to one, show one screen and get a yes.

The scenes are models made in code. Each site's `tools/` folder has the scripts and its `README.md` says how to run them: Blender as a Python module, no graphics card needed. UPSCALE uses only the shop's own photographs, in black and white on the page and in color when one is opened, with the people left as they are. Never put a made picture of a room, a haircut or food on a real client's site.

## What was checked

- The shared tests, with Postgres: all pass, one is skipped (it needs deno). The browser walks through the owner's console and the customer parts pass too.
- `tools/qa.js` over all 39 pages of the thirteen sites in `sites/`. One false alarm stays: `route/index.html`, white words on a sea that a canvas draws.
- By hand, at 390 and 1440: booking or ordering to the end, a declined card, moving, canceling, gift cards, plans, and the same visit on the owner's side with checkout and refund.
- The packed showcase, page by page, in a local browser and in a frame with the rules of the private link (it saves no files and prints nothing, and the pages say so). Not in the artifact viewer itself.

## Known gaps

- Nothing has run against a real Stripe, Supabase, email or text account. `core/README.md` has the steps. It needs the owner's OK, shop by shop.
- UPSCALE, MD Cleaning and Los Güeros wait for facts from their owners (the list is in each README; for Los Güeros at the repo root).
- The studio has no real name or email yet: the top of `studio/work.js`.
- Two older private links, for UPSCALE and for Fade District alone, still show the looks from before.
- The other seven styles run on the new core but kept their old look.
- `Used in` lines in the owner's private prompt library are not written for the components of the earlier round.

## Taken out along the way

Everything is in the history, at `a22d8325` and before: the second stylesheets (`look.css`) of the three barbershops and their stock photographs, UPSCALE's `reel.js` and its cut-out heads (`cut/`, `tools/`, at `aed31a4f`), La Vitrina's drawn bread, Skylark's drawn cars, Damson's drawn floor plan, Marchbank's drawn envelope, Halide's flat panel and still drawings, Pinquito's drawn pit, and the fonts only those used.
