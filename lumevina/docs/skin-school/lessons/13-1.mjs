// Skin School, lesson 13-1: opens the optional waxing chapter. A short reference for someone about to be waxed by
// another person: measure the hair, list what goes on that skin, and send both to whoever holds the wax.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// Evelyn's words are quoted only where they stand in knowledge/ (client-questions/cq-before.md). Her quarter inch
// is shown as her instruction for her own clients, beside the dermatologists' range for waxing at home. The old
// card's "two to three weeks after shaving" is left out: it is hers, it reads as a clock, and no source opened
// says how fast hair grows. Nothing here teaches waxing at home. Prescription and medicine questions go to the
// prescriber; the lesson gives no day count of its own.
//
// Saved work lives under these block ids: saturday (its save prompt), my-two-checks, check.

const CQ_BEFORE = "knowledge/client-questions/cq-before.md";
const WAX_EXPLAINED = "knowledge/treatments/explained/explain-body-face-wax.md";
const HARD = "knowledge/hard-lines.md";
const AAD_WAX = "https://www.aad.org/public/everyday-care/skin-care-basics/hair/how-to-wax";
const AAD_HAIR = "https://www.aad.org/public/everyday-care/skin-care-basics/hair/remove-unwanted-hair";
const AAD_RETINOID = "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/retinoid-retinol";
const FDA_ADAPALENE = "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220736Orig1s000lbl.pdf";
const PLAN = "docs/skin-school/research/lesson-plan.md";   // for lines that are new in this lesson (entry 13-1)
const TODAY = "2026-12-14";

