// Skin School, lesson 5-3: an exercise. The student looks for a featured ingredient in what they already own, by the
// name an ingredient list uses, before a separate product for it is bought.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
// Second reader (checking desk), 2026-12-14: every cited page was opened again and set beside its sentence; several
// sentences were brought down to what their source says. Still a draft, and still not reviewed by Evelyn.
//
// The old lesson's `try` ("Find one of these already in your routine") was the one true and useful line in it, and it is
// now the whole lesson. Its ingredient claims (what niacinamide, hyaluronic acid and azelaic acid do, and at what
// percentage) are gone: the references opened do not support them as written, and the skill does not need them.
// Dana and her shelf are the fictional sample shelf (sample-shelf.mjs). Her toner's list and the $24 serum are invented
// for this lesson and say so. Evelyn has said almost nothing on these ingredients; her only words here are "doubling
// up" (knowledge/client-questions/cq-routine.md). The "Before I spend" question is the owner's workbook wording.
//
// Saved work lives under these block ids: my-ingredient, dana-toner (its question), danas-shelf, my-search, the-cart, check,
// and the shelf block at stage "labels".

const FDA_GUIDE = "https://www.fda.gov/cosmetics/cosmetics-labeling-regulations/cosmetics-labeling-guide";
const CIR_HA = "https://pubmed.ncbi.nlm.nih.gov/19636067/";
const CIR_C = "https://pubmed.ncbi.nlm.nih.gov/16154915/";
const CIR_B3 = "https://pubmed.ncbi.nlm.nih.gov/16596767/";
const WOHLRAB = "https://pubmed.ncbi.nlm.nih.gov/24993939/";
const FDA_BHA = "https://www.fda.gov/cosmetics/cosmetic-ingredients/beta-hydroxy-acids";
const AAD_MOIST = "https://www.aad.org/public/everyday-care/skin-care-basics/dry/pick-moisturizer";
const M006 = "https://www.accessdata.fda.gov/drugsatfda_docs/omuf/monographs/OTC%20Monograph_M006-Topical%20Acne%20drug%20products%20for%20OTC%20Human%20Use%2011.23.2021.pdf";
const CQ = "knowledge/client-questions/cq-routine.md";
const WORKBOOK = "docs/skin-school/reference/LumeVina_The_Shelf_Edit.pdf";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const TODAY = "2026-12-14";

