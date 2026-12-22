# Where this stands, 22 December 2026

For the next Claude. Read `CLAUDE.md` here first; this only says what is true today. All work is on the branch `claude/modest-rubin-jigqrj`. `main` does not have it.

## What the owner wants now

Three barbershop templates. Everything else (car wash, beauty, the other styles, the showcase) is on hold until they ask.

| Site | Folder | Now |
|---|---|---|
| Layover Barbers (made up) | `timetable/` | Seen twice, rejected twice |
| Low Guard (made up) | `fade-district/` | New look; no word from the owner on it yet |
| UPSCALE (real shop) | `upscale-site/` | New look; no word from the owner on it yet |

## The design is not accepted

- First version of Layover, flat color and no photographs: rejected in strong words, with "never waste my usage" on that again.
- Second version, dark with stock photographs: "this just looks ai". Their two screenshots were Layover's "Pick your chair" (near-black page, one amber accent, heavy condensed capitals, pill buttons, a giant time) and "Five cuts, paid ahead" (headline and button laid over a stock photograph).

A likely reading, not the owner's words: those are stock choices of a generated page, and the other two sites share most of them, so assume the same verdict there. The new look is a skin over the old page structure; the layout was not rethought.

Show one screen and get a yes before building the rest. Scores from automated reviews did not predict what the owner thought.

## How the look is put together

Each site has its first stylesheet, `style.css`, and a later one, `look.css`, that overrides it. Deleting `look.css` alone does not bring the old page back: the opening section in `index.html` and its script (`timetable/room.js`, `upscale-site/reel.js`) belong to the new look too. The old look is at commit `b278fba`. For a fresh design, replace both stylesheets rather than adding a third.

Photographs in `timetable/img` and `fade-district/img` are stock, listed in each README. UPSCALE uses only its own.

## What works

- A visit was booked to the end on all three at phone width, in demo mode. The booking, deposits, card on file, gift cards, customer page and owner console are shared, in `core/`.
- No site has ever run against a real Stripe account. `core/README.md` has the steps for going live.

## Known gaps

- With text at 200%, a few words are cut off on Layover and Low Guard, so `tools/qa.js` still fails there. It also flags Layover's headline at 1440, which looks right in the picture.
- UPSCALE: an earlier review found that canceling ends without saying what happens to the money, and that Back leaves the site after Prices. Neither was confirmed as fixed.
- The owner console pages were not restyled.
- The three sites' written design notes describe the look before this one.
