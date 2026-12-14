# Skin School figures

Private working copy. Ten drawings for the lesson pages, kept as plain inline SVG.
Nothing in this folder has been reviewed or approved by Evelyn. Every "Evelyn must check" line below is open.

Last checked: December 14, 2026.

## How a lesson uses one

A lesson asks for a figure with a body block (contract, sections 6 and 7):

```js
{ type: "fig", name: "label-anatomy", cap: "…", alt: "…" }
```

`scripts/build-skin-school.mjs` reads `docs/skin-school/figures/<name>.svg`, strips comments and scripts, adds
`aria-hidden="true"` to the `<svg>` and sets it inside `<div class="sk-fig-art" role="img" aria-label="<alt>">`.
The numbered caption is written by the page, outside the drawing. So:

- the `alt` in the lesson is what a screen reader hears; the `<title>` and `<desc>` inside each file are for the file on its own;
- a caption and an alt are suggested for each figure below. They are proposals for the lesson writer, not approved copy;
- the contract says to use a figure only where a camera could not show the thing, and the checker warns above two per lesson.

## Conventions every file keeps

- `viewBox="0 0 720 H"`, no width or height on the root, so the page scales it. On a phone a figure runs edge to edge
  (320 px wide: one unit is 0.44 px); from a tablet up the page caps it at 50rem (800 px: one unit is 1.11 px).
- Colours are the guides' own, as literal hex: paper `#FBFAF7`, tint `#F2EFE9`, ink `#171717`, ink-2 `#403D39`,
  ink-3 `#6B625A`, rule `#D8D4CD`, accent `#245A6B`, accent tint `#E3ECED`. The accent marks one thing per figure.
- Live `<text>` in `Jost, system-ui, sans-serif`, never smaller than 22 units (9.8 px at 320 px wide, 11.9 px at 390 px),
  sentence case. Stroke widths 1, 1.25 or 1.5. No gradients, shadows, filters, rounded cards, images, `<style>`,
  scripts or outside references. The thick bar under "Drug Facts" and the gray stand-in bars are filled rectangles.
- Every `id` starts with `fig-<name>-`, so two figures on one page cannot collide (three files use a `clipPath`).
- The files are meant to be edited by hand. The words are ordinary `<text>` elements; change them in place and
  keep the sizes. They were first drawn with small throwaway scripts (seeded, so the cells and fibers are not random
  on each build); those scripts are not part of the project.
- A fictional label, sheet, face or shelf says "Fictional" inside the drawing, as the contract requires.

## The ten

| File | Lesson | Height | What it shows |
|---|---|---|---|
| `skin-layers.svg` | 1-1 | 616 | A section through skin: epidermis, dermis, subcutaneous layer, the outermost layer marked. |
| `barrier-wall.svg` | 1-3 | 528 | The outermost layer as cells and the lipids between them, intact beside disrupted. |
| `observation-log.svg` | 1-2 | 456 | One fictional face on two mornings, one hour after washing; the skin type line left blank. |
| `label-anatomy.svg` | 3-1 | 480 | A fictional ingredient list with the unknown 1% line drawn in two possible places. |
| `drug-facts.svg` | 2-3 | 746 | A fictional sunscreen Drug Facts panel, with protection and directions marked. |
| `exfoliant-families.svg` | 4-1 | 634 | Names on labels gathered into five families; the strength column empty. |
| `retinoid-family.svg` | 5-2 | 606 | A cosmetic label beside a prescription sheet, and who answers a use question for each. |
| `who-answers.svg` | 11-3, 12-3 | 642 | A ladder: the label, the maker, an esthetician, a pharmacist or doctor, 911. |
| `hair-length.svg` | 13-1 | 398 | A grain of rice and a quarter-inch hair on an enlarged ruler, to one scale. |
| `timeline-90.svg` | 8-x | 426 | Ninety day marks with Evelyn's sentence, and "varies" drawn into day 90. |

Source numbers in square brackets refer to the list under "Sources" at the end. "Opened" means the page text was
fetched with curl and read here. "Read through a fetch tool" means a fetch tool opened the page and returned
passages chosen by a small model: the passages are quoted below, but nobody on this project has compared them with
the page by eye. Treat those as `pending-source` until someone does.

### 1. skin-layers (lesson 1-1)

- Shows: a block of skin cut through. A thin outer layer (epidermis) with flat cells at the top, rounder ones
  below and upright ones along a wavy base; a thicker dermis with fiber bundles, a hair follicle, an oil gland joined
  to it and a small vessel; and a subcutaneous layer drawn as lobes of fat. The outermost band of the epidermis is
  the one thing in the accent colour.
