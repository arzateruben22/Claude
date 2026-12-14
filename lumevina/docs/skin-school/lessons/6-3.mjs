// Skin School, lesson 6-3. An uncertainty case: a breakout nine days after a new product, and no verdict.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The serum, the dates, the comments and every answer in the sort are fictional and say so. Evelyn's four questions
// and her "reach out to me right away" are verbatim from knowledge/. Her own timing rule for clients ("the first 2 to 6
// weeks ... in the spots you usually break out", knowledge/concerns/purging-vs-breakout.md) is deliberately NOT taught:
// no reference supports a window or a place test (verified-facts-b.md, B17), and the contract allows no verdicts.
// That omission is the first question for her (see approve).
// A reaction is one of her hard lines. The lesson names nothing, and routes itching, burning, rash and swelling to a
// health professional, and the emergency signs to 911, ahead of any message to anyone.
// No weekly schedule is supplied: the student reads back two weeks and writes their own next seven days.
//
// Saved work lives under these block ids: day-nine, on-the-list, check, my-list, and the shelf block at stage "routine".

const PURGE = "knowledge/concerns/purging-vs-breakout.md";
const ROUTINE = "knowledge/routine.md";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const FACTS_B = "docs/skin-school/research/verified-facts-b.md";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";   // for lines that are new in this lesson (entry 6-3)
const FDA_LABEL = "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220736Orig1s000lbl.pdf";
const PM_YENTZER = "https://pubmed.ncbi.nlm.nih.gov/19746671/";
const PM_LEYDEN = "https://pubmed.ncbi.nlm.nih.gov/18792548/";
const AAD_MAKEUP = "https://www.aad.org/public/diseases/acne/causes/makeup";
const FDA_COMPLAINT = "https://www.fda.gov/cosmetics/cosmetics-compliance-enforcement/how-report-cosmetic-product-related-complaint";
const AAD_HIVES = "https://www.aad.org/public/diseases/a-z/hives-overview";
const FDA_ALLERGENS = "https://www.fda.gov/cosmetics/cosmetic-ingredients/allergens-cosmetics";
const TODAY = "2026-12-14";

