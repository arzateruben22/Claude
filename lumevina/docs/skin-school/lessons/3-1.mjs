// Skin School, lesson 3-1: the model lesson (free). A text case, because no footage of Evelyn exists.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The scene is the owner's "Would you buy the second jar?" (MASTER-PROMPT.md) laid over the owner's workbook example
// (reference/LumeVina_The_Shelf_Edit.pdf, page 1: at home, in your cart, free sample). Workbook sentences are used as
// written and are listed in `claims` as scripts. Both jars, both labels, the sample and the $38 price are fictional
// and say so wherever they appear. One line is Evelyn's own: the pull quote before "One new fact" (her answer in
// knowledge/client-questions/cq-routine.md, where "stays, goes and waits" comes from). Every other first-person
// sentence is a script: see `approve`.
//
// Saved work lives under these block ids: first-look, jar-b (its question), ask-again, check, and the shelf block at stage "labels".

const FDA_GUIDE = "https://www.fda.gov/cosmetics/cosmetics-labeling-regulations/cosmetics-labeling-guide";
const FDA_FRAGRANCE = "https://www.fda.gov/cosmetics/cosmetic-ingredients/fragrances-cosmetics";
const FDA_BOTH = "https://www.fda.gov/cosmetics/cosmetics-laws-regulations/it-cosmetic-drug-or-both-or-it-soap";
const FDA_DRUG_FACTS = "https://www.fda.gov/drugs/information-consumers-and-patients-drugs/otc-drug-facts-label";
const AAD_BUDGET = "https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget";
const CQ = "knowledge/client-questions/cq-routine.md";
const WORKBOOK = "docs/skin-school/reference/LumeVina_The_Shelf_Edit.pdf";
const BRIEF = "docs/skin-school/MASTER-PROMPT.md";
const THIS = "docs/skin-school/lessons/3-1.mjs";
const TODAY = "2026-12-14";