- Words in the drawing: Outermost layer / what you put on acts here first. Epidermis / the outer layer. Dermis /
  fibers, glands, vessels. Subcutaneous layer / mostly fat. Hair. Oil gland. Hair follicle. Not to scale.
- Facts and where they come from:
  - Three layers, outside to inside: "The organization of the skin consists of three major layers: hypodermis,
    dermis, and epidermis." [12, read through a fetch tool]. Another reader's notes record the same from a StatPearls
    summary (`docs/skin-school/research/verified-facts-a.md`, A9.1); I could not open StatPearls myself.
  - The dermis holds fibers, glands and vessels: "an integrated system of fibrous and connective tissues composed of
    collagenous and elastin fibres", "accommodating epidermally derived appendages (hair follicles, nails, sebaceous
    glands, and sweat glands)", "sensory nerve endings, lymphatic vessels, and blood capillaries" [12].
  - The subcutaneous layer is mostly fat: "Hypodermis, also called the subcutaneous layer, is the innermost layer of
    the skin and consists of fat cells" [12].
  - The outermost layer: the stratum corneum is the outermost layer of the epidermis (verified-facts-a.md, A9.4 and
    A9.6, from StatPearls summaries read by another reader).
  - "What you put on acts here first" is plain logic (it is the layer a product touches) and is also how the FDA
    describes sunscreen: "the protective action of sunscreen products takes place on the surface of the skin" [4,
    opened]. The word "first" is the hedge: the drawing does not say nothing goes further.
- Drawn from general anatomy, not from a quoted sentence: that an oil gland opens into a hair follicle, the wavy
  join between epidermis and dermis, the shapes of the cells, the fat lobes, where the vessel runs. A reviewer who
  knows histology should look once. No sweat gland is drawn (it could not be labelled without crossing lines).
- Evelyn must check: that she is happy with the plain names (Oil gland for sebaceous gland; Subcutaneous layer) and
  with the new line "what you put on acts here first", which is not hers. Nothing in `knowledge/` covers skin
  anatomy (knowledge.md, section 3: "Skin basics, type: [NONE]").
- Suggested caption: A section through skin, drawn for teaching and not to scale. The outermost layer of the
  epidermis is the part you can touch, and the part anything you put on meets first.
- Suggested alt: A drawn section through skin in three layers. At the top is the thin epidermis, with its outermost
  layer marked as where what you put on acts first. Below it is the thicker dermis, holding a hair follicle, an oil
  gland and a small vessel. At the bottom is the subcutaneous layer, which is mostly fat.

### 2. barrier-wall (lesson 1-3)

- Shows: two sections of the outermost layer, surface at the top. Left, flat cells stacked like bricks with lipid
  (accent tint) in every seam, and three arrows of water turning back under it. Right, the same wall with the lipid
  gone along two winding paths and at the top, the top cells lifting, and water climbing through the open seams.
- Words in the drawing: Intact. Disrupted. Surface. Less water escapes. More water escapes. Skin cell. Lipids
  between the cells.
- Facts and where they come from:
  - Bricks and mortar: "The corneocytes represent the bricks and the intercellular lamellar lipid membrane represents
    the mortar." "The intercellular lamellar lipid membrane is primarily composed of ceramides, cholesterol, and fatty
    acids." [13, read through a fetch tool]. Same model in verified-facts-a.md, A9.4 and A9.5.
  - The intact layer holds water: "Water homeostasis is primarily the function of the stratum corneum that impedes
    transepidermal water loss" [15, read through a fetch tool].
  - More water leaves a disrupted one: "continued increased TEWL leading to incomplete desquamation, loss of skin
    elasticity" [13]; "Examples of relatively abrupt and/or repetitive exposures that can increase TEWL and promote
    skin desiccation" [14, read through a fetch tool].
- Deliberately left out: any arrow showing irritants getting in more easily on the disrupted side. The sources I
  could open did not say it in a sentence I could quote, so the drawing tells the water story only. Also left out:
  anything about how long repair takes, what repairs it, and any way to judge one's own barrier.
- Simplifications: real cells are far flatter and the layers far more numerous; the winding path is the textbook
  picture of the route between cells, drawn wide open for clarity. One review argues the brick wall image is too
  rigid (PubMed 35337733, title seen in a search result only, not opened).
