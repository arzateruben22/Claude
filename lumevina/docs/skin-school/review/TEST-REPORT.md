# Skin School: test report

Private. Written December 14, 2026, after the lesson engine, the pages around the lessons, the two
model lessons, the figures and the offer were joined into one course. Nothing here was pushed,
published, deployed or connected to a live service, and nothing was tested with a real student.

**The short version.** The course works end to end in one browser engine. Access is not protected at
all. Nothing was tried on a real phone, a real printer, Safari, Firefox or a screen reader. Those
facts matter more than any pass count.

**Read section 0 first.** It is the review round of December 14, 2026: what two reviewers found in
lessons 3-1 and 3-2 and the pages around them, what was changed, how each change was proved, and
what is still open. Sections 1 to 7 are the earlier integration report. Where the review round
changed a fact in them, the line says so in place.

## 0. The review round (December 14, 2026)

Two reviews of the build (an editorial and design read, and an accessibility and behaviour test)
returned 29 findings: 10 marked major and 19 minor (one minor repeats a major; the last minor arrived
cut off mid-sentence and was read from its heading). All 29 were worked on and none was disputed.
Each is fixed for lessons 3-1 and 3-2 and the pages around them and proved below. Three of the fixes
need a change in each lesson's own file, so they still stand in the other 38 lessons, whose files
belong to other writers (0.4).

### 0.1 How the fixes were tested

