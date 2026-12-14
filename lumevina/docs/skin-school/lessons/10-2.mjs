// Skin School, lesson 10-2: a fictional cart of five is edited down to what serves one stated goal and one number.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The cart, the shopper, every product name, every price and every front-label promise are invented and say so.
// Two endings are accepted: nothing is bought, or one cream is bought with a sentence attached.
// Evelyn's words are quoted only where they stand in knowledge/ (concerns/breakouts-and-acne.md, client-questions/cq-routine.md).
// "What would I want this product to do that nothing I own does now?" is the owner's workbook line, used as written.
// "Goes" refers to shopping. The old lesson's copy-this-routine (vitamin C, a retinoid, peptides) is gone on purpose.
//
// Saved work lives under these block ids: first-move, the-cart, my-cart, check, and the shelf block at stage "routine".
//
// Second reading, 2026-12-14 (checking desk; all five pages opened again with curl and set beside the text). Changed:
// the SPF 30 she owns no longer "meets the AAD's own bar" (that list has a third item, water resistance); the AAD is
// now named in full in the running text before the sort leans on it, not only inside option feedback; the case and the
// later exercise both asked for the student's goal and number, so the case now asks what sent them shopping; "the
// sheet's question" was a name the lesson never introduced; "creams are more effective than lotions" keeps the page's
// scope (dry skin); "the cream has earned its place" read as a result; the exercise picks up the sentence from 10-1;
// the AAD's "ask ... before you stop using it" about a prescribed product could be read as keep using a prescription
// that burns, so that half is now the routing sentence lesson 6-3 uses; "Hold that figure against a budget" was cut.

const AAD_SELECT = "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/selecting-anti-aging-products";
const AAD_MAX = "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/maximize-anti-aging-products";
const FDA_WRINKLE = "https://www.fda.gov/cosmetics/cosmetic-products/wrinkle-treatments-and-other-anti-aging-products";
const AAD_DRY = "https://www.aad.org/public/everyday-care/skin-care-basics/dry/dermatologists-tips-relieve-dry-skin";
const AAD_BUDGET = "https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const CQ = "knowledge/client-questions/cq-routine.md";
const WORKBOOK = "docs/skin-school/reference/LumeVina_The_Shelf_Edit.pdf";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";   // for lines that are new in this lesson (entry 10-2)
const TODAY = "2026-12-14";