- Evelyn must check: the two words Intact and Disrupted against her own "compromised" and "impaired skin barrier"
  (`knowledge/concerns/breakouts-and-acne.md`, lines 117 and 134), and that the lesson around it says nothing about a
  reset clock.
- Suggested caption: The outermost layer, drawn as a wall: flat cells for bricks, lipids in the seams. Where the
  lipids are missing, more water finds a way out. This is a teaching picture. Nobody can inspect their own skin this way.
- Suggested alt: Two drawn sections of the outermost layer of skin. On the left, flat cells are stacked like bricks
  with lipids filling every seam, and water turns back beneath them. On the right, lipids are missing along two
  winding paths and at the top, the top cells are lifting, and water climbs through the gaps and out.

### 3. observation-log (lesson 1-2)

- Shows: two plain cards for one fictional face, each a small face chart of the kind a treatment room keeps. Monday:
  hatching on the forehead and nose, labelled Shine; the cheek labelled Comfortable. Thursday: the forehead labelled
  No shine; dotted patches on both cheeks labelled Felt tight. On both cards the Skin type line is an empty dotted rule.
- Words in the drawing: Monday. Thursday. One hour after washing. Shine. Comfortable. No shine. Felt tight. Skin
  type. Fictional example. The skin type line is left blank on purpose.
- Facts: none. It is a made-up example of two honest observations that differ. It names no skin type and offers no cause.
- Evelyn must check: whether "one hour after washing" is how she would have a student look (the old lesson said only
  "Do the bare-face test and note what you see"; her own way of reading skin type is unanswered, knowledge.md gap 2),
  and whether Shine, Felt tight and Comfortable are words she would use. The hour is this drawing's, not hers.
- Suggested caption: One fictional face, two mornings, each looked at one hour after washing. The observations
  differ, so the line for skin type stays blank.
- Suggested alt: Two observation cards for the same fictional face. On Monday the chart marks shine on the forehead
  and nose and comfortable cheeks. On Thursday it marks no shine and cheeks that felt tight. The skin type line on
  both cards is blank.

### 4. label-anatomy (lesson 3-1; lesson 3-1 currently uses FDA's own table instead, and the fixture page uses this)

- Shows: the back of a fictional jar, the ingredient list set as a run of names. A bracket beside the first three
  lines: Above 1%, most to least. Two dashed accent lines one row apart, each asking where the 1% line is. Between
  them the label is striped; below the lower one it is shaded: At or below 1%, any order. Fragrance (Parfum) sits in
  the shaded part in the accent colour, with a note under the label.
- Words in the drawing: Ingredients, then fourteen INCI names. Above 1%: most to least. 1% line here? Or here? At or
  below 1%: any order. Fragrance follows the same rule as the rest. It marks nothing. Fictional label.
- Facts and where they come from (all opened):
  - "The ingredients must be listed in descending order of predominance." [1]
  - "Ingredients present at a concentration not exceeding 1% may be listed in any order after the listing of the
    ingredients present at more than 1% in descending order of predominance. [§ 701.3(f)(2)]" [1]
  - Fragrance follows the same rule: "Fragrance and flavor compounds may be declared in descending order of
    predominance as 'fragrance' and 'flavor.'" In FDA's own pressed powder example, Fragrance (0.1) is listed among
    the ingredients at 1% or less, ahead of Lanolin Oil (0.5) [1]. Nothing on the page makes fragrance a marker.
  - That the label does not show the line: the guide says the concentrations "need not be declared by regulation" [1].