export default {
  id: "3-1",
  title: "Would you buy the second jar?",
  format: "case",
  minutes: 10,
  skill: "Compare two ingredient lists and say what they can and cannot tell you.",
  dek: "Two made-up moisturizers, one of them still in a cart. Read both ingredient lists, then say what they prove and what they leave open.",
  lede: "A moisturizer sits on the counter with half a jar left. You like it. On your phone a second jar waits in a cart at $38, because its label names an ingredient you keep hearing about. Both jars are invented, and so is the price. Before either one gets turned around, I want your first answer.",

  body: [
    {
      type: "case",
      id: "first-look",
      title: "Before you read the back",
      fiction: "Fictional exercise. The price is illustrative.",
      scene: "At home: <strong>Daily Moisture Cream</strong>, half a jar left. In your cart: <strong>Niacinamide Barrier Cream</strong>, $38, \"niacinamide\" across its front.",
      steps: [
        {
          say: "You like the one you have. What would the other one need to do better?",
          ask: "What happens to the jar in the cart?",
          opts: [
            { x: "Buy it.",
              fb: "Then something on that front label made a case to you, and it's worth catching while it's fresh. Hold on to it. In a minute you'll see whether the back of the jar can support what the front suggested. If it can't, the cart will still be there." },
            { x: "Leave it.",
              fb: "You're trusting a jar you know over one you've only read about, which is a sound place to start. Keep one question open: what would have to be true for the first jar to be worth replacing? If you can't name it, leaving the cart is easy. If you can, we have something to look for." },
            { x: "Find out more first.",
              fb: "Good, and now make it specific, because \"more\" can turn into an evening of reviews. Which single detail would settle it for you: what's in the jar, how much of it, how it feels, or what it costs you per month? Keep that detail in mind when the jars turn around." },
            { x: "Skip. Show me the labels.",
              fb: "Fair. Some people want the evidence before they commit to anything. The labels are next, and you can come back to this." },
          ],
        },
        {
          ask: "Which detail decided it?",
          opts: [
            { x: "The ingredient on the front.",
              fb: "That is the front label doing its work: it picks the one word it wants you to remember. A word on the front doesn't come with an amount unless one is printed beside it, and the jar you already own may hold the same ingredient without advertising it. Check both backs." },
            { x: "The price.",
              fb: "Thirty-eight dollars is a fact about your budget, and it counts. It isn't a fact about the cream. A higher price doesn't show that a formula does more, and a lower one doesn't show that it does less." },
            { x: "The one I have works.",
              fb: "That is evidence the second jar can't offer yet: weeks of your own skin wearing the first one. Nothing printed on a label outranks it. It's still worth knowing what, exactly, you'd be giving up or gaining." },
            { x: "A feeling. I'm not sure.",
              fb: "Honest, and you have company. A decision with no reason attached is hard to revisit later. By the end of this lesson the aim is one reason you could say out loud." },
          ],
        },
      ],
      save: { prompt: "Before I spend: what would I want this product to do that nothing I own does now?" },
    },

    { type: "p", x: "Now turn both jars around." },

    {
      type: "label",
      id: "jar-a",
      title: "At home: Daily Moisture Cream",
      kind: "inci",
      mark: "Niacinamide",   // set in the accent on both labels; the pair's phone strip counts its place in each list
      fiction: "Fictional label, written for this exercise.",
      lines: [
        { x: "Ingredients: Water, Glycerin, Caprylic/Capric Triglyceride, Cetearyl Alcohol, Dimethicone, Squalane, Glyceryl Stearate, Ceteareth-20," },
        { x: "Niacinamide,",
          note: "Ninth, and the front of this jar never mentions it. A rank, not a percentage." },
        { x: "Panthenol, Carbomer, Sodium Hydroxide, Disodium EDTA,",
          note: "Somewhere the amounts drop to 1% or less, and from there the order is free [1]. Nothing marks the spot." },
        { x: "Phenoxyethanol, Ethylhexylglycerin." },
      ],
    },

    {
      type: "label",
      id: "jar-b",
      title: "In your cart: Niacinamide Barrier Cream",
      kind: "inci",
      mark: "Niacinamide",
      fiction: "Fictional label, written for this exercise.",
      lines: [
        { x: "Ingredients: Water, Glycerin," },
        { x: "Niacinamide," },
        { x: "Cetearyl Alcohol, Caprylic/Capric Triglyceride, Dimethicone, Glyceryl Stearate, Ceteareth-20, Phenoxyethanol," },
        { x: "Fragrance,",
          note: "Scent ingredients can be listed together under this one word [2]. It says nothing about amounts." },
        { x: "Ceramide NP, Sodium Hyaluronate,",
          note: "After fragrance, which proves little: at 1% or under the order is free [1], so these could be below the fragrance or above it." },
        { x: "Carbomer, Sodium Hydroxide, Disodium EDTA." },
      ],
      ask: {
        q: "Niacinamide is third on this list and ninth on the other. Does that prove this jar has more of it?",
        opts: [
          { x: "Yes. Third beats ninth.",
            fb: "You found a difference, and it's on the right line. The list still doesn't give us the percentage in each jar. Third is a rank inside one recipe and ninth is a rank inside another, and the two recipes share no scale: a richer cream can put eight ingredients ahead of its niacinamide and still hold more of it than a thinner one that lists it third. What else would you want to compare?" },
          { x: "Probably. It's the better guess.",
            fb: "It might be. \"Probably\" is the honest word, and it's also the word to notice: you would be spending $38 on a guess about a number neither label prints. If the amount matters to you, the maker is the one who knows it. Some print a percentage on the box, and some may answer if you write and ask." },
          { x: "I can't tell from these two lists.",
            fb: "That's my answer too, and it isn't a dodge. You read both lists correctly and found the edge of what they say: an order inside each jar, no amounts, and no way to line one jar up against the other. \"I can't tell from this,\" followed by what's missing, is the skill this lesson is for." },
        ],
      },
    },

    { type: "p",
      x: "US rules ask for ingredients in descending order of predominance, most first [1]. Anything at 1% or less may follow in any order. Color additives may come last, in any order, at any amount. When a product is also a drug, as a moisturizer with SPF is, its active ingredients are declared first, with their amounts [1][3][4]. For everything else, amounts need not be printed." },

    {
      type: "table",
      cap: "FDA's own example, a pressed powder, in an order the rules allow [1]. The percentages are never on the package.",
      head: ["As printed", "Percent in the recipe"],
      rows: [
        ["Talc", "75"],
        ["Kaolin", "7.5"],
        ["Zinc Stearate", "5"],
        ["Mineral Oil", "3"],
        { note: "From here: 1% or less, any order" },
        ["Lanolin", "0.2"],
        ["Isopropyl Myristate", "0.9"],
        ["Fragrance", "0.1"],
        ["Lanolin Oil", "0.5"],
        { note: "Colors: any order, any amount" },
        ["Titanium Dioxide", "5"],
        ["Ultramarine Blue", "0.05"],
        ["Iron Oxides", "2.5"],
      ],
    },

    { type: "p",
      x: "The order holds for four lines, then stops meaning anything: lanolin oil sits under fragrance at five times the amount, and titanium dioxide, a color, at fifty times. On a real label nothing shows where the 1% line falls. Fragrance doesn't mark it. Nothing does." },

    {
      type: "fig",
      name: "label-anatomy",
      cap: "The jar at home again. The 1% line could sit in either place; the label shows neither.",
      alt: "The back of the fictional Daily Moisture Cream, with its ingredient list. A dashed line is drawn above the row that holds niacinamide and another below it, each with a question mark. The label itself does not show where the amounts drop to one percent or less.",
    },

    {
      type: "callout",
      kind: "limit",
      h: "What two lists cannot tell you",
      items: [
        "The amount of anything, unless it is a drug active with its amount printed.",
        "Whether the pricier jar is better. Products don't need to be expensive to be effective [5].",
        "How a cream feels, wears under makeup or suits your skin.",
      ],
    },

    // A list also cannot say which ingredient your skin objected to: the lesson's question for a doctor or pharmacist
    // sits here, where it arises, and not at the foot of the page.
    { type: "ask", who: "clinician" },

    {
      type: "mistake",
      what: "Reading position as strength: \"it's higher on this list, so this jar is stronger.\" Its cousin: \"anything after fragrance is a trace.\"",
      why: "Both turn a long list into one quick answer, and near the top of a single list, order does mean something.",
      fix: "Before acting on a list, finish this sentence: \"This shows the order inside one product, down to a line I can't see. It doesn't show ___.\" Then name who can fill the blank: the maker, or your own skin.",
    },

    // Her own sentence, quoted from "I'll tell you" (it opens "Send me a photo of what you're using and", which this
    // course must not read as an invitation). It is where "stays, goes and waits" comes from, set just before the
    // lesson first uses the three words.
    { type: "quote",
      x: "I'll tell you what stays, what goes and what waits.",
      from: "From my client notes, to a client asking about products they already own",
      src: CQ },

    {
      type: "case",
      id: "ask-again",
      title: "One new fact",
      fiction: "Fictional exercise. The price is illustrative.",
      scene: "Both jars are face down again.",
      steps: [
        {
          say: "The jar you own balls up under makeup, so you've been skipping it on workdays.",
          ask: "Same cart, same $38. What now?",
          opts: [
            { x: "Buy the second jar.",
              fb: "Now there is a job for it: a moisturizer you can wear to work. That's a better reason than a word on the front. One caution before the money moves: nothing on its list says how it sits under makeup either. You'd be paying to find out." },
            { x: "Leave it. The first jar is for evenings.",
              fb: "Defensible. The first jar still does its job at night, where makeup isn't a question, and you've spent nothing. You've also left workday mornings as they are. If that suits you, empty the cart. If it nags at you, it's a question worth writing down." },
            { x: "Try it before buying.",
              fb: "This is the option the new fact opened. Now you have a reason to compare the two, and the comparison you need happens on your face, not on the labels. You could ask for a labeled sample of the $38 cream and see how it wears under your usual foundation." },
            { x: "Change how I use the first jar.",
              fb: "Worth trying before any money is spent. Whether the balling up comes from this cream, from the amount, or from what goes over it is something I can't see from here, and a label can't either. It's a fair question for an esthetician who can look at the products together." },
          ],
          then: "Two of those answers disagree, and both hold up: people mind the workday gap differently. Then a free sample turns up in your bag. Its directions have rubbed off.",
        },
        {
          ask: "Where does the sample go?",
          opts: [
            { x: "Stays. I'll use it tomorrow.",
              fb: "Wanting to try it is fair. The trouble is the packet: with the directions rubbed off you can't tell how it's meant to be used, how much, or how often, and a guess is a poor first meeting with a new product. Once you've read the full directions, this can become a good answer." },
            { x: "Goes. I can't read it.",
              fb: "I understand the impulse. In this course Goes is about shopping, and this was free, so there is nothing to take off a list. The decision in front of you is whether to try it, and you can't make that one well until you've read how it's used." },
            { x: "Waits.",
              fb: "That's where I'd put it. One way to say it: \"I'll set the sample aside. I want to read the full directions before I decide whether to try it.\" Waits is not a polite word for never. It comes with a question and a name: here, the maker, whose full-size box or website should carry the directions." },
          ],
        },
      ],
      save: { prompt: "Now one of your own. Name a product you own or nearly bought, what you'll do with it, and why. If the honest answer is \"I can't tell yet,\" write what would settle it." },
    },

    // "Change how I use the first jar" ends on a question for an esthetician; the lesson's own question for one follows.
    { type: "ask", who: "evelyn" },

    {
      type: "check",
      id: "check",
      title: "Two more labels",
      items: [
        {
          ask: "A serum's front says \"with peptides.\" On the back, the peptide comes after fragrance. How much is in the bottle?",
          opts: [
            { x: "Almost none. It's after fragrance.",
              fb: "That is the shortcut this lesson retires. Fragrance has no fixed place and no fixed amount. In FDA's own example, lanolin oil is printed after fragrance at five times the amount." },
            { x: "Plenty, or it wouldn't be on the front.",
              fb: "The front tells you the maker wants you to notice the ingredient. It gives no amount unless one is printed, and the back doesn't supply one." },
            { x: "The list doesn't say.", ok: true,
              fb: "Yes. It could be under 1% or over. If the amount matters to your decision, that is a question for the maker, and \"they wouldn't tell me\" is an answer too." },
          ],
        },
        {
          ask: "A moisturizer with SPF 30 (invented) prints \"Zinc Oxide 12%\" in a boxed panel above its ingredient list. A friend says zinc oxide must be the main ingredient.",
          opts: [
            { x: "She's right. First means most.",
              fb: "First means most only inside the ordinary ingredient list. Sun protection makes this product a drug as well as a cosmetic, so the active ingredient is declared ahead of the rest wherever it would rank by amount." },
            { x: "It's first because it's the active ingredient.", ok: true,
              fb: "Yes, and the panel gives its amount. This is the rare line on a shelf that hands you a number, and it does so because the rules for drug ingredients differ from the rules for the rest of the jar." },
            { x: "Neither. Labels can't be trusted.",
              fb: "Too far the other way. This panel states an amount, and the list under it still ranks whatever is above 1%. The skill is knowing which lines carry which kind of information." },
          ],
        },
      ],
    },

    {
      type: "shelf",
      stage: "labels",
      prompt: "Back to your own shelf. Find one decision that rested on an ingredient's place in a list or a word on the front. If the reason no longer holds, change it and say why.",
    },
  ],

  takeaway: [
    "A list ranks ingredients inside one product, most first, and only down to 1%.",
    "At 1% or less the order is free, and no ingredient marks where that line falls.",
    "Position is not a percentage. When a list can't settle it, say so and name who can.",
  ],

  ask: {
    evelyn: "Two of my products seem to do the same job. Which would you keep, and what would you want to know first?",
    clinician: "A product gave me a rash, burning or swelling, or I avoid an ingredient because of an allergy: which names on this list should I ask about? Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
  },

  sources: [
    { n: 1, title: "Cosmetics Labeling Guide", publisher: "U.S. Food and Drug Administration", url: FDA_GUIDE },
    { n: 2, title: "Fragrances in Cosmetics", publisher: "U.S. Food and Drug Administration", url: FDA_FRAGRANCE },
    { n: 3, title: "Is It a Cosmetic, a Drug, or Both? (Or Is It Soap?)", publisher: "U.S. Food and Drug Administration", url: FDA_BOTH },
    { n: 4, title: "The Over-the-Counter Drug Facts Label", publisher: "U.S. Food and Drug Administration", url: FDA_DRUG_FACTS },
    { n: 5, title: "Skin care on a budget", publisher: "American Academy of Dermatology", url: AAD_BUDGET },
  ],

  // Every source below was opened with curl on 2026-12-14 and the quoted words were read on the page.
  claims: [
    { id: "3-1.c1",
      text: "US rules ask for ingredients in descending order of predominance, most first [1].",
      was: "Ingredients run from most to least, down to 1%.",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "Cosmetics sold at retail in the United States (21 CFR 701.3). FDA, under \"Order of Ingredient Declaration\": \"The ingredients must be listed in descending order of predominance. However, there are a few exceptions to this requirement.\"",
      uncertainty: "The FDA page is marked current as of 02/25/2022. The regulation text itself (eCFR) could not be opened from here. Other countries have their own rules.",
      status: "verified" },
    { id: "3-1.c2",
      text: "Anything at 1% or less may follow in any order.",
      was: "The first five are most of the formula; anything after fragrance is a trace.",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US cosmetic ingredient declarations. FDA: \"Ingredients present at a concentration not exceeding 1% may be listed in any order after the listing of the ingredients present at more than 1% in descending order of predominance. [§ 701.3(f)(2)]\"",
      uncertainty: "This is an option, not a duty: a maker may also keep strict descending order all the way down, and the label does not say which was used.",
      status: "verified" },
    { id: "3-1.c3",
      text: "Color additives may come last, in any order, at any amount.",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US cosmetic ingredient declarations. FDA: \"Color additives of any concentration may be listed in any order after the listing of the ingredients which are not color additives [§ 701.3(f)(3)].\"",
      uncertainty: "Also an option. Shade ranges have a further \"May contain\" rule that this lesson does not teach.",
      status: "verified" },
    { id: "3-1.c4",
      text: "When a product is also a drug, as a moisturizer with SPF is, its active ingredients are declared first, with their amounts [1][3][4].",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US products that are both cosmetic and drug. FDA guide: \"If the cosmetic is also a drug, section 502(c) of the FD&C Act requires that the active drug ingredient(s) be declared before declaration of the cosmetic ingredients.\" FDA, Is It a Cosmetic, a Drug, or Both: \"moisturizers and makeup marketed with sun-protection claims are cosmetic/drug products.\" FDA, Drug Facts label page: \"Active Ingredient(s). The substance(s) in the product that cause the intended therapeutic effect. This also states the amount of substance(s) for each dosage unit.\"",
      uncertainty: "The lesson says \"amount\", not \"percentage\": that a sunscreen panel gives the amount as a percentage rests on 21 CFR 201.66, which was not opened. FDA pages checked are dated 02/25/2022, 09/11/2024 and 09/02/2026.",
      status: "verified" },
    { id: "3-1.c5",
      text: "For everything else, amounts need not be printed.",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US cosmetic ingredient declarations. FDA, in its lipstick example: \"The concentrations (which need not be declared by regulation) are provided in parentheses.\"",
      uncertainty: "A maker may print a percentage by choice, on the front or the back.",
      status: "verified" },
    { id: "3-1.c6",
      text: "On a real label nothing shows where the 1% line falls. Fragrance doesn't mark it. Nothing does.",
      was: "Fragrance is usually under 1%, so what follows it is tiny.",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US cosmetic labels. This follows from § 701.3(f)(2) and from amounts not being declared: the line is a concentration and concentrations are not printed.",
      uncertainty: "FDA does not say this in these words; it is our reading of the rule and of FDA's pressed powder example. No ingredient is named in the rule as a marker.",
      status: "verified" },
    { id: "3-1.c7",
      text: "The order holds for four lines, then stops meaning anything: lanolin oil sits under fragrance at five times the amount, and titanium dioxide, a color, at fifty times.",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "FDA's hypothetical pressed powder under \"Declaration of Color Additives and Ingredients Present at One Percent or Less\". Recipe: Talc (75), Kaolin (7.5), Zinc Stearate (5), Titanium Dioxide (5), Mineral Oil (3), Iron Oxides (2.5), Isopropyl Myristate (0.9), Lanolin Oil (0.5), Lanolin (0.2), Fragrance (0.1), Ultramarine Blue (0.05). FDA's alternate declaration: Talc, Kaolin, Zinc Stearate, Mineral Oil, Lanolin, Isopropyl Myristate, Fragrance, Lanolin Oil, Titanium Dioxide, Ultramarine Blue, Iron Oxides. The table shows that order with the recipe's numbers beside it.",
      uncertainty: "A teaching example from FDA for a powder, not a moisturizer. It shows what the rule permits, not what any maker does.",
      status: "verified" },
    { id: "3-1.c8",
      text: "Scent ingredients can be listed together under this one word [2]. It says nothing about amounts.",
      was: "\"Clean\", \"natural\" and \"hypoallergenic\" have no legal definition. Fragrance can hide dozens.",
      kind: "regulation", source: FDA_FRAGRANCE, checked: TODAY,
      scope: "US cosmetics. FDA: \"under U.S. regulations, fragrance and flavor ingredients can be listed simply as “Fragrance” or “Flavor.”\"",
      uncertainty: "The old sentence about \"clean\", \"natural\" and \"hypoallergenic\" was cut from this lesson and was not re-checked. FDA page dated 02/28/2022.",
      status: "verified" },
    { id: "3-1.c9",
      text: "Products don't need to be expensive to be effective [5].",
      kind: "research", source: AAD_BUDGET, checked: TODAY,
      scope: "General advice from board-certified dermatologists. AAD: \"it’s important to remember that products don’t need to be expensive to be effective.\"",
      uncertainty: "It is general guidance and says nothing about any particular pair of products. Page shows \"Last updated: 11/6/26\".",
      status: "verified" },
    { id: "3-1.c10",
      text: "Third is a rank inside one recipe and ninth is a rank inside another, and the two recipes share no scale: a richer cream can put eight ingredients ahead of its niacinamide and still hold more of it than a thinner one that lists it third.",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "Arithmetic that follows from descending order without printed amounts. Example: 3% niacinamide can sit ninth behind eight ingredients at 3% or more, while 2% sits third behind water and glycerin. Both jars are fictional.",
      uncertainty: "Not a statement FDA makes. In practice an ingredient listed third is often present at a higher level than the same ingredient listed ninth elsewhere; the two lists cannot confirm it.",
      status: "verified" },
    { id: "3-1.c11",
      text: "Some print a percentage on the box, and some may answer if you write and ask.",
      kind: "practice", source: THIS, checked: TODAY,
      scope: "Makers of cosmetics in general.",
      uncertainty: "No source was opened for this. It is the writer's general knowledge and is hedged in the text.",
      status: "pending-source" },
    { id: "3-1.c12",
      text: "Whether the balling up comes from this cream, from the amount, or from what goes over it is something I can't see from here, and a label can't either.",
      kind: "practice", source: THIS, checked: TODAY,
      scope: "A first-person line written for Evelyn about why a moisturizer can ball up under makeup.",
      uncertainty: "No source was opened and nothing in knowledge/ covers it. The three possible causes are the writer's; Evelyn should confirm or replace them.",
      status: "pending-evelyn" },
    { id: "3-1.c13",
      text: "You like the one you have. What would the other one need to do better?",
      kind: "script", source: BRIEF, checked: TODAY,
      scope: "The owner's draft opening line for this scene, proposed for Evelyn to say.",
      uncertainty: "Not her words until she approves them.",
      status: "pending-evelyn" },
    { id: "3-1.c14",
      text: "Before I spend: what would I want this product to do that nothing I own does now?",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook, page 2, \"Before I spend\", used as written as the first save prompt.",
      uncertainty: "The owner's wording, not yet reviewed by Evelyn.",
      status: "pending-evelyn" },
    { id: "3-1.c15",
      text: "You could ask for a labeled sample of the $38 cream and see how it wears under your usual foundation.",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook, page 1, used as written. \"What if your moisturizer balls up under makeup?\" and \"Now you have a reason to compare the two\" come from the same paragraph.",
      uncertainty: "Whether a maker or store will give a labeled sample varies. The lesson states the workbook's \"what if\" as a fact of the scene (\"The jar you own balls up under makeup, so you've been skipping it on workdays\"), following the owner's scene outline.",
      status: "pending-evelyn" },
    { id: "3-1.c16",
      text: "I'll set the sample aside. I want to read the full directions before I decide whether to try it.",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook, page 1, \"Waits\", used as written.",
      uncertainty: "\"Stays, goes and waits\" are Evelyn's words (knowledge/client-questions/cq-routine.md); the definitions used in this course are a proposal.",
      status: "pending-evelyn" },
    { id: "3-1.c17",
      text: "Sun protection makes this product a drug as well as a cosmetic, so the active ingredient is declared ahead of the rest wherever it would rank by amount.",
      kind: "regulation", source: FDA_BOTH, checked: TODAY,
      scope: "US moisturizers and makeup sold with sun-protection claims. FDA: \"the drug ingredients must be listed alphabetically as \"Active Ingredients,\" followed by cosmetic ingredients, listed in descending order of predominance as \"Inactive Ingredients.\"\"",
      uncertainty: "The \"Zinc Oxide 12%\" label in the question is invented. FDA page dated 09/11/2024.",
      status: "verified" },
    { id: "3-1.c19",
      text: "I'll tell you what stays, what goes and what waits.",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "Her answer to \"Can I keep using my own products with the ones you gave me?\": \"Send me a photo of what you're using and I'll tell you what stays, what goes and what waits.\" Said to her own clients.",
      uncertainty: "The pull quote starts at \"I'll tell you\", so that a student does not read it as an invitation to send a photo: the course assesses no photographs. The course's definitions of the three words are a proposal (see 3-1.c16).",
      status: "verified" },
    { id: "3-1.c20",
      text: "The jar at home again. The 1% line could sit in either place; the label shows neither.",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "The caption of the label figure (docs/skin-school/figures/label-anatomy.svg), which sets the fictional list of the jar at home with a dashed line above and below the row that holds niacinamide. It draws the same reading of § 701.3(f)(2) as claim 3-1.c6.",
      uncertainty: "Both positions are illustrations. The line could be anywhere below the ingredients above 1%, and a maker may keep strict descending order all the way down.",
      status: "verified" },
    { id: "3-1.c18",
      text: "It comes with a question and a name: here, the maker, whose full-size box or website should carry the directions.",
      kind: "practice", source: THIS, checked: TODAY,
      scope: "Where to find directions for a sample whose own print is unreadable.",
      uncertainty: "No source was opened. \"Should\" is a hedge: not every maker posts directions.",
      status: "pending-source" },
  ],

  approve: [
    "Before either one gets turned around, I want your first answer.",
    "You like the one you have. What would the other one need to do better?",
    "Now turn both jars around.",
    "Before I spend: what would I want this product to do that nothing I own does now?",
    "That's my answer too, and it isn't a dodge.",
    "\"I can't tell from this,\" followed by what's missing, is the skill this lesson is for.",
    "Before acting on a list, finish this sentence: \"This shows the order inside one product, down to a line I can't see. It doesn't show ___.\" Then name who can fill the blank: the maker, or your own skin.",
    "The jar you own balls up under makeup, so you've been skipping it on workdays.",
    "Whether the balling up comes from this cream, from the amount, or from what goes over it is something I can't see from here, and a label can't either.",
    "It's a fair question for an esthetician who can look at the products together.",
    "You could ask for a labeled sample of the $38 cream and see how it wears under your usual foundation.",
    "I understand the impulse.",
    "That's where I'd put it.",
    "One way to say it: \"I'll set the sample aside. I want to read the full directions before I decide whether to try it.\"",
    "Waits is not a polite word for never.",
    "Now one of your own. Name a product you own or nearly bought, what you'll do with it, and why. If the honest answer is \"I can't tell yet,\" write what would settle it.",
    "Back to your own shelf. Find one decision that rested on an ingredient's place in a list or a word on the front. If the reason no longer holds, change it and say why.",
    "Two of my products seem to do the same job. Which would you keep, and what would you want to know first?",
  ],

  // Proposals only. Nothing has been filmed. Timings follow the owner's scene outline and are editing targets.
  shoot: [
    { setup: "counter",
      shot: "The jar lands. Camera locked off at counter height, three-quarter angle, window light from one side and no overhead light. One hand sets the half-used jar down, lifts the lid and lays it beside the jar so the level inside shows. A phone lies face up at the edge of frame with a mock cart on screen. Keep the sound of the jar and the lid, no music. Must stay visible: how full the jar is, and the cart total.",
      length: "0:12",
      teaches: "The stake before any introduction: a jar that works, and a second one waiting in a cart.",
      needs: ["Two prop jars with printed fictional labels, marked as props, no real brand", "A phone showing a mock cart with the illustrative price", "Evelyn's consent to film her hands", "Her approval of the draft opening line"] },
    { setup: "counter",
      shot: "First answer. Same frame, hands out of shot, held still while the choices sit on screen as text (buy, leave it, find out more, skip). No zoom.",
      length: "0:23",
      teaches: "The student commits to a first impression, and to the detail behind it, before any evidence.",
      needs: "On-screen text for the four choices, and the same choices in the transcript" },
    { setup: "counter",
      shot: "Turning the jars. Wide at normal speed: both hands turn the jars so the backs face the lens, then let go. Cut on the turn to two close inserts, one label at a time, square to the lens and filling the frame, each held at least twelve seconds. Soft side light with a white card opposite to take the glare off the curve of the jar. A fingertip comes to rest under the niacinamide line on each label without covering any text. Must stay visible: the whole ingredient list, sharp from the first word to the last.",
      length: "0:40",
      teaches: "The same ingredient is third on one list and ninth on the other, and the viewer has time to read both.",
      needs: ["Label artwork set large enough to read on a phone", "A still of each label for tap to enlarge, with the list as text beside it"] },
    { setup: "counter",
      shot: "What the label can tell us. Stay on the close insert of the cart jar's list. A fingertip travels down from the first ingredient, slows in the middle, and hovers without landing: the 1% line is somewhere and nothing marks it. Then back to the wide frame as one hand slides the phone with the cart to the far edge of the counter and leaves it there.",
      length: "0:40",
      teaches: "Position on a list is not a percentage, and price does not settle the choice either.",
      needs: "A proposed voice-over script for Evelyn, to be written from this lesson once she has approved its wording" },
    { setup: "desk",
      shot: "FDA's example on paper. Top-down on a printed sheet of FDA's pressed powder list with the recipe's percentages in a second column. A pen touches fragrance, then lanolin oil, then titanium dioxide. Even daylight, no shadow from the hand across the numbers. Must stay visible: both columns for the full eleven lines.",
      length: "0:30",
      teaches: "In a list the rules allow, lanolin oil is printed after fragrance at five times the amount, and a color at fifty times.",
      needs: "A printed sheet set from the table in this lesson, with FDA named as the source on the sheet" },
    { setup: "counter",
      shot: "One new fact. Wide frame again with both jars face down. One hand rests on the first jar while the new fact is given. Do not stage product balling up on skin unless it happens with a real product in the room; the fact can be spoken and shown as on-screen text.",
      length: "0:35",
      teaches: "A fact no label carries can change a sound decision, and two people can still choose differently.",
      needs: "Draft wording for the new fact, for her approval" },
    { setup: "counter",
      shot: "The sample waits. Top-down. Three plain cards on the counter read Stays, Goes and Waits. A foil sample is turned over to show a back too worn to read, held close for four seconds, then set on the Waits card. The first jar is already on Stays and the phone lies face down beside Goes. Hands leave the frame and the shot holds.",
      length: "0:40",
      teaches: "Waits is a decision with a question and a person attached, not a way of avoiding one.",
      needs: ["Three printed cards", "A prop foil sample with no brand and a deliberately worn back"] },
    // Pickup requests: evidence the lesson does not have. Nothing below exists yet.
    { setup: "counter",
      shot: "Pickup request, interview: the second question. Evelyn at the counter with two prop moisturizers that seem to do the same job. Medium close at eye level, window light from one side, her hands and both jars in frame. From off camera she is asked \"A client shows you these two. What do you ask next?\" and, after her answer, \"What would make you keep both?\" No script: her answer in her own cadence, with the pause before the second question left in. Must stay visible: her hands as she turns one jar to read its back.",
      length: "0:45",
      teaches: "The moment a second question replaces a first impression: what she wants to know before anything stays, goes or waits.",
      needs: ["Evelyn's consent to be filmed and recorded", "Two prop jars with fictional labels, marked as props", "Her review of the take before any use", "A transcript and captions made from what she actually answers"] },
    { setup: "sink",
      shot: "Pickup request, a still photograph for the course's entry page, in place of the treatment-room portrait used there now. Evelyn's hands at a bathroom sink, turning a jar around to read its back; her face may be in frame, and no client is. Daylight, counter height, three-quarter angle, room for a square crop. Must stay visible: the back of the jar toward the lens, and the edge of the sink.",
      length: "0:05",
      teaches: "The course happens at the student's own sink, with a jar turned around, and not in a treatment room.",
      needs: ["Evelyn's consent for a photograph used on the course page", "A prop jar with a fictional label", "A plain sink and counter"] },
  ],

  changed: "The old two-minute card taught shortcuts, among them that anything after fragrance is a trace, which FDA's labeling guide does not support; it is now a ten-minute case in which the student compares two fictional labels side by side, reads FDA's own example with the numbers put back, and saves a decision. The line about \"clean\", \"natural\" and \"hypoallergenic\" was cut rather than re-sourced. After review the label figure was redrawn with Jar A's own list and added under FDA's table, and one sentence of Evelyn's (\"I'll tell you what stays, what goes and what waits\") is quoted where the three words first appear.",
};
