// Skin School, lesson 3-2: the partner to 3-1. The student builds a first draft from their own shelf or the sample one.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// Evelyn's words are quoted only where they stand in knowledge/ (client-questions/cq-routine.md, routine.md,
// concerns/breakouts-and-acne.md). The three objects and the sentences marked "One way to say it" are the owner's
// workbook example (reference/LumeVina_The_Shelf_Edit.pdf, page 1), used as written. "Goes" refers to shopping.
// The old lesson's clock (one new product every two weeks, a 7 to 10 day patch test) is gone on purpose.
//
// Saved work lives under these block ids: two-answers, three-objects, morning-order, my-draft, check, shelf-routine.

const CQ = "knowledge/client-questions/cq-routine.md";
const ROUTINE = "knowledge/routine.md";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const WORKBOOK = "docs/skin-school/reference/LumeVina_The_Shelf_Edit.pdf";
const GUIDES = "scripts/journal-articles.mjs";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const THIS = "docs/skin-school/lessons/3-2.mjs";
const AAD_BUDGET = "https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget";
const AAD_TEST = "https://www.aad.org/public/everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products";
const TODAY = "2026-12-14";

export default {
  id: "3-2",
  title: "A first draft of your morning and evening",
  format: "exercise",
  minutes: 12,
  skill: "Lay out a first-draft morning and evening line-up from products you already own, and give the reason for each one.",
  dek: "The second jar is still in the cart. Before anything is bought, put what you own in order and see what the draft is missing. Sometimes nothing is.",
  lede: "Clear a space on the counter and put everything on it: the jar you like, the free sample from your bag, the phone with the cart still open, whatever else lives by your sink. Or borrow the sample shelf, which belongs to an invented person. Nothing gets bought until the draft shows a job for it. The first thing I ask a client comes in two halves.",

  body: [
    { type: "quote",
      x: "What are your skin concerns and what does your current routine look like?",
      from: "From my client notes on breakouts",
      src: ACNE },

    {
      type: "try",
      id: "two-answers",
      title: "Answer both halves",
      fields: [
        { id: "concern", label: "What I want my routine to help with", kind: "text" },
        { id: "now", label: "My current routine, in the order I follow it", kind: "area" },
      ],
      done: "the second box describes a usual Tuesday, not the routine you intend.",
    },

    { type: "p",
      x: "When a client is working with a budget, my answer is that \"we can absolutely start with the essentials: cleanser, hydrator, moisturizer, and SPF, then gradually introduce additional products as you're ready.\" I add that starting with less \"may slow down your progress since we won't be addressing all of your skin concerns right away.\" That is a plan a client and I make together. This draft only asks what each thing you own is for: four jobs, not four purchases. For clients in my Acne Program I recommend starting with the complete routine, treatment products included. If someone supervises your skin care, their plan outranks this draft." },

    {
      type: "steps",
      title: "Sort the counter first",
      items: [
        { h: "Set aside anything prescribed.", x: "Also anything from a supervised program. It keeps the place its directions give it." },
        { h: "Find the four jobs.", x: "A hydrator is the light, water-based step: a hydrating toner or serum. One product per job is enough. An empty job is a gap, not yet a purchase." },
        { h: "Look for doubles.", x: "What matters is \"not doubling up: two exfoliants, two retinoids or several actives at once.\" One stays. The other waits." },
      ],
      note: "Stays, goes and waits are my words to my own clients: \"I'll tell you what stays, what goes and what waits.\"",
    },

    {
      type: "sort",
      id: "three-objects",
      title: "Move the three objects",
      fiction: "Fictional exercise. The price is illustrative.",
      intro: "Three objects from the shelf example. More than one answer can be defended.",
      bins: [
        { id: "stays", name: "Stays", hint: "Which product already does its job?" },
        { id: "goes", name: "Goes", hint: "What can come off my shopping list?" },
        { id: "waits", name: "Waits", hint: "What do I need to check first?" },
      ],
      items: [
        { x: "At home: half a jar left. It balls up under makeup.",
          art: "jar",
          ok: ["stays"],
          fb: {
            stays: "This is the one I'd keep. One way to say it: \"I use my usual moisturizer most nights. I like how it feels, and I still have plenty left.\" The makeup trouble belongs to workday mornings. It is a question about one slot, not a verdict on the jar.",
            goes: "Goes is about shopping: here it would mean you won't buy this one again. You may decide that one day. Today it still does the moisturizer's job most nights, and you know how your skin takes it.",
            waits: "There is an open question about this jar, so I see why. But Waits is for things you set aside until an answer comes, and this one you can use tonight. Keep the jar and let the question about mornings do the waiting.",
          } },
        { x: "In your cart: a second moisturizer.",
          art: "jar-lid",
          ok: ["goes", "waits"],
          fb: {
            stays: "Stays is for something already doing its job at home, and this jar hasn't arrived. Before you spend: what would you want it to do that nothing you own does now?",
            goes: "One way to say it: \"I take the $38 jar out of my cart.\" Because the first jar balls up under makeup, you do have a reason to compare the two, and a comparison doesn't need a purchase. A labeled sample worn under your usual foundation would tell you more than the jar's ingredient list can.",
            waits: "Also defensible. You've found the one job that could justify it, a moisturizer you can wear to work, and you're holding the purchase until you know whether this jar does that job. Write the question down so the cart doesn't decide for you.",
          } },
        { x: "Free sample: directions rubbed off.",
          art: "tube",
          ok: ["waits"],
          fb: {
            stays: "It can't hold a place in a routine while you can't read how it's meant to be used. Find the directions first.",
            goes: "Goes is about shopping, and this was free, so there is nothing to take off a list. What you're deciding is whether to try it, and for that you'd want the directions.",
            waits: "Yes. One way to say it: \"I'll set the sample aside. I want to read the full directions before I decide whether to try it.\" The maker is the one to ask.",
          } },
      ],
    },

    {
      type: "ref",
      title: "My order of steps",
      rows: [
        { k: "Morning", v: "Cleanser, toner, serum, eye gel, moisturizer, SPF." },
        { k: "Evening", v: "Cleanse (double cleanse if you wore makeup or SPF), toner, your treatment product, serum, eye gel, moisturizer." },
        { k: "The rule underneath", v: "Thin to thick, and a spot treatment goes on last, only on the spot." },
        { k: "What outranks it", v: "A product's printed directions, and anything your prescriber or pharmacist told you." },
      ],
      note: "The full order from my client notes. Skip steps you don't own.",
    },

    {
      type: "order",
      id: "morning-order",
      title: "Put a morning in order",
      intro: "Arrange five products, then compare with one sensible order.",
      items: [
        { x: "Cleanser", why: "First, morning and night." },
        { x: "Toner", why: "Second, and the thinnest thing here." },
        { x: "Serum", why: "Thicker than toner, thinner than cream." },
        { x: "Moisturizer", why: "Thin to thick: after the serum." },
        { x: "Sunscreen", why: "Last in my morning order." },
      ],
      note: "If a product's directions say otherwise, the directions win.",
    },

    {
      type: "mistake",
      what: "Giving every product a slot because the order has a slot for it.",
      why: "An order of steps reads like a shopping list, and a jar you paid for feels wasted on the Waits pile.",
      fix: "Start from the four jobs and pause when they're covered. Then ask each extra what it is for, tonight. No answer means it waits, with its question written down.",
    },

    { type: "p",
      x: "If the draft does end with something new, bring it in alone. One of my everyday tips for clients: \"Do not introduce multiple new active ingredients at once without guidance.\" Start two things in one week and, if your skin objects, you won't know which to ask about. Dermatologists describe testing a new product on a small patch of skin first. That can help predict a reaction, not rule one out [2]." },

    {
      type: "callout",
      kind: "doctor",
      h: "Not a routine question",
      x: "A reaction, a prescription, pregnancy or breastfeeding, a skin condition: a draft doesn't settle these. Take them to your doctor or pharmacist. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
    },
    // the lesson's question for a doctor or pharmacist, set inside the box above: one black box in the lesson, not two
    { type: "ask", who: "clinician" },

    { type: "p",
      x: "The sample shelf shows one finished draft: nine invented products, four in the morning, four in the evening, nothing bought, and one question left over for a pharmacist." },

    {
      type: "try",
      id: "my-draft",
      title: "Write your first draft",
      x: "Leave unused lines blank. Drafts change.",
      fields: [
        { id: "am", label: "Morning, in order", kind: "area" },
        { id: "pm", label: "Evening, in order", kind: "area" },
        { id: "spend", label: "Before I spend: what would I want this product to do that nothing I own does now?", kind: "text" },
        { id: "question", label: "One question I want to ask", kind: "text" },
      ],
      done: "every product in both lines has a reason you could say out loud.",
    },

    // The question arises here, with a draft in hand, so it is asked here and not in a box at the foot of the lesson.
    { type: "ask", who: "evelyn" },

    // Both questions are judgement, not fact: no option is marked `ok`, so the page prints "On that answer" over each
    // reply and never "Yes" or "Not quite".
    {
      type: "check",
      id: "check",
      title: "Two loose ends",
      items: [
        {
          ask: "Your draft evening has two products that both say \"exfoliating.\" Neither label gives a strength.",
          opts: [
            { x: "Use both. They're different products.",
              fb: "Different bottles can do the same job twice. Two exfoliants at once is exactly what I mean by doubling up, and here you can't even tell how strong either one is." },
            { x: "Keep one. The other waits.",
              fb: "Yes, and its question writes itself: what strength is this, and who can tell me? The maker, for the number. If either product is prescribed or part of a supervised plan, the person supervising it." },
            { x: "Alternate them on a schedule.",
              fb: "A schedule sounds careful. It is also a decision about how much exfoliation your skin should get, and a course can't make that one. It belongs to someone who can see your skin." },
          ],
        },
        {
          ask: "Every job is covered by something you own. The second jar is still in the cart.",
          opts: [
            { x: "Take it off the list.",
              fb: "A good ending. The draft works with what's on the counter, and the list is shorter than when you started." },
            { x: "Leave it, with a note naming its job.",
              fb: "Also a good ending, provided the note is specific. \"A moisturizer I can wear under makeup\" is a job. \"Better\" isn't." },
            { x: "Buy it. I want to try it.",
              fb: "Your money, your call. Nothing in the draft asked for it, though. If you do buy it, write down what you expect it to do, so you can tell later whether it did." },
          ],
        },
      ],
    },

    {
      type: "shelf",
      stage: "routine",
      prompt: "Back to your shelf with the draft in hand. If it changed your mind about one product, change the decision and say why. Then open the full Shelf Edit to set your morning and evening.",
    },

    { type: "p",
      x: "If every job is covered and the list is empty, the draft is finished for now. Buying nothing today is a result. Dermatologists say as much: fewer products cost less and can spare your skin some irritation [1]." },

    // An excerpt of her sentence, up to its comma; the builder closes it with a full stop. The rest of the sentence
    // ("so we can discuss your priorities and budget together") is carried by the paragraph that quotes her caveat.
    { type: "quote",
      x: "My goal is always to create a routine that's both effective and realistic for you",
      from: "From my answer to a client asking what to start with",
      src: CQ },
  ],

  takeaway: [
    "Jobs before products: cleanser, hydrator, moisturizer, SPF, filled from what you own.",
    "Thin to thick, unless a product's directions or your prescriber say otherwise.",
    "A first draft can end with nothing to buy. Anything added later arrives with a job.",
  ],

  // Neither question is printed at the foot of the lesson: { type: "ask" } blocks in the body set the esthetician's
  // question after the first draft and the doctor's inside "Not a routine question". The lesson ends on "What to keep".
  ask: {
    evelyn: "Here is my morning and evening, in order. Is anything doubling up, and is any job missing?",
    clinician: "Where does my prescription go in this line-up, and is there anything here I shouldn't use with it?",
  },

  sources: [
    { n: 1, title: "Skin care on a budget", publisher: "American Academy of Dermatology", url: AAD_BUDGET },
    { n: 2, title: "How to test skin care products", publisher: "American Academy of Dermatology", url: AAD_TEST },
  ],

  // Knowledge files were read in full; both AAD pages were opened with curl on 2026-12-14.
  claims: [
    { id: "3-2.c1",
      text: "What are your skin concerns and what does your current routine look like?",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her written answer to \"What do you ask a client first?\" in her breakouts and acne notes.",
      uncertainty: "Recorded under acne. Whether she opens with it for every client is not written down.",
      status: "verified" },
    { id: "3-2.c2",
      text: "The first thing I ask a client comes in two halves.",
      kind: "script", source: ACNE, checked: TODAY,
      scope: "A new first-person line that frames her first question: her concerns half and her current-routine half.",
      uncertainty: "Her answer is recorded under breakouts and acne, to the heading \"What do you ask a client first?\". Whether it is her first question for every client is not written down, so the pull quote is signed \"From my client notes on breakouts\".",
      status: "pending-evelyn" },
    { id: "3-2.c3",
      text: "When a client is working with a budget, my answer is that \"we can absolutely start with the essentials: cleanser, hydrator, moisturizer, and SPF, then gradually introduce additional products as you're ready.\"",
      was: "Three steps morning and night. Actives later, one at a time.",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "Her answer to \"Do I need everything you recommended, or what should I start with?\": \"If you're working with a budget, we can absolutely start with the essentials: cleanser, hydrator, moisturizer, and SPF, then gradually introduce additional products as you're ready.\" (The file has two stray asterisks after \"SPF\".)",
      uncertainty: "Her sentence is now quoted to its end. The caveat that follows it is quoted in the next sentence of the lesson (claim 3-2.c22).",
      status: "verified" },
    { id: "3-2.c4",
      text: "For clients in my Acne Program I recommend starting with the complete routine, treatment products included.",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "Clients enrolled in her supervised Acne Program: \"I highly recommend starting with your complete recommended routine, including your treatment products (actives).\"",
      uncertainty: "A paraphrase of her sentence, in first person.",
      status: "verified" },
    { id: "3-2.c5",
      text: "A hydrator is the light, water-based step: a hydrating toner or serum.",
      kind: "script", source: CQ, checked: TODAY,
      scope: "A definition written for students. She uses the word \"hydrator\" in cq-routine.md and does not define it.",
      uncertainty: "Which of her steps she counts as the hydrator is not written anywhere in knowledge/.",
      status: "pending-evelyn" },
    { id: "3-2.c6",
      text: "What matters is \"not doubling up: two exfoliants, two retinoids or several actives at once.\"",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "Her answer to \"Can I keep using my own products with the ones you gave me?\"",
      uncertainty: "Said to her own clients about mixing their products with hers. Used here as a general check, not as advice on any pair of products.",
      status: "verified" },
    { id: "3-2.c7",
      text: "Stays, goes and waits are my words to my own clients: \"I'll tell you what stays, what goes and what waits.\"",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "The same answer in cq-routine.md. Her sentence opens \"Send me a photo of what you're using and\"; the lesson quotes it from \"I'll tell you\", so that it is not read as an invitation to send a photo.",
      uncertainty: "The words are hers. The course's definitions of the three, and the rule that \"Goes\" refers to shopping, come from the owner's workbook and are a proposal.",
      status: "verified" },
    { id: "3-2.c8",
      text: "Cleanser, toner, serum, eye gel, moisturizer, SPF.",
      was: "Morning: cleanse (or just rinse), moisturize, sunscreen.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "\"The order of steps, morning and night\" in routine.md, written for her own product line.",
      uncertainty: "Elsewhere she lists serum before toner for dry skin (breakouts-and-acne.md), and says routines are \"mixed around\". The card shows the order in routine.md only.",
      status: "verified" },
    { id: "3-2.c9",
      text: "Cleanse (double cleanse if you wore makeup or SPF), toner, your treatment product, serum, eye gel, moisturizer.",
      was: "Night: cleanse, treat once your skin is calm, moisturize.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "Her night order in routine.md. Her words \"(your active or acne med)\" after \"treatment product\" are left out of the card.",
      uncertainty: "When her mandelic serums go on, morning or night, is unresolved in routine.md; the card does not name any active.",
      status: "verified" },
    { id: "3-2.c10",
      text: "Thin to thick, and a spot treatment goes on last, only on the spot.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "The same answer in routine.md, verbatim.",
      uncertainty: "A general rule from her notes; a product's directions can differ.",
      status: "verified" },
    { id: "3-2.c11",
      text: "A product's printed directions, and anything your prescriber or pharmacist told you.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course rule that a label's directions and a prescriber's instructions come before a general order of steps.",
      uncertainty: "Written for the course, not taken from her notes. For her clients she also says to follow the personalized routine she provides.",
      status: "pending-evelyn" },
    { id: "3-2.c12",
      text: "One of my everyday tips for clients: \"Do not introduce multiple new active ingredients at once without guidance.\"",
      was: "One new product every two weeks, patch tested on the jaw for 7 to 10 days.",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her typed list \"Habits and everyday tips you give\", section 9, verbatim.",
      uncertainty: "She says \"active ingredients\" and \"without guidance\"; she gives no interval, and neither does the lesson.",
      status: "verified" },
    { id: "3-2.c13",
      text: "Start two things in one week and, if your skin objects, you won't know which to ask about.",
      kind: "practice", source: THIS, checked: TODAY,
      scope: "The reasoning behind adding one new product at a time.",
      uncertainty: "Common sense rather than a sourced finding; no study was opened for it.",
      status: "pending-evelyn" },
    { id: "3-2.c14",
      text: "Dermatologists describe testing a new product on a small patch of skin first. That can help predict a reaction, not rule one out [2].",
      was: "How long should you wait before adding a second new product? About two weeks.",
      kind: "research", source: AAD_TEST, checked: TODAY,
      scope: "General advice. AAD: \"testing skin care products on several small areas of your skin first can help predict whether you’ll experience a negative skin reaction.\"",
      uncertainty: "\"Not rule one out\" is our hedge, not AAD's wording. AAD's own steps name a quarter-sized spot, twice daily for seven to 10 days; the lesson gives no clock and links to the page. The page also calls irritation from some ingredients \"normal and temporary\", wording this course does not use. Page last updated 8/10/21.",
      status: "verified" },
    { id: "3-2.c15",
      text: "Dermatologists say as much: fewer products cost less and can spare your skin some irritation [1].",
      kind: "research", source: AAD_BUDGET, checked: TODAY,
      scope: "General advice. AAD: \"Limiting the number of products you use can also help, as using several different products can be costly. It can also irritate your skin and cause contact dermatitis.\"",
      uncertainty: "AAD's page suggests a three-step approach (cleanse, moisturize, protect); Evelyn's essentials are four. The lesson follows hers. Page shows \"Last updated: 11/6/26\".",
      status: "verified" },
    { id: "3-2.c16",
      text: "My goal is always to create a routine that's both effective and realistic for you",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "The closing sentence of her answer about budgets, up to the comma. The page closes the excerpt with a full stop.",
      uncertainty: "Her sentence goes on: \"so we can discuss your priorities and budget together\". She is speaking to her own client about a plan made together, not to a student working alone; the paragraph that quotes her caveat says so (\"That is a plan a client and I make together\").",
      status: "verified" },
    { id: "3-2.c17",
      text: "Buying nothing today is a result.",
      kind: "script", source: THIS, checked: TODAY,
      scope: "A new line for her to approve: the ending in which the student buys nothing.",
      uncertainty: "Consistent with her line \"My philosophy is to educate clients rather than overwhelm them with unnecessary products\" (breakouts-and-acne.md), but these are not her words.",
      status: "pending-evelyn" },
    { id: "3-2.c18",
      text: "Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
      kind: "practice", source: GUIDES, checked: TODAY,
      scope: "The emergency line already used in the owner's approved skin guides, repeated word for word.",
      uncertainty: "Not reviewed by a clinician for this course.",
      status: "pending-evelyn" },
    { id: "3-2.c19",
      text: "I use my usual moisturizer most nights. I like how it feels, and I still have plenty left.",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook, page 1, \"One way to sort it\". The Goes and Waits sentences in the same exercise are also used as written.",
      uncertainty: "The fact that the jar balls up under makeup is the workbook's \"what if\"; the lesson treats it as given, so \"goes\" and \"waits\" are both accepted for the second jar.",
      status: "pending-evelyn" },
    { id: "3-2.c20",
      text: "Set aside anything prescribed.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "Prescribed products and supervised programs are never sorted or reordered by this course.",
      uncertainty: "A course rule. Her hard lines hand every prescription question to her or to a doctor.",
      status: "pending-evelyn" },
    { id: "3-2.c21",
      text: "A schedule sounds careful. It is also a decision about how much exfoliation your skin should get, and a course can't make that one.",
      kind: "script", source: THIS, checked: TODAY,
      scope: "Feedback written for her to approve. It replaces the old course's fixed schedules.",
      uncertainty: "Her own line is \"More exfoliation does not mean faster results\" (breakouts-and-acne.md); this wording is new.",
      status: "pending-evelyn" },
    { id: "3-2.c22",
      text: "I add that starting with less \"may slow down your progress since we won't be addressing all of your skin concerns right away.\"",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "The second sentence of her answer to \"Do I need everything you recommended, or what should I start with?\": \"Just keep in mind that this approach may slow down your progress since we won't be addressing all of your skin concerns right away.\"",
      uncertainty: "A QUESTION FOR EVELYN, to be put to her directly. Your written answer to a client is: start with the essentials, then add, and starting with less may slow progress. This lesson tells a student who is not your client that a first draft can pause at four jobs and that buying nothing today is a result. Is that what you want a student to hear, or should the lesson say more plainly that the four essentials are a starting point? Until she answers, the lesson quotes both halves of her sentence and does not choose.",
      status: "verified" },
    { id: "3-2.c23",
      text: "A first draft can end with nothing to buy. Anything added later arrives with a job.",
      kind: "script", source: THIS, checked: TODAY,
      scope: "The third line of \"What to keep\". It keeps her \"then gradually introduce additional products\" in view at the end of the lesson.",
      uncertainty: "Not her words. Depends on her answer to the question under 3-2.c22.",
      status: "pending-evelyn" },
  ],

  approve: [
    "Nothing gets bought until the draft shows a job for it.",
    "When a client is working with a budget, my answer is that",
    "My order of steps",
    "One way to say it:",
    "The first thing I ask a client comes in two halves.",
    "I add that starting with less",
    "That is a plan a client and I make together. This draft only asks what each thing you own is for: four jobs, not four purchases.",
    "For clients in my Acne Program I recommend starting with the complete routine, treatment products included.",
    "If someone supervises your skin care, their plan outranks this draft.",
    "Set aside anything prescribed.",
    "A hydrator is the light, water-based step: a hydrating toner or serum. One product per job is enough. An empty job is a gap, not yet a purchase.",
    "Stays, goes and waits are my words to my own clients:",
    "This is the one I'd keep.",
    "There is an open question about this jar, so I see why.",
    "The full order from my client notes. Skip steps you don't own.",
    "A product's printed directions, and anything your prescriber or pharmacist told you.",
    "Arrange five products, then compare with one sensible order.",
    "Last in my morning order.",
    "Start from the four jobs and pause when they're covered. Then ask each extra what it is for, tonight. No answer means it waits, with its question written down.",
    "If the draft does end with something new, bring it in alone. One of my everyday tips for clients:",
    "Start two things in one week and, if your skin objects, you won't know which to ask about.",
    "A reaction, a prescription, pregnancy or breastfeeding, a skin condition: a draft doesn't settle these. Take them to your doctor or pharmacist.",
    "Two exfoliants at once is exactly what I mean by doubling up, and here you can't even tell how strong either one is.",
    "A schedule sounds careful. It is also a decision about how much exfoliation your skin should get, and a course can't make that one. It belongs to someone who can see your skin.",
    "Your money, your call.",
    "Back to your shelf with the draft in hand. If it changed your mind about one product, change the decision and say why. Then open the full Shelf Edit to set your morning and evening.",
    "If every job is covered and the list is empty, the draft is finished for now. Buying nothing today is a result.",
    "A first draft can end with nothing to buy. Anything added later arrives with a job.",
    "Here is my morning and evening, in order. Is anything doubling up, and is any job missing?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "counter",
      shot: "Everything on the counter. Top-down, the whole counter in frame, daylight from one side. Two hands bring the products out one at a time and set them down with space between: the half-used jar, the foil sample, the phone with the cart, then the rest of a small shelf. No labels of real brands toward the lens. Must stay visible: every object, with nothing stacked or hidden.",
      length: "0:30",
      teaches: "A routine is drafted from what is already owned, laid out where it can all be seen.",
      needs: ["A small prop shelf with fictional labels", "Evelyn's consent to film her hands"] },
    { setup: "counter",
      shot: "Moving the three objects. Same top-down frame with three plain cards reading Stays, Goes and Waits. One hand moves the first jar onto Stays. The same hand turns the phone face down and slides it past the Goes card to the edge of the counter. The sample is turned to show its worn back, then set on Waits. One move at a time, each allowed to finish before the next starts.",
      length: "0:35",
      teaches: "The first jar stays, the purchase comes off the list, and the sample waits for its directions.",
      needs: ["Three printed cards", "The two prop jars and the prop sample from lesson 3-1"] },
    { setup: "counter",
      shot: "Set aside what is prescribed. Close, three-quarter angle. A plain prop tube with a blank pharmacy-style label and no name or drug on it is lifted out of the group and placed on a small tray at the side of the frame, where it stays for the rest of the scene.",
      length: "0:15",
      teaches: "Prescribed and supervised products keep their place and are not part of the sort.",
      needs: "A prop tube with a blank label and no personal data of any kind" },
    { setup: "counter",
      shot: "Thin to thick. Side-on at counter height, soft even light. Five products stand in a row from left to right: cleanser, toner, serum, moisturizer, sunscreen. A fingertip touches each in turn. Then a small amount of the toner, the serum and the moisturizer is put on the back of one hand, side by side, and the hand tilts so the thinnest runs and the thickest stays. Must stay visible: all three on the hand at once.",
      length: "0:45",
      teaches: "The order runs from the thinnest product to the thickest, with sunscreen last in the morning.",
      needs: ["Five unbranded or fictional-label products", "Her approval of which three textures to show"] },
    { setup: "desk",
      shot: "The card by the mirror. Top-down on the printed routine card. A hand writes two lines under Morning and two under Evening in pencil, leaves the remaining lines blank, then writes one question at the foot. Even light, no shadow of the hand across the writing. Must stay visible: the blank lines.",
      length: "0:40",
      teaches: "The draft is short, written in pencil, and unused lines stay blank.",
      needs: ["The printed routine card from the workbook", "A pencil"] },
  ],

  changed: "The old card gave a three-step routine and a universal clock (one new product every two weeks, a patch test of 7 to 10 days); the new lesson is an exercise built on Evelyn's own answers (her first question, her four essentials, her order of steps, and stays, goes and waits) and ends with the student's own draft and a list that may be empty. The clock is gone: her line about not introducing several new actives at once and an AAD page on testing a product replace it, with no schedule.",
};
