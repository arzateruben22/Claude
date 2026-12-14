BASIS: source read only; nothing edited, built or rendered. Two images viewed (img/school/1-1.jpg, video/hero.jpg). Contrast figures are calculated. Paths are under /home/user/claude/lumevina.

1. TOKENS

Site, css/styles.css
- Colour (:root 27-78): ground --linen #F6F4EF (38); surface --porcelain #FBFAF7 (40); text --ink #171717 (47), --ink-60 #403D39, --ink-35 #6B625A; hairline --khaki #D8D4CD; --sage #4E6A45, --danger #A4432F (57-58). The accent is black (--mauve #171717). color-scheme: light (28): no dark mode exists.
- Fonts (69-70): "Cormorant Garamond", "Cormorant", Georgia, "Times New Roman", serif; "Jost", -apple-system, BlinkMacSystemFont, system-ui, sans-serif.
- Type: body Jost 400, 1.0625rem/1.55, -0.011em (89); .display Cormorant 500, clamp(2.3rem, 5.2vw, 4rem)/1.04 (151).
- Spacing (71-77): .5, 1, 1.5, 2.5, 4, 7rem; --container 72rem.
- Radii, most used first: 999px, 12px, 14px, 18px, 16px, 22px. Shadows: 0 2px 14px rgba(64,61,57,.05) cards; 0 24px 70px rgba(64,61,57,.22) overlays.
- .btn Jost 1rem/500, .8rem 1.45rem, 999px (190); .btn-solid black (206); .btn-ghost 1px ink outline (225). Focus 2px, offset 3px (143).
- Breakpoints 900 (nav collapses, 4591-4605), 760, 700, 600px.

Guides, css/journal.css, all scoped to .jr-main (24-49)
- Paper #FBFAF7, tint #F2EFE9, ink #171717 / #403D39 / #6B625A, rule #D8D4CD, accent #245A6B, accent tint #E3ECED (25-32).
- --jr-serif "Newsreader", "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif (33); display and sans are the site's (34-35). Newsreader is variable (200-800), self-hosted (12-21).
- Measure 28em; gutter 1.375rem, 2rem from 44em; wide track 70rem (36-42, 301).
- Scale: body 1.125rem/1.6, 1.25rem at 60em (46, 326); h1 clamp(2.7rem, 12.6vw, 3.3rem)/0.97, 5rem at 60em (73-77, 337-339); dek 1.2rem/1.42; lede 1.25rem/1.5; h2 Cormorant 600 1.85rem/1.08, then 2.3rem (132, 354); pull quote 1.95rem, then 3rem; labels Jost .7rem/500/.16em caps (64-65); captions Jost .72rem (97).
- Radius 0 except one 999px button (213). No shadows. Rules: 1px #D8D4CD, 1px ink, 2px ink, 3px accent.
- Breakpoints 44em, 60em only (300, 325). Motion: two 160ms colour transitions inside prefers-reduced-motion: no-preference (294-297).

fonts/: cormorant-garamond-latin 400, 400 italic, 500, 500 italic, 600; jost-latin 300, 400, 500; newsreader-latin-wght normal, italic; inter-var.woff2.

2. WHAT MAKES THE GUIDES LOOK EDITORIAL
- One named-line grid, full > wide > text (40-42, 57-59): text holds about 66 characters; opener and photos step out; on a phone figures run edge to edge (103, 157).
- A headline in two voices: roman hook, italic plain line, sized by length via data-len (72-82; scripts/build-product-pages.mjs:232-235).
- The opener: caps breadcrumb ending in an accent kicker, headline, standfirst, dated byline over a hairline (85-93; build 265-268), a 5:4 photo; at 60em a spread (327-335). Then a three-line accent drop cap (107-114).
- "The short answer": tint ground, 3px accent top rule, italic head, hairline rows, signed (117-125).
- Hierarchy by rule and weight, never by box: callouts go open, tinted, solid ink (166-181); table under a 2px ink rule (184-190); questions as ruled details (222-230); pull quote under a 2.75rem accent bar (161-163).
- Proofs of care: square end mark (154), 1px accent underlines (145-149), typographer's quotes at build (226-228), credited photos with width, height and srcset (239-248).

