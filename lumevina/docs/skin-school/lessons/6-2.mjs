// Skin School, lesson 6-2. A text case: one "never mix" claim, set beside the nearest published evidence.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The video, the shelf and the acne gel are fictional and say so. The gel's warnings are the wording FDA monograph M006
// gives for benzoyl peroxide acne products, read in the monograph on 2026-12-14. The two lab studies were read as PubMed
// abstracts through the NCBI E-utilities service the same day; no full text was opened.
// Evelyn's own rule ("Not on the same night ... benzoyl peroxide with retinol") is quoted as hers, for her clients.
// The paragraph after it frames that rule as a tolerance rule and not as chemistry: that framing is a question for her
// (see approve, and verified-facts-b.md, "Where Evelyn's own notes and these sources differ", item 3).
// Prescription retinoids are one of her hard lines: the lesson reports what two published tests found and sends every
// question about a prescribed product to the prescriber or pharmacist.
//
// Saved work lives under these block ids: first-move, gel-panel (its question), check, my-claim.

const ROUTINE = "knowledge/routine.md";
const GUIDES = "scripts/journal-articles.mjs";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";   // for lines that are new in this lesson (entry 6-2)
const PM_MARTIN = "https://pubmed.ncbi.nlm.nih.gov/9990414/";
const PM_NYIRADY = "https://pubmed.ncbi.nlm.nih.gov/12469785/";
const AAD_TREAT = "https://www.aad.org/public/diseases/acne/derm-treat/treat";
const AAD_RETINOID = "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/retinoid-retinol";
const FDA_LETTER = "https://www.accessdata.fda.gov/drugsatfda_docs/appletter/2026/220736Orig1s000ltr.pdf";
const FDA_ACNE = "https://www.accessdata.fda.gov/drugsatfda_docs/omuf/monographs/OTC%20Monograph_M006-Topical%20Acne%20drug%20products%20for%20OTC%20Human%20Use%2011.23.2021.pdf";
const TODAY = "2026-12-14";