export default {
  id: "5-3",
  title: "You may already own it",
  format: "exercise",
  minutes: 12,
  skill: "Check whether a featured ingredient is already in something you own before you buy a separate product for it.",
  dek: "A serum is named for one ingredient, and the ingredient may already be on your shelf under another name. Find it first. Then decide whether the serum has a job left.",
  lede: "The serum in Dana's cart is named for its ingredient: hyaluronic acid, in the biggest type on the label. She has been hearing about it for a month. What she hasn't done is turn around the products already by her sink. Dana is invented, and so is everything she owns. Before you watch her look, name the ingredient you've been circling yourself.",

  body: [
    {
      type: "try",
      id: "my-ingredient",
      title: "The ingredient you keep hearing about",
      x: "No looking yet. If nothing comes to mind, borrow Dana's: hyaluronic acid.",
      fields: [
        { id: "ingredient", label: "An ingredient I've thought of buying a product for", kind: "text" },
        { id: "guess", label: "Is it already on my shelf?", kind: "choice", opts: ["Yes", "No", "No idea"] },
      ],
      done: "you have a guess you can check.",
    },

    { type: "p",
      x: "The front of a bottle tends to use the name people recognize. The list on the back can't choose: US rules require each ingredient to be identified by an established name [1]. The two can differ, so a search for the front word finds nothing, and you conclude you don't own it." },

    {
      type: "ref",
      title: "Front name, list name",
      rows: [
        { k: "Hyaluronic acid", v: "Hyaluronic Acid, Sodium Hyaluronate or Potassium Hyaluronate [2]." },
        { k: "Vitamin C", v: "Ascorbic Acid, or a relative such as Sodium Ascorbyl Phosphate, Magnesium Ascorbyl Phosphate or Ascorbyl Palmitate [3]." },
        { k: "Vitamin B3", v: "Niacinamide, sometimes Nicotinamide [4][5]." },
        { k: "Salicylic acid, or BHA", v: "Salicylic Acid, or a related substance such as Sodium Salicylate or Willow Extract [6]." },
      ],
      note: "The card is not complete. If the front word isn't on the list, ask the maker what they call it.",
    },

    {
      type: "label",
      id: "dana-toner",
      title: "By the sink: Dana's hydrating toner",
      kind: "inci",
      fiction: "A fictional label, written for this exercise.",
      lines: [
        { x: "Ingredients: Water, Glycerin, Butylene Glycol," },
        { x: "Sodium Hyaluronate,",
          note: "One of the forms of hyaluronic acid a list may name [2]. The front of this toner says only \"hydrating.\"" },
        { x: "Panthenol, Allantoin, Citric Acid, Phenoxyethanol.",
          note: "No amounts, so the list can't say whether the serum holds more. That is the lesson of <a href=\"skin-school/lesson/3-1/\">the second jar</a>." },
      ],
      ask: {
        q: "Does Dana already own hyaluronic acid?",
        opts: [
          { x: "No. It isn't on this list.",
            fb: "Not under that name, and that is the trap: you searched for the word on the front of the serum. Look at the line after butylene glycol. Sodium hyaluronate is hyaluronic acid's sodium salt, and a cosmetic can list either [2]." },
          { x: "Yes, as sodium hyaluronate.",
            fb: "Yes. It is the sodium salt of hyaluronic acid, which is the form this toner lists [2]. Hold on to what the list doesn't tell her: how much is in the toner, or in the serum. \"I already own it\" is true. \"I own just as much\" is unknown." },
          { x: "Yes, so the serum is a waste of money.",
            fb: "The first half is right. The second goes further than the list does. The serum might hold more, or feel different on her skin, or do nothing she'd notice: none of that is printed. What Dana can say is that she has no reason yet to think the serum does something her toner doesn't." },
        ],
      },
    },

    {
      type: "steps",
      title: "Search a shelf",
      items: [
        { h: "Find the list.", x: "A cosmetic's list is required on the outer package, which may be the box you threw away [1]. If the box is gone, try the maker." },
        { h: "Look for a Drug Facts panel.", x: "A sunscreen or an acne product lists its active ingredients first, then the rest [1]. Read both parts." },
        { h: "Search by list name.", x: "Use the card above, and read to the last word." },
      ],
    },

    {
      type: "sort",
      id: "danas-shelf",
      title: "Four more from Dana's shelf",
      fiction: "A fictional shelf. No product here is real.",
      intro: "She is looking for hyaluronic acid. Where does each product belong?",
      bins: [
        { id: "has", name: "Lists it" },
        { id: "no", name: "Doesn't list it" },
        { id: "cant", name: "Can't tell yet" },
      ],
      items: [
        { x: "Her moisturizer. No hyaluronate anywhere on the jar's list.",
          ok: ["no"],
          fb: {
            has: "Check it again by list name: Hyaluronic Acid, Sodium Hyaluronate, Potassium Hyaluronate [2]. None of them is on this jar.",
            no: "Yes. She had the whole list, searched it by list name, and it isn't there. \"I don't own it in this\" is a real answer, and she earned it.",
            cant: "She can tell. The list is on the jar and she read all of it. \"Can't tell yet\" is for a product with no list to read.",
          } },
        { x: "Her sunscreen. Under \"Inactive ingredients\": sodium hyaluronate.",
          ok: ["has"],
          fb: {
            has: "Yes. A sunscreen is a drug, so its list comes in two parts: the active ingredients first, then everything else [1]. Hers was in the second part.",
            no: "Look again, below the active ingredients. A drug's list comes in two parts [1], and the one she wants is in the second.",
            cant: "The list is all there. It is split in two because a sunscreen is a drug [1], and sodium hyaluronate is in the second part.",
          } },
        { x: "A free sample packet with no ingredient list.",
          ok: ["cant"],
          fb: {
            has: "It may. Nothing on the packet says so, and a guess isn't a search. The full-size package has to carry the list [1].",
            no: "No list is not the same as not listed. A free sample can come without one, because the rule is written for packages sold at retail [1]. The full-size package has to carry it.",
            cant: "Yes. A free sample can come without a list, because the rule is written for packages sold at retail [1]. Until she has read the full-size package, or asked the maker, this one is unknown.",
          } },
        { x: "Her cleanser. The list was on the box, and the box is gone.",
          ok: ["cant"],
          fb: {
            has: "Possibly, and she'd be guessing. The list is required on the outer package [1], and hers went out with the recycling. The maker's website is the next place to look.",
            no: "She doesn't know that yet. The list was on the box [1]. The bottle's silence only tells her where the list isn't.",
            cant: "Yes, for now. The list is required on the outer package [1], and hers is gone. The maker's website is the next place to look. Next time, photograph the box.",
          } },
      ],
    },

    {
      type: "try",
      id: "my-search",
      title: "Now search yours",
      x: "Look for your ingredient, starting with what you use daily.",
      fields: [
        { id: "found", label: "What I found", kind: "choice", opts: ["I already own it", "I don't own it", "I couldn't find a list to check"] },
        { id: "where", label: "Where, and the name as printed", kind: "text" },
      ],
      done: "you have checked every product you could find a list for.",
    },

    { type: "p",
      x: "Hyaluronic acid is not only in serums: the American Academy of Dermatology quotes a dermatologist telling readers to scan a moisturizer's ingredient list for ceramides and hyaluronic acid [7]. If yours turned up, the new product has to earn its place another way. \"More of it\" is a reason only if someone can say it holds more, and the lists can't. If it didn't turn up, you know something true about your shelf. The serum still needs a job." },

    {
      type: "callout",
      kind: "doctor",
      h: "When it is the active ingredient in a drug",
      x: "If your ingredient is at the top of a Drug Facts panel, as salicylic acid is on an acne wash, a second product is no longer only a question of money. Acne drug labels must warn that irritation and dryness are more likely \"if you use another topical acne medication at the same time\" [8]. With my own clients I call this \"doubling up.\" Ask a pharmacist before you add one.",
    },

    {
      type: "mistake",
      what: "Buying a product named for an ingredient without reading the lists you already own.",
      why: "The front is built to be read, the back isn't, and the names don't match.",
      fix: "Search your shelf by list name first. Then give the new product a job in one sentence. If the sentence is only the ingredient's name, it has no job yet.",
    },

    {
      type: "case",
      id: "the-cart",
      title: "The serum in the cart",
      fiction: "Fictional exercise. The price is illustrative.",
      scene: "Dana's toner and her sunscreen both list sodium hyaluronate. The hyaluronic acid serum is still in her cart at $24.",
      steps: [
        {
          ask: "What happens to it?",
          opts: [
            { x: "It comes out of the cart.",
              fb: "A sound ending. She went looking for a gap and didn't find one. In the Shelf Edit this is Goes: a purchase to skip. If her skin gives her a reason later, the serum will still be for sale." },
            { x: "It stays, with a job written beside it.",
              fb: "Also sound, if the job is specific. \"My cheeks feel tight by noon, and I want to see whether a serum under my moisturizer changes that\" is a job, and it comes with a way to tell. \"Hyaluronic acid\" is an ingredient, not a job." },
            { x: "She buys it. More can't hurt.",
              fb: "It is hers to spend. Notice what she'd be buying, though: an unknown amount of an ingredient she owns twice already, on the theory that more does more. No list supports that theory or contradicts it. If she does buy it, she should write down what she expects to see, so she can tell later whether she saw it." },
            { x: "She buys it and retires the toner.",
              fb: "That avoids owning it three times, which is something. But she'd be swapping a product her skin already accepts for one she hasn't tried, to get an ingredient she had. What would the serum do that the toner doesn't?" },
          ],
        },
      ],
      save: { prompt: "Before I spend: what would I want this product to do that nothing I own does now?" },
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "An ad for a \"vitamin B3 serum\" has your attention. Your moisturizer's list includes niacinamide.",
          opts: [
            { x: "Different things. B3 isn't on my list.",
              fb: "By that name it isn't. Niacinamide is a form of vitamin B3 [5], and a list uses the ingredient's established name, not the one in the ad [1]." },
            { x: "I already own it, in an amount I can't see.", ok: true,
              fb: "Yes, both halves. Niacinamide is the list name [4]. And the list prints no amount, so you can't say whether the serum holds more. That part is a question for its maker." },
            { x: "I own it, so my moisturizer has enough.",
              fb: "The first half is right. \"Enough\" is more than a list can tell you: it prints names, not amounts, and nothing on either product says what amount would matter for your skin." },
          ],
        },
        {
          ask: "A video recommends a salicylic acid serum for breakouts. Your face wash has a Drug Facts panel: \"Active ingredient: Salicylic acid 2%.\"",
          opts: [
            { x: "Buy it. A wash rinses off, so it doesn't count.",
              fb: "A fair thought, and I can't tell you from here how much a rinse-off product leaves behind. What I can point to is the warning your wash is required to carry: irritation and dryness are more likely \"if you use another topical acne medication at the same time\" [8]. If the serum is sold for breakouts, that is the situation the label describes. Ask a pharmacist first." },
            { x: "I already own it. Adding a second is a pharmacist's question.", ok: true,
              fb: "Yes. This is the rare case where a label gives you a number, because the ingredient is the drug's active. The same panel warns about adding another acne medication [8]. A pharmacist can look at both products together." },
            { x: "Different products, so different ingredients.",
              fb: "Different products, same ingredient: it is the first line of the panel. Two bottles can do one job twice." },
          ],
        },
      ],
    },

    {
      type: "shelf",
      stage: "labels",
      prompt: "Back to your shelf with one ingredient in mind. If something in your cart duplicates what you own, change its decision and say why. If you couldn't find a list, it waits, with a question for the maker.",
    },
  ],

  takeaway: [
    "The front uses the familiar name and the list uses the established one. Search by the list name.",
    "Finding an ingredient tells you that you own it, not how much of it.",
    "A new product needs a job you can say in one sentence. An ingredient's name is not a job.",
  ],

  ask: {
    evelyn: "I'm thinking of adding a product for one ingredient. Here is everything I use now. Do I already have it, and would a separate one have a job?",
    clinician: "My face wash or sunscreen has a Drug Facts panel. Is it all right to add another product with the same active ingredient?",
  },

  sources: [
    { n: 1, title: "Cosmetics Labeling Guide", publisher: "U.S. Food and Drug Administration", url: FDA_GUIDE },
    { n: 2, title: "Final report of the safety assessment of hyaluronic acid, potassium hyaluronate, and sodium hyaluronate (Becker and others, 2009)", publisher: "International Journal of Toxicology, via PubMed", url: CIR_HA },
    { n: 3, title: "Final report of the safety assessment of L-Ascorbic Acid, Calcium Ascorbate, Magnesium Ascorbate, Magnesium Ascorbyl Phosphate, Sodium Ascorbate, and Sodium Ascorbyl Phosphate as used in cosmetics (Elmore, 2005)", publisher: "International Journal of Toxicology, via PubMed", url: CIR_C },
    { n: 4, title: "Final report of the safety assessment of niacinamide and niacin (Cosmetic Ingredient Review Expert Panel, 2005)", publisher: "International Journal of Toxicology, via PubMed", url: CIR_B3 },
    { n: 5, title: "Niacinamide: mechanisms of action and its topical use in dermatology (Wohlrab and Kreft, 2014)", publisher: "Skin Pharmacology and Physiology, via PubMed", url: WOHLRAB },
    { n: 6, title: "Beta Hydroxy Acids", publisher: "U.S. Food and Drug Administration", url: FDA_BHA },
    { n: 7, title: "How to pick the right moisturizer for your skin", publisher: "American Academy of Dermatology", url: AAD_MOIST },
    { n: 8, title: "OTC Monograph M006: Topical Acne Drug Products for Over-the-Counter Human Use", publisher: "U.S. Food and Drug Administration", url: M006 },
  ],

  // Knowledge files were read in full. Every web source below was opened with curl on 2026-12-14 and the quoted words
  // were read on the page. The four PubMed records were read as citation and abstract through the NCBI E-utilities
  // service; no full text was opened. The monograph PDF was read through pdftotext.
  claims: [
    { id: "5-3.c1",
      text: "US rules require each ingredient to be identified by an established name [1].",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US cosmetic ingredient declarations. FDA, under \"Identification of Ingredients by Name\": \"Section 701.3(c) requires that an ingredient be identified by the name established by the Commissioner for the purpose of cosmetic ingredient labeling or, in the absence of a name established by the Commissioner, the name adopted for that ingredient in the editions and supplements of the compendia listed below.\"",
      uncertainty: "\"An established name\" is the writer's shorthand for that sentence. The guide goes on to allow a name generally recognized by consumers, or a chemical name, when no compendium lists the ingredient. The regulation itself was not opened. Page content current as of 02/25/2022.",
      status: "verified" },
    { id: "5-3.c2",
      text: "Hyaluronic Acid, Sodium Hyaluronate or Potassium Hyaluronate [2].",
      was: "Hyaluronic acid on damp skin, sealed in",
      kind: "research", source: CIR_HA, checked: TODAY,
      scope: "Names under which the ingredient is used in cosmetics. Abstract: \"Hyaluronic acid, sodium hyaluronate, and potassium hyaluronate function in cosmetics as skin conditioning agents at concentrations up to 2%.\" It calls the last two \"its sodium and potassium salts\".",
      uncertainty: "Abstract only. The report is from the Cosmetic Ingredient Review, the industry-funded safety panel, and dates from 2009; other derivative names may be in use now. The old lesson's \"on damp skin, sealed in\" was found in no source and is cut.",
      status: "verified" },
    { id: "5-3.c3",
      text: "Ascorbic Acid, or a relative such as Sodium Ascorbyl Phosphate, Magnesium Ascorbyl Phosphate or Ascorbyl Palmitate [3].",
      kind: "research", source: CIR_C, checked: TODAY,
      scope: "Abstract: \"Ascorbic Acid is commonly called Vitamin C\"; \"Sodium Ascorbyl Phosphate functions as an antioxidant in cosmetic products\"; \"Magnesium Ascorbyl Phosphate functions as an antioxidant in cosmetics\"; \"Related ingredients (Ascorbyl Palmitate, Ascorbyl Dipalmitate, Ascorbyl Stearate, Erythorbic Acid, and Sodium Erythorbate) have been previously reviewed\".",
      uncertainty: "Abstract only, from 2005. \"A relative\" is the writer's word: the abstract does not say the derivatives behave like ascorbic acid on skin, and this lesson does not say so either. Newer derivative names are not in this abstract.",
      status: "verified" },
    { id: "5-3.c4",
      text: "Niacinamide, sometimes Nicotinamide [4][5].",
      was: "Niacinamide (2 to 5%) calms redness, balances oil and pairs with almost anything.",
      kind: "research", source: CIR_B3, checked: TODAY,
      scope: "Abstract of the Cosmetic Ingredient Review report: \"Niacinamide (aka nicotinamide) and Niacin (aka nicotinic acid) are heterocyclic aromatic compounds which function in cosmetics primarily as hair and skin conditioning agents.\"",
      uncertainty: "Abstract only. What niacinamide does for skin, and at what percentage, is not claimed in this lesson: no AAD page opened by the source desk mentions it (verified-facts-b.md), so the old line is cut.",
      status: "verified" },
    { id: "5-3.c5",
      text: "Niacinamide is a form of vitamin B3 [5]",
      kind: "research", source: WOHLRAB, checked: TODAY,
      scope: "Abstract: \"Niacinamide, an amide of vitamin B3 (niacin), is a hydrophilic endogenous substance.\"",
      uncertainty: "Abstract only. \"A form of\" is the writer's plain wording for \"an amide of\". The same abstract says existing data \"are not sufficient for a scientifically founded evaluation\" of its therapeutic use.",
      status: "verified" },
    { id: "5-3.c6",
      text: "Salicylic Acid, or a related substance such as Sodium Salicylate or Willow Extract [6].",
      kind: "regulation", source: FDA_BHA, checked: TODAY,
      scope: "Cosmetics. FDA: \"BHA ingredients may be listed as - salicylic acid (or related substances, such as salicylate, sodium salicylate, and willow extract)\".",
      uncertainty: "The FDA calls these related substances; it does not say they are the same ingredient as salicylic acid or act like it. FDA adds that, to a chemist, salicylic acid is not a true beta hydroxy acid, though companies call it one. The page's text is old (it refers to a meeting in 2000); content current as of 02/25/2022.",
      status: "verified" },
    { id: "5-3.c7",
      text: "One of the forms of hyaluronic acid a list may name [2].",
      kind: "research", source: CIR_HA, checked: TODAY,
      scope: "The same abstract as claim c2. The toner and its list are fictional.",
      uncertainty: "The feedback calls sodium hyaluronate \"hyaluronic acid's sodium salt\", which is the abstract's description. Whether the salt and the acid behave alike on skin is not claimed.",
      status: "verified" },
    { id: "5-3.c8",
      text: "A cosmetic's list is required on the outer package, which may be the box you threw away [1].",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US cosmetics sold at retail. FDA: \"cosmetic ingredient declarations are required only on the label of the outer container of cosmetics customarily sold at retail\"; \"The ingredient declaration may appear on any information panel of the package which is the outer container in form of a folding carton, box, wrapper etc. if the immediate container is so packaged, or which is the jar, bottle, box etc. if the immediate container is not packaged in an outer container.\"",
      uncertainty: "Many makers print the list on the bottle as well; the rule does not require it when there is a box. Whether a maker posts its lists online was not checked.",
      status: "verified" },
    { id: "5-3.c9",
      text: "A sunscreen or an acne product lists its active ingredients first, then the rest [1].",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US products that are both cosmetic and drug. FDA: \"If the cosmetic is also a drug, section 502(c) of the FD&C Act requires that the active drug ingredient(s) be declared before declaration of the cosmetic ingredients.\"",
      uncertainty: "The second part may be headed \"Inactive ingredients\", \"Cosmetic ingredients\" or \"Other ingredients\".",
      status: "verified" },
    { id: "5-3.c10",
      text: "A free sample can come without a list, because the rule is written for packages sold at retail [1].",
      kind: "regulation", source: FDA_GUIDE, checked: TODAY,
      scope: "US law on where the ingredient list must appear. FDA: \"It does not apply, for example, to products used at professional establishments or samples distributed free of charge, unless such products are customarily also sold at retail\".",
      uncertainty: "FDA's wording has an exception for samples of products that are also sold at retail, so some samples must carry a list; the lesson says \"can come without\", not \"doesn't have to carry\", for that reason. The page does not say a sample has no directions or warnings.",
      status: "verified" },
    { id: "5-3.c11",
      text: "the American Academy of Dermatology quotes a dermatologist telling readers to scan a moisturizer's ingredient list for ceramides and hyaluronic acid [7].",
      was: "The quiet ingredients that help everything else work.",
      kind: "research", source: AAD_MOIST, checked: TODAY,
      scope: "AAD: \"Dr. Kazin says that if you scan the ingredient list of a moisturizer, look for things such as ceramides, which are waxy lipid molecules that help hydrate skin, and hyaluronic acid, which is also known for its intense moisturizing qualities.\"",
      uncertainty: "\"Not only in serums\" rests on the dermatologist expecting to find it on a moisturizer's list. No source opened says how many moisturizers contain either ingredient, and the sentence is about hyaluronic acid only, not about whatever ingredient the student searched for. Page last updated 1/25/22.",
      status: "verified" },
    { id: "5-3.c12",
      text: "Acne drug labels must warn that irritation and dryness are more likely \"if you use another topical acne medication at the same time\" [8].",
      was: "Benzoyl peroxide kills acne bacteria and bleaches fabric: use white towels.",
      kind: "regulation", source: M006, checked: TODAY,
      scope: "US nonprescription acne products. Monograph M006, required warning: \"skin irritation and dryness is more likely to occur if you use another topical acne medication at the same time. If irritation occurs, only use one topical acne medication at a time.\" The same monograph lists \"Salicylic acid, 0.5 to 2 percent\" among the permitted active ingredients.",
      uncertainty: "The warning is about irritation and does not forbid using two. Whether a given serum is sold as an acne drug or as a cosmetic exfoliant depends on its claims; the lesson sends the question to a pharmacist.",
      status: "verified" },
    { id: "5-3.c13",
      text: "With my own clients I call this \"doubling up.\"",
      kind: "evelyn", source: CQ, checked: TODAY,
      scope: "Her answer to \"Can I keep using my own products with the ones you gave me?\": \"what matters is not doubling up: two exfoliants, two retinoids or several actives at once.\"",
      uncertainty: "\"Doubling up\" is her phrase; applying it to two acne medications is the writer's reading of \"several actives at once\". She should confirm it.",
      status: "pending-evelyn" },
    { id: "5-3.c14",
      text: "Before I spend: what would I want this product to do that nothing I own does now?",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook, page 2, \"Before I spend\", used as written as the save prompt, as the contract asks wherever a shopping-list item is decided.",
      uncertainty: "The owner's wording, not yet reviewed by Evelyn.",
      status: "pending-evelyn" },
    { id: "5-3.c15",
      text: "In the Shelf Edit this is Goes: a purchase to skip.",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The workbook's definition of Goes (page 2: \"Purchase to skip\"). \"Stays, goes and waits\" are Evelyn's words in cq-routine.md.",
      uncertainty: "The course's definitions of the three are a proposal for her approval.",
      status: "pending-evelyn" },
    { id: "5-3.c16",
      text: "Then give the new product a job in one sentence. If the sentence is only the ingredient's name, it has no job yet.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The correction this lesson teaches, from the lesson plan's question: does a separate serum have a defined purpose?",
      uncertainty: "Not her words. Close in spirit to her line \"My philosophy is to educate clients rather than overwhelm them with unnecessary products\" (breakouts-and-acne.md).",
      status: "pending-evelyn" },
    { id: "5-3.c17",
      text: "I can't tell you from here how much a rinse-off product leaves behind.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "Feedback written for her to approve. It declines to say whether a wash \"counts\".",
      uncertainty: "No source was opened on how much of an active a rinse-off product leaves on skin.",
      status: "pending-evelyn" },
    { id: "5-3.c18",
      text: "This is the rare case where a label gives you a number, because the ingredient is the drug's active.",
      kind: "regulation", source: "https://www.fda.gov/drugs/understanding-over-counter-medicines/over-counter-drug-facts-label", checked: TODAY,
      scope: "US nonprescription drugs. FDA: \"Active Ingredient(s). The substance(s) in the product that cause the intended therapeutic effect. This also states the amount of substance(s) for each dosage unit.\"",
      uncertainty: "Opened on 2026-12-14 (content current as of 09/02/2026) but not listed among the lesson's numbered sources, because the sentence sits in feedback without a cite. The face wash and its \"Salicylic acid 2%\" are invented; 2 percent is the top of the range the acne monograph allows.",
      status: "verified" },
    { id: "5-3.c19",
      text: "The maker's website is the next place to look.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "Where to find an ingredient list when the outer package is gone.",
      uncertainty: "No source was opened. Not every maker posts its lists; the text also names the maker itself.",
      status: "pending-source" },
    { id: "5-3.c20",
      text: "The front of a bottle tends to use the name people recognize.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "Front-of-pack wording on cosmetics in general. The naming rule in claim c1 is about the ingredient declaration, not about the words on the front.",
      uncertainty: "No source was opened for how makers word the front of a package. It is the writer's observation, hedged in the text.",
      status: "pending-source" },
  ],

  approve: [
    "Before you watch her look, name the ingredient you've been circling yourself.",
    "No looking yet. If nothing comes to mind, borrow Dana's: hyaluronic acid.",
    "Look for your ingredient, starting with what you use daily.",
    "The card is not complete. If the front word isn't on the list, ask the maker what they call it.",
    "If yours turned up, the new product has to earn its place another way.",
    "If it didn't turn up, you know something true about your shelf. The serum still needs a job.",
    "With my own clients I call this \"doubling up.\" Ask a pharmacist before you add one.",
    "Search your shelf by list name first. Then give the new product a job in one sentence. If the sentence is only the ingredient's name, it has no job yet.",
    "In the Shelf Edit this is Goes: a purchase to skip.",
    "It is hers to spend.",
    "Before I spend: what would I want this product to do that nothing I own does now?",
    "A fair thought, and I can't tell you from here how much a rinse-off product leaves behind. What I can point to is the warning your wash is required to carry:",
    "Back to your shelf with one ingredient in mind. If something in your cart duplicates what you own, change its decision and say why. If you couldn't find a list, it waits, with a question for the maker.",
    "I'm thinking of adding a product for one ingredient. Here is everything I use now. Do I already have it, and would a separate one have a job?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "shelf",
      shot: "Turning them around. Camera locked off at shelf height, window light from one side. Four prop products stand in a row with their fronts to the lens. One hand turns each in turn so its back panel faces the camera, left to right, and leaves the frame. Hold for four seconds on the four backs. No real brand toward the lens.",
      length: "0:20",
      teaches: "The search starts with the backs of what is already owned, not with the front of what is for sale.",
      needs: ["Four prop products with fictional labels, marked as props", "Evelyn's consent to film her hands"] },
    { setup: "counter",
      shot: "One ingredient, two names. Close and square to the back of the prop toner, soft side light with a white card opposite. A phone lies beside it showing a mock product page with the words hyaluronic acid large on screen. A fingertip moves along the toner's list and comes to rest under Sodium Hyaluronate without covering it. Must stay visible: the phone's two words and the list's two words in the same frame.",
      length: "0:30",
      teaches: "The name on the front of one product and the name on the list of another can be the same ingredient.",
      needs: ["The prop toner with the fictional list from this lesson, set large enough to read on a phone", "A phone showing a mock product page with no real brand or store"] },
    { setup: "desk",
      shot: "The box in the recycling. Top-down. A paper bag of flattened cartons at the edge of the frame. One hand pulls a carton back out, opens it flat and turns the side panel up; a fingertip rests at the first word of the ingredient list. A phone comes in, photographs the panel and leaves. Even daylight, no shadow across the print.",
      length: "0:30",
      teaches: "For a boxed product the ingredient list can be on the box alone, so photograph it before it goes.",
      needs: ["A printed prop carton with a fictional ingredient list", "A paper bag", "A phone"] },
    { setup: "counter",
      shot: "A job in one sentence. Three-quarter angle at counter height. The phone with the mock cart lies face up. A hand sets a plain card beside it and writes one line in pencil: What would it do that nothing I own does? The hand turns the phone face down and leaves. Hold on the card.",
      length: "0:25",
      teaches: "A purchase needs a job that can be written in one sentence before the money moves.",
      needs: ["A plain card and a pencil", "The phone with the mock cart"] },
  ],

  changed: "The old card listed four ingredients with claims about what each does and at what strength, most of them without a source; its one sound line was the exercise at the end, \"Find one of these already in your routine,\" and that exercise is now the lesson: the student searches their own shelf by the name an ingredient list uses, with a printable card of four front names and their list names. The benzoyl peroxide line (it does bleach fabric) is cut here because it teaches a different skill, and it belongs with the acne lessons.",
};