export default {
  id: "10-2",
  title: "A cart of five, edited down to one goal",
  format: "case",
  minutes: 12,
  skill: "Cut a cart down to what serves one stated goal and a budget, including down to nothing.",
  dek: "Five invented products and a total nobody planned. Name one goal you could check, set a number, and see what is left. Sometimes one thing. Sometimes nothing.",
  lede: `It is 11:40 on a Sunday night and a stranger's cart holds five things: a serum, a night cream, a richer moisturizer, an eye cream, a sunscreen. They went in one at a time under a video called "Your skin after forty." The total is $286. Every product, price and promise here is invented. Before anything comes out, notice the first move your thumb wants to make.`,

  body: [
    {
      type: "case",
      id: "first-move",
      title: "The first move",
      fiction: "A fictional cart and shopper. Every product, price and promise is invented.",
      scene: "<strong>Collagen Renewal Serum</strong>, $84. <strong>Retinol Night Cream</strong>, $68. <strong>Rich Barrier Cream</strong>, $52. <strong>Overnight Eye Lift</strong>, $48. <strong>Sheer Daily SPF 50</strong>, $34.",
      steps: [
        {
          ask: "What do you do first?",
          opts: [
            { x: "Take out the most expensive one.",
              fb: "That is where a thumb tends to go, and it feels like discipline: $286 becomes $202. But the serum left for costing the most, and the other four stayed for costing less. Nobody has asked yet what any of them is for. A cart edited by price is still the video's cart, only smaller." },
            { x: "Check out. It reads like a complete routine.",
              fb: "It does read that way, which is how it was put together. A routine is complete when it covers what you need, and nobody has said what that is. The American Academy of Dermatology (AAD) starts much smaller with products like these: sunscreen and moisturizer first, then one product for one concern [1]." },
            { x: "Close the tab.",
              fb: "Defensible, and free. Notice what it leaves undone: whatever sent you to that video will still be there on Monday, and the next cart will fill the same way. The reason is worth ten minutes before the tab closes." },
            { x: "Work out what I wanted when I started.",
              fb: "That's where I'd start. A cart has a total. It doesn't have a purpose until you give it one, and the purpose is the one thing in this lesson you can't read off a label." },
          ],
          then: `Ask the cart's owner what she wanted: "By mid-afternoon my skin feels tight, and the lines beside my eyes show more." She can spend $60 this month. At home: a cleanser, a light lotion she likes, half full, and a Broad Spectrum SPF 30 she wears on weekdays.`,
        },
        {
          ask: "Which of these is a goal she could check?",
          opts: [
            { x: "Look younger.",
              fb: "It is what the video promised, so it comes to mind first. Try to check it: younger than when, measured how, by whom? A goal nobody can check never tells you when to stop buying. Dermatologists' advice is to focus on one concern [1], and this is all of them at once." },
            { x: "Skin that still feels comfortable at three in the afternoon.",
              fb: "Yes. One concern, in her own words, with a time of day attached. She can check it any afternoon without a mirror, and it gives every product in the cart the same question to answer." },
            { x: "Fewer lines beside my eyes.",
              fb: "Close. It is one concern, which is what dermatologists suggest picking [1]. Read her sentence again, though: the lines show more when her skin is tight. That may be one concern, not two, and the afternoon is the half she can check." },
          ],
        },
      ],
      save: { prompt: "Now yours. The last cart you filled, or nearly filled: what sent you there?" },
    },

    { type: "p",
      x: "Each product gets the Shelf Edit's question: <em>What would I want this product to do that nothing I own does now?</em> If the answer isn't about three in the afternoon, the product is in the wrong cart. The American Academy of Dermatology (AAD) advises this order: sunscreen and moisturizer first, then one product for one concern [1]." },

    {
      type: "sort",
      id: "the-cart",
      title: "Edit the cart",
      fiction: "The same fictional cart. Every price and promise is invented.",
      intro: "One goal: comfortable at three in the afternoon. One number: $60. More than one answer can be defended.",
      bins: [
        { id: "buy", name: "Buy this month", hint: "Serves the goal and fits the number." },
        { id: "goes", name: "Goes", hint: "What can come off my shopping list?" },
        { id: "waits", name: "Waits", hint: "What do I need to check first?" },
      ],
      items: [
        { x: `Collagen Renewal Serum, 1 oz, $84. The front says "rebuilds collagen."`,
          ok: ["goes"],
          fb: {
            buy: "It is over the number before anything else is asked: $84 against $60. Then the goal: nothing on this box is about a tight afternoon. And the promise is an odd one for a cosmetic. In US law a product intended to increase the skin's production of collagen is a drug or a medical device [3].",
            goes: "Yes. It is over the number, it isn't about her afternoon, and its front makes a drug's promise. FDA puts a product intended to increase the skin's production of collagen among drugs and medical devices, and says it is concerned about claims like that on products marketed as cosmetics [3].",
            waits: `Waits needs a question, so try to write one. "Does it really rebuild collagen?" Suppose the maker said yes. It still wouldn't be about three in the afternoon. When the best possible answer changes nothing, the item goes.`,
          } },
        { x: `Retinol Night Cream, $68. The front says "visibly smoother in 7 days."`,
          ok: ["goes", "waits"],
          fb: {
            buy: "$68 is over the number, and it is aimed at a second concern. The AAD gives a reason to hold off that has nothing to do with money: using more than one product of this kind within a few days or weeks can irritate the skin [1].",
            goes: "Defensible. It isn't for the afternoon and it is over the number. Its seven days also sit oddly beside the AAD's estimate that most products of this kind take at least six weeks to work [2].",
            waits: `Also defensible, if smoother texture is a real second wish. The AAD's order is one concern at a time [1]. So it goes on the list with its question, "once the afternoon is settled, do I still want this?", and it comes out of the cart.`,
          } },
        { x: `Rich Barrier Cream, 2 oz, $52. The front says "for dry skin."`,
          ok: ["buy", "waits"],
          fb: {
            buy: `Defensible, and the only item here that is. It is under the number, and it has an answer to the Shelf Edit's question: she owns a lotion, and for dry skin, the AAD says, creams add more moisture and are more effective than lotions [4]. Before the money moves, write down what you expect of it: "comfortable at three." Then you can tell whether it happened.`,
            goes: "You're protecting a lotion she likes, and that is a fair instinct. But this is the one thing in the cart aimed at her sentence, and a lotion and a cream are different tools: the AAD says creams add more moisture than lotions do [4]. I'd let it wait before I let it go.",
            waits: "This is where I'd put it. There is a free experiment first: the AAD says you get the most from a moisturizer by applying it to damp skin [5]. She can try that with the lotion she owns and see how a few afternoons feel. If three o'clock is still tight, the cream has a reason to come back.",
          } },
        { x: `Overnight Eye Lift, 0.5 oz, $48. The front says "erases crow's feet overnight."`,
          ok: ["goes"],
          fb: {
            buy: `It is under the number, and her sentence did mention the lines beside her eyes, so I see the pull. But "erases" and "overnight" are the two words to read. The AAD calls promises of this kind too good to be true [1], and a product intended to remove wrinkles is a drug or a medical device in US law, not a cosmetic [3].`,
            goes: "Yes. The AAD's own example of an exaggerated promise is looking ten years younger overnight [1]. And the job this jar points at may already be covered: a moisturizer, the AAD says, can plump up fine lines in a few days [2].",
            waits: `Waiting needs something to wait for. Here the promise is the problem, and no answer from the maker makes "overnight" more likely. If the skin around her eyes becomes a goal of its own one day, it can come back as its own sentence.`,
          } },
        { x: "Sheer Daily SPF 50, $34. She owns an SPF 30.",
          ok: ["goes", "waits"],
          fb: {
            buy: "Sunscreen is one of the two products the AAD puts first [1], so more of it feels like the safe purchase. But she owns one at the level the AAD's shopping list asks for: broad spectrum, SPF 30 or higher [1]. Her gap is Saturday and Sunday, and a second tube doesn't put itself on.",
            goes: "Defensible. The tube she owns is already at the level the AAD asks for [1]. What's missing is two days a week, and that costs nothing.",
            waits: "Also defensible, with the right question. If she skips weekends because she dislikes how hers feels, a different one could be worth $34, and that is a question about wearing it, not about the number on the front. Ask why the weekends get skipped before asking which tube.",
          } },
      ],
    },

    { type: "p",
      x: "Count what is left. Played strictly, nothing: the lotion goes on damp skin, the sunscreen gets worn on weekends, and the $60 stays put. Played the other way, one cream at $52 with a sentence attached. Both carts are invented, like every price here, and both can be explained out loud. The $286 one couldn't." },

    { type: "p",
      x: `A cart total is only the price of starting. The AAD's advice on using such products includes this line: "Continue using, if you want to continue seeing results" [2]. So a jar is closer to a subscription than a purchase. My rough guide for my own clients' bottles is "a 2 oz moisturizer, 2 to 3 months." At that rate the $52 cream, an invented price, is four to six jars a year: $208 to $312.` },

    {
      type: "callout",
      kind: "tip",
      h: "Read the verb on the front",
      x: "FDA sorts by what a product is meant to do. Making lines less noticeable by moisturizing is a cosmetic's claim. Removing wrinkles, or increasing the skin's production of collagen, belongs to a drug or a medical device, and a drug needs FDA approval before it is sold. A cosmetic doesn't [3].",
    },

    {
      type: "mistake",
      what: "Trimming the cart instead of testing it: the most expensive item comes out, and the smaller total feels like a decision.",
      why: "The total is the first number you see, and anything smaller looks careful beside it.",
      fix: "Start from an empty cart. Write the goal, the number, and what you already own that serves it. Then let one item back in, only if it would do something for that goal that nothing you own does.",
    },

    {
      type: "callout",
      kind: "doctor",
      h: "Not a shopping question",
      items: [
        "Dryness that outlasts what dermatologists suggest for it: the AAD says to see one, since very dry skin can have a medical cause [4].",
        "A product that stings or burns: the AAD says to stop using it [2]. If it was prescribed, call the prescriber or pharmacist today. Changing it is their decision.",
      ],
    },

    {
      type: "try",
      id: "my-cart",
      title: "Your own cart",
      x: `A real cart, a wish list, or the last thing you nearly bought. Or borrow the invented cart. Your sentence from <a href="skin-school/lesson/10-1/">lesson 10-1</a> can supply the goal.`,
      fields: [
        { id: "goal", label: "One goal I could check", kind: "text" },
        { id: "number", label: "What I can spend on it this month", kind: "text" },
        { id: "own", label: "What I already own that serves it", kind: "area" },
        { id: "left", label: "What stays on my list. \"Nothing\" is an answer", kind: "text" },
        { id: "expect", label: "If something stays: what I expect it to do", kind: "text" },
      ],
      done: "your list has one item or none, and you can say the goal out loud.",
    },

    {
      type: "check",
      id: "check",
      fiction: "An invented friend, an invented list and invented prices.",
      items: [
        {
          ask: "A friend sends her wish list: four serums, for lines, spots, pores and firmness. She has $50 and asks which three to cut.",
          opts: [
            { x: "The three most expensive.",
              fb: "That is the cart mistake in a new place. Price decides, and the survivor is whichever serum happened to cost least. It may be the one she cares about least." },
            { x: "Ask her which one concern matters most.", ok: true,
              fb: "Yes. The list has four goals and she has stated none. The AAD's advice is to focus on one concern, since no product can treat all signs of skin aging and several at once can irritate [1]. Once she names it, three serums cut themselves. The fourth still has to fit the $50 and answer the question about what she already owns." },
            { x: "Keep all four, one each night in turn.",
              fb: "It spares her the choosing, and it sounds orderly. It is also a schedule for four products chosen for no stated reason, and the AAD warns that using more than one such product within a few days or weeks can irritate the skin [1]." },
          ],
        },
        {
          ask: `She names a goal: "less tight after I wash my face." At home, a cream she dislikes and never opens. In her cart, one plain moisturizer at $14.`,
          opts: [
            { x: "Take it out. The point was to buy nothing.",
              fb: "The point was to be able to explain the cart, and this one explains itself: one goal, one item, under her number, standing in for something she owns and doesn't use. Nothing is one good ending. It isn't the only one." },
            { x: "Buy it.", ok: true,
              fb: "Yes. One goal she can check, one product aimed at it, inside the number. The AAD's shopping advice says effective products come in all price ranges [1]. She should write down what she expects, so that later she can tell whether it happened." },
            { x: "First ask why she never opens the cream.", ok: true,
              fb: "Also right, and the question I'd ask. If it is the scent or the feel, the new one has to differ in exactly that. If she can't say, the $14 jar may end up beside the first." },
          ],
        },
      ],
    },

    {
      type: "shelf",
      stage: "routine",
      prompt: "Back to your shelf. Find one thing on your shopping list with no goal you could say out loud, and let it go. \"Goes\" refers to shopping: what you already use stays, and so does anything prescribed.",
    },

    { type: "quote",
      x: "My philosophy is to educate clients rather than overwhelm them with unnecessary products or unrealistic expectations.",
      from: "from her everyday tips for clients",
      src: ACNE },
  ],

  takeaway: [
    "A cart needs one goal you could check and one number before anything in it is judged.",
    "Ask each item what it would do for that goal that nothing you own does.",
    "An empty cart and a cart of one can both be right. A cart you can't explain isn't.",
  ],

  ask: {
    evelyn: "Here is my one goal, my number and what I already own. Is anything missing for that goal, or do I have it?",
    clinician: "My skin has stayed very dry, or a product stings or burns. Should I stop it, and should someone look at my skin? Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
  },

  sources: [
    { n: 1, title: "How to select anti-aging skin care products", publisher: "American Academy of Dermatology", url: AAD_SELECT },
    { n: 2, title: "How to maximize results from anti-aging skin care products", publisher: "American Academy of Dermatology", url: AAD_MAX },
    { n: 3, title: "Wrinkle Treatments and Other Anti-aging Products", publisher: "U.S. Food and Drug Administration", url: FDA_WRINKLE },
    { n: 4, title: "Dermatologists' top tips for relieving dry skin", publisher: "American Academy of Dermatology", url: AAD_DRY },
    { n: 5, title: "Skin care on a budget", publisher: "American Academy of Dermatology", url: AAD_BUDGET },
  ],

  // Knowledge files were read in full; all five pages were opened with curl on 2026-12-14 and the quoted words read on the page.
  claims: [
    { id: "10-2.c1",
      text: "The American Academy of Dermatology (AAD) starts much smaller with products like these: sunscreen and moisturizer first, then one product for one concern [1].",
      was: "The short list with real evidence, used every day.",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: `The AAD's shopping advice: "Start with sunscreen and moisturizer." then "Treat your #1 aging-skin concern. Give sunscreen and moisturizer a few weeks to work. Then look at your skin."`,
      uncertainty: "The AAD's \"a few weeks\" is its own interval and is not repeated in the lesson. The page shows no date. Its sentence that focusing on one concern gets \"the best results\" is a promise and is paraphrased as advice.",
      status: "verified" },
    { id: "10-2.c2",
      text: "The AAD's advice is to focus on one concern [1]",
      was: "Morning: vitamin C, moisturizer, sunscreen. Night: a retinoid built up slowly, peptides, a rich moisturizer.",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: `The AAD: "By focusing on one concern, such as wrinkles or dark spots, you'll get the best results. Look for a product that targets your concern." Its two reasons: "No product can treat all signs of skin aging" and "Using more than one anti-aging product in a few days or weeks can irritate the skin, making you look older".`,
      uncertainty: "General shopping advice. The old card's routine for everyone to copy has no source and was cut; which products suit one person is not something the course decides.",
      status: "verified" },
    { id: "10-2.c3",
      text: "using more than one product of this kind within a few days or weeks can irritate the skin [1]",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: `The AAD: "Using more than one anti-aging product in a few days or weeks can irritate the skin, making you look older".`,
      uncertainty: "\"Can\", not \"will\". The AAD's last three words are a results phrase and are left out.",
      status: "verified" },
    { id: "10-2.c4",
      text: "In US law a product intended to increase the skin's production of collagen is a drug or a medical device [3].",
      kind: "regulation", source: FDA_WRINKLE, checked: TODAY,
      scope: `FDA: "if a product is intended, for example, to remove wrinkles or increase the skin's production of collagen, it's a drug or a medical device." and "FDA is concerned about drug claims made for products marketed as cosmetics, such as skin care products with anti-wrinkle or anti-aging claims that involve supposed effects on the structure or function of the skin."`,
      uncertainty: "The page does not say which products on sale cross the line, and the serum in the cart is invented. Content current as of 02/25/2022.",
      status: "verified" },
    { id: "10-2.c5",
      text: "Making lines less noticeable by moisturizing is a cosmetic's claim.",
      kind: "regulation", source: FDA_WRINKLE, checked: TODAY,
      scope: `FDA: "if a product is intended to make lines and wrinkles less noticeable, simply by moisturizing the skin, it's a cosmetic."`,
      uncertainty: "FDA's example of a cosmetic claim. It is not a statement that any moisturizer does this for any one person.",
      status: "verified" },
    { id: "10-2.c6",
      text: "a drug needs FDA approval before it is sold. A cosmetic doesn't [3].",
      kind: "regulation", source: FDA_WRINKLE, checked: TODAY,
      scope: `FDA: "the law does not require cosmetics to be approved by FDA before they go on the market. Drugs, however, must have FDA approval for both safety and effectiveness before they go on the market."`,
      uncertainty: "The same page says cosmetics must still be safe when used as labeled. Medical devices go through a separate clearance process that the lesson does not describe.",
      status: "verified" },
    { id: "10-2.c7",
      text: "Its seven days also sit oddly beside the AAD's estimate that most products of this kind take at least six weeks to work [2].",
      was: "Retinoids work over months; irritation that makes you stop is the enemy.",
      kind: "research", source: AAD_MAX, checked: TODAY,
      scope: `The AAD: "A moisturizer can plump up fine lines in a few days, but most products take at least six weeks to work. Sometimes it can take up to three months."`,
      uncertainty: "The AAD's figure, attributed to it; the page does not say which products or how the figure was reached. The night cream and its seven-day promise are invented. Nothing here is advice about a retinoid.",
      status: "verified" },
    { id: "10-2.c8",
      text: "a moisturizer, the AAD says, can plump up fine lines in a few days [2]",
      kind: "research", source: AAD_MAX, checked: TODAY,
      scope: "The same AAD sentence as the claim above.",
      uncertainty: "An effect on appearance, in the AAD's words. \"A few days\" is its figure, not a promise to the student.",
      status: "verified" },
    { id: "10-2.c9",
      text: "for dry skin, the AAD says, creams add more moisture and are more effective than lotions [4]",
      kind: "research", source: AAD_DRY, checked: TODAY,
      scope: `The AAD's advice for dry skin: "Ointment or cream (rather than lotion). Ointments and creams add more moisture to skin and are more effective than lotions."`,
      uncertainty: "General advice for dry skin. It says nothing about any named product, and both products in the case are invented. Page last updated 1/2/26.",
      status: "verified" },
    { id: "10-2.c10",
      text: "the AAD says you get the most from a moisturizer by applying it to damp skin [5]",
      kind: "research", source: AAD_BUDGET, checked: TODAY,
      scope: `The AAD: "Get the most from your moisturizer by applying it to damp skin."`,
      uncertainty: "A product's own directions come first. The AAD's sentence goes on with a results phrase that is not repeated. Page shows \"Last updated: 11/6/26\".",
      status: "verified" },
    { id: "10-2.c11",
      text: "The AAD calls promises of this kind too good to be true [1]",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: `The AAD: "Exaggerated promises, such as look 10 years younger overnight or quickly reduces all signs of aging, are too good to be true."`,
      uncertainty: "Shopping advice. The eye cream and its promise are invented.",
      status: "verified" },
    { id: "10-2.c12",
      text: "she owns one at the level the AAD's shopping list asks for: broad spectrum, SPF 30 or higher [1]",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: `The AAD: "When shopping for sunscreen, select one that offers all of the following: Broad spectrum, SPF 30 (or higher), Water resistance". Evelyn's own rule is also SPF 30 or higher (knowledge/routine.md).`,
      uncertainty: "The AAD's list has a third item, water resistance, which the case does not specify for the tube she owns; so the lesson says \"at the level\" and no longer says her tube meets the AAD's bar. The FDA's own general minimum is SPF 15.",
      status: "verified" },
    { id: "10-2.c13",
      text: "My philosophy is to educate clients rather than overwhelm them with unnecessary products or unrealistic expectations.",
      was: "Include your neck, chest and hands. Consistency beats strength.",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her typed list \"Habits and everyday tips you give\", section 10, verbatim.",
      uncertainty: "Written in her notes on breakouts and acne. The old card's \"Consistency beats strength\" is an aphorism with no source and was cut.",
      status: "verified" },
    { id: "10-2.c14",
      text: `The AAD's advice on using such products includes this line: "Continue using, if you want to continue seeing results" [2].`,
      kind: "research", source: AAD_MAX, checked: TODAY,
      scope: `The AAD: "Continue using, if you want to continue seeing results. People often stop using a product once they see results."`,
      uncertainty: "The AAD's sentence assumes results; the lesson uses it only to show that a product is a continuing cost.",
      status: "verified" },
    { id: "10-2.c15",
      text: `My rough guide for my own clients' bottles is "a 2 oz moisturizer, 2 to 3 months."`,
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: `Her answer to "How long does a bottle usually last?": "Roughly: a 1 oz serum, 2 to 3 months; a 2 oz moisturizer, 2 to 3 months; a 6 oz cleanser, 3 to 4 months; a 2 oz sunscreen used properly on the face, about a month."`,
      uncertainty: "\"Roughly\" is her word, and she was speaking of the products she carries. Applying the figure to an invented cream is the writer's arithmetic: 12 months at 2 to 3 months a jar is four to six jars, and at an invented $52 that is $208 to $312.",
      status: "verified" },
    { id: "10-2.c16",
      text: "So a jar is closer to a subscription than a purchase.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A new first-person line that draws the budgeting point from the AAD sentence and her bottle guide.",
      uncertainty: "The comparison is the writer's.",
      status: "pending-evelyn" },
    { id: "10-2.c17",
      text: "What would I want this product to do that nothing I own does now?",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook, page 2, \"Before I spend\", used as written.",
      uncertainty: "The owner's wording, not yet reviewed by Evelyn.",
      status: "pending-evelyn" },
    { id: "10-2.c18",
      text: "Dryness that outlasts what dermatologists suggest for it: the AAD says to see one, since very dry skin can have a medical cause [4].",
      kind: "research", source: AAD_DRY, checked: TODAY,
      scope: `The AAD: "If you continue to have dry skin after trying the top tips that dermatologists recommend, it's time to see a board-certified dermatologist. Your overly dry skin may be due to an underlying medical condition".`,
      uncertainty: "The page names possible conditions; the lesson names none. It gives no length of time.",
      status: "verified" },
    { id: "10-2.c19",
      text: "A product that stings or burns: the AAD says to stop using it [2].",
      kind: "research", source: AAD_MAX, checked: TODAY,
      scope: `The AAD: "Stop using a product that stings, burns, or tingles. These sensations mean that the product irritates your skin." and "If you are using a product prescribed by your dermatologist, ask if this should be happening before you stop using it."`,
      uncertainty: "Reported as the AAD's advice about cosmetic products. Its sentence about a prescribed product is not repeated as an instruction: an earlier wording (\"ask your prescriber before you stop\") could be read as telling someone to keep using a prescription that burns, so the lesson routes that to the prescriber or pharmacist the same day, in the words lesson 6-3 uses (10-2.c24). A reaction is one of Evelyn's hard lines: for her own clients it comes to her, and anything prescribed goes to the prescriber. The AAD's line also names tingling; another AAD page describes irritation from some ingredients in words this course does not use.",
      status: "verified" },
    { id: "10-2.c20",
      text: "The AAD's shopping advice says effective products come in all price ranges [1].",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: `The AAD: "Select a product within your price range. It's human nature to think that the more expensive the product, the better the results. Effective anti-aging products come in all price ranges."`,
      uncertainty: "The AAD does not say a cheaper product matches a pricier one in every case, and gives no prices.",
      status: "verified" },
    { id: "10-2.c21",
      text: "no product can treat all signs of skin aging and several at once can irritate [1]",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: "The AAD's two reasons for focusing on one concern, quoted in full under claim 10-2.c2.",
      uncertainty: "\"Several at once\" compresses the AAD's \"more than one [...] in a few days or weeks\".",
      status: "verified" },
    { id: "10-2.c22",
      text: "\"Goes\" refers to shopping: what you already use stays, and so does anything prescribed.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The Shelf Edit rule (contract, section 10): \"Goes\" comes off the shopping list and is never a prompt to stop prescribed or supervised care.",
      uncertainty: "A course rule built on Evelyn's \"what stays, what goes and what waits\"; the definitions are a proposal.",
      status: "pending-evelyn" },
    { id: "10-2.c23",
      text: "The American Academy of Dermatology (AAD) advises this order: sunscreen and moisturizer first, then one product for one concern [1].",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: "The same passage as 10-2.c1, stated once in the running text so that no student meets the AAD first inside option feedback.",
      uncertainty: "As 10-2.c1: the AAD's \"a few weeks\" between the two steps is its own interval and is not repeated.",
      status: "verified" },
    { id: "10-2.c24",
      text: "If it was prescribed, call the prescriber or pharmacist today. Changing it is their decision.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course rule: no instruction to start, stop or change a prescription. Her hard lines hand every prescription and every reaction to her or a doctor. The same sentence stands in lesson 6-3.",
      uncertainty: "Written for the course. It should be read by a clinician before publication.",
      status: "pending-evelyn" },
    { id: "10-2.c25",
      text: "FDA puts a product intended to increase the skin's production of collagen among drugs and medical devices, and says it is concerned about claims like that on products marketed as cosmetics [3].",
      kind: "regulation", source: FDA_WRINKLE, checked: TODAY,
      scope: "The two FDA sentences quoted under 10-2.c4.",
      uncertainty: "FDA's concern is stated in general. It names no product, and the serum is invented.",
      status: "verified" },
  ],

  approve: [
    "Before anything comes out, notice the first move your thumb wants to make.",
    "Now yours. The last cart you filled, or nearly filled: what sent you there?",
    "If it was prescribed, call the prescriber or pharmacist today. Changing it is their decision.",
    "That's where I'd start.",
    "A cart has a total. It doesn't have a purpose until you give it one, and the purpose is the one thing in this lesson you can't read off a label.",
    "Each product gets the Shelf Edit's question: What would I want this product to do that nothing I own does now?",
    "If the answer isn't about three in the afternoon, the product is in the wrong cart.",
    "When the best possible answer changes nothing, the item goes.",
    "I'd let it wait before I let it go.",
    "This is where I'd put it.",
    "It is under the number, and her sentence did mention the lines beside her eyes, so I see the pull.",
    "Ask why the weekends get skipped before asking which tube.",
    "So a jar is closer to a subscription than a purchase.",
    "My rough guide for my own clients' bottles is",
    "Count what is left.",
    "Start from an empty cart. Write the goal, the number, and what you already own that serves it. Then let one item back in, only if it would do something for that goal that nothing you own does.",
    "Nothing is one good ending. It isn't the only one.",
    "Also right, and the question I'd ask.",
    "Back to your shelf. Find one thing on your shopping list with no goal you could say out loud, and let it go. \"Goes\" refers to shopping: what you already use stays, and so does anything prescribed.",
    "Here is my one goal, my number and what I already own. Is anything missing for that goal, or do I have it?",
    "Pickup question for Evelyn, not a line: has she ever talked a client out of a purchase, and what did she ask first? Her own first question would replace the invented shopper's sentence as the hinge of this case.",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "counter",
      shot: "The cart, as objects. Top-down on the counter, window light from one side. Five plain prop boxes in a row with a paper tag on each showing an invented name and price, and a sixth card reading the total. One hand takes away the box with the highest price, pauses, then puts it back in the row. Must stay visible: all five tags and the total card.",
      length: "0:25",
      teaches: "Taking out the most expensive item changes the total and answers nothing about what the cart is for.",
      needs: ["Five unbranded prop boxes with printed fictional tags", "A card with the fictional total", "Evelyn's consent to film her hands"] },
    { setup: "counter",
      shot: "The goal card goes down first. Same top-down frame, the five boxes pushed to the top edge. A hand lays down a card that reads \"Comfortable at 3 p.m.\" and a second that reads \"$60\". Then three things already owned are set beside the cards: a cleanser, a lotion, a sunscreen, all unbranded. Only then is one box, the cream, slid down next to the lotion. The other four stay at the edge.",
      length: "0:40",
      teaches: "The edit starts from the goal, the number and what is already owned, and lets one item back in.",
      needs: ["Two printed cards", "Three unbranded products standing in for what is owned", "A caption saying the goal, the prices and the products are invented"] },
    { setup: "sink",
      shot: "The free experiment. At the sink, hands only, side light from a window. The face is out of frame. Hands are rinsed and patted with a towel so they are damp, not dripping, and a small amount of lotion is spread over the back of one hand. Must stay visible: the damp skin before the lotion goes on.",
      length: "0:20",
      teaches: "Before a purchase, there is something to try with the product already owned: applying it to damp skin.",
      needs: ["An unbranded lotion", "A clean towel", "Her approval of showing this on the hand, not the face"] },
  ],

  changed: "The old card promised \"a routine that works\" and gave one for everyone to copy (vitamin C, a retinoid, peptides, a rich moisturizer) with an aphorism in place of evidence; none of it is sourced and Evelyn has written nothing on the subject. The new lesson is a case: an invented cart of five is edited against one checkable goal and one number, using the AAD's own shopping advice and FDA's line between cosmetic and drug claims, and it accepts two endings, a cart of one and a cart of none. Her own lines are her philosophy sentence and her rough guide to how long a bottle lasts.",
};