3. WHERE THE SCHOOL DEPARTS (docs/school/style.css unless noted)
- Typeface: Inter, inlined as base64 (1-2, 14; build.py:34), making school.html 346 KB; headings 700 at -0.035em (17).
- Palette: retired browns (#4A342A, #7D5A44, #B2967D on #F5F1EA; 4-8), no accent. Dark-theme leftovers: theme-color #000000 (page.html:8), #22191d, #333336, #2c2226 (186, 69, 340).
- Own chrome: a blurred .topbar (52) replaces the site header and footer.
- Template tells: gradient headline text (22), a gradient button with a coloured glow (44); white 22-28px cards for everything (115, 174, 297, 504); three pricing cards, one highlighted (297-298); check-in-circle bullets (254, 307); pill tags (197, 382, 492); giant numerals (103, 301, 370); scroll reveal on every block (521); petals (205), a shaking wrong answer (290), blurred locked content (484); lessons in a modal (433) with no address; "Demo: unlock everything" buttons (page.html:191).
- Figures: 1600x900 JPEGs on black with pink gradient Inter type, text baked in (visuals/build-visuals.mjs:24-35); captions hidden on a laptop (265). Baked copy breaks house rules (build-visuals.mjs:132: "Purging is common; don't stop", "Real results start to show").
- Gaps: one breakpoint (860px, 525); reduced motion leaves .reveal, hover transforms and the autoplaying hero clip (588-593); dark text on #7D5A44 chips is about 3:1 (382, 419, 493); print covers only the certificate (594-598).

4. THE BRIEF
Direction: a bound course reader Evelyn wrote. The guides' paper, ink and single accent, plus workbook furniture: numbered parts, ruled forms, figure numbers. Cormorant displays, Newsreader is read, Jost labels and numbers. No new colours; --sage and --danger only for right and wrong, always with a word. Never: gradient text, card grids, badges, counters, countdowns, rings, streaks, confetti, carousels, autoplay.

(a) Sales page, /skin-school/, in the site frame
- Phone: one column. Guide opener (kicker, two-voice headline, standfirst, "Taught by Evelyn Romero") over a full-bleed 5:4 photograph of Evelyn or her room; her signed letter; the syllabus as a ruled contents list (numeral, title, italic line, lessons, time); one whole sample lesson, linked, not blurred; inclusions as a ruled table; the price as a ruled statement with one solid button; questions.
- Laptop: opener spread; syllabus in two ruled columns.
- Tiers, if any: one comparison table, three columns at most, no "most popular" ribbon.

(b) Course home, /skin-school/course/
- Phone: masthead (name, place in the course in words), one "Continue" row, then contents by part: each lesson a ruled row with number, title, minutes and its state as a word; then workbook, class dates, "Ask Evelyn".
- Laptop: contents in the text column; progress and the next class as a sticky margin note.
- Progress: a 2px rule with an accent fill plus the count in words (role="progressbar", aria-valuetext).

(c) Lesson page, one address per lesson
- Order: guide opener; lede with drop cap; "In this lesson" box; body at 28em with figures; demonstration; "Try it"; "Check yourself"; recap; previous and next as ruled links.
- Figures: redrawn as inline SVG in paper, ink and accent, Jost labels, numbered, captions always visible; edge to edge on a phone, wide track (50rem) on a laptop.
- Demonstration: numbered steps, each with a photograph or short clip (controls, captions, poster) and the step in words.
- Exercise: ruled form fields, labels above, 16px or larger, printable.
- Check: fieldset, legend and radio inputs in 44px ruled rows; three to five questions; each answer explained in a sentence through aria-live="polite".
- Phone: one sticky "Next lesson" bar that clears the chat button.

(d) Workbook and routine plan, /skin-school/workbook/
- Screen: morning and night as two ruled columns (stacked on a phone), numbered steps, a lined "what I noticed" area, a four-week tick grid in hairlines.
- Print: a new @media print (css/ has none): US Letter, 18mm margins; site chrome and buttons hidden; black on white, Newsreader 11pt; break-inside: avoid on steps; a footer with the studio and the dermatologist note.

Accessibility: AA contrast (accent on paper about 7:1, #6B625A about 5.7:1); 2px focus ring; skip link; 44px targets; no state by colour alone; readable at 200% zoom.
Reduced motion: still by default; every transition inside prefers-reduced-motion: no-preference; no scroll reveals.
Phone rules: CLAUDE.md (27 lines) has no phone layout rules. The conventions live in the code: 1.375rem gutter (journal.css:36); tables scroll in their own frame (184); html.in-app padding (50; styles.css:6869-6874); safe-area insets; 2.75rem tap height (213); sticky bars clear .ask-fab (product-page.css:155); no outside scripts or fonts (product-page.css:75-77). Its content rules bind every line: Evelyn's answers in knowledge/, no results promises, never "normal", no other brands, Woodland Hills, medical to a dermatologist.

5. REUSE
- journal.css unchanged, inside .jr-main: the opener (.jr-open--photo, .jr-crumbs, .jr-h, .jr-dek, .jr-by, .jr-lead), .jr-fig, .jr-lede, .jr-short, .jr-body, .jr-pull, .jr-callout (tip, ask, doctor), .jr-table-wrap, .jr-shelf, .jr-q, .jr-end/.jr-note, .jr-more-list (syllabus, previous and next), .jr-ix-intro/.jr-ix-sig (the letter). New blocks must be direct children of .jr-body to inherit its spacing (129).
- styles.css: .btn-solid, .btn-ghost, the site nav and footer, .ask-fab.
- New sheet: css/school.css, prefix sk-, scoped .jr-main.sk-main so it inherits --jr-*; it adds only .sk-toc, .sk-progress, .sk-step, .sk-try, .sk-check, .sk-price, .sk-plan and print. No @font-face, no Inter, radius 0 except pill buttons, no box-shadow.
- Loading: through the site frame. In scripts/build-product-pages.mjs, frameHead's sheet choice (76-78) needs a school case emitting the Newsreader preload, css/journal.css, then css/school.css?v=<date>; add school and lesson page functions beside articlePage (277) and journalPage (336), written near 406-409 and added to the sitemap (412). Lesson data should follow the journal-articles.mjs contract (13-27) so tx(), photo() and byline() apply. docs/school/build.py, style.css and build-visuals.mjs then retire.