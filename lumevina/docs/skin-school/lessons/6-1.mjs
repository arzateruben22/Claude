// Skin School, lesson 6-1. Builds on 3-2, which gives Evelyn's order of steps as a reference card.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The counter of five boxes is fictional and says so. Two rows of the table are real: wording the FDA's acne monograph
// gives for non-prescription acne drug labels, read in the monograph itself on 2026-12-14. Evelyn's words are quoted
// only where they stand in knowledge/ (routine.md, concerns/breakouts-and-acne.md, shelf-answers.json).
// Her card and her note for one serum list two steps in a different order: the lesson says so and asks her (see approve).
//
// Saved work lives under these block ids: five-boxes, my-directions, check.

const ROUTINE = "knowledge/routine.md";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const SHELF_TIPS = "knowledge/shelf-answers.json";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";   // for lines that are new in this lesson (entry 6-1)
const AAD_ORDER = "https://www.aad.org/public/everyday-care/skin-care-basics/care/apply-skin-care-certain-order";
const AAD_SUNSCREEN = "https://www.aad.org/public/everyday-care/sun-protection/shade-clothing-sunscreen/how-to-apply-sunscreen";
const FDA_ACNE = "https://www.accessdata.fda.gov/drugsatfda_docs/omuf/monographs/OTC%20Monograph_M006-Topical%20Acne%20drug%20products%20for%20OTC%20Human%20Use%2011.23.2021.pdf";
const TODAY = "2026-12-14";

