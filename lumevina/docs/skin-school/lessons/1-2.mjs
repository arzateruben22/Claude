// Skin School, lesson 1-2 (free): two dated observations of the student's own skin, and no skin type.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The opening case is the old lesson's own quiz question (forehead and nose shiny, so "Combination") with a second
// morning added that contradicts it. The face and both mornings are fictional and say so; they match the
// observation-log figure, which was drawn for this lesson.
//
// How Evelyn reads skin type is unanswered (research/knowledge.md, gap 2). Her only words here are the last two of
// her typed note on routines by skin type, "really varies" (knowledge/concerns/breakouts-and-acne.md). The hour's
// wait is the figure's and the writer's, not hers, and no reference describes a wash-and-wait test: it is offered as
// a way to notice, marked pending. Everything else in her first person is a script: see `approve`.
//
// Saved work lives under these block ids: quiz, morning-one, morning-two, check, and the shelf block at stage "start".

const AAD_BUDGET = "https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget";
const AAD_WINTER = "https://www.aad.org/public/everyday-care/skin-care-basics/care/winter-skin-survival-kit";
const AAD_DRY_CAUSES = "https://www.aad.org/public/diseases/a-z/dry-skin-causes";
const AAD_MAKEUP = "https://www.aad.org/public/everyday-care/skin-care-basics/care/how-to-remove-makeup";
const AAD_OILY = "https://www.aad.org/public/everyday-care/skin-care-basics/dry/oily-skin";
const AAD_DRY_TIPS = "https://www.aad.org/public/everyday-care/skin-care-basics/dry/dermatologists-tips-relieve-dry-skin";
const AAD_HIVES = "https://www.aad.org/public/diseases/a-z/hives-overview";
const FDA_ALLERGENS = "https://www.fda.gov/cosmetics/cosmetic-ingredients/allergens-cosmetics";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const FIGURES = "docs/skin-school/figures/README.md";
const GUIDES = "scripts/journal-articles.mjs";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const OLD = "docs/school/curriculum.js";
const TODAY = "2026-12-14";