export default {
  id: "6-2",
  title: "Never mix these two, the video said",
  format: "case",
  minutes: 11,
  skill: "Sort a \"never mix\" claim into what the product's maker says, what your own skin tolerates, and what only a prescriber can answer.",
  dek: "A stranger with good lighting says two of your products cancel each other out. Before you change anything, find which of three questions that claim is really asking.",
  lede: "Eleven at night, phone propped against the bathroom mirror. A woman you've never met holds up two tubes and says never to use benzoyl peroxide and a retinoid in the same routine, because they cancel each other out. She is invented for this lesson, though you've seen videos like hers. Both products are on your counter, and you've used them together every evening for a month.",

  body: [
    {
      type: "case",
      id: "first-move",
      title: "Before you look anything up",
      fiction: "A fictional video and a fictional shelf, written for this exercise.",
      scene: "On the counter: a <strong>benzoyl peroxide acne gel</strong>, bought without a prescription, and a <strong>retinol night serum</strong>, a cosmetic. Retinoid is the family name. Retinol is a member sold in cosmetics [6].",
      steps: [
        {
          say: "Nothing about your skin changed tonight. Only what you've been told.",
          ask: "What do you do before bed?",
          opts: [
            { x: "Use one, skip the other.",
              fb: "The cautious move, and tonight it costs you nothing. Notice what decided it, though: a stranger's \"never,\" not anything a month of evenings showed you. If you made the change, could you say what it was meant to fix? Hold on to that question." },
            { x: "Use both, as I have been.",
              fb: "A month on your own face is real evidence about one thing: how your skin has been tolerating the pair. It doesn't speak to what the video claimed, that one ingredient stops the other from working. A calm face can't tell you that. You've answered one question, and the video asked another." },
            { x: "Read both labels first.",
              fb: "That's where I'd start. One of these two is a drug, and its label carries a warning about using it alongside other acne products. The panel is further down this page." },
            { x: "Look for a second video.",
              fb: "Understandable, and in thirty seconds you'll find one that says the opposite with the same confidence. Two strangers disagreeing isn't twice the information. What would help is knowing what evidence sits near her \"never,\" and some of that can be looked up." },
          ],
        },
      ],
      save: { prompt: "A mixing rule you've heard and half believe. Write it the way it was said to you." },
    },

    {
      type: "table",
      cap: "\"Never mix\" is usually three questions, each with a different owner.",
      head: ["The question", "Who can answer"],
      rows: [
        ["Do the two formulas interfere?", "Their makers, or a lab test of those formulas."],
        ["Can my skin take both at once?", "Your skin, and a professional who can see it."],
        ["Is one of them prescribed?", "The prescriber or pharmacist."],
      ],
    },

    { type: "p",
      x: "Start with interference, the video's claim. A real experiment sits close to it. In 1998 researchers mixed a gel of tretinoin, a prescription retinoid, with a benzoyl peroxide lotion and left it in the light. More than half the tretinoin had broken down in about two hours [1]. A second retinoid, adapalene, held steady in the same test. Four years later a different tretinoin gel kept 87 percent after a day mixed with a gel containing benzoyl peroxide [2]. Each paper's first author worked for a company, and the first company has its own adapalene product. Neither test was on skin. The breakdown was found in one formula of one drug. The video's \"never\" covers a whole family." },

    { type: "p",
      x: "Meanwhile the American Academy of Dermatology lists prescription acne medicines that pair a retinoid with benzoyl peroxide [3], and in 2026 the FDA approved the pair in one non-prescription gel [4]. None of this is about the retinol serum on your counter. Retinol in a cosmetic is another ingredient in another formula, and none of the studies opened for this lesson tested it. Its maker is the one to ask." },

    { type: "p",
      x: "That leaves tolerance. The acne gel is a drug, so its box carries a Drug Facts panel. Turn it around." },

    {
      type: "label",
      id: "gel-panel",
      title: "The back of the acne gel",
      kind: "drugfacts",
      fiction: "A fictional product. The warnings are the wording FDA rules give for benzoyl peroxide acne products [5].",
      lines: [
        { x: "Active ingredient: Benzoyl peroxide 2.5%. Purpose: Acne treatment" },
        { x: "When using this product: skin irritation and dryness is more likely to occur if you use another topical acne medication at the same time. If irritation occurs, only use one topical acne medication at a time.",
          note: "\"More likely,\" then what to do \"if irritation occurs.\" It never says never." },
        { x: "skin irritation may occur, characterized by redness, burning, itching, peeling, or possibly swelling." },
        { x: "Stop use and ask a doctor if irritation becomes severe" },
      ],
      ask: {
        q: "Does this panel say never to use the gel with another product?",
        opts: [
          { x: "Yes. It warns against it.",
            fb: "It does warn, and you found the right line. Look at its verbs, though. Irritation and dryness are \"more likely\"; then comes what to do \"if irritation occurs.\" That is an instruction for skin that is objecting. It isn't a ban for every skin." },
          { x: "No. It says what to do if irritation occurs.",
            fb: "That's how I read it. The concern the label names is irritation, and the remedy is conditional. Notice what is missing, too: not a word about one product stopping another from working." },
          { x: "It doesn't mention my serum at all.",
            fb: "A sharp reading. The line is about \"another topical acne medication,\" meaning one put on the skin, and a cosmetic retinol serum isn't sold as one, so this panel isn't speaking about your serum by name. What it does show is where the label's authors put the worry when two acne medications share a face: irritation. For anything more exact about the serum, ask the people who made it." },
        ],
      },
    },

    { type: "quote",
      x: "Not on the same night: a retinoid with an acid; two exfoliants; benzoyl peroxide with retinol.",
      from: "to her own clients, about the products she gives them",
      src: ROUTINE },

    { type: "p",
      x: "That is my rule for my own clients, about products I chose and skin I can see. Read it as a rule about tolerance: two strong products on one night is more than I want a face to manage while I'm answerable for it. It is stricter than the label. It is not a claim that the two ingredients cancel each other." },

    {
      type: "mistake",
      what: "Answering one question with evidence for another: \"Dermatologists prescribe them together, so my skin can take both tonight.\" Or the reverse: \"My skin has been fine for a month, so the chemistry must be fine.\"",
      why: "One solid fact feels like the finish, even when it answers a different question.",
      fix: "Say which of the three questions a mixing rule answers, then take it to that question's owner. Anything prescribed goes to the prescriber first.",
    },

    {
      type: "callout",
      kind: "doctor",
      h: "If either product is prescribed",
      x: "Which formula you were given, and whether it shares a night with anything, are questions for the prescriber or the pharmacist. Don't stop it or move it on a video's word, or on mine. Burning, a rash or swelling after any product goes to a doctor. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "A comment says vitamin C and niacinamide cancel each other out. Both of yours are cosmetics, and neither box mentions the other. Which question is it?",
          opts: [
            { x: "It's about formulas. Ask the makers.", ok: true,
              fb: "Yes. It's a claim about what two formulas do to each other, so it belongs to the people who made them. For what it's worth, the line I give my own clients is \"Niacinamide and vitamin C are fine together.\" That is my experience with the products I carry. It isn't a lab result for yours." },
            { x: "It's about tolerance. I'll watch my skin.",
              fb: "Your skin can tell you whether the pair irritates you, and that's worth knowing. It can't tell you whether one ingredient switches the other off, which is what the comment said. A calm face would leave that claim exactly where it was." },
            { x: "It's a myth. Ignore it.",
              fb: "It may well be one. But \"it's a myth\" is the same kind of sentence as the comment, confident and unsourced, pointed the other way. No reference on this pair was checked for this lesson, so I won't hand you a verdict. The makers can speak for their own bottles." },
          ],
        },
        {
          ask: "Your dermatologist prescribed a retinoid cream. A video says it must never share a routine with the benzoyl peroxide wash you bought yourself. What do you do?",
          opts: [
            { x: "Move the wash to mornings.",
              fb: "It sounds harmless, and it may be exactly what your prescriber would tell you. It is still a change to a routine built around a prescription, made on a stranger's word. Ask first. It is a two-minute question for the pharmacist." },
            { x: "Ask the prescriber or pharmacist.", ok: true,
              fb: "Yes. They know which formula you were given, and in the lab that mattered: one tretinoin gel broke down when mixed with benzoyl peroxide and another mostly didn't. Whether any of it applies to a wash you rinse off is theirs to say. Name the wash when you ask." },
            { x: "Stop the cream until I know.",
              fb: "I see the caution in it. But stopping a prescribed medicine is a change too, and it isn't the video's call or mine. It belongs to the person who prescribed it. Ask them today." },
          ],
        },
      ],
    },

    {
      type: "try",
      id: "my-claim",
      title: "Take one claim apart",
      x: "Use the rule you wrote down at the start, or the video's.",
      fields: [
        { id: "claim", label: "The claim, as I heard it", kind: "text" },
        { id: "kind", label: "The question it is really asking", kind: "choice",
          opts: ["The formulas", "My skin", "A prescription", "More than one"] },
        { id: "who", label: "Who can answer, and what I'll ask them", kind: "text" },
      ],
      done: "the claim has an owner's name beside it.",
    },
  ],

  takeaway: [
    "A \"never mix\" rule is usually three questions: the formulas, your skin, a prescription.",
    "Evidence about one formula of one drug doesn't transfer to a whole ingredient family.",
    "A drug label's warning about a second acne product is about irritation, and it says what to do.",
  ],

  ask: {
    evelyn: "A video says two of my products shouldn't share a night. Here are both labels. Would you keep them apart on my skin, and why?",
    clinician: "I use this non-prescription product alongside what you prescribed. Should they share a routine, and when should each go on?",
  },

  sources: [
    { n: 1, title: "Chemical stability of adapalene and tretinoin when combined with benzoyl peroxide in presence and in absence of visible light and ultraviolet radiation (abstract)", publisher: "British Journal of Dermatology, 1998, on PubMed", url: PM_MARTIN },
    { n: 2, title: "The stability of tretinoin in tretinoin gel microsphere 0.1% (abstract)", publisher: "Cutis, 2002, on PubMed", url: PM_NYIRADY },
    { n: 3, title: "Acne: Diagnosis and treatment", publisher: "American Academy of Dermatology", url: AAD_TREAT },
    { n: 4, title: "Approval letter, NDA 220736: adapalene and benzoyl peroxide gel for non-prescription use", publisher: "U.S. Food and Drug Administration", url: FDA_LETTER },
    { n: 5, title: "Over-the-Counter Monograph M006: Topical Acne Drug Products for Over-the-Counter Human Use", publisher: "U.S. Food and Drug Administration", url: FDA_ACNE },
    { n: 6, title: "Retinoid or retinol?", publisher: "American Academy of Dermatology", url: AAD_RETINOID },
  ],

  // Sources 1, 2 and 5 were opened on 2026-12-14 for this lesson (1 and 2 as PubMed abstracts through NCBI E-utilities).
  // Sources 3, 4 and 6 are cited from docs/skin-school/research/verified-facts-b.md (B16.12, B13.4, B13.1 and B13.2), checked the same day.
  // The checking desk opened all six again on 2026-12-14 (1 and 2 as abstracts, 4 and 5 as the FDA's PDF files) and read the cited words there.
  claims: [
    { id: "6-2.c1",
      text: "In 1998 researchers mixed a gel of tretinoin, a prescription retinoid, with a benzoyl peroxide lotion and left it in the light. More than half the tretinoin had broken down in about two hours [1].",
      was: "Real: benzoyl peroxide and retinol, never on the same night either.",
      kind: "research", source: PM_MARTIN, checked: TODAY,
      scope: "Martin B, Meunier C, Montels D, Watts O. Br J Dermatol. 1998;139 Suppl 52:8-11. Abstract: \"Commercial formulations (adapalene 0.1% gel and tretinoin 0.025% gel) were mixed with equal volumes of commercially available benzoyl peroxide formulation (10% lotion) and subsequently exposed to light over 24 h.\" \"The combination of benzoyl peroxide and light results in more than 50% degradation of tretinoin in about 2 h and 95% in 24 h.\"",
      uncertainty: "Abstract only, read through NCBI E-utilities. A bench test of products mixed in equal volumes, not a test on skin. The abstract does not give the figure for benzoyl peroxide without light. Nothing in it concerns cosmetic retinol.",
      status: "verified" },
    { id: "6-2.c19",
      text: "Retinoid is the family name. Retinol is a member sold in cosmetics [6].",
      kind: "research", source: AAD_RETINOID, checked: TODAY,
      scope: "AAD, as recorded in verified-facts-b.md B13.1: \"Today, the term \"retinoids\" is a catch-all for an array of vitamin A-based products used on skin.\" \"Then there's retinol, a type of retinoid\" that \"is available over the counter in a dizzying array of products.\" B13.2, same page: tretinoin is among the topical formulations \"available by prescription for acne\", and adapalene \"comes in both prescription and over-the-counter formulations\". Page last updated 5/25/21.",
      uncertainty: "Opened again by the checking desk on 2026-12-14. The page does not rank retinoids by strength and does not mention retinal. Other cosmetic retinoids exist (lesson 5-2 names two, and one is on Evelyn's shelf), so the sentence says \"a member\", not \"the member\".",
      status: "verified" },
    { id: "6-2.c2",
      text: "A second retinoid, adapalene, held steady in the same test.",
      kind: "research", source: PM_MARTIN, checked: TODAY,
      scope: "Same abstract: \"With and without exposition to light, adapalene exhibits a remarkable stability whereas tretinoin is very sensitive to light and oxidation.\"",
      uncertainty: "Abstract only. The abstract gives no figure for adapalene.",
      status: "verified" },
    { id: "6-2.c20",
      text: "Each paper's first author worked for a company, and the first company has its own adapalene product.",
      kind: "research", source: PM_MARTIN, checked: TODAY,
      scope: "The author information lines of the two PubMed records. The 1998 record lists its first author at the research and development arm of a pharmaceutical company; the FDA's 2026 approval letter for the non-prescription adapalene and benzoyl peroxide gel (NDA 220736) is addressed to a company of the same name, and that product's label carries it on the \"Distributed by\" line. The 2002 record lists its first author in the medical affairs department of a consumer products company. Both companies are left unnamed, as in the lesson.",
      uncertainty: "Older PubMed records give an address for the first author only, so the lesson does not say where the other authors worked. Who paid for either study is not in the abstracts. The second abstract does not say whose gel was tested. Whether the 2026 product is in shops was not checked: \"its own adapalene product\" rests on the approval letter and label.",
      status: "verified" },
    { id: "6-2.c21",
      text: "Neither test was on skin.",
      kind: "research", source: PM_NYIRADY, checked: TODAY,
      scope: "Both abstracts describe products mixed together and exposed to light for up to 24 hours, with the tretinoin then measured. Neither mentions patients or skin.",
      uncertainty: "Abstracts only; a full text could describe more. What happens to either drug on a face is not something these tests show.",
      status: "verified" },
    { id: "6-2.c3",
      text: "Four years later a different tretinoin gel kept 87 percent after a day mixed with a gel containing benzoyl peroxide [2].",
      kind: "research", source: PM_NYIRADY, checked: TODAY,
      scope: "Nyirady J, Lucas C, Yusuf M, Mignone P, Wisniewski S. Cutis. 2002;70(5):295-8. Abstract: \"When tretinoin gel microsphere 0.1% was combined with erythromycin-benzoyl peroxide topical gel and exposed to fluorescent light, 99% and 87% of the tretinoin was recovered after 4 and 24 hours, respectively\". The PubMed record gives the first author's affiliation as the medical affairs department of a consumer health products company, left unnamed here.",
      uncertainty: "Abstract only. The benzoyl peroxide product in this test also contained an antibiotic. The same abstract reports that tretinoin gel 0.025% lost up to 69% in 24 hours under fluorescent light alone and up to 89% with the benzoyl peroxide gel, so light did much of the damage. The abstract does not call either gel newer or older, which is why the lesson says \"a different\" gel.",
      status: "verified" },
    { id: "6-2.c4",
      text: "The breakdown was found in one formula of one drug. The video's \"never\" covers a whole family.",
      was: "Most mixing rules are myths. A few are real.",
      kind: "research", source: PM_MARTIN, checked: TODAY,
      scope: "The writer's reading of the two abstracts together: one tretinoin gel degraded, adapalene did not, and a later tretinoin gel mostly did not.",
      uncertainty: "Neither paper says this in these words. Where a real video's claim comes from cannot be known, so the lesson says only that a real experiment \"sits close to\" the claim and compares how much each covers. Other stability studies exist and were not all read.",
      status: "verified" },
    { id: "6-2.c5",
      text: "Meanwhile the American Academy of Dermatology lists prescription acne medicines that pair a retinoid with benzoyl peroxide [3]",
      kind: "research", source: AAD_TREAT, checked: TODAY,
      scope: "AAD, in its list of prescription combination medicines, as recorded in verified-facts-b.md B16.12: \"Retinoid + benzoyl peroxide\" followed by brand names, which the lesson leaves out. Page last updated 6/19/24.",
      uncertainty: "Opened again by the checking desk on 2026-12-14: the line is in the AAD's list of combination medicines a dermatologist may prescribe. The retinoids in those products are drugs. The AAD page is about acne treatment under a dermatologist's care and says nothing about cosmetic retinol.",
      status: "verified" },
    { id: "6-2.c6",
      text: "in 2026 the FDA approved the pair in one non-prescription gel [4].",
      kind: "regulation", source: FDA_LETTER, checked: TODAY,
      scope: "FDA approval letter for NDA 220736, signed 05/22/2026, as recorded in verified-facts-b.md B13.4: \"provides for the nonprescription use of\" a gel of \"adapalene/benzoyl peroxide\" \"0.1%/2.5% for the treatment of acne in adults and children 12 years and older.\" The letter names the brand; the lesson does not.",
      uncertainty: "One product. The letter was opened again by the checking desk on 2026-12-14. Whether the product is in shops was not checked. The lesson reports the approval to test the word \"never\" and does not recommend the product.",
      status: "verified" },
    { id: "6-2.c7",
      text: "Retinol in a cosmetic is another ingredient in another formula, and none of the studies opened for this lesson tested it.",
      kind: "research", source: PM_NYIRADY, checked: TODAY,
      scope: "The six PubMed abstracts fetched for this lesson on 2026-12-14 (two cited here) tested tretinoin or adapalene drug products. verified-facts-b.md B16.12 records the same gap: \"none of these sources is about cosmetic retinol with benzoyl peroxide\".",
      uncertainty: "Two searches and six abstracts are not the literature. A study of retinol with benzoyl peroxide may exist; none was found or opened. The studies were opened by the writer, which is why the sentence does not say \"I opened\".",
      status: "verified" },
    { id: "6-2.c8",
      text: "When using this product: skin irritation and dryness is more likely to occur if you use another topical acne medication at the same time. If irritation occurs, only use one topical acne medication at a time.",
      was: "Real: a retinoid and an acid, or two exfoliants, never on the same night. Alternate them.",
      kind: "regulation", source: FDA_ACNE, checked: TODAY,
      scope: "Monograph M006.50(c)(1)(ii), for every product with a monograph acne ingredient: \"The labeling states “When using this product [bullet] skin irritation and dryness is more likely to occur if you use another topical acne medication at the same time. If irritation occurs, only use one topical acne medication at a time.”\"",
      uncertainty: "The warning is about irritation. It does not forbid using two products and says nothing about one ingredient inactivating another. A cosmetic retinol serum is not an \"acne medication\" in the label's sense, which the third answer to the label's question points out. The gel is invented.",
      status: "verified" },
    { id: "6-2.c9",
      text: "skin irritation may occur, characterized by redness, burning, itching, peeling, or possibly swelling.",
      kind: "regulation", source: FDA_ACNE, checked: TODAY,
      scope: "Monograph M006.50(c)(4)(ii), benzoyl peroxide products. The label's next sentence, not shown: \"Irritation may be reduced by using the product less frequently or in a lower concentration.\"",
      uncertainty: "The label lists swelling as possible irritation. Swelling of the lips, tongue or around the eyes is treated in this lesson as an emergency, following the owner's approved skin guides.",
      status: "verified" },
    { id: "6-2.c10",
      text: "Stop use and ask a doctor if irritation becomes severe",
      kind: "regulation", source: FDA_ACNE, checked: TODAY,
      scope: "Monograph M006.50(c)(4)(iii): \"The labeling states “Stop use and ask a doctor if [bullet] irritation becomes severe.”\" The strength shown on the invented panel, 2.5%, is inside the range the monograph allows (\"Benzoyl peroxide, 2.5 to 10 percent\"), and \"acne treatment\" is one of its permitted statements of identity.",
      uncertainty: "The panel in the lesson is shortened: a real one also carries \"Do not use if you\" lines, the sun and bleaching warnings, and Directions.",
      status: "verified" },
    { id: "6-2.c11",
      text: "Not on the same night: a retinoid with an acid; two exfoliants; benzoyl peroxide with retinol.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "\"What not to mix, or not on the same night\" in routine.md, the first sentence, verbatim.",
      uncertainty: "Her instruction to her own clients about her own products. No reference opened supports or refutes separating cosmetic retinol from benzoyl peroxide.",
      status: "verified" },
    { id: "6-2.c12",
      text: "Read it as a rule about tolerance: two strong products on one night is more than I want a face to manage while I'm answerable for it. It is stricter than the label. It is not a claim that the two ingredients cancel each other.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "New in this lesson: a framing of her rule written for her to accept or reject. The research desk asked the same question (verified-facts-b.md, differences, item 3: \"Does she agree with that framing?\").",
      uncertainty: "She has never said why she separates the two. She may hold that they do interfere, in which case this paragraph must be rewritten around her reason. Her notes do lean toward tolerance: clients on her acne med and a retinol \"just alternate acne med and retinol at night\", and her acne treatments \"must be introduced and adjusted according to skin tolerance\" (breakouts-and-acne.md).",
      status: "pending-evelyn" },
    { id: "6-2.c13",
      text: "Their makers, or a lab test of those formulas.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "New in this lesson: the three-way sort of a mixing claim (formula, tolerance, prescription) and who owns each, from the owner's brief for this lesson.",
      uncertainty: "A teaching frame, not a finding. Makers do not always answer, and a real claim can belong to more than one of the three.",
      status: "pending-evelyn" },
    { id: "6-2.c14",
      text: "Which formula you were given, and whether it shares a night with anything, are questions for the prescriber or the pharmacist. Don't stop it or move it on a video's word, or on mine.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course rule: no instruction to start, stop or change a prescription. Her hard lines hand every prescription question to her or a doctor.",
      uncertainty: "Written for the course, not taken from her notes.",
      status: "pending-evelyn" },
    { id: "6-2.c15",
      text: "Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
      kind: "practice", source: GUIDES, checked: TODAY,
      scope: "The emergency line already used in the owner's approved skin guides and in lessons 3-1 and 3-2, repeated word for word.",
      uncertainty: "Not reviewed by a clinician for this course.",
      status: "pending-evelyn" },
    { id: "6-2.c16",
      text: "For what it's worth, the line I give my own clients is \"Niacinamide and vitamin C are fine together.\"",
      was: "Myth: vitamin C and niacinamide cancel out. An old pure-ingredient lab result; modern formulas pair fine.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "The same answer in routine.md, its last sentence, verbatim.",
      uncertainty: "Her experience with the products she carries. The old lesson's explanation (\"an old pure-ingredient lab result\") has no source and is gone.",
      status: "verified" },
    { id: "6-2.c17",
      text: "No reference on this pair was checked for this lesson, so I won't hand you a verdict.",
      kind: "research", source: PLAN, checked: TODAY,
      scope: "The research desk found niacinamide on no AAD page it saved and did not search further (verified-facts-b.md, \"Everything marked NOT VERIFIED\"). No search on this pair was made for this lesson.",
      uncertainty: "A reference may exist. Until one is opened the lesson gives no verdict and quotes only her own line.",
      status: "pending-source" },
    { id: "6-2.c18",
      text: "They know which formula you were given, and in the lab that mattered: one tretinoin gel broke down when mixed with benzoyl peroxide and another mostly didn't. Whether any of it applies to a wash you rinse off is theirs to say.",
      kind: "research", source: PM_NYIRADY, checked: TODAY,
      scope: "The two abstracts in c1 and c3, restated in feedback. \"Mostly\" stands for 87% recovered at 24 hours.",
      uncertainty: "Reported as lab findings, not as advice. Both tests mixed leave-on products; neither tested a wash, or skin. Whether any of it applies to a student's prescription is the prescriber's and pharmacist's to say.",
      status: "verified" },
    { id: "6-2.c22",
      text: "The acne gel is a drug, so its box carries a Drug Facts panel.",
      kind: "regulation", source: "https://www.fda.gov/drugs/understanding-over-counter-medicines/over-counter-drug-facts-label", checked: TODAY,
      scope: "US non-prescription drugs. FDA: \"FDA regulation makes sure the labels on all OTC medicines (from a bottle of sunscreen to a bottle of cough syrup) have information listed in the same order\". Monograph M006 calls a non-prescription product for acne an \"acne drug product\" and sets its warnings and directions. Lesson 2-3 teaches the panel.",
      uncertainty: "The page was opened by the checking desk on 2026-12-14. It does not use the words \"Drug Facts panel\" for an acne product by name: the sentence joins this page to the monograph. On a small tube the panel may be on the box only.",
      status: "verified" },
    { id: "6-2.c23",
      text: "Burning, a rash or swelling after any product goes to a doctor.",
      kind: "practice", source: "knowledge/hard-lines.md", checked: TODAY,
      scope: "The course's routing of a reaction. Her hard lines list \"A reaction, rash, burning or swelling\" among the questions that are never answered for her; for a student she has not seen, the course sends them to a doctor.",
      uncertainty: "Written for the course. To her own clients she says to reach out to her right away (routine.md). The drug label shown above lists burning and possible swelling under irritation and says to stop and ask a doctor if irritation becomes severe: the lesson's line is stricter than the label. Not reviewed by a clinician.",
      status: "pending-evelyn" },
    { id: "6-2.c24",
      text: "That is my experience with the products I carry. It isn't a lab result for yours.",
      kind: "script", source: ROUTINE, checked: TODAY,
      scope: "New first-person framing of her line \"Niacinamide and vitamin C are fine together.\"",
      uncertainty: "She wrote the line without saying what it rests on. \"My experience\" is the writer's guess.",
      status: "pending-evelyn" },
  ],

  approve: [
    "Nothing about your skin changed tonight. Only what you've been told.",
    "A mixing rule you've heard and half believe. Write it the way it was said to you.",
    "That's where I'd start.",
    "\"Never mix\" is usually three questions, each with a different owner.",
    "The breakdown was found in one formula of one drug. The video's \"never\" covers a whole family.",
    "Retinol in a cosmetic is another ingredient in another formula, and none of the studies opened for this lesson tested it. Its maker is the one to ask.",
    "That's how I read it.",
    "That is my rule for my own clients, about products I chose and skin I can see.",
    "Read it as a rule about tolerance: two strong products on one night is more than I want a face to manage while I'm answerable for it. It is stricter than the label. It is not a claim that the two ingredients cancel each other.",
    "Say which of the three questions a mixing rule answers, then take it to that question's owner. Anything prescribed goes to the prescriber first.",
    "Which formula you were given, and whether it shares a night with anything, are questions for the prescriber or the pharmacist. Don't stop it or move it on a video's word, or on mine.",
    "Burning, a rash or swelling after any product goes to a doctor.",
    "For what it's worth, the line I give my own clients is \"Niacinamide and vitamin C are fine together.\" That is my experience with the products I carry. It isn't a lab result for yours.",
    "No reference on this pair was checked for this lesson, so I won't hand you a verdict.",
    "I see the caution in it. But stopping a prescribed medicine is a change too, and it isn't the video's call or mine. It belongs to the person who prescribed it. Ask them today.",
    "A video says two of my products shouldn't share a night. Here are both labels. Would you keep them apart on my skin, and why?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "sink",
      shot: "The phone against the mirror. Locked off at counter height, evening, one warm lamp and no overhead light. A phone leans against the mirror with its screen toward the lens, showing a mock video frame built for the shoot: two plain tubes held up, no face, no real platform's design. Two prop tubes stand on the counter in front of it. A hand reaches for one tube and stops. Must stay visible: both tubes and the phone in one frame.",
      length: "0:15",
      teaches: "The decision arrives from a screen, before anything about the skin has changed.",
      needs: ["Two prop tubes with fictional labels", "A mock video frame made for the shoot, with no real person, platform or brand", "Evelyn's consent to film her hands"] },
    { setup: "counter",
      shot: "Turning the gel around. Daylight from a window at the side, white card opposite. Close insert on the back of the prop acne gel, square to the lens, its Drug Facts panel filling the frame. A fingertip rests under \"more likely\", then under \"if irritation occurs\", then under \"Stop use and ask a doctor\", never covering the words. Hold each for a full read.",
      length: "0:40",
      teaches: "The label warns about irritation and gives a condition. It does not say never.",
      needs: ["A prop tube with a printed fictional Drug Facts panel using the FDA's required warning wording", "A still of the panel for the page, with the text beside it"] },
    { setup: "desk",
      shot: "Three cards. Top-down on a plain desk. Three index cards are laid in a row and labelled by hand in pencil: The formulas. My skin. A prescription. A slip of paper with the video's sentence written on it is set above them, then slid down to rest on the first card. Even light, no shadow of the hand over the writing.",
      length: "0:30",
      teaches: "One sentence from a video can be assigned to the question it is really asking.",
      needs: ["Three index cards and a slip of paper", "A pencil"] },
    { setup: "desk",
      shot: "The two abstracts. Top-down on two printed pages, each a journal abstract with its title, year and authors' affiliation visible. A pencil underlines one line on each: the figure for the first gel, then the figure for the second. No highlighter, no commentary on screen beyond the year of each paper.",
      length: "0:25",
      teaches: "The nearest published result was about one formula, and another formula behaved differently.",
      needs: "Printed copies of the two PubMed abstracts, with the source named on each sheet" },
  ],

  changed: "The old card sorted mixing rules into \"real\" and \"myth\" and stated her own client rules as general law, including one (benzoyl peroxide with a retinoid, never) that dermatology practice and a 2026 FDA approval contradict as a general rule. The new lesson sets one such claim beside the nearest published evidence, two lab tests of prescription formulas, shows the warning a drug label does carry, and quotes Evelyn's rule as hers, for her clients. The framing of her rule as a tolerance rule is a draft that needs her answer.",
};