| | |
|---|---|
| Browser | Playwright driving headless Chromium, on Linux. No other engine. |
| Server | `python3 -m http.server 8807` on this machine. |
| Sizes | 320 x 700, 390 x 844 and 1440 x 900. |
| Build | `node scripts/check-skin-school.mjs --dev`: 41 files, 0 errors, 1 warning (the fixture's, left on purpose). `node scripts/build-skin-school.mjs --dev`: 46 pages. All 40 lessons now have a file and build to a finished page, so there are **no placeholder pages in the build** (the other 38 lessons were written by other agents while this round ran, and were not reviewed here). |
| Scripts | `/tmp/claude-0/s/060392182258/scratchpad/school/fix/t/` (`fix.cjs`, `sweep.cjs`, `wait.cjs`, `gen-wait.mjs`, `printl.cjs`). Logs beside them (`fix-run.log`, `sweep-run.log`), screenshots and PDFs in `.../fix/shots/`. The folder is temporary. |
| Looked at | Fresh screenshots of lesson 3-1 and 3-2 (whole page at 1440 and 390, parts at 320), My routine at all three sizes, the entry page, the finish, the phone strip, the placeholder page and the printed lesson were opened and read by eye. |

- `fix.cjs`: one check or more per finding. **271 of 271 passed** (90 at 320, 90 at 390, 91 at 1440).
- `sweep.cjs`: all 46 pages at the three sizes. **138 of 138 page loads** had no sideways scroll, one `h1`, no console error or failed request, no source number before its punctuation, and no button or menu under 44 px tall.
- `wait.cjs`: the "not written yet" states cannot be seen in a build where every lesson exists, so a placeholder page, a course home and an entry page were generated as if only 3-1 and 3-2 were written, tested at the three sizes (17 of 18; the one miss was the test's own letter case, read and confirmed by eye: the row says "Next / The finish") and deleted again. For a few seconds this put two test folders under `skin-school/` and one in the site root; all three are gone.

### 0.2 What was found, and what was done

Major findings.

| Found | Done | Proved by |
|---|---|---|
| A check printed "Not quite" in red over "Your money, your call." Judgement was being marked like a fact. | "Yes" and "Not quite" appear only where an option is marked as getting a stated fact right (3-1's fragrance and zinc questions). 3-2's two questions carry no marks, so every reply is headed "On that answer". The label is set in ink: no red, no green. The option now reads "Buy it. I want to try it." | Chose each option and read the label and its computed colour, at three sizes. |
| Lesson 3-1 never named Evelyn in its visible text. | Every lesson opens with a byline (taught by, role, Woodland Hills, date of the draft, minutes). 3-1 quotes one sentence of hers, "I'll tell you what stays, what goes and what waits.", as a pull quote just before the three words are first used, signed "From my client notes, to a client asking about products they already own". Two pickup requests were added to 3-1's shoot list: the moment she asks the second question, and a still of her hands turning a jar at a sink for the entry page. | Byline text read in the page; the checker confirms the quote is word for word in `knowledge/client-questions/cq-routine.md`. |
| 3-2 quoted half of her answer about starting with the essentials and steered it to "stop at four". | Her sentence is quoted to its end ("then gradually introduce additional products as you're ready"), and her caveat is quoted after it ("may slow down your progress since we won't be addressing all of your skin concerns right away"), followed by "That is a plan a client and I make together." "Stop" became "pause"; "you're finished" became "the draft is finished for now"; the third takeaway says what is added later arrives with a job. The conflict is put to her as a direct question (0.5). | Page text read at three sizes; checker: every claim still matches the page word for word. |
| Every exercise was headed by the name of its component ("Case", "Label", "Sort"), and the phone bar said "Next to do: Case". | A block is headed by its own title. Only "A common mistake" and "The Shelf Edit" remain as small labels, because they are content. The two checks got titles ("Two more labels", "Two loose ends"). A check with no title prints no label. The phone strip names the next exercise by its title. | No component name is printed in any of the 40 lessons (sweep). |
| The routine card was hidden on screen on the page named for it. | The card is at the top of My routine as the same paper sheet the entry page shows, filled in live; the builder is under it, and beside it from 1100 px. A card with nothing on it is not shown, so a first visit still opens on "Nothing stays yet". Print is unchanged: the card alone on one US Letter page. | Card visible and filled at three sizes; a moved step changes the card; one-page PDF at three sizes. |
| The two ingredient lists were stacked 560 px boxes, never visible together. | Two labels in a row are one spread: side by side from 900 px (both fit one screen with every note open: 512 px of 900), stacked on a phone with a two-line strip above the question ("Niacinamide is ninth of fifteen" / "third of fifteen"). Niacinamide is set in the accent on both. Each list is a ruled panel with its lead word in small caps. The label figure was redrawn with the home jar's own list and added under FDA's table. | Measured in the browser at three sizes; figure read by eye at 1440 and 390. |
| If `js/skin-school.js` did not arrive, the no-script fallbacks stayed hidden and four pages were blank or dead. | The script tag removes the "scripts run" mark if it fails to load, and the inline script removes it if the engine has not started by the time the page is parsed. The fallback notes now say JavaScript "is not running" (true for both cases). | Request for the script aborted on My routine, the Shelf Edit, the finish and locked lesson 3-2, at three sizes: each showed its no-script page. |
| "Undo" in a status line undid the change, then dropped focus to the top of the page and said nothing. | After an undo the block's new status line says "Undone." and takes focus. | Enter on Undo in ten places (case, check, label question, sort, order, try, the Shelf Edit, the Shelf Edit inside a lesson, My routine, the finish) at three sizes: focus is on that block's status line, and the next Tab stays in the lesson. |
| The entry page pitched "Try the five-minute case" to a student who had finished every ready lesson. | With nothing left to continue, the hero offers "Continue: The finish", or "Continue: My routine" when no routine is laid out yet. | Saved state with all 33 counted lessons done, with and without a routine. |
| The sort's menus committed on the first arrow key and threw focus to another control. | After a menu change the keyboard stays on that item's own menu, and a run of arrow keys on one item is one undo step. | ArrowDown three times on one menu: still on the menu, saved value "waits". |

Minor findings.

| Found | Done |
|---|---|
| FDA table set as a default table. | Figures aligned on the decimal point, rows 33 px (were 46), the table only as wide as its content, a ruled note after Mineral Oil ("From here: 1% or less, any order") and before the three colors ("Colors: any order, any amount"). |
| Source numbers sat before the punctuation with a gap. | The builder sets the number after the full stop or comma, and a run as "1, 3, 4". All lessons. |
| 3-2: the lede contradicted the quote under it; quotes signed in the third person; the closing quote cut with no full stop. | Lede: "The first thing I ask a client comes in two halves." Both quotes signed in the first person ("From my client notes on breakouts", "From my answer to a client asking what to start with"). The builder closes an excerpt with a full stop. |
| "Up" / "Down" pills were the heaviest marks on two pages. | Underlined "Move up" / "Move down" (short "Up" / "Down" under 480 px) on 44 px targets; the end that cannot move is grey text. |
| A solid black pill pinned to the foot of the phone screen from the first paragraph. | A thin paper strip (45 px) with one text link. It stays away until the first exercise has been read past, and it no longer offers "Mark as done": when nothing is left it says "Go to the end of the lesson". |
| The sort showed no objects; doubled punctuation in its status line; two names for one order. | The workbook's three drawings sit beside their rows; the status reads "Free sample: Waits. Saved."; "one sensible order" in both places. |
| 3-1's check used a color additive as the counter-example for a peptide. | "In FDA's own example, lanolin oil is printed after fragrance at five times the amount." The shot list's matching line was corrected too. |
| Build-room language on the entry page. | "What is in the course"; no formats line; "not written yet" in place of "being rewritten" and "working titles"; "How it is taught" now walks through the label lesson; "There is no video." |
| The disclosure was signed "Evelyn Romero" before she has seen it. | The signature is removed. |
| The one photograph shows a facial beside "you do not need to live near my studio". | Caption: "Evelyn in her studio. The course happens at your own sink." On a laptop the square crop moves up, so the client is out of frame. A counter shot is requested in 3-1's shoot list. |
| The two example sheets were forced to one height; a wrapped name broke the card's ruled lines. | Each sheet takes its own height. The card's two lists share one set of rows (CSS subgrid), on the entry page, on My routine, at the finish and in print. |
| The finish printed every unchanged product twice. | An unchanged product is one line ("Unchanged  Stays. reason"); products that changed come first, in two columns. |
| The finish's scenario assumed the student knew Dana. | "Dana is the invented person whose sample shelf is in the Shelf Edit. Three months on…", with a link. |
| The placeholder told build history; the course home said "Being rewritten" on every row and gave the count twice. | "This lesson is not written yet." A chapter with nothing written says so once under its name; the count is said once. (Seen only on generated test pages: 0.1.) |
| Calendar buttons wrapped to two lines on a phone. | "Add a reminder in a week" / "in a month" (44 px, one line at 320). |
| Lined fields showed a resize grip; a filler intro line. | No grip; the field grows with its text (86 to 189 px in the test); "In your own words." is cut, and a `try` block no longer needs an intro line. |
| Each lesson ended on three filled boxes. | In 3-1 the doctor's question follows "What two lists cannot tell you" and the esthetician's follows the second case. In 3-2 the doctor's question is inside "Not a routine question" (one black box) and the esthetician's follows the first draft. Both lessons end on "What to keep". |
| A sentence typed into a case's note field in the last 450 ms before leaving the page was lost. | The case saves on `pagehide`, as the other widgets do. |

Two more faults turned up while fixing and were fixed: a class name shared by the checkbox row and the
check block had been removing the heavy rule above every check block; and a lined field showed its
last ruled line doubled a few pixels above its bottom rule.

### 0.3 The earlier suites, run again on this build

Copies of the earlier scripts were pointed at this build (`.../fix/walk/`, `.../fix/reg/`). The
originals were not edited. Every failure was read; none is a fault that was not intended.

| Suite | Result | Why the rest fail |
|---|---|---|
| Three people's walk (`walk.cjs`, my copy adapted for the label question's new place) | 80 of 83 at each size | All three expect a course with 38 unwritten lessons (the lock's free list, "Next" after 3-2, "Being rewritten" on the course home). |
| Engine: flow, more, extra, checker mutations | 50 of 50, 43 of 46, 36 of 37, 47 of 47 | Four expect "Continue" to skip placeholder lessons that now exist. One bar check was adapted in my copy for the new strip. |
| Tool pages: flow | 246 of 279 | 11 at each size: the 3 known before (survey questions, Friday wording); 3 from this round's intended changes ("There is no video yet", the count under the progress line, minutes moved from the breadcrumb to the byline); 5 from the 40 lessons. |
| Tool pages: more, card, extra | 102 of 114, 4 of 4, 12 of 12 | Reworded fallback notes ("not running" for "off") and "Being rewritten". The extra suite first caught a real fault from this round: a long unbroken name overflowed the card now that it is on screen. Fixed, then 12 of 12. |

### 0.4 What remains after this round

1. **The other 38 lessons were not edited.** The builder's changes reach them (byline, no component labels, cites after punctuation, quiet reorder controls, the strip, undo focus). Three things need each lesson's own file: 24 of them still sign a pull quote "Evelyn, …" in the third person; 38 still end on the question boxes after "What to keep" (a `{ type: "ask", who: … }` block in the body moves one to where it arises); and any check whose questions are judgement rather than fact should lose its `ok: true` marks, or it will still print "Yes" and "Not quite".
2. **The contract file is behind the code.** `CONTRACT.md` was not mine to edit. New in the checker and builder: a body block `{ type: "ask", who: "evelyn" | "clinician" }`; optional `title` on a `check`; `x` optional on a `try`; a table row `{ note: "…" }`; `mark` on a `label`; `art` on a sort item; a quote's `from` printed as written when it starts with a capital.
3. **Both model lessons sit exactly at the 950-word limit.** Adding her caveat to 3-2 and the quote, the figure and the table notes to 3-1 was paid for by trimming elsewhere (listed in my hand-over). Any further addition needs a cut.
4. **Not seen in any other engine.** The lined fields grow by themselves only where the browser supports `field-sizing`; elsewhere a small script grows them, and that path never ran here. The card's level rows need CSS subgrid; without it they fall back to two independent columns. The label spread, the strip and the print rules were seen in Chromium only.
5. **The strip is still skipped by Tab** while the end of the lesson is on screen, and now also before the first exercise. Everything it does is a control in the page.
6. **`--index` (the packaged copy) was not rebuilt or opened** after this round.
7. **The printed lessons were not re-read page by page.** 3-1 printed to 7 pages with nothing answered; the first four were looked at.
8. **The entry photograph is still a treatment photograph.** The caption and crop are a stopgap until the requested still exists.

### 0.5 Questions for Evelyn raised by the review

These are for her, in person. Nothing below has been put to her, and nothing in the course is marked approved.

1. **Start with four, or stop at four?** Your written answer to a client on a budget is to start with the essentials, then add, and that starting with less "may slow down your progress". Lesson 3-2 tells a student who is not your client that a first draft can pause at four jobs and that buying nothing today is a result. Is that what you want a student to hear, or should the lesson say more plainly that the four essentials are a starting point? (Claim 3-2.c22.)
2. **Is "What are your skin concerns and what does your current routine look like?" the first thing you ask every client**, or only a client with breakouts? It is recorded under breakouts, and 3-2 signs it that way.
3. **May the course quote "I'll tell you what stays, what goes and what waits" without the words before it** ("Send me a photo of what you're using and")? They were left out so that no student reads the lesson as an invitation to send a photo.
4. **The disclosure on the entry page** ("I sell skincare, and this course does not need you to buy it") is unsigned until you have read it. Do you want your name under it?


## 1. How it was tested

| | |
|---|---|
| Browser | Playwright 1.63 driving headless Chromium, on Linux. No other engine. |
| Server | `python3 -m http.server 8804` on this machine, serving the working copy. |
| Sizes | 320 x 700, 390 x 844 and 1440 x 900 for the walks. Nine widths (320, 360, 390, 414, 640, 720, 768, 1024, 1440) for the sweep. |
| Build | `node scripts/check-skin-school.mjs` (0 errors, 0 warnings), then `node scripts/build-skin-school.mjs --dev` (46 pages: lessons 3-1 and 3-2, 38 placeholders, the fixture, and five pages around them). *Since then all 40 lessons have a file: see 0.1.* |
| Scripts | `/tmp/claude-0/s/060392182258/scratchpad/school/integrate/t/` (`walk.cjs`, `sweep.cjs`, `figs.cjs`, `chk.mjs`, `chk2.mjs`). Screenshots and PDFs are in `.../integrate/shots/`, logs beside them. The scratch folder is temporary: copy anything worth keeping. |
| Looked at | Screenshots and printed PDFs were opened and read by eye at all three sizes, not only measured. |

"Observed" below means a script did it and the result was read. A pass means the page did what the
check describes in headless Chromium. It does not mean a person found it clear.

## 2. Observed

### 2.1 Three people take the course

`walk.cjs`, each person at 320, 390 and 1440. **303 of 303 checks passed** (101 at each size).

| Person | The path walked | First confusing or unnecessary step found | What was changed | Retest |
|---|---|---|---|---|
| (a) A busy beginner with three products | Entry page, "Help me simplify my routine", the Shelf Edit, one product of their own sorted with a reason, two more (one in a cart), reload, print the sorting sheet, My routine, print the card. | The form for a first product showed five inputs (name, have or cart, kind, when, prescribed) before any decision. Also: the header said "Continue" to someone who had not started. | Kind and when moved behind a closed "Kind, and when you use it (optional)" line (they are still editable later). The header reads "Start" until there is work. The link to lesson 3-2 on this path now says "(in the full course)" for a guest. | One saved decision with its reason after 8 actions (three clicks or taps, a name typed, Enter, a choice, a reason typed, Done). Passed at all three sizes. |
| (b) A skeptical student with a crowded shelf | Entry page, "Help me understand labels", all of lesson 3-1 (both cases, every label note, the label question, the check, one product sorted inside the lesson, Mark as done), reload, print the lesson, the full Shelf Edit with eleven more products (one prescribed), lesson 3-2 as a guest, unlock, all of 3-2, "Next", My routine, reload, print. | Three, in order. The lock on 3-2 listed two "free lessons" that are not written yet. "Next" at the foot of 3-2 led to a lesson that is still a placeholder. And My routine started blank, although the student had just typed a morning, an evening and a question in 3-2. | The lock lists only free lessons that are finished. "Next" is the next finished lesson, or My routine when none is left; a "Previous" that is unwritten says "Being rewritten". My routine shows "Your first draft, as you wrote it in the lesson" beside the builder and offers the question typed there (`carry` in `course.mjs`). Nothing is copied without a tap. | Passed at all three sizes, including the routine card alone on one US Letter page. |
| (c) A remote learner who cannot attend Friday | Entry page at the offer, unlock the preview, course home, lesson 3-1 (one case, Mark as done), 3-2 half done, Back, close the tab, come back to the entry page, Continue, Mark as done, reload, course home, the finish (the new scenario, one choice explained, the question, a day 7 calendar file), reload. | The finish, the Shelf Edit and My routine sat under forty rows of lessons, 38 of them "Being rewritten", about 6,000 px down on a phone. Also: the finish asked two extra questions that belong to the owner's pilot survey. | "Your own work" (three links) now comes before the lesson list. The survey questions are no longer shown on the student's finish (the contract, section 10); they stay in `course.mjs` for the owner. | Passed at all three sizes. The offer answers "if you miss it" in its own row, and nothing on the finish mentions a class the learner missed. |

What these walks cannot show: whether five minutes is enough for a real person. The script counts
actions; nobody was timed.

### 2.2 Every page

`sweep.cjs`. Ten pages (entry, course home, Shelf Edit, My routine, the finish, lessons 3-1 and 3-2,
two placeholders, the fixture) in three states (first visit, guest with saved work, previewer with
saved work) at nine widths. **37 of 37 checks passed.**

| Check | Result |
|---|---|
| No sideways scroll | Held on all ten pages, three states, nine widths (270 page loads). |
| Exactly one `h1` | Held everywhere. |
| No console errors, warnings, page errors or failed requests | Held everywhere over http. Over `file://` Chromium logs four font-preload notices (seen earlier; see 2.9). |
| `noindex` on every page; not in `sitemap.xml`; no `<base>` tag; no script, stylesheet or font from another site | Held. No tracked site file links to `/skin-school/`. |
| No duplicate ids; every visible field has a label | Held. |
| Reads with JavaScript off (390 px) | Entry, course home, Shelf Edit, My routine, the finish, 3-1 and 3-2 each showed the passages looked for (the offer and the case on the entry page, both ingredient lists in 3-1, the blank workbook sheets on the tool pages). |
| Readable at 200% zoom | Tested only as reflow: 720 px wide is a 1440 px laptop at 200%. Real browser zoom and text-only zoom were not tried. |
| The words on the pages | The visible text of 45 generated pages has no dash used as punctuation, no exclamation mark, no banned word, no brand outside Evelyn's shelf, no "$129", no consultation price, no pressure line, and nothing marked approved by Evelyn. |
| Motion | The stylesheet has no transition or animation outside `prefers-reduced-motion: no-preference`. Read from the file, not measured in a browser. |

### 2.3 Saving, coming back, undo, export

- **Reload.** After a reload the saved object was byte-for-byte the same and the page showed it again: the shelf and its counts (a), every answer, note and "Done" in 3-1 (b), both routine columns (b), the finish's explanation, question and scenario answers (c).
- **Back and a closed tab.** Back to 3-1 showed "Done" and the saved sentence. After the tab was closed and the entry page reopened, its one action read "Continue: A first draft of your morning and evening" and the half-written draft was still in the lesson (c).
- **Undo, clear, export, import, an empty plan, a cleared plan, a second learner on the same device.** Not rewritten here: the earlier agents' scripts cover them and were run again against this build (2.9).
- **"Saved on this device only."** Shown on the page after the first save, and in the footer of every page.

### 2.4 Keyboard and focus

On each page of the walks a script pressed Tab from the top of the page to the end, then compared the
stops with every visible control.

- Every visible link, button, field, menu and disclosure was reached (between 15 and about 60 stops a page), and every stop showed a focus indicator.
- Typed fields used to show focus only as a slightly heavier rule. They now also take a tinted line, because the rule alone was hard to see.
- Controls measured at least 44 px tall on the Shelf Edit, both lessons, the course home and the finish, at all three sizes.
- One exception, left as it is: the phone bar at the foot of a lesson hides while the end of the lesson is on screen, so Tab can pass it. Each thing it does is also a control in the page, which Tab does reach. *(Review round: the bar is now a thin strip with a text link, and it also stays away until the first exercise has been read past: 0.2.)*
- The earlier keyboard-only runs (every lesson widget, and add / sort / edit / undo / remove on the shelf) passed again (2.9).

No screen reader was used.

### 2.5 Print

Printed with Chromium's print media and saved as US Letter PDFs, which were opened and looked at.

| Sheet | Observed |
|---|---|
| Routine card (My routine) | The card alone: no header, tool, footer or first-draft panel. One page in every run (a and b at three sizes, plus four fuller cards in the earlier card test). |
| Sorting sheet (Shelf Edit) | The sheet alone, filled in, with "Before I spend" and the "Goes refers to shopping" footer. One page with three products. Not printed with a crowded shelf in this pass. |
| Lesson 3-1 | No header, bar or buttons; the title, every answer and its feedback, the student's shelf and the sources print. 11 pages with every answer open. |
| Lesson 3-2 | 9 pages. The reference card starts a new page and leaves part of the page before it empty. |

Two print rules were changed after looking at the PDFs: a long case step may now run across a page
(it used to be pushed whole to the next sheet, leaving pages half empty), and the printed column is a
little wider. No sheet of paper was printed.

### 2.6 Guest and paid access

Observed: a guest sees the opener of 3-2 and a prompt that says enrollment is not open and nothing is
charged; "Unlock the private preview (no payment)" sets `tier: "preview"` in this browser and the
lesson opens in place; after that 3-2 opens with no lock from "Next" (b and c). Free lesson 3-1, the
entry page case, the Shelf Edit and My routine are open to a guest.

**This is cosmetic.** See section 3.

### 2.7 The offer, as the page prints it

- The offer block is rendered from `offer.student` in `course.mjs`, which is the student copy in `review/OFFER.md`. `offer` and `friday` both have `status: "proposal"` and `confirmed: false`.
- It opens with "Proposed, not yet confirmed. Enrollment is not open. Every figure and term below is a proposal for a first group. Evelyn has not approved it, and it may change before anyone is asked to pay."
- Seen on the page: $99 once, up to 20 students, 12 months, the live class, "If you miss it", "If I have to move it", what is not included, questions, refunds within 14 days, what this is, after the first group.
- Not on any page: a later price ($129 is kept in `offer.standard` and marked never printed), a class date, a countdown, a seats-left line, a struck-through price, an enroll button. The only action is the unlock.
- The consultation is named twice in the whole course (under "What is not included" and beside the question at the finish), as a link to its own listing, with no price.
- The Friday agenda, the proposed time in Pacific and Eastern, the cap and the recap show on the course home only with `?review=1`. A student sees no Friday block.
- The checker now refuses a build if the offer is marked confirmed, a class date is set while it is a proposal, the later price is marked printed, a price is typed into an offer row, or a first-person offer line is missing from the approval list (15 of 15 cases in `chk.mjs`).

### 2.8 Figures, the sample shelf, the fixture

- Lessons 3-1 and 3-2 use no figure. That is deliberate (3-1 teaches the 1% rule with FDA's own table), so there was no figure reference in them to break. *(Review round: 3-1 now uses `label-anatomy`, redrawn with the home jar's own list, under the table: 0.2.)*
- All ten figure files were put through the fixture page's figure markup at 320, 390 and 1440: each parsed, none had text outside its frame, none pulled in a script, image or style, and none caused sideways scroll. A contact sheet was looked at. The smallest lettering is 9.8 px at 320 px wide and 11.9 px at 390.
- The Shelf Edit's sample shelf is `docs/skin-school/sample-shelf.mjs`: the nine products, the person and the worked decisions on the page were compared with the file. The entry page shows lesson 3-1's own first case and the owner's worked example beside the sample routine card, both labelled as fictional.
- The fixture lesson still passes the checker (one warning, left on purpose: it exercises the stock feedback line) and the engine's tests.

### 2.9 The earlier agents' tests, run again on this build

| Suite | Result | Note |
|---|---|---|
| Engine: flow, more, extra | 50 of 50, 46 of 46, 37 of 37 | One selector changed in my copy: the "one sentence" field is now a two-line text area. |
| Engine: checker mutations | 47 of 47 | |
| Tool pages: flow (three sizes) | 270 of 279 | The nine that fail are three checks at three sizes, each for a change made on purpose: the survey questions left the check-ins (two checks) and the Friday agenda was reworded (one check). Three steps changed in my copy for the lighter add form and the single row of file actions. |
| Tool pages: more (keyboard, no script, the lesson block) | 114 of 114 | One step changed in my copy: the Tab order of the add form. |
| Tool pages: card (one Letter page at four loads), extra (twelve typed products, seven widths with long names) | 4 of 4, 12 of 12 | |
| Tool pages: the packaged copy over `file://` | 8 of 8 | Run on an `--index` build made before the last two small changes (the example sheets' height, the placeholder page's links). Not repeated after them. |

The originals of those scripts were not edited. My adapted copies are in `.../integrate/reg/`.

### 2.10 Booking and the shop

`git status` shows no tracked file modified: `index.html`, `sitemap.xml`, `school.html`, `shop/`,
`journal/`, every existing script and stylesheet are as they were. `node scripts/check-product-pages.mjs`
reports all 65 live products have their page. The home page, the shop and booking were **not opened
in a browser** in this pass, because they call live services. "Unchanged" here means the files are
unchanged, not that their behaviour was watched.

### 2.11 Captions, transcripts, video

There is no video and no audio in the course, so there were no captions, transcripts, chapters or
playback controls to test. Every lesson is complete as text, drawings and exercises.

## 3. What is cosmetic: access

- Every lesson's full text is in its static HTML file. The lock hides it with a style rule. Viewing the source, turning JavaScript off, or setting one value by hand shows everything.
- "Unlock the private preview (no payment)" changes `localStorage` in one browser. There are no accounts, no payment, no record of who enrolled, and no expiry. "12 months of access" cannot be honoured today.
- Student work lives in one browser on one device. Clearing site data loses it. It does not follow the student to another device unless they export a file and import it there.
- The pages are `noindex` and are not linked from the site, and that is all that keeps the draft private. If this folder were pushed to the live branch, anyone with the address could read all of it.
- Real paid access needs server work that does not exist (see `review/OFFER.md`, "What the site cannot do yet"). Nothing in this build should be described as protected.

## 4. Device-only: not observed, and it can differ

Everything above ran in headless Chromium on Linux. None of the following was seen:

- **Safari on iPhone and iPad.** Safari can delete a site's stored data after seven days without a visit. A student who returns for the day 30 check-in may find an empty course. This is the most serious open risk for "come back later" and it cannot be tested here.
- **Private or incognito windows**, where storage ends with the window. The page says when it cannot save at all (tested earlier with storage disabled), but a private window saves and then forgets.
- **Touch.** Taps were simulated. Real fingers, the on-screen keyboard covering a field or the phone bar, the notch and home-bar insets, and the native menus for the "Who can answer it" and sort choices were not seen.
- **Firefox and Safari rendering.** The two-line text areas grow with their text only in Chromium (`field-sizing`); elsewhere they stay two lines and scroll. Printed lessons open every disclosure only in Chromium; other browsers may print them closed.
- **Paper.** Margins, the tinted "Before I spend" band, and whether background colours print depend on the printer and the browser's "background graphics" setting. A4 was not tried.
- **Screen readers** (VoiceOver, TalkBack, NVDA). Labels, roles and keyboard order were checked; nothing was listened to.
- **Calendar files.** The `.ics` file is valid by its text. It was not opened in Apple Calendar, Google Calendar or Outlook.
- **Slow or broken connections.** Fonts are local and there is one script. *Corrected in the review round:* this line used to say a failed script leaves the readable no-script page. It did not: the fallbacks stayed hidden and four pages were blank or dead. It does now (0.2), and that was observed with the script's request aborted. A script that arrives late on a throttled line was not tested.
- **The link to the consultation** goes to the home page's services section. It was not clicked, because the home page calls live services. Whether the section opens on the consultations group is unverified.

## 5. Proposed tests (not run)

1. Five real people, three of them on their own phones, each given one of the three paths and timed to their first saved decision. Ask what they expected "Goes" to mean before reading the definition.
2. iPhone Safari and Android Chrome: the whole of path (b) by hand, including printing or saving the routine card as a PDF from the share sheet.
3. Safari's seven-day rule: do the Shelf Edit, leave the device for eight days, come back.
4. VoiceOver and NVDA on lesson 3-1: the label notes, the case's "Change my answer", the sort in 3-2.
5. Real zoom: 200% browser zoom and 200% text-only zoom on 3-1 and the Shelf Edit.
6. Print on paper: the routine card, the sorting sheet with a crowded shelf, lesson 3-1, in US Letter and A4, from Chrome, Safari and Firefox.
7. Firefox and Safari desktop: the two walks that use the most widgets, (b) and (c).
8. An export made on one device imported on another with a different browser.
9. Evelyn reading each lesson aloud. The checker cannot hear whether a line sounds like her.
10. The home page link: open the consultation link on the real site and see where it lands.
11. When paid access exists: a guest cannot fetch a paid lesson's text by any address; a refund removes access; access ends on its date.

No learner feedback is quoted or simulated anywhere in this report, because there is none.

## 6. Known defects and limits left in this build

1. **Two of forty lessons were written when this section was drafted.** *All 40 now have a file and build (0.1). Only 3-1 and 3-2 have been through the review round; the other 38 were not read for this report.*
2. **Access is cosmetic** (section 3), and the offer's 12 months, enrollment, refunds and the class do not exist as working things.
3. **Nothing first-person has been approved by Evelyn.** 15 lines on the pages around the lessons (including the whole offer block and the line beside the finish's question), 18 in lesson 3-1 and 29 in lesson 3-2 are scripts waiting for her. Claims still pending: 2 sources and 5 of hers in 3-1, 10 of hers in 3-2, and two sources in the finish's scenario. *(Counts as of the review round.)*
4. **"Continue" always means a lesson.** A student who has only used the Shelf Edit comes back to "Continue: Would you buy the second jar?" on the entry page. Their shelf and routine are one tap away under "My routine" and "Your own work", but the entry page does not offer them first.
5. **The sample shelf's first draft is not used.** `sample-shelf.mjs` carries "Dana's" earlier, less sure sort (`firstDraft`), and no page shows it. A student who picks the sample shelf makes their own first draft.
6. **The phone strip is skipped by Tab** while the end of a lesson is on screen, and before the first exercise (2.4, 0.4). Its actions are in the page.
7. **A printed lesson is long** (11 and 9 pages) and 3-2's reference card leaves a part-empty page. The sorting sheet and routine card use about two thirds of a Letter page when lightly filled.
8. **Figure lettering is small on the smallest phone** (9.8 px at 320 px wide). *Lesson 3-1 now uses one.*
9. **Undo is one step**, and it is the last change anywhere in the course, not per page.
10. **"Start" in the header is set by the script.** With JavaScript off it reads "Continue" and goes to the course home.
11. **The routine card does not mark a prescribed step.** On screen the step carries "Its place is wherever its own directions and your prescriber say"; on paper only the card's footer ("Follow your clinician's instructions") covers it.
12. **The first-draft panel on My routine is read-only.** It does not match typed lines to shelf products; the student still ticks morning and evening by hand.
13. **The checker reads lessons and the course file, not the generated pages.** The scan of visible words in 2.2 is a test script, not part of the build.
14. **`robots.txt` allows the folder.** The pages rely on `noindex`. That is the right pairing if they are ever reachable, but it is a decision for the owner, and the file was not touched.

## 7. What changed in this pass

For whoever works on this next. Lessons 3-1 and 3-2, the sample shelf and the figures were not edited.

- `docs/skin-school/course.mjs`: `offer` and `friday` hold the December 14 decision; `offer.student` is the copy the entry page prints; `carry.routine` names the 3-2 exercise My routine reads; eight more lines in `copy.approve`; `copy.finish.questionHelp`; `copy.gate.freeOne`; `copy.lesson.waiting` and `nextReady`.
- `scripts/build-skin-school.mjs`: the offer rows; the consultation line at the finish; "Next" and "Previous" at the foot of a lesson; the lock's free list; "Your own work" above the lessons; the Friday proposal's extra fields for review mode; survey questions no longer sent to the finish.
- `js/skin-school.js`: the lighter add form; one row of file actions a page; "Start" for a first visit; the first draft and its question on My routine; two-line fields for sentences; "(in the full course)" on a locked lesson link.
- `css/skin-school.css`: appended sections only, each headed "integration".
- `scripts/check-skin-school.mjs`: course checks for the offer, the class, `carry` and the finish's scenario; a price is not flagged when its own sentence says it is invented, or in the `approve` list.

## 8. What changed in the review round

For whoever works on this next. Only these files were edited.

- `scripts/build-skin-school.mjs`: the byline in every lesson header (minutes moved there from the breadcrumb); titles in place of component labels; cites after punctuation; the quote's signature and closing full stop; tables of figures and note rows; the label spread, `mark`, the rank strip; `art` on sort items; `try` without an intro; the `{ type: "ask" }` placement and the joined callout; tables no longer take a figure number; the engine's `onerror` and the parsed-page check; the routine page with the card first; shared row count on the card; one "not written yet" line per chapter; the disclosure's signature removed.
- `scripts/check-skin-school.mjs`: accepts and checks the new fields above. No limit was changed.
- `js/skin-school.js`: undo focus; the label question drawn under a pair; sort menu focus, wording and drawings; quiet reorder controls; the strip; the case's `pagehide` save; the card on screen; one line for an unchanged product; shorter calendar buttons; the count said once; the entry hero when nothing is left; a grow fallback for lined fields.
- `css/skin-school.css`: verdict labels in ink; no resize grip; the strip; one appended block headed "review fixes, December 14, 2026" (labels, the spread, the table, the sort drawings, the card on screen, subgrid rows, the finish's single line, the laptop crop of the entry photograph). The checkbox-row rule that was removing the rule above check blocks is now scoped to the checkbox row.
- `docs/skin-school/course.mjs`: entry copy, placeholder and state wording, the photograph's caption, the finish scenario's opening, the quote signature, byline words, fallback notes.
- `docs/skin-school/lessons/3-1.mjs`, `3-2.mjs`: as in 0.2, with their claims and approval lists brought into line.
- `docs/skin-school/figures/label-anatomy.svg`: redrawn with the home jar's list. `figures/README.md` still describes the old drawing.
- `docs/skin-school/sample-shelf.mjs`: not changed.