export default {
  id: "1-2",
  title: "Two mornings, side by side",
  format: "exercise",
  minutes: 9,
  skill: "Describe what you see on your skin an hour after washing, without turning it into a permanent label.",
  dek: "One invented face, an hour after washing, on a Monday and again on a Thursday. The mornings disagree. You practice writing down what you see, with a date, and leaving the type line blank.",
  lede: "Monday morning, an hour after washing, nothing on her face yet. A woman leans toward the bathroom mirror and sees shine across her forehead and down her nose. Her cheeks feel comfortable. She has taken enough online quizzes to know which box comes next. She is invented, and so is her Monday. Before you see her Thursday, check the box the quiz would.",

  body: [
    {
      type: "case",
      id: "quiz",
      title: "The quiz question",
      fiction: "A fictional face and two fictional mornings, written for this lesson.",
      scene: "<strong>Monday, one hour after washing.</strong> Forehead and nose: shine. Cheeks: comfortable.",
      steps: [
        {
          ask: "What is her skin type?",
          opts: [
            { x: "Oily.",
              fb: "You went with the loudest thing on the card, the shine, and that is how most of us read a face. It leaves the cheeks out. It also turns one hour of one Monday into a fact about a person." },
            { x: "Combination.",
              fb: "That is the box the quiz wants, and I can see why: two zones doing different things. Look at the card again, though. One dermatology reference describes combination skin as dry in some areas and oily in others [1], and nothing on Monday's card is dry. The label has already added something nobody saw." },
            { x: "Fine as it is. A little shine isn't a type.",
              fb: "A humane answer. It answers a different question from the one the quiz asked: whether to worry, not what to call it. I can't settle that one from a card either. Keep the instinct anyway." },
            { x: "I can't tell from one morning.",
              fb: "Same here. One card is one observation: a place, a time and what was there. It doesn't show what she washed with, what the weather was doing, or what Tuesday looked like." },
          ],
          then: "<strong>Thursday, one hour after washing.</strong> Same face, same sink, same towel. Forehead and nose: no shine. Cheeks: felt tight.",
        },
        {
          ask: "Two cards now. What goes on the skin type line?",
          opts: [
            { x: "Combination. Monday was the real one.",
              fb: "You've kept the card that fits the label and set aside the one that doesn't. That is what a label does once it is written down: new evidence gets sorted into fits and flukes. Thursday happened to the same face." },
            { x: "Dry. Thursday shows what's underneath.",
              fb: "The tightness is a real observation and belongs on the card. \"Underneath\" is the word I'd question. It makes Thursday the truth and Monday a mask, and nothing on either card ranks them." },
            { x: "Nothing yet. Keep both cards.",
              fb: "That's where I'd leave it. Two honest observations that disagree are worth more than one label that hides the disagreement. The line stays blank and the cards keep their dates." },
            { x: "I'd ask what changed between Monday and Thursday.",
              fb: "The best question on the page. The heating came on, she borrowed a different cleanser, she tried something new on Wednesday night: any of those could matter, and none of them is a skin type." },
          ],
        },
      ],
      save: { prompt: "Has a quiz, a sales counter or your own mirror given you a skin type? Write it, and what you saw that made it stick." },
    },

    {
      type: "fig",
      name: "observation-log",
      cap: "One fictional face, two mornings, each looked at one hour after washing. The observations differ, so the line for skin type stays blank.",
      alt: "Two observation cards for the same fictional face. On Monday the chart marks shine on the forehead and nose and comfortable cheeks. On Thursday it marks no shine and cheeks that felt tight. The skin type line on both cards is blank.",
    },

    { type: "p",
      x: "A skin type starts life as a description. The American Academy of Dermatology gives five, each by look and feel: sensitive skin may sting or burn after a product, dry skin is flaky, itchy or rough, oily skin is shiny and greasy, combination skin is dry in some areas and oily in others, and the fifth is skin that is clear and not sensitive [1]. Each of those is something you could see or feel on one particular morning. The trouble starts when a morning gets promoted to a permanent fact." },

    { type: "p",
      x: "Mornings differ for ordinary reasons. Cold air outside and heated air inside can leave anyone's skin dry and itchy [2]. A wash that takes too much of the skin's own oil can leave it feeling tight [3], and one that is too harsh can irritate skin and trigger more oil [4]. Over the years, skin makes less oil [5]. My own notes sort my routines into two rough groups, for drier skin and for oilier or combination skin, and then end on two words: \"really varies.\"" },

    {
      type: "steps",
      title: "One way to look",
      items: [
        { h: "Wash as you usually do.", x: "Change nothing today." },
        { h: "Put nothing on, if you can.", x: "If you use anything prescribed, or an hour bare would be uncomfortable, apply your usual and note it on the card." },
        { h: "Wait an hour, indoors.", x: "You have no sunscreen on. Leave your face alone." },
        { h: "Look by a window, then touch.", x: "Forehead, nose, cheeks, chin. One clean fingertip." },
        { h: "Write what, and where.", x: "\"Shine on my nose.\" \"Cheeks felt tight.\" No type, no cause. Then your usual routine." },
      ],
      note: "A way to notice, not a test, and not a habit: dermatologists advise moisturizing while skin is still damp [1]. The hour is a round number.",
    },

    {
      type: "try",
      id: "morning-one",
      title: "Your first card",
      x: "Date it first. If it isn't morning, or you washed hours ago, write the card anyway and say so. An honest evening card beats a remembered morning.",
      fields: [
        { id: "when", label: "Date, and how long since I washed", kind: "text" },
        { id: "on", label: "What was on my skin", kind: "text" },
        { id: "saw", label: "What I saw or felt, and where", kind: "area" },
        { id: "around", label: "What was different yesterday: weather, sleep, products", kind: "text" },
      ],
      done: "every line says what and where, and none names a type.",
    },

    {
      type: "try",
      id: "morning-two",
      title: "A different morning",
      x: "Come back for this one, a few days on or in different weather. Same wash, same hour, same window.",
      fields: [
        { id: "when", label: "Date, and how long since I washed", kind: "text" },
        { id: "saw", label: "What I saw or felt, and where", kind: "area" },
        { id: "around", label: "What was different this time", kind: "text" },
        { id: "compare", label: "What matched the first card, and what didn't", kind: "area" },
      ],
      done: "both cards are dated and you can say what matched.",
    },

    {
      type: "mistake",
      what: "Shopping for the label. One shiny morning becomes \"I'm oily,\" and the next three purchases are for oily skin.",
      why: "Shelves, quizzes and product names are sorted by type, so a type feels like the price of admission.",
      fix: "Put a date and a place on it before you act: \"Monday, forehead and nose, shine at one hour.\" If a second card on another day agrees, you have a pattern you can describe to someone. If it doesn't, you have a reason to wait.",
    },

    {
      type: "callout",
      kind: "doctor",
      h: "When the line is someone else's to fill",
      x: "If you aren't sure of your skin type, the Academy says to talk with a board-certified dermatologist before starting a routine [1], and to tell one about anything that burns or stings going on [6]. Your cards are what to bring. A rash, hives or swelling is not a skin type: it goes to a doctor. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911 [7][8].",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "A friend texts: \"My skin has gone so dry lately. What should I buy?\" What do you send back first?",
          opts: [
            { x: "The name of a moisturizer I like.",
              fb: "Kind, and quick. But \"dry\" is her label, and you don't know what she is looking at. Flakes beside her nose, tightness after washing and a rough patch on one cheek are three different things to describe, and none of them is in her text yet." },
            { x: "\"What do you see, where, and since when?\"", ok: true,
              fb: "Yes. Three questions and no products. Whatever she answers will be more use to her, and to anyone she asks, than the word \"dry.\"" },
            { x: "\"You're probably dehydrated, not dry.\"",
              fb: "That distinction is all over skin videos, so it sounds like the better-informed reply. It swaps her label for another on the same evidence, and her text holds none yet. If there is a difference that matters for her, it will show up in what she sees." },
          ],
        },
        {
          ask: "Your own two cards agree: flaking beside your nose on both mornings, and nowhere else. What have you learned?",
          opts: [
            { x: "I have dry skin.",
              fb: "Two cards agreeing is real evidence, and it is evidence about one small place. \"Dry skin\" paints the whole face with it, and your cards say the rest of your face did something else." },
            { x: "Something repeatable is happening beside my nose.", ok: true,
              fb: "Yes: a pattern with an address. It is specific enough to describe to someone who can look at it. If it burns, stings or doesn't ease, that someone is a dermatologist [6]." },
            { x: "Nothing. Two mornings is too few.",
              fb: "Careful, and a little hard on yourself. Two cards can't give you a type. They can give you a pattern in one place, and you have one." },
          ],
        },
      ],
    },

    {
      type: "shelf",
      stage: "start",
      prompt: "Add one product, from your shelf or your cart, that you chose for a skin type, or failing that the one you use most. Decide: stays, goes or waits. Go by what it does for you, not by the word on its front. If you can't say yet, it waits, and you write what you'd want to see first.",
    },
  ],

  takeaway: [
    "Write what you saw, where and when. A type is a conclusion; a dated card is evidence.",
    "Two mornings can disagree. Keep both cards and leave the type line blank.",
    "Burning, stinging, a rash or swelling is a doctor's question, not a skin type.",
  ],

  ask: {
    evelyn: "Here are my two cards, a few days apart. What do you notice, and what else would you want to know?",
    clinician: "I'm not sure of my skin type, and some products burn or sting when I put them on. Here is what I see an hour after washing on two different days. What would you want to look at? Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
  },

  sources: [
    { n: 1, title: "Skin care on a budget", publisher: "American Academy of Dermatology", url: AAD_BUDGET },
    { n: 2, title: "Your winter skin survival kit", publisher: "American Academy of Dermatology", url: AAD_WINTER },
    { n: 3, title: "How to remove makeup: Dermatologists' tips for healthy skin", publisher: "American Academy of Dermatology", url: AAD_MAKEUP },
    { n: 4, title: "How to control oily skin", publisher: "American Academy of Dermatology", url: AAD_OILY },
    { n: 5, title: "Dry skin: Who gets and causes", publisher: "American Academy of Dermatology", url: AAD_DRY_CAUSES },
    { n: 6, title: "Dermatologists' top tips for relieving dry skin", publisher: "American Academy of Dermatology", url: AAD_DRY_TIPS },
    { n: 7, title: "Hives: FAQs", publisher: "American Academy of Dermatology", url: AAD_HIVES },
    { n: 8, title: "Allergens in Cosmetics", publisher: "U.S. Food and Drug Administration", url: FDA_ALLERGENS },
  ],

  // All eight pages were opened with curl on 2026-12-14 and the quoted words were read on the page. Her notes were read in full.
  claims: [
    { id: "1-2.c1",
      text: "The American Academy of Dermatology gives five, each by look and feel: sensitive skin may sting or burn after a product, dry skin is flaky, itchy or rough, oily skin is shiny and greasy, combination skin is dry in some areas and oily in others, and the fifth is skin that is clear and not sensitive [1].",
      was: "Four types: dry, oily, combination (an oily T-zone) and normal.",
      kind: "research", source: AAD_BUDGET, checked: TODAY,
      scope: "General descriptions, not diagnoses. AAD, under \"Skin types\": \"Sensitive skin may sting or burn after product use\", \"Dry skin is flaky, itchy, or rough\", \"Oily skin is shiny and greasy\", \"Combination skin is dry in some areas and oily in others\". The fifth line on the page names its type with a word this course does not use for skin, followed by \"skin is clear and not sensitive\". Page last updated 11/6/26.",
      uncertainty: "The AAD presents these as types of skin. Reading them as descriptions of a morning is this lesson's use of them, not the AAD's.",
      status: "verified" },
    { id: "1-2.c2",
      text: "Each of those is something you could see or feel on one particular morning. The trouble starts when a morning gets promoted to a permanent fact.",
      was: "Type is how much oil you make; condition is what's happening now.",
      kind: "script", source: ACNE, checked: TODAY,
      scope: "The lesson's argument, in Evelyn's first person. It leans on her own note that her routines by skin type are \"mixed around\" and \"really varies\", and on the AAD describing types by look and feel.",
      uncertainty: "How she reads skin type, and whether she would say a type is ever settled, is unanswered (research/knowledge.md, gap 2). The old definition by oil output had no source and is cut.",
      status: "pending-evelyn" },
    { id: "1-2.c3",
      text: "Cold air outside and heated air inside can leave anyone's skin dry and itchy [2].",
      kind: "research", source: AAD_WINTER, checked: TODAY,
      scope: "Cold climates in winter. AAD: \"Cold air outside, hot air inside, and dry air everywhere can disrupt the skin’s barrier in the winter. And that can mean dry, itchy skin for everyone\". Page last updated 5/27/21.",
      uncertainty: "\"Can\". The page is about winter; the AAD's summer page says sun, pools and air-conditioning can dry skin too.",
      status: "verified" },
    { id: "1-2.c4",
      text: "A wash that takes too much of the skin's own oil can leave it feeling tight [3], and one that is too harsh can irritate skin and trigger more oil [4].",
      kind: "research", source: AAD_MAKEUP, checked: TODAY,
      scope: "General. AAD, How to remove makeup: \"Skin might feel tight and dry after removing makeup or cleansing if you remove too much of your skin’s natural oils and damage your skin barrier.\" AAD, How to control oily skin: \"using a face wash that is too harsh can irritate your skin and trigger increased oil production.\" Pages last updated 12/3/26 and 9/3/24.",
      uncertainty: "\"Might\" and \"can\". Neither page says how to tell these causes from any other, and the lesson does not ask the student to.",
      status: "verified" },
    { id: "1-2.c5",
      text: "Over the years, skin makes less oil [5].",
      kind: "research", source: AAD_DRY_CAUSES, checked: TODAY,
      scope: "General. AAD: \"With age, our skin produces less sebum, an oil that keeps skin soft and youthful. By your 40s, the amount of sebum your body makes drops dramatically.\"",
      uncertainty: "A statement about people in general, from a page on who gets very dry skin. It says nothing about any one person's skin at any one age.",
      status: "verified" },
    { id: "1-2.c6",
      text: "My own notes sort my routines into two rough groups, for drier skin and for oilier or combination skin, and then end on two words: \"really varies.\"",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her typed answer on morning routines. She describes one routine for \"dry/normal skin clients\" and one for \"oily/combo/normal\", then writes: \"Sometimes its mixed around really varies\". The lesson quotes the last two words.",
      uncertainty: "She wrote it about her routines, not about reading skin type, and her note uses a word for skin that this course does not. The sentence around the two quoted words is a script.",
      status: "verified" },
    { id: "1-2.c7",
      text: "The hour is a round number.",
      was: "The test: cleanse, apply nothing, look at one hour. Check again every few months.",
      kind: "practice", source: FIGURES, checked: TODAY,
      scope: "The wash-and-wait look. The hour comes from the old lesson and from the observation-log figure (\"One hour after washing\"), whose notes say: \"The hour is this drawing's, not hers.\"",
      uncertainty: "No AAD page describes a bare-face or wash-and-wait test (verified-facts-a.md, A8.2, searched 31 AAD articles). Whether Evelyn would have a student look this way, and after how long, is for her to say. \"Check again every few months\" had no source and is cut.",
      status: "pending-evelyn" },
    { id: "1-2.c8",
      text: "A way to notice, not a test, and not a habit: dermatologists advise moisturizing while skin is still damp [1].",
      kind: "research", source: AAD_BUDGET, checked: TODAY,
      scope: "General. AAD: \"Get the most from your moisturizer by applying it to damp skin.\"",
      uncertainty: "So an hour with nothing on departs from the AAD's general advice, which is why the lesson calls it a one-off look and not a habit.",
      status: "verified" },
    { id: "1-2.c9",
      text: "If you use anything prescribed, or an hour bare would be uncomfortable, apply your usual and note it on the card.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course rule that no lesson asks a student to stop or change prescribed or supervised care, applied to this exercise. \"Wait an hour, indoors. You have no sunscreen on.\" follows Evelyn's rule that SPF goes on every morning (knowledge/routine.md), and the last step ends \"Then your usual routine.\" so that the hour without sunscreen has an end.",
      uncertainty: "Written for the course, not taken from her notes.",
      status: "pending-evelyn" },
    { id: "1-2.c10",
      text: "If you aren't sure of your skin type, the Academy says to talk with a board-certified dermatologist before starting a routine [1], and to tell one about anything that burns or stings going on [6].",
      was: "An oily T-zone with drier cheeks is combination.",
      kind: "research", source: AAD_BUDGET, checked: TODAY,
      scope: "General. AAD: \"If you’re not sure about your skin type, talk with a board-certified dermatologist before starting any skin care routine.\"",
      uncertainty: "The AAD is the dermatologists' association and recommends its members throughout. The old quiz handed the learner a type; this replaces the verdict with the reference's own answer.",
      status: "verified" },
    { id: "1-2.c11",
      text: "Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911 [7][8].",
      kind: "practice", source: GUIDES, checked: TODAY,
      scope: "The emergency line used in the owner's skin guides and in lessons 3-1 and 3-2, repeated word for word. Behind it: AAD, Hives: \"Go to urgent care or the nearest emergency room if you have any of the following: Swelling on your face, inside your mouth, or in your throat; Problems swallowing or breathing\". FDA, Allergens in Cosmetics: \"If anaphylaxis symptoms occur, call 911 and seek medical attention immediately.\"",
      uncertainty: "The AAD says urgent care or an emergency room where this line says 911; the line errs toward the faster route. Not reviewed by a clinician for this course.",
      status: "pending-evelyn" },
    { id: "1-2.c12",
      text: "Two honest observations that disagree are worth more than one label that hides the disagreement.",
      was: "Your forehead and nose shine by noon but your cheeks feel tight. Your skin type is most likely: Combination.",
      kind: "script", source: OLD, checked: TODAY,
      scope: "Feedback in the opening case, which reuses the old quiz's scenario and adds a second morning. Written for Evelyn to approve.",
      uncertainty: "Her own view of a single observation against a type is not written anywhere in knowledge/.",
      status: "pending-evelyn" },
    { id: "1-2.c13",
      text: "One dermatology reference describes combination skin as dry in some areas and oily in others [1], and nothing on Monday's card is dry.",
      kind: "research", source: AAD_BUDGET, checked: TODAY,
      scope: "AAD: \"Combination skin is dry in some areas and oily in others\". Monday's fictional card reads shine on the forehead and nose, comfortable cheeks.",
      uncertainty: "Other references may define combination skin more loosely. The point made is only that the label adds something the card does not show.",
      status: "verified" },
    { id: "1-2.c14",
      text: "If it burns, stings or doesn't ease, that someone is a dermatologist [6].",
      kind: "research", source: AAD_DRY_TIPS, checked: TODAY,
      scope: "Dry skin that persists. AAD: \"If you continue to have dry skin after trying the top tips that dermatologists recommend, it’s time to see a board-certified dermatologist.\"",
      uncertainty: "The AAD gives no length of time to try home care first, and the lesson gives none. Burning and stinging come from the same page's line \"Does anything you apply to your skin (including moisturizer) cause burning, stinging, or irritation? Tell your dermatologist.\" That line is about what a product does going on; the lesson applies it to the patch. Itching was in the draft and is not in that passage, so it was taken out.",
      status: "verified" },
    { id: "1-2.c15",
      text: "Go by what it does for you, not by the word on its front.",
      kind: "script", source: CONTRACT, checked: TODAY,
      scope: "The Shelf Edit prompt for this lesson. Stays, goes and waits are Evelyn's words (knowledge/client-questions/cq-routine.md); the definitions are the course's proposal (contract, section 10).",
      uncertainty: "A new instruction for her to approve.",
      status: "pending-evelyn" },
  ],

  approve: [
    "Before you see her Thursday, check the box the quiz would.",
    "That is the box the quiz wants, and I can see why: two zones doing different things.",
    "Same here. One card is one observation: a place, a time and what was there.",
    "I can't settle that one from a card either.",
    "That's where I'd leave it. Two honest observations that disagree are worth more than one label that hides the disagreement.",
    "\"Underneath\" is the word I'd question.",
    "A skin type starts life as a description.",
    "Each of those is something you could see or feel on one particular morning. The trouble starts when a morning gets promoted to a permanent fact.",
    "Mornings differ for ordinary reasons.",
    "My own notes sort my routines into two rough groups, for drier skin and for oilier or combination skin, and then end on two words:",
    "Wash as you usually do. Change nothing today.",
    "Put nothing on, if you can.",
    "Wait an hour, indoors. You have no sunscreen on. Leave your face alone.",
    "Look by a window, then touch. Forehead, nose, cheeks, chin. One clean fingertip.",
    "Write what, and where. \"Shine on my nose.\" \"Cheeks felt tight.\" No type, no cause. Then your usual routine.",
    "If you use anything prescribed, or an hour bare would be uncomfortable, apply your usual and note it on the card.",
    "A way to notice, not a test, and not a habit: dermatologists advise moisturizing while skin is still damp [1]. The hour is a round number.",
    "Date it first. If it isn't morning, or you washed hours ago, write the card anyway and say so. An honest evening card beats a remembered morning.",
    "Come back for this one, a few days on or in different weather. Same wash, same hour, same window.",
    "Put a date and a place on it before you act: \"Monday, forehead and nose, shine at one hour.\" If a second card on another day agrees, you have a pattern you can describe to someone. If it doesn't, you have a reason to wait.",
    "Your cards are what to bring.",
    "A rash, hives or swelling is not a skin type: it goes to a doctor.",
    "Add one product, from your shelf or your cart, that you chose for a skin type, or failing that the one you use most. Decide: stays, goes or waits. Go by what it does for you, not by the word on its front. If you can't say yet, it waits, and you write what you'd want to see first.",
    "Here are my two cards, a few days apart. What do you notice, and what else would you want to know?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "sink",
      shot: "The usual wash, then the timer. Camera at the side of the basin at chest height, window light, no overhead light. Hands only: a cleanser in an unbranded bottle, lukewarm water, a towel patted against the forearm to show the pat without showing a face. One hand sets a phone timer to one hour and stands the phone on the shelf, screen toward the lens. Must stay visible: the timer reading at the end.",
      length: "0:25",
      teaches: "Nothing about the wash changes for this; the only new thing is the hour.",
      needs: ["Evelyn's consent to film her hands", "An unbranded bottle", "A phone with a plain timer screen"] },
    { setup: "desk",
      shot: "Where to look. Top-down on a printed face chart taken from the observation-log figure, beside a window. A clean fingertip touches the chart's forehead, nose, each cheek and the chin in turn, pausing a second on each. This stands in for a face on purpose: no client, model or made-up face is shown.",
      length: "0:20",
      teaches: "The order of the look: forehead, nose, cheeks, chin, by daylight, with one fingertip.",
      needs: "A print of the blank face chart from docs/skin-school/figures/observation-log.svg" },
    { setup: "desk",
      shot: "Two cards, one blank line. Top-down on two printed observation cards side by side, dated a few days apart. A pen writes \"shine\" beside the forehead on the first and \"felt tight\" beside the cheek on the second. The pen moves to the skin type line on each card, hovers, and lifts away without writing. Even daylight, no shadow of the hand across the cards. Must stay visible: both dates and both blank lines.",
      length: "0:40",
      teaches: "What goes on a card is what was seen and where; the type line can stay empty.",
      needs: ["Two printed cards set from the figure", "A pen", "Her approval of the words Shine, Felt tight and Comfortable"] },
    { setup: "desk",
      shot: "A label comes off. Close on the first card. A small sticky note reading \"oily\" sits on it. One hand peels the note away and sets it at the edge of the frame; the dated line underneath reads \"Mon: shine, forehead and nose, 1 hr.\" Hold for four seconds.",
      length: "0:15",
      teaches: "Under a label there is an observation with a date and a place, and that is the part to keep.",
      needs: "A sticky note and the first printed card" },
  ],

  changed: "The old card defined type as how much oil you make, listed four types (one by a word this course does not use for skin), called a wash-and-wait look \"the test\" and ended on a quiz that told the learner \"Combination\"; the AAD describes five types by look and feel and sends anyone unsure to a dermatologist, and no reference describes the test. The new lesson keeps the old exercise (look at bare skin and note what you see), makes it two dated cards on different mornings, and turns the quiz's own scenario into a case where a second morning contradicts the first.",
};
