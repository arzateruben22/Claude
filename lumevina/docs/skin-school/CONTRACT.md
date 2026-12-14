# Skin School, rebuilt: the build contract

Private working copy. Nothing here is pushed, published or connected to live services.
The old school (`school.html`, `docs/school/`) is the untouched original: never edit it.
Everything new lives in `docs/skin-school/` (sources), `scripts/build-skin-school.mjs`,
`scripts/check-skin-school.mjs`, `css/skin-school.css`, `js/skin-school.js` and the generated
folder `skin-school/`.

Read with: `docs/skin-school/MASTER-PROMPT.md` (the owner's brief), `docs/skin-school/research/*.md`
(what seven readers found in the repo and the market), `CLAUDE.md` and `knowledge/hard-lines.md`.

## 1. What a paying student gains

An adult trying to make sense of the products on their bathroom counter. Someone across the country
who never books a facial and buys nothing from Lumevina gets the full benefit.

- Within five minutes: one decision they can explain.
- By the end they can: lay out a morning and evening routine from what they own, question an
  unnecessary purchase, read a label without guessing, say what would change their mind, and
  recognise when they need individual advice.
- They leave with: a one-page routine they made, a shopping list they edited, one question worth asking.
- A change in appearance is never required to show the course worked. No skin scores, no before/after.

Editorial test for every screen: with the logo removed, would a student still know Evelyn taught
this? With the store removed, would they still pay for it?

## 2. Routes (all generated, all `noindex`, none in `sitemap.xml`)

| Address | What it is |
|---|---|
| `/skin-school/` | Entry page: the outcome, three ways in, one complete free teaching moment (the second-jar case), a filled-in example, the accurate curriculum, the offer and terms. One primary action. |
| `/skin-school/course/` | Course home: Continue, the lessons by level and module with each lesson's state in words, My routine, the Shelf Edit, the Friday class. |
| `/skin-school/lesson/<id>/` | One page per lesson, ids `1-1` … `14-2` exactly as in `docs/school/curriculum.js`, same order. |
| `/skin-school/shelf/` | The Shelf Edit: the student's own shelf or the sample shelf, sorted Stays / Goes / Waits. |
| `/skin-school/routine/` | My routine: morning and evening card, the edited shopping list, the one question. Prints on one page. |
| `/skin-school/finish/` | Graduation: first draft beside the final shelf, a new scenario, one choice explained, optional day 7 and day 30 check-ins. |

The school has its own light frame (not the site's 80 scripts): the Lumevina wordmark linking home,
"Skin School" linking to the entry page, and three links that are always there once a student has
started: **Continue**, **Lessons**, **My routine**. Footer: home, shop, skin guides, privacy, the
education note, and "Your work is saved on this device only".

Pages use NO `<base>` tag: every address is relative, built from a per-page `root` prefix (`../` for
`/skin-school/`, `../../` for `/skin-school/course/`, `../../../` for a lesson), so in-page `#anchors`
work natively and the folder can be served from any path. `node scripts/build-skin-school.mjs --index`
writes internal folder links with an explicit `index.html` (for a packaged private preview).
Stylesheets: `css/styles.css` (tokens, buttons, fonts), `css/journal.css` (the approved editorial
design; main is `<main class="jr-main sk-main">`), then `css/skin-school.css` (prefix `sk-`). No outside scripts or fonts. No Inter. Radius 0 except pill buttons. No box shadows,
gradient text, card grids, badges, counters, countdown timers, rings, streaks, confetti, carousels
or autoplay. Everything still by default; any transition sits inside
`@media (prefers-reduced-motion: no-preference)`.

## 3. Sources and build

```
docs/skin-school/course.mjs          structure and page copy (levels, modules, order, free set, offer, Friday class, FAQ)
docs/skin-school/lessons/<id>.mjs    one lesson per file: `export default { … }` (section 5)
docs/skin-school/figures/<name>.svg  inline figures (section 7)
docs/skin-school/sample-shelf.mjs    the fictional shelf and its worked example
docs/skin-school/review/             the private review pack (logs, ledger, shoot list, offer, test report)
scripts/build-skin-school.mjs        writes skin-school/**   (run: node scripts/build-skin-school.mjs)
scripts/check-skin-school.mjs        validates every lesson; the build runs it and stops on an error
```

The builder never touches `index.html`, `sitemap.xml`, `school.html` or anything the shop builder
writes. It reads `docs/school/curriculum.js` only to keep the original title and text of each lesson
for the before-and-after log.

## 4. Student state (browser only; say so)

`localStorage["lumevina_school"]` is the existing key and stays. Existing fields keep their meaning:
`done` (`{ "<id>": ISO time }`), `last` (lesson id), `tier`, `name`, `quiz`. New work goes under `v2`:

```
v2: {
  shelf: {
    mode: "mine" | "sample",
    items: [ { id, name, kind, when, own: "have" | "cart", rx: bool,
               decision: "stays" | "goes" | "waits" | null, why, question, who } ],
    drafts: [ { at, stage: "first" | "labels" | "routine" | "final", items: [snapshot] } ]
  },
  routine: { am: [itemId…], pm: [itemId…], note },
  question: { text, who },
  work: { "<lessonId>": { "<blockId>": value } },     // every saved answer, choice and note
  path: "simplify" | "labels" | "full" | null,
  checkins: { d7: ISO | null, d30: ISO | null }
}
```

- `kind`: cleanser, toner, serum, treatment, moisturizer, eye, sunscreen, mask, tool, other, unsure.
- `when`: morning, evening, both, sometimes, never, unsure.
- `who` (who can answer a Waits question): the label, the maker, my esthetician, my doctor or pharmacist, not sure.
- "Goes" refers to shopping (section 10). An item with `rx: true` (prescribed or supervised) can never
  be sorted to Goes. The tool says: "This one isn't yours to edit here. Its question goes to whoever
  prescribed it."
- Only `name` and `decision` are required on an item; every other field is optional.
- Every page that saves says once, quietly: "Saved on this device only." There is Edit, Undo (last
  change), Clear, Print and Export (a JSON file) and Import. "Someone else using this device?" starts
  a clean copy after exporting the current one.
- Enrollment is simulated: `tier: "preview"` set by a button labelled "Unlock the private preview
  (no payment)". Guests can take the free lessons, the Shelf Edit and the entry page case. Real paid
  access needs server work and is listed as an open item; never pretend otherwise.
- Marking a lesson done is the student's act (a "Mark as done" control), never automatic on a quiz.

## 5. The lesson contract

```js
export default {
  id: "3-1",
  title: "…",                 // 12–64 chars, sentence case, no colon unless hook: plain line
  format: "case" | "demonstration" | "label" | "reference" | "exercise" | "reading",
  minutes: 9,                 // honest: reading at 200 words a minute plus the doing; 4–14
  skill: "…",                 // one sentence that starts with a verb: what the student can DO afterward
  dek: "…",                   // standfirst, 12–40 words
  lede: "…",                  // 40–100 words; opens on a moment at the sink, the counter or the shelf, or on a question someone actually asks
  body: [ …blocks ],          // section 6
  takeaway: ["…", "…"],       // 2–3 lines, each under 25 words
  ask: { evelyn: "…", clinician: "…" },   // optional; when it is a question for a professional. Never makes urgent help wait.
  sources: [ { n: 1, title: "…", publisher: "…", url: "https://…" } ],
  claims: [ … ],              // section 8: every consequential statement
  approve: [ "…" ],           // new first-person lines and instructions Evelyn must approve, verbatim
  shoot: [ { setup, shot, length, teaches, needs } ],   // proposed shots only; section 9
  changed: "…"                // 1–3 sentences for the before-and-after log: what changed from the old lesson and why
}
```

Rules the checker enforces:

- Prose total (dek + lede + every text field in body, excluding option feedback): 350–950 words;
  `format: "reference"` may be 180–500.
- Every lesson has at least one block where the student does something that is saved
  (`case`, `sort`, `order`, `try`, `label` with a question, `shelf`), one `mistake` block, and a `check`
  or a `case` with feedback on every option.
- No lesson may be the same block sequence as the lesson before it (formats vary with the question).
- Banned anywhere in student-facing text: the word "normal" applied to skin or a reaction;
  "guarantee", "guaranteed", "cure", "cures", "miracle", "flawless", "anti-aging" as a promise,
  "detox", "toxins", "purge your", "clinically proven", "dermatologist-recommended"; em dashes and en
  dashes used as punctuation; any brand not on Evelyn's shelf (Face Reality, GlyMed Plus, Mixi,
  Circadia, Factor Five, KRX, Dermathod, SIV); prices of her products or services; exclamation marks.
- A `quote` block must be verbatim from the cited `knowledge/` file (the checker greps for it).
- Every `[n]` cite in text has a matching `sources[n]`; every source is cited.
- Fictional people, shelves, labels and prices are labelled as fictional where they appear.

Writing rules (the checker cannot enforce these; reviewers will):

- First person as Evelyn, to "you", the way `scripts/journal-articles.mjs` is written: plain
  declaratives, short sentences, concrete nouns, no hype, no rhetorical triples, no "let's dive in",
  no summaries that repeat the paragraph. Let a real question carry the lesson.
- Every line that states what Evelyn does or thinks must be in `knowledge/` (see
  `docs/skin-school/research/knowledge.md` for the fact bank with paths). Anything else is either
  general education with a source and a hedge ("often", "can", "for many people") or it goes in
  `approve` as a script for her. Never invent a quote, credential, client, testimonial, result or
  biography. Where her answers conflict or are missing, do not pick: mark it pending.
- Consumer education only. No diagnosis, none by photo. No universal dosing, strength ladders,
  schedules or recovery clocks. No "it's purging" verdicts: teach the uncertainty. No instruction to
  start, stop or change a prescription or supervised program. Medical, pregnancy, breastfeeding,
  medication, reaction and procedure questions are routed to the right professional, and urgent
  signs never wait for a class or a message.
- The course works with what the student already owns. Where one of Evelyn's products is the
  example, say that she sells it and give the product-neutral version ("any broad-spectrum SPF 30 or
  higher you will wear"). Shopping links are secondary and never the point of a lesson.
- Each lesson: show it, let them try it, name one plausible mistake, give the way to correct it.
  If a lesson teaches no new skill it becomes a short `reference`.

## 6. Body blocks

Text fields allow only `<em>`, `<strong>`, `<a href>`; cite sources as `[1]`. No other HTML.

| Block | Fields | What it is |
|---|---|---|
| `p` | `x` | A paragraph. |
| `h` | `x` | A section head (h2). Use few; a lesson is not a listicle. |
| `quote` | `x`, `from`, `src` | Evelyn verbatim, e.g. `src: "knowledge/concerns/breakouts-and-acne.md"`. Rendered as a pull quote signed "Evelyn, from her client notes". |
| `fig` | `name`, `cap`, `alt` | An inline SVG from `docs/skin-school/figures/` (section 7). |
| `photo` | `src`, `alt`, `cap` | Only Evelyn's own photographs in `img/about/` or `img/press/`. Never stock, never results photos. |
| `steps` | `title`, `items: [{ h, x }]`, `note` | A demonstration in words: numbered steps, each one action. |
| `table` | `cap`, `head: […]`, `rows: [[…]]` | A ruled table; scrolls in its own frame on a phone. |
| `callout` | `kind: "tip" \| "ask" \| "doctor" \| "limit"`, `h`, `x` or `items: […]` | `limit` = what this cannot tell you. `doctor` = whose question this is. |
| `ref` | `title`, `rows: [{ k, v }]`, `note` | A reference card the student can print or find again. |
| `mistake` | `what`, `why`, `fix` | One plausible mistake, why people make it, how to correct it. |
| `label` | `id`, `title`, `kind: "inci" \| "drugfacts"`, `fiction: "…"`, `lines: [{ x, note }]`, `ask: { q, opts: [{ x, fb }] }` | An ingredient list or Drug Facts panel set as text. Lines with a `note` are tappable. `fiction` is the visible "written for this exercise" line (required unless `verified: "<source>"`). |
| `case` | `id`, `title`, `fiction`, `scene`, `steps: [{ say, ask, opts: [{ x, fb }], then }]`, `save: { prompt }` | A decision followed through. Every option has feedback that takes the choice seriously; none is marked wrong unless a fact is wrong. A student can change an answer and the earlier reasoning stays visible. `then` adds one fact before the next step. |
| `sort` | `id`, `title`, `intro`, `bins: [{ id, name, hint }]`, `items: [{ x, ok: ["binId"…], fb: { binId: "…" } }]` | Tap an item, then a bin. More than one bin can be defensible. |
| `order` | `id`, `title`, `intro`, `items: [{ x, why }]`, `note` | Put steps in a sequence; `items` is one sensible order; `note` says what can change it (the product's own directions). |
| `check` | `id`, `items: [{ ask, opts: [{ x, ok: true?, fb }] }]` | Two or three scenario questions with plausible options, each explained. |
| `try` | `id`, `title`, `x`, `fields: [{ id, label, kind: "text" \| "area" \| "choice", opts }]`, `done` | Something to do with their own shelf or skin, with a finish line, saved. |
| `measure` | `kind: "two-finger" \| "pea" \| "rice" \| "light"` | Four drawn interactive demonstrations (section 7). |
| `shelf` | `stage: "start" \| "labels" \| "routine" \| "final"`, `prompt` | The Shelf Edit inside a lesson: shows the student's counts, lets them change one decision and say why, links to the full tool. Saves a draft for that stage. |

## 7. Figures and measures available

Figures are drawn in the page palette (paper, ink, hairline, the one teal accent `#245A6B`), with
live text in Jost, a numbered caption, real alt text. Use one only where a camera could not show it.

`skin-layers` (1-1) · `barrier-wall` (1-3) · `observation-log` (1-2: two mornings side by side) ·
`label-anatomy` (3-1: where the 1% line could be and why you cannot see it) · `drug-facts` (2-3: the
parts of a Drug Facts panel) · `exfoliant-families` (4-1) · `retinoid-family` (5-2: cosmetic label
versus prescription sheet) · `who-answers` (11-3, 12-3: the label, the maker, an esthetician, a
pharmacist or doctor, urgent care) · `hair-length` (13-1) · `timeline-90` (8-x: a ninety-day strip in
Evelyn's words, shown as her experience, not a clock)

Measures: `two-finger` (2-3: a bead of sunscreen along two fingers, Evelyn's "about two finger-lengths
for the face and neck, adjusting as needed") · `pea` (5-2) · `rice` (13-1) · `light` (9-3: the same
swatch under warm, cool and window light, to show how a photo can change without the skin changing).

A writer who needs a figure that is not listed uses `steps`, `table` or `ref` instead and notes the
wish in `changed`.

## 8. The claims record

Every consequential statement in a lesson has a row in `claims`:

```js
{ id: "3-1.c2",
  text: "the sentence as the student reads it",
  was: "the old wording, if this replaces one",            // from docs/school/curriculum.js
  kind: "evelyn" | "label" | "regulation" | "research" | "practice" | "script",
  source: "knowledge/routine.md" | "https://…",          // exact file or address
  checked: "2026-12-14",
  scope: "who or what it applies to",
  uncertainty: "what is not known or varies",
  status: "verified" | "pending-evelyn" | "pending-source" }
```

- `evelyn`: she said it (cite the knowledge file). `label`: the maker's label or directions.
  `regulation`: FDA and similar. `research`: a study or a dermatology reference (AAD and similar).
  `practice`: a common professional practice, hedged. `script`: a new line written for her to approve.
- `verified` only when the source was actually opened or the knowledge file actually says it.
  A fact recalled from memory is `pending-source`. Nothing is ever marked approved by Evelyn.
- Student-facing pages show a quiet "Sources and review" disclosure at the foot of the lesson with
  the sources and "Draft, last checked December 14, 2026. Not yet reviewed by Evelyn."

## 9. Shoot list entries

There is no footage of Evelyn. Lessons must work completely without video. Each `shoot` row is a
proposal: `setup` is one of `sink`, `counter`, `shelf`, `desk`, `treatment-room`; `shot` says framing,
light, hand position and what must stay visible; `length` like "0:45"; `teaches` is the exact point;
`needs` lists props or consents. Never describe a shot as filmed. Never write a line as if she said it.

## 10. The Shelf Edit

A recurring exercise, proposed for Evelyn's approval, built from her own answer
(`knowledge/client-questions/cq-routine.md`): "Send me a photo of what you're using and I'll tell you
what stays, what goes and what waits."

- **Stays**: something already serving a clear purpose.
- **Goes**: refers to shopping. It comes off the shopping list: a purchase to skip, or, for something
  already owned, something the student will not buy again. Never a prompt to stop prescribed or
  supervised care (an item marked prescribed cannot go).
- **Waits**: needs more information, or is set aside until a question is answered. The student writes
  the question and who can answer it.

### The owner's workbook is the reference (`docs/skin-school/reference/LumeVina_The_Shelf_Edit.pdf`, read it)

Three pages set the level of care, and their wording is the owner's and is used as written:

1. **Worked example, "The shelf edit".** Three objects in a row with small-caps labels: AT HOME
   "Half a jar left", IN YOUR CART "A second moisturizer", FREE SAMPLE "Directions rubbed off".
   Intro: "You like the moisturizer you use now. Another jar is sitting in your cart for $38. Then a
   sample turns up in your bag. Which one needs a decision today?" Under "One way to sort it":
   Stays "I use my usual moisturizer most nights. I like how it feels, and I still have plenty left."
   Goes "I take the $38 jar out of my cart. I can't think of anything I'd want it to do differently."
   Waits "I'll set the sample aside. I want to read the full directions before I decide whether to try
   it." Then: "What if your moisturizer balls up under makeup? Now you have a reason to compare the
   two. You could ask for a labeled sample of the $38 cream and see how it wears under your usual
   foundation." Footer: "Fictional exercise. The price is illustrative." This is the filled-in example
   on the entry page and the opening of the Shelf Edit tool.
2. **"Your turn".** "Start with what you use, then look at what you might buy… One decision is
   enough." Three ruled sections, two lines each: What stays ("Which product already does its job?":
   PRODUCT I USE / WHY IT WORKS FOR ME), What goes ("What can come off my shopping list?": PURCHASE TO
   SKIP / WHY I CAN SKIP IT), What waits ("What do I need to check first?": ITEM TO REVISIT / MY
   QUESTION AND WHO TO ASK). A tinted band: BEFORE I SPEND "What would I want this product to do that
   nothing I own does now?" Footer: "'Goes' refers to shopping. Keep prescribed care decisions with
   your clinician."
3. **Routine card, "By the mirror".** DATE; "Write down your current routine in the order you follow
   it. Leave unused lines blank. Keep this page somewhere you'll see it. You can update it when
   something changes."; Morning 01 to 05 and Evening 01 to 05 as ruled lines; "One question I want to
   ask"; "After a week: Which step felt easy? Which did I tend to skip?"; "After a month: Would I make
   the same shopping decision today? Why?" Footer: "A personal record of your choices. Follow your
   clinician's instructions."

What this means for the build:

- **One decision is enough.** The tool never asks for a whole shelf before it is useful. It opens on
  the worked example, then "Your turn" with one product; adding more is optional and stays light.
  The kind / when / have-or-cart details are optional refinements, never required fields.
- The tool's sections, field labels, the "Before I spend" question and the footers use the workbook's
  wording. "Before I spend" appears wherever a shopping-list item is being decided.
- The printed Shelf Edit sheet and the printed routine card follow pages 2 and 3: headings with one
  italic accent word ("Your *turn*", "By the *mirror*", "What *stays*"), small-caps field labels, ruled
  fill-in lines, generous white space, a hairline footer with the page's one caveat. Use the site's own
  type and palette (Cormorant Garamond, Jost, the guides' paper, ink and single accent), not the PDF's
  colours or its drawn jars: if objects are drawn at all they are plain line drawings in ink.
- The day 7 and day 30 check-ins at the finish use the card's two questions ("Which step felt easy?
  Which did I tend to skip?" and "Would I make the same shopping decision today? Why?"). The pilot
  questions in the master prompt are for the owner's survey, not for the student's card.

The student starts it on the entry page or in the first lesson they open, with their own products or
the sample shelf (`docs/skin-school/sample-shelf.mjs`, fictional and labelled so). They come back to
the same shelf after the label lesson (3-1), when building a routine (3-2 and 11-3) and at the finish,
where the first draft sits beside the final one with what changed and why. No skin score anywhere.

## 11. The free set and the three ways in

- Free without enrolling: the entry page case, the Shelf Edit, lesson **3-1** (the strongest finished
  lesson), **1-2** and **2-3**. (The old free list was 8-2, 2-1, 11-1, 10-1, 9-3; the change is a
  proposal and is logged for the owner.)
- Three ways in, all into the same content: "Help me simplify my routine" (the Shelf Edit, then 3-2),
  "Help me understand labels" (3-1), "Show me the full course" (course home). No selfie, no medical
  history, no purchase.
- Modules 12 to 14 (treatments, waxing, visiting the studio) are optional chapters: they never count
  toward finishing, and 14-1 gives remote students a guide to preparing for a visit anywhere.

## 12. Pages must pass

Phone 320 px and 390 px, laptop 1440 px: no sideways scroll, tap targets 44 px, visible focus,
everything usable by keyboard, readable at 200% zoom, one `h1`, no console errors, works served
from any path (relative addresses only), prints cleanly (routine, shelf, reference cards).
Back, refresh, an empty plan, a cleared plan and a second learner on the same device all behave.
