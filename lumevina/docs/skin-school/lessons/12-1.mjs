// Skin School, lesson 12-1: opens the optional chapter on treatments. An exercise in asking "who was this written for?"
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The old card printed one pause list for "your facial, peel or wax". That list was Evelyn's answer about a facial with
// her (knowledge/client-questions/cq-before.md), stretched over every service, and half of it told students to pause a
// prescription. Here her numbers appear as hers, for her services, beside the American Academy of Dermatology's numbers
// for other services, as evidence that no one list fits. None of them is given to the student as an instruction.
// Nothing here tells anyone to stop or change a prescription: that half of her answer is not repeated (see claims c1 and c16).
// The Thursday booking, the studio and the serum are invented and say so. No client, no price, no brand.
// She offers facials and peels: the lesson says so where her numbers are shown.
//
// No shelf block: lesson 14-1 is where the Shelf Edit becomes the list a professional asks for, and a product paused
// for one appointment should not be re-sorted on the student's shelf.
//
// Saved work lives under these block ids: whose-line, my-booking, check.

const CQ_BEFORE = "knowledge/client-questions/cq-before.md";
const VISITS = "knowledge/visits.md";
const PEEL_STRONG = "knowledge/treatments/explained/explain-corrective-peel.md";
const DERMAPLANING = "knowledge/treatments/explained/explain-dermaplaning.md";
const HARD = "knowledge/hard-lines.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";   // for lines that are new in this lesson (entry 12-1)
const AAD_WAX = "https://www.aad.org/public/everyday-care/skin-care-basics/hair/how-to-wax";
const AAD_LASER = "https://www.aad.org/public/cosmetic/scars-stretch-marks/laser-treatment-scar";
const AAD_PEEL_PREP = "https://www.aad.org/public/cosmetic/younger-looking/chemical-peels-preparation";
const AAD_PEEL_FAQ = "https://www.aad.org/public/cosmetic/younger-looking/chemical-peels-faqs";
const AAD_RETINOID = "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/retinoid-retinol";
const TODAY = "2026-12-14";