export default {
  id: "6-3",
  title: "Nine days in, three new bumps",
  format: "case",
  minutes: 12,
  skill: "List what you would need to know before calling a breakout a purge, and name who can answer each part.",
  dek: "Nine days into a new serum your jaw breaks out, and a stranger says to push through. The calendar can't tell you what it is. Here is what could, and who to ask.",
  lede: "Tuesday morning, nine days after you opened a new serum. Three bumps along your jaw that weren't there last week. You post a photo, and within the hour a stranger has the answer: it's purging, the breakout a new product is said to cause on the way to clearer skin. It lasts six weeks, she says. Push through. A second stranger says it's a reaction and to throw the bottle out. The serum, the bumps and the strangers are invented. The disagreement is real, and a photo can't settle it.",

  body: [
    {
      type: "case",
      id: "day-nine",
      title: "Before anyone names it",
      fiction: "A fictional exercise. The serum, the dates and the comments are invented.",
      scene: "Day nine. Three new bumps on the jaw. One comment says <strong>push through</strong>, the other <strong>throw it out</strong>.",
      steps: [
        {
          ask: "What do you do tonight?",
          opts: [
            { x: "Keep using it. Six weeks isn't up.",
              fb: "You may turn out to be right. To clients on a routine I wrote for them, one of my tips reads, \"Never assume that an active breakout means your routine isn't working.\" Look at what decided it here, though: a number from a stranger. Six weeks isn't on your serum's label, and it isn't in the dermatology references checked for this lesson. If the number is all you have, you don't have a reason yet." },
            { x: "Stop the serum.",
              fb: "A fair call for a cosmetic you chose yourself. One thing to carry forward: stopping, by itself, doesn't tell you what the bumps were. What happens over the next weeks might, if you write it down. And if this were something prescribed, the call wouldn't be yours to make alone." },
            { x: "I can't tell yet.",
              fb: "That's my answer too, and it's where the work starts. What would you need to know, and who could tell you? The rest of this lesson is that list." },
            { x: "Send someone the photo.",
              fb: "Asking is right. Who you ask matters, and so does what you send. A photo alone, sent to strangers, gets you guesses. Sent to someone who knows your skin, with a few facts beside it, it becomes a message that can be answered." },
          ],
          then: "Here is what I ask my own clients before I say anything about a breakout.",
        },
      ],
      save: { prompt: "The last time your skin changed after something new, what did you decide it was, and on what evidence?" },
    },

    { type: "quote",
      x: "What did you start, and when? Where are the bumps: the places you usually break out, or somewhere new? Do they sting or itch? How long have they been there?",
      from: "on what she asks first",
      src: PURGE },

    {
      type: "table",
      cap: "No one answer settles it. What the references say, and where each stops. AAD is the American Academy of Dermatology.",
      head: ["Source", "What it says", "Where it stops"],
      rows: [
        ["One acne drug's label [1]", "Acne may look worse in the early weeks of use.", "No number of weeks. That drug only."],
        ["A review of trials [2]", "No trial data that retinoid acne drugs worsen acne at the start.", "Cosmetics weren't in it."],
        ["One trial analysis [3]", "More early flares with one prescription retinoid, in mild acne.", "Two weeks. One drug."],
        ["The AAD, on makeup [4]", "Breakouts from it can take a few days to six months to appear.", "Which product caused yours."],
      ],
    },

    { type: "p",
      x: "The word \"purging\" isn't on any FDA or AAD page checked for this course. The one printed warning found is on a non-prescription acne drug's label and says nothing about an acid, a vitamin C serum or a new moisturizer. The review's authors suggest an early flare may be acne's own rise and fall [2]. And a breakout that can arrive days or months after its cause is hard to date by counting backward." },

    { type: "p",
      x: "With my own clients I do work from a rough sense of timing. I know what they're using and I can see their skin. It doesn't hold up as a number for strangers, so I've left it out." },

    {
      type: "sort",
      id: "on-the-list",
      title: "Build the list",
      fiction: "The answers are invented, like the rest of the case.",
      intro: "Five things you might learn about day nine. Where does each go?",
      bins: [
        { id: "list", name: "On the list", hint: "Worth writing down for whoever you ask." },
        { id: "today", name: "Ask today", hint: "This goes to a professional now." },
        { id: "off", name: "Leave it off", hint: "Sounds like evidence and isn't." },
      ],
      items: [
        { x: "It began nine days after the new serum.",
          ok: ["list"],
          fb: {
            list: "Yes. It's the first thing I ask. It goes on the list as a date, not as a verdict: the AAD says breakouts caused by makeup, and by some skin care products, can take anywhere from a few days to six months to appear [4].",
            today: "A date alone doesn't send you to anyone today. What would is a change in what you see or feel: itching, stinging, swelling. Write the date down.",
            off: "I'd keep it. A date can't settle the cause, but whoever you ask will want it first.",
          } },
        { x: "The bumps are where you usually break out.",
          ok: ["list"],
          fb: {
            list: "Yes. It is one of my four questions, and someone who can see your skin will use it. No reference checked for this course turns place into a test you can run alone, so it stays a line on the list.",
            today: "A familiar place, alone, doesn't send you to anyone today. It goes on the list.",
            off: "I'd keep it. It's one of the four I ask. It can't decide the matter alone, which is different from being useless.",
          } },
        { x: "The same week: a new sunscreen, a work trip, one night asleep in makeup.",
          ok: ["list"],
          fb: {
            list: "Yes, and it's the line that humbles the calendar. Four things changed in nine days. The serum is one suspect among them.",
            today: "Nothing here needs anyone today. It needs writing down, because in a week you won't remember which day the sunscreen started.",
            off: "This is the line people leave off, because it spoils a tidy story. It is exactly what the person you ask will need.",
          } },
        { x: "A commenter says hers lasted six weeks, then cleared.",
          ok: ["off"],
          fb: {
            list: "It's tempting, because it is the only number anyone has offered you. But it describes her skin. If you tell a professional anything, tell them about yours.",
            today: "Nothing in a stranger's story needs acting on today.",
            off: "Yes. It's a true story about one face, and it comes with none of her answers to the four questions.",
          } },
        { x: "Since last night the bumps itch, and the skin around them stings.",
          ok: ["today"],
          fb: {
            list: "It belongs on the list, and it also moves the list to the front of the line. This one doesn't wait a week.",
            today: "Yes. Itching and stinging change the question from \"what kind of breakout\" to \"is my skin reacting.\" The FDA's first step for a reaction to a cosmetic is to stop using it and contact a health care provider [5]. To my own clients I say: \"If anything is burning, stinging or feels sensitive, reach out to me right away so we can make changes.\"",
            off: "Please don't leave this off. Of the five, it's the one that changes what you do tonight.",
          } },
      ],
    },

    {
      type: "mistake",
      what: "Letting the calendar give the verdict: \"It's inside six weeks, so it's purging.\" Or its twin: \"It's past six weeks, so it's a reaction.\"",
      why: "A number feels like knowledge, and it asks nothing of you but waiting.",
      fix: "Make the date one line on the list. If the label speaks about the first weeks, read that line, then the one that begins \"Stop use.\" Then take the list to someone who can see your skin.",
    },

    {
      type: "callout",
      kind: "doctor",
      h: "Not a breakout question",
      items: [
        "Swelling of the lips, tongue, face or throat, trouble breathing or swallowing, or feeling faint is an emergency: call 911 or go to the nearest emergency room [6][7]. Don't message anyone first.",
        "Itching, hives, a rash, burning or swelling: stop the product if it's a cosmetic, and contact a health professional [5].",
        "If it was prescribed, call the prescriber or pharmacist today. Changing it is their decision.",
      ],
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "Six weeks into a new moisturizer, small bumps appear on cheeks that rarely break out. A friend says a plain moisturizer can't cause purging, so it's a reaction.",
          opts: [
            { x: "She's right. It's a reaction.",
              fb: "She may be. Setting aside a cosmetic you suspect is your call to make. But her rule, that only treatment products cause purging, isn't in any reference checked for this course. You'd be acting on a verdict nobody has shown to be true." },
            { x: "She's wrong. It's purging.",
              fb: "That's the same move pointed the other way: a verdict from a rule of thumb. Six weeks doesn't rule a product in or out either. The AAD's figure for breakouts from a product runs from a few days to six months [4]." },
            { x: "Neither. I'd want to know more.", ok: true,
              fb: "Yes. What else changed in six weeks, whether they itch or sting, what the jar's maker says, and then someone who can look at your cheeks. That is a list. Her answer was a guess with a rule attached." },
          ],
        },
        {
          ask: "Two weeks into a non-prescription acne gel whose label says acne may look worse in the early weeks. Yours does. Since yesterday your skin also burns, and today it's worse. What now?",
          opts: [
            { x: "Keep going. The label said this would happen.",
              fb: "The label did warn that acne may look worse early on. Burning that is getting worse is a different line on the same label: under \"Stop use and ask a doctor if,\" it lists irritation that gets worse [1]. Two things are happening, and the label has an instruction for each." },
            { x: "Stop, and ask a doctor or pharmacist.", ok: true,
              fb: "Yes. \"Stop use and ask a doctor\" is the label's own line for irritation that gets worse [1]. Tell them both things, the breakout and the burning, and when each began." },
            { x: "Use half as much and see.",
              fb: "A sensible-sounding middle, and the label does say irritation may be reduced by using the product less often [1]. But yours is getting worse, and for that the same label says to stop and ask. How to adjust a drug from here is the doctor's or pharmacist's call." },
          ],
        },
      ],
    },

    {
      type: "try",
      id: "my-list",
      title: "Your list, and your week",
      x: "For a breakout you have now, or the last one you remember. If your skin is quiet, use day nine.",
      fields: [
        { id: "started", label: "What I started, and when", kind: "text" },
        { id: "also", label: "What else changed in those two weeks", kind: "area" },
        { id: "see", label: "What I see and feel, and where", kind: "area" },
        { id: "label", label: "What the label says about its first weeks", kind: "text" },
        { id: "who", label: "Who I'm asking", kind: "text" },
        { id: "week", label: "My next seven days: what changes, what stays", kind: "area" },
      ],
      done: "someone could read this and not need to ask what you started, or when.",
    },

    { type: "p",
      x: "A product's directions, and anyone who prescribes for you, outrank any schedule I could print, so I'm not printing one. While a question is open I'd start nothing new: everything you add this week is one more suspect next week." },

    {
      type: "shelf",
      stage: "routine",
      prompt: "Back to your shelf. If one product is your suspect, it can wait: mark it Waits, write your question, and name who can answer. If it was prescribed, leave its decision alone and take the question to whoever prescribed it.",
    },
  ],

  takeaway: [
    "A date can't tell a purge from a reaction. No reference checked for this course gives a window that does.",
    "The list: what you started and when, what else changed, where, any sting or itch, how long.",
    "Itching, burning, rash or swelling goes to a professional today. Trouble breathing or facial swelling: 911.",
  ],

  ask: {
    evelyn: "I started this product on this date and here is what else changed. The bumps are here, they do or don't sting or itch, and they've been there this long. What would you want to know next?",
    clinician: "I started this on this date and my skin has done this since. Should I keep using it, and what would make you want to see me?",
  },

  sources: [
    { n: 1, title: "Drug Facts labeling for adapalene 0.1% and benzoyl peroxide 2.5% gel, NDA 220736", publisher: "U.S. Food and Drug Administration", url: FDA_LABEL },
    { n: 2, title: "Do topical retinoids cause acne to \"flare\"? (abstract)", publisher: "Journal of Drugs in Dermatology, 2009, on PubMed", url: PM_YENTZER },
    { n: 3, title: "A novel gel formulation of clindamycin phosphate-tretinoin is not associated with acne flaring (abstract)", publisher: "Cutis, 2008, on PubMed", url: PM_LEYDEN },
    { n: 4, title: "I have acne! Is it okay to wear makeup?", publisher: "American Academy of Dermatology", url: AAD_MAKEUP },
    { n: 5, title: "How to Report a Cosmetic Product Related Complaint", publisher: "U.S. Food and Drug Administration", url: FDA_COMPLAINT },
    { n: 6, title: "Hives: FAQs", publisher: "American Academy of Dermatology", url: AAD_HIVES },
    { n: 7, title: "Allergens in Cosmetics", publisher: "U.S. Food and Drug Administration", url: FDA_ALLERGENS },
  ],

  // Source 1 was opened on 2026-12-14 for this lesson and its Drug Facts text read. Sources 2 and 3 were read the same day
  // as PubMed abstracts through NCBI E-utilities. Sources 4 to 7 are cited from docs/skin-school/research/verified-facts-b.md
  // (B17.8, B28.1, B23.5, B23.6), checked 2026-12-14. The checking desk opened all seven again the same day and read the cited words there.
  claims: [
    { id: "6-3.c1",
      text: "What did you start, and when? Where are the bumps: the places you usually break out, or somewhere new? Do they sting or itch? How long have they been there?",
      kind: "evelyn", source: PURGE, checked: TODAY,
      scope: "Her answer to \"What do you ask a client first?\" in purging-vs-breakout.md, verbatim.",
      uncertainty: "She asks these of her own clients, whose products she chose. What she does with each answer is not written down beyond her timing rule, which this lesson does not teach.",
      status: "verified" },
    { id: "6-3.c2",
      text: "Acne may look worse in the early weeks of use.",
      was: "Purging comes from actives, in your usual spots, and clears in four to six weeks.",
      kind: "regulation", source: FDA_LABEL, checked: TODAY,
      scope: "One non-prescription drug product, under \"When using this product\": \"during the early weeks of use, your acne may appear to worsen before it improves\". The 2017 label of adapalene 0.1% gel alone carries the same line (verified-facts-b.md B17.1).",
      uncertainty: "The label does not say how many weeks, how much worse or where. Its sentence ends with a parenthesis calling this \"normal\", a word this course does not use for a reaction; the lesson paraphrases. It says nothing about acids, vitamin C, cosmetic retinol or a moisturizer.",
      status: "verified" },
    { id: "6-3.c3",
      text: "No trial data that retinoid acne drugs worsen acne at the start.",
      kind: "research", source: PM_YENTZER, checked: TODAY,
      scope: "Yentzer BA, McClain RW, Feldman SR. J Drugs Dermatol. 2009;8(9):799-801. Abstract: \"No primary data from clinical trials were identified to support the dogma of acne worsening secondary to topical retinoids. Available data point to topical retinoids improving acne, even during the first couple weeks of treatment.\"",
      uncertainty: "A literature review by three authors, abstract only. It covers topical drug retinoids in trials. A later summary of systematic reviews (PubMed 20738323, verified-facts-b.md B17.5) reached the same conclusion on severity and found irritation that typically settled by 8 to 12 weeks.",
      status: "verified" },
    { id: "6-3.c4",
      text: "More early flares with one prescription retinoid, in mild acne.",
      kind: "research", source: PM_LEYDEN, checked: TODAY,
      scope: "Leyden JJ, Wortzman M. Cutis. 2008;82(2):151-6. Abstract: \"Participants with mild acne at baseline treated with RA monotherapy had significantly higher rates of flaring compared with participants treated with vehicle gel\" and \"Participants with moderate to severe acne showed no signs of RA-induced flaring.\" RA is tretinoin gel 0.025%; flaring was a rise of 10% or 20% or more in inflamed lesions after two weeks.",
      uncertainty: "Abstract only, an analysis of three trials of a named prescription combination gel. Who paid for it is not stated in the abstract. A second analysis of adapalene trials found no flare (PubMed 22908733, verified-facts-b.md B17.6). The evidence is mixed and thin, and none of it measured cosmetics.",
      status: "verified" },
    { id: "6-3.c5",
      text: "Breakouts from it can take a few days to six months to appear.",
      was: "New spots, or no actives? A reaction. Judge any routine at 8 to 12 weeks.",
      kind: "research", source: AAD_MAKEUP, checked: TODAY,
      scope: "AAD, as recorded in verified-facts-b.md B17.8: \"Acne cosmetica can take time to appear. It can take anywhere from a few days to 6 months for blemishes to appear.\" The page is about makeup and, by its own extension, some hair and skin care products.",
      uncertainty: "Opened again by the checking desk on 2026-12-14. The page shows no date and gives no study for the range. It is about makeup and adds that \"some hair and skin care products can also cause it\"; the feedback says \"makeup, and some skin care products\".",
      status: "verified" },
    { id: "6-3.c6",
      text: "The word \"purging\" isn't on any FDA or AAD page checked for this course.",
      was: "Purging is common; don't stop.",
      kind: "research", source: FACTS_B, checked: TODAY,
      scope: "The research desk's search, B17: 108 saved AAD pages and its FDA pages and labels were searched for the word, and PubMed searches for it with \"acne\" returned nothing on the subject.",
      uncertainty: "A search of saved pages, not of the whole of either site. Her own notes use the word freely; so do many clinicians. The absence is of the word and of a tested definition, not proof that nothing of the kind happens.",
      status: "verified" },
    { id: "6-3.c7",
      text: "The one printed warning found is on a non-prescription acne drug's label and says nothing about an acid, a vitamin C serum or a new moisturizer.",
      kind: "regulation", source: FDA_LABEL, checked: TODAY,
      scope: "The labels in c2: two labels, one drug (adapalene). The benzoyl peroxide monograph's required warnings, read for lesson 6-2, contain no such line.",
      uncertainty: "Prescription labels were not read. The AAD says acne can worsen when a patient starts isotretinoin and \"other acne treatments\" and tells the patient to tell their dermatologist (verified-facts-b.md B17.3); that is care under a doctor and is not in the lesson.",
      status: "verified" },
    { id: "6-3.c8",
      text: "The review's authors suggest an early flare may be acne's own rise and fall [2].",
      kind: "research", source: PM_YENTZER, checked: TODAY,
      scope: "Same abstract: \"It is unlikely that acne worsens or \"flares\" due to the initiation of topical retinoids. Some acne patients may have worsening of acne during the first week or two as part of the natural disease process.\"",
      uncertainty: "The authors' interpretation, about drug retinoids, from 2009. The drug label in c2 was written later and still carries its warning.",
      status: "verified" },
    { id: "6-3.c9",
      text: "And a breakout that can arrive days or months after its cause is hard to date by counting backward.",
      was: "Purging only comes from actives, in your usual spots. This isn't it.",
      kind: "research", source: AAD_MAKEUP, checked: TODAY,
      scope: "The writer's reading of the AAD's range in c5. The AAD's own next sentence, per verified-facts-b.md B15.12: \"This delay can make it difficult to see a connection between acne and the makeup causing it.\"",
      uncertainty: "The AAD says \"difficult\", not impossible, and so does the lesson (\"hard to date\"). Stopping a suspected cosmetic and watching what follows is one way a cause is found, and that takes time and a record.",
      status: "verified" },
    { id: "6-3.c10",
      text: "With my own clients I do work from a rough sense of timing. I know what they're using and I can see their skin. It doesn't hold up as a number for strangers, so I've left it out.",
      kind: "script", source: PURGE, checked: TODAY,
      scope: "New in this lesson. Her notes give a window: \"Purging shows up in the first 2 to 6 weeks after starting an active, in the spots you usually break out, and clears fast\" and \"any purge that's still going after 6 to 8 weeks\". The lesson says she has one and does not print it.",
      uncertainty: "She has not agreed to leave her window out, and the reasons given in her voice are the writer's. No reference opened supports a window or a place test (verified-facts-b.md B17).",
      status: "pending-evelyn" },
    { id: "6-3.c11",
      text: "Six weeks isn't on your serum's label, and it isn't in the dermatology references checked for this lesson.",
      kind: "research", source: FACTS_B, checked: TODAY,
      scope: "B17: \"No source opened gives a purging timeline\", and the table of things not verified: \"A purging timeline\". The serum is invented.",
      uncertainty: "Her own notes do give figures (2 to 6 weeks, 6 to 8 weeks), and the old course said four to six. The sentence is true of the references and sits beside her notes uneasily: she should read it.",
      status: "verified" },
    { id: "6-3.c12",
      text: "No reference checked for this course turns place into a test you can run alone, so it stays a line on the list.",
      kind: "research", source: FACTS_B, checked: TODAY,
      scope: "B17, not verified: that purging stays \"in your usual spots\"; \"a new-place test for a reaction\".",
      uncertainty: "Place is one of her own four questions and part of her rule for clients. The lesson keeps the question and drops the test.",
      status: "verified" },
    { id: "6-3.c13",
      text: "The FDA's first step for a reaction to a cosmetic is to stop using it and contact a health care provider [5].",
      kind: "regulation", source: FDA_COMPLAINT, checked: TODAY,
      scope: "FDA, as recorded in verified-facts-b.md B28.1: \"In the case of a reaction or problem with a cosmetic product, the first step is to stop using the product and contact your healthcare provider.\" Page current as of 10/05/2026.",
      uncertainty: "Opened again by the checking desk on 2026-12-14. It applies to cosmetics. Nothing in it licenses stopping a prescribed medicine, which the callout sends to the prescriber.",
      status: "verified" },
    { id: "6-3.c14",
      text: "To my own clients I say: \"If anything is burning, stinging or feels sensitive, reach out to me right away so we can make changes.\"",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "\"When should a client stop a product and message you?\" in routine.md, the first sentence, verbatim.",
      uncertainty: "Said to her own clients. For a student she has never seen, the course sends the same signs to a health professional.",
      status: "verified" },
    { id: "6-3.c15",
      text: "Swelling of the lips, tongue, face or throat, trouble breathing or swallowing, or feeling faint is an emergency: call 911 or go to the nearest emergency room [6][7].",
      kind: "research", source: AAD_HIVES, checked: TODAY,
      scope: "AAD, per verified-facts-b.md B23.5: \"Go to urgent care or the nearest emergency room if you have any of the following: Swelling on your face, inside your mouth, or in your throat. Problems swallowing or breathing. Light-headed or faint feeling. Racing heart.\" FDA, per B23.6: \"If anaphylaxis symptoms occur, call 911 and seek medical attention immediately.\"",
      uncertainty: "Both pages were opened again by the checking desk on 2026-12-14. \"Lips\" and \"tongue\" follow the emergency line in the owner's approved skin guides; the AAD's words are face, mouth and throat. Not reviewed by a clinician for this course.",
      status: "verified" },
    { id: "6-3.c16",
      text: "If it was prescribed, call the prescriber or pharmacist today. Changing it is their decision.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course rule: no instruction to start, stop or change a prescription. Her hard lines hand every prescription and every reaction to her or a doctor.",
      uncertainty: "Written for the course. It should be read by a clinician before publication.",
      status: "pending-evelyn" },
    { id: "6-3.c17",
      text: "under \"Stop use and ask a doctor if,\" it lists irritation that gets worse [1].",
      kind: "regulation", source: FDA_LABEL, checked: TODAY,
      scope: "The same label: \"Stop use and ask a doctor if\" is followed by, among others, \"you have symptoms of an allergic reaction (such as itching, rash, hives, swelling of the lips, eyelids, and shortness of breath)\" and \"irritation gets worse\".",
      uncertainty: "One product's label. The gel in the question is invented and unnamed; a benzoyl peroxide product under the monograph says \"irritation becomes severe\".",
      status: "verified" },
    { id: "6-3.c18",
      text: "the label does say irritation may be reduced by using the product less often [1].",
      kind: "regulation", source: FDA_LABEL, checked: TODAY,
      scope: "The same label: \"if irritation occurs, it may be reduced: by using the product less frequently; by using a moisturizer; by using only one topical acne medication at a time\".",
      uncertainty: "Reported as what the label says, in feedback on a wrong answer. The lesson gives no instruction on how often to use any product.",
      status: "verified" },
    { id: "6-3.c19",
      text: "While a question is open I'd start nothing new: everything you add this week is one more suspect next week.",
      was: "The cycle: exfoliate, retinoid, then two recovery nights. Put this week's four-night cycle on your mirror.",
      kind: "practice", source: ACNE, checked: TODAY,
      scope: "New wording for her to approve. Her own tip is \"Do not introduce multiple new active ingredients at once without guidance.\" (breakouts-and-acne.md, section 9). The AAD says something close: \"Try 1 or 2 products, and give them time to work.\" (verified-facts-b.md B14.6).",
      uncertainty: "Reasoning, not a finding. The old four-night cycle has no source on any page the research desk opened and is gone; no schedule replaces it.",
      status: "pending-evelyn" },
    { id: "6-3.c20",
      text: "A product's directions, and anyone who prescribes for you, outrank any schedule I could print, so I'm not printing one.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course rule against universal schedules, in her voice.",
      uncertainty: "Written for the course, not taken from her notes.",
      status: "pending-evelyn" },
    { id: "6-3.c21",
      text: "But her rule, that only treatment products cause purging, isn't in any reference checked for this course.",
      kind: "research", source: FACTS_B, checked: TODAY,
      scope: "B17, not verified: that purging \"only comes from actives\". The friend in the question gives that rule and no other, so the feedback answers that rule.",
      uncertainty: "The friend's rule is close to Evelyn's own working rule for her clients (\"after starting an active\"). The lesson says no reference supports it; it does not say she is wrong to use it with people she can see.",
      status: "verified" },
    { id: "6-3.c22",
      text: "To clients on a routine I wrote for them, one of my tips reads, \"Never assume that an active breakout means your routine isn't working.\"",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her typed list, section 9, verbatim. Her next sentence: \"Acne treatment requires time, consistency, and periodic adjustments.\" The same section opens \"Follow the personalized morning and evening routine provided by your esthetician.\"",
      uncertainty: "A tip for clients on a routine she provides, about acne treatment. The feedback names that setting and does not offer the tip as a reason to keep using a product a student chose alone.",
      status: "verified" },
    { id: "6-3.c23",
      text: "Itching, hives, a rash, burning or swelling: stop the product if it's a cosmetic, and contact a health professional [5].",
      kind: "practice", source: FDA_COMPLAINT, checked: TODAY,
      scope: "The course's routing of a reaction to a cosmetic, built on the FDA's first step (c13). A reaction is one of her hard lines.",
      uncertainty: "An instruction in her voice that she has not seen. To her own clients she says to stop and message her; for a student she has never met the course names a health professional. Not reviewed by a clinician.",
      status: "pending-evelyn" },
  ],

  approve: [
    "That's my answer too, and it's where the work starts.",
    "To clients on a routine I wrote for them, one of my tips reads, \"Never assume that an active breakout means your routine isn't working.\"",
    "Six weeks isn't on your serum's label, and it isn't in the dermatology references checked for this lesson.",
    "A photo alone, sent to strangers, gets you guesses. Sent to someone who knows your skin, with a few facts beside it, it becomes a message that can be answered.",
    "Here is what I ask my own clients before I say anything about a breakout.",
    "No one answer settles it.",
    "And a breakout that can arrive days or months after its cause is hard to date by counting backward.",
    "With my own clients I do work from a rough sense of timing. I know what they're using and I can see their skin. It doesn't hold up as a number for strangers, so I've left it out.",
    "Yes. It's the first thing I ask.",
    "It is one of my four questions, and someone who can see your skin will use it.",
    "No reference checked for this course turns place into a test you can run alone, so it stays a line on the list.",
    "I'd keep it. It's one of the four I ask.",
    "To my own clients I say:",
    "Make the date one line on the list. If the label speaks about the first weeks, read that line, then the one that begins \"Stop use.\" Then take the list to someone who can see your skin.",
    "Itching, hives, a rash, burning or swelling: stop the product if it's a cosmetic, and contact a health professional [5].",
    "If it was prescribed, call the prescriber or pharmacist today. Changing it is their decision.",
    "Don't message anyone first.",
    "But her rule, that only treatment products cause purging, isn't in any reference checked for this course.",
    "A product's directions, and anyone who prescribes for you, outrank any schedule I could print, so I'm not printing one.",
    "While a question is open I'd start nothing new: everything you add this week is one more suspect next week.",
    "Back to your shelf. If one product is your suspect, it can wait: mark it Waits, write your question, and name who can answer. If it was prescribed, leave its decision alone and take the question to whoever prescribed it.",
    "I started this product on this date and here is what else changed. The bumps are here, they do or don't sting or itch, and they've been there this long. What would you want to know next?",
  ],

  // Proposals only. Nothing has been filmed. No shot shows skin, a breakout or a face: this lesson reads nothing from a picture.
  shoot: [
    { setup: "sink",
      shot: "Two strangers. Locked off at counter height beside a basin, morning window light. A phone lies face up showing a mock comment thread built for the shoot: two short comments, no names, no real platform's design. A plain prop serum bottle stands next to it with its cap off. One hand picks the bottle up, hesitates, and puts it back. Must stay visible: both comments and the bottle in one frame.",
      length: "0:15",
      teaches: "Two confident answers arrive before any evidence does.",
      needs: ["A prop bottle with a fictional label", "A mock comment thread with no real person, platform or brand", "Evelyn's consent to film her hands"] },
    { setup: "desk",
      shot: "Four changes, one date. Top-down on a paper month calendar, even daylight. A pencil writes four short notes on four days in the same fortnight: serum, new sunscreen, trip, slept in makeup. On the ninth day it draws a small circle and nothing else. The pencil then rests across the page. Must stay visible: all four notes and the circle.",
      length: "0:30",
      teaches: "Reading back a fortnight turns one suspect into four.",
      needs: ["A printed blank month", "A pencil"] },
    { setup: "desk",
      shot: "The list. Top-down on a sheet with six ruled lines headed in small capitals: started, what else changed, what I see and feel, the label says, who I'm asking, next seven days. A hand fills the first three in pencil and leaves the rest. No line anywhere on the sheet names what the breakout is. Must stay visible: the empty lines.",
      length: "0:35",
      teaches: "The list replaces the verdict, and it is ready to send.",
      needs: "A printed sheet set from the lesson's six fields" },
    { setup: "counter",
      shot: "Two lines on one label. Close insert, square to the lens, on the Drug Facts panel of a prop acne gel, side light with a white card opposite. A fingertip rests under the heading \"When using this product\", then moves down to rest under \"Stop use and ask a doctor if\". Hold each long enough to read the lines beneath it.",
      length: "0:30",
      teaches: "A drug label separates what it expects in the early weeks from what should make you stop and ask.",
      needs: ["A prop panel set from the FDA label's wording, with the parenthesis after the early-weeks line left off because this course does not use that word for a reaction", "A still of the panel for the page"] },
  ],

  changed: "The old card taught a four-night cycle and a way to tell purging from a reaction by place, by \"actives\" and by a four-to-six-week clock, and its quiz handed down a verdict; no reference supports any part of that. The new lesson is an uncertainty case built on Evelyn's four questions, quoted as hers, with what one drug label and three references do and do not say, a list the student writes, and their own plan for the week with no schedule supplied. Her own timing rule for clients is left out on purpose, and whether she accepts that is the first question for her.",
};