- Simplifications: color additives ("may be listed in any order after the listing of the ingredients which are not
  color additives") and drug active ingredients (declared first) have their own rules [1]. The fictional list has
  neither, and the lesson should say so if it matters.
- What is made up: the list itself and where the two dashed lines sit. They are two of many possible places; the
  drawing must never be read as "the line is usually after the sixth name".
- Evelyn must check: nothing here is hers. She should confirm she wants to teach the limit this way.
- Suggested caption: A fictional ingredient list. Above 1%, names run from most to least. At or below 1% they may come
  in any order, and the label does not show where that part begins. Fragrance follows the same rule and marks nothing.
- Suggested alt: A fictional ingredient list on the back of a jar. A bracket marks the first names as above one
  percent, listed from most to least. The lower names are shaded as at or below one percent, in any order. Two dashed
  lines ask where the one percent line falls. Fragrance sits in the list with a note that it marks nothing.

### 5. drug-facts (lesson 2-3)

- Shows: a fictional US sunscreen Drug Facts panel, top to bottom: the title over a heavy bar; Active ingredient and
  Purpose; Uses; Warnings; Directions; Inactive ingredients. The active ingredient band and the directions band are
  tinted and bracketed in the accent colour. Gray bars stand in for text that is not spelled out.
- Words in the drawing: Drug Facts. Active ingredient / Purpose / Zinc oxide 12% / Sunscreen. Uses / helps prevent
  sunburn. Warnings / Stop use and ask a doctor if rash occurs. Directions / apply liberally 15 minutes before sun
  exposure / reapply at least every 2 hours. Inactive ingredients. Notes: What protects, and how much. What it is for.
  When not to use it, when to stop. How to use it: how much, when, how often. Everything else in the formula. SPF and
  "Broad Spectrum" are printed on the front. Fictional label. Gray bars stand in for the rest of the text.
- Facts and where they come from (all opened):
  - The parts and what each is for: "Active Ingredient(s). The substance(s) in the product that cause the intended
    therapeutic effect. This also states the amount of substance(s) for each dosage unit." "Use(s). Symptoms or
    diseases the product will treat or prevent." "Warning(s). When not to use the product; ... when to stop taking the
    product and when to contact a doctor". "Directions. Dosage instructions-- how much to take, how to take, how
    often, and how long to take the drug." Labels have "information listed in the same order" [3].
  - "In the case of sunscreen, active ingredients are the ones that are protecting your skin from the sun's harmful
    ultraviolet (UV) rays. Inactive ingredients are all other ingredients that are not active ingredients" [4].
  - The sentences on the panel are FDA's required wording for sunscreens: "helps prevent sunburn"; "Stop use and ask
    a doctor if rash occurs"; "apply [choose: liberally or generously] ... 15 minutes before sun exposure"; "reapply
    at least every 2 hours" (for a product that is not water resistant) [5].
  - On the front: the principal display panel carries "Broad Spectrum SPF [value]" for products that pass the test [5].
- Not verified (pending-source):
  - The printed order of the parts. I drew the order I know from 21 CFR 201.66(c) and from real packages; the
    regulation itself was not opened (FDA's CFR page now only points to eCFR). Real panels also carry "Other
    information" and often "Questions or comments?", which are not drawn. Check the drawing against a sunscreen in hand.
  - "12%". FDA's page says the line "states the amount"; that a sunscreen states it as a percentage was not read on a
    page here. Zinc oxide is on FDA's list of sunscreen active ingredients [4]; the number is invented.
- Evelyn must check: whether she would rather show the real panel of a sunscreen she sells (the contract allows a
  `label` block with `verified: "<source>"`; that needs the label text from her or the maker). The reapplication
  line is the label's, not hers: her own answer is "Reapply every two hours while outdoors, and after swimming or
  sweating" (breakouts-and-acne.md, line 124), and she measures "approximately two finger-lengths" (line 123).
- Suggested caption: A fictional sunscreen Drug Facts panel. The active ingredient line says what protects and how
  much of it there is. Directions says how to use it. The SPF number and the words Broad Spectrum are on the front.
- Suggested alt: A fictional sunscreen Drug Facts panel with its parts in order: active ingredient and purpose, uses,
  warnings, directions, inactive ingredients. The active ingredient line and the directions are marked as the places
  to find what protects and how to use it.

### 6. exfoliant-families (lesson 4-1)

- Shows: a ruled chart in three columns. Names as a label prints them, gathered by brackets into five families, and
  a third, shaded column headed "What it does not: strength" that holds only a question mark for each family.
- Words in the drawing: The name on the label. What it tells you: the family. What it does not: strength. Glycolic
  acid, Lactic acid, Mandelic acid: Alpha hydroxy acids (AHA). Salicylic acid: Beta hydroxy acid (BHA).
  Gluconolactone, Lactobionic acid: Polyhydroxy acids (PHA). Papain, Bromelain: Enzymes. Scrub grains, Brush or
  sponge: Physical exfoliants. The name gives you the family. It does not give you the strength.
- Facts and where they come from:
  - AHAs: "The most common AHAs in cosmetic products are glycolic acid and lactic acid." [6, opened]. Mandelic acid as
    an AHA: "Single AHAs, such as glycolic acid (GA) from sugar cane, lactic acid (LA) from milk, and mandelic acid"
    [17, read through a fetch tool; the same article's Table 1 files mandelic acid differently and the article carries
    a published correction, so this one wants a second source].
  - BHA: "Currently, the BHA most commonly used in cosmetics is salicylic acid." [7, opened]. Disconfirming note: a
    review says "In the cosmetic and dermatologic literature, SA is often described as a βHA, but that classification
    is incorrect." [16, read through a fetch tool]. The chart follows what labels and the FDA call it.
  - PHAs: "PHAs, such as lactobionic acid, are carboxylic acids with two or more hydroxyl groups"; "The most popular
    PHA marketed today is gluconolactone." [16].
  - Enzymes: "Proteases (e.g., papain and fungal proteases) function as enzymatic exfoliants"; "bromelain from Ananas
    comosus are the most extensively applied cysteine proteases" [18, read through a fetch tool].
  - Physical: "Mechanical exfoliation uses a tool, such as a brush, pad, or sponge, or a scrub to physically remove
    dead skin cells. Chemical exfoliation uses chemicals, such as alpha and beta hydroxy acids, to dissolve dead skin
    cells." [9, opened].
  - The empty column: "The extent of exfoliation depends on the type and concentration of the AHA, its pH, and other
    ingredients in the product." [6, opened]. That is FDA on AHAs; the drawing extends the same caution to every
    family, which is a teaching choice and is hedged by showing a question mark rather than a rule.
- Not said by the drawing: which family is gentler, what strength to use, how often. Another reader found no source
  for "PHAs are the gentlest" (verified-facts-a.md, A10).
- Evelyn must check: mandelic and glycolic are on her shelf; the other names are not, and no brand is named. She sets
  strength herself ("moving up is my call", `knowledge/routine.md`, line 17), which agrees with the empty column.
- Suggested caption: Five families of exfoliating ingredient. A name on the label tells you which family you are
  holding. It does not tell you how strong the product is.
- Suggested alt: A chart that gathers names found on labels into five families: alpha hydroxy acids, beta hydroxy
  acid, polyhydroxy acids, enzymes and physical exfoliants. A third column, for strength, holds only a question
  mark for each family.

### 7. retinoid-family (lesson 5-2)

- Shows: two fictional documents. Left, the back label of a cosmetic night serum: Directions (tinted), Ingredients
  with Retinol among gray bars, a Questions? line. Right, a prescription sheet with one corner turned up: "For one
  named person" on a dotted line, Retinoid cream, Directions (tinted), Prescriber and Pharmacy as gray bars. No name,
  number, date or dose appears anywhere.
- Words in the drawing: A cosmetic label / Night serum / Directions / Ingredients / Retinol / Questions? A
  prescription sheet / Prescription / For one named person / Retinoid cream / Directions / Prescriber / Pharmacy.
  Under each: Directions written for everyone who buys it / one person. A use question goes to the label, then the
  maker / the prescriber or pharmacist. Fictional label and sheet. Gray bars stand in for the text.
- Facts and where they come from (opened):
  - Prescription drugs are "Prescribed by a doctor", "Bought at a pharmacy", "Prescribed for and intended to be used
    by one person" [8].
  - Retinol is sold without a prescription and some retinoids only with one: retinol "is available over the counter";
    "tretinoin, tazarotene, and trifarotene are topical formulations available by prescription" [10]. The sheet says
    only "Retinoid cream" on purpose: no drug is named, so nothing reads as a recommendation.
- Practice, not a quoted fact: that a question about a cosmetic goes to its label and then to the maker, and a
  question about a prescription to the prescriber or pharmacist. It matches Evelyn's own line, "anything about
  medications is your doctor's" (breakouts-and-acne.md, line 155), and her hard lines (`knowledge/hard-lines.md`:
  prescription retinoids are never answered by the assistant).
- Not drawn: adapalene, which the AAD says "comes in both prescription and over-the-counter formulations" [10]. An
  over-the-counter drug has a Drug Facts panel, which is figure 5's subject. Say so in the lesson if it comes up.
- Evelyn must check: whether, for a retinol she sells, she wants "or the esthetician who sold it to you" added in the
  lesson beside "the label, then the maker". Her retinal and retinol answers conflict (knowledge.md gap 5); the
  drawing takes no side.
- Suggested caption: Two fictional documents. A cosmetic label is written for everyone who buys the product. A
  prescription is written for one person, and questions about using it belong to the prescriber or the pharmacist.
- Suggested alt: A fictional cosmetic label that lists retinol, beside a fictional prescription sheet for a retinoid
  cream made out to one person. Under the label: directions written for everyone who buys it; a use question goes to
  the label, then the maker. Under the sheet: directions written for one person; a use question goes to the
  prescriber or pharmacist.

### 8. who-answers (lessons 11-3 and 12-3)

- Shows: a ladder of five rungs, read from the bottom up, with a small arrow for the ordinary way up. The label; the
  maker; an esthetician; a pharmacist or doctor; and, on the top rung in the accent colour, emergency care. One
  accent line runs from the ground straight to the top rung.
- Words in the drawing: The label: How much, how often, where, and when to stop. The maker: What a direction on the
  label means, what is in the product. An esthetician: How a product fits your routine, and care around a treatment.
  A pharmacist or doctor: Medicines, pregnancy, breastfeeding, a reaction, a skin condition. Emergency care: call 911:
  Trouble breathing or swallowing, feeling faint, chest pain. Urgent signs never wait. They skip every rung.
- Facts and where they come from:
  - The top rung: "Symptoms of anaphylaxis include a loss of consciousness, shortness of breath, trouble swallowing,
    lightheadedness, chest pain, a rapid, weak pulse, nausea, and vomiting. If anaphylaxis symptoms occur, call 911
    and seek medical attention immediately." [11, opened]. The drawing names four of those signs in plain words.
  - The label rung: the Directions and Warnings parts of a label, as in figure 5 [3].
  - The pharmacist or doctor rung follows Evelyn's hard lines (`knowledge/hard-lines.md`: pregnancy or breastfeeding,
    any prescription, a reaction, a condition) and her "anything about medications is your doctor's".
