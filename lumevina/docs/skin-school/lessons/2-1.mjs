// Skin School, lesson 2-1: washing by the bottle's own directions, and finding the place the hands miss.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// No footage exists, so the demonstration is one the student runs on their own face: stop before the rinse and read
// where the cleanser is. The old lesson's "full 60-second massage" is gone: no bottle in the lesson and no page the
// research desk or this writer could open gives a length of time for washing the face (verified-facts-a.md, A6.5).
// The cleanser, its directions, the video and the friend in the check are invented and say so where they appear.
// Evelyn's words are quoted only where they stand in knowledge/ (routine.md, concerns/breakouts-and-acne.md,
// client-questions/cq-after.md). The three places to check first come from the owner's note and the lesson plan,
// not from her: they are listed for her approval.
//
// Saved work lives under these block ids: bottle-or-timer, tonight, check, and the shelf block at stage "start".
//
// Second reading, 2026-12-14 (checking desk; both AAD pages opened again with curl and set beside the text). Changed:
// the lede no longer says the cleanser marks "every place" (claim 2-1.c23 records that this is untested on washes that
// leave nothing to see, and step 7 now says what to do then); the stop is kept short and out of the eyes; the doctor
// callout no longer says irritation "is not a technique problem" (a verdict on cause); "follow the bottle" has its own
// claims row (2-1.c24); a student whose wash prints no directions can still finish the first exercise.

const AAD_WASH = "https://www.aad.org/public/everyday-care/skin-care-basics/care/face-washing-101";
const AAD_MAKEUP = "https://www.aad.org/public/everyday-care/skin-care-basics/care/how-to-remove-makeup";
const ROUTINE = "knowledge/routine.md";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const AFTER = "knowledge/client-questions/cq-after.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const FACTS = "docs/skin-school/research/verified-facts-a.md";
const SAMPLE = "docs/skin-school/sample-shelf.mjs";
const GUIDES = "scripts/journal-articles.mjs";
const TODAY = "2026-12-14";

