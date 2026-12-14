// Skin School, lesson 12-2: the optional chapter on treatments, after the appointment. A case about two instructions
// that disagree, and a card for ranking them.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The old card printed one recovery timetable for every service. Those were Evelyn's instructions for her own
// treatments (knowledge/client-questions/cq-after.md), turned into general rules, with one figure she never wrote.
// This lesson gives the student no timetable at all. The American Academy of Dermatology's three peel recoveries are
// shown, with its name on them, as evidence that aftercare belongs to the service; Evelyn's own typed aftercare for
// microchanneling is quoted once, as hers, for how specific real instructions are (whether she hands it out as a
// printed sheet is not written down, so the lesson says "instructions"). She performs peels and microchanneling:
// the lesson says so where either appears.
// The lesson plan asked for one card per service she offers, in her words. That was not built: see `changed`.
// The studio, the peel, the sheet, the friend and every message in the case are invented and say so.
// Urgent signs are lesson 12-3's subject. Here they get one line and a link, and nothing in the case asks anyone to wait.
//
// Saved work lives under these block ids: two-instructions, my-aftercare, check.

const PROCELL = "knowledge/treatments/procell.md";
const PROCELL_EXPLAINED = "knowledge/treatments/explained/explain-procell.md";
const LIGHT_PEEL = "knowledge/treatments/light-peel.md";
const CQ_AFTER = "knowledge/client-questions/cq-after.md";
const HARD = "knowledge/hard-lines.md";
const GUIDES = "scripts/journal-articles.mjs";
const PLAN = "docs/skin-school/research/lesson-plan.md";   // for lines that are new in this lesson (entry 12-2)
const AAD_PEEL_FAQ = "https://www.aad.org/public/cosmetic/younger-looking/chemical-peels-faqs";
const AAD_NEEDLING = "https://www.aad.org/public/cosmetic/scars-stretch-marks/microneedling-fade-scars";
const FDA_MONOGRAPH = "https://www.accessdata.fda.gov/drugsatfda_docs/omuf/monographs/OTCMonograph_M020-SunscreenDrugProductsforOTCHumanUse.pdf";
const FDA_PEEL_WARNING = "https://www.fda.gov/drugs/drug-alerts-and-statements/fda-warns-against-purchasing-or-using-chemical-peel-skin-products-without-professional-supervision";
const PEEL_LIGHT_EXPLAINED = "knowledge/treatments/explained/explain-refresh-peel.md";
const TODAY = "2026-12-14";

