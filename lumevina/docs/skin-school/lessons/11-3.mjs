// Skin School, lesson 11-3: the last lesson that counts toward finishing. An exercise: the student goes back to their
// own shelf, builds the routine card from what stays, sends one question to the right rung, and explains one choice.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 10. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The card itself lives on the My routine page (skin-school/routine/), which builds it from the products sorted to
// Stays and prints it; a lesson cannot embed that tool, so the steps send the student there and the saved exercise
// here is the explanation. Evelyn's three quoted tips are verbatim from her typed list in
// knowledge/concerns/breakouts-and-acne.md. The card's two later questions are the owner's workbook wording
// (reference/LumeVina_The_Shelf_Edit.pdf, page 3). The who-answers figure is unreviewed: see `approve`.
// The five questions in the sort, the friend and the video in the check are invented and say so. Dana's sentence about
// her sunscreen is taken word for word from docs/skin-school/sample-shelf.mjs (fictional).
//
// Saved work lives under these block ids: shelf-routine, whose-question, your-question, one-choice, check.

const FDA_DRUG_FACTS = "https://www.fda.gov/drugs/understanding-over-counter-medicines/over-counter-drug-facts-label";
const FDA_COMPLAINT = "https://www.fda.gov/cosmetics/cosmetics-compliance-enforcement/how-report-cosmetic-product-related-complaint";
const FDA_ALLERGENS = "https://www.fda.gov/cosmetics/cosmetic-ingredients/allergens-cosmetics";
const AAD_ABCDE = "https://www.aad.org/public/diseases/skin-cancer/abcdes-melanoma";
const AAD_PREG = "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/pregnancy-skin-care";
const AAD_HIVES = "https://www.aad.org/public/diseases/a-z/hives-overview";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const HARD = "knowledge/hard-lines.md";
const WORKBOOK = "docs/skin-school/reference/LumeVina_The_Shelf_Edit.pdf";
const FIGURES = "docs/skin-school/figures/README.md";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const TODAY = "2026-12-14";