export default {
  id: "13-1",
  title: "A grain of rice, and what else to ask",
  format: "reference",
  minutes: 6,
  skill: "Check your hair length and your product list against the instructions of the person waxing you.",
  dek: "Before a wax, two things are yours to check: the hair, and what goes on that skin. The rest you ask whoever holds the wax.",
  lede: "Take one grain of rice from the kitchen and hold it beside the hair you've booked to have waxed. Half the preparation is done. The other half is on your bathroom shelf: whatever went on that skin this week. A studio needs both.",

  body: [
    {
      type: "case",
      id: "saturday",
      title: "Saturday, ten o'clock",
      fiction: "A fictional booking, written for this exercise.",
      scene: "A lip and underarm wax at a studio you haven't tried. You shaved your underarms nine days ago. Most nights a non-prescription retinol serum, a vitamin A product, goes on your whole face.",
      steps: [
        {
          ask: "What do you check before Saturday?",
          opts: [
            { x: "The underarm hair.",
              fb: "Worth checking, and the rice will tell you more than the count of days: nine days is a guess about growth, and the grain is a measurement. Then ask the studio what length it wants. That settles the underarms. The serum on your upper lip is still unaccounted for." },
            { x: "The serum.",
              fb: "Yes, and it is the one check the studio can't make for you: nobody there can see what went on your skin this week. Retinol is one of the retinoids, the vitamin A family of skin products [4]. Dermatologists say to avoid skin care products containing retinol for two to five days before waxing your face, so that skin doesn't come away with the hair [1]. That is their figure, written for people waxing at home. The studio may have its own, and it can only give it to you if it knows about the serum. The underarms still need their ten seconds with the rice." },
            { x: "Both, then I message the studio.",
              fb: "Yes, and in that order. Measure, list what touches that skin, and send both to the person who will be holding the wax. The instructions that count on Saturday are theirs." },
            { x: "Nothing. They'll look when I arrive.",
              fb: "They will look, and they may ask. By then it is Saturday. If the hair is short, or the serum went on last night, what's left to choose from may be a patchy wax, a wax over skin that wasn't ready, or a trip home. Two lines sent on Wednesday cost less than any of those." },
          ],
        },
      ],
      save: { prompt: "Your next wax: which area, and who is doing it?" },
    },

    { type: "measure", kind: "rice" },

    {
      type: "fig",
      name: "hair-length",
      cap: "About a quarter inch, the length of a grain of rice: what I ask of my own clients. Dermatologists' range for home waxing runs from there to three-quarters of an inch [1]. Another studio may differ.",
      alt: "An enlarged ruler marked from zero to one inch. A grain of rice lies from zero to the quarter-inch mark. Above it, a hair growing out of skin reaches the same mark and is labeled about a quarter inch. A shorter hair is labeled shorter, the wax can't grip it.",
    },

    {
      type: "ref",
      title: "Six questions to send before the day",
      rows: [
        { k: "Length", v: "How long do you want the hair? May I trim or shave first? (To my own clients: \"No shaving, please.\")" },
        { k: "Products", v: "These go on that skin most weeks. Does any of them change the plan?" },
        { k: "Medicines", v: "I take, or recently took, this. Should my prescriber weigh in first?" },
        { k: "Skin today", v: "It's sunburned, broken or irritated there. Do we move the date?" },
        { k: "The stick", v: "Is it a fresh stick for every dip? One dipped twice can carry germs between clients, dermatologists say [2]." },
        { k: "Afterward", v: "What should I do and avoid, and may I have it in writing?" },
      ],
    },

    {
      type: "callout",
      kind: "doctor",
      h: "Whose question this is",
      x: "The American Academy of Dermatology says waxing is not recommended while you take isotretinoin, a prescription acne medicine, or for six months after, or while using an antibiotic or tretinoin, a prescription relative of retinol [2]. Tell the studio before you book, and ask whoever prescribed it. Don't change a prescription to fit an appointment.",
    },

    {
      type: "mistake",
      what: "Getting the hair ready and saying nothing about the shelf.",
      why: "Forms ask about medications, and a face serum doesn't feel like one.",
      fix: "List what touches that skin. Read each label for retinol, adapalene, tretinoin, or an acid such as glycolic or salicylic. Send the list with your question.",
    },

    {
      type: "try",
      id: "my-two-checks",
      title: "Your two checks",
      fields: [
        { id: "length", label: "Beside a grain of rice, the hair is", kind: "choice", opts: ["Shorter", "About the same", "Longer"] },
        { id: "products", label: "What goes on that skin most weeks", kind: "area" },
        { id: "question", label: "My first question", kind: "text" },
      ],
      done: "you have a length, a list and one question.",
    },

    {
      type: "check",
      id: "check",
      fiction: "Both bookings are invented.",
      items: [
        {
          ask: "A new studio's page says, \"Arrive with at least half an inch of growth.\" Yours matches the grain of rice.",
          opts: [
            { x: "Go. A quarter inch is the standard.",
              fb: "It is my figure, and the low end of the dermatologists' range for waxing at home [1], which is why it feels like a standard. This studio has told you in writing that it wants more. On its table, its instruction is the one that applies." },
            { x: "Tell them what you have, and ask.", ok: true,
              fb: "Yes. You measured, you read their instruction, and the two don't match, so the question goes to them. They may move the date or say it is close enough. Either way the call is theirs." },
            { x: "Shave and start over.",
              fb: "Careful is the right instinct. Shaving takes you further from what they asked for, though, and you haven't yet asked whether a quarter inch would do. Ask first." },
          ],
        },
        {
          ask: "Brows on Friday. Each night you use a non-prescription acne gel. Its label lists adapalene, a relative of retinol.",
          opts: [
            { x: "Skip the gel on Thursday.",
              fb: "It sounds measured, and it is a guess. The dermatologists' figure for retinol before a face wax is two to five days [1]. The labeling for one non-prescription gel that contains adapalene gives no days at all: it says not to wax where the product has been applied [3]. One night comes from neither." },
            { x: "Read its label, then tell the studio.", ok: true,
              fb: "Yes. A label is the first authority on its own product, and the labeling for one such gel says not to wax areas where it has been applied [3]. The studio needs to hear that before Friday. It may move the date or decline, and both are answers." },
            { x: "Say nothing. It isn't a prescription.",
              fb: "It is sold without a prescription, and it is still a drug, with directions and warnings of its own. The person waxing you can only work with what they have been told." },
          ],
        },
      ],
    },
  ],

  takeaway: [
    "Measure the hair against a grain of rice, then ask the studio what length it wants.",
    "List what goes on that skin and send the list before the day.",
    "Prescriptions and medicines: tell the studio, and ask whoever prescribed them.",
  ],

  ask: {
    evelyn: "I have a wax booked for this area. The hair is about this long, and these are the products and medicines I use there. Does anything need to change before I come in?",
    clinician: "I use or take this medicine and I would like to have this area waxed. Is that all right, and if not, when would it be?",
  },

  sources: [
    { n: 1, title: "Hair removal: How to wax", publisher: "American Academy of Dermatology", url: AAD_WAX },
    { n: 2, title: "6 ways to remove unwanted hair", publisher: "American Academy of Dermatology", url: AAD_HAIR },
    { n: 3, title: "Drug Facts labeling for adapalene 0.1% and benzoyl peroxide 2.5% gel (NDA 220736)", publisher: "U.S. Food and Drug Administration", url: FDA_ADAPALENE },
    { n: 4, title: "Retinoid or retinol?", publisher: "American Academy of Dermatology", url: AAD_RETINOID },
  ],

  // Knowledge files were read in full. The three AAD pages and the FDA label file were opened with curl on 2026-12-14
  // and the quoted words were read on the page (the label as text, through pdftotext).
  claims: [
    { id: "13-1.c1",
      text: "About a quarter inch, the length of a grain of rice: what I ask of my own clients.",
      was: "A quarter inch, a grain of rice: two to three weeks after shaving.",
      kind: "evelyn", source: CQ_BEFORE, checked: TODAY,
      scope: "Her answer to \"How long does my hair need to be for a wax?\": \"About a quarter inch, the length of a grain of rice: roughly 2 to 3 weeks after shaving, or 4 to 6 weeks after your last wax. Too short and the wax can't grip it.\" For her own waxing services.",
      uncertainty: "Her weeks are left out on purpose: they read as a clock, and no source opened says how fast hair reaches that length. Whether a quarter inch holds for every area she waxes, brows and face included, is not written down.",
      status: "verified" },
    { id: "13-1.c2",
      text: "A shorter hair is labeled shorter, the wax can't grip it.",
      kind: "evelyn", source: CQ_BEFORE, checked: TODAY,
      scope: "The words drawn inside the figure, read out in its alt text. They shorten the last sentence of the same answer: \"Too short and the wax can't grip it.\"",
      uncertainty: "She gives no figure for \"too short\". The shorter hair in the drawing is not a measurement.",
      status: "verified" },
    { id: "13-1.c3",
      text: "Dermatologists' range for home waxing runs from there to three-quarters of an inch [1].",
      kind: "research", source: AAD_WAX, checked: TODAY,
      scope: "Waxing at home with strip wax. AAD: \"Before waxing, make sure your hair is about one-fourth to three-fourths of an inch long. If hair is longer, trim it to a shorter length using safety scissors so that waxing will be less messy and painful.\"",
      uncertainty: "The page shows no date. Other kinds of wax, and other studios, may ask for something different; that was not checked.",
      status: "verified" },
    { id: "13-1.c4",
      text: "Dermatologists say to avoid skin care products containing retinol for two to five days before waxing your face, so that skin doesn't come away with the hair [1].",
      was: "Not on sunburned or broken skin, retinoid areas, or during or after Accutane.",
      kind: "research", source: AAD_WAX, checked: TODAY,
      scope: "Facial waxing at home. AAD: \"Avoid using over-the-counter skin care products containing retinol and prescription retinoids two to five days prior to waxing your face to avoid removing skin along with your hair.\"",
      uncertainty: "The days are the AAD's and are given as the AAD's. The AAD's sentence also covers prescription retinoids; the lesson reports only the non-prescription half and leaves anything prescribed to the prescriber. A second AAD page says waxing is not recommended at all while applying tretinoin, with no number of days, and one drug label says not to wax treated areas (c8, c10). The lesson gives no figure of its own and tells no one to pause a prescription.",
      status: "verified" },
    { id: "13-1.c5",
      text: "To my own clients: \"No shaving, please.\"",
      was: "No shaving between waxes; exfoliate gently a few days before.",
      kind: "evelyn", source: CQ_BEFORE, checked: TODAY,
      scope: "Her answer to \"Should I shave or trim before my wax?\": \"No shaving, please; it resets the growth and makes the next wax patchier and more uncomfortable.\" Her instruction for her own clients.",
      uncertainty: "No general source opened says anything about shaving between waxes, and her reason (\"resets the growth\") is not repeated in the lesson. Her \"Exfoliate gently 2 or 3 days before\" is also left out: it is hers alone and carries a day count.",
      status: "verified" },
    { id: "13-1.c6",
      text: "It's sunburned, broken or irritated there. Do we move the date?",
      kind: "evelyn", source: WAX_EXPLAINED, checked: TODAY,
      scope: "The three states are hers, for her own services: \"No waxing on sunburned, broken or irritated skin\". The question built on them is new.",
      uncertainty: "The AAD's home-waxing page supports part of it (\"Never wax sunburned or very sensitive skin\") and does not mention broken skin. Another studio decides for its own table.",
      status: "verified" },
    { id: "13-1.c7",
      text: "One dipped twice can carry germs between clients, dermatologists say [2].",
      kind: "research", source: AAD_HAIR, checked: TODAY,
      scope: "Waxing at a salon. AAD: \"Dip an unused wooden stick into the wax each time they apply wax to your skin. Dipping the stick into the wax more than once is called double dipping. This unsanitary practice can transfer bacteria and other germs from previous clients to you. Heated wax is not hot enough to kill bacteria and other germs.\" Page last updated 9/7/23.",
      uncertainty: "Evelyn's own practice on this is not written anywhere in knowledge/. She should say what hers is before her name sits over the question.",
      status: "verified" },
    { id: "13-1.c8",
      text: "The American Academy of Dermatology says waxing is not recommended while you take isotretinoin, a prescription acne medicine, or for six months after, or while using an antibiotic or tretinoin, a prescription relative of retinol [2].",
      was: "Not on sunburned or broken skin, retinoid areas, or during or after Accutane.",
      kind: "research", source: AAD_HAIR, checked: TODAY,
      scope: "AAD: \"Waxing is not recommended if you are currently: Taking isotretinoin (a prescription medication approved to treat severe acne) or have taken it within the past 6 months. Using an antibiotic. Applying tretinoin (also known as retinoic acid) to your skin. These medications thin your skin. When the wax is removed, your skin could tear.\"",
      uncertainty: "The page does not say which antibiotics it means, by mouth or on the skin. Six months is the AAD's figure. Evelyn's notes say \"during and for months after Accutane\" and, for a Brazilian, \"Accutane in the last 6 to 12 months\"; hers govern her services. Each of these is on her hard-line list. \"A prescription relative of retinol\" is the lesson's plain wording for a prescription retinoid; that tretinoin is one rests on the AAD's Retinoid or retinol? page (c14).",
      status: "verified" },
    { id: "13-1.c9",
      text: "Tell the studio before you book, and ask whoever prescribed it. Don't change a prescription to fit an appointment.",
      kind: "practice", source: HARD, checked: TODAY,
      scope: "The routing for anything prescribed. Her hard lines hand \"Accutane, past or present\", \"Prescription retinoids or antibiotics\" and \"Any other prescription\" to her personally; her own note for waxing says \"Tell me first.\"",
      uncertainty: "The wording is new and written for any studio. Her own answer about pausing a prescription retinoid before a facial (\"about a week, and tell me you're on it\") is not used: the contract allows no instruction to stop or change a prescription.",
      status: "pending-evelyn" },
    { id: "13-1.c10",
      text: "The labeling for one non-prescription gel that contains adapalene gives no days at all: it says not to wax where the product has been applied [3].",
      kind: "label", source: FDA_ADAPALENE, checked: TODAY,
      scope: "The Drug Facts labeling of one non-prescription gel (adapalene 0.1% and benzoyl peroxide 2.5%, NDA 220736, 2026): \"do not wax to remove hair in areas where the product has been applied\". Its leaflet gives the reason as \"it may worsen skin irritation\". The panel lists \"Adapalene 0.1% (retinoid)\" under Drug Facts: the product is a non-prescription drug, which is what \"it is still a drug, with directions and warnings of its own\" rests on.",
      uncertainty: "One product's label. The file names a brand, which the lesson does not. The labels of adapalene gel alone were not opened for this lesson (verified-facts-b B24.2 records the same line on the 2017 file).",
      status: "verified" },
    { id: "13-1.c11",
      text: "Forms ask about medications, and a face serum doesn't feel like one.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The reason offered for the mistake in this lesson.",
      uncertainty: "The writer's observation. No source was opened and nothing in knowledge/ says it. Evelyn should say whether this is the omission she actually sees.",
      status: "pending-evelyn" },
    { id: "13-1.c12",
      text: "Six questions to send before the day",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The card's title and its six questions: new wording in her voice, for any studio.",
      uncertainty: "Not her words. Her own notes ask clients to \"Tell me first\" and, for a first Brazilian, \"Tell me first about any medications, skin issues or pregnancy.\"",
      status: "pending-evelyn" },
    { id: "13-1.c13",
      text: "A label is the first authority on its own product",
      kind: "practice", source: "docs/skin-school/CONTRACT.md", checked: TODAY,
      scope: "The course rule that a product's printed directions come before general advice.",
      uncertainty: "A course rule, not a line from her notes.",
      status: "pending-evelyn" },
    { id: "13-1.c14",
      text: "Retinol is one of the retinoids, the vitamin A family of skin products [4].",
      kind: "research", source: AAD_RETINOID, checked: TODAY,
      scope: "AAD: \"Today, the term \"retinoids\" is a catch-all for an array of vitamin A-based products used on skin.\" \"Then there's retinol, a type of retinoid\", which the page says is available over the counter: the scene's \"a vitamin A product\" rests on the same two sentences. The same page says tretinoin is available by prescription and that adapalene comes in both prescription and over-the-counter formulations, which is what \"a relative of retinol\" stands for in this lesson. Page last updated 5/25/21.",
      uncertainty: "\"Relative of retinol\" is plain wording, not the AAD's. The page does not rank retinoids by strength and the lesson does not either.",
      status: "verified" },
    { id: "13-1.c15",
      text: "Read each label for retinol, adapalene, tretinoin, or an acid such as glycolic or salicylic.",
      kind: "practice", source: WAX_EXPLAINED, checked: TODAY,
      scope: "A new instruction, not her sentence. Why acids are on the list: her own note on who has to wait for a wax includes \"over a prescription retinoid or acids used on that area that week\", and her list of acids elsewhere is \"glycolic, lactic, salicylic, mandelic\" (cq-before.md). The retinoid names are from the AAD pages and the label cited in this lesson.",
      uncertainty: "The AAD's waxing page names retinoids only, not acids. The lesson asks the student to list and send, and leaves what each product changes to the studio. She has not said this is how she wants a client to read a shelf.",
      status: "pending-evelyn" },
    { id: "13-1.c16",
      text: "The instructions that count on Saturday are theirs.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The lesson's rule, from the plan entry (\"against the instructions of the person waxing you\"): the provider's own instruction comes before any general figure, hers and the AAD's included.",
      uncertainty: "A course rule in her voice, not a line from her notes.",
      status: "pending-evelyn" },
    { id: "13-1.c17",
      text: "It is sold without a prescription, and it is still a drug, with directions and warnings of its own.",
      kind: "label", source: FDA_ADAPALENE, checked: TODAY,
      scope: "The file is the Drug Facts labeling of a non-prescription product: it has Active ingredients, Warnings and Directions sections.",
      uncertainty: "One product. The gel in the question is invented and is described only by its active ingredient.",
      status: "verified" },
    { id: "13-1.c18",
      text: "nine days is a guess about growth, and the grain is a measurement",
      kind: "script", source: CQ_BEFORE, checked: TODAY,
      scope: "Feedback in her voice. Her own answer gives the length first and the weeks only as rough: \"About a quarter inch, the length of a grain of rice: roughly 2 to 3 weeks after shaving\".",
      uncertainty: "Not her words. No source opened says how fast hair reaches a quarter inch (verified-facts-b B24.1); the sentence says only that a count of days is not a measurement.",
      status: "pending-evelyn" },
    { id: "13-1.c19",
      text: "If the hair is short, or the serum went on last night, what's left to choose from may be a patchy wax, a wax over skin that wasn't ready, or a trip home.",
      kind: "script", source: CQ_BEFORE, checked: TODAY,
      scope: "What may follow from arriving unprepared, in her voice. Her notes say \"Too short and the wax can't grip it\" and, of who has to wait for a wax, \"Tell me first.\"",
      uncertainty: "Not her words. \"Patchier\" is her word for the wax that follows shaving, not for short hair. What a studio does when a client arrives unprepared is its own decision, and none was asked.",
      status: "pending-evelyn" },
  ],

  approve: [
    "Take one grain of rice from the kitchen and hold it beside the hair you've booked to have waxed. Half the preparation is done.",
    "The other half is on your bathroom shelf: whatever went on that skin this week. A studio needs both.",
    "Worth checking, and the rice will tell you more than the count of days: nine days is a guess about growth, and the grain is a measurement.",
    "The studio may have its own, and it can only give it to you if it knows about the serum.",
    "Measure, list what touches that skin, and send both to the person who will be holding the wax. The instructions that count on Saturday are theirs.",
    "Yes, and it is the one check the studio can't make for you: nobody there can see what went on your skin this week.",
    "If the hair is short, or the serum went on last night, what's left to choose from may be a patchy wax, a wax over skin that wasn't ready, or a trip home. Two lines sent on Wednesday cost less than any of those.",
    "About a quarter inch, the length of a grain of rice: what I ask of my own clients.",
    "Another studio may differ.",
    "Six questions to send before the day",
    "How long do you want the hair? May I trim or shave first?",
    "To my own clients:",
    "These go on that skin most weeks. Does any of them change the plan?",
    "I take, or recently took, this. Should my prescriber weigh in first?",
    "It's sunburned, broken or irritated there. Do we move the date?",
    "Is it a fresh stick for every dip?",
    "What should I do and avoid, and may I have it in writing?",
    "Tell the studio before you book, and ask whoever prescribed it. Don't change a prescription to fit an appointment.",
    "Getting the hair ready and saying nothing about the shelf.",
    "Forms ask about medications, and a face serum doesn't feel like one.",
    "List what touches that skin. Read each label for retinol, adapalene, tretinoin, or an acid such as glycolic or salicylic. Send the list with your question.",
    "It is my figure, and the low end of the dermatologists' range for waxing at home",
    "On its table, its instruction is the one that applies.",
    "A label is the first authority on its own product",
    "It may move the date or decline, and both are answers.",
    "I have a wax booked for this area. The hair is about this long, and these are the products and medicines I use there. Does anything need to change before I come in?",
    "PICKUP QUESTIONS (not in the lesson): Do you use a fresh stick for every dip, so that your name can sit over that question? Is a quarter inch what you ask for on every area you wax, brows and face included?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "counter",
      shot: "The grain of rice. Close and top-down, window light from one side. A forearm rests on a plain towel. One hand lays a single grain of rice on the skin beside the hair, then sets a small ruler beside the rice. Hold for three seconds. Must stay visible: the grain, the hair and the quarter-inch mark in one frame.",
      length: "0:20",
      teaches: "A quarter inch is checked against the hair itself, with a grain of rice.",
      needs: ["A grain of rice and a small ruler", "A plain towel", "Consent of whoever lends the forearm"] },
    { setup: "shelf",
      shot: "What touches that skin. Three-quarter angle on a small shelf, daylight. A hand takes down three bottles one at a time and turns each to its back panel. A fingertip stops under the word retinol on the second. No real brand toward the lens. Must stay visible: the back panel of each bottle as it is read.",
      length: "0:25",
      teaches: "The product list is read off the labels, looking for retinol, a retinoid or an exfoliating acid.",
      needs: ["Three prop bottles with fictional labels, one listing retinol", "Evelyn's consent to film her hands"] },
    { setup: "desk",
      shot: "Two lines, sent early. Top-down on a phone lying on a desk beside the grain of rice. Thumbs type a short message to a fictional studio: the length, the list, one question. The message is sent and the phone is set face up. Even light, no glare on the screen. Must stay visible: the three parts of the message.",
      length: "0:25",
      teaches: "The length, the list and one question go to the studio before the day.",
      needs: ["A phone with a mock conversation and a fictional studio name", "On-screen text of the message for the transcript"] },
    { setup: "treatment-room",
      shot: "A fresh stick. Locked off at counter height, the wax pot at the edge of frame. A gloved hand takes one wooden stick from a new bundle, dips it once, lays it on a tray, and takes another stick for the next dip. No client in frame. Must stay visible: the used stick on the tray while the new one is taken.",
      length: "0:20",
      teaches: "A stick goes into the pot once.",
      needs: ["Evelyn's confirmation that this is her own practice, which is not written in her notes", "Wax pot, a bundle of wooden sticks, a tray, gloves"] },
  ],

  changed: "The old card gave her quarter inch, two to three weeks and no shaving as general rules and tested them with a quiz about how many weeks to wait. The new reference keeps the grain of rice as her instruction for her own clients, sets the dermatologists' range beside it, adds the product list and six questions for any studio, and sends prescription questions to the prescriber with no day count of the course's own.",
};
