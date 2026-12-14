// Skin School, lesson 9-1: describing a mark in words, and leaving its name to the person qualified to give it.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The old card sorted dark spots into three kinds and ended on a quiz whose answer was a condition ("most likely:
// Melasma"). Naming a mark is a diagnosis and sits on Evelyn's hard lines, so this lesson teaches the half a student
// can do: a dated, neutral description. The woman and the mark in the opening sort are invented and say so.
// Evelyn has not answered "What do you ask a client first?" for dark spots (knowledge/concerns/dark-spots.md), so the
// description card is built from AAD pages and is listed in `approve`. Her own words appear only as the quote block
// and inside quotation marks.
//
// Saved work lives under these block ids: seen-or-supposed, my-mark, check.

const DARK = "knowledge/concerns/dark-spots.md";
const HARD = "knowledge/hard-lines.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const AAD_ACNE_SIGNS = "https://www.aad.org/public/diseases/acne/really-acne/symptoms";
const AAD_MELASMA = "https://www.aad.org/public/diseases/a-z/melasma-overview";
const AAD_MELASMA_DX = "https://www.aad.org/public/diseases/a-z/melasma-treatment";
const AAD_AGE_SPOTS = "https://www.aad.org/public/cosmetic/age-spots-marks/get-rid-spots";
const AAD_ABCDE = "https://www.aad.org/public/diseases/skin-cancer/abcdes-melanoma";
const AAD_PICTURES = "https://www.aad.org/public/fad/digital-health/taking-pictures-skin";
const AAD_PREPARE = "https://www.aad.org/public/fad/digital-health/telemedicine/prepare-appointment";
const AAD_FADE = "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/fade-dark-spots";
const TODAY = "2026-12-14";