- A change from the brief: the brief called the top rung "urgent care". The signs FDA lists are a 911 call, not a
  drive to a clinic, so the rung says "Emergency care: call 911". A same-day clinic visit for something less than an
  emergency is not on the ladder; whether it should be is a question for the clinician who reviews 12-3.
- Review this needs beyond Evelyn: the old 12-3 was to become "a professionally reviewed help card". The list of
  urgent signs here is short and incomplete by design, and a clinician must approve or replace it before a student
  sees it. Until then it is `pending-source` for anything but the FDA sentence above.
- Evelyn must check: the esthetician rung is written for any esthetician, not for her alone; her own hard lines say
  she answers those topics personally and brings in a doctor. She should say whether the ladder may send a student
  past her to a pharmacist or doctor for pregnancy, medicines and reactions (the master prompt asks for that routing).
- Suggested caption: Who can answer which kind of question. Start with the label and go up a rung when it cannot
  answer. Urgent signs skip the ladder.
- Suggested alt: A ladder of five rungs. From the bottom: the label, for how much, how often, where and when to stop;
  the maker, for what a direction means and what is in the product; an esthetician, for how a product fits a routine
  and care around a treatment; a pharmacist or doctor, for medicines, pregnancy, breastfeeding, a reaction or a skin
  condition; and emergency care by calling 911, for trouble breathing or swallowing, feeling faint or chest pain. A
  line runs from the ground straight to the top rung: urgent signs never wait.