export default {
  id: "11-3",
  title: "The card on the cabinet door",
  format: "exercise",
  minutes: 13,
  skill: "Write your morning and evening card from your own shelf and explain one choice without the lesson in front of you.",
  dek: "One card, built from your own shelf. Finish it, find out whose question yours is, then say why one product is on it.",
  lede: "Open the cabinet over your sink and look at the inside of the door. That is where I would tape the card: morning down the left, evening down the right, one question underneath. You have most of it already, in pieces. A shelf sorted into stays, goes and waits. A first draft. A question you meant to ask somebody. Today the pieces become one card, and then you tell me why one thing is on it.",

  body: [
    {
      type: "shelf",
      stage: "routine",
      prompt: "Read down what stays on your shelf: the products already doing a job you can name. If a decision has gone stale, change it now and say why.",
    },

    {
      type: "steps",
      title: "From the shelf to the card",
      items: [
        { h: "Stays goes on the card.", x: "Open <a href=\"skin-school/routine/\">My routine</a> and tick each product into morning, evening or both." },
        { h: "Order comes second.", x: "Put them in the order you use them. Where a product's directions say when to use it, the directions win. Anything prescribed sits where its prescriber put it." },
        { h: "Waits stays off.", x: "It keeps its question, and the name of who can answer, until the answer arrives." },
        { h: "Goes is finished.", x: "It did its work when it came off the shopping list." },
        { h: "One question.", x: "The card has room for one. Choose the one whose answer would change the card, and write it there." },
      ],
      note: "With no shelf yet, one product is enough to start a card. Or borrow the sample shelf, whose owner, Dana, is invented.",
    },

    {
      type: "fig",
      name: "who-answers",
      cap: "Who can answer which kind of question. Go to the first rung that can answer yours. Urgent signs skip the ladder.",
      alt: "A ladder of five rungs. From the bottom: the label, for how much, how often, where and when to stop; the maker, for what a direction means and what is in the product; an esthetician, for how a product fits a routine and care around a treatment; a pharmacist or doctor, for medicines, pregnancy, breastfeeding, a reaction or a skin condition; and emergency care by calling 911, for trouble breathing or swallowing, feeling faint or chest pain. A line runs from the ground straight to the top rung: urgent signs never wait.",
    },

    {
      type: "sort",
      id: "whose-question",
      title: "Whose question is it?",
      fiction: "Invented questions, written for this exercise.",
      intro: "Five questions that could end up on a card. Send each to the first rung that can answer it.",
      bins: [
        { id: "label", name: "The label or the maker", hint: "How to use it, and what is in it." },
        { id: "esth", name: "An esthetician", hint: "How products fit a routine." },
        { id: "doctor", name: "A doctor or pharmacist", hint: "Medicines, pregnancy, reactions, conditions." },
      ],
      items: [
        { x: "How many nights a week is this exfoliating liquid meant for?",
          ok: ["label"],
          fb: {
            label: "Yes. How much and how often belong to the directions on the bottle. If they don't say, the maker is the next rung, and \"the label doesn't say\" is worth knowing before you ask anyone else.",
            esth: "For a client whose skin I have seen, I would have an answer. For you, I'd begin by reading the directions on your bottle, so read them first. A course can't outrank them.",
            doctor: "If it was prescribed, yes, and then the pharmacy label is the one to read. For a cosmetic you chose yourself, the bottle's own directions are the first stop.",
          } },
        { x: "The directions say \"use as tolerated.\" Tolerated how?",
          ok: ["label"],
          fb: {
            label: "Yes, and on this pile it is the maker's half. They wrote the sentence, so they can say what they meant by it. A cosmetic's label carries the name of its manufacturer, packer or distributor [2].",
            esth: "An esthetician can tell you what she would watch for, and that has value. What the maker meant by its own wording is still the maker's to say. Ask there first, then bring the answer with you.",
            doctor: "If \"tolerated\" has already turned into burning, a rash or swelling, then yes: that is a reaction, and it has left the label behind. As a question about wording, it belongs to whoever wrote the words.",
          } },
        { x: "I own two serums. Do I need both, and which goes on first?",
          ok: ["esth"],
          fb: {
            label: "Half of it is there. Each bottle's directions may say when it goes on, and where they do, they win. Whether you need both is printed on neither one. That is a question about your routine, for someone who can look at the whole shelf.",
            esth: "Yes. How products fit together is the esthetician's rung. Bring both bottles, or a photo of both backs, and expect her to start by reading the directions.",
            doctor: "If either one was prescribed, yes: its place belongs to the prescriber. Two cosmetics you chose yourself don't need a doctor to referee.",
          } },
        { x: "I'm trying to get pregnant. Does anything on my card change?",
          ok: ["doctor"],
          fb: {
            label: "Worth a look: a Drug Facts panel puts any pregnancy or breastfeeding warning under Warnings [1]. Then take the question up the ladder. A label can't know anything about you.",
            esth: "Tell her, because what happens in the treatment room may change. Whether a product stays on your card is a medical question, and this course sends those to a doctor.",
            doctor: "Yes. The American Academy of Dermatology says to tell your obstetrician and your dermatologist about all the medications and prescription skin care you use [5]. Take the whole card, and the list from <a href=\"skin-school/lesson/11-2/\">the lesson before this one</a>.",
          } },
        { x: "A mole on my jaw looks different than it did last year.",
          ok: ["doctor"],
          fb: {
            label: "No product is involved, so no label has anything to say. A changing spot is a question about your skin, and it goes to a doctor.",
            esth: "An esthetician may be the one who notices it, and I would tell you if I did. Noticing is where my part ends. What it is belongs to a dermatologist.",
            doctor: "Yes, and don't leave it on the card. The Academy says to consult your dermatologist immediately about a mole or spot that is changing in size, shape or color, and to make an appointment for any spot that is new, different from the others, itching or bleeding [4].",
          } },
      ],
    },

    {
      type: "try",
      id: "your-question",
      title: "Now yours",
      x: "The one question from step five. If you have none yet, write the first thing you would ask about your shelf.",
      fields: [
        { id: "question", label: "My one question", kind: "text" },
        { id: "rung", label: "The first rung that can answer it", kind: "choice", opts: ["The label", "The maker", "An esthetician", "A doctor or pharmacist"] },
      ],
      done: "the question has a rung beside it, here and on your card.",
    },

    { type: "quote",
      x: "I encourage clients to communicate any changes, irritation, new medications, or concerns so their treatment plan can be adjusted safely.",
      from: "from her everyday tips for clients",
      src: ACNE },

    { type: "p",
      x: "That tip names what should send you back to the card, and to whoever looks after your skin: a change, irritation, a new medication, a concern. A stranger's routine isn't on the list. Another of my tips reads, \"Avoid constantly switching products based on social media trends.\" The printed card asks two things of you later. After a week: \"Which step felt easy? Which did I tend to skip?\" After a month: \"Would I make the same shopping decision today? Why?\"" },

    {
      type: "mistake",
      what: "Explaining a product with the words on its front: \"It's a barrier-repair complex.\"",
      why: "The label has already written the sentence, and it sounds more expert than \"my face feels tight without it.\"",
      fix: "Say what it does for you, where it sits on the card, and what would take it off. If you can't, that product may be a Waits you haven't admitted to.",
    },

    { type: "p",
      x: "Dana, the invented owner of the sample shelf, on her sunscreen: \"It's broad spectrum, SPF 30, and I wear it. It is the last step of my morning.\" That is two of the three. What would take it off her card is still hers to say." },

    {
      type: "try",
      id: "one-choice",
      title: "One choice, out loud",
      x: "Put the phone face down and say it to the mirror first. Then write what you said.",
      fields: [
        { id: "product", label: "One product on my card, and when I use it", kind: "text" },
        { id: "why", label: "Why it is there, in my own words", kind: "area" },
        { id: "change", label: "What would change my mind", kind: "text" },
        { id: "again", label: "The day I will read the card again", kind: "text" },
      ],
      done: "you could say the second box to a friend at your sink, and your card has a morning, an evening and one question.",
    },

    {
      type: "callout",
      kind: "doctor",
      h: "What doesn't wait on a card",
      x: "Swelling on your face, inside your mouth or in your throat, trouble breathing or swallowing, feeling faint, chest pain or a racing heart: call 911 or go to the nearest emergency room [3][6]. That list is not complete. For a rash, burning or swelling after a cosmetic, the FDA's first step is to stop using it and contact your health care provider [2]. Anything about a prescription, pregnancy, breastfeeding or a skin condition goes to a doctor or pharmacist. Don't wait for a reply from anyone else first, me included.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "An invented friend reads your card and asks why the toner is on it. Which answer is your own?",
          opts: [
            { x: "\"Because toner comes after cleanser.\"",
              fb: "That is the order of steps, and it is a true fact about where a toner would go. It isn't a reason to own one. An order tells you where a product sits once you have decided to keep it." },
            { x: "\"It's my hydrating step. My cheeks feel tight by noon without it. If that stopped, I'd let the bottle run out.\"", ok: true,
              fb: "Yes. What it does for you, what you would notice without it, and what would take it off the card. Nobody but you could have written that sentence." },
            { x: "\"It has an ingredient everyone recommends.\"",
              fb: "It may well. That is the front of the bottle talking, though, and it would be just as true on a shelf where the toner did nothing for you. What does yours do?" },
          ],
        },
        {
          ask: "Six weeks on, an invented video lays out a seven-step evening. Your card has three steps.",
          opts: [
            { x: "Rewrite the card to match.",
              fb: "Seven steps can look like four things you have been neglecting. The video was made for an audience. Your card was made from your shelf and your mornings. One of my tips for clients reads, \"Products that work for someone else may not be appropriate for your skin.\"" },
            { x: "Change nothing. Nothing of mine has changed.", ok: true,
              fb: "A complete answer. A card moves when something of yours moves: a product runs out, a step keeps getting skipped, your skin objects, a doctor adds a medicine. A video is none of those." },
            { x: "Name one job my card doesn't cover, then decide.", ok: true,
              fb: "Also sound, and it is the Shelf Edit's own question: what would I want this product to do that nothing I own does now? If you can name the job, it goes on the shopping list with the job written beside it. If you can't, the card stands." },
          ],
        },
      ],
    },

    { type: "p",
      x: "This is the last lesson that counts toward finishing. The chapters on treatments, waxing and visiting a studio are optional. Once your card is filled in, <a href=\"skin-school/finish/\">the finish</a> sets your first draft beside the shelf you have now." },
  ],

  takeaway: [
    "Stays builds the card. Waits keeps its question and a name. Goes already did its work.",
    "Take a question to the first rung that can answer it: label, maker, esthetician, doctor or pharmacist.",
    "A reason you can say with the lesson closed is yours. Urgent signs skip every rung: 911.",
  ],

  ask: {
    evelyn: "Here is my card, morning and evening, in order. Which step would you question first, and what would you want to know about it?",
    clinician: "Here is my routine card and everything on it. Is there anything here I shouldn't use with my prescription, my pregnancy or my condition? And there is a spot that is new or changing: can you look at it? Swelling on the face, in the mouth or in the throat, or trouble breathing, is an emergency: call 911.",
  },

  sources: [
    { n: 1, title: "The Over-the-Counter Drug Facts Label", publisher: "U.S. Food and Drug Administration", url: FDA_DRUG_FACTS },
    { n: 2, title: "How to Report a Cosmetic Product Related Complaint", publisher: "U.S. Food and Drug Administration", url: FDA_COMPLAINT },
    { n: 3, title: "Allergens in Cosmetics", publisher: "U.S. Food and Drug Administration", url: FDA_ALLERGENS },
    { n: 4, title: "What to look for: ABCDEs of melanoma", publisher: "American Academy of Dermatology", url: AAD_ABCDE },
    { n: 5, title: "Dermatologist-approved pregnancy skin care", publisher: "American Academy of Dermatology", url: AAD_PREG },
    { n: 6, title: "Hives: FAQs", publisher: "American Academy of Dermatology", url: AAD_HIVES },
  ],

  // Every address below was opened with curl on 2026-12-14 and the quoted words were read on the page. Source 4 is not
  // in verified-facts-b.md (it lists the AAD's wording on changing moles as not opened); the writer opened it for this lesson.
  claims: [
    { id: "11-3.c1",
      text: "I encourage clients to communicate any changes, irritation, new medications, or concerns so their treatment plan can be adjusted safely.",
      was: "Revisit every season, after life changes, or when it stops working.",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her typed list \"Habits and everyday tips you give\", section 10, verbatim. Written for her own clients and their treatment plans.",
      uncertainty: "She says \"communicate\" and \"treatment plan\": the tip asks her clients to tell her, so that she can adjust their plan safely. The lesson keeps the telling (\"and to whoever looks after your skin\") and applies the same four prompts to a student's routine card; that second use is the writer's. \"Every season\" in the old line has no source (verified-facts-b B27.7) and was cut.",
      status: "verified" },
    { id: "11-3.c2",
      text: "Another of my tips reads, \"Avoid constantly switching products based on social media trends.\"",
      was: "A base plus one or two actives for your concern. Nothing more.",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "The same list, section 10, verbatim.",
      uncertainty: "A general tip for her clients. The old line handed every reader the same outline of a plan, which her notes reserve for the routine she writes per client; it was cut.",
      status: "verified" },
    { id: "11-3.c3",
      text: "One of my tips for clients reads, \"Products that work for someone else may not be appropriate for your skin.\"",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "The same list, section 10, verbatim. Used in the feedback to one option.",
      uncertainty: "A general tip, not a statement about any product.",
      status: "verified" },
    { id: "11-3.c4",
      text: "After a week: \"Which step felt easy? Which did I tend to skip?\" After a month: \"Would I make the same shopping decision today? Why?\"",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook, page 3 (\"By the mirror\"), used as written. Both questions are printed on the routine card the student makes on the My routine page.",
      uncertainty: "The owner's wording, not yet reviewed by Evelyn. A week and a month are the card's own check-ins, not a schedule for skin.",
      status: "pending-evelyn" },
    { id: "11-3.c5",
      text: "Where a product's directions say when to use it, the directions win. Anything prescribed sits where its prescriber put it.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course rule that a label's directions and a prescriber's instructions come before any general order of steps (contract, section 5; the routine page prints the same rule).",
      uncertainty: "Written for the course, not taken from her notes. For her own clients she says to follow the personalized routine she provides.",
      status: "pending-evelyn" },
    { id: "11-3.c6",
      text: "From the bottom: the label, for how much, how often, where and when to stop; the maker, for what a direction means and what is in the product; an esthetician, for how a product fits a routine and care around a treatment; a pharmacist or doctor, for medicines, pregnancy, breastfeeding, a reaction or a skin condition",
      kind: "practice", source: FIGURES, checked: TODAY,
      scope: "The words drawn in figure who-answers, as its alt text gives them. The label rung follows the FDA's description of a Drug Facts label (Directions, Warnings; \"If you read the label and still have questions, ask your doctor, pharmacist, or other health care professional for advice.\"). The pharmacist or doctor rung follows her hard lines (knowledge/hard-lines.md) and her \"anything about medications is your doctor's\".",
      uncertainty: "The ladder is a proposal and nobody has reviewed it. The esthetician rung is written for any esthetician; her own hard lines have pregnancy, prescription, reaction and condition questions come to her personally, and she has not said whether the course may send a student past her to a doctor or pharmacist. \"Where\" on the label rung and \"what is in the product\" on the maker rung have no quoted source.",
      status: "pending-evelyn" },
    { id: "11-3.c7",
      text: "emergency care by calling 911, for trouble breathing or swallowing, feeling faint or chest pain",
      kind: "regulation", source: FDA_ALLERGENS, checked: TODAY,
      scope: "FDA, \"Allergens in Cosmetics\" (content current as of 10/09/2026): \"Symptoms of anaphylaxis include a loss of consciousness, shortness of breath, trouble swallowing, lightheadedness, chest pain, a rapid, weak pulse, nausea, and vomiting. If anaphylaxis symptoms occur, call 911 and seek medical attention immediately.\" The figure names four of those in plain words.",
      uncertainty: "Short and incomplete by design. The figure's notes say a clinician must approve or replace the list before a student sees it. The FDA page calls anaphylaxis from cosmetics rare.",
      status: "verified" },
    { id: "11-3.c8",
      text: "Swelling on your face, inside your mouth or in your throat, trouble breathing or swallowing, feeling faint, chest pain or a racing heart: call 911 or go to the nearest emergency room [3][6].",
      kind: "research", source: AAD_HIVES, checked: TODAY,
      scope: "AAD, \"Hives: FAQs\" (last updated 5/30/24): \"Sometimes, hives require immediate medical care. Go to urgent care or the nearest emergency room if you have any of the following: Swelling on your face, inside your mouth, or in your throat; Problems swallowing or breathing; Light-headed or faint feeling; Racing heart\". Chest pain and the 911 instruction are the FDA's (c7).",
      uncertainty: "The AAD says urgent care or the nearest emergency room; the FDA says call 911. The lesson gives 911 first, adds the emergency room, leaves out \"urgent care\" and says the list is not complete: the same wording as lessons 11-1 and 6-3. The swelling signs are in the callout and not in the figure; a clinician should decide whether the figure needs them.",
      status: "verified" },
    { id: "11-3.c9",
      text: "A cosmetic's label carries the name of its manufacturer, packer or distributor [2].",
      kind: "regulation", source: FDA_COMPLAINT, checked: TODAY,
      scope: "FDA, \"How to Report a Cosmetic Product Related Complaint\" (content current as of 10/05/2026), Key Terms: \"Responsible Person: the manufacturer, packer, or distributor of a cosmetic product whose name appears on the label of such cosmetic product\". For nonprescription drugs the FDA's Drug Facts page lists \"Name and address of manufacturer, packer, or distributor\" among what the label tells you.",
      uncertainty: "The page defines who is responsible for reporting serious reactions; it does not say a maker must answer a customer's question, and the lesson does not say they will.",
      status: "verified" },
    { id: "11-3.c10",
      text: "a Drug Facts panel puts any pregnancy or breastfeeding warning under Warnings [1].",
      kind: "regulation", source: FDA_DRUG_FACTS, checked: TODAY,
      scope: "FDA, \"The Over-the-Counter Drug Facts Label\" (content current as of 09/02/2026): \"Warning(s). When not to use the product; conditions that may require advice from a doctor before taking the product; possible interactions or side effects; when to stop taking the product and when to contact a doctor; pregnancy or breastfeeding warnings; when it is appropriate to talk to a doctor or pharmacist; keep product out of children’s reach.\"",
      uncertainty: "Nonprescription drugs only (sunscreens, acne treatments). The page does not say every such product carries a pregnancy line.",
      status: "verified" },
    { id: "11-3.c11",
      text: "The American Academy of Dermatology says to tell your obstetrician and your dermatologist about all the medications and prescription skin care you use [5].",
      kind: "research", source: AAD_PREG, checked: TODAY,
      scope: "AAD, \"Dermatologist-approved pregnancy skin care\" (last updated 6/26/25): \"If you’re pregnant or trying to become pregnant, tell your obstetrician and dermatologist about all the medications and prescription skin care you use.\"",
      uncertainty: "The lesson gives no list of what changes in pregnancy and sends the student to lesson 11-2 and to a doctor.",
      status: "verified" },
    { id: "11-3.c12",
      text: "The Academy says to consult your dermatologist immediately about a mole or spot that is changing in size, shape or color, and to make an appointment for any spot that is new, different from the others, itching or bleeding [4].",
      was: "Changing moles or sores that won't heal: a dermatologist.",
      kind: "research", source: AAD_ABCDE, checked: TODAY,
      scope: "AAD, \"What to look for: ABCDEs of melanoma\": \"Consult your dermatologist immediately if any of your moles or pigmented spots exhibit:\" five features, the last being \"E is for Evolving. The spot looks different from the rest or is changing in size, shape, or color.\" Further down: \"If you notice any new spots on your skin, spots that are different from others, or spots that are changing, itching or bleeding, make an appointment to see a board-certified dermatologist.\"",
      uncertainty: "The page shows no date. The sort item is a mole that has changed, which is the page's \"immediately\" case, so the feedback now gives that word first; an earlier draft gave only \"make an appointment\". \"Sores that won't heal\" from the old line is not on this page and was cut. The lesson does not teach the other four features: recognising them is not a skin care skill.",
      status: "verified" },
    { id: "11-3.c13",
      text: "An esthetician may be the one who notices it, and I would tell you if I did. Noticing is where my part ends. What it is belongs to a dermatologist.",
      kind: "script", source: HARD, checked: TODAY,
      scope: "A first-person line written for her, in the feedback to one sort option. It follows her rule \"Never say what someone's skin condition is\".",
      uncertainty: "Nothing in knowledge/ says what she does when she sees a spot that concerns her. She must confirm or replace it.",
      status: "pending-evelyn" },
    { id: "11-3.c14",
      text: "For a client whose skin I have seen, I would have an answer. For you, I'd begin by reading the directions on your bottle, so read them first. A course can't outrank them.",
      kind: "script", source: "knowledge/routine.md", checked: TODAY,
      scope: "A first-person line written for her. For her own mandelic serums she does set the frequency herself (\"Start with the strength I give you, usually the lowest, a few nights a week\").",
      uncertainty: "\"A course can't outrank them\" is the course's rule in her voice. For her own clients she sets how often a product is used herself; for a student with another maker's product she has not said what she would advise.",
      status: "pending-evelyn" },
    { id: "11-3.c15",
      text: "A card moves when something of yours moves: a product runs out, a step keeps getting skipped, your skin objects, a doctor adds a medicine.",
      kind: "practice", source: ACNE, checked: TODAY,
      scope: "The writer's examples of her four prompts (changes, irritation, new medications, concerns), in the feedback to one check option.",
      uncertainty: "The four examples are not hers. No source gives a list of when a routine should be revised, and the lesson sets no interval.",
      status: "pending-evelyn" },
    { id: "11-3.c17",
      text: "Dana, the invented owner of the sample shelf, on her sunscreen: \"It's broad spectrum, SPF 30, and I wear it. It is the last step of my morning.\"",
      kind: "script", source: "docs/skin-school/sample-shelf.mjs", checked: TODAY,
      scope: "The fictional sample shelf's worked decision for its sunscreen, word for word. Used as a model of an explained choice.",
      uncertainty: "Fiction, and labelled so. \"Broad spectrum, SPF 30\" echoes Evelyn's own answer on sunscreen (knowledge/client-questions/cq-routine.md: \"Broad spectrum, SPF 30 or higher\"); the lesson makes no claim about any real product.",
      status: "pending-evelyn" },
    { id: "11-3.c18",
      text: "For a rash, burning or swelling after a cosmetic, the FDA's first step is to stop using it and contact your health care provider [2].",
      kind: "regulation", source: FDA_COMPLAINT, checked: TODAY,
      scope: "FDA, \"How to Report a Cosmetic Product Related Complaint\" (content current as of 10/05/2026): \"In the case of a reaction or problem with a cosmetic product, the first step is to stop using the product and contact your healthcare provider.\" The same sentence is in lessons 11-1, 1-3, 5-1, 6-3, 7-3 and 12-3.",
      uncertainty: "Cosmetics only. A sunscreen or an acne treatment with a Drug Facts panel carries its own \"Stop use and ask a doctor\" line, and nothing here licenses stopping a prescribed medicine: the next sentence sends that question to a doctor or pharmacist.",
      status: "verified" },
    { id: "11-3.c16",
      text: "what would I want this product to do that nothing I own does now?",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook, page 2, \"Before I spend\", used as written.",
      uncertainty: "The owner's wording, not yet reviewed by Evelyn.",
      status: "pending-evelyn" },
  ],

  approve: [
    "That is where I would tape the card: morning down the left, evening down the right, one question underneath.",
    "Today the pieces become one card, and then you tell me why one thing is on it.",
    "Read down what stays on your shelf: the products already doing a job you can name. If a decision has gone stale, change it now and say why.",
    "Where a product's directions say when to use it, the directions win. Anything prescribed sits where its prescriber put it.",
    "The card has room for one. Choose the one whose answer would change the card, and write it there.",
    "For a client whose skin I have seen, I would have an answer. For you, I'd begin by reading the directions on your bottle, so read them first. A course can't outrank them.",
    "An esthetician can tell you what she would watch for, and that has value.",
    "Tell her, because what happens in the treatment room may change. Whether a product stays on your card is a medical question, and this course sends those to a doctor.",
    "An esthetician may be the one who notices it, and I would tell you if I did. Noticing is where my part ends. What it is belongs to a dermatologist.",
    "That tip names what should send you back to the card, and to whoever looks after your skin: a change, irritation, a new medication, a concern. A stranger's routine isn't on the list.",
    "Another of my tips reads, \"Avoid constantly switching products based on social media trends.\"",
    "One of my tips for clients reads, \"Products that work for someone else may not be appropriate for your skin.\"",
    "Say what it does for you, where it sits on the card, and what would take it off. If you can't, that product may be a Waits you haven't admitted to.",
    "Put the phone face down and say it to the mirror first. Then write what you said.",
    "Don't wait for a reply from anyone else first, me included.",
    "A card moves when something of yours moves: a product runs out, a step keeps getting skipped, your skin objects, a doctor adds a medicine. A video is none of those.",
    "Here is my card, morning and evening, in order. Which step would you question first, and what would you want to know about it?",
    "Who can answer which kind of question. Go to the first rung that can answer yours. Urgent signs skip the ladder.",
    "The figure who-answers, every word in it: the ladder puts an esthetician below a pharmacist or doctor for medicines, pregnancy, breastfeeding, reactions and conditions. A question for Evelyn, not a line: may the course send a student past you for those? Your own rule has them come to you first.",
    "The emergency signs in the figure and in \"What doesn't wait on a card\" should be read by a clinician before any student sees them.",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "sink",
      shot: "The card goes up. Chest height, facing an open cabinet over a sink, window light from one side and the bathroom light off. One hand holds a printed routine card flat against the inside of the door while the other presses two pieces of tape along its top edge. The door swings shut, then open again, and the card is still there. Must stay visible: the two columns and the single line along the bottom, even if the handwriting can't be read.",
      length: "0:20",
      teaches: "The card lives where the routine happens, and it is one page.",
      needs: ["A printed routine card filled in with a fictional routine, marked as a prop", "Tape", "Evelyn's consent to film her hands, or a stand-in's"] },
    { setup: "counter",
      shot: "Only Stays goes on. Top-down. Three plain cards read Stays, Goes and Waits, with prop bottles on Stays and Waits and a phone lying face down on Goes. A printed routine card sits to the right. Two hands move the Stays bottles, one at a time, onto the routine card in a column, and leave the others where they are. A small paper note stays tucked under the Waits bottle. Must stay visible: all three cards, and the note under Waits.",
      length: "0:40",
      teaches: "The routine is built from what stays, and what waits keeps its question.",
      needs: ["Three printed cards", "Four or five prop bottles with fictional labels, no real brand", "A blank routine card", "A slip of paper with a made-up question on it"] },
    { setup: "desk",
      shot: "Five slips, three places. Top-down on a printed copy of the ladder figure, daylight from the left. Five slips of paper, each with one of the lesson's invented questions, lie in a fan below it. A hand sets each slip beside a rung, pausing on each long enough to read. The mole slip goes to the pharmacist or doctor rung last and the hand taps it once. Must stay visible: the rung names, and each slip's text when it lands.",
      length: "0:45",
      teaches: "Each question has a first rung, and some go straight past the esthetician.",
      needs: ["A printed copy of the who-answers figure", "Five slips set from the questions in this lesson", "Her approval of the figure before anything is shot"] },
  ],

  changed: "The old four-minute card handed every reader the same outline of a plan, told them to revisit it every season, which no source supports, and ended in a hard-coded routine builder with the chatbot's hard lines pasted in as lesson text. The new exercise sends the student back to their own shelf and the card built from it, uses the who-answers figure to teach where a question goes, and asks for one choice explained in their own words. The line about changing moles is kept, now in the dermatologists' wording.",
};