export default {
  id: "12-1",
  title: "Three days, five days or a week?",
  format: "exercise",
  minutes: 10,
  skill: "Find the preparation instructions for the exact service you booked, and ask for them in writing when none were sent.",
  dek: "A Thursday booking, a retinol serum and three lists that each say when to stop it. The number belongs to the service. Find the sheet with your service's name on it.",
  lede: "The text arrives on Monday: see you Thursday at 2:00. It gives the address and the name of the service, and not a word about getting ready. On your shelf is a retinol serum you use most nights, and you have read that it should stop before a treatment: three days before, or five, or a week, depending on the page. The booking and the serum are invented. Before you count backward from Thursday, sort six instructions by who they were written for.",

  body: [
    {
      type: "sort",
      id: "whose-line",
      title: "Who was it written for?",
      intro: "Six lines, the way a list prints them: no source, no service. Retinoids are the vitamin A family of skin care ingredients, and retinol is a member sold without a prescription [5].",
      bins: [
        { id: "any", name: "Any appointment", hint: "Holds whatever I booked." },
        { id: "one", name: "One service", hint: "Written for one treatment." },
        { id: "unsure", name: "Can't tell", hint: "The line doesn't say." },
      ],
      items: [
        { x: "Pause retinol 3 to 5 days before.",
          ok: ["one", "unsure"],
          fb: {
            any: "It reads like a rule for everything, which is how it ends up on lists for everything. The line is mine. I gave it to clients asking one question: \"Do I need to stop my products before my facial?\" Before the stronger of my two peels, the same products get a week.",
            one: "Yes. It is my answer to clients asking about a facial with me. Before the stronger of my two peels, the same products get a week.",
            unsure: "The honest reading: nothing in the line says what it is for. It happens to be mine, about a facial with me. Before the stronger of my two peels, the same products get a week.",
          } },
        { x: "Stop retinoids two to five days before.",
          ok: ["one", "unsure"],
          fb: {
            any: "Nearly the same words as the first line, from a different source about a different service. The American Academy of Dermatology gives it for waxing the face, and its reason belongs to wax: to avoid removing skin along with the hair [1].",
            one: "Yes: waxing the face, on the word of the American Academy of Dermatology, whose page is written for people waxing at home. Its reason belongs to wax: to avoid removing skin along with the hair [1].",
            unsure: "Fair. With its name back on, it is the American Academy of Dermatology's advice before waxing the face, so that the wax doesn't remove skin along with the hair [1].",
          } },
        { x: "Stop retinoid products for 2 to 4 weeks.",
          ok: ["one", "unsure"],
          fb: {
            any: "Follow this before a facial and you could be stopping for a month. It comes from the American Academy of Dermatology's list of what dermatologists recommend before laser treatment for a scar [2].",
            one: "Yes. It is on the American Academy of Dermatology's list of what dermatologists recommend before laser treatment for a scar [2]. Days in the first two lines, weeks in this one.",
            unsure: "Fair, and notice how sure it sounds anyway. It is from the American Academy of Dermatology's list of what dermatologists recommend before laser treatment for a scar [2].",
          } },
        { x: "Hair about a quarter inch long.",
          ok: ["one"],
          fb: {
            any: "Nobody grows their eyebrows out for a facial, so I think you know this one belongs to waxing [1]. The retinol lines are the same kind of instruction. They don't give themselves away.",
            one: "Yes, and you didn't need me for it: a hair length can only be about removing hair, and this one is for waxing [1]. Hold on to how obvious that felt. The retinol lines are the same kind of instruction. They don't give themselves away.",
            unsure: "This one does say, once you know that wax has to grip the hair. The length is the low end of the Academy's range for waxing at home [1]. The retinol lines are the same kind of instruction, without the giveaway.",
          } },
        { x: "Never on sunburned skin.",
          ok: ["any", "unsure"],
          fb: {
            any: "The nearest thing on this list to a shared rule. The Academy says it of waxing and of laser treatment [1][2], and my own line to clients is \"No treatment on sunburned or freshly tanned skin.\" Turning up in three places still isn't the same as written for your appointment. Tell them about the sunburn and let them decide.",
            one: "It does sit on single-service sheets, and on more than one of them: waxing and laser treatment in the Academy's pages [1][2], and every treatment in my own notes. I would file it under any appointment.",
            unsure: "Careful, and fair. Of the six lines, this is the one that turned up in the most places: for waxing and for laser treatment in the Academy's pages [1][2], and for every treatment in my own notes.",
          } },
        { x: "Tell them every medicine you take.",
          ok: ["any"],
          fb: {
            any: "Yes. The Academy asks for it before a peel, down to medicines bought without a prescription [3], and again before a laser [2]. This line asks you to say something, not to stop something. That is why it travels and the others don't.",
            one: "It was written for particular treatments, true: the Academy gives it before a peel [3] and before a laser [2]. I would still carry it to any appointment. It asks you to say something, not to stop something.",
            unsure: "The line names no service, and here that matters less. It asks you to say something, not to stop something. The Academy gives it before a peel [3] and before a laser [2].",
          } },
      ],
    },

    { type: "p",
      x: "Take the names off and the first three lines look like one rule, copied carelessly. They are three rules: for a facial, a wax and a laser." },

    {
      type: "table",
      cap: "One retinol serum, bought without a prescription, and how long four instructions say to leave it off. AAD is the American Academy of Dermatology.",
      head: ["Who says it", "Before what", "How long"],
      rows: [
        ["The AAD [1]", "Waxing the face at home", "Two to five days"],
        ["The AAD [2]", "Laser treatment for a scar", "2 to 4 weeks"],
        ["Me, to my clients", "A facial", "3 to 5 days"],
        ["Me, to my clients", "My stronger peel", "A week"],
      ],
    },

    { type: "p",
      x: "Each number answers a different question, and none was written about your Thursday. The last two are mine, for services I perform, shown as evidence. Preparation isn't always a list of things to stop, either. Before a peel, the Academy says, some patients follow a skin care plan for 2 to 4 weeks, and the dermatologist says who needs one [4]. Before my stronger peel, clients with darker skin tones, or anyone prone to dark marks, typically need four to six weeks of preparation that I plan with them. A copied list knows none of that about you." },

    {
      type: "steps",
      title: "Find the sheet with your service's name on it",
      items: [
        { h: "Read the booking line by line.", x: "Write down the service as the booking names it, and every add-on. A peel added to a facial is a second service. So is dermaplaning, a blade drawn across the face to lift fine hair and dead surface cells." },
        { h: "Look where instructions live.", x: "The confirmation, the booking page for that service, the intake form. Look for your service's name on whatever you find." },
        { h: "If nothing was sent, ask in writing.", x: "Name the service, say what you use, and ask what they want done differently. A written answer can be reread the night before." },
        { h: "Follow theirs.", x: "Where written instructions disagree, the person treating you decides. That holds against this course and my numbers above. It stops at a prescription." },
      ],
      note: "If nobody has answered by the day itself, say so when you arrive, before anything touches your skin.",
    },

    {
      type: "callout",
      kind: "ask",
      h: "One way to ask",
      x: "\"I'm booked Thursday at 2:00 for the facial with the peel add-on. Is there a preparation sheet for that exact service? I use a retinol serum most nights. What should I do differently, and what do you need to know first?\"",
    },

    { type: "quote",
      x: "Shaving in the morning before a facial is fine, but not right before a peel or dermaplaning.",
      from: "on shaving before an appointment with her",
      src: VISITS },

    {
      type: "mistake",
      what: "Preparing for the first word of the booking. \"It's a facial,\" when the facial comes with a peel or a blade.",
      why: "The name is short, and the add-on was one tap. A general list never asks which facial.",
      fix: "Name every part of the appointment, then ask which instructions cover all of it. Even in one treatment room the answer changes with the service: the razor line above is from mine.",
    },

    {
      type: "callout",
      kind: "doctor",
      h: "Not yours to pause",
      items: [
        "Anything prescribed. Tell the person treating you that you use it, and ask whoever prescribed it before you change how you use it. A studio's sheet can't make that decision. Neither can this course.",
        "A medicine, a skin condition, pregnancy or breastfeeding: say so before you book. To my own clients: \"Tell me first about any medications, skin issues or pregnancy.\" Some answers will have to come from your doctor.",
      ],
    },

    {
      type: "try",
      id: "my-booking",
      title: "Read your booking",
      x: "For an appointment you have, or the invented Thursday: a facial with a peel add-on and a silent confirmation.",
      fields: [
        { id: "service", label: "The service as the booking names it, with every add-on", kind: "text" },
        { id: "sent", label: "What I have in writing about preparing", kind: "choice", opts: ["A sheet for this exact service", "A general list", "Nothing yet"] },
        { id: "gap", label: "The part it doesn't cover, and the question I'll send", kind: "area" },
      ],
      done: "every part of the booking has an instruction, or a question ready to send.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "Your booking reads \"Hydrating facial + dermaplaning.\" The studio's preparation page covers facials and doesn't mention dermaplaning.",
          opts: [
            { x: "Follow the facial page. It's the studio's own.",
              fb: "It is the studio's own, which beats anything from a search. It was written for the facial, though, and you booked a facial and a blade. In my own notes, shaving the morning of a facial is fine and shaving right before dermaplaning isn't. One page can't cover both unless it says so." },
            { x: "Find a dermaplaning list online and follow both.",
              fb: "Resourceful, and half right: you noticed the second service. The list you find will be somebody's sheet for somebody's protocol, with the name taken off. You would be back at the first exercise, guessing who a line was written for." },
            { x: "Ask the studio what the add-on changes.", ok: true,
              fb: "Yes. One line does it: \"Does your facial preparation cover the dermaplaning add-on, or is there more?\" They chose the tool and the products, so the answer is theirs to give." },
          ],
        },
        {
          ask: "Your sheet says: \"Stop all retinoids 7 days before.\" One of yours was prescribed.",
          opts: [
            { x: "Stop it for the week. The studio is treating me.",
              fb: "The studio's sheet does govern the appointment. It can't govern a prescription, and whoever wrote \"all retinoids\" may have had store-bought serums in mind. Whether a prescribed medicine pauses, and for how long, is the prescriber's decision." },
            { x: "Keep using it and say nothing. My doctor outranks a spa.",
              fb: "You are right about whose decision the prescription is. Saying nothing is the part I'd change. The person about to work on your skin asked about exactly this, and they can only prepare for what they know. Medicines head the Academy's own list of what to tell a dermatologist before a peel [3]." },
            { x: "Tell the studio it's prescribed, and ask my prescriber.", ok: true,
              fb: "Yes: two messages. The studio learns what is on your skin, and the prescriber decides about the prescription. If the two answers can't be made to fit, the appointment is the thing that moves." },
          ],
        },
      ],
    },
  ],

  takeaway: [
    "A preparation number belongs to one service and one provider. Find the sheet with your service's name on it.",
    "Name every add-on. If nothing was sent, ask in writing and say what you use.",
    "Anything prescribed is the prescriber's to change. Tell the person treating you that you use it.",
  ],

  ask: {
    evelyn: "I'm booked for a facial with a peel add-on. Here is everything I use at home. What should I do differently before the day, and what do you need to know first?",
    clinician: "I have a skin treatment booked, and the studio's preparation sheet asks me to stop a product you prescribed. Should I change how I use it, and for how long? If not, I'll tell the studio and move the appointment.",
  },

  sources: [
    { n: 1, title: "Hair removal: How to wax", publisher: "American Academy of Dermatology", url: AAD_WAX },
    { n: 2, title: "10 things to know before having laser treatment for your scar", publisher: "American Academy of Dermatology", url: AAD_LASER },
    { n: 3, title: "Chemical peels: Preparation", publisher: "American Academy of Dermatology", url: AAD_PEEL_PREP },
    { n: 4, title: "Chemical peels: FAQs", publisher: "American Academy of Dermatology", url: AAD_PEEL_FAQ },
    { n: 5, title: "Retinoid or retinol?", publisher: "American Academy of Dermatology", url: AAD_RETINOID },
  ],

  // Sources 1 to 5 were opened with curl on 2026-12-14 and the quoted words were read on the page (a second reader
  // reopened all five the same day). Knowledge files were read in full.
  claims: [
    { id: "12-1.c1",
      text: "Pause retinol 3 to 5 days before.",
      was: "Pause retinol and acids 3 to 5 days before; a prescription retinoid about a week.",
      kind: "evelyn", source: CQ_BEFORE, checked: TODAY,
      scope: "Shown as a line to be sorted, not as an instruction. Her answer to \"Do I need to stop my products before my facial? Which ones, and for how long?\": \"Pause retinol or any retinoid, acids (glycolic, lactic, salicylic, mandelic), scrubs and at-home peels for 3 to 5 days before your facial\". The sort item shortens it to the one product the lesson follows.",
      uncertainty: "Her answer goes on: \"a prescription retinoid like tretinoin, about a week, and tell me you're on it.\" That half is a prescription instruction and is not repeated anywhere in the lesson. She should see that it was left out.",
      status: "verified" },
    { id: "12-1.c2",
      text: "Before the stronger of my two peels, the same products get a week.",
      kind: "evelyn", source: PEEL_STRONG, checked: TODAY,
      scope: "Her Corrective Peel notes, \"Anything to do before this one, beyond your general list\": \"Pause retinoids and acids for a week, no waxing or dermaplaning on the face for a week, no sun\". Her Refresh Peel notes give 3 to 5 days.",
      uncertainty: "The figure is in her notes; the first-person sentence is not hers, so it waits for her. \"The stronger of my two peels\" is the writer's plain name for the Corrective Peel (medium depth). Her microchanneling notes also say a week; the lesson leaves that service out to avoid defining it.",
      status: "pending-evelyn" },
    { id: "12-1.c3",
      text: "The American Academy of Dermatology gives it for waxing the face, and its reason belongs to wax: to avoid removing skin along with the hair [1].",
      kind: "research", source: AAD_WAX, checked: TODAY,
      scope: "Waxing the face at home. AAD: \"Avoid using over-the-counter skin care products containing retinol and prescription retinoids two to five days prior to waxing your face to avoid removing skin along with your hair.\"",
      uncertainty: "The AAD's sentence covers prescription retinoids too; the lesson repeats the number only for a product bought without a prescription. A second AAD page says waxing is not recommended at all while applying tretinoin, with no number of days (verified-facts-b.md, B24.2). Page shows no date.",
      status: "verified" },
    { id: "12-1.c4",
      text: "It comes from the American Academy of Dermatology's list of what dermatologists recommend before laser treatment for a scar [2].",
      kind: "research", source: AAD_LASER, checked: TODAY,
      scope: "Laser treatment of scars by a dermatologist. AAD: \"To heal well and get the best results from laser treatment, dermatologists recommend that patients:\" ... \"Stop using skin care products that contain a retinoid or glycolic acid for 2 to 4 weeks.\" The sort item leaves glycolic acid out.",
      uncertainty: "One procedure, performed by dermatologists. Shown as evidence that the numbers differ, never as the student's instruction. Page shows no date.",
      status: "verified" },
    { id: "12-1.c5",
      text: "Retinoids are the vitamin A family of skin care ingredients, and retinol is a member sold without a prescription [5].",
      kind: "research", source: AAD_RETINOID, checked: TODAY,
      scope: "General. AAD, per verified-facts-b.md B13.1: \"the term \"retinoids\" is a catch-all for an array of vitamin A-based products used on skin\" and \"retinol, a type of retinoid [...] It is available over the counter in a dizzying array of products.\"",
      uncertainty: "Both sentences were read on the page on 2026-12-14. Other retinoids are also sold without a prescription (adapalene, B13.2); the sentence does not say retinol is the only one. Page last updated 5/25/21.",
      status: "verified" },
    { id: "12-1.c6",
      text: "Hair about a quarter inch long.",
      kind: "research", source: AAD_WAX, checked: TODAY,
      scope: "Home waxing. AAD: \"Before waxing, make sure your hair is about one-fourth to three-fourths of an inch long.\" Evelyn's own figure for her clients is \"About a quarter inch\" (knowledge/client-questions/cq-before.md).",
      uncertainty: "The AAD gives a range; a quarter inch is its lower end, and one feedback line says so. Hair length matters to other kinds of hair removal too, so the feedback says \"removing hair\" and gives waxing as this line's source. Lesson 13-1 teaches hair length; here the line is only an example of an instruction that plainly belongs to one kind of service.",
      status: "verified" },
    { id: "12-1.c7",
      text: "This one does say, once you know that wax has to grip the hair.",
      kind: "evelyn", source: CQ_BEFORE, checked: TODAY,
      scope: "Her answer on hair length before a wax: \"Too short and the wax can't grip it.\"",
      uncertainty: "The reason is hers and carries no cite. The cite [1] now sits on the next sentence, which gives the AAD's length.",
      status: "verified" },
    { id: "12-1.c8",
      text: "The Academy says it of waxing and of laser treatment [1][2], and my own line to clients is \"No treatment on sunburned or freshly tanned skin.\"",
      kind: "research", source: AAD_WAX, checked: TODAY,
      scope: "AAD, waxing: \"Never wax sunburned or very sensitive skin\". AAD, laser: \"If you show up for laser treatment with a tan or sunburn, your dermatologist cannot treat you.\" Evelyn, knowledge/client-questions/cq-before.md: \"No treatment on sunburned or freshly tanned skin\".",
      uncertainty: "Three sources, three services. The AAD's two peel pages cited in this lesson say nothing about a sunburn or a tan before a peel, so the feedback says \"three places\" and no longer \"every source\". The AAD's microneedling page says the same of that procedure (verified-facts-b.md, B22.7).",
      status: "verified" },
    { id: "12-1.c9",
      text: "The Academy asks for it before a peel, down to medicines bought without a prescription [3], and again before a laser [2].",
      kind: "research", source: AAD_PEEL_PREP, checked: TODAY,
      scope: "AAD, peel: \"All other medicines you take — or have recently taken. Be sure your dermatologist knows about antibiotics, acne medicines, and medicines that you buy without a prescription, such as aspirin.\" AAD, laser: \"Give your dermatologist a list of the medications and supplements you take.\"",
      uncertainty: "Both pages are written for patients of dermatologists. The lesson extends the habit of telling to any appointment; that extension is the writer's and is in approve. Pages show no date.",
      status: "verified" },
    { id: "12-1.c10",
      text: "Medicines head the Academy's own list of what to tell a dermatologist before a peel [3].",
      kind: "research", source: AAD_PEEL_PREP, checked: TODAY,
      scope: "AAD, \"Information to tell your dermatologist before getting a chemical peel\": the first item is \"If you are taking or have ever taken isotretinoin, a medicine prescribed for severe acne.\" and the second \"All other medicines you take — or have recently taken.\"",
      uncertainty: "The list goes on to cold sores, skin that scars easily, herbs and vitamins, and earlier surgeries and cosmetic treatments. Lessons 10-3 and 13-1 carry that list; this lesson does not repeat it.",
      status: "verified" },
    { id: "12-1.c11",
      text: "Before a peel, the Academy says, some patients follow a skin care plan for 2 to 4 weeks, and the dermatologist says who needs one [4].",
      kind: "research", source: AAD_PEEL_FAQ, checked: TODAY,
      scope: "Peels performed by dermatologists. AAD: \"Before getting a chemical peel, some patients need to follow a pre-peel skin care plan for 2 to 4 weeks. This plan can improve results and reduce potential side effects. Your dermatologist will tell you whether this is necessary.\"",
      uncertainty: "The page does not say what the plan contains. The lesson uses it only to show that preparation can mean doing something, not only stopping. Page shows no date.",
      status: "verified" },
    { id: "12-1.c12",
      text: "Before my stronger peel, clients with darker skin tones, or anyone prone to dark marks, typically need four to six weeks of preparation that I plan with them.",
      kind: "evelyn", source: PEEL_STRONG, checked: TODAY,
      scope: "Her Corrective Peel notes: \"Clients with Fitzpatrick skin types IV–VI, or anyone prone to hyperpigmentation, typically require **4–6 weeks of skin preparation** before more intensive chemical peels.\" and \"Preparation is customized based on skin type, pigmentation history, and peel strength\".",
      uncertainty: "A first-person paraphrase. \"Darker skin tones\" stands for her \"Fitzpatrick skin types IV–VI\" and \"dark marks\" for \"hyperpigmentation\": she should confirm both. What the preparation includes is in her notes and is left out on purpose.",
      status: "pending-evelyn" },
    { id: "12-1.c13",
      text: "So is dermaplaning, a blade drawn across the face to lift fine hair and dead surface cells.",
      kind: "evelyn", source: DERMAPLANING, checked: TODAY,
      scope: "A definition for students, from her notes on the service: \"a sterile blade glides over the face at an angle, lifting dead surface cells and the fine vellus hair.\"",
      uncertainty: "Her description of her own service. No dermatology reference on dermaplaning was found by the source desk (verified-facts-a.md, A11.8).",
      status: "verified" },
    { id: "12-1.c14",
      text: "Where written instructions disagree, the person treating you decides.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The course rule for this chapter, from the lesson plan's entry for 12-1: \"where written instructions disagree, the provider who is treating you decides.\"",
      uncertainty: "It does not reach a prescription (the prescriber decides; the step now ends \"It stops at a prescription\") or an urgent sign (lesson 12-3). Written for the course, not taken from her notes.",
      status: "pending-evelyn" },
    { id: "12-1.c15",
      text: "Shaving in the morning before a facial is fine, but not right before a peel or dermaplaning.",
      kind: "evelyn", source: VISITS, checked: TODAY,
      scope: "Her answer to \"Anything different for men?\" in visits.md, verbatim. About her own services.",
      uncertainty: "Used as an example of preparation that changes with the service inside one studio, not as advice for another provider's peel.",
      status: "verified" },
    { id: "12-1.c16",
      text: "Ask whoever prescribed it before you change how you use it.",
      was: "a prescription retinoid about a week",
      kind: "practice", source: HARD, checked: TODAY,
      scope: "Any prescribed product. Her hard lines hand \"Prescription retinoids or antibiotics\" and \"Any other prescription\" to her personally; the contract allows no instruction to stop or change a prescription. Wording follows the source desk's proposal (verified-facts-b.md, pending list item 2).",
      uncertainty: "It replaces her own instruction to clients about a prescription retinoid before a facial. She and a clinician should both read it.",
      status: "pending-evelyn" },
    { id: "12-1.c17",
      text: "To my own clients: \"Tell me first about any medications, skin issues or pregnancy.\"",
      kind: "evelyn", source: CQ_BEFORE, checked: TODAY,
      scope: "The last sentence of her answer to \"It's my first Brazilian. Any tips?\", verbatim.",
      uncertainty: "Said about a first Brazilian wax. Her peel and microchanneling notes say \"tell me first\" about longer lists. The lesson applies it to any appointment with her.",
      status: "verified" },
    { id: "12-1.c18",
      text: "In my own notes, shaving the morning of a facial is fine and shaving right before dermaplaning isn't.",
      kind: "evelyn", source: VISITS, checked: TODAY,
      scope: "A paraphrase of the same sentence in visits.md, used in feedback.",
      uncertainty: "Her services only. A first-person paraphrase, so it waits for her; the verbatim sentence is the pull quote (c15).",
      status: "pending-evelyn" },
    { id: "12-1.c19",
      text: "If the two answers can't be made to fit, the appointment is the thing that moves.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A new first-person line for her to approve: when a provider's preparation and a prescriber's instruction conflict, the booking is rescheduled and the prescription is left alone.",
      uncertainty: "Not in her notes. Her own answer to clients pauses a prescription retinoid for about a week; this line goes the other way and needs her decision.",
      status: "pending-evelyn" },
    { id: "12-1.c20",
      text: "If nobody has answered by the day itself, say so when you arrive, before anything touches your skin.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A new instruction for a student whose provider never replied.",
      uncertainty: "Nothing in knowledge/ covers it. Closest is her answer on switching treatments: \"just tell me when you arrive or message me beforehand so I can plan\" (knowledge/client-questions/cq-booking.md).",
      status: "pending-evelyn" },
    { id: "12-1.c21",
      text: "A peel added to a facial is a second service.",
      kind: "script", source: DERMAPLANING, checked: TODAY,
      scope: "The lesson's working rule for add-ons. Her notes treat an add-on as a service with its own conditions: dermaplaning is filed as \"Dermaplaning (as an add-on)\" with its own list of who has to wait, and her shaving line changes with a peel or dermaplaning (knowledge/visits.md).",
      uncertainty: "The sentence is the writer's. Whether another provider prepares a client differently for an add-on is that provider's to say, which is why the step ends in a question.",
      status: "pending-evelyn" },
    { id: "12-1.c22",
      text: "The line is mine. I gave it to clients asking one question: \"Do I need to stop my products before my facial?\"",
      kind: "evelyn", source: CQ_BEFORE, checked: TODAY,
      scope: "The question is the first sentence of the heading in cq-before.md, word for word; her answer under it is quoted in c1. The same framing is repeated in the other two feedback lines for this item (\"It is my answer to clients asking about a facial with me\", \"It happens to be mine, about a facial with me\").",
      uncertainty: "The first-person framing is the writer's. It tells the student that a line on the old course's list was her answer about one service; she should see herself described that way before it runs.",
      status: "pending-evelyn" },
    { id: "12-1.c23",
      text: "The last two are mine, for services I perform, shown as evidence.",
      kind: "evelyn", source: PEEL_STRONG, checked: TODAY,
      scope: "Facials and peels are on her menu: knowledge/treatments/facials.md, light-peel.md, medium-peel.md and the files under knowledge/treatments/explained/. The sentence is the lesson's disclosure that two of the four numbers in the table come from someone who offers the service.",
      uncertainty: "A first-person sentence she did not write. Nothing in the lesson gives a price or invites a booking.",
      status: "pending-evelyn" },
  ],

  approve: [
    "Before you count backward from Thursday, sort six instructions by who they were written for.",
    "The line is mine. I gave it to clients asking one question: \"Do I need to stop my products before my facial?\" Before the stronger of my two peels, the same products get a week.",
    "Nobody grows their eyebrows out for a facial, so I think you know this one belongs to waxing [1].",
    "Yes. It is my answer to clients asking about a facial with me.",
    "It happens to be mine, about a facial with me.",
    "Yes, and you didn't need me for it: a hair length can only be about removing hair, and this one is for waxing [1].",
    "and my own line to clients is",
    "Turning up in three places still isn't the same as written for your appointment. Tell them about the sunburn and let them decide.",
    "and every treatment in my own notes. I would file it under any appointment.",
    "and for every treatment in my own notes.",
    "I would still carry it to any appointment. It asks you to say something, not to stop something.",
    "Look for your service's name on whatever you find.",
    "This line asks you to say something, not to stop something. That is why it travels and the others don't.",
    "Take the names off and the first three lines look like one rule, copied carelessly. They are three rules: for a facial, a wax and a laser.",
    "Me, to my clients",
    "Each number answers a different question, and none was written about your Thursday. The last two are mine, for services I perform, shown as evidence.",
    "Before my stronger peel, clients with darker skin tones, or anyone prone to dark marks, typically need four to six weeks of preparation that I plan with them.",
    "A copied list knows none of that about you.",
    "A peel added to a facial is a second service. So is dermaplaning, a blade drawn across the face to lift fine hair and dead surface cells.",
    "Where written instructions disagree, the person treating you decides. That holds against this course and my numbers above. It stops at a prescription.",
    "If nobody has answered by the day itself, say so when you arrive, before anything touches your skin.",
    "I'm booked Thursday at 2:00 for the facial with the peel add-on. Is there a preparation sheet for that exact service? I use a retinol serum most nights. What should I do differently, and what do you need to know first?",
    "Even in one treatment room the answer changes with the service: the razor line above is from mine.",
    "Anything prescribed. Tell the person treating you that you use it, and ask whoever prescribed it before you change how you use it. A studio's sheet can't make that decision. Neither can this course.",
    "A medicine, a skin condition, pregnancy or breastfeeding: say so before you book. To my own clients:",
    "Some answers will have to come from your doctor.",
    "In my own notes, shaving the morning of a facial is fine and shaving right before dermaplaning isn't.",
    "They chose the tool and the products, so the answer is theirs to give.",
    "Whether a prescribed medicine pauses, and for how long, is the prescriber's decision.",
    "Saying nothing is the part I'd change.",
    "If the two answers can't be made to fit, the appointment is the thing that moves.",
    "I'm booked for a facial with a peel add-on. Here is everything I use at home. What should I do differently before the day, and what do you need to know first?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "desk",
      shot: "The confirmation that says nothing. Top-down on a desk by a window, daylight from one side. A phone lies face up with a mock confirmation on screen: an invented studio name, Thursday 2:00, \"Facial with peel add-on\". One finger scrolls to the end of the message and back. Must stay visible: the service line and the add-on line, sharp enough to read.",
      length: "0:15",
      teaches: "A confirmation can name the service and say nothing about preparing for it.",
      needs: ["A phone showing a mock confirmation with an invented studio name, marked as a prop", "Evelyn's consent to film her hands"] },
    { setup: "desk",
      shot: "Three slips, turned over. Same top-down frame. Three paper slips lie in a row, each printed with one number: \"3 to 5 days\", \"two to five days\", \"2 to 4 weeks\". One hand turns each slip over in turn, pausing on each back: \"a facial\", \"waxing the face\", \"laser for a scar\", with the source named in small type. Even light, no shadow of the hand across the print. Must stay visible: all three slips for the whole shot.",
      length: "0:35",
      teaches: "The numbers differ because the services do.",
      needs: ["Three printed slips set from the table in this lesson, each with its source named on the back", "Her approval of her own two numbers being shown"] },
    { setup: "desk",
      shot: "Naming the add-on. Close, top-down on a printed mock booking. A pencil underlines the first line (the facial), then the smaller line beneath it (the add-on), then writes a 1 and a 2 in the margin. The pencil lifts and the frame holds for three seconds.",
      length: "0:20",
      teaches: "An add-on is a second service, and its preparation may be different.",
      needs: "A printed mock booking with an invented studio name and no price" },
    { setup: "counter",
      shot: "Asking in writing. Top-down on the counter, window light. The printed mock booking lies on the left and a retinol-style prop bottle with a fictional label stands beside it. On the right a phone shows a mock message being typed: the service and its add-on by name, then the serum, then the question. The thumb stops, and the frame holds on the finished message. Must stay visible: the booking and the message together, both sharp.",
      length: "0:30",
      teaches: "The question goes in writing, and it names the service, the add-on and what you use.",
      needs: ["A phone with a mock message thread and an invented studio name", "A prop bottle with a fictional label", "The printed mock booking"] },
  ],

  changed: "The old card printed one pause list for \"your facial, peel or wax\" and quizzed its number; the list was Evelyn's answer about a facial with her, stretched over every service, and its second half told students to pause a prescription. The new lesson is an exercise: the student sorts six unsigned instructions by who they were written for, sees one product given four different lead times by named sources, and finishes with their own booking read line by line and a question ready to send. Her instruction about prescription retinoids is not repeated; the lesson says to tell the provider and ask the prescriber.",
};
