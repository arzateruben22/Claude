# Website studio: rules for Claude

This covers everything in `sites/` and the Taqueria Los Güeros site at the repo root. The `CLAUDE.md` at the repo root is for a different project (the Project OC game) and doesn't apply to website work.

Read `README.md` here next (the twenty styles, what each folder is), then `BUILDING.md` (how a site is put together, the design standard, the checks), `core/README.md` (the shared booking and payment backend, and how a shop goes live) and `studio/README.md` (the showcase).

## The owner's standing rules

- **"Keep everything private until I explicitly approve publication."**
  - Every page keeps `noindex, nofollow`.
  - Artifact previews stay visible to the owner only. Say "updated the artifact", not "published".
  - Don't merge into `main` or open a pull request unless the owner asks. GitHub Pages is switched on for this repo, so a merge can put sites online.
  - This repo is public on GitHub. Never push keys, passwords or anyone's private details.
- **Real facts only.** Never invent reviews, ratings, staff, awards, availability, policies, hours or prices for a real business. If a fact is missing, leave it out cleanly and list it in the handoff. Sample data is only for demos that say so on the page, like Low Guard Barbers (`fade-district/`).
- **Client approval before showing.** UPSCALE's owner has agreed to be shown. For Los Güeros, MD Cleaning Solutions and Lumevina, ask the studio owner to confirm first.
- **No AI look:** "it should come close to as a fully edited from scratch impression and has no similarity or resembance of link tree, squarespace, etc".
- **Every site gets its own look:** "make sure every website has its own vibe / aesthetic and doesnt look rinsed and repeat of one another". Don't reuse another site's palette, type pair or layout.
- **Keys:** never ask the owner to paste one into chat. Every site runs as a demo on the visitor's own device until it is connected. Connect Stripe, Supabase, email or texts for a shop only with the owner's OK for that shop, and follow `core/README.md`.
- Make the creative calls yourself. Ask only when the answer would change what you build.

## Building or revising a site with the master prompt

The owner's master prompt is in their private library repo, `21st-dev-prompts`, at `design-notes/barber-websites-master-prompt/`. Read all of it before designing. It was written for barbershops, but its standard applies to every trade: keep the rules and swap the three customer questions for that trade's own.

1. **Facts first.** Put every business fact in one data file with stable service IDs, like `upscale-site/shop.js` or `md-cleaning/shop.js`. The page, the booking and the owner's console all read from it.
2. **Ask once, before designing:** the business and its assets, the art direction (three options drawn from the business, one marked recommended), what the site must do, and where booking or ordering goes.
3. **One lead.** Open with the one question this customer has. Prices are one tap from the first screen, booking is at most two taps from a service, and a returning customer can go straight to booking.
4. **One real detail shapes the design.** Low Guard sorts its prices by clipper guard. UPSCALE's site opens with the shop's own cuts and what to ask for. Marea's week follows the coast road its van drives.
5. **Design the small states:** selected, pressed, keyboard focus, missing photo, long names, back from booking, reduced motion.
6. **Cut the slop.** Check the page against the prompt's list: stock slogans, fake reviews, grids of rounded cards, floating badges, default gradients.
7. **Test** (below), then **hand off:** phone and desktop screenshots, tap counts, unverified links, missing facts, and where to change prices, photos, hours and the booking link.

**Three directions for one business:** build all three to the same standard. Put their phone screenshots side by side in grayscale with the logos covered, and redesign any that look alike. Then recommend one. `upscale/HANDOFF.md` is the worked example; the chosen direction became `upscale-site/`.

**Revising an existing site:** check it against the prompt, list what fails, fix those things, and leave what works alone.

## 21st.dev prompts

The library repo (`21st-dev-prompts`) is private. If this session doesn't have it, ask the owner to attach it.

- The owner asks for a component, by name or by what it should do: follow "When the owner asks for a component" in the library's `CLAUDE.md`.
- The owner pastes a new 21st.dev prompt: save it the way the library's `CLAUDE.md` describes, and push it to the library's `main` with no pull request.
- A site uses one: update that prompt's "Used in" line and its row in the library's `README.md`.
- **Only if it fits.** Run the library's four checks first (speed, brand, the real thing, phones). If it fails one, leave it out and tell the owner why in a few lines.
- These sites are plain HTML, CSS and JavaScript. Port the effect; don't add React or a library for one component.

The `21st-dev-prompts/` folder and zip at the repo root are an old copy with five prompts. They aren't the library.

## Checks before showing anything

Open the real pages in Chromium with Playwright, and fix what you find:

- 360, 390, 768, 1024 and 1440 px wide, plus 360 px with the root font size at 200%: no sideways scrolling and nothing cut off.
- Tap targets at least 44 px. No console or page errors.
- Readable with JavaScript off, and still under reduced motion.
- Scroll the page before a full-page screenshot, or lazy photos come out blank.
- The master prompt's five customer tasks, and the money path to its end: book or order, pay with the stand-in, see it in the owner's console, cancel or refund it.
- `node tools/qa.js <page>` does the widths, targets, contrast, console, JavaScript-off and reduced-motion checks; `node core/tools/check-static.mjs <site folder>` checks facts, robots, links and keys.
- Look at every screenshot yourself before saying it works.

## The studio showcase

`studio/` is what the owner shows people. `studio/work.js` lists every style, and both pages read from it. Build with `bash sites/studio/build.sh`, which stops if any page is missing `noindex`, then serve `sites/studio/dist` and check `index.html` and `viewer.html`. To add a site, follow "Add a new site" in `studio/README.md`.

For a link the owner can open on their phone, make a private artifact from `dist/` if you have the artifact tools. An artifact belongs to the Claude account that made it, so if you can't update an earlier one, make a new one.

## What's open (December 21, 2026)

1. **Los Güeros as a fully working restaurant site:** checkout, scheduling, stock, prices and discounts, with Stripe and Apple Pay in test mode, so that connecting the owner's details is the only step left.
2. **A restaurant template** for the studio.
3. **MD Cleaning Solutions:** waiting on the owner's answers, listed in `md-cleaning/README.md`.
4. **Fade District:** six gallery frames waiting for photos. The booking link goes in `fade-district/shop.js`.
5. **UPSCALE:** the shop's booking link isn't verified (`upscale/HANDOFF.md`). In the booking app (`basalt/`), the logo on the first screen looks clipped or doubled at 1440 px.
6. **Studio:** the real studio name and inquiry email go in `studio/work.js`.
