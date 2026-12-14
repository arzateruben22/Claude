// Skin School, lesson 11-1. An exercise: one invented note sorted into what happened and what was guessed, then three
// lines of the student's own for whoever examines them.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// This lesson sits on a hard line (knowledge/hard-lines.md: "Eczema, rosacea, psoriasis or another condition", "A
// reaction, rash, burning or swelling"). It names no condition for the student, gives no trigger list and no product
// advice. Conditions are mentioned only to say whose they are to name. Evelyn's one quotation is verbatim from
// knowledge/routine.md and is framed as her rule for her own clients about products she chose for them.
// The woman, her note and the friend in the check are invented and say so where they appear.
//
// Saved work lives under these block ids: one-note, three-lines, check.

const AAD_RED = "https://www.aad.org/public/everyday-care/skin-care-secrets/face/facial-redness";
const AAD_ROSACEA = "https://www.aad.org/public/diseases/rosacea/what-is/overview";
const AAD_PREPARE = "https://www.aad.org/public/fad/digital-health/telemedicine/prepare-appointment";
const AAD_CD = "https://www.aad.org/public/diseases/eczema/types/contact-dermatitis/treatment";
const FDA_ALLERGENS = "https://www.fda.gov/cosmetics/cosmetic-ingredients/allergens-cosmetics";
const AAD_HIVES = "https://www.aad.org/public/diseases/a-z/hives-overview";
const FDA_COMPLAINT = "https://www.fda.gov/cosmetics/cosmetics-compliance-enforcement/how-report-cosmetic-product-related-complaint";
const ROUTINE = "knowledge/routine.md";
const HARD = "knowledge/hard-lines.md";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const TODAY = "2026-12-14";

