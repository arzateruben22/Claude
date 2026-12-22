---
name: new-website
description: Run the studio's full website process for a new client or project. Use when the user says things like "let's build another website", "new $5k website", "new client site", "start a new site", or names a new business to build for. Starts from one of the studio's twenty styles or a new one, collects the facts, builds on the shared booking and payment core, checks it in a real browser and hands over a private preview.
---

# A new website, start to finish

Read `sites/CLAUDE.md` first: the owner's standing rules win over anything below (private until approved, real facts only, no template look, never ask for a key in chat). Then `sites/BUILDING.md`, which says how a site is built here, and `sites/README.md`, which lists what exists.

Every site stands on the same three things, and shares nothing else with its neighbours:

| What | Where | What it does |
|---|---|---|
| The core | `sites/core/` (`API.md` is the contract) | booking, orders, deposits, card holds, charges, refunds, gift cards, packs, plans, the client book, messages |
| The owner's console | `sites/core/console/` | one back office for every shop: `owner.html` loads it |
| The checks | `sites/tools/qa.js`, `sites/core/tools/check-static.mjs` | six sizes, doubled text, no script, contrast, targets, facts that agree |

## 1. Which kind of job is it?

- **A client who picked a style** in the showcase (`sites/studio/`, five per trade): copy that site's folder to `sites/<client>/` and go to step 2. The bones stay; the look has to become theirs (step 3).
- **A client who wants something of their own**, or a trade the studio has no style for: a new folder and a new design (step 3, second half).
- **A real client whose site will go live** gets their own private repo at the end (step 6). Until then the work may stand in a folder here. This repo is public: no private details, ever.

## 2. The facts

Ask once, before designing, with AskUserQuestion where a choice is needed:

1. **The business.** Name, address, hours, phone, email, social pages, logo and colours if they have them, photos they own.
2. **What it sells.** Services or dishes with prices and minutes, options, who does what, how far ahead people may book.
3. **How it takes money.** Deposit, card on file, hold, pay in full, or nothing until the visit. The cancellation rule in their words. Tips, gift cards, packs, plans, tax.
4. **The art direction.** The style they picked, or three directions drawn from the business with one marked recommended.

Everything goes into one file, `shop.js` (`sites/core/API.md`, section 4), with ids that never change. A fact nobody has confirmed is `null`; a stand-in goes into `sample` and the page says so. Set `preview: true` until the owner approves. Nothing is ever invented for a real business: no review, rating, person, award, policy or price.

## 3. The look

**From a style:** keep what makes it work (its question, its one great moment, the way a choice is made) and change what makes it recognisable: ground colour, typeface, the drawing, the wording, the order of the sections where their business asks for it. Two clients who bought the same style must not look like two copies. Take the first screens of both, side by side, in grey, with the names covered.

**From nothing:** find the one question this customer comes with, and the one real detail of this business that can carry the page. Sketch three directions as real first screens at 390 px, put them next to the first screens of the other sites, throw out whatever looks related, then write a short brief before any code: palette, type, first screen on a phone and on a desktop, the signature interaction, the small states, every word of the copy. The owner's master prompt (`sites/CLAUDE.md` says where it is) has the questions to answer.

Either way, "Cut on sight" in `sites/BUILDING.md` applies, and a saved 21st.dev prompt may be ported only when it passes the library's four checks.

## 4. Build

`sites/BUILDING.md` sections 1 to 7. In short: plain HTML, CSS and JavaScript, no framework, nothing from another host; the page is complete before a script runs; text goes on the page as text; every payment goes through `core.parts.pay` or `core.pay.mount`; `account.html` answers the emailed links; `owner.html` loads the console. In a demo and in a preview everything works on the device, says that nothing is sent, booked or charged, and never asks for a card number.

## 5. Check

Section 8 of `sites/BUILDING.md`, all of it: the two scripts, the five customer tasks with the tap counts written down, the whole money path with a declined card, the same booking in the owner's console, and every screenshot looked at next to the other sites. Never place a real booking, send a message or charge a card while testing.

Then show it: `bash sites/studio/build.sh`, an entry in `sites/studio/work.js` (`sites/studio/README.md`, "Add a site"), and a private preview only the owner can see.

## 6. Going live

Nothing goes live, is merged into `main` or gets a public link before the owner says so for that site.

1. The client confirms every fact in `shop.js`; `sample` empties, `preview` goes, `noindex` stays until the day itself.
2. `sites/core/README.md` lists the steps on the server side: a database of the client's own, Stripe in test mode first, the webhook, the mail sender's domain, the first owner's sign-in.
3. Keys are typed by the owner into the host's settings or a secure form. Never into chat, never into a file of the site.
4. One full pass in Stripe's test mode with the client looking on: book, decline, book again, move, cancel, charge the rest, refund.
5. Then the real keys, the domain, `noindex` off, and one real booking by the client, refunded.

## 7. Hand over

Phone and desktop screenshots, tap counts, what is confirmed and what is missing and who supplies it, the photos to take, and where to change prices, hours, photos and people: most of that is in the console, the rest in `shop.js`.