### 9. hair-length (lesson 13-1)

- Shows: an enlarged ruler from 0 to 1 inch in sixteenths (592 units to the inch). Above it, to the same scale: a
  grain of rice lying from 0 to the quarter-inch mark, and two hairs growing sideways out of a strip of skin at 0, one
  reaching the quarter-inch mark, one shorter. Dashed guides drop from both ends of the quarter inch to the ruler.
- Words in the drawing: Skin. Shorter: the wax can't grip it. About a quarter inch. A grain of rice. 0, 1/4, 1/2,
  3/4, 1 inch. Evelyn's instruction for her own waxing services. Enlarged. Hair, rice and ruler are drawn to one scale.
- Source, hers only: "About a quarter inch, the length of a grain of rice: roughly 2 to 3 weeks after shaving, or 4 to
  6 weeks after your last wax. Too short and the wax can't grip it." (`knowledge/client-questions/cq-before.md`, line
  27). Only the length is drawn. The weeks are left out on purpose: the brief asked for the length alone, and a
  count of weeks would read as a clock.
- What is made up: how short the shorter hair is. She gives no number for "too short", and the drawing must not be
  read as one.
- Not true size: a figure scales with the screen, so it can only be true in proportion. The `rice` measure (contract,
  section 7) is the true-size one.
- Evelyn must check: that a quarter inch holds for every area she waxes (brows and face included), and that "Shorter:
  the wax can't grip it" is a fair shortening of her sentence.