export default {
  id: "11-1",
  title: "Everything burns: three lines a doctor can use",
  format: "exercise",
  minutes: 11,
  skill: "Turn a confusing skin history into three plain observations you can hand to a clinician.",
  dek: "\"Sensitive\" is a summary, and nobody can examine a summary. Sort one invented note into what happened and what was guessed, then write three lines about your own skin.",
  lede: "The appointment is Thursday at 9:40. The night before, a woman opens the notes on her phone and types what she plans to say: <em>My skin is so sensitive. Everything burns. I think it's rosacea, or maybe it's the fragrance.</em> She has had two years to think about it, and she means every word. She and her note are invented. Sort it before I say what I would change.",

  body: [
    {
      type: "sort",
      id: "one-note",
      title: "One note, three piles",
      fiction: "A fictional note, written for this exercise.",
      intro: "Six things she might say on Thursday.",
      bins: [
        { id: "happened", name: "What happened", hint: "Seen, felt or done, with a place or a time." },
        { id: "guess", name: "A guess", hint: "It may be right. Nobody has checked." },
        { id: "summary", name: "A summary", hint: "One word standing in for the whole story." },
      ],
      items: [
        { x: "My skin is so sensitive. Everything burns.",
          ok: ["summary"],
          fb: {
            happened: "It feels like the most basic fact she has, and burning is something she feels. But try to picture it: which products, where on her face, for how long? If you can't, the observations are still inside it, waiting to be taken out.",
            guess: "Close. It isn't quite a guess at a cause. It is a name for the pattern. What the two have in common is that neither says what took place on her skin.",
            summary: "Yes. It is true to two years of her life, and it holds no place, no date and no product, so there is nothing in it for anyone to check. It makes a fair title for the note. It can't be the contents.",
          } },
        { x: "My moisturizer and my sunscreen sting on both cheeks for about five minutes. My cleanser doesn't.",
          ok: ["happened"],
          fb: {
            happened: "Yes. Which products, where, how long, and one that doesn't. Someone who has never met her could say this back to her.",
            guess: "Look for the cause in it and you won't find one. She doesn't say why they sting, only that they do, where, and for how long. That restraint is what makes the line useful.",
            summary: "It is short, which can make it look like one. It does the opposite job: it is one of the details that \"everything burns\" was hiding.",
          } },
        { x: "I think it's rosacea.",
          ok: ["guess"],
          fb: {
            happened: "She has certainly seen something. \"Rosacea\" is the conclusion she drew from it. What did she see that made her think so? That is the sentence to write down.",
            guess: "Yes, and it may be a good one. It is also a diagnosis, which is a doctor's to make. The American Academy of Dermatology says people mistake rosacea for acne, sunburn or a skin reaction, and that it can look like other conditions too [2]. She can still say it on Thursday. Last, and as a question.",
            summary: "It works like one: a single word standing in for two years. I'd still call it a guess, because it names a condition, and it takes someone examining her to confirm it or replace it.",
          } },
        { x: "It's probably the fragrance.",
          ok: ["guess"],
          fb: {
            happened: "She hasn't watched fragrance do anything. She has felt her skin sting and picked a likely cause. The sting is what happened. The fragrance is the theory.",
            guess: "Yes. A reasonable suspect, too: the FDA counts fragrances among the common allergens in cosmetics [5]. Dermatologists also say that when a product is behind a rash, it can be difficult to know which ingredient is responsible [4]. A suspect goes in the note as a suspect.",
            summary: "It's shorter than a summary and more specific: it points at one cause. That is what makes it a guess. It could be right, and nobody has tested it.",
          } },
        { x: "A dermatologist told me I had eczema when I was fourteen.",
          ok: ["happened"],
          fb: {
            happened: "Yes. This is history, and history is fact: who said it, and when. \"Previous skin problems\" is on the dermatologists' own list of what to have ready [3]. Compare it with \"my eczema is back,\" which is today's guess wearing an old diagnosis.",
            guess: "It would be a guess if she were saying it about this week. She isn't. She is reporting what a doctor told her years ago, and that belongs in the note as it stands.",
            summary: "The word \"eczema\" does sound like one. Here it comes with a source and a date, which makes it a record. It stays in the note.",
          } },
        { x: "I switched to a fragrance-free cleanser three weeks ago. Nothing changed.",
          ok: ["happened"],
          fb: {
            happened: "Yes: something she did, with a date, and what followed. Things that made no difference belong in the note. They save the next person from suggesting them. It settles less than she hopes, though. \"Fragrance-free,\" like \"hypoallergenic\" and \"for sensitive skin,\" has no federal standard or definition in the United States, the FDA says [5]. And she changed one product out of three.",
            guess: "The guess sits behind it: she switched because she suspected fragrance. The sentence itself only reports what she did and what followed, so it can go in as written.",
            summary: "It has a date, a product and a result. That is three more details than a summary carries.",
          } },
      ],
    },

    { type: "p",
      x: "Nothing in her note is false. Most of it is conclusion, and a conclusion gives the person examining her nothing to check. The American Academy of Dermatology lists ten reasons a face turns red and says that, with so many, \"it's essential to get the right diagnosis\" [1]. I'm an esthetician. Naming a skin condition is not my work, and guessing at one from a description helps nobody. Your part is saying what happened, so that whoever examines you can use it." },

    {
      type: "table",
      cap: "Her note, turned around. Still invented.",
      head: ["As she told it", "As it happened"],
      rows: [
        ["Everything burns.", "Moisturizer and sunscreen sting on both cheeks, about five minutes. Cleanser doesn't."],
        ["I've always been sensitive.", "The stinging began last October. The same moisturizer felt fine all summer."],
        ["It's the fragrance.", "Changed to a fragrance-free cleanser three weeks ago. No difference."],
      ],
    },

    {
      type: "steps",
      title: "The three lines",
      items: [
        { h: "What, and where.", x: "The plainest word you have: stings, itches, flakes, bumps. Then the place: both cheeks, one eyelid. If color is part of it, write the color you see. The Academy shows one condition that often looks red on lighter skin and may look brown or violet on darker skin [2]." },
        { h: "Since when.", x: "When it began, how long a bout lasts, whether it comes and goes. A rough month beats \"always.\"" },
        { h: "What was there.", x: "What was on your skin, what you changed, what happened next. Include what made no difference." },
      ],
      note: "Your guess goes underneath, as a question: \"Could this be rosacea?\"",
    },

    {
      type: "ref",
      title: "What to have ready",
      rows: [
        { k: "When it began", v: "Your second line [3]." },
        { k: "Medications", v: "Every one you take [3]." },
        { k: "Products", v: "All the skin, hair and nail care products you use [4]." },
        { k: "History", v: "Previous skin problems, and your allergies [3]." },
        { k: "Questions", v: "Written down [3]." },
      ],
      note: "From the Academy's checklist for a video visit and its page on tracing a rash. Your <a href=\"skin-school/shelf/\">Shelf Edit</a> holds most of the product list.",
    },

    {
      type: "mistake",
      what: "Walking in with the verdict: \"I have rosacea.\" \"I'm allergic to fragrance.\" \"My barrier is damaged.\"",
      why: "You have lived with it for months, and a word finally fit. Handing it over feels like saving everyone time.",
      fix: "Keep the word and move it. Three lines first, then the word, with a question mark. Right or wrong, the lines are what someone can check it against.",
    },

    {
      type: "try",
      id: "three-lines",
      title: "Your three lines",
      x: "Your own skin: something long-running, or the last time a product stung. If your skin is quiet, write her three lines without looking back.",
      fields: [
        { id: "what", label: "What I see or feel, and where", kind: "area" },
        { id: "when", label: "Since when, and how it comes and goes", kind: "text" },
        { id: "around", label: "What was on my skin, what I changed, and what happened", kind: "area" },
        { id: "guess", label: "My guess, as a question", kind: "text" },
        { id: "who", label: "Who I'm taking this to", kind: "text" },
      ],
      done: "a stranger could read the first three boxes and find no cause, no condition and no \"always\" in them.",
    },

    { type: "quote",
      x: "If your skin has eczema, dermatitis, psoriasis or any unusual reaction or flare-up, stop your actives immediately and message me.",
      from: "to her own clients, about the products she chose for them",
      src: ROUTINE },

    { type: "p",
      x: "My rule works without anyone, me included, deciding which of those it is. <em>Actives</em> is my word for treatment products, such as exfoliating acids and retinoids. Anything a doctor prescribed is a separate question: call whoever prescribed it, or a pharmacist, the same day." },

    {
      type: "callout",
      kind: "doctor",
      h: "What doesn't wait for a note",
      items: [
        "Swelling on your face, inside your mouth or in your throat, trouble breathing or swallowing, feeling faint, chest pain or a racing heart: call 911 or go to the nearest emergency room [5][6]. Write nothing down first.",
        "A rash, burning or swelling after a cosmetic: the FDA's first step is to stop using the product and contact your health care provider [7]. If it was prescribed, call the prescriber.",
        "Redness on your face lasting more than 2 weeks: the Academy says to make an appointment with a dermatologist [1]. That is when to book, not how long to wait.",
      ],
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "An invented friend sees her doctor on Thursday. Her draft: \"My eczema is back. It's the new detergent.\" Which rewrite do you send her?",
          opts: [
            { x: "\"My eczema is flaring from the detergent. Can I have my old cream?\"",
              fb: "It is polite and quick, and Thursday may even end that way. But it hands over a condition, a cause and a treatment, and leaves out everything she saw. If any of the three is off, there is nothing underneath to catch it. Which cream, if any, is the doctor's decision." },
            { x: "\"Itchy, dry patches inside both elbows since the 3rd. I changed detergent on the 1st. A doctor called it eczema when I was a child. Could it be that again?\"", ok: true,
              fb: "Yes. What and where, since when, what changed, and the old diagnosis given as history, with its source. Her guess is still there. It comes last, and it ends in a question mark." },
            { x: "\"I don't know what it is. The doctor can work it out.\"",
              fb: "Modest, and half right: the naming is the doctor's. The dates, the places and the detergent are hers, and nobody else can supply them. The Academy tells patients to list when their symptoms began before the appointment [3]." },
          ],
        },
        {
          ask: "Invented: a new face cream Saturday morning, itchy bumps along your jaw by Sunday evening, a new shampoo since Thursday. Which line goes in your notes?",
          opts: [
            { x: "\"The new cream gave me a rash.\"",
              fb: "The timing points that way, and you may be right. The shampoo that was new on Thursday ran down the same jaw, though. Written like this, the note has closed the case before anyone has looked." },
            { x: "\"Sat a.m.: new face cream, first use. Sun p.m.: itchy bumps along the jaw, both sides. Also new: shampoo, Thursday.\"", ok: true,
              fb: "Yes. Dates, places, and everything new, including the thing you don't suspect. And don't wait on the note to act. For a reaction to a cosmetic, the FDA's first step is to stop using the product and contact your health care provider [7]." },
            { x: "Nothing. I can't prove what caused it.",
              fb: "You can't, and you don't have to. A note doesn't need a cause. It needs the dates and the places, and only you have those." },
          ],
        },
      ],
    },
  ],

  takeaway: [
    "\"Sensitive\" is a summary and \"it's the fragrance\" is a guess. Keep both. Neither is an observation.",
    "Three lines: what and where, since when, what was on your skin and what you changed.",
    "Your guess goes last, as a question. Swelling of the face or throat, or trouble breathing: 911.",
  ],

  ask: {
    evelyn: "Here are my three lines and my routine. I have an appointment with a doctor on this date. Is there anything you would set aside in the meantime?",
    clinician: "Here is what I see and where, since when, and what I have changed. Here is everything I use. Could this be the condition I'm guessing at, and what would you want me to stop, keep or bring next time? Swelling on the face, in the mouth or in the throat, or trouble breathing, is an emergency: call 911.",
  },

  sources: [
    { n: 1, title: "10 reasons your face is red", publisher: "American Academy of Dermatology", url: AAD_RED },
    { n: 2, title: "Rosacea: Overview", publisher: "American Academy of Dermatology", url: AAD_ROSACEA },
    { n: 3, title: "Telemedicine: How to prepare for your appointment", publisher: "American Academy of Dermatology", url: AAD_PREPARE },
    { n: 4, title: "Eczema types: Contact dermatitis diagnosis and treatment", publisher: "American Academy of Dermatology", url: AAD_CD },
    { n: 5, title: "Allergens in Cosmetics", publisher: "U.S. Food and Drug Administration", url: FDA_ALLERGENS },
    { n: 6, title: "Hives: FAQs", publisher: "American Academy of Dermatology", url: AAD_HIVES },
    { n: 7, title: "How to Report a Cosmetic Product Related Complaint", publisher: "U.S. Food and Drug Administration", url: FDA_COMPLAINT },
  ],

  // Every address below was opened with curl on 2026-12-14 and the quoted words were read on the page. Source 3 is not in
  // verified-facts-b.md, and neither is the sentence about product lists from source 4; the writer opened both for this
  // lesson. The rest are also recorded there (B20, B23, B28).
  claims: [
    { id: "11-1.c1",
      text: "The American Academy of Dermatology lists ten reasons a face turns red and says that, with so many, \"it's essential to get the right diagnosis\" [1].",
      was: "Rosacea flares with heat, sun, alcohol, spicy food and stress.",
      kind: "research", source: AAD_RED, checked: TODAY,
      scope: "AAD, \"10 reasons your face is red\", under \"When to see a board-certified dermatologist\": \"Because many conditions can cause your face to turn red, it’s essential to get the right diagnosis.\" The ten include seborrheic dermatitis, rosacea, skin irritation or allergic reaction, a reaction to a medication, atopic dermatitis, psoriasis, shingles and lupus (verified-facts-b B20.1).",
      uncertainty: "The page shows no date. The lesson names none of the ten for the student. The old trigger list matched the AAD's own (B20.3) but was advice on a diagnosed condition, so it was cut, not corrected.",
      status: "verified" },
    { id: "11-1.c2",
      text: "Redness on your face lasting more than 2 weeks: the Academy says to make an appointment with a dermatologist [1].",
      was: "Lasting redness: see a dermatologist.",
      kind: "research", source: AAD_RED, checked: TODAY,
      scope: "Same page: \"If the redness on your face lasts more than 2 weeks, make an appointment to see a dermatologist.\"",
      uncertainty: "The 2 weeks is the AAD's marker for booking an appointment about redness. It is not a waiting period, and the callout says so. The page shows no date.",
      status: "verified" },
    { id: "11-1.c3",
      text: "The American Academy of Dermatology says people mistake rosacea for acne, sunburn or a skin reaction, and that it can look like other conditions too [2].",
      kind: "research", source: AAD_ROSACEA, checked: TODAY,
      scope: "AAD, \"Rosacea: Overview\" (last updated 4/3/24). Heading: \"People mistake rosacea for acne, sunburn, or a skin reaction\". Text: \"It can also look like another skin condition, including eczema or seborrheic dermatitis.\" and \"To find out what’s causing your skin condition, the American Academy of Dermatology recommends that you see a board-certified dermatologist.\"",
      uncertainty: "Said to explain why the guess is a doctor's to confirm. The same page asks readers whether products sting and adds \"you might have rosacea\"; the lesson does not repeat that prompt, because it reads as self-diagnosis.",
      status: "verified" },
    { id: "11-1.c4",
      text: "The Academy shows one condition that often looks red on lighter skin and may look brown or violet on darker skin [2].",
      kind: "research", source: AAD_ROSACEA, checked: TODAY,
      scope: "Same page, picture caption: \"People with lighter skin tones often develop redness (left), and people with darker skin tones may see a brown or violet color (right) on their face.\"",
      uncertainty: "The AAD says this of rosacea, which the running text does not name. The lesson keeps the caption's \"often\" and \"may\" and uses it only as the reason to write down the color actually seen, for any concern; that wider use is the writer's.",
      status: "verified" },
    { id: "11-1.c5",
      text: "\"Previous skin problems\" is on the dermatologists' own list of what to have ready [3].",
      kind: "research", source: AAD_PREPARE, checked: TODAY,
      scope: "AAD, \"How to prepare for a telemedicine appointment\" (last updated 8/18/23): \"Before your appointment, make a list of the following: Medications you take; Major illnesses or surgeries you have had; Previous skin problems; When your current symptoms began; Your allergies; Illnesses that your family members have had, such as cancer, heart disease, or diabetes\". Also: \"Write down all your questions. Doing this helps you remember everything you plan to talk to your dermatologist about and make the most of your appointment.\"",
      uncertainty: "The AAD wrote the list for video and telephone visits, \"especially\" with a dermatologist the patient has not seen before. The lesson uses it for any appointment and says in the card's note where it comes from. Two of the AAD's six items (major illnesses or surgeries, family illnesses) are left off the card to keep it to skin; a reviewer may want them back.",
      status: "verified" },
    { id: "11-1.c6",
      text: "All the skin, hair and nail care products you use [4].",
      kind: "research", source: AAD_CD, checked: TODAY,
      scope: "AAD, \"Eczema types: Contact dermatitis diagnosis and treatment\" (last updated 12/14/20): \"When talking with your dermatologist be sure to mention: All the skin, hair, and nail care products you use; Whether you apply skin, hair, or nail care products to someone you care for, such as a child or an elderly parent; When the rash appears\".",
      uncertainty: "Written about a rash a dermatologist suspects is contact dermatitis. The lesson asks for the product list for any skin appointment.",
      status: "verified" },
    { id: "11-1.c7",
      text: "Dermatologists also say that when a product is behind a rash, it can be difficult to know which ingredient is responsible [4].",
      was: "Fragrance-free, short ingredient lists, and patch test everything.",
      kind: "research", source: AAD_CD, checked: TODAY,
      scope: "Same page: \"If an ingredient in your skin care products is causing your rash, it can be difficult to know which ingredient is responsible. Your dermatologist may have you stop using certain products for a while to see if the rash clears.\"",
      uncertainty: "The old line's \"short ingredient lists\" has no source and \"patch test\" is the name of a medical test (verified-facts-b B28.9); both were cut. The AAD's advice to choose fragrance-free for dry or sensitive skin (B20.7) is not repeated, because choosing products for reacting skin is individual advice.",
      status: "verified" },
    { id: "11-1.c8",
      text: "A reasonable suspect, too: the FDA counts fragrances among the common allergens in cosmetics [5].",
      kind: "regulation", source: FDA_ALLERGENS, checked: TODAY,
      scope: "FDA, \"Allergens in Cosmetics\" (content current as of 10/09/2026): \"Common allergens fall into the five classes as detailed below: natural rubber, fragrances, preservatives, dyes, and metals.\"",
      uncertainty: "Common among allergens is not the same as likely for one person. Most people use fragranced products without a reaction (verified-facts-b B20.7).",
      status: "verified" },
    { id: "11-1.c9",
      text: "\"Fragrance-free,\" like \"hypoallergenic\" and \"for sensitive skin,\" has no federal standard or definition in the United States, the FDA says [5].",
      was: "Reactive skin needs fewer products, not better ones.",
      kind: "regulation", source: FDA_ALLERGENS, checked: TODAY,
      scope: "Same page: \"It isn’t enough to check for terms like “hypoallergenic”, “fragrance-free” or “for sensitive skin,” as there is no federal standard or definition that governs the use of these terms in the U.S.\"",
      uncertainty: "US labels only. The sentence sits in the feedback to one sort item, where it explains why switching to a fragrance-free cleanser tests the fragrance guess loosely; it is not in the running text. The FDA's separate page on hypoallergenic cosmetics says the term \"means whatever a particular company wants it to mean\". No source opened defines \"sensitive skin\" itself (B20.9), and the lesson does not try to. The old aphorism had no source and was cut.",
      status: "verified" },
    { id: "11-1.c10",
      text: "If your skin has eczema, dermatitis, psoriasis or any unusual reaction or flare-up, stop your actives immediately and message me.",
      was: "Two weeks of cleanser, moisturizer and sunscreen only.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "Her answer to \"When should a client stop a product and message you?\" in knowledge/routine.md, second sentence, verbatim. Her clients, her products.",
      uncertainty: "She names conditions in it; the lesson quotes her and adds that it names nothing for the student. Her notes elsewhere tell her to \"list examples of active ingredients for them so they are aware of what to stop\" (knowledge/concerns/breakouts-and-acne.md) and no such list exists yet. The old two-week instruction has no source and was cut.",
      status: "verified" },
    { id: "11-1.c11",
      text: "<em>Actives</em> is my word for treatment products, such as exfoliating acids and retinoids.",
      kind: "script", source: ROUTINE, checked: TODAY,
      scope: "A definition written for students. Built from how she uses the word in knowledge/routine.md (\"your treatment product (your active or acne med)\"; \"Not on the same night: a retinoid with an acid; two exfoliants; benzoyl peroxide with retinol\").",
      uncertainty: "She has not defined the word or listed her actives anywhere in knowledge/. In routine.md \"acne med\" sits beside \"active\", so the lesson leaves benzoyl peroxide out of the examples; she should say whether it belongs. Lessons 6-1 and 7-3 define the word the same way (\"my word for treatment products\"); 6-1 adds \"an acne medication\" to its examples, so her answer settles all three.",
      status: "pending-evelyn" },
    { id: "11-1.c12",
      text: "I'm an esthetician. Naming a skin condition is not my work, and guessing at one from a description helps nobody.",
      kind: "script", source: HARD, checked: TODAY,
      scope: "A first-person line written for her. It follows her rule for the assistant, \"Never say what someone's skin condition is\", and her list of what is always handed to her (\"Eczema, rosacea, psoriasis or another condition\"; \"anything where someone asks what's wrong with their skin from a photo\").",
      uncertainty: "Her rules are written for her website's assistant, not as a statement about herself. Whether she would say this of her own work, in these words, is hers to decide.",
      status: "pending-evelyn" },
    { id: "11-1.c13",
      text: "Anything a doctor prescribed is a separate question: call whoever prescribed it, or a pharmacist, the same day.",
      kind: "practice", source: ACNE, checked: TODAY,
      scope: "The course's routing rule (contract, section 5) in her voice: no instruction to stop or to continue a prescription, only who to call and how soon. Her own words: \"that's when I bring in a dermatologist, and anything about medications is your doctor's\" (knowledge/concerns/breakouts-and-acne.md). Lesson 1-3 words the same route the same way (\"call whoever prescribed it the same day\").",
      uncertainty: "Her sentence is about acne clients. Her quoted rule says \"stop your actives immediately\"; whether she counts a prescribed product among a client's actives is not written down, and the lesson assumes she does not. An earlier draft said \"call that office before you stop it\", which follows an AAD line about stinging from a prescribed product (verified-facts-b B19.9) but reads as \"keep using it\" beside a rule about reactions; the lesson now says neither. \"Or a pharmacist\" and \"the same day\" are the course's and should be read by a clinician.",
      status: "pending-evelyn" },
    { id: "11-1.c14",
      text: "Swelling on your face, inside your mouth or in your throat, trouble breathing or swallowing, feeling faint, chest pain or a racing heart: call 911 or go to the nearest emergency room [5][6].",
      kind: "research", source: AAD_HIVES, checked: TODAY,
      scope: "AAD, \"Hives: FAQs\" (last updated 5/30/24): \"Sometimes, hives require immediate medical care. Go to urgent care or the nearest emergency room if you have any of the following: Swelling on your face, inside your mouth, or in your throat; Problems swallowing or breathing; Light-headed or faint feeling; Racing heart\". FDA, \"Allergens in Cosmetics\": \"Symptoms of anaphylaxis include a loss of consciousness, shortness of breath, trouble swallowing, lightheadedness, chest pain, a rapid, weak pulse, nausea, and vomiting. If anaphylaxis symptoms occur, call 911 and seek medical attention immediately.\"",
      uncertainty: "The AAD says \"urgent care or the nearest emergency room\"; the FDA says call 911. The lesson gives 911 first and leaves out \"urgent care\". Chest pain is from the FDA's list and a racing heart from the AAD's. The list is not complete and should be read by a clinician before a student sees it.",
      status: "verified" },
    { id: "11-1.c15",
      text: "A rash, burning or swelling after a cosmetic: the FDA's first step is to stop using the product and contact your health care provider [7].",
      kind: "regulation", source: FDA_COMPLAINT, checked: TODAY,
      scope: "FDA, \"How to Report a Cosmetic Product Related Complaint\" (content current as of 10/05/2026): \"In the case of a reaction or problem with a cosmetic product, the first step is to stop using the product and contact your healthcare provider.\"",
      uncertainty: "Cosmetics only. Nothing here licenses stopping a prescribed medicine, and the callout sends that question to the prescriber.",
      status: "verified" },
    { id: "11-1.c16",
      text: "The Academy tells patients to list when their symptoms began before the appointment [3].",
      kind: "research", source: AAD_PREPARE, checked: TODAY,
      scope: "Same page as c5: \"Before your appointment, make a list of the following\", which includes \"When your current symptoms began\".",
      uncertainty: "Written for telemedicine visits. The AAD's list asks for when symptoms began; the places and the detergent in the feedback are the lesson's own three lines, and the sentence no longer credits them to the AAD.",
      status: "verified" },
    { id: "11-1.c18",
      text: "Most of it is conclusion, and a conclusion gives the person examining her nothing to check.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The lesson's premise, in her voice (lesson plan, 11-1: \"observations, not causes\"). It is a point of logic about a note: a summary or a guess holds no place, date or product. The nearest sourced support is the AAD's statement that rosacea is mistaken for other things and that finding the cause means seeing a dermatologist (c3).",
      uncertainty: "No source says this in these words. An earlier draft said a conclusion is \"the one part a doctor has to set aside and work out again\", which describes how doctors work and had no source; it was brought down to what the note itself shows. A clinician should still confirm the premise. \"Things that made no difference belong in the note\" rests on the same reasoning.",
      status: "pending-evelyn" },
    { id: "11-1.c17",
      text: "Your guess goes underneath, as a question: \"Could this be rosacea?\"",
      was: "Azelaic acid and niacinamide calm it.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The lesson's method for a student who suspects a condition: observations first, the suspicion last and as a question.",
      uncertainty: "No source was opened for the method; it is the writer's. A clinician should say whether patients naming a suspected condition this way is welcome. The old sentence was a treatment claim on a hard-line topic (verified-facts-b B20.4) and was cut.",
      status: "pending-evelyn" },
  ],

  approve: [
    "Sort it before I say what I would change.",
    "She can still say it on Thursday. Last, and as a question.",
    "I'd still call it a guess, because it names a condition, and it takes someone examining her to confirm it or replace it.",
    "A suspect goes in the note as a suspect.",
    "Things that made no difference belong in the note. They save the next person from suggesting them.",
    "Nothing in her note is false. Most of it is conclusion, and a conclusion gives the person examining her nothing to check.",
    "I'm an esthetician. Naming a skin condition is not my work, and guessing at one from a description helps nobody.",
    "Your part is saying what happened, so that whoever examines you can use it.",
    "A rough month beats \"always.\"",
    "What was on your skin, what you changed, what happened next. Include what made no difference.",
    "Your guess goes underneath, as a question: \"Could this be rosacea?\"",
    "My rule works without anyone, me included, deciding which of those it is.",
    "<em>Actives</em> is my word for treatment products, such as exfoliating acids and retinoids.",
    "Anything a doctor prescribed is a separate question: call whoever prescribed it, or a pharmacist, the same day.",
    "It settles less than she hopes, though.",
    "Keep the word and move it. Three lines first, then the word, with a question mark. Right or wrong, the lines are what someone can check it against.",
    "Write nothing down first.",
    "That is when to book, not how long to wait.",
    "And don't wait on the note to act.",
    "Your own skin: something long-running, or the last time a product stung. If your skin is quiet, write her three lines without looking back.",
    "Here are my three lines and my routine. I have an appointment with a doctor on this date. Is there anything you would set aside in the meantime?",
    "Pickup question for Evelyn, not a line: your notes say to \"list examples of active ingredients\" for clients \"so they are aware of what to stop.\" Which ingredients are on that list?",
    "Pickup question for Evelyn, not a line: may this lesson send a student with a suspected condition straight to a doctor, past you? Your own rule has those questions come to you first.",
    "The emergency list in \"What doesn't wait for a note\" should be read by a clinician before any student sees it.",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "desk",
      shot: "The card. Top-down on one index card and a pen beside a window, daylight from the left, no lamp. A hand writes \"Everything burns,\" stops, draws a single line through it and writes underneath: \"Moisturizer + sunscreen sting, both cheeks, 5 min. Cleanser doesn't.\" The hand lifts away and the shot holds for four seconds. Must stay visible: the struck line and the new one, both readable.",
      length: "0:40",
      teaches: "A summary can be traded for the observation that was inside it, in one line of handwriting.",
      needs: ["Index cards and a dark pen", "Evelyn's consent to film her hands, or a stand-in's", "Her approval of the two sentences written on the card"] },
    { setup: "counter",
      shot: "Which products. Counter height, three-quarter angle, window light from one side. Three plain bottles stand in a row. One hand slides two of them a few inches to the left and leaves the third where it is. No faces and no skin in frame. Must stay visible: the gap between the two groups, and the made-up names on all three.",
      length: "0:20",
      teaches: "\"Everything\" was two products out of three, and saying which ones is the observation.",
      needs: "Three prop bottles with printed fictional labels (moisturizer, sunscreen, cleanser), marked as props, no real brand" },
    { setup: "desk",
      shot: "The guess goes last. Same card, now with three lines on it. The hand adds a fourth below a small gap: \"Could this be rosacea?\" and underlines only the question mark. Top-down, same light. Must stay visible: all four lines, with the question clearly set apart from the three above it.",
      length: "0:20",
      teaches: "A suspected condition is said after the observations, and as a question.",
      needs: "The card from the first shot, and her approval of the wording" },
  ],

  changed: "The old two-minute card listed rosacea triggers, said azelaic acid and niacinamide calm it and set two weeks of three products: advice and a treatment claim on a diagnosed condition, which Evelyn's own rules hand to her or to a doctor, with a clock no source gives. It is now an exercise in which the student sorts one invented note into what happened and what was guessed, then writes three lines of their own for a clinician; only the route for lasting redness survives, in the dermatologists' words. It is no longer in the free set.",
};