export default {
  id: "12-2",
  title: "The sheet says a week, she said a few days",
  format: "case",
  minutes: 11,
  skill: "Follow the aftercare written for the service you had, and settle it with the right person when two instructions disagree.",
  dek: "A printed sheet in your bag, and a different instruction in your memory. When two instructions collide, there is an order to them.",
  lede: "The sheet is half a page, folded in four, at the bottom of your bag. An hour ago an esthetician gave you a light chemical peel: an acid solution on your face, watched for a few minutes and taken off. She talked you through the week ahead while you found your card. Now, in the car, what you remember her saying doesn't match the sheet. The studio, the peel and the sheet are invented. The mismatch is the part to practice on.",

  body: [
    {
      type: "case",
      id: "two-instructions",
      title: "Two instructions, one face",
      fiction: "A fictional exercise. The studio, the peel and the sheet are invented.",
      scene: "Saturday, 3:40. The sheet says <strong>no retinol for 7 days</strong>. You are fairly sure she said your usual routine could come back <strong>in a few days</strong>. Your usual routine includes a retinol serum, bought without a prescription.",
      steps: [
        {
          ask: "Which do you follow?",
          opts: [
            { x: "What she said. She saw my skin.",
              fb: "She did, and a printed sheet is usually written for everyone who has that service. She may well have adjusted it for you. The weak point is \"fairly sure.\" You heard it while paying, with your face still warm. The sheet can be reread. A memory of the checkout can't." },
            { x: "The sheet. It's in writing.",
              fb: "Reasonable, and all it costs is a few more nights without a serum. It leaves one thing unsettled. If she did change the plan for your skin, the serum may not be the only line she changed, and you won't know which others." },
            { x: "Neither yet. I'd text the studio.",
              fb: "That's what I would do. Both instructions came from one person, so she is the only one who can say which she meant. Quote the sheet's line back to her. While you wait, notice that one instruction lets you do something and the other asks you to hold off. Hold off, and you have broken neither." },
            { x: "Split the difference: day five.",
              fb: "A natural compromise, and it follows neither instruction. Nobody said five. A halfway answer feels careful, and it tells you nothing about which of the two was meant for your skin." },
          ],
          then: "She answers within the hour. The sheet stands: seven days. \"A few days\" was about makeup.",
        },
        {
          say: "Monday. Your cheeks are flaking a little. The sheet doesn't mention flaking.",
          ask: "A friend sends the sheet from her peel at another studio: \"expect no flaking.\" A dermatology page says scaling after a light peel may last 3 to 7 days. What do you go by?",
          opts: [
            { x: "The dermatology page. It's the best source here.",
              fb: "It is a careful source, and it describes its own subject: peels that dermatologists perform. For the lightest of them, the American Academy of Dermatology says the skin will be red, and that once the redness goes, scaling may develop and last 3 to 7 days [1]. The same page gives two other peels far longer recoveries. Which row, if any, matches what went on your face on Saturday is the one thing the page can't know." },
            { x: "My friend's sheet. Hers was a peel too.",
              fb: "\"Peel\" is one word for many treatments. Hers came from another studio: quite possibly a different product, left on for a different time, and certainly different skin. Her sheet is right about her Saturday." },
            { x: "Neither. I'd ask the studio about this peel.",
              fb: "Yes. Your sheet is silent on flaking, and silence isn't disagreement: nothing you were given says to expect it, and nothing says not to. One message fills the gap. \"My cheeks are flaking a little today. Is that expected after this peel, and what would you like me to do about it?\"" },
            { x: "Scrub the flakes off gently.",
              fb: "Tempting, and it is the one answer here that does something to your skin before anyone has said it's fine. The Academy's peel page warns that rubbing or scratching skin treated with a chemical peel can cause an infection [1]. To my own clients after a peel I say \"Let it come off on its own: no picking, no scrubbing, no acids.\" Your esthetician may want something different, so ask before you touch it." },
          ],
        },
      ],
      save: { prompt: "Write one instruction you were given after any appointment, as near to their words as you can. Where is it written down?" },
    },

    { type: "p",
      x: "Neither the friend's sheet nor the dermatology page was written about the service you had." },

    {
      type: "table",
      cap: "One word, three recoveries: what the American Academy of Dermatology (AAD) tells patients to expect after a peel a dermatologist performs [1].",
      head: ["The AAD's name", "Healing time", "Makeup again"],
      rows: [
        ["Refreshing or lunchtime peel", "1 to 7 days", "Usually at once, sometimes the next day"],
        ["Medium peel", "7 to 14 days", "After 5 to 7 days"],
        ["Deep peel", "14 to 21 days", "At least 14 days"],
      ],
    },

    { type: "p",
      x: "These are the Academy's figures for its members' peels, not a schedule for yours. I'm not printing mine either: I perform peels, and my own two come with different instructions. Even the Academy's tips point back to the provider: use the moisturizer \"as directed,\" follow the \"aftercare instructions\" you were given [1][2]." },

    {
      type: "ref",
      title: "When two instructions disagree",
      rows: [
        { k: "Both from the person who treated you", v: "Ask which they meant, and quote both. If one only asks you to wait longer, waiting breaks neither while they answer." },
        { k: "Your sheet, against a friend's, a general page or this course", v: "Your sheet. It was written for the service you had." },
        { k: "Your sheet, against a product's label", v: "Read the label line to the person who treated you, and ask which product they meant." },
        { k: "Your sheet, against a prescription", v: "That is the prescriber's decision. Tell the person who treated you, and call whoever prescribed it the same day." },
        { k: "Your sheet is silent", v: "Silence isn't permission. Ask." },
      ],
      note: "This card ranks instructions, not symptoms. An urgent sign skips the sheet and everyone on it: see <a href=\"skin-school/lesson/12-3/\">Who to call, and how fast</a>.",
    },

    {
      type: "mistake",
      what: "Filling a gap in your sheet with somebody else's: a friend's instructions, a page about \"peels,\" the sheet from your last facial.",
      why: "They share a word with your service and are already in your hand. Asking feels like a bother.",
      fix: "Read the name of the service into every instruction. If the line you need isn't on your sheet, the person who wrote it is one message away.",
    },

    { type: "quote",
      x: "Avoid letting your phone, dog, hair, or anything else touch your face during this time.",
      from: "from her aftercare instructions for microchanneling",
      src: PROCELL },

    { type: "p",
      x: "That line is from the instructions my clients take home after microchanneling, a treatment that makes tiny channels in the skin. It covers the first ninety minutes. A list written for treatments in general would never think of the dog. Where your sheet is less exact, the gaps are questions to ask before you leave the room." },

    {
      type: "try",
      id: "my-aftercare",
      title: "Your aftercare card",
      x: "For a service you've had or booked. Next time, fill it in before you leave the room. With no appointment of your own, use the invented Saturday and see which lines stay blank.",
      fields: [
        { id: "service", label: "The service, by its full name, and the date", kind: "text" },
        { id: "reach", label: "Who treated me, and how to reach them", kind: "text" },
        { id: "sheet", label: "Where my written instructions are", kind: "text" },
        { id: "back", label: "When each comes back, in their words: washing, makeup, exercise and heat, sun, my own products", kind: "area" },
        { id: "watch", label: "What they said to expect, and what they want to hear about", kind: "area" },
        { id: "gap", label: "One thing my sheet doesn't answer", kind: "text" },
      ],
      done: "every line is in their words, or marked as a question still to ask.",
    },

    {
      type: "callout",
      kind: "doctor",
      h: "Not an aftercare question",
      x: "Whether anything prescribed changes after a treatment is the prescriber's decision: call them the same day. Questions about pregnancy, breastfeeding or a skin condition go to your doctor. And no sheet makes an emergency wait. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "A studio's handout says \"No workouts for 24 hours.\" Its website, for the same service, says 48.",
          opts: [
            { x: "The handout. It was given to me that day.",
              fb: "It may be the newer of the two, or it may be an old stack by the register. You can't tell from the paper. Both came from the same studio, so only the studio can say which is current." },
            { x: "The website. It's probably newer.",
              fb: "\"Probably\" is carrying that answer. Websites go stale too. Two instructions from one provider can't be ranked from outside." },
            { x: "Ask which is current, and rest tomorrow meanwhile.", ok: true,
              fb: "Yes. Same provider, so the question goes back to them. While you wait, the longer limit covers both: a rest day breaks neither sheet." },
          ],
        },
        {
          ask: "Your sheet says \"sunscreen every morning.\" The back of your sunscreen says \"Do not use on damaged or broken skin.\" Your face is flaking.",
          opts: [
            { x: "Wear it. The sheet says to.",
              fb: "The sheet may well mean exactly this. Whoever wrote it knows what state the treatment leaves skin in, and the label doesn't say what counts as damaged or broken. But the sheet never saw this label, and one message to its writer settles it. Until then you are guessing on their behalf." },
            { x: "Skip it. The label says not to.",
              fb: "The line is real: the FDA's rules for sunscreen labels require it [3]. Going without any protection isn't a neutral choice either. The Academy puts failing to protect the skin from the sun first on its list of what raises the risk of infection or scarring after a peel [1]. The same rules put other protection on the label of a broad-spectrum sunscreen of SPF 15 or higher: less time in the sun, long sleeves, a hat [3]. None of those needs an answer first." },
            { x: "Ask which sunscreen they meant, and stay out of the sun meanwhile.", ok: true,
              fb: "Yes. This is a sheet against a label, and neither one can see your face. Read the warning to the person who treated you and ask two things: whether they want sunscreen on your skin as it is today, and which one they had in mind. A hat, and as little sun as you can manage, are for the hours in between." },
          ],
        },
      ],
    },
  ],

  takeaway: [
    "Aftercare is written for one service by the person who performed it. A friend's sheet is about her appointment.",
    "Two instructions from one provider: ask, and wait if waiting breaks neither.",
    "Your sheet outranks a general page. It doesn't outrank a prescription, and no sheet makes an emergency wait.",
  ],

  ask: {
    evelyn: "My aftercare sheet says one thing and I remember you saying another. Here are both, word for word. Which did you mean, and did anything else change for my skin?",
    clinician: "I had a skin treatment this week, and the aftercare sheet says to hold off on retinol. One of my products is prescribed. Should I change how I use it while my skin recovers? Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
  },

  sources: [
    { n: 1, title: "Chemical peels: FAQs", publisher: "American Academy of Dermatology", url: AAD_PEEL_FAQ },
    { n: 2, title: "Microneedling can fade scars, uneven skin tone, and more", publisher: "American Academy of Dermatology", url: AAD_NEEDLING },
    { n: 3, title: "Over-the-Counter Monograph M020: Sunscreen Drug Products for Over-the-Counter Human Use", publisher: "U.S. Food and Drug Administration", url: FDA_MONOGRAPH },
  ],

  // Sources 1 to 3 were opened with curl on 2026-12-14 and the quoted words were read on the page (a second reader
  // reopened all three the same day, the monograph as a PDF). Knowledge files were read in full.
  claims: [
    { id: "12-2.c1",
      text: "One word, three recoveries: what the American Academy of Dermatology (AAD) tells patients to expect after a peel a dermatologist performs [1].",
      was: "No actives for 2 to 3 days after a facial, 3 to 5 after dermaplaning, a week after a peel or microchanneling.",
      kind: "research", source: AAD_PEEL_FAQ, checked: TODAY,
      scope: "Peels performed by dermatologists. AAD, \"What to expect after a chemical peel\": \"Refreshing or lunchtime peel. Healing time: 1 to 7 days.\" \"When to wear makeup: Usually immediately after the peel, but sometimes the next day.\" \"Medium peel. Healing time: 7 to 14 days.\" \"When to wear makeup: After 5 to 7 days, you can wear camouflaging makeup.\" \"Deep peel. Healing time: 14 to 21 days.\" \"When to wear makeup: At least 14 days before you can apply makeup.\"",
      uncertainty: "The AAD's categories describe dermatologists' peels. Which, if any, corresponds to a peel in an esthetician's treatment room is not said, and the lesson says the figures are not the student's schedule. Page shows no date.",
      status: "verified" },
    { id: "12-2.c2",
      text: "For the lightest of them, the American Academy of Dermatology says the skin will be red, and that once the redness goes, scaling may develop and last 3 to 7 days [1].",
      kind: "research", source: AAD_PEEL_FAQ, checked: TODAY,
      scope: "The AAD's \"refreshing or lunchtime peel\": \"Skin will be red. After the redness disappears, scaling may develop, which lasts 3 to 7 days.\"",
      uncertainty: "Given in feedback as what a general page says, and as the reason it cannot answer for the student's own peel.",
      status: "verified" },
    { id: "12-2.c3",
      text: "The Academy's peel page warns that rubbing or scratching skin treated with a chemical peel can cause an infection [1].",
      was: "Pulling flakes leaves dark marks. Let them fall on their own.",
      kind: "research", source: AAD_PEEL_FAQ, checked: TODAY,
      scope: "Peels performed by dermatologists. AAD: \"Rubbing or scratching skin treated with a chemical peel can cause an infection.\"",
      uncertainty: "The old quiz's reason (dark marks) has no source; the AAD's named risks are infection and scarring (verified-facts-b.md, B23.2).",
      status: "verified" },
    { id: "12-2.c4",
      text: "To my own clients after a peel I say \"Let it come off on its own: no picking, no scrubbing, no acids.\"",
      kind: "evelyn", source: CQ_AFTER, checked: TODAY,
      scope: "Her answer to \"My skin is peeling after my peel. What do I do?\", second sentence, verbatim.",
      uncertainty: "Her instruction for her own peels. The same answer gives day counts for peeling, which the lesson does not repeat.",
      status: "verified" },
    { id: "12-2.c5",
      text: "I perform peels, and my own two come with different instructions.",
      kind: "evelyn", source: LIGHT_PEEL, checked: TODAY,
      scope: "Her aftercare notes for the Refresh Peel (light-peel.md) and the Corrective Peel (medium-peel.md) are separate and differ, for example \"no heat, sweat, sun or swimming for 24 to 48 hours\" against \"for 48 hours\". Of the stronger one she writes: \"You go home with specific products and instructions for the week\" (explain-corrective-peel.md).",
      uncertainty: "A first-person summary of two files; not a sentence she wrote. \"Instructions\" and not \"sheets\": nothing in knowledge/ says in what form she hands them over.",
      status: "pending-evelyn" },
    { id: "12-2.c6",
      text: "Even the Academy's tips point back to the provider: use the moisturizer \"as directed,\" follow the \"aftercare instructions\" you were given [1][2].",
      kind: "research", source: AAD_PEEL_FAQ, checked: TODAY,
      scope: "AAD, peels: \"Use the moisturizer as directed to keep your skin moist and supple.\" AAD, microneedling: \"You can further minimize these risks by following your dermatologist’s aftercare instructions.\"",
      uncertainty: "Both pages speak of a dermatologist as the provider. Microneedling page last updated 7/17/23; peel page shows no date.",
      status: "verified" },
    { id: "12-2.c7",
      text: "Avoid letting your phone, dog, hair, or anything else touch your face during this time.",
      kind: "evelyn", source: PROCELL, checked: TODAY,
      scope: "Her typed aftercare for ProCell Microchanneling, under \"90-minute downtime after treatment\", verbatim.",
      uncertainty: "Her instruction for her own service. Quoted to show how specific a sheet can be, not as aftercare for anyone else's treatment.",
      status: "verified" },
    { id: "12-2.c8",
      text: "That line is from the instructions my clients take home after microchanneling, a treatment that makes tiny channels in the skin. It covers the first ninety minutes.",
      kind: "evelyn", source: PROCELL_EXPLAINED, checked: TODAY,
      scope: "Her description of the treatment: \"tiny, controlled channels across the skin\", and \"you go home with the recovery set and post-care instructions\" (explain-procell.md). The ninety minutes: \"90-minute downtime after treatment\" (procell.md).",
      uncertainty: "A first-person sentence she did not write. That the typed aftercare in procell.md is the \"post-care instructions\" clients take home is a fair reading, not something she has said; in what form she hands it over is not written down.",
      status: "pending-evelyn" },
    { id: "12-2.c9",
      text: "A list written for treatments in general would never think of the dog.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A new first-person line about her own sheet.",
      uncertainty: "The observation is the writer's.",
      status: "pending-evelyn" },
    { id: "12-2.c10",
      text: "Ask which they meant, and quote both. If one only asks you to wait longer, waiting breaks neither while they answer.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A rule written for the course: two instructions from the same provider, where one is a permission or a shorter limit and the other a longer limit.",
      uncertainty: "Logic, not a sourced finding. It does not cover two instructions that each ask for an action, which is why the card says to ask. Never applies to an urgent sign.",
      status: "pending-evelyn" },
    { id: "12-2.c11",
      text: "Your sheet. It was written for the service you had.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The lesson plan's rule for this chapter, and the source desk's reading of the AAD pages (verified-facts-b.md, B23.3): instructions from the person who treated you come before a general page, including this course.",
      uncertainty: "A course rule awaiting her approval. It assumes the sheet was written for that service; the lesson teaches the student to check.",
      status: "pending-evelyn" },
    { id: "12-2.c12",
      text: "That is the prescriber's decision. Tell the person who treated you, and call whoever prescribed it the same day.",
      kind: "practice", source: HARD, checked: TODAY,
      scope: "Any prescribed product. Her hard lines hand every prescription question to her personally or to a doctor; the contract allows no instruction to stop or change a prescription. \"The same day\" follows lesson 1-3 (\"call whoever prescribed it the same day\").",
      uncertainty: "The earlier wording (\"The prescription keeps its own directions\") read as an instruction to keep applying a prescribed retinoid to freshly treated skin; this one tells nobody to continue or to stop and sends the question to the prescriber at once. What a client should do in the hours before the prescriber answers is not the course's to say. Her own aftercare notes say \"No actives\" without separating prescribed products. She and a clinician should read this row.",
      status: "pending-evelyn" },
    { id: "12-2.c13",
      text: "Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
      kind: "practice", source: GUIDES, checked: TODAY,
      scope: "The emergency line used in the owner's skin guides and in lessons 3-1 and 3-2, repeated word for word. Lesson 12-3 carries the fuller list with its sources.",
      uncertainty: "Not reviewed by a clinician for this course.",
      status: "pending-evelyn" },
    { id: "12-2.c14",
      text: "The line is real: the FDA's rules for sunscreen labels require it [3].",
      kind: "regulation", source: FDA_MONOGRAPH, checked: TODAY,
      scope: "US sunscreens sold under the over-the-counter monograph. Per verified-facts-a.md A4.11, Monograph M020, section M020.50(d)(1): \"The labeling states “Do not use [bullet] on damaged or broken skin”.\"",
      uncertainty: "The PDF was opened on 2026-12-14 and the paragraph read there. The label does not define damaged or broken skin and does not mention skin after a facial or peel.",
      status: "verified" },
    { id: "12-2.c15",
      text: "The Academy puts failing to protect the skin from the sun first on its list of what raises the risk of infection or scarring after a peel [1].",
      kind: "research", source: AAD_PEEL_FAQ, checked: TODAY,
      scope: "Peels performed by dermatologists. AAD: \"Your risk for developing an infection or scarring increase dramatically if you: Fail to protect your skin from the sun.\" The list continues with wound care, scratching or picking, makeup before the skin heals, and indoor tanning.",
      uncertainty: "The sentence before it on the page blames patients for serious side effects and is not repeated. The same page's care table puts daily sunscreen after the skin heals for its lightest peel, and total avoidance of the sun until then for a medium peel: one more instruction that belongs to its service. Evelyn's own sheets say SPF the next morning; which sunscreen, on which skin, is the question the check sends back to the provider.",
      status: "verified" },
    { id: "12-2.c16",
      text: "The same rules put other protection on the label of a broad-spectrum sunscreen of SPF 15 or higher: less time in the sun, long sleeves, a hat [3].",
      kind: "regulation", source: FDA_MONOGRAPH, checked: TODAY,
      scope: "US sunscreens with a Broad Spectrum SPF value of 15 or higher. Monograph M020, section M020.50(e)(2), under Directions: \"regularly use a sunscreen with a Broad Spectrum SPF value of 15 or higher and other sun protection measures including: [Bullet] limit time in the sun, especially from 10 a.m.-2 p.m. [bullet] wear long-sleeved shirts, pants, hats, and sunglasses\". Evelyn's own light peel notes say \"SPF every morning, hat if you're out.\"",
      uncertainty: "The label lists these beside sunscreen, not in place of it. The lesson offers them only for the hours before the provider answers and does not say they are enough. \"Less time in the sun\" stands for \"limit time in the sun\".",
      status: "verified" },
    { id: "12-2.c17",
      text: "She did, and a printed sheet is usually written for everyone who has that service.",
      kind: "practice", source: LIGHT_PEEL, checked: TODAY,
      scope: "Aftercare handouts in general. Her own aftercare notes are written per service, not per client (knowledge/treatments/*.md).",
      uncertainty: "No general source says how handouts are written, so the sentence is hedged (\"usually\") and waits for her, as someone who writes them. Some providers do write a sheet for one client.",
      status: "pending-evelyn" },
    { id: "12-2.c18",
      text: "An hour ago an esthetician gave you a light chemical peel: an acid solution on your face, watched for a few minutes and taken off.",
      kind: "regulation", source: FDA_PEEL_WARNING, checked: TODAY,
      scope: "A plain description for the invented scene. FDA, on chemical peel products: \"They contain ingredients such as trichloroacetic acid (TCA), glycolic acid, salicylic acid and lactic acid\". The few minutes and the removal follow her account of her own light peel: \"the peel goes on for a few minutes while I watch your skin, then it's neutralized or removed\" (" + PEEL_LIGHT_EXPLAINED + "). The AAD says the dermatologist watches the skin \"to remove the peel at just the right time\".",
      uncertainty: "The peel in the case is invented and nobody's protocol. The FDA sentence is from a warning about peel products sold for home use; the lesson does not repeat the warning here (lessons 4-3 and 7-1 carry it). Page current as of 07/30/2024.",
      status: "verified" },
    { id: "12-2.c19",
      text: "Read the label line to the person who treated you, and ask which product they meant.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A rule written for the course: an aftercare instruction that seems to conflict with a product's own label goes back to whoever wrote the instruction.",
      uncertainty: "Elsewhere the course says a product's printed directions outrank a general order of steps (lesson 3-2). Here neither is ranked above the other: the student asks, and takes the more cautious course while waiting.",
      status: "pending-evelyn" },
    { id: "12-2.c20",
      text: "Silence isn't permission. Ask.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A rule written for the course: something an aftercare sheet does not mention is a question for its writer.",
      uncertainty: "Not from her notes. It never applies to an urgent sign.",
      status: "pending-evelyn" },
    { id: "12-2.c21",
      text: "Whether anything prescribed changes after a treatment is the prescriber's decision: call them the same day.",
      kind: "practice", source: HARD, checked: TODAY,
      scope: "The callout's form of c12, for any prescribed product.",
      uncertainty: "As c12. She and a clinician should read it.",
      status: "pending-evelyn" },
  ],

  approve: [
    "The mismatch is the part to practice on.",
    "She did, and a printed sheet is usually written for everyone who has that service. She may well have adjusted it for you.",
    "That's what I would do. Both instructions came from one person, so she is the only one who can say which she meant.",
    "While you wait, notice that one instruction lets you do something and the other asks you to hold off. Hold off, and you have broken neither.",
    "A halfway answer feels careful, and it tells you nothing about which of the two was meant for your skin.",
    "Hers came from another studio: quite possibly a different product, left on for a different time, and certainly different skin. Her sheet is right about her Saturday.",
    "Your sheet is silent on flaking, and silence isn't disagreement: nothing you were given says to expect it, and nothing says not to.",
    "To my own clients after a peel I say",
    "Your esthetician may want something different, so ask before you touch it.",
    "Neither the friend's sheet nor the dermatology page was written about the service you had.",
    "These are the Academy's figures for its members' peels, not a schedule for yours. I'm not printing mine either: I perform peels, and my own two come with different instructions.",
    "That line is from the instructions my clients take home after microchanneling, a treatment that makes tiny channels in the skin. It covers the first ninety minutes. A list written for treatments in general would never think of the dog.",
    "Where your sheet is less exact, the gaps are questions to ask before you leave the room.",
    "With no appointment of your own, use the invented Saturday and see which lines stay blank.",
    "Ask which they meant, and quote both. If one only asks you to wait longer, waiting breaks neither while they answer.",
    "Your sheet. It was written for the service you had.",
    "Read the label line to the person who treated you, and ask which product they meant.",
    "That is the prescriber's decision. Tell the person who treated you, and call whoever prescribed it the same day.",
    "Silence isn't permission. Ask.",
    "This card ranks instructions, not symptoms. An urgent sign skips the sheet and everyone on it",
    "Read the name of the service into every instruction. If the line you need isn't on your sheet, the person who wrote it is one message away.",
    "Whether anything prescribed changes after a treatment is the prescriber's decision: call them the same day. Questions about pregnancy, breastfeeding or a skin condition go to your doctor. And no sheet makes an emergency wait.",
    "Whoever wrote it knows what state the treatment leaves skin in, and the label doesn't say what counts as damaged or broken. But the sheet never saw this label, and one message to its writer settles it.",
    "None of those needs an answer first.",
    "A hat, and as little sun as you can manage, are for the hours in between.",
    "This is a sheet against a label, and neither one can see your face.",
    "My aftercare sheet says one thing and I remember you saying another. Here are both, word for word. Which did you mean, and did anything else change for my skin?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "counter",
      shot: "The folded sheet. Top-down on the counter, window light from one side. A hand takes a half page, folded in four, out of a bag, unfolds it and smooths it flat. A fingertip comes to rest under the first line, which names the service. Must stay visible: the service name at the head of the sheet, large enough to read on a phone.",
      length: "0:20",
      teaches: "A written aftercare sheet names the service it was written for.",
      needs: ["A prop aftercare sheet with an invented studio name, written for the shot", "Evelyn's consent to film her hands"] },
    { setup: "desk",
      shot: "Quoting both. Top-down on a desk. The prop sheet lies on the left with one line underlined in pencil. On the right a phone shows a mock message being typed that quotes the sheet's line and then the remembered one. The hand stops typing and the frame holds on the two sentences. Must stay visible: the underlined line on paper and the same words on the screen.",
      length: "0:30",
      teaches: "When two instructions came from one person, the question goes back to that person with both quoted.",
      needs: "A phone with a mock message thread, no real names or numbers" },
    { setup: "desk",
      shot: "One word, three recoveries. Top-down on a printed copy of the table from this lesson with the American Academy of Dermatology named as the source. A pencil touches the makeup cell of each row in turn, top to bottom, resting two seconds on each. Even daylight, no shadow of the hand across the numbers.",
      length: "0:25",
      teaches: "Treatments that share a name can have very different aftercare.",
      needs: "A printed sheet set from the table in this lesson, with the source named on the sheet" },
    { setup: "sink",
      shot: "A sheet against a label. Close, at counter height beside the sink. A hand turns an unbranded prop sunscreen tube to its back panel and a fingertip stops under the warning about damaged or broken skin. The other hand brings the prop aftercare sheet into the frame so that its sunscreen line sits beside the tube. Hold on both. Must stay visible: both lines, sharp.",
      length: "0:25",
      teaches: "A sheet and a product label can disagree, and the person who wrote the sheet is the one to ask.",
      needs: ["A prop tube with a Drug Facts panel written for the shot, no brand", "The prop aftercare sheet"] },
    { setup: "treatment-room",
      shot: "Before you leave the room. Three-quarter angle on a small table beside the treatment chair, soft window light. A client's hand fills in a card in pencil, line by line, while a second pair of hands holds the aftercare sheet open beside it and points to one line. No faces. Must stay visible: the card's blank last line, left for a question.",
      length: "0:35",
      teaches: "The time to find the gaps in a sheet is before you leave the room.",
      needs: ["A printed card set from the try block in this lesson", "Written consent from anyone whose hands appear", "Her approval to film in the treatment room"] },
  ],

  changed: "The old card gave one recovery timetable for every service, taken from Evelyn's instructions for her own treatments and printed as general rules; the new lesson gives no timetable and is a case in which two instructions disagree, with the AAD's three peel recoveries as evidence and a card for deciding whose instruction stands. The plan's one card per service in her words was not built, because the chapter is meant to serve a client of any professional and each of her cards needs her sign-off service by service; one line of her microchanneling aftercare is quoted as an example. The student keeps a filled-in aftercare card.",
};
