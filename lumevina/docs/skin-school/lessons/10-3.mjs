// Skin School, lesson 10-3: a short reference. Three questions for anyone who offers a treatment, asked before booking.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// No statement is made about what any license allows, in California or anywhere: the facts desk could not open the
// state board's pages (verified-facts-b.md, B22.9). The lesson teaches the question and says where the answer lives.
// The AAD's questions are quoted as the dermatologists' association's, with its own first question shown.
// Evelyn offers peels and microchanneling; the lesson says so and tells the student to ask her the same three.
// Her words are from knowledge/treatments/explained/explain-corrective-peel.md. The studio and booking page are invented.
//
// Saved work lives under these block ids: first-question, my-three, check.
//
// Second reading, 2026-12-14 (checking desk; all five pages opened again with curl and set beside the text). Changed:
// the AAD's line on dark marks and light spots is from its page on acne in darker skin tones and now says so, where it
// read as part of the questions page; "the sting is over in minutes" had no source for any peel but hers; the first
// check question's feedback said the student had asked about a license when the question said "who performs"; her
// sentence on preparing skin before a stronger peel is a paraphrase, so it is pending-evelyn and now carries both
// halves of what she wrote and her "typically"; the AAD's tell-your-dermatologist list is reported as that; the card's
// first heading read as a challenge; "microchanneling" was used in the question for an esthetician and never explained.

const AAD_ASK = "https://www.aad.org/public/cosmetic/safety/ask-questions";
const FDA_PEEL = "https://www.fda.gov/drugs/drug-alerts-and-statements/fda-warns-against-purchasing-or-using-chemical-peel-skin-products-without-professional-supervision";
const AAD_PEEL_PREP = "https://www.aad.org/public/cosmetic/younger-looking/chemical-peels-preparation";
const AAD_LASER_SCAR = "https://www.aad.org/public/cosmetic/scars-stretch-marks/laser-treatment-scar";
const AAD_SKIN_TONE = "https://www.aad.org/public/diseases/acne/diy/skin-color";
const PEEL = "knowledge/treatments/explained/explain-corrective-peel.md";
const HARD = "knowledge/hard-lines.md";
const FACTS_B = "docs/skin-school/research/verified-facts-b.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";   // for lines that are new in this lesson (entry 10-3)
const TODAY = "2026-12-14";