export default {
  id: "6-1",
  title: "When the directions outrank the order",
  format: "exercise",
  minutes: 10,
  skill: "Put your own products in a workable sequence, and move any product whose printed directions say where it goes.",
  dek: "You already have an order of steps. Some products won't follow it, because the small print on their box gets the last word.",
  lede: "Tonight's products stand along the edge of the sink in the order you'd reach for them. One is a clay mask, the thickest thing there by a distance. My usual rule, thin to thick, would put it last, over your moisturizer, where it would sit until morning. Its box says to rinse it off after ten minutes. The mask is invented, like everything on this counter. Before I explain anything, put the five in order yourself.",

  body: [
    {
      type: "order",
      id: "five-boxes",
      title: "Five boxes, one evening",
      fiction: "A fictional counter. Every product and every line of directions was written for this exercise.",
      intro: "Each product comes with the line its box prints. Arrange them, then compare.",
      items: [
        { x: "Gel cleanser. Box: \"Massage onto wet skin, then rinse.\"",
          why: "Everything after it is meant for clean skin." },
        { x: "Clay mask, the thickest thing here. Box: \"Apply to clean skin. Rinse off after ten minutes.\"",
          why: "Clean skin and a rinse: it comes before anything you leave on. Texture doesn't get a say." },
        { x: "Hydrating toner. Box: \"Use after cleansing.\"",
          why: "The thinnest thing you leave on, and its box agrees." },
        { x: "Moisturizer. Box: nothing about order.",
          why: "The box is silent, so texture decides: thicker than the toner, after it." },
        { x: "Spot gel, thin and clear. Box: \"Dab on the blemish as the last step.\"",
          why: "Thinner than the moisturizer and still after it, because the box says last. In my own notes a spot treatment goes on last too." },
      ],
      note: "Only the moisturizer was placed by texture alone. Your own boxes may say something else, and they win.",
    },

    { type: "p",
      x: "<a href=\"skin-school/lesson/3-2/\">The routine lesson</a> gave you my order of steps and the rule under it, thin to thick. Keep both for the products that have nothing to say for themselves. The American Academy of Dermatology publishes a general order too, a shorter one: wash, then any medication or treatment, then moisturizer, sunscreen or both, then makeup [1]. Neither list has met your products. Their makers have, so a direction on the box goes first." },

    {
      type: "table",
      cap: "Words that fix a product's place. The two lines with a source are FDA label wording. The rest are examples.",
      head: ["On the box", "What it settles"],
      rows: [
        ["\"Clean the skin thoroughly before applying this product\" [2]", "Wash first. For non-prescription acne treatments."],
        ["\"Rinse off\"", "Before everything you leave on, however thick."],
        ["\"If going outside, apply sunscreen after using this product\" [2]", "Sunscreen goes over it. For acne treatments with benzoyl peroxide."],
        ["\"As the last step\"", "Last, whatever its texture."],
        ["\"Allow to dry\"", "A pause, for that product only."],
      ],
    },

    { type: "quote",
      x: "Please be sure to wash hands before applying eye products to prevent actives from bleeding into eye area and causing dryness or irritation.",
      from: "in her order of steps",
      src: ROUTINE },

    { type: "p",
      x: "That sentence sits inside my own order of steps, and it isn't a product. It's a direction, something to do between two layers. (Actives is my word for treatment products: an exfoliating acid, a retinoid, an acne medication.) One of my tips asks clients to let products \"absorb and dry as directed.\" Another keeps strong actives away from \"the eyes, eyelids, corners of the nose, and lips unless specifically instructed.\"" },

    { type: "p",
      x: "My own order bends for single products, too. It lists the treatment product before the serum. For one gel serum I carry, my note to clients says to apply it underneath their acne treatment in the evening. One is a general order, the other a direction for one product, and the direction wins." },

    {
      type: "ref",
      title: "Who gets the last word",
      rows: [
        { k: "Anything prescribed", v: "Your prescriber or pharmacist. Not me, and not a general rule." },
        { k: "A product with directions", v: "The directions." },
        { k: "A routine written for you", v: "Its author. Ask before you rearrange it." },
        { k: "Whatever is left", v: "A general order, mine or the academy's [1]. Then thin to thick." },
        { k: "Still stuck", v: "The maker. It's their formula." },
      ],
    },

    {
      type: "callout",
      kind: "limit",
      h: "What I can't give you a rule for",
      x: "Whether water-based products go before oil-based ones, where a face oil belongs, and how many minutes to leave between layers. The dermatology pages checked for this lesson say nothing on any of the three [1][3], and neither do my notes. If a product needs a pause, its directions are the place to look. For the rest, ask the maker.",
    },

    {
      type: "mistake",
      what: "Following thin to thick straight past a printed direction: the rinse-off mask goes on last because it's the thickest.",
      why: "One rule is easier to carry than five boxes. Directions are printed small, often on packaging that went out with the recycling.",
      fix: "Before lining anything up, read each product's directions for seven words: clean, dry, damp, rinse, before, after, last. Place those products first. Sort only the silent ones by texture. If the box is gone, look on the maker's website, or write and ask.",
    },

    {
      type: "try",
      id: "my-directions",
      title: "Read your own directions",
      x: "Line up tonight's products the way you use them now, then turn each one around. If nothing is to hand, use the five boxes above.",
      fields: [
        { id: "now", label: "The order I use now", kind: "area" },
        { id: "words", label: "Each product's direction words, or \"silent\"", kind: "area" },
        { id: "moved", label: "What moves, and where to", kind: "text" },
        { id: "stuck", label: "One I can't place, and who I'll ask", kind: "text" },
      ],
      done: "every product has its direction words or \"silent\" beside it, and nothing prescribed has moved.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "An invented serum's box says: \"Use as the final step of your evening, after moisturizer.\" My order puts serum before moisturizer. Which do you follow?",
          opts: [
            { x: "Follow your order. You're the professional.",
              fb: "Kind of you, and I'd still go with the box. Mine is a general order, written without ever meeting this serum. The people who made it know what is in it and wrote a direction for it. A general rule gives way to a specific one, and that includes my rules." },
            { x: "Follow the box.", ok: true,
              fb: "Yes. If the direction surprises you, that's a fair thing to write to the maker about. In the meantime the box is the instruction that was written for this product." },
            { x: "Put it in the middle, to be safe.",
              fb: "A compromise feels careful. But now the serum is somewhere neither the maker nor I suggested, and if it misbehaves you won't know whose instruction to question. Pick one source and follow it whole: here, the box." },
          ],
        },
        {
          ask: "Morning. Your benzoyl peroxide acne cream is thick, and the Drug Facts panel on its box says to apply sunscreen after it. Your sunscreen is a thin fluid. Which goes on first?",
          opts: [
            { x: "Sunscreen first. It's thinner.",
              fb: "That's thin to thick applied faithfully, and it's the reflex this lesson is here to interrupt. The panel has a direction, and it says sunscreen goes on after. The academy also places sunscreen after medication and moisturizer, with only makeup over it [3]." },
            { x: "Treatment first, sunscreen after.", ok: true,
              fb: "Yes. Texture never got a say, because the label spoke first. That line about sunscreen is wording the FDA's rules give for benzoyl peroxide acne products [2], so a real one should carry it." },
            { x: "I'd want both labels in front of me.", ok: true,
              fb: "With your own products that is exactly what to do. Here the scenario already handed you the line that matters: sunscreen after. If the sunscreen's own directions seemed to clash with it, that would be a question for a pharmacist." },
          ],
        },
      ],
    },

    { type: "p",
      x: "When your order has settled, put it on your card in <a href=\"skin-school/routine/\">My routine</a>. An order changes when a product does." },
  ],

  takeaway: [
    "Read each product's directions for the words that fix its place: clean, dry, damp, rinse, before, after, last.",
    "A printed direction outranks a general order, mine included. A prescriber outranks both.",
    "Thin to thick is for the products whose boxes say nothing.",
  ],

  ask: {
    evelyn: "Here is my evening in order, with the directions I found on each product. Does anything sit in the wrong place?",
    clinician: "My prescription's label says to apply it this way. What may go on before it, and what should wait until after?",
  },

  sources: [
    { n: 1, title: "Should I apply my skin care products in a certain order?", publisher: "American Academy of Dermatology", url: AAD_ORDER },
    { n: 2, title: "Over-the-Counter Monograph M006: Topical Acne Drug Products for Over-the-Counter Human Use", publisher: "U.S. Food and Drug Administration", url: FDA_ACNE },
    { n: 3, title: "How to apply sunscreen", publisher: "American Academy of Dermatology", url: AAD_SUNSCREEN },
  ],

  // The AAD order page and FDA monograph M006 were opened with curl on 2026-12-14 and the quoted words read there.
  // Source 3 is cited from docs/skin-school/research/verified-facts-a.md (A5.6), checked the same day, and was opened again
  // by the checking desk on 2026-12-14, with sources 1 and 2.
  claims: [
    { id: "6-1.c1",
      text: "The American Academy of Dermatology publishes a general order too, a shorter one: wash, then any medication or treatment, then moisturizer, sunscreen or both, then makeup [1].",
      was: "Morning: cleanser, toner, vitamin C, serum, eye cream, moisturizer, SPF. Night: cleanser, toner, treatment, serum, eye cream, moisturizer, oil.",
      kind: "research", source: AAD_ORDER, checked: TODAY,
      scope: "General advice, four steps. AAD: \"Wash your face.\" \"Apply medication or treatment. If you are using medicine or other treatment on your skin, you should apply this right after cleansing.\" \"Apply moisturizer and/or sunscreen.\" \"Apply makeup, if desired.\"",
      uncertainty: "The page shows no date. It has no toner, serum, eye product or oil, and says nothing about texture. It also says the sequence \"affects how well the products work\" without citing a study, and the lesson does not repeat that.",
      status: "verified" },
    { id: "6-1.c2",
      text: "\"Clean the skin thoroughly before applying this product\" [2]",
      kind: "regulation", source: FDA_ACNE, checked: TODAY,
      scope: "US non-prescription acne drug products under monograph M006; the table cell beside it says only \"For non-prescription acne treatments.\" Section M006.50(d)(1): \"The labeling states “[bullet] clean the skin thoroughly before applying this product [bullet] cover the entire affected area with a thin layer one to three times daily\". The label prints the line in lower case after a bullet.",
      uncertainty: "It applies to products sold under the monograph (benzoyl peroxide, salicylic acid, sulfur). A product approved another way has its own label: the 2026 non-prescription adapalene and benzoyl peroxide gel says \"clean the skin gently and pat dry before applying the product\". \"Wash first\" is our plain reading. The label does not say what may or may not go on between washing and the product.",
      status: "verified" },
    { id: "6-1.c3",
      text: "\"If going outside, apply sunscreen after using this product\" [2]",
      kind: "regulation", source: FDA_ACNE, checked: TODAY,
      scope: "The table cell beside it says only \"For acne treatments with benzoyl peroxide.\" Section M006.50(d)(2)(ii), for benzoyl peroxide products: \"[bullet] if going outside, apply sunscreen after using this product. If irritation or sensitivity develops, stop use of both products and ask a doctor.\" Paragraph (d)(3) adds: \"All products containing benzoyl peroxide should include the directions in § M006.50(d)(2)(ii).\"",
      uncertainty: "The label's second sentence (stop both and ask a doctor if irritation develops) is not shown in the table. The monograph says what such a label must state; no shop shelf was checked, which is why the feedback says a real product \"should carry it\".",
      status: "verified" },
    { id: "6-1.c4",
      text: "The academy also places sunscreen after medication and moisturizer, with only makeup over it [3].",
      was: "In the morning, what goes last? Sunscreen. Last in the morning, it forms an even layer on top.",
      kind: "research", source: AAD_SUNSCREEN, checked: TODAY,
      scope: "General advice. AAD, as recorded in verified-facts-a.md A5.6: \"If you use other products, apply the products in this order: Medication first, moisturizer next, and then sunscreen. Apply makeup last.\"",
      uncertainty: "Taken from the research desk's record, and opened again by the checking desk on 2026-12-14: the sentence is on the page. A product's own directions, or a prescriber's, come first. The old reason (\"it forms an even layer on top\") has no source and is gone.",
      status: "verified" },
    { id: "6-1.c5",
      text: "Please be sure to wash hands before applying eye products to prevent actives from bleeding into eye area and causing dryness or irritation.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "\"The order of steps, morning and night\" in routine.md, the last sentence, verbatim.",
      uncertainty: "Written for clients using her products. \"Bleeding\" is her word for product travelling on the fingers.",
      status: "verified" },
    { id: "6-1.c6",
      text: "One of my tips asks clients to let products \"absorb and dry as directed.\"",
      was: "Give actives a minute.",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her typed list, section 9: \"Apply skincare in the recommended order, allowing products to absorb and dry as directed, particularly before applying stronger acne treatments.\"",
      uncertainty: "She gives no length of time, and neither does the lesson. The old \"a minute\" has no source.",
      status: "verified" },
    { id: "6-1.c7",
      text: "Another keeps strong actives away from \"the eyes, eyelids, corners of the nose, and lips unless specifically instructed.\"",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "The same list: \"Avoid applying strong actives around the eyes, eyelids, corners of the nose, and lips unless specifically instructed.\"",
      uncertainty: "Which products she counts as \"strong actives\" is not written down.",
      status: "verified" },
    { id: "6-1.c8",
      text: "(Actives is my word for treatment products: an exfoliating acid, a retinoid, an acne medication.)",
      kind: "script", source: ROUTINE, checked: TODAY,
      scope: "A definition written for students. She uses the word throughout and glosses it once: \"your treatment product (your active or acne med)\".",
      uncertainty: "She has not listed what she counts as an active. Her acne notes ask for such a list to be given to clients and do not give it.",
      status: "pending-evelyn" },
    { id: "6-1.c9",
      text: "It lists the treatment product before the serum.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "Her night order: \"cleanse (double cleanse if you wore makeup or SPF), toner, your treatment product (your active or acne med), serum, eye gel, moisturizer.\"",
      uncertainty: "Her night routines by skin type in breakouts-and-acne.md list a gel serum before the acne med, the other way round.",
      status: "verified" },
    { id: "6-1.c10",
      text: "For one gel serum I carry, my note to clients says to apply it underneath their acne treatment in the evening.",
      kind: "evelyn", source: SHELF_TIPS, checked: TODAY,
      scope: "Her shelf tip for one Face Reality serum: \"Pro Tip: Apply hydraRemedy Gel Serum underneath moisturizer in the morning and underneath Advanced Acne Med in the evening.\" The lesson leaves out the product names.",
      uncertainty: "A tip for one product and one acne treatment of hers, not a general rule about serums.",
      status: "verified" },
    { id: "6-1.c11",
      text: "One is a general order, the other a direction for one product, and the direction wins.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "New in this lesson: the writer's reading of why her card and her product tip differ, put in her voice.",
      uncertainty: "She has not said which wins, and she may want the card corrected instead. The neighbouring open question in docs/skin-school/research/knowledge.md is gap 7 (serum before or after toner for dry skin).",
      status: "pending-evelyn" },
    { id: "6-1.c12",
      text: "In my own notes a spot treatment goes on last too.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "routine.md: \"Thin to thick, and a spot treatment goes on last, only on the spot.\"",
      uncertainty: "A general line from her notes. The spot gel and its box in the exercise are invented.",
      status: "verified" },
    { id: "6-1.c13",
      text: "The dermatology pages checked for this lesson say nothing on any of the three [1][3], and neither do my notes.",
      was: "Thinnest to thickest, water before oil, sunscreen last. Oils go last: nothing gets through them.",
      kind: "research", source: AAD_ORDER, checked: TODAY,
      scope: "Two AAD pages: the order page (opened 2026-12-14: the words thin, thick, wait, minute, oil, toner and serum do not appear in its text) and \"How to apply sunscreen\" (verified-facts-a.md A5.6, \"Not said\": nothing about thinnest to thickest, water before oil, waiting a minute between layers, or face oils). knowledge/ has nothing on water-based before oil-based, on face oils or on a number of minutes, only her caution about heavy hair oils and her \"absorb and dry as directed\".",
      uncertainty: "Two pages are not the whole of dermatology, and no other reference was opened. The pages were checked by the writer, which is why the sentence does not say \"I checked\". The waiting-time point rests on the same two pages. The sunscreen page does give one length of time, \"approximately 15 minutes\" for sunscreen before going outdoors: that is not a gap between layers, and the lesson does not use it.",
      status: "verified" },
    { id: "6-1.c14",
      text: "Your prescriber or pharmacist. Not me, and not a general rule.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course rule that prescribed and supervised products are never placed or reordered by a lesson. The rest of the card follows from it and from her own tip: \"Follow the personalized morning and evening routine provided by your esthetician.\" (breakouts-and-acne.md, section 9).",
      uncertainty: "The ladder is written for the course. She has not ranked a product's printed directions against a routine she writes for a client, and the card does not rank them either.",
      status: "pending-evelyn" },
    { id: "6-1.c15",
      text: "Before everything you leave on, however thick.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "New in this lesson: a plain reading of a rinse-off direction. What is rinsed away cannot sit on top of what is meant to stay.",
      uncertainty: "No source was opened for it. A product's own directions may place a rinse-off step elsewhere, and they would win.",
      status: "pending-evelyn" },
    { id: "6-1.c16",
      text: "If the box is gone, look on the maker's website, or write and ask.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "New in this lesson: where to find directions when the packaging is gone.",
      uncertainty: "No source was opened. Not every maker posts directions or answers.",
      status: "pending-source" },
    { id: "6-1.c17",
      text: "A printed direction outranks a general order, mine included.",
      kind: "script", source: CONTRACT, checked: TODAY,
      scope: "The lesson's main statement, put in her voice: the course rule that a label's directions come before a general order of steps (lesson 3-2 says the same on its card, 3-2.c11). It also stands behind \"Their makers have, so a direction on the box goes first\" and \"A general rule gives way to a specific one, and that includes my rules.\"",
      uncertainty: "She has not said that a maker's printed directions outrank her own order. For her own clients her tip is to follow the routine she provides (breakouts-and-acne.md, section 9), and the lesson sends a routine written for the student back to its author.",
      status: "pending-evelyn" },
    { id: "6-1.c18",
      text: "Before lining anything up, read each product's directions for seven words: clean, dry, damp, rinse, before, after, last.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "New in this lesson: a way to read directions for the words that place a product. The seven words are the writer's list.",
      uncertainty: "No reference gives such a list, and directions use other words too (\"follow with\", \"wait\", \"final\"). It is a reading aid, not a rule.",
      status: "pending-evelyn" },
  ],

  approve: [
    "Before I explain anything, put the five in order yourself.",
    "Texture doesn't get a say.",
    "In my own notes a spot treatment goes on last too.",
    "Your own boxes may say something else, and they win.",
    "The routine lesson gave you my order of steps and the rule under it, thin to thick.",
    "Keep both for the products that have nothing to say for themselves.",
    "Neither list has met your products. Their makers have, so a direction on the box goes first.",
    "That sentence sits inside my own order of steps, and it isn't a product. It's a direction, something to do between two layers.",
    "(Actives is my word for treatment products: an exfoliating acid, a retinoid, an acne medication.)",
    "One of my tips asks clients to let products",
    "Another keeps strong actives away from",
    "My own order bends for single products, too. It lists the treatment product before the serum. For one gel serum I carry, my note to clients says to apply it underneath their acne treatment in the evening.",
    "One is a general order, the other a direction for one product, and the direction wins.",
    "Who gets the last word",
    "Your prescriber or pharmacist. Not me, and not a general rule.",
    "Its author. Ask before you rearrange it.",
    "A general order, mine or the academy's [1]. Then thin to thick.",
    "The maker. It's their formula.",
    "What I can't give you a rule for",
    "The dermatology pages checked for this lesson say nothing on any of the three [1][3], and neither do my notes. If a product needs a pause, its directions are the place to look. For the rest, ask the maker.",
    "Before lining anything up, read each product's directions for seven words: clean, dry, damp, rinse, before, after, last. Place those products first. Sort only the silent ones by texture.",
    "Kind of you, and I'd still go with the box.",
    "A general rule gives way to a specific one, and that includes my rules.",
    "But now the serum is somewhere neither the maker nor I suggested, and if it misbehaves you won't know whose instruction to question. Pick one source and follow it whole: here, the box.",
    "A printed direction outranks a general order, mine included. A prescriber outranks both.",
    "If the sunscreen's own directions seemed to clash with it, that would be a question for a pharmacist.",
    "When your order has settled, put it on your card in My routine. An order changes when a product does.",
    "Here is my evening in order, with the directions I found on each product. Does anything sit in the wrong place?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "sink",
      shot: "The line-up. Top-down on the edge of a sink, daylight from one side, five plain props in a row with space between them: a pump bottle, a short jar of grey clay, a clear bottle, a white jar, a small tube. One hand lifts the clay jar from the far end of the row and sets it down second, after the pump bottle. Nothing else moves. Must stay visible: all five props, and the gap the jar leaves at the end.",
      length: "0:20",
      teaches: "The thickest product on the counter goes second, because its directions say rinse.",
      needs: ["Five unbranded props with fictional labels", "Evelyn's consent to film her hands"] },
    { setup: "counter",
      shot: "Reading the box. Close insert, square to the lens, on the back panel of the prop mask box, soft side light with a white card opposite to kill glare. A fingertip comes to rest under the words \"clean skin\", then under \"rinse off\", without covering either. Hold long enough to read the whole directions panel twice.",
      length: "0:25",
      teaches: "Two words in the directions place the product before anyone thinks about texture.",
      needs: "A printed fictional directions panel set large enough to read on a phone, and a still of it for the page" },
    { setup: "sink",
      shot: "Thick, then gone. Side-on at the basin. A stripe of the prop clay mask and a stripe of moisturizer sit side by side on the back of one hand. The hand goes under a slow tap: the clay runs off, the moisturizer stays as a film. Even light, water running clear by the end. Must stay visible: both stripes before the water, and the back of the hand after it.",
      length: "0:30",
      teaches: "What is rinsed away cannot sit on top of what is meant to stay.",
      needs: ["A rinse-off clay mask decanted into an unbranded jar, chosen by Evelyn", "A plain moisturizer", "Her word on whether this is a demonstration she would show"] },
    { setup: "sink",
      shot: "The step that isn't a product. Three-quarter angle on the basin. Hands that have just handled a prop tube are washed and dried on a clean towel, and only then does one ring finger touch a prop eye gel. No face in frame. Keep the sound of the tap.",
      length: "0:25",
      teaches: "Washing hands between a treatment product and an eye product is part of the order.",
      needs: ["A prop tube and a prop eye gel, unbranded", "A clean towel", "A proposed voice-over line taken from her own sentence in routine.md, for her to read and accept or change"] },
  ],

  changed: "The old card printed a seven-product morning and night as \"the order\" and added \"water before oil\", \"give actives a minute\" and \"oils go last: nothing gets through them\", none of which is in the American Academy of Dermatology's order or in Evelyn's notes. The new lesson keeps her thin-to-thick rule (taught in 3-2) as the default and teaches the next skill: reading each product's directions for the words that fix its place, with a fictional counter, two real FDA label lines and a card for who gets the last word. A drawn directions panel with the placing words marked would serve better than the table, and no such figure exists yet.",
};