export default {
  id: "2-1",
  title: "The part of your face you miss",
  format: "demonstration",
  minutes: 9,
  skill: "Wash by your cleanser's own directions, and find the part of your face your hands usually miss.",
  dek: "No timer and no new product. Read what your bottle asks for, then stop once before you rinse and let the mirror show where your hands went.",
  lede: "Tonight at the sink, wash the way you always do, with one change. Before you rinse, stop. Hands down, chin up, eyes on the mirror. Whatever you wash with is sitting on your skin as foam or a thin film, and it shows where your fingers have been. The bare places are the ones they skipped. First, though, read the instructions already in your bathroom, printed on the bottle.",

  body: [
    {
      type: "case",
      id: "bottle-or-timer",
      title: "The bottle and the timer",
      fiction: "A made-up cleanser and a made-up video.",
      scene: "The back of a cleanser reads: <strong>Wet face with lukewarm water. Massage over face and neck with fingertips. Rinse thoroughly. Use morning and evening.</strong> A video you saved says a proper cleanse takes a full 60 seconds.",
      steps: [
        {
          ask: "Tonight, whose instructions do you follow?",
          opts: [
            { x: "The timer's. Sixty seconds sounds thorough.",
              fb: "It does sound thorough. Ask where the number comes from. It isn't on this bottle, and the American Academy of Dermatology's face-washing advice gives lukewarm water, fingertips and no scrubbing, with no length of time at all [1]. A minute of circles also says nothing about where the circles go, which is what this lesson is after." },
            { x: "The bottle's.",
              fb: "That's where I'd start. The maker wrote those lines for this formula, and they are specific about four things: the water, your fingertips, your neck, and how often. They leave out a time, so tonight you can stop counting and watch what your hands do." },
            { x: "Both. The bottle's steps, for 60 seconds.",
              fb: "It sounds like a fair compromise. What it does is add an instruction the label doesn't give. If your own bottle prints a time, that is the time to keep. If it doesn't, the 60 seconds is a habit you brought to the sink, not a direction." },
            { x: "Neither. I just wash.",
              fb: "Plenty of people do. Washing is so familiar that the directions can go unread for years. Read them once. If they ask for something you don't do, you've learned it for the price of turning a bottle around." },
          ],
        },
      ],
      save: { prompt: "Now your own bottle. Copy its directions here, word for word, or write that it prints none." },
    },

    { type: "p",
      x: "As far as this course could find, the 60-second rule has no dermatology page behind it. The face-washing advice of the American Academy of Dermatology (AAD) runs to six short points, and none is a number of seconds [1]. What it gives is the shape of a careful wash, in words I use myself: after a visit I tell clients to wash with \"a gentle cleanser with lukewarm water, fingertips only.\"" },

    {
      type: "steps",
      title: "One wash, with a stop in it",
      items: [
        { h: "Read the bottle.", x: "Where its directions differ from anything below, follow the bottle." },
        { h: "Wash your hands.", x: "Touching your face first can carry oil and bacteria onto it [2]." },
        { h: "Clip your hair back.", x: "You can't wash a hairline you can't reach." },
        { h: "Wet your face with lukewarm water.", x: "Lukewarm is the AAD's word, and mine [1]." },
        { h: "Apply the cleanser with your fingertips.", x: "A washcloth or a mesh sponge can irritate skin, the AAD says, and scrubbing does [1]." },
        { h: "Stop before you rinse.", x: "A few seconds will do. Keep the cleanser out of your eyes. Look straight on, then turn your head each way and lift your chin. Where is the skin bare?" },
        { h: "Go back for the bare places.", x: "The three I'd check first: along the hairline, in the crease beside each nostril, and under the jaw. If your cleanser leaves nothing to see, do all three anyway." },
        { h: "Rinse with lukewarm water and pat dry.", x: "A soft towel [1], and a clean one. My note to clients: \"Gently pat rather than rub.\"" },
      ],
    },

    { type: "p",
      x: "The hairline leads that list because two routines meet there. What goes on your hair can end up on your forehead and temples, and one of my everyday tips for clients covers the order in the shower." },

    { type: "quote",
      x: "Rinse shampoo and conditioner thoroughly and cleanse your face after washing your hair to remove residue.",
      from: "from her everyday tips on hair products",
      src: ACNE },

    {
      type: "try",
      id: "tonight",
      title: "Tonight, at your own sink",
      x: "Wash once as the steps describe, then come back to this.",
      fields: [
        { id: "where", label: "Where was the bare place?", kind: "choice", opts: ["Hairline or temples", "Beside the nose", "Jaw or under it", "Somewhere else", "I looked and found none"] },
        { id: "change", label: "One thing I'll do differently tomorrow", kind: "text" },
      ],
      done: "you can name the place your hands skipped, or say you looked and found none.",
    },

    { type: "p",
      x: "The other rule people carry to the sink is the second cleanse: two washes, two different cleansers [2]. My night routine begins \"cleanse (double cleanse if you wore makeup or SPF),\" and my longer notes say it \"may be recommended when wearing makeup or water-resistant SPF.\" Both were written for my clients. The AAD's general advice is narrower: double cleansing \"can be useful but isn't for everyone,\" it can help after heavy makeup, long-wearing foundation or water-resistant sunscreen, and with minimal makeup one thorough cleanse may be enough [2]. So look at what you wore. Does your sunscreen's front say Water Resistant? Is foundation still on your skin after one wash? If it is, the AAD's next step is a remover or a second cleanse, following that product's directions [2]." },

    {
      type: "mistake",
      what: "Washing by the clock: sixty seconds of circles, counted out.",
      why: "A number is easy to obey and sounds like care. A timer measures how long your hands moved, not where they went.",
      fix: "Keep a time only if your own bottle prints one. Spend your attention on the stop before the rinse.",
    },

    {
      type: "callout",
      kind: "limit",
      h: "What the mirror can't tell you",
      items: [
        "Whether this cleanser suits your skin. A tight face after washing is worth noticing: a dermatologist quoted by the AAD says skin doesn't need to feel \"squeaky clean,\" and tightness might mean the wash took too much of your skin's own oil [2].",
        "Anything about a prescribed wash, or one from a supervised program. Its directions outrank this lesson.",
      ],
    },

    {
      type: "callout",
      kind: "doctor",
      h: "Not a washing question",
      x: "From here, I can't judge burning, stinging, a rash, or skin that cracks after washing. Take the bottle to a doctor or pharmacist. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "An invented cleanser says: \"Massage onto dry skin with dry hands. Add water, then rinse.\" You have always wet your face first.",
          opts: [
            { x: "Wet first. Every guide says so.",
              fb: "The guides, this one included, describe a wash in general. The bottle describes itself. Where the two differ, the directions are the maker's instructions for that formula and they come first, which is also step one above." },
            { x: "Dry skin, as the bottle says.", ok: true,
              fb: "Yes. You let the directions outrank the habit. If they puzzle you, the maker is the one to ask why." },
            { x: "Try both and keep what feels better.",
              fb: "Trying both tells you what you prefer. It doesn't tell you how the product was meant to be used, and that part is already printed. Start with the directions. If your skin objects to them, that is a question to take to someone, with the bottle in hand." },
          ],
        },
        {
          ask: "An invented friend washes every night and still finds foundation along her hairline in the morning. She asks if she needs a stronger cleanser.",
          opts: [
            { x: "Yes. Something stronger will lift it.",
              fb: "It's the first thing most of us would reach for: if something is left, clean harder. But the makeup is left in one strip and the rest of her face is clean. That makes where her hands go the first thing to check, ahead of what is in the bottle. A stronger wash would treat her whole face for a problem at its edge." },
            { x: "She should wash for longer.",
              fb: "Longer feels like more care. It helps only if some of the extra time is spent at the hairline, and a timer doesn't steer." },
            { x: "Look before she rinses, then decide.", ok: true,
              fb: "Yes. If the mirror shows her hairline bare, the answer is a hair clip and her fingertips. If the cleanser reached it and the foundation stayed anyway, the AAD's next step is a remover or a second cleanse [2]. She can't tell which until she looks." },
          ],
        },
      ],
    },

    {
      type: "shelf",
      stage: "start",
      prompt: "Put your cleanser on your shelf. If your face feels comfortable after it and you can follow its directions, that is a reason for Stays. If the directions surprised you, let it wait and write the question down.",
    },
  ],

  takeaway: [
    "Your bottle's directions outrank a general rule, a timer included.",
    "Stop before you rinse. The cleanser on your skin shows where your hands went.",
    "A second cleanse depends on what you wore. See what one wash leaves before adding another.",
  ],

  ask: {
    evelyn: "These are my cleanser's directions, and this is what I wear on my face most days. Would you add a second cleanse at night?",
    clinician: "My face burns, stings or comes up in a rash after I wash it. Here is the bottle: could this be the cause, and what should I wash with meanwhile? Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
  },

  sources: [
    { n: 1, title: "Face washing 101", publisher: "American Academy of Dermatology", url: AAD_WASH },
    { n: 2, title: "How to remove makeup: Dermatologists' tips for healthy skin", publisher: "American Academy of Dermatology", url: AAD_MAKEUP },
  ],

  // Both AAD pages were opened with curl on 2026-12-14 by the writer of this lesson and read in full as text.
  // Knowledge files were read in full. The same AAD facts are in research/verified-facts-a.md, section A6.
  claims: [
    { id: "2-1.c1",
      text: "The face-washing advice of the American Academy of Dermatology (AAD) runs to six short points, and none is a number of seconds [1].",
      was: "Lukewarm water and a full 60-second massage.",
      kind: "research", source: AAD_WASH, checked: TODAY,
      scope: "The AAD page \"Face washing 101\", read in full: a gentle cleanser without alcohol; \"Wet your face with lukewarm water and use your fingertips to apply cleanser\"; \"Resist the temptation to scrub your skin\"; \"Rinse with lukewarm water and pat dry with a soft towel\"; moisturizer if skin is dry or itchy; \"Limit washing to twice a day and after sweating\". No point gives a length of time.",
      uncertainty: "A negative finding about one page. It does not show that no dermatologist recommends a time. The page shows no date.",
      status: "verified" },
    { id: "2-1.c2",
      text: "As far as this course could find, the 60-second rule has no dermatology page behind it.",
      was: "Time tonight's cleanse. Aim for 60 seconds.",
      kind: "research", source: FACTS, checked: TODAY,
      scope: "The research desk's search, recorded in verified-facts-a.md A6.5: seven AAD pages read in full, one web search restricted to aad.org, fda.gov and ncbi.nlm.nih.gov, and three PubMed searches; nothing gives a length of time for washing the face. This writer re-read two of those pages (Face washing 101, How to remove makeup) and found none.",
      uncertainty: "Absence of a source is not proof the practice is harmful or useless. Evelyn has not said whether she teaches a time; if she does, it is hers to give.",
      status: "verified" },
    { id: "2-1.c3",
      text: "after a visit I tell clients to wash with \"a gentle cleanser with lukewarm water, fingertips only.\"",
      kind: "evelyn", source: AFTER, checked: TODAY,
      scope: "Her answer to \"When can I wash my face, and with what?\", asked right after a visit: \"Leave it alone until tonight or tomorrow morning, then a gentle cleanser with lukewarm water, fingertips only.\"",
      uncertainty: "Said about the first wash after a treatment. That she gives the same instruction for everyday washing is not written down in knowledge/. The owner's published skin guide on face washing (scripts/journal-articles.mjs), written in her voice, does give lukewarm water and fingertips for an everyday wash.",
      status: "verified" },
    { id: "2-1.c4",
      text: "Touching your face first can carry oil and bacteria onto it [2].",
      kind: "research", source: AAD_MAKEUP, checked: TODAY,
      scope: "General. AAD: \"Wash your hands first. Touching your face before washing your hands can transfer oils, bacteria, or other substances that can clog your pores or irritate your skin.\"",
      uncertainty: "A dermatologist's recommendation reported by the AAD (Sonia Badreshia, MD); the page cites no study for the step. Page last updated 12/3/26, eleven days before this check.",
      status: "verified" },
    { id: "2-1.c5",
      text: "Lukewarm is the AAD's word, and mine [1].",
      kind: "research", source: AAD_WASH, checked: TODAY,
      scope: "AAD: \"Wet your face with lukewarm water\". Evelyn uses the same word in cq-after.md (see 2-1.c3).",
      uncertainty: "Two other AAD pages say \"warm water\". Her use of the word is recorded for the wash after a visit.",
      status: "verified" },
    { id: "2-1.c6",
      text: "A washcloth or a mesh sponge can irritate skin, the AAD says, and scrubbing does [1].",
      kind: "research", source: AAD_WASH, checked: TODAY,
      scope: "General. AAD: \"Using a washcloth, mesh sponge, or anything other than your fingertips can irritate your skin.\" \"Resist the temptation to scrub your skin because scrubbing irritates the skin.\"",
      uncertainty: "The AAD is not consistent on washcloths: its exfoliation page offers a washcloth as the mild option for sensitive skin (verified-facts-a A6.1). Evelyn's own line is \"Avoid harsh scrubbing or over-cleansing, which can compromise the skin barrier.\"",
      status: "verified" },
    { id: "2-1.c7",
      text: "Clip your hair back.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "A step added by the writer so the hairline, which the owner's note for this lesson names as a missed area, is in reach.",
      uncertainty: "Not Evelyn's words and not sourced.",
      status: "pending-evelyn" },
    { id: "2-1.c8",
      text: "Stop before you rinse.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The demonstration itself. The owner's note proposes filming a wash and replaying a missed area from the side; with no footage, the student reads the cleanser on their own skin in the mirror.",
      uncertainty: "No source, and not tried on every kind of cleanser: one that leaves no visible foam or film will show little. The exercise allows the answer \"I looked and found none\". The step also says \"A few seconds will do. Keep the cleanser out of your eyes.\": a caution added at checking, unsourced, so that the pause is short and nobody stands with lather near open eyes.",
      status: "pending-evelyn" },
    { id: "2-1.c23",
      text: "Whatever you wash with is sitting on your skin as foam or a thin film, and it shows where your fingers have been.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The premise of the whole demonstration, stated in the lede. The step that follows it adds: \"If your cleanser leaves nothing to see, do all three anyway.\"",
      uncertainty: "No source, and nobody has tried it across kinds of cleanser. A cream or a lathering wash leaves something to see; a clear gel, an oil or a micellar water may leave very little, and lather spreads on wet skin, so a bare-looking place is a reason to go back, not proof it was missed. She should try it at her own sink before it is taught.",
      status: "pending-evelyn" },
    { id: "2-1.c24",
      text: "Where its directions differ from anything below, follow the bottle.",
      kind: "practice", source: FACTS, checked: TODAY,
      scope: "The lesson's first rule, its first takeaway and the answer to the first check question. verified-facts-a.md, \"How to use this file\": \"'The label' always outranks a general statement.\" Lesson 3-2 gives the same rule for the order of steps.",
      uncertainty: "A rule written for the course, not taken from her notes. For her own clients she says to follow the personalized routine she provides (breakouts-and-acne.md, section 9); which comes first when her routine and a bottle differ is hers to say. A wash sold as an acne treatment is an over-the-counter drug with its own warnings, and the lesson does not go into those.",
      status: "pending-evelyn" },
    { id: "2-1.c9",
      text: "The three I'd check first: along the hairline, in the crease beside each nostril, and under the jaw.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A line written for her. The lesson plan and the owner's brief name the hairline, the jaw and the sides of the nose as the missed area.",
      uncertainty: "No page opened says where people miss when they wash. She should confirm, replace or cut the list.",
      status: "pending-evelyn" },
    { id: "2-1.c10",
      text: "A soft towel [1], and a clean one. My note to clients: \"Gently pat rather than rub.\"",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her typed list \"Habits and everyday tips you give\", section 1: \"Clean towels should always be used when drying your face. Gently pat rather than rub.\" AAD: \"Rinse with lukewarm water and pat dry with a soft towel.\"",
      uncertainty: "None for the wording. \"Soft\" is the AAD's word and \"clean\" is hers.",
      status: "verified" },
    { id: "2-1.c11",
      text: "What goes on your hair can end up on your forehead and temples",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "A paraphrase of her section 3 tips: \"Be mindful of hair products containing heavy oils, waxes, and pomades, especially if you experience forehead, temple, or hairline breakouts.\" \"Keep hair away from your face when sleeping or exercising if products tend to transfer onto your skin.\"",
      uncertainty: "She ties hair products to breakouts in those areas; the lesson says only that product can end up there and draws no conclusion about breakouts.",
      status: "verified" },
    { id: "2-1.c12",
      text: "Rinse shampoo and conditioner thoroughly and cleanse your face after washing your hair to remove residue.",
      kind: "evelyn", source: ACNE, checked: TODAY,
      scope: "Her typed list \"Habits and everyday tips you give\", section 3, verbatim.",
      uncertainty: "Written for her clients, many of them acne-prone.",
      status: "verified" },
    { id: "2-1.c13",
      text: "My night routine begins \"cleanse (double cleanse if you wore makeup or SPF),\" and my longer notes say it \"may be recommended when wearing makeup or water-resistant SPF.\"",
      was: "Wore SPF or makeup? Oil or balm first, then your cleanser.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "routine.md, \"The order of steps, morning and night\": \"Night: cleanse (double cleanse if you wore makeup or SPF)\". breakouts-and-acne.md, section 4: \"Double cleansing may be recommended when wearing makeup or water-resistant SPF.\"",
      uncertainty: "Her two lines differ: one says SPF, the other water-resistant SPF and \"may\". Which she means for a student who is not her client is a question for her. The old lesson's \"oil or balm first\" is not in her notes.",
      status: "verified" },
    { id: "2-1.c14",
      text: "Both were written for my clients.",
      kind: "script", source: ROUTINE, checked: TODAY,
      scope: "A framing line in her voice. routine.md is titled \"Her products, in order\"; the tips list opens \"I educate clients\".",
      uncertainty: "The characterization is the writer's.",
      status: "pending-evelyn" },
    { id: "2-1.c15",
      text: "The AAD's general advice is narrower: double cleansing \"can be useful but isn't for everyone,\" it can help after heavy makeup, long-wearing foundation or water-resistant sunscreen, and with minimal makeup one thorough cleanse may be enough [2].",
      kind: "research", source: AAD_MAKEUP, checked: TODAY,
      scope: "General. AAD: \"Double cleansing is a two-step process for cleansing your face in which you use two different types of cleansers.\" \"Double cleansing can be useful but isn’t for everyone. Dr. Badreshia says double cleansing can help your skin if you wear: Heavy makeup / Long-wearing foundation / Water-resistant sunscreen\". \"If you only wear minimal makeup, your skin may only need one thorough cleanse.\"",
      uncertainty: "Reports one dermatologist. The AAD's oily-skin page (2024) tells people with oily skin not to use oil-based cleansers while this page recommends cleansing oil for oily skin, so the lesson names no kind of first cleanser. No study of double cleansing was found by the research desk (verified-facts-a A6.6).",
      status: "verified" },
    { id: "2-1.c16",
      text: "If it is, the AAD's next step is a remover or a second cleanse, following that product's directions [2].",
      kind: "research", source: AAD_MAKEUP, checked: TODAY,
      scope: "AAD: \"If makeup remains on your skin after you wash your face, add makeup remover or double cleansing to your routine.\" \"For best results, follow the instructions on the makeup remover.\"",
      uncertainty: "The AAD's test is about makeup you can see. It gives no way to tell whether sunscreen is still on the skin, and neither does the lesson: the question about the sunscreen's front (Water Resistant) points to the AAD's own list.",
      status: "verified" },
    { id: "2-1.c17",
      text: "a dermatologist quoted by the AAD says skin doesn't need to feel \"squeaky clean,\" and tightness might mean the wash took too much of your skin's own oil [2].",
      was: "Squeaky means too strong.",
      kind: "research", source: AAD_MAKEUP, checked: TODAY,
      scope: "General. AAD: \"“One of the biggest misconceptions is that your skin needs to feel squeaky clean. It doesn’t,” notes Dr. Badreshia.\" \"Skin might feel tight and dry after removing makeup or cleansing if you remove too much of your skin’s natural oils and damage your skin barrier.\"",
      uncertainty: "\"Might\": the page does not say tightness always means that, or how to tell it from dry skin in general. The page's words \"and damage your skin barrier\" are left out, because a course cannot say that about a student's skin.",
      status: "verified" },
    { id: "2-1.c18",
      text: "From here, I can't judge burning, stinging, a rash, or skin that cracks after washing. Take the bottle to a doctor or pharmacist.",
      kind: "script", source: "knowledge/hard-lines.md", checked: TODAY,
      scope: "A routing line for her to approve. Her hard lines hand \"A reaction, rash, burning or swelling\" to her personally; for a student who is not her client the course sends it to a doctor or pharmacist.",
      uncertainty: "Her own instruction to clients is to reach out to her right away if anything burns or stings (routine.md). Whether she wants students told to contact her as well is hers to decide. An earlier wording called this \"not a technique problem\"; that names a cause the course cannot know (the AAD says scrubbing itself irritates skin), so the sentence now only routes.",
      status: "pending-evelyn" },
    { id: "2-1.c19",
      text: "Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
      kind: "practice", source: GUIDES, checked: TODAY,
      scope: "The emergency line already used in the owner's skin guides and in lessons 3-1 and 3-2, repeated word for word.",
      uncertainty: "Not reviewed by a clinician for this course.",
      status: "pending-evelyn" },
    { id: "2-1.c20",
      text: "Keep a time only if your own bottle prints one.",
      kind: "practice", source: FACTS, checked: TODAY,
      scope: "The course's replacement for the old timer, following verified-facts-a.md A6.5: teach the cleanser's own directions.",
      uncertainty: "If Evelyn teaches a time, the line changes to hers.",
      status: "pending-evelyn" },
    { id: "2-1.c21",
      text: "If your face feels comfortable after it and you can follow its directions, that is a reason for Stays.",
      kind: "script", source: SAMPLE, checked: TODAY,
      scope: "A new line for her to approve. The sample shelf's worked reason for its cleanser is \"my face feels comfortable after it\", and the owner's skin guide on face washing ends on the same test.",
      uncertainty: "Comfort is the student's own report. It says nothing about whether the cleanser removes what it should.",
      status: "pending-evelyn" },
    { id: "2-1.c22",
      text: "the American Academy of Dermatology's face-washing advice gives lukewarm water, fingertips and no scrubbing, with no length of time at all [1].",
      kind: "research", source: AAD_WASH, checked: TODAY,
      scope: "Option feedback in the opening case. Same page and reading as 2-1.c1. The same page says to \"Limit washing to twice a day and after sweating\", which the invented bottle's \"morning and evening\" stays inside.",
      uncertainty: "As 2-1.c1. The cleanser and its directions are invented.",
      status: "verified" },
  ],

  approve: [
    "Tonight at the sink, wash the way you always do, with one change. Before you rinse, stop. Hands down, chin up, eyes on the mirror.",
    "First, though, read the instructions already in your bathroom, printed on the bottle.",
    "That's where I'd start.",
    "Plenty of people do.",
    "Now your own bottle. Copy its directions here, word for word, or write that it prints none.",
    "What it gives is the shape of a careful wash, in words I use myself: after a visit I tell clients to wash with",
    "Read the bottle. Where its directions differ from anything below, follow the bottle.",
    "Clip your hair back. You can't wash a hairline you can't reach.",
    "Lukewarm is the AAD's word, and mine",
    "Stop before you rinse. A few seconds will do. Keep the cleanser out of your eyes. Look straight on, then turn your head each way and lift your chin. Where is the skin bare?",
    "Go back for the bare places. The three I'd check first: along the hairline, in the crease beside each nostril, and under the jaw. If your cleanser leaves nothing to see, do all three anyway.",
    "My note to clients:",
    "The hairline leads that list because two routines meet there. What goes on your hair can end up on your forehead and temples, and one of my everyday tips for clients covers the order in the shower.",
    "Wash once as the steps describe, then come back to this.",
    "The other rule people carry to the sink is the second cleanse",
    "My night routine begins",
    "Both were written for my clients.",
    "So look at what you wore. Does your sunscreen's front say Water Resistant? Is foundation still on your skin after one wash?",
    "Keep a time only if your own bottle prints one. Spend your attention on the stop before the rinse.",
    "Anything about a prescribed wash, or one from a supervised program. Its directions outrank this lesson.",
    "From here, I can't judge burning, stinging, a rash, or skin that cracks after washing. Take the bottle to a doctor or pharmacist.",
    "If they puzzle you, the maker is the one to ask why.",
    "If the mirror shows her hairline bare, the answer is a hair clip and her fingertips.",
    "Put your cleanser on your shelf. If your face feels comfortable after it and you can follow its directions, that is a reason for Stays. If the directions surprised you, let it wait and write the question down.",
    "These are my cleanser's directions, and this is what I wear on my face most days. Would you add a second cleanse at night?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "sink",
      shot: "The back of the bottle. Close on a prop cleanser held in one hand at the edge of the basin, back label square to the lens, window light from the side and a white card opposite to kill the glare. The thumb rests beside the directions without covering a word. Hold twelve seconds. Must stay visible: every line of the directions, sharp.",
      length: "0:20",
      teaches: "The washing instructions are printed on the product, and these give no length of time.",
      needs: ["A prop bottle with the fictional directions from this lesson, marked as a prop, no real brand", "Evelyn's consent to film her hands"] },
    { setup: "sink",
      shot: "The wash, at hand level. Camera locked off beside the mirror at the height of the chin, three-quarter view of the face, daylight only. Hair clipped back in frame. A foaming cleanser so the lather reads on camera. Normal speed, no cut, until the hands drop and stay down for five seconds with the cleanser still on. Must stay visible: both hands and the whole face, hairline to jaw.",
      length: "0:45",
      teaches: "The stop before the rinse: hands down, cleanser still on, look.",
      needs: ["A person willing to be filmed washing their face, with written consent (Evelyn herself or a volunteer)", "A foaming cleanser decanted into an unmarked bottle", "A hair clip"] },
    { setup: "sink",
      shot: "The same stop, from the side. Profile at the same height, held six seconds: lather on the cheek, bare skin at the temple and along the hairline. Then the chin lifts and the camera holds on the underside of the jaw. Do not stage a bare patch that did not happen: film several washes and use one where it did.",
      length: "0:25",
      teaches: "Where the cleanser is not, the fingers have not been, and the side view shows it when the front view does not.",
      needs: ["The same person and consent", "A second phone or a second take for the side angle"] },
    { setup: "sink",
      shot: "Back for the bare places. Close on the fingertips working along the hairline, then into the crease beside one nostril, then under the jaw, light pressure, no cloth. Then a rinse with cupped hands and a clean towel pressed to the cheek and lifted, not dragged.",
      length: "0:30",
      teaches: "The correction is fingertips in three places, then pat dry.",
      needs: ["A clean, plain towel", "Her approval of the three places named"] },
  ],

  changed: "The old card told everyone to massage for a full 60 seconds, to start with an oil or balm after sunscreen or makeup, and matched cleanser types to skin types; no source supports the timer, the AAD backs a second cleanse only in narrower cases, and the type matching was only partly supported, so all three are gone. The new lesson is a demonstration the student runs on their own face: read the bottle's directions, stop before the rinse, and see where the cleanser is. Lukewarm water, fingertips and patting dry are kept, now cited to the AAD and to Evelyn's notes.",
};