export default {
  id: "10-3",
  title: "Three questions before you book anything",
  format: "reference",
  minutes: 6,
  skill: "Ask any provider three questions about qualifications, risks and recovery before you book a treatment.",
  dek: "A booking page is built to be quick. Three questions slow it down and show what it leaves out.",
  lede: "An invented studio's booking page offers a Level 2 Resurfacing Peel, a chemical peel: an acid solution that removes layers of skin. Nothing on it says who applies the peel, what could go wrong for skin like yours, or what the week after asks of you. Before the third tap, pick a question.",

  body: [
    {
      type: "case",
      id: "first-question",
      title: "Before the third tap",
      fiction: "An invented studio and an invented booking page.",
      scene: "<strong>Level 2 Resurfacing Peel.</strong> No downtime. Suitable for all skin types.",
      steps: [
        {
          ask: "What do you ask first?",
          opts: [
            { x: "How much is it?",
              fb: `A fair question, and the American Academy of Dermatology (AAD) has it on its own list: "What will my procedure cost?" [1] It comes last there. A price tells you what you will pay. It doesn't tell you who will be treating your face, or what they will do if it goes badly.` },
            { x: "Does it hurt?",
              fb: "Worth knowing, and anyone who does this work should be glad to tell you. But it is a question about the appointment itself. The three questions on the card below are about what can outlast it: who is doing this, what it risks for your skin, and what the days after will ask of you." },
            { x: "Who does it, and what is their license?",
              fb: `That is the first of the three. FDA's advice on chemical peels is to consider one only under the supervision of "a dermatologist or licensed and trained practitioner" [2]. Licensed and trained are both things you can ask about, and someone who is both will tell you without bristling.` },
            { x: "Nothing. It says suitable for all skin types.",
              fb: `The page says so, and saying so is the page's job. The American Academy of Dermatology (AAD) starts from the opposite end: "Everyone responds differently to cosmetic procedures" [1]. On its page about acne in darker skin tones, it says peels and lasers can leave permanent dark marks and light spots [5]. One question on its list is made for this sentence: how often do you treat skin like mine?` },
          ],
        },
      ],
      save: { prompt: "Name a treatment you're considering, or keep the invented peel." },
    },

    {
      type: "ref",
      title: "Three questions for any provider",
      rows: [
        { k: "1. Who is doing this?",
          v: `"What is your license, and does it cover this treatment?" Then two from the American Academy of Dermatology (AAD), the dermatologists' association: "What's your experience with this procedure?" and how often they treat "patients with my skin tone and type" [1].` },
        { k: "2. What could go wrong for me?",
          v: `"What are the risks for this procedure?" [1] "Do I have a higher risk for any complications?" [3]` },
        { k: "3. And afterward?",
          v: `"What is the typical recovery time for this procedure?" and how to prepare and care for your skin afterward [1].` },
      ],
      note: `The AAD's own first question about a provider is "Are you a board-certified doctor?" [1] I print no list of who may do what: ask whoever issued the license.`,
    },

    { type: "p",
      x: `A real answer is specific. My notes for my own stronger peel say "Plan a week" and "Not the week before an event." I offer peels myself, and other treatments, so ask me the same three.` },

    {
      type: "mistake",
      what: `Letting the menu answer the first question: "They offer it, so they must be allowed to."`,
      why: "A printed menu looks vetted, and asking feels rude.",
      fix: `Ask all three before you book. "We'll go over that on the day" doesn't answer a question asked before the day.`,
    },

    {
      type: "callout",
      kind: "doctor",
      h: "Say these first",
      x: "Before a peel, the AAD's list of what to tell a dermatologist includes every medicine you take, and whether you have ever taken isotretinoin (a medicine prescribed for severe acne), get cold sores or scar easily [3]. Prescriptions, pregnancy and breastfeeding are your doctor's questions, before you book.",
    },

    {
      type: "try",
      id: "my-three",
      title: "Write your three",
      x: "For the treatment you named.",
      fields: [
        { id: "license", label: "About their license and experience", kind: "text" },
        { id: "risk", label: "About risk, for my skin", kind: "text" },
        { id: "after", label: "About the days after", kind: "text" },
        { id: "tell", label: "What I'll tell them first", kind: "text" },
      ],
      done: "you could ask all three before giving a card number.",
    },

    {
      type: "check",
      id: "check",
      fiction: "Both scenes are invented.",
      items: [
        {
          ask: `You ask a spa which license its laser technician holds. The reply: "Our technicians are fully certified."`,
          opts: [
            { x: "Good enough. Certified is certified.",
              fb: "It has the sound of an answer. Certified by whom, and for what? You asked about a license, and the reply changed the noun. The question is still open." },
            { x: "Ask which license, and who issued it.", ok: true,
              fb: "Yes. You caught the change of noun and asked again, plainly. Then comes the AAD's follow-up: how often do you treat patients with my skin tone and type? [1] A number, even a rough one, is an answer." },
            { x: "Leave. They dodged.",
              fb: `You may end up there, and sometimes it is the right call: of laser treatment for scars, the AAD says that if someone promises to treat you before a consultation, "walk away" [4]. One vague line from a front desk isn't that yet. Ask once more. If the second answer is also about certificates, you have learned what you needed to.` },
          ],
        },
        {
          ask: `A friend with a deep skin tone is told a peel has "no risks and no downtime." What should she ask next?`,
          opts: [
            { x: "Nothing. That covers risk and recovery.",
              fb: `It covers them the way "suitable for all skin types" did. The AAD says every medical or surgical procedure has risks [1], and, on its page about acne in darker skin tones, that peels and lasers can leave permanent dark marks and light spots [5]. "No risks" is a refusal to answer question two.` },
            { x: "How often do you treat skin like mine?", ok: true,
              fb: `Yes. It is the AAD's own question [1], and for darker skin tones the AAD presses it: "Be sure to ask how many people with skin of color the doctor has treated" [5]. In my notes, clients with darker skin tones, or anyone prone to dark marks, typically need weeks of preparation before a stronger peel. A provider with a plan like that will describe it.` },
            { x: "What does it cost?",
              fb: "She will want to know, and it is on the AAD's list [1]. But she has just been told there are no risks, and the same page says every procedure has them. That gap comes before the price." },
          ],
        },
      ],
    },
  ],

  takeaway: [
    "Three questions: their license and experience, the risks for your skin, the days after.",
    "Ask before you book. A real answer is specific enough to check.",
    "Say what you use and take. A change to a prescription is your prescriber's call.",
  ],

  ask: {
    evelyn: "I'm thinking about booking a treatment with you. What does your license cover, what are the risks for my skin, and what should I plan for the days after?",
    clinician: "I use a prescription, or I'm pregnant or breastfeeding, and I'm considering a skin treatment. Is it all right for me, and should anything change first?",
  },

  sources: [
    { n: 1, title: "Best questions to ask when considering a cosmetic treatment", publisher: "American Academy of Dermatology", url: AAD_ASK },
    { n: 2, title: "FDA warns against purchasing or using chemical peel skin products without professional supervision", publisher: "U.S. Food and Drug Administration", url: FDA_PEEL },
    { n: 3, title: "Chemical peels: Preparation", publisher: "American Academy of Dermatology", url: AAD_PEEL_PREP },
    { n: 4, title: "10 things to know before having laser treatment for your scar", publisher: "American Academy of Dermatology", url: AAD_LASER_SCAR },
    { n: 5, title: "10 tips for clearing acne in darker skin tones", publisher: "American Academy of Dermatology", url: AAD_SKIN_TONE },
  ],

  // All five pages were opened with curl on 2026-12-14 and the quoted words read on the page. Her peel notes were read in full.
  claims: [
    { id: "10-3.c1",
      text: `"What's your experience with this procedure?" and how often they treat "patients with my skin tone and type" [1].`,
      was: "Who does which treatment, and what makes it work.",
      kind: "research", source: AAD_ASK, checked: TODAY,
      scope: "Two of the AAD's \"Questions to ask about the doctor performing your cosmetic procedure\": \"What's your experience with this procedure?\" and \"How often do you treat patients with my skin tone and type, and in my age range?\" The second is quoted in part.",
      uncertainty: "The AAD wrote them for a doctor. The lesson offers them for any provider, which is the course's extension, not the AAD's. Page last updated 8/28/25.",
      status: "verified" },
    { id: "10-3.c2",
      text: `"What is your license, and does it cover this treatment?"`,
      was: "An esthetician: facials, light peels, dermaplaning, LED, extractions. A nurse or doctor: microneedling, lasers, Botox, fillers. Ask who supervises.",
      kind: "script", source: FACTS_B, checked: TODAY,
      scope: "A question written for this course, following the facts desk's suggestion (B22.1, B22.9). It replaces the old card's list of who performs what.",
      uncertainty: "The old list asserted scope of practice with no source and contradicted Evelyn's own menu. No statement about what any license covers could be verified: the California board's site could not be opened. This sentence should be read by someone qualified before it is published.",
      status: "pending-evelyn" },
    { id: "10-3.c3",
      text: `"What are the risks for this procedure?" [1]`,
      kind: "research", source: AAD_ASK, checked: TODAY,
      scope: `The AAD's question, verbatim. The page adds: "Every medical or surgical procedure has risks."`,
      uncertainty: "The AAD does not list the risks of any one procedure on this page.",
      status: "verified" },
    { id: "10-3.c4",
      text: `"Do I have a higher risk for any complications?" [3]`,
      kind: "research", source: AAD_PEEL_PREP, checked: TODAY,
      scope: "One of nine questions the AAD lists to ask before a chemical peel, verbatim.",
      uncertainty: "Written for a peel performed by a dermatologist; used here for any treatment. The page shows no date.",
      status: "verified" },
    { id: "10-3.c5",
      text: `"What is the typical recovery time for this procedure?" and how to prepare and care for your skin afterward [1].`,
      was: "Most of the result comes from prep, aftercare and sunscreen.",
      kind: "research", source: AAD_ASK, checked: TODAY,
      scope: "Two of the AAD's \"Questions to ask your doctor about your cosmetic procedure\": \"What is the typical recovery time for this procedure?\" and \"How can I prepare for my procedure and care for my skin afterward?\" The second is paraphrased.",
      uncertainty: "The old sentence about where \"most of the result\" comes from has no source and was cut. Recovery differs by procedure and by provider; the course gives no recovery time of its own.",
      status: "verified" },
    { id: "10-3.c6",
      text: `The AAD's own first question about a provider is "Are you a board-certified doctor?" [1]`,
      was: "In California, who performs Botox and fillers? Licensed medical providers such as nurses, PAs or doctors.",
      kind: "research", source: AAD_ASK, checked: TODAY,
      scope: `The AAD: "Are you a board-certified doctor?", under "Questions to ask about the doctor performing your cosmetic procedure". The page also says "it is important to select a board-certified physician."`,
      uncertainty: "A professional association's position, reported as its position. It is not a statement of who may lawfully perform a treatment, which the old quiz asserted for California with no source.",
      status: "verified" },
    { id: "10-3.c7",
      text: "ask whoever issued the license.",
      kind: "practice", source: FACTS_B, checked: TODAY,
      scope: "Where the answer to the license question lives: with the body that issued the license. General knowledge about professional licensing.",
      uncertainty: "No source was opened for it. The facts desk tried the California Board of Barbering and Cosmetology's site once and was refused by the network (B22.9). Which body issues which license, and what each covers, differs by state and profession and is not stated here.",
      status: "pending-source" },
    { id: "10-3.c8",
      text: `FDA's advice on chemical peels is to consider one only under the supervision of "a dermatologist or licensed and trained practitioner" [2].`,
      kind: "regulation", source: FDA_PEEL, checked: TODAY,
      scope: `FDA, 7/30/2024: "consumers should only consider using chemical peel products under the supervision of a dermatologist or licensed and trained practitioner."`,
      uncertainty: "A warning about peel products sold for use without supervision. It does not say what training is required or which licenses qualify. Evelyn offers peels as a service.",
      status: "verified" },
    { id: "10-3.c9",
      text: `My notes for my own stronger peel say "Plan a week" and "Not the week before an event."`,
      kind: "evelyn", source: PEEL, checked: TODAY,
      scope: "Her notes on her Corrective Peel, under \"How they'll look after, and for how long\": \"Plan a week.\" and \"Not the week before an event.\"",
      uncertainty: "Her answers for one of her own services, shown as an example of a specific answer. Not a recovery time for any other peel or provider.",
      status: "verified" },
    { id: "10-3.c10",
      text: "In my notes, clients with darker skin tones, or anyone prone to dark marks, typically need weeks of preparation before a stronger peel.",
      kind: "evelyn", source: PEEL, checked: TODAY,
      scope: "A paraphrase, in first person, of her sentence: \"Clients with Fitzpatrick skin types IV–VI, or anyone prone to hyperpigmentation, typically require 4–6 weeks of skin preparation before more intensive chemical peels.\"",
      uncertainty: "Not her words, so it waits for her. \"Darker skin tones\" stands for her \"Fitzpatrick skin types IV–VI\" and \"dark marks\" for \"hyperpigmentation\", the same paraphrase lesson 12-1 uses: she should confirm both. Her figure (4 to 6 weeks) is left out here so that it is not read as a rule for other providers; 12-1 gives it as hers. Her notes also list what the preparation may include, which the lesson leaves out.",
      status: "pending-evelyn" },
    { id: "10-3.c11",
      text: "I offer peels myself, and other treatments, so ask me the same three.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A disclosure that she offers the services this lesson is about, and an invitation written for her.",
      uncertainty: "Her answer to the first question is written nowhere in knowledge/: the name of her license, who issued it and what she would say it covers are hers to supply. \"Other treatments\" stands for microchanneling and the rest of her menu, left unnamed because the lesson has no room to define them; for the same reason the question for an esthetician now says \"a treatment\".",
      status: "pending-evelyn" },
    { id: "10-3.c12",
      text: `Of laser treatment for scars, the AAD says that if someone promises to treat you before a consultation, "walk away" [4].`,
      kind: "research", source: AAD_LASER_SCAR, checked: TODAY,
      scope: `The AAD: "A medical consultation is crucial before any laser treatment. If someone promises to treat your scar before providing a medical consultation, walk away."`,
      uncertainty: "Said of laser treatment for scars by a dermatologist. The lesson names that scope and does not stretch it to other treatments. The page shows no date.",
      status: "verified" },
    { id: "10-3.c13",
      text: `"We'll go over that on the day" doesn't answer a question asked before the day.`,
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A new first-person line for her to approve.",
      uncertainty: "Her own practice is a consultation before treatment for new clients (knowledge/visits.md), but these are not her words.",
      status: "pending-evelyn" },
    { id: "10-3.c14",
      text: "Before a peel, the AAD's list of what to tell a dermatologist includes every medicine you take, and whether you have ever taken isotretinoin (a medicine prescribed for severe acne), get cold sores or scar easily [3].",
      kind: "research", source: AAD_PEEL_PREP, checked: TODAY,
      scope: `The AAD's list of what to tell the dermatologist before a peel: "If you are taking or have ever taken isotretinoin, a medicine prescribed for severe acne."; "If you frequently get cold sores or have had cold sores in the past."; "If your skin scars easily."; and all other medicines.`,
      uncertainty: "The AAD's heading is \"Information to tell your dermatologist before getting a chemical peel\"; the callout's own heading (\"Say these first\") carries it to whoever does the treatment, which is the course's extension. \"Get cold sores\" shortens the AAD's \"frequently get cold sores or have had cold sores in the past\". The AAD's list is longer (herbs, vitamins, earlier surgeries and cosmetic treatments). Each item is also one of Evelyn's hard lines: for her services it comes to her first, and the lesson gives no rule about any of them.",
      status: "verified" },
    { id: "10-3.c15",
      text: "Prescriptions, pregnancy and breastfeeding are your doctor's questions, before you book.",
      kind: "practice", source: HARD, checked: TODAY,
      scope: "Routing only. Her hard lines hand pregnancy, breastfeeding and every prescription to her or to a doctor.",
      uncertainty: "For her own clients her rule is \"tell me first\". The lesson gives no list of what is or is not suitable in pregnancy or breastfeeding.",
      status: "pending-evelyn" },
    { id: "10-3.c16",
      text: "On its page about acne in darker skin tones, it says peels and lasers can leave permanent dark marks and light spots [5].",
      kind: "research", source: AAD_SKIN_TONE, checked: TODAY,
      scope: `The AAD, on chemical peels, microdermabrasion and laser therapy used for acne (the lesson names two of the three): "If you have darkly pigmented skin, even the at-home versions of these acne treatments can cause side effects like permanent dark marks and light spots." and "Be sure to ask how many people with skin of color the doctor has treated."`,
      uncertainty: "From a page about acne treatments, and the lesson now says so where the sentence appears; that the same holds for a peel booked for another reason is the reader's inference, not the AAD's sentence. \"Can\", not \"will\". The AAD goes on to say such treatments belong with a dermatologist, which is its position. The page shows no date.",
      status: "verified" },
    { id: "10-3.c17",
      text: `The American Academy of Dermatology (AAD) starts from the opposite end: "Everyone responds differently to cosmetic procedures" [1].`,
      kind: "research", source: AAD_ASK, checked: TODAY,
      scope: "The AAD's sentence, verbatim, under its question about skin tone, type and age range.",
      uncertainty: "General. It says nothing about the invented peel.",
      status: "verified" },
    { id: "10-3.c18",
      text: `has it on its own list: "What will my procedure cost?" [1]`,
      kind: "research", source: AAD_ASK, checked: TODAY,
      scope: "The last of the AAD's questions about the procedure, verbatim.",
      uncertainty: "The lesson quotes no price of any service.",
      status: "verified" },
    { id: "10-3.c19",
      text: "a chemical peel: an acid solution that removes layers of skin",
      kind: "regulation", source: FDA_PEEL, checked: TODAY,
      scope: `A definition for students, built from FDA's description of chemical peel products: they "contain ingredients such as trichloroacetic acid (TCA), glycolic acid, salicylic acid and lactic acid" and "remove layers of skin to varying depths".`,
      uncertainty: "FDA is describing products sold as peels, in a warning; it is not a definition of every professional peel. How deep a peel goes depends on the product and how it is used, which the same page says. The lede carries no cite mark; the source is cited elsewhere in the lesson as [2].",
      status: "verified" },
    { id: "10-3.c20",
      text: "I print no list of who may do what:",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A new first-person line: the course's decision to state no scope of practice, said in her voice.",
      uncertainty: "She may want to say what her own license covers once she has supplied it (see the pickup question in approve). Where the answer lives is recorded separately under 10-3.c7 and has no source yet.",
      status: "pending-evelyn" },
    { id: "10-3.c21",
      text: "The AAD says every medical or surgical procedure has risks [1]",
      kind: "research", source: AAD_ASK, checked: TODAY,
      scope: `The AAD, under "What are the risks for this procedure?": "Every medical or surgical procedure has risks."`,
      uncertainty: "Said of procedures in general. The page does not list the risks of any one procedure, and the peel in the question is invented.",
      status: "verified" },
    { id: "10-3.c22",
      text: `"Be sure to ask how many people with skin of color the doctor has treated" [5].`,
      kind: "research", source: AAD_SKIN_TONE, checked: TODAY,
      scope: "The AAD's sentence, verbatim, from the same passage as 10-3.c16.",
      uncertainty: "Written about a doctor treating acne; the lesson offers the question for any provider, which is the course's extension. \"Skin of color\" is the AAD's phrase and appears only inside the quotation.",
      status: "verified" },
    { id: "10-3.c23",
      text: "You asked about a license, and the reply changed the noun.",
      kind: "practice", source: FACTS_B, checked: TODAY,
      scope: "The check treats a license and a certificate as two different things to ask about, and tells the student only to ask again: which license, and who issued it.",
      uncertainty: "General knowledge; no source was opened on what either word means for any treatment in any state (B22.9), and the lesson says nothing about which one a laser treatment requires.",
      status: "pending-source" },
  ],

  approve: [
    "Before the third tap, pick a question.",
    "Licensed and trained are both things you can ask about, and someone who is both will tell you without bristling.",
    "\"What is your license, and does it cover this treatment?\"",
    "I print no list of who may do what: ask whoever issued the license.",
    "A real answer is specific. My notes for my own stronger peel say",
    "I offer peels myself, and other treatments, so ask me the same three.",
    "Ask all three before you book. \"We'll go over that on the day\" doesn't answer a question asked before the day.",
    "Prescriptions, pregnancy and breastfeeding are your doctor's questions, before you book.",
    "You may end up there, and sometimes it is the right call",
    "In my notes, clients with darker skin tones, or anyone prone to dark marks, typically need weeks of preparation before a stronger peel. A provider with a plan like that will describe it.",
    "I'm thinking about booking a treatment with you. What does your license cover, what are the risks for my skin, and what should I plan for the days after?",
    "Pickup question for Evelyn, not a line: what is the exact name of her license, which board issued it, how can a student look it up, and how does she answer \"does it cover this treatment?\" for her peels and for microchanneling? The lesson invites students to ask her and cannot yet print her answer.",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "desk",
      shot: "The third tap. Over-the-shoulder on a phone held in one hand at a desk, window light from the side. The screen shows a mock booking page for an invented studio with three lines of copy and a Book now button. A thumb moves toward the button, stops above it, and the phone is laid face up on the desk beside a blank card. Must stay visible: the three lines of copy.",
      length: "0:20",
      teaches: "The moment to ask is before the booking is made, and the page has left three things out.",
      needs: ["A phone showing a mock booking page with an invented studio name", "A blank index card", "Evelyn's consent to film her hands"] },
    { setup: "desk",
      shot: "Three lines on a card. Top-down on the index card. A hand writes three short questions, one under another, numbered 1 to 3, then a fourth line under a rule: what I need to tell them. Even light, no shadow of the hand over the writing. Must stay visible: all four lines when the pen lifts.",
      length: "0:35",
      teaches: "The three questions fit on one card, with a line for what the student must say first.",
      needs: ["An index card and a pen", "Her approval of the wording written on the card"] },
    { setup: "treatment-room",
      shot: "Where a license hangs. Only if Evelyn agrees to show hers: a still, wide frame of the wall of the treatment room where it is displayed, in daylight, the document in frame. No client, no treatment in progress. Hold without movement.",
      length: "0:10",
      teaches: "A license is a document you can ask to see.",
      needs: ["Evelyn's decision on whether her license may be shown on camera, and with which details covered", "No client present"] },
  ],

  changed: "The old card sorted treatments by who may perform them, with a California quiz, and said most of a result comes from prep and aftercare; none of that could be sourced, and the scope list contradicted Evelyn's own menu. The new lesson is a short reference that teaches three questions (license and experience, risks for your skin, the days after), quotes the AAD's own list as the dermatologists' position, and makes no statement about what any license covers. A drawing of where each answer lives would have helped; the who-answers figure belongs to later lessons, so a reference card stands in.",
};
