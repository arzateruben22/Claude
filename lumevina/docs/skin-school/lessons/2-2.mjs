// Skin School, lesson 2-2: choosing between two textures by wear, and knowing what feel cannot establish.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// A reading with an exercise wrapped around it: two dabs go on the back of the hand before the reading and are looked
// at again after it, so the lesson itself is the wait and no clock is taught. The old lesson sorted named ingredients
// into humectants, emollients and occlusives; no source the research desk could open assigns ingredients to those
// groups (verified-facts-a.md, A7.6), so the taxonomy is not taught here. "Everyone needs one" is gone too: the AAD's
// own pages disagree about oily skin, and the lesson says so.
// Evelyn's words and practice are used only where they stand in knowledge/ (client-questions/cq-routine.md,
// concerns/breakouts-and-acne.md). No product of hers is named. The counter and the two testers in the check are invented.
//
// Saved work lives under these block ids: two-dabs, second-look, check, and the shelf block at stage "start".
//
// Second reading, 2026-12-14 (checking desk; all four AAD pages opened again with curl and set beside the text). Changed:
// "Thicker usually means more oil in the mix" went past the page and is now the AAD's own statement about creams as a
// class; the lotion row no longer puts the writer's inference under "How the AAD describes it"; "the AAD's
// dermatologists" was one dermatologist; the very-dry-skin dermatologist does not "start" with the moisturizer; the
// feedback said the cream sentence was hedged with "often" and "tends to" (those hedge the gel). Both exercises now take
// "Both" for an answer, so a student comparing a moisturizer with a sunscreen is not forced to pick one.

const AAD_PICK = "https://www.aad.org/public/everyday-care/skin-care-basics/dry/pick-moisturizer";
const AAD_BUDGET = "https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget";
const AAD_OILY = "https://www.aad.org/public/everyday-care/skin-care-basics/dry/oily-skin";
const AAD_DRY = "https://www.aad.org/public/everyday-care/skin-care-basics/dry/dermatologists-tips-relieve-dry-skin";
const CQ = "knowledge/client-questions/cq-routine.md";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const HARD = "knowledge/hard-lines.md";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const FACTS = "docs/skin-school/research/verified-facts-a.md";
const GUIDES = "scripts/journal-articles.mjs";
const TODAY = "2026-12-14";