export default {
  id: "9-1",
  title: "Describe the mark, leave the name out",
  format: "exercise",
  minutes: 11,
  skill: "Write a neutral description of a mark on your skin that a professional can use, without naming it.",
  dek: "A name for a dark mark is a diagnosis, and a mirror can't give one. A description is yours to write: where it is, what it looks like, when it came, whether it's changing.",
  lede: "Go to the mirror nearest a window and pick one mark, on your face or the back of a hand. A freckle will do. So will the shadow a breakout left on your jaw. You likely have a name ready for it, borrowed from a search or a friend. Hold the name back for ten minutes. What I want first is harder and more useful: what is actually there. Someone else's mark first, then yours.",

  body: [
    {
      type: "sort",
      id: "seen-or-supposed",
      title: "Seen, or supposed?",
      fiction: "The woman and the mark are invented for this exercise.",
      intro: "One woman, one mark on her cheek, seven sentences. Sort each by its kind.",
      bins: [
        { id: "saw", name: "She observed it", hint: "Seen in a mirror, felt with a fingertip, or remembered with a date." },
        { id: "named", name: "She concluded it", hint: "A name, a cause or a forecast." },
      ],
      items: [
        { x: "\"It's on my left cheekbone, under the outer corner of my eye.\"",
          ok: ["saw"],
          fb: {
            saw: "Yes. Anyone standing beside her could check this sentence against her face. That is what makes it an observation.",
            named: "Look again: there is no name in it and no cause. It is a location, and a stranger could confirm it.",
          } },
        { x: "\"It's an age spot.\"",
          ok: ["named"],
          fb: {
            saw: "It feels like something she saw, because she has seen pictures that look like it. But the sentence says what the mark is, and the mirror didn't show her that. What did she see that made her think of the name?",
            named: "Yes. A name, and a name is a conclusion. The American Academy of Dermatology advises a skin exam before treating an age spot, because what looks like one could be skin cancer [4].",
          } },
        { x: "\"It's flat. With my eyes closed, my fingertip can't find it.\"",
          ok: ["saw"],
          fb: {
            saw: "Yes, and a good one. Touch is an observation too, and she has said how she checked.",
            named: "Nothing here is a guess. She touched it and reported what her finger found. Flat or raised is part of how dermatologists' own pages describe a mark [1].",
          } },
        { x: "\"It's hormonal.\"",
          ok: ["named"],
          fb: {
            saw: "A mirror can't show a hormone. This is a cause, and causes are concluded, not seen. If timing made her think it, the timing is the observation to write down.",
            named: "Yes. A cause, stated as a fact. It may be a fair hunch, and a hunch is worth keeping as a question for a doctor.",
          } },
        { x: "\"A pimple sat in that exact place in August.\"",
          ok: ["saw"],
          fb: {
            saw: "Yes. History counts as observation when it comes with a place and a date. Notice what she left out: that the pimple caused the mark. She has kept that step for someone else.",
            named: "It sits close to a cause, which is why it tempts. But she reports two facts in order, a pimple there and then a mark there. \"It's from that pimple\" would be the conclusion, and she stops short of it.",
          } },
        { x: "\"It's getting darker.\"",
          ok: ["saw", "named"],
          fb: {
            saw: "Fair. A change is worth reporting, and the next step is to say how she knows. \"Darker than in my July photos\" is an observation. \"Darker, I think\" is honest too, and tells the listener how much weight to give it.",
            named: "Also fair. Without a photo, \"darker\" compares today's mirror with a memory of August. She should report it anyway, with how sure she is. A change is a reason to have a mark looked at.",
          } },
        { x: "\"It's a scar, so nothing can be done.\"",
          ok: ["named"],
          fb: {
            saw: "She can see a mark. \"Scar\" is a name for it, and \"nothing can be done\" is a prediction. The flat spot a breakout can leave is often mistaken for a permanent scar [1], so the name matters, and it isn't hers to give.",
            named: "Yes, twice over: a name and a forecast. The flat spot a breakout can leave is often mistaken for a permanent scar [1]. Which this is, she can't tell from a mirror, and I can't tell from a sentence.",
          } },
      ],
    },

    { type: "p",
      x: "Each common name for a dark mark has a look-alike. The flat spot a breakout leaves is often mistaken for a permanent scar [1]. Melasma, a condition that causes darker patches, can be mistaken for another skin condition [2]. A dermatologist may check how deep its color runs with a special lamp, and sometimes takes a small skin sample to rule a look-alike out [3]. What looks like an age spot could be skin cancer [4]." },

    { type: "p",
      x: "If a specialist sometimes needs a lamp and a skin sample, a mirror and a search bar won't settle it. I don't name marks either. One of my own rules is never to say what someone's skin condition is, and melasma, in my notes, is something \"we manage together with a doctor.\" What both of us can use is a good description." },

    { type: "quote",
      x: "A dark patch that's new, growing, uneven or changing, or a spot that bleeds or itches, needs a doctor, not a product.",
      from: "on when a mark stops being a skin care question",
      src: DARK },

    {
      type: "callout",
      kind: "doctor",
      h: "Straight to a doctor",
      x: "The American Academy of Dermatology (AAD) keeps a list close to mine: make an appointment with a board-certified dermatologist for any new spot, a spot that looks different from your others, or one that is changing, itching or bleeding [5]. Book it now, before any serum. The description below goes with you. It doesn't replace the visit.",
    },

    {
      type: "ref",
      title: "A description a professional can use",
      rows: [
        { k: "Where", v: "Which side, against a landmark, and whether the other side matches." },
        { k: "Size", v: "Against an object: a pencil eraser, a coin, a ruler [6]." },
        { k: "Color", v: "The mark's, then the skin's beside it: \"gray-brown, much darker than my jaw.\"" },
        { k: "Surface", v: "Flat or raised, smooth or rough, checked with a fingertip." },
        { k: "Since when", v: "The month you noticed it, and what was there before: a breakout, a bite, a burn, a new product, or nothing you recall [8]." },
        { k: "Change", v: "Bigger, darker, a new shape, or steady. Add how you know." },
        { k: "Feel", v: "Itch, soreness, bleeding, or none." },
        { k: "Also bring", v: "What you've put on it, and the medicines you take [7]." },
      ],
      note: "The card has no line for a name.",
    },

    { type: "p",
      x: "Color takes the most care, because \"dark spot\" hides nearly all of it. Pink, red, purple, black or brown: the AAD lists all five for the spot a breakout leaves [1], and its page for darker skin tones adds that color lying deep is often slate blue to gray [8]. It measures a spot against its surroundings, \"a few shades darker than your natural skin color\" [8]. Do the same. \"Darker\" is half a comparison, so finish it: darker than what?" },

    {
      type: "mistake",
      what: "Handing over the name with the evidence taken out: \"I have melasma on both cheeks.\"",
      why: "A name feels like progress, and a search bar rewards one word. Read any list of symptoms and your own skin starts to match.",
      fix: "Put back what made you think of the name. \"Two patches, one on each cheekbone, gray-brown, edges blurry, first noticed in June, more obvious by August.\" Whoever examines you now has your evidence, and room to reach a different name.",
    },

    {
      type: "try",
      id: "my-mark",
      title: "Write one description",
      x: "Your own mark, by the window. Or any mark at all: a scar on a knee works. Leave blank what you can't tell.",
      fields: [
        { id: "where", label: "Where, against a landmark", kind: "text" },
        { id: "size", label: "Size, against an object", kind: "text" },
        { id: "color", label: "Its color, and the skin's beside it", kind: "text" },
        { id: "surface", label: "Surface", kind: "choice", opts: ["Flat", "Raised", "Can't tell"] },
        { id: "since", label: "First noticed, and what came before", kind: "text" },
        { id: "change", label: "Since then", kind: "choice", opts: ["Steady", "Changing", "Not sure"] },
        { id: "feel", label: "Itch, soreness or bleeding", kind: "text" },
        { id: "who", label: "Who I'll show it to", kind: "choice", opts: ["A doctor", "My esthetician", "Not sure yet"] },
        { id: "date", label: "Today's date", kind: "text" },
      ],
      done: "someone who has never seen you could find the mark from your words, and no line names it.",
    },

    { type: "p",
      x: "If the mark is new, or you chose Changing, or wrote anything under itch or bleeding, your description belongs in a doctor's office." },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "A friend writes: \"Matching brown patches on both cheeks, darker every summer. That's melasma, right?\"",
          opts: [
            { x: "Probably. It fits the description.",
              fb: "It may fit. The AAD describes melasma in much the same words, and on the same page says it can be mistaken for another skin condition [2]. \"Fits the description\" is where a diagnosis starts, for the person qualified to finish it." },
            { x: "I can't tell, and she can't. A dermatologist can.", ok: true,
              fb: "Yes. Her three observations are worth keeping exactly as written: both cheeks, brown, darker in summer. The name is the part to hand over. A dermatologist can tell her whether it is melasma or something else [2]." },
            { x: "No. Darker in summer means sun spots.",
              fb: "That swaps one name for another on the same three observations. Darker in summer suggests the sun plays a part, and on the AAD's pages that is true of more than one kind of mark [2][4]. It doesn't tell you which kind these are." },
          ],
        },
        {
          ask: "Which of these could go to a professional as it stands?",
          opts: [
            { x: "\"Post-acne hyperpigmentation on my chin, the stubborn kind.\"",
              fb: "It sounds the best informed, and that is the trap. The medical term is a diagnosis and \"stubborn\" is a verdict. Where exactly, how big, what color, since when? None of it is there." },
            { x: "\"Three flat marks on my chin, each smaller than a pencil eraser, purple-brown, where breakouts were in October. No change since.\"", ok: true,
              fb: "Yes. Place, count, size, color, surface, history and change, and not one name. Whoever reads it can start work." },
            { x: "\"Dark spots from picking. My own fault.\"",
              fb: "A cause and a verdict on yourself, and neither helps the person examining you. Keep what you saw: marks where breakouts were. If you picked at them, that is history, and it goes in plainly: \"I picked at two of them.\"" },
          ],
        },
        {
          ask: "On the back of your hand, a spot you've had for years has grown since spring. One edge is darker than the rest.",
          opts: [
            { x: "Write it down and compare again in a month.",
              fb: "Writing it down is right. The month is not. A spot that is changing is on the dermatologists' list for an appointment [5], and on mine. Watching longer adds nothing a doctor needs." },
            { x: "Book a dermatologist. Bring the description.", ok: true,
              fb: "Yes. It has changed in size and its color is uneven. Your description tells the doctor what changed and since when." },
            { x: "Try a brightening serum on it first.",
              fb: "For something called a dark spot it sounds like the obvious next step, and it is the one to skip. The AAD's advice is an exam before treating, because what looks like an age spot could be skin cancer [4]. A serum can't tell you which you have." },
          ],
        },
      ],
    },

    { type: "p",
      x: "Keep the description, with its date. <a href=\"skin-school/lesson/9-3/\">Lesson 9-3</a> adds a photograph." },
  ],

  takeaway: [
    "A name for a mark is a diagnosis. A description is yours to write.",
    "Give place, size, two colors, surface, history and change, and say how you know.",
    "New, changing, itching or bleeding: a doctor first, not a product.",
  ],

  ask: {
    evelyn: "Here is my description of a mark that isn't new and hasn't changed, with the date. Is it something you work on, or should a doctor see it first?",
    clinician: "I've written down where this mark is, its size and color, when I first noticed it and whether it has changed. What is it, and does it need treatment? A spot that is new, changing, itching or bleeding should be seen promptly: don't wait on a class or a message.",
  },

  sources: [
    { n: 1, title: "Acne: Signs and symptoms", publisher: "American Academy of Dermatology", url: AAD_ACNE_SIGNS },
    { n: 2, title: "Melasma: Overview", publisher: "American Academy of Dermatology", url: AAD_MELASMA },
    { n: 3, title: "Melasma: Diagnosis and treatment", publisher: "American Academy of Dermatology", url: AAD_MELASMA_DX },
    { n: 4, title: "What can get rid of age spots?", publisher: "American Academy of Dermatology", url: AAD_AGE_SPOTS },
    { n: 5, title: "What to look for: ABCDEs of melanoma", publisher: "American Academy of Dermatology", url: AAD_ABCDE },
    { n: 6, title: "How to take pictures of your skin for your dermatologist", publisher: "American Academy of Dermatology", url: AAD_PICTURES },
    { n: 7, title: "Telemedicine: How to prepare for your appointment", publisher: "American Academy of Dermatology", url: AAD_PREPARE },
    { n: 8, title: "How to fade dark spots in darker skin tones", publisher: "American Academy of Dermatology", url: AAD_FADE },
  ],

  // Sources 1 to 4 and 8 are in research/verified-facts-b.md (B14.8, B18.1 to B18.4) and were opened again with curl on
  // 2026-12-14. Sources 5, 6 and 7 are not in the research files: they were found in the AAD's own page list and opened
  // with curl on 2026-12-14, and the supporting sentence is quoted in each row's scope.
  claims: [
    { id: "9-1.c1",
      text: "The flat spot a breakout leaves is often mistaken for a permanent scar [1].",
      was: "Post-breakout marks last longer in deeper skin tones; red marks are vessels and fade.",
      kind: "research", source: AAD_ACNE_SIGNS, checked: TODAY,
      scope: "Spots after acne, as the AAD describes them for the public: \"This completely flat spot can be pink, red, purple, black, or brown, and it's often mistaken for a permanent acne scar.\"",
      uncertainty: "A description, not a test: the AAD's overview page adds that it can be hard to tell what kind of breakout you have. The page goes on to say such spots \"will eventually clear on their own\"; the lesson does not repeat that promise. \"Red marks are vessels\" in the old card has no source and was cut. The page shows no date.",
      status: "verified" },
    { id: "9-1.c2",
      text: "Melasma, a condition that causes darker patches, can be mistaken for another skin condition [2].",
      was: "Melasma: matching patches, set off by sun, heat, light and hormones.",
      kind: "research", source: AAD_MELASMA, checked: TODAY,
      scope: "AAD: \"Melasma is a skin condition that causes patches and spots, usually on the face, which are darker than your natural skin tone. While common, melasma can be mistaken for another skin condition.\"",
      uncertainty: "The lesson names the condition only to say that naming it is a dermatologist's job. Heat as a trigger (old card) is on none of the AAD's melasma pages and was cut; triggers are not taught here at all. Page last updated 2/15/22.",
      status: "verified" },
    { id: "9-1.c3",
      text: "A dermatologist may check how deep its color runs with a special lamp, and sometimes takes a small skin sample to rule a look-alike out [3].",
      kind: "research", source: AAD_MELASMA_DX, checked: TODAY,
      scope: "How the AAD says dermatologists diagnose melasma: \"your dermatologist may use a specialized device like a Wood's lamp or dermatoscope. Placed on (or near) your skin, these devices help your dermatologist see how deeply the darker pigment reaches into the layers of your skin.\" And: \"Sometimes melasma can look like another skin condition. To rule this out, your dermatologist may perform a skin biopsy, which involves removing a small bit of skin.\"",
      uncertainty: "\"May\" and \"sometimes\" are the AAD's. Many diagnoses are made by looking. Page last updated 2/15/22.",
      status: "verified" },
    { id: "9-1.c4",
      text: "What looks like an age spot could be skin cancer [4].",
      was: "Sun spots come from years of UV, on the cheeks, forehead and hands.",
      kind: "research", source: AAD_AGE_SPOTS, checked: TODAY,
      scope: "Adults with spots on sun-exposed skin. AAD: \"What looks like an age spot could be skin cancer, so you should see a board-certified dermatologist for a skin exam before treating age spots.\"",
      uncertainty: "\"Could be\": the page does not say how often. The AAD is the dermatologists' association and its advice sends readers to its members. Page last updated 9/28/21.",
      status: "verified" },
    { id: "9-1.c5",
      text: "I don't name marks either. One of my own rules is never to say what someone's skin condition is, and melasma, in my notes, is something \"we manage together with a doctor.\"",
      was: "Three kinds of dark spots, three different plans.",
      kind: "evelyn", source: HARD, checked: TODAY,
      scope: "hard-lines.md: \"Never say what someone's skin condition is\". dark-spots.md: \"Large symmetrical patches on the cheeks or upper lip can be melasma, which we manage together with a doctor.\"",
      uncertainty: "The first is written as a rule for her website assistant; putting it in her first person, and \"I don't name marks either\", are the writer's step: her own melasma sentence does name a condition from a description (\"can be melasma\") in its first half, which the lesson does not repeat. Six words of the second half are quoted as they stand; an earlier draft said she works on it \"only\" with a doctor, which she did not write. Whether the course should say she manages melasma at all is her decision. All of it is in the approve list.",
      status: "pending-evelyn" },
    { id: "9-1.c6",
      text: "A dark patch that's new, growing, uneven or changing, or a spot that bleeds or itches, needs a doctor, not a product.",
      kind: "evelyn", source: DARK, checked: TODAY,
      scope: "Her answer to \"When must this come to you, or to a doctor?\" in her dark spots notes, first sentence, verbatim.",
      uncertainty: "Her words. Not reviewed by a clinician for this course.",
      status: "verified" },
    { id: "9-1.c7",
      text: "make an appointment with a board-certified dermatologist for any new spot, a spot that looks different from your others, or one that is changing, itching or bleeding [5].",
      kind: "research", source: AAD_ABCDE, checked: TODAY,
      scope: "Opened with curl on 2026-12-14. AAD: \"If you notice any new spots on your skin, spots that are different from others, or spots that are changing, itching or bleeding, make an appointment to see a board-certified dermatologist.\"",
      uncertainty: "The same page lists the ABCDE signs (asymmetry, border, color, diameter, evolving) and says to consult a dermatologist \"immediately\" for a mole or pigmented spot that shows one; the lesson does not teach the signs as a self-test. \"Book it now\" is the course's wording and is meant to be no slower than the AAD's. The page shows no date.",
      status: "verified" },
    { id: "9-1.c8",
      text: "Against an object: a pencil eraser, a coin, a ruler [6].",
      kind: "research", source: AAD_PICTURES, checked: TODAY,
      scope: "Opened with curl on 2026-12-14. AAD, on a close-up photograph: \"it can be helpful to show your dermatologist the size of a spot or rash by placing a coin, pencil eraser, or ruler next to it.\"",
      uncertainty: "The AAD suggests the objects for a photograph; using them in a written description is the writer's step. Page last updated 7/20/23.",
      status: "verified" },
    { id: "9-1.c9",
      text: "The month you noticed it, and what was there before: a breakout, a bite, a burn, a new product, or nothing you recall [8].",
      kind: "research", source: AAD_FADE, checked: TODAY,
      scope: "The AAD's list headed \"Dark spots and patches often appear when:\" includes \"A pimple or patch of psoriasis clears\", \"A wound caused by an insect bite, cut, burn, or other injury heals\" and \"A skin or hair care product irritates your skin.\" The page is written for people with medium to dark skin tones.",
      uncertainty: "The list also names medications and hormonal changes such as pregnancy; those go to a doctor and are covered by the \"Also bring\" row. Asking for the month is the writer's wording; the AAD's appointment page asks for \"When your current symptoms began\". Page last updated 3/10/25.",
      status: "verified" },
    { id: "9-1.c10",
      text: "What you've put on it, and the medicines you take [7].",
      kind: "research", source: AAD_PREPARE, checked: TODAY,
      scope: "Opened with curl on 2026-12-14. The AAD's list to make before an appointment: \"Medications you take\", \"Major illnesses or surgeries you have had\", \"Previous skin problems\", \"When your current symptoms began\", \"Your allergies\".",
      uncertainty: "\"What you've put on it\" is not on the AAD's list; it is the writer's addition. The AAD's dark spots page says not to stop a medicine you think is causing dark spots and to ask the doctor who prescribed it; the lesson gives no instruction about any medicine. Page last updated 8/18/23.",
      status: "verified" },
    { id: "9-1.c11",
      text: "Pink, red, purple, black or brown: the AAD lists all five for the spot a breakout leaves [1], and its page for darker skin tones adds that color lying deep is often slate blue to gray [8].",
      kind: "research", source: AAD_FADE, checked: TODAY,
      scope: "AAD, on a page written for people with medium to dark skin tones: \"Discoloration that lies deep in the skin is often slate blue to gray in color. It may also be brown, but the brown is much darker than your natural skin color.\" The five colors are from the AAD's acne signs page, quoted in c1.",
      uncertainty: "The lesson uses these as a vocabulary for describing, not as a way to tell how deep color lies: that takes a dermatologist's lamp (c3).",
      status: "verified" },
    { id: "9-1.c12",
      text: "It measures a spot against its surroundings, \"a few shades darker than your natural skin color\" [8].",
      kind: "research", source: AAD_FADE, checked: TODAY,
      scope: "AAD: \"A spot that is a few shades darker than your natural skin color will usually fade within 6 to 12 months.\"",
      uncertainty: "Only the comparison is borrowed. The sentence's time frame is not repeated in this lesson; lesson 9-2 reports it with its conditions.",
      status: "verified" },
    { id: "9-1.c13",
      text: "A description a professional can use",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The eight rows of the card: where, size, color, surface, since when, change, feel, and what to bring. Assembled by the writer from the AAD pages cited in the rows.",
      uncertainty: "Evelyn has not said what she asks first about a dark mark (the question is unanswered in knowledge/concerns/dark-spots.md), and no clinician has reviewed the card. Surface, change and feel carry no citation of their own.",
      status: "pending-evelyn" },
    { id: "9-1.c14",
      text: "A change is a reason to have a mark looked at.",
      kind: "practice", source: AAD_ABCDE, checked: TODAY,
      scope: "Feedback in the opening sort. It restates the AAD's appointment list (c7) and Evelyn's own line (c6).",
      uncertainty: "\"Looked at\" means by a doctor; the callout that follows says so.",
      status: "pending-evelyn" },
    { id: "9-1.c15",
      text: "The AAD describes melasma in much the same words, and on the same page says it can be mistaken for another skin condition [2].",
      was: "Matching brown patches on both cheeks that get darker in summer are most likely: Melasma. Matching patches that react to sun and heat are melasma.",
      kind: "research", source: AAD_MELASMA, checked: TODAY,
      scope: "The same AAD page says melasma \"typically feels flat and appears on both sides of your face\" and that \"many people who have melasma say the dark spots and patches become more noticeable during the summer and fade in winter.\" It lists the colors as \"tan, brown, grayish brown, or bluish gray\". The feedback on the marked answer rests on: \"A board-certified dermatologist can tell you whether melasma or another condition is causing the skin discoloration.\"",
      uncertainty: "The old quiz named a condition from this description. The new question uses the same description and marks \"I can't tell\" as the answer.",
      status: "verified" },
    { id: "9-1.c16",
      text: "If a specialist sometimes needs a lamp and a skin sample, a mirror and a search bar won't settle it.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A new first-person line that draws the lesson's conclusion from c2 and c3.",
      uncertainty: "The inference is the writer's.",
      status: "pending-evelyn" },
    { id: "9-1.c17",
      text: "Darker in summer suggests the sun plays a part, and on the AAD's pages that is true of more than one kind of mark [2][4].",
      kind: "research", source: AAD_MELASMA, checked: TODAY,
      scope: "AAD on melasma: \"many people who have melasma say the dark spots and patches become more noticeable during the summer and fade in winter.\" AAD on age spots: \"Age spots appear on areas of your body that the sun's rays often hit, such as your face and hands.\"",
      uncertainty: "\"Suggests\" is the writer's hedge. The lesson does not say which marks darken in summer, or why any one mark does.",
      status: "verified" },
    { id: "9-1.c18",
      text: "The American Academy of Dermatology (AAD) keeps a list close to mine:",
      kind: "evelyn", source: DARK, checked: TODAY,
      scope: "Her list is the quote block above it (\"new, growing, uneven or changing, or a spot that bleeds or itches\"); the AAD's is quoted in c7. \"and on mine\" in the third check question rests on the same sentence of hers, which names a changing patch.",
      uncertainty: "The comparison is the writer's. Hers says \"a dark patch\" and \"growing, uneven\"; the AAD's says any new spot and a spot \"different from others\". She has not been asked whether she would put the two side by side.",
      status: "pending-evelyn" },
    { id: "9-1.c19",
      text: "Which this is, she can't tell from a mirror, and I can't tell from a sentence.",
      kind: "script", source: HARD, checked: TODAY,
      scope: "A new first-person line in the feedback on the scar sentence. It applies her rule (\"Never say what someone's skin condition is\") to a description in words.",
      uncertainty: "Not her words. With it go two other lines written for her: \"What I want first is harder and more useful: what is actually there\" in the opening, and \"What both of us can use is a good description.\"",
      status: "pending-evelyn" },
    { id: "9-1.c20",
      text: "If the mark is new, or you chose Changing, or wrote anything under itch or bleeding, your description belongs in a doctor's office.",
      kind: "practice", source: AAD_ABCDE, checked: TODAY,
      scope: "The line under the student's own description. It applies the AAD's appointment list (c7: new, different, changing, itching or bleeding) and her own sentence (c6) to what the student has just written.",
      uncertainty: "\"New\" is on both lists and is wide: it takes in the mark a breakout left last month. The lesson keeps it as wide as its sources. Not reviewed by a clinician for this course.",
      status: "pending-evelyn" },
  ],

  approve: [
    "Hold the name back for ten minutes. What I want first is harder and more useful: what is actually there. Someone else's mark first, then yours.",
    "Which this is, she can't tell from a mirror, and I can't tell from a sentence.",
    "I don't name marks either. One of my own rules is never to say what someone's skin condition is, and melasma, in my notes, is something \"we manage together with a doctor.\"",
    "What both of us can use is a good description.",
    "The American Academy of Dermatology (AAD) keeps a list close to mine:",
    "Book it now, before any serum. The description below goes with you. It doesn't replace the visit.",
    "A description a professional can use",
    "The card has no line for a name.",
    "\"Darker\" is half a comparison, so finish it: darker than what?",
    "A name feels like progress, and a search bar rewards one word. Read any list of symptoms and your own skin starts to match.",
    "Put back what made you think of the name.",
    "If a specialist sometimes needs a lamp and a skin sample, a mirror and a search bar won't settle it.",
    "If the mark is new, or you chose Changing, or wrote anything under itch or bleeding, your description belongs in a doctor's office.",
    "A spot that is changing is on the dermatologists' list for an appointment [5], and on mine. Watching longer adds nothing a doctor needs.",
    "If you picked at them, that is history, and it goes in plainly: \"I picked at two of them.\"",
    "Here is my description of a mark that isn't new and hasn't changed, with the date. Is it something you work on, or should a doctor see it first?",
  ],

  // Proposals only. Nothing has been filmed. No client's skin appears in any of them.
  shoot: [
    { setup: "counter",
      shot: "Size against an object. Close on the back of one hand resting flat on a plain towel, daylight from a window at the side, no overhead light. The other hand lays a pencil beside a freckle so the eraser sits next to it without covering it, holds for four seconds, then swaps the pencil for a coin. Must stay visible: the mark and the object, edge to edge, both in focus.",
      length: "0:20",
      teaches: "Size is given against an everyday object, placed beside the mark and never over it.",
      needs: ["A pencil with an unused eraser and one coin", "Evelyn's consent to film her own hand, and a mark on it she is comfortable showing", "No client's skin"] },
    { setup: "counter",
      shot: "Two colors. Same frame and light. A fingertip points to the mark, then moves a finger-width to the skin beside it and rests there. On-screen text, as a proposal: the mark's color, then the neighbor's. No color grading in the edit, and no filter on the phone.",
      length: "0:15",
      teaches: "A color is reported as a pair: the mark, and the skin beside it.",
      needs: ["On-screen text for the two color words, repeated in the transcript", "The same hand and window as the first shot"] },
    { setup: "counter",
      shot: "Flat or raised. Side-on at counter height so the surface of the hand is seen in profile against a plain wall. A fingertip passes slowly across the mark twice. The camera stays on the hand; no face in frame.",
      length: "0:15",
      teaches: "Surface is checked by touch, and reported as flat or raised.",
      needs: "Soft side light from the window, so any raised edge would throw a small shadow" },
    { setup: "desk",
      shot: "The card with no line for a name. Top-down on the printed description card. A hand fills in Where, Size and Color in pencil, skips nothing, writes the date at the foot, then the pencil travels down the card once to show that no row asks what the mark is. Even light, no shadow of the hand across the writing. Must stay visible: every row label.",
      length: "0:40",
      teaches: "A usable description has eight rows and a date, and none of them is a name.",
      needs: ["The reference card from this lesson, printed", "A pencil", "An invented mark for the example, said to be invented in the caption"] },
  ],

  changed: "The old two-minute card sorted dark spots into three kinds with a plan for each and ended on a quiz whose right answer was a condition's name; naming a mark is a diagnosis, so the new lesson teaches the part a student can do, a dated neutral description, and sends new or changing spots straight to a doctor. \"Red marks are vessels\" and heat as a melasma trigger had no source and are gone, and the old quiz's own description returns as a question whose answer is \"I can't tell.\"",
};