- Suggested caption: About a quarter inch, the length of a grain of rice: the hair length Evelyn asks for before a
  wax at her studio. Drawn enlarged and to one scale. Another studio may ask for something different.
- Suggested alt: An enlarged ruler marked from zero to one inch. A grain of rice lies from zero to the quarter-inch
  mark. Above it, a hair growing out of skin reaches the same mark and is labelled about a quarter inch. A shorter
  hair is labelled shorter, the wax can't grip it.

### 10. timeline-90 (module 8)

- Shows: a baseline with ninety day ticks (taller each week, tallest at day 1, 30 and 60), labelled Day 1, 30, 60,
  90. Her sentence is set in two halves: the first above the strip at the left, the second under the right end. At
  day 90 there is no single hard mark: the mark repeats in the accent colour, thins out to both sides and runs off
  the right edge, and the baseline goes on as dots.
- Words in the drawing, verbatim and in order: "I tell everyone give it 90 days to start seeing real results but it
  varies by severity of skin concerns, consistency, and proper home care and following it correctly". Then: Evelyn,
  from her client notes. Her experience, not a promise.
- Source, hers only: `knowledge/concerns/breakouts-and-acne.md`, line 52, under "How long until they see results?".
  A script checked that the five lines of the drawing, joined, are a word-for-word run of that file.
- What the drawing does not say: when anyone will see anything. The spread of marks has no measured width. It is not
  a distribution and must not be captioned as one.
- Also in her notes and not drawn: her first answer to the same question is "3 to 6 months" (line 50), and
  `knowledge/client-questions/cq-results.md` has more. If the lesson quotes those, the strip still stops its labels at 90.
- Evelyn must check: whether her sentence may be used in a figure at all. "Anything about results or guarantees" is on
  her hard-lines list for the assistant, and the sentence contains "real results". If she says no, the figure is not
  used; a plain `quote` block with her "it varies" is the fallback.
- Suggested caption: Evelyn's own sentence, set on a strip of ninety days. The mark at day 90 is drawn loose on
  purpose. This is what she tells her clients from her own experience, and she says it varies.
- Suggested alt: A strip of ninety day marks labelled day 1, 30, 60 and 90, with Evelyn's words: I tell everyone give
  it 90 days to start seeing real results, but it varies by severity of skin concerns, consistency, and proper home
  care and following it correctly. At day 90 the mark is spread out and runs off the edge instead of ending in a line.

## Sources

Opened with curl on December 14, 2026 and read as text:

1. Cosmetics Labeling Guide. U.S. Food and Drug Administration. https://www.fda.gov/cosmetics/cosmetics-labeling-regulations/cosmetics-labeling-guide (content current as of 02/25/2022).
2. Is It a Cosmetic, a Drug, or Both? (Or Is It Soap?). FDA. https://www.fda.gov/cosmetics/cosmetics-laws-regulations/it-cosmetic-drug-or-both-or-it-soap (09/11/2024). Background only; no figure quotes it.
3. The Over-the-Counter Drug Facts Label. FDA. https://www.fda.gov/drugs/information-consumers-and-patients-drugs/otc-drug-facts-label (09/02/2026).
4. Sunscreen: How to Help Protect Your Skin from the Sun. FDA. https://www.fda.gov/drugs/understanding-over-counter-medicines/sunscreen-how-help-protect-your-skin-sun (10/16/2026).
5. Labeling and Effectiveness Testing: Sunscreen Drug Products for Over-The-Counter Human Use. Small Entity Compliance Guide. FDA. https://www.fda.gov/regulatory-information/search-fda-guidance-documents/labeling-and-effectiveness-testing-sunscreen-drug-products-over-counter-human-use-small-entity (03/22/2018).
6. Alpha Hydroxy Acids. FDA. https://www.fda.gov/cosmetics/cosmetic-ingredients/alpha-hydroxy-acids (11/22/2022).
7. Beta Hydroxy Acids. FDA. https://www.fda.gov/cosmetics/cosmetic-ingredients/beta-hydroxy-acids (02/25/2022).
8. Prescription Drugs and Over-the-Counter (OTC) Drugs: Questions and Answers. FDA. https://www.fda.gov/drugs/frequently-asked-questions-popular-topics/prescription-drugs-and-over-counter-otc-drugs-questions-and-answers (11/13/2017).
9. How to safely exfoliate at home. American Academy of Dermatology. https://www.aad.org/public/everyday-care/skin-care-secrets/routine/safely-exfoliate-at-home (no date read).
10. Retinoid or retinol? American Academy of Dermatology. https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/retinoid-retinol (no date read).
11. Allergens in Cosmetics. FDA. https://www.fda.gov/cosmetics/cosmetic-ingredients/allergens-cosmetics (10/09/2026).