export default {
  id: "2-2",
  title: "The moisturizer you will actually wear",
  format: "reading",
  minutes: 10,
  skill: "Choose between two textures by how you will wear them, and say what feel alone cannot tell you.",
  dek: "Put two products on the back of your hand, read while they settle, then look again. Feel can choose between them. It cannot tell you what is in them.",
  lede: "Take two things from your shelf to the brightest window you have: two moisturizers if you own two, or a moisturizer and your sunscreen, or one jar and a patch of bare skin. Put a dab of each on the back of one hand, a thumb's width apart, and spread each into its own small patch. You are going to read while they settle, then look again in the same light.",

  body: [
    {
      type: "try",
      id: "two-dabs",
      title: "Two dabs, one window",
      x: "Name each patch, then give a first answer. Leave anything prescribed out. If nothing is within reach, read on and come back with the jars.",
      fields: [
        { id: "a", label: "The patch nearer my thumb is", kind: "text" },
        { id: "b", label: "The patch nearer my little finger is", kind: "text" },
        { id: "first", label: "My first answer: the one I'd wear tomorrow", kind: "choice", opts: ["The thumb side", "The little-finger side", "Both", "Neither", "I can't tell yet"] },
      ],
      done: "both patches are on and you have a first answer, even if it is a guess.",
    },

    { type: "p",
      x: "A moisturizer does two jobs, as the American Academy of Dermatology (AAD) describes it: it puts moisture into the skin and keeps water from leaving it [1]. The word covers gels, lotions, creams and ointments, and the difference between them is what your hand has just started to register." },

    {
      type: "table",
      cap: "Four forms, lightest to heaviest, as the AAD describes them [1].",
      head: ["Form", "How the AAD describes it"],
      rows: [
        ["Gel", "Often water-based. Tends to feel lighter than a lotion."],
        ["Lotion", "The yardstick: a gel tends to feel lighter, a cream is thicker."],
        ["Cream", "Thicker, with more oil than a lotion or gel."],
        ["Ointment", "The thickest of all."],
      ],
    },

    { type: "p",
      x: "Notice the AAD's hedges: \"often,\" \"tends to.\" Its firmest line, a cream's higher oil content, describes creams as a class. A single jar can differ. Your hand can tell you plenty all the same: how a product spreads, whether it leaves a shine, whether you can still feel it a few minutes on, and whether you'd put sunscreen or makeup over it and walk out the door." },

    {
      type: "callout",
      kind: "limit",
      h: "What feel alone can't tell you",
      items: [
        "What is in it. Light is not proof of oil-free, and rich is not proof of more of anything. Ask the ingredient list and the maker.",
        "How it behaves over a day, under sunscreen or makeup.",
        "Whether your skin will get on with it. The back of a hand is not a face, and one try is one try.",
      ],
    },

    { type: "p",
      x: "Which form suits which skin is where the firm rules run out. One of the AAD's dermatologists suggests a cream or ointment for dry skin and, for oily skin, a gel or considering no moisturizer at all [1]. Two other AAD pages say to moisturize even if your skin is oily [2][3]. So \"everyone needs one\" is firmer than the references, and so is \"oily skin should skip it.\" For my own clients a moisturizer is one of four essentials, and in the routines I write, drier skin usually gets a cream and oily or combination skin a lighter gel cream. It varies." },

    { type: "p",
      x: "Between two reasonable textures, what decides is whether you will put it on. Another AAD dermatologist, advising people with very dry skin, says much the same: \"pick a moisturizer you feel comfortable using\" [1]." },

    {
      type: "mistake",
      what: "Reading the formula off your fingertips: \"it feels light, so there's no oil in it,\" or \"it feels rich, so it must do more.\"",
      why: "Texture is the only evidence in your hand, and a rule that holds for creams in general is easy to stretch to one jar.",
      fix: "Report a feeling as a feeling: how it spread, how it looked after the wait, whether you'd wear it. For what is in the jar, turn it around. For how it suits your skin, wear it and watch.",
    },

    {
      type: "try",
      id: "second-look",
      title: "Look again, same window",
      x: "Tilt your hand toward the light, then touch each patch with a clean fingertip.",
      fields: [
        { id: "now", label: "Each patch now: shine, feel, anything on my fingertip", kind: "area" },
        { id: "wear", label: "The one I'd wear tomorrow morning", kind: "choice", opts: ["The thumb side", "The little-finger side", "Both", "Neither"] },
        { id: "open", label: "One thing my hand couldn't tell me, and who or what can", kind: "text" },
      ],
      done: "you have a choice you can give a reason for, and one open question with a name beside it.",
    },

    {
      type: "callout",
      kind: "doctor",
      h: "When dryness is not a moisturizer question",
      x: "Skin that stays dry whatever you put on it, or that is cracked, painful or bleeding, belongs with a dermatologist: the AAD says lasting dryness can have a medical cause [1][4]. So does anything you apply, moisturizer included, that burns, stings or irritates [4]. If a prescribed product is drying your skin, ask whoever prescribed it. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "At an invented counter you try two testers. One vanishes into your hand in seconds. The other leaves a soft shine, and the salesperson calls it \"more nourishing, you can feel it.\" What has your hand established?",
          opts: [
            { x: "The second one moisturizes better.",
              fb: "It's the natural conclusion, and the salesperson is leaning on something real: by the AAD's description a cream is thicker than a lotion or gel, with more oil, and more hydrating for it [1]. But that describes creams as a class. Your hand felt a shine. It didn't show that this tester is a cream, or read what is in it, and \"nourishing\" is not something fingers can measure." },
            { x: "The first is lighter, so it suits oily skin.",
              fb: "Lighter on your hand, yes. \"Suits oily skin\" is two steps further than a hand can go: one about what is in it, one about how your skin will take it. One AAD dermatologist does point oily skin toward a gel [1], which makes this a fair guess to test. It is still a guess." },
            { x: "How each one spread and looked on my hand today.", ok: true,
              fb: "Yes. That is what feel can establish, and it is enough to say which one you would wear. What is in each jar is printed on it. How either suits your skin is a matter of wearing it." },
          ],
        },
        {
          ask: "In another invented example, the gel patch has dried matte and you can't feel it. The cream patch still has a sheen. Tomorrow one goes under sunscreen and out the door by eight. Which?",
          opts: [
            { x: "The gel. I won't wear shine to work.", ok: true,
              fb: "A sound reason: it is about how you will wear it, and you can say it out loud. Notice how your skin feels by mid-afternoon. If the answer is tight, the cream may have a place in your evening." },
            { x: "The cream. My skin feels dry by noon, and I don't mind a sheen.", ok: true,
              fb: "Also sound, and for the same kind of reason: you chose by wear, with your own skin's behavior as the evidence. See how it sits under your sunscreen before you call it the morning one for good." },
            { x: "The cream. Richer is better.",
              fb: "The choice may be fine. The reason isn't one yet. \"Richer\" is what your fingers felt, and \"better\" has to be better at something: for your skin, for your morning, under your sunscreen. Name that and you have a reason." },
          ],
        },
      ],
    },

    {
      type: "shelf",
      stage: "start",
      prompt: "Put your moisturizer on your shelf. If you would wear it tomorrow, that is a reason for Stays. A second one you wouldn't wear in the morning needn't go: it may be your evening one, or it can wait with a question.",
    },
  ],

  takeaway: [
    "Feel tells you how a product spreads, sits and looks. That is enough to choose which one you'll wear.",
    "Feel does not tell you what is in the jar or how your skin will take it over weeks.",
    "\"Everyone needs one\" and \"oily skin should skip it\" are both firmer than the references.",
  ],

  ask: {
    evelyn: "Here are the two I compared and the one I'd wear. Does that fit what you see in my skin, and would you use the other one at all?",
    clinician: "My skin stays dry, cracks or stings whatever I put on it, or a product I was prescribed is drying it out: what should I be using, and should I be seen? Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
  },

  sources: [
    { n: 1, title: "How to pick the right moisturizer for your skin", publisher: "American Academy of Dermatology", url: AAD_PICK },
    { n: 2, title: "Skin care on a budget", publisher: "American Academy of Dermatology", url: AAD_BUDGET },
    { n: 3, title: "How to control oily skin", publisher: "American Academy of Dermatology", url: AAD_OILY },
    { n: 4, title: "Dermatologists' top tips for relieving dry skin", publisher: "American Academy of Dermatology", url: AAD_DRY },
  ],

  // All four AAD pages were opened with curl on 2026-12-14 by the writer of this lesson and read as text.
  // Knowledge files were read in full. The same AAD facts are in research/verified-facts-a.md, section A7.
  claims: [
    { id: "2-2.c1",
      text: "A moisturizer does two jobs, as the American Academy of Dermatology (AAD) describes it: it puts moisture into the skin and keeps water from leaving it [1].",
      was: "Every moisturizer mixes three kinds of ingredients.",
      kind: "research", source: AAD_PICK, checked: TODAY,
      scope: "General. AAD: \"moisturizer — which works by putting moisture into the skin, as well as preventing water from leaving the skin — can describe a number of different products, including lotions, gels, creams, and ointments.\"",
      uncertainty: "How any one product does this depends on what is in it. The old lesson's three kinds (humectants, emollients, occlusives) are described in a review, but no source the research desk could open assigns named ingredients to them (verified-facts-a A7.6), so the taxonomy and its quiz are not taught. Page last updated 1/25/22.",
      status: "verified" },
    { id: "2-2.c2",
      text: "Often water-based. Tends to feel lighter than a lotion.",
      kind: "research", source: AAD_PICK, checked: TODAY,
      scope: "Product forms in general. AAD: \"A gel is often water-based and tends to feel lighter on the skin than a lotion. A cream is thicker and has higher oil content than a lotion and gel, making it more hydrating. An ointment is the thickest of all, making it the most effective in remedying dry skin.\" The cream and ointment rows of the table rest on the same sentences.",
      uncertainty: "\"Often\" and \"tends to\" are the AAD's. A named product can differ from its form. The AAD's results words (\"more hydrating\", \"most effective\") are left out of the table.",
      status: "verified" },
    { id: "2-2.c3",
      text: "The yardstick: a gel tends to feel lighter, a cream is thicker.",
      kind: "research", source: AAD_PICK, checked: TODAY,
      scope: "The lotion row. The AAD gives lotion no description of its own; it describes the gel and the cream by comparison with it (a gel \"tends to feel lighter on the skin than a lotion\"; a cream \"is thicker and has higher oil content than a lotion and gel\"). The row reports those two comparisons and nothing else.",
      uncertainty: "\"Yardstick\" is the lesson's word. An earlier wording, \"Heavier than a gel, lighter than a cream\", sat under the heading \"How the AAD describes it\" but was the writer's inference, and it turned the AAD's \"thicker\" into a claim about feel.",
      status: "verified" },
    { id: "2-2.c4",
      text: "Its firmest line, a cream's higher oil content, describes creams as a class.",
      kind: "research", source: AAD_PICK, checked: TODAY,
      scope: "AAD: \"A cream is thicker and has higher oil content than a lotion and gel\".",
      uncertainty: "The AAD says this of creams compared with lotions and gels, and of nothing else: it does not say an ointment holds more oil, or that thickness tracks oil in general. An earlier wording, \"Thicker usually means more oil in the mix\", went past the page. The sentence that follows, \"A single jar can differ\", is the lesson's caution and is recorded in 2-2.c5.",
      status: "verified" },
    { id: "2-2.c5",
      text: "Light is not proof of oil-free, and rich is not proof of more of anything.",
      kind: "practice", source: FACTS, checked: TODAY,
      scope: "The lesson's central caution, which also carries the sentence \"A single jar can differ\". verified-facts-a.md A7.2 records that the AAD page does not say what the feel of a product tells you about what is in it.",
      uncertainty: "A caution, not a finding: no source was opened that tests how well texture predicts what is in an individual product.",
      status: "pending-source" },
    { id: "2-2.c6",
      text: "Put a dab of each on the back of one hand, a thumb's width apart, and spread each into its own small patch.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The exercise. The owner's note for this lesson: two textures in the same light on the back of the hand.",
      uncertainty: "The back of a hand shows texture, not tolerance, and the lesson says so. It uses products the student already owns and tells them to leave anything prescribed out. No amount and no waiting time is given: the reading is the wait.",
      status: "pending-evelyn" },
    { id: "2-2.c7",
      text: "The back of a hand is not a face, and one try is one try.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A line for her to approve, from the plan's \"what touch cannot establish\".",
      uncertainty: "Common sense, not a sourced finding.",
      status: "pending-evelyn" },
    { id: "2-2.c8",
      text: "One of the AAD's dermatologists suggests a cream or ointment for dry skin and, for oily skin, a gel or considering no moisturizer at all [1].",
      was: "Oily skin: a light gel. Dry skin: a richer cream. Everyone needs one.",
      kind: "research", source: AAD_PICK, checked: TODAY,
      scope: "General guidance reported from named dermatologists. AAD: \"So, somebody with dry skin is going to want to start with a cream or ointment and bypass lotions altogether.\" \"Oily skin: For some people, too much moisturizer can clog pores and lead to acne [...] Dr. Clark recommends considering skipping the moisturizer or opt for a gel, which is lighter than other types of moisturizer.\"",
      uncertainty: "Both suggestions are one dermatologist's on the page (Jason A. Clark, MD), so the lesson says \"one of the AAD's dermatologists\", not the AAD. The same page tells people with combination skin to moisturize the dry areas and skip the oily ones, and says a dermatologist can give more exact advice. The lesson does not turn any of it into a rule for the student.",
      status: "verified" },
    { id: "2-2.c9",
      text: "Two other AAD pages say to moisturize even if your skin is oily [2][3].",
      kind: "research", source: AAD_BUDGET, checked: TODAY,
      scope: "AAD, Skin care on a budget: \"Remember to moisturize your face, body, and lips, even if you have oily skin.\" AAD, How to control oily skin: \"DO apply moisturizer after cleansing. Although you have oily skin, it is still important to apply moisturizer to keep your skin hydrated.\"",
      uncertainty: "So the AAD's own pages disagree, and the lesson does not settle it. A fourth AAD page (Face washing 101) says to apply moisturizer \"if your skin is dry or itchy\". Pages last updated 11/6/26 and 9/3/24.",
      status: "verified" },
    { id: "2-2.c10",
      text: "So \"everyone needs one\" is firmer than the references, and so is \"oily skin should skip it.\"",
      kind: "research", source: AAD_OILY, checked: TODAY,
      scope: "The lesson's reading of the three pages quoted in 2-2.c8 and 2-2.c9.",
      uncertainty: "An editorial conclusion, not a sentence from the AAD. Evelyn has not said why oily skin still gets a moisturizer in her routines; if she holds that everyone needs one, that is hers to state.",
      status: "verified" },
    { id: "2-2.c11",
      text: "For my own clients a moisturizer is one of four essentials",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "Her answer to \"Do I need everything you recommended, or what should I start with?\": \"we can absolutely start with the essentials: cleanser, hydrator, moisturizer, and SPF\".",
      uncertainty: "Said to a client working with a budget. Lesson 3-2 quotes the list in full; this lesson only counts it.",
      status: "verified" },
    { id: "2-2.c12",
      text: "in the routines I write, drier skin usually gets a cream and oily or combination skin a lighter gel cream. It varies.",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "A paraphrase of her typed routines: for dry skin, a cream in the morning and at night; for oily or combination skin, a gel cream; and \"Sometimes its mixed around really varies\". \"Lighter\" is from her product description of that gel cream, \"A lightweight gel cream\" (knowledge/product-descriptions.json); the word is there because \"gel cream\" is not one of the four forms in the table.",
      uncertainty: "Her notes group skin as \"dry/normal\" and \"oily/combo/normal\"; the course does not use that word. Her morning line for oily skin reads \"barrier gel cream or mineral SPF or brilliant\", which may mean the gel cream is sometimes left out in the morning; her night routine for oily skin ends with it. The products are hers and are not named here.",
      status: "verified" },
    { id: "2-2.c13",
      text: "Between two reasonable textures, what decides is whether you will put it on.",
      kind: "script", source: ACNE, checked: TODAY,
      scope: "The lesson's premise, written for her to approve. Her own line nearby: \"Consistency is more important than using an excessive number of products.\"",
      uncertainty: "Not her words. The AAD says the equivalent about sunscreen (\"The best type of sunscreen is the one you will use consistently\"), not about moisturizer.",
      status: "pending-evelyn" },
    { id: "2-2.c14",
      text: "Another AAD dermatologist, advising people with very dry skin, says much the same: \"pick a moisturizer you feel comfortable using\" [1].",
      kind: "research", source: AAD_PICK, checked: TODAY,
      scope: "People with excessively dry skin. AAD, reporting Samer Jaber, MD: \"Then, pick a moisturizer you feel comfortable using at least twice a day.\"",
      uncertainty: "The quotation stops before \"at least twice a day\", a frequency for very dry skin that the lesson does not carry. On the page this is his second step (the first is choosing a cleanser), so the lesson no longer says he \"starts\" there.",
      status: "verified" },
    { id: "2-2.c15",
      text: "Skin that stays dry whatever you put on it, or that is cracked, painful or bleeding, belongs with a dermatologist: the AAD says lasting dryness can have a medical cause [1][4].",
      kind: "research", source: AAD_DRY, checked: TODAY,
      scope: "General. AAD, dry skin tips: \"If you continue to have dry skin after trying the top tips that dermatologists recommend, it’s time to see a board-certified dermatologist. Your overly dry skin may be due to an underlying medical condition\". AAD, moisturizer page: if dryness \"gets worse and becomes painful, cracked, bleeding, stinging, or very irritating, he says to make an appointment with a dermatologist.\"",
      uncertainty: "The AAD names conditions; the lesson names none. Neither page says how long to try home care first. Dry skin page last updated 1/2/26.",
      status: "verified" },
    { id: "2-2.c16",
      text: "So does anything you apply, moisturizer included, that burns, stings or irritates [4].",
      kind: "research", source: AAD_DRY, checked: TODAY,
      scope: "AAD: \"Does anything you apply to your skin (including moisturizer) cause burning, stinging, or irritation? Tell your dermatologist.\"",
      uncertainty: "Evelyn's hard lines hand a reaction, rash, burning or swelling to her personally; for a student who is not her client the course sends it to a doctor.",
      status: "verified" },
    { id: "2-2.c17",
      text: "If a prescribed product is drying your skin, ask whoever prescribed it.",
      kind: "practice", source: HARD, checked: TODAY,
      scope: "Routing only. Her hard lines hand every prescription question to her or to a doctor.",
      uncertainty: "The AAD's dry-skin page lists products to stop using while skin is very dry, retinoids among them; the lesson does not repeat that list, because it would tell a student to stop a prescription.",
      status: "pending-evelyn" },
    { id: "2-2.c18",
      text: "Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
      kind: "practice", source: GUIDES, checked: TODAY,
      scope: "The emergency line already used in the owner's skin guides and in lessons 3-1 and 3-2, repeated word for word.",
      uncertainty: "Not reviewed by a clinician for this course.",
      status: "pending-evelyn" },
    { id: "2-2.c19",
      text: "One AAD dermatologist does point oily skin toward a gel [1], which makes this a fair guess to test.",
      kind: "research", source: AAD_PICK, checked: TODAY,
      scope: "Option feedback in the check. Same sentence as 2-2.c8. The counter, the testers and the salesperson are invented.",
      uncertainty: "As 2-2.c8.",
      status: "verified" },
    { id: "2-2.c20",
      text: "If the answer is tight, the cream may have a place in your evening.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "Option feedback written for her to approve: a second texture can be kept for another time of day.",
      uncertainty: "Not her words and not sourced. \"May\" is deliberate; tightness is not explained or diagnosed.",
      status: "pending-evelyn" },
    { id: "2-2.c21",
      text: "If you would wear it tomorrow, that is a reason for Stays. A second one you wouldn't wear in the morning needn't go: it may be your evening one, or it can wait with a question.",
      kind: "script", source: CONTRACT, checked: TODAY,
      scope: "A new line for her to approve, using the Shelf Edit's definitions (contract, section 10): Stays is something already serving a clear purpose, and Goes refers to shopping.",
      uncertainty: "The definitions are a proposal built on her words \"what stays, what goes and what waits\".",
      status: "pending-evelyn" },
    { id: "2-2.c22",
      text: "by the AAD's description a cream is thicker than a lotion or gel, with more oil, and more hydrating for it [1].",
      kind: "research", source: AAD_PICK, checked: TODAY,
      scope: "Option feedback in the check, said of creams as a class. AAD: \"A cream is thicker and has higher oil content than a lotion and gel, making it more hydrating.\"",
      uncertainty: "\"More hydrating\" is the AAD's phrase for a class of product. It is repeated once, attributed, because it is the reason the tempting answer is tempting; the lesson says it of no product and keeps it out of the table. The invented tester is not said to be a cream.",
      status: "verified" },
  ],

  approve: [
    "Take two things from your shelf to the brightest window you have: two moisturizers if you own two, or a moisturizer and your sunscreen, or one jar and a patch of bare skin. Put a dab of each on the back of one hand, a thumb's width apart, and spread each into its own small patch.",
    "You are going to read while they settle, then look again in the same light.",
    "Name each patch, then give a first answer. Leave anything prescribed out. If nothing is within reach, read on and come back with the jars.",
    "Notice the AAD's hedges: \"often,\" \"tends to.\" Its firmest line, a cream's higher oil content, describes creams as a class. A single jar can differ.",
    "Your hand can tell you plenty all the same: how a product spreads, whether it leaves a shine, whether you can still feel it a few minutes on, and whether you'd put sunscreen or makeup over it and walk out the door.",
    "Light is not proof of oil-free, and rich is not proof of more of anything. Ask the ingredient list and the maker.",
    "The back of a hand is not a face, and one try is one try.",
    "Which form suits which skin is where the firm rules run out.",
    "So \"everyone needs one\" is firmer than the references, and so is \"oily skin should skip it.\"",
    "For my own clients a moisturizer is one of four essentials, and in the routines I write, drier skin usually gets a cream and oily or combination skin a lighter gel cream. It varies.",
    "Between two reasonable textures, what decides is whether you will put it on.",
    "Report a feeling as a feeling: how it spread, how it looked after the wait, whether you'd wear it. For what is in the jar, turn it around. For how it suits your skin, wear it and watch.",
    "Tilt your hand toward the light, then touch each patch with a clean fingertip.",
    "If a prescribed product is drying your skin, ask whoever prescribed it.",
    "A sound reason: it is about how you will wear it, and you can say it out loud. Notice how your skin feels by mid-afternoon. If the answer is tight, the cream may have a place in your evening.",
    "See how it sits under your sunscreen before you call it the morning one for good.",
    "The choice may be fine. The reason isn't one yet.",
    "Put your moisturizer on your shelf. If you would wear it tomorrow, that is a reason for Stays. A second one you wouldn't wear in the morning needn't go: it may be your evening one, or it can wait with a question.",
    "Here are the two I compared and the one I'd wear. Does that fit what you see in my skin, and would you use the other one at all?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "counter",
      shot: "Two dabs, one window. Top-down and close on the back of one hand resting on a plain counter, the window to the left and its edge just inside the frame so the light source can be seen. The other hand puts down a dab of a gel and a dab of a cream a thumb's width apart, then spreads each with one fingertip into its own small patch. No overhead light. Must stay visible: both patches, side by side, for the whole shot.",
      length: "0:30",
      teaches: "Two textures can only be compared in the same light, on the same skin, at the same moment.",
      needs: ["A gel and a cream decanted into unmarked jars", "Evelyn's consent to film her hands", "Her choice of which two textures to show"] },
    { setup: "counter",
      shot: "The second look. Same frame and the same daylight, filmed within the same hour. The hand tilts slowly toward the window and back, so that any sheen catches and goes. A clean fingertip touches the first patch and is turned to the lens, then the second. No clock in frame and no waiting time on screen.",
      length: "0:25",
      teaches: "What feel and sight can report after the wait: shine, residue, whether it can still be felt.",
      needs: "The same hand, products and light as the first shot" },
    { setup: "counter",
      shot: "The jar turned around. Three-quarter angle on the two unmarked jars. One hand lifts the cream, rubs a little between finger and thumb at the edge of frame, then turns the jar so a prop ingredient list faces the lens and rests a fingertip beside it. Hold six seconds on the list.",
      length: "0:20",
      teaches: "Fingers report a feeling; what is in the jar is a question for its label and its maker.",
      needs: "A prop back label with a fictional ingredient list, no real brand" },
  ],

  changed: "The old card taught that every moisturizer mixes three kinds of ingredients, sorted named ingredients into them, and ended on \"Everyone needs one\"; no source the research desk could open assigns ingredients to those groups, and the AAD's own pages disagree about oily skin, so both are gone. The new lesson is a reading wrapped around a comparison of two patches on the back of the hand: the student chooses by how each would wear and names what feel cannot establish. The AAD's forms and its advice by dryness are kept, attributed and hedged.",
};