Read through a fetch tool on December 14, 2026 (passages returned by a small model; not compared with the page by eye):

12. Moniz T, Costa Lima SA, Reis S. Human skin models: From healthy to disease-mimetic systems; characteristics and applications. Br J Pharmacol. 2020;177(19):4314-4329. https://pmc.ncbi.nlm.nih.gov/articles/PMC7484561/
13. Del Rosso J, Zeichner J, Alexis A, Cohen D, Berson D. Understanding the Epidermal Barrier in Healthy and Compromised Skin. J Clin Aesthet Dermatol. 2016;9(4 Suppl 1):S2-S8. https://pmc.ncbi.nlm.nih.gov/articles/PMC5608132/
14. Del Rosso JQ, Kircik L. Skin 101: Understanding the Fundamentals of Skin Barrier Physiology. J Clin Aesthet Dermatol. 2025;18(2):7-15. https://pmc.ncbi.nlm.nih.gov/articles/PMC11896616/
15. Milner SM. Barrier Functions of the Skin. Eplasty. 2023;23:QA6. https://pmc.ncbi.nlm.nih.gov/articles/PMC10254769/
16. Kornhauser A, Coelho SG, Hearing VJ. Applications of hydroxy acids: classification, mechanisms, and photoactivity. Clin Cosmet Investig Dermatol. 2010;3:135-142. https://pmc.ncbi.nlm.nih.gov/articles/PMC3047947/
17. Almeman AA. Evaluating the Efficacy and Safety of Alpha-Hydroxy Acids in Dermatological Practice. Clin Cosmet Investig Dermatol. 2024;17:1661-1685. https://pmc.ncbi.nlm.nih.gov/articles/PMC11268769/ (corrected after publication).
18. Bouziani A, Özel R, Güngör Ö. Cosmetic Enzymes as Formulation-Integrated Actives. J Cosmet Dermatol. 2026;25(7):e71085. https://pmc.ncbi.nlm.nih.gov/articles/PMC13392310/

Evelyn's own records (read in the repo): `knowledge/client-questions/cq-before.md` line 27;
`knowledge/concerns/breakouts-and-acne.md` lines 52, 117, 123, 124, 134, 155; `knowledge/hard-lines.md`; `knowledge/routine.md` line 17.

## What could not be opened

- NCBI Bookshelf (StatPearls chapters NBK470464 and NBK279255) and single PubMed records: both answered with a
  browser check, by curl and by the fetch tool. The anatomy therefore rests on [12] and on another reader's notes.
- 21 CFR 201.66 and 21 CFR 201.327 in full: FDA's CFR page now points to eCFR, which was not tried.
- An AAD page on the layers of skin (the address a search returned now lands on an index page).
- Not tried, because the session blocks most hosts: MedlinePlus, the National Cancer Institute's training pages.

## How these were tested

All ten were set inline, with Jost loaded from `fonts/`, in 320, 390 and 720 px columns on the paper colour, and again
inside a page built with the site's three stylesheets and the builder's own figure markup at 320, 390 and 1440 px wide
(where the page sets a figure 800 px wide). Every screenshot was looked at. A script also checked each file: no text
under 22 units, none outside the drawing, no two labels colliding, stroke widths 1 to 1.5, only the eight palette
colours, no outside references, no `<style>` or script, no width or height on the root, well-formed XML, unique ids
when all ten share a page, no sideways scroll, no console errors. The script was run once more with Jost blocked.
The lesson builder itself was not run, and nothing was printed on paper.

## Known limits

- On a laptop the page sets a figure 800 px wide, so a 22-unit label is 24 px, larger than the body text. A narrower
  cap in `css/skin-school.css` for `.sk-fig` (40rem or so) would calm that; the stylesheet belongs to another task.
- The drawings assume the page's paper background. On another ground, the paper-filled shapes would show.
- Without Jost the text falls back to a system face. With the font blocked on the test machine (the fallback there
  was Inter, which is wider) the same script found no label outside its drawing and none colliding, but the spacing
  was only looked at with Jost. On the lesson pages Jost is always loaded.
- `exfoliant-families`, `retinoid-family` and `who-answers` are typographic diagrams more than drawings. They are the
  three to redraw first if Evelyn's own hands, shelf or paperwork can be photographed instead.
