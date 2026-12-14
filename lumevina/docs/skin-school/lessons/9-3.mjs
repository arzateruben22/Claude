// Skin School, lesson 9-3: a demonstration the student runs with a white envelope and their own phone.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// No photograph appears in this lesson and none is asked for: the student's pictures stay on their phone. The on-page
// demonstration is the contract's `light` measure (one card under a warm bulb, a cool bulb and a window).
// The old card set a clock ("It fades in months", a photo "every four weeks"), said heat darkens melasma and named a
// sunscreen as best for a condition. None of that is here. What it had right, comparing photos in the same light, is
// the whole lesson. The before-and-after pair in the check is invented and says so.
// Evelyn's words: "close-up photos in natural light" (her consultation notes) and "sun is what brings dark spots back"
// (routine.md), both inside quotation marks. The envelope held in the frame is the writer's device and is in `approve`.
//
// Saved work lives under these block ids: two-lights, measure-light, my-recipe, check.

const CONSULT = "knowledge/treatments/explained/explain-consultations.md";
const ROUTINE = "knowledge/routine.md";
const HARD = "knowledge/hard-lines.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const PM_SEO = "https://pubmed.ncbi.nlm.nih.gov/20923467/";
const PM_MAAMARI = "https://pubmed.ncbi.nlm.nih.gov/35551417/";
const PM_VANGEEL = "https://pubmed.ncbi.nlm.nih.gov/31678332/";
const AAD_PICTURES = "https://www.aad.org/public/fad/digital-health/taking-pictures-skin";
const AAD_ABCDE = "https://www.aad.org/public/diseases/skin-cancer/abcdes-melanoma";
const TODAY = "2026-12-14";

export default {
  id: "9-3",
  title: "The same thing under two lights",
  format: "demonstration",
  minutes: 13,
  skill: "Take a comparison photo you can trust, and recognize when a change came from the camera.",
  dek: "Two photos of one face can disagree while the skin stays the same. Photograph a white envelope in two rooms, then set up one photo you can repeat.",
  lede: "Find a plain white envelope. Take it to the bathroom, hold it at arm's length under the light you get ready by, and photograph it. Walk to your brightest window, turn so the daylight falls on the envelope, and photograph it again. Put the two pictures side by side. That is one envelope.",

  body: [
    {
      type: "try",
      id: "two-lights",
      title: "One envelope, two rooms",
      x: "Look at the pair before you read on. Printer paper works too, and if you can't get up, the card below runs the same experiment.",
      fields: [
        { id: "pair", label: "The two envelopes", kind: "choice", opts: ["Differ in color", "Differ in brightness", "Differ in both", "Match"] },
        { id: "words", label: "The difference, in my words", kind: "text" },
      ],
      done: "you've seen two photos of one object disagree, or found that yours agree.",
    },

    { type: "measure", kind: "light" },

    { type: "p",
      x: "The envelope didn't change between rooms. The light did, and then the camera made its own decision about what counts as white, a setting called white balance. In one lab test on a chart of colors, skin tones among them, measurements were most accurate under daylight-like light with the camera's white balance held fixed [1]. A phone left on automatic usually resets it for every shot. If your two envelopes nearly match, your phone corrected well this time. It was still doing arithmetic on your picture." },

    { type: "p",
      x: "Now put a cheek where the envelope was. The light and the camera that changed the paper work on a mark too, and on the skin around it. In one study of 104 before-and-after pairs that eyelid surgeons posted online, about one in six pairs differed in brightness by more than ten percent [2]. The study doesn't say anyone meant it." },

    { type: "p",
      x: "Clinics that compare photographs over months don't trust a casual pair either. One international panel calls standardizing the lighting, the background and the position \"essential\" for photographs that can be compared over time [3]. When I can't see your skin in person, what I look at is \"close-up photos in natural light.\"" },

    {
      type: "steps",
      title: "One photo you can repeat",
      items: [
        { h: "Bare skin.", x: "Take makeup off where you'll photograph. If that leaves the skin irritated, let it settle first [4]." },
        { h: "Window light, on the skin.", x: "Dermatologists' first choice is bright natural light through a window, on the area and not from behind you [4]." },
        { h: "A plain wall behind.", x: "One color, with no people, animals or objects behind you [4]." },
        { h: "Filters off.", x: "All of them. The screen should show what you see without the camera [4]." },
        { h: "Three shots.", x: "One wide, to show where. One of the mark with the skin around it. One close, with a coin or a ruler beside the mark. Check each for focus [4]." },
        { h: "The envelope.", x: "One extra frame with it held beside the mark. It is your witness." },
      ],
      note: "Steps one to five come from the American Academy of Dermatology (AAD), written for photos a dermatologist will read. The envelope is this lesson's addition.",
    },

    { type: "p",
      x: "A comparison needs a second photo that copies the first: same window, same hour, same wall, same distance, envelope in hand. On how often to take one, the AAD's answer is to ask your dermatologist [4], and I won't set a schedule either." },

    {
      type: "mistake",
      what: "The before taken at night in the bathroom, the after six weeks later by a car window, and the difference credited to a serum.",
      why: "You take the first photo when you're worried and the second when you're hopeful. Neither time are you thinking about the lamp.",
      fix: "Look at the envelope before the skin. If its white changed, the light or the camera changed, and the pair can't settle anything about the mark. If it matches, the pair is worth a look.",
    },

    {
      type: "callout",
      kind: "limit",
      h: "What a fair pair still can't tell you",
      items: [
        "What a mark is. Naming it takes a doctor who can examine you.",
        "Why it changed. Six weeks moved the season too, and in my notes \"sun is what brings dark spots back.\"",
        "Whether angle, distance and focus matched. The envelope vouches only for light and color.",
      ],
    },

    {
      type: "callout",
      kind: "doctor",
      h: "When the photos show a real change",
      x: "A mark that is bigger between two fair photos, or has changed shape or color, is a doctor's appointment. So is one that itches or bleeds [5]. Book it now, and bring both photos and their dates. Don't take a third to be sure.",
    },

    {
      type: "try",
      id: "my-recipe",
      title: "Write your photo recipe",
      x: "Set up once by your brightest window and write down what you did, so the next photo can copy it. No mark needed. The photo stays on your phone: this course never asks to see it.",
      fields: [
        { id: "window", label: "Which window, what time of day", kind: "text" },
        { id: "place", label: "Where I stand, which way I face", kind: "text" },
        { id: "wall", label: "What is behind me", kind: "text" },
        { id: "distance", label: "How far the phone is", kind: "text" },
        { id: "witness", label: "My white object, where I hold it", kind: "text" },
        { id: "date", label: "Date of the first photo", kind: "text" },
      ],
      done: "someone else could take the same photo of you from these notes.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "A brand's before and after (invented). Before: the wall behind her is cream. After: the same wall is bright white, and her whole face is lighter, mark included.",
          opts: [
            { x: "The product lightened the mark.",
              fb: "It may have. This pair can't show it. The wall got lighter too, and nobody put serum on the wall. When the background changes along with the skin, the light or the camera changed." },
            { x: "I can't tell. The wall changed too.", ok: true,
              fb: "Yes. The wall is the envelope in this picture: something that shouldn't change, and did. That doesn't prove the product failed, or that anyone cheated. It means the pair isn't evidence." },
            { x: "The photos were faked.",
              fb: "Nothing here shows intent. In the study of surgeons' own photos, about one in six pairs differed in brightness by more than ten percent, and the authors didn't claim anyone meant it [2]. Careless is enough." },
          ],
        },
        {
          ask: "Your own pair, six weeks apart, of a mark your doctor has examined: same window, hour and wall. The envelope matches. The mark looks a little lighter.",
          opts: [
            { x: "It's working. Order another bottle.",
              fb: "The comparison is fair, so the change deserves to be taken seriously. What it can't tell you is why. The season moved six weeks too, and so did everything else in your life. One fair pair is a reason to keep going as you are. It is not a receipt for the product." },
            { x: "It may have lightened. The photos can't say why.", ok: true,
              fb: "Yes. You've earned \"may have lightened,\" which is more than a casual pair can support. Write it down beside the date, and show the pair at your next visit." },
            { x: "Photos lie. It means nothing.",
              fb: "You did the work that makes these two worth trusting: one window, one hour, one wall, a white that matches. Distrust is for the pairs that skipped it." },
          ],
        },
        {
          ask: "A third session, same setup. The envelope matches. The mark is larger than in the first photo, and its outline has changed.",
          opts: [
            { x: "Book a doctor and bring the photos.", ok: true,
              fb: "Yes. This is what the method is for. A fair comparison that shows growth or a new outline is not something to keep documenting [5]." },
            { x: "Take another next month to be sure.",
              fb: "You are already sure enough. The envelope matched, so the change is not the lamp. A month from now a doctor will ask when you first saw it change, and the answer will be a month ago." },
            { x: "It's probably the angle.",
              fb: "It could be, and a doctor can tell you so in one visit. A possible explanation is not a reason to wait on a mark that looks larger in a fair photo [5]." },
          ],
        },
      ],
    },

    { type: "p",
      x: "A photo with no words is half a record. The description from <a href=\"skin-school/lesson/9-1/\">lesson 9-1</a> is the other half. Date them both." },
  ],

  takeaway: [
    "The light and the camera are in every photo. Check them before you believe a difference.",
    "A comparison needs a copy: same window, same hour, same wall, same distance, a white witness.",
    "A fair pair can show that a mark changed. It can't say what the mark is, or why.",
  ],

  ask: {
    evelyn: "Here are two photos taken at the same window, with my notes on each. What do you see, and what would you want to see in person?",
    clinician: "These two dated photos were taken in the same light. The mark looks different to me in this way. Should it be examined? A mark that has grown or changed shape or color, or that itches or bleeds, should be seen promptly.",
  },

  sources: [
    { n: 1, title: "Better understanding of digital photography for skin color measurement: with a special emphasis on light characteristics (abstract)", publisher: "Skin Research and Technology, 2011, on PubMed", url: PM_SEO },
    { n: 2, title: "Quantitative analysis of preoperative and postoperative photographs posted on social media by oculoplastic surgeons (abstract)", publisher: "Ophthalmic Plastic and Reconstructive Surgery, 2022, on PubMed", url: PM_MAAMARI },
    { n: 3, title: "Standardizing serial photography for assessing and monitoring vitiligo: a core set of international recommendations (abstract)", publisher: "Journal of the American Academy of Dermatology, 2020, on PubMed", url: PM_VANGEEL },
    { n: 4, title: "How to take pictures of your skin for your dermatologist", publisher: "American Academy of Dermatology", url: AAD_PICTURES },
    { n: 5, title: "What to look for: ABCDEs of melanoma", publisher: "American Academy of Dermatology", url: AAD_ABCDE },
  ],

  // Sources 1 to 3 are in research/verified-facts-b.md (B26.1, B26.3, B26.4); their abstracts were read again on
  // 2026-12-14 through the NCBI E-utilities service on www.ncbi.nlm.nih.gov. No full text was opened.
  // Source 4 is not in the research files, which say public guidance on photographing skin was "not searched for": it
  // was found in the AAD's own page list and opened with curl on 2026-12-14. Source 5 was opened the same day.
  claims: [
    { id: "9-3.c1",
      text: "The light did, and then the camera made its own decision about what counts as white, a setting called white balance.",
      kind: "practice", source: PM_SEO, checked: TODAY,
      scope: "How a digital camera records color. The 2011 study compares \"the fixed vs. custom WB of a digital camera\" (WB is white balance) and finds that it changes measured skin color.",
      uncertainty: "The abstract supports that light and white balance change recorded color. The plain-language description of what white balance is comes from general knowledge and was not sourced.",
      status: "pending-source" },
    { id: "9-3.c2",
      text: "In one lab test on a chart of colors, skin tones among them, measurements were most accurate under daylight-like light with the camera's white balance held fixed [1].",
      kind: "research", source: PM_SEO, checked: TODAY,
      scope: "A technical study with a tungsten lamp, filters, a color chart and one digital camera. Abstract: \"The accuracy of color measurement was improved when using light with a proper color temperature conversion filter. The skin colors from color charts could be measured more accurately using a fixed WB.\" Conclusion: the filter \"that produced daylight-like light from the tungsten lamp was the best choice when combined with fixed WB\".",
      uncertainty: "Abstract only. One camera, in 2011, not a phone, and the colors measured were squares on a color chart grouped as skin colors; the sentence now says so (it read \"measuring skin colors from photographs\"). The abstract adds that measuring skin itself \"was easy and possible with our method\" and gives no result for it.",
      status: "verified" },
    { id: "9-3.c3",
      text: "A phone left on automatic usually resets it for every shot. If your two envelopes nearly match, your phone corrected well this time.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "Phone cameras in their default mode: the room's light varies, and the camera adjusts white balance for each shot unless it is locked.",
      uncertainty: "General knowledge about phone cameras. No source was opened for it (two PubMed searches by the checking desk on 2026-12-14 found nothing usable), and phones differ, so the sentence says \"usually\". The lesson's first exercise accepts either result for that reason.",
      status: "pending-source" },
    { id: "9-3.c4",
      text: "In one study of 104 before-and-after pairs that eyelid surgeons posted online, about one in six pairs differed in brightness by more than ten percent [2].",
      kind: "research", source: PM_MAAMARI, checked: TODAY,
      scope: "104 posts of eyelid surgery photographs by 35 surgeons on one social platform over four months. Abstract: \"17.3% (18/104) of postings were found to have a greater than 10% difference in luminosity\". It also reports differences in magnification, patient position, sharpness and color.",
      uncertainty: "Abstract only. Eyelid surgery, not skin care, and \"in the periocular region\". The study does not say the differences were deliberate or how much they changed what a viewer concluded; the lesson says so. The platform is not named in the course.",
      status: "verified" },
    { id: "9-3.c5",
      text: "One international panel calls standardizing the lighting, the background and the position \"essential\" for photographs that can be compared over time [3].",
      was: "It fades in months: compare photos in the same light every four weeks.",
      kind: "research", source: PM_VANGEEL, checked: TODAY,
      scope: "A consensus of vitiligo experts for clinic and research photography. Abstract: \"Standardization of this photographic process is essential to achieve useful, high-quality, and comparable photographs over time.\" Its guidelines cover \"background color, lighting, position marking, scales, materials, instruments\".",
      uncertainty: "Abstract only; the protocol itself was not read. Written for one condition and for clinics, not for people photographing themselves. The sentence before it in the lesson (clinics \"don't trust a casual pair either\") is the writer's inference from this consensus, and is in the approve list. \"Same light\" in the old card is supported; \"fades in months\" and \"every four weeks\" are not, and were cut.",
      status: "verified" },
    { id: "9-3.c6",
      text: "When I can't see your skin in person, what I look at is \"close-up photos in natural light.\"",
      kind: "evelyn", source: CONSULT, checked: TODAY,
      scope: "Her description of a consultation: \"I look at your skin (in person, or close-up photos in natural light for a virtual one)\".",
      uncertainty: "Five words quoted. The sentence around them is the writer's, in her first person, and is in the approve list.",
      status: "verified" },
    { id: "9-3.c7",
      text: "Take makeup off where you'll photograph. If that leaves the skin irritated, let it settle first [4].",
      kind: "research", source: AAD_PICTURES, checked: TODAY,
      scope: "Opened with curl on 2026-12-14. AAD: \"Remove any makeup or nail polish that you've applied to the area you want your dermatologist to examine.\" And: \"If your skin looks irritated afterward, let the discoloration or other signs of irritation disappear before you take pictures.\"",
      uncertainty: "Written by the AAD for photos sent to a dermatologist. Page last updated 7/20/23.",
      status: "verified" },
    { id: "9-3.c8",
      text: "Dermatologists' first choice is bright natural light through a window, on the area and not from behind you [4].",
      was: "In daylight: brown or red? Scattered or matching?",
      kind: "research", source: AAD_PICTURES, checked: TODAY,
      scope: "AAD: \"Natural, bright light, such as that coming in through a window. It works best.\" And: \"Light that shines on the area you want to photograph. The light shouldn't come from behind you.\"",
      uncertainty: "The AAD allows a desk lamp, book light or flashlight when bright natural light isn't available. The research desk's photography studies say only to keep the light the same; \"daylight\" as the standard rests on this page and on Evelyn's own phrase.",
      status: "verified" },
    { id: "9-3.c9",
      text: "One color, with no people, animals or objects behind you [4].",
      kind: "research", source: AAD_PICTURES, checked: TODAY,
      scope: "AAD: \"Neutral, one-color background.\" And: \"Stand in front of a solid-colored (one color throughout) wall or door.\" And: \"Make sure that you don't see any people, animals, or objects in the background.\"",
      uncertainty: "The lesson's envelope is deliberately in the frame for one extra shot; the AAD's steps do not include it.",
      status: "verified" },
    { id: "9-3.c10",
      text: "All of them. The screen should show what you see without the camera [4].",
      kind: "research", source: AAD_PICTURES, checked: TODAY,
      scope: "AAD: \"Open your camera app and make sure that all your camera filters are turned off (disabled).\" And: \"What you see on the screen should clearly show what you see without the camera.\"",
      uncertainty: "Some phones smooth or brighten faces by default under names other than \"filter\"; the lesson does not go into settings, which differ by phone.",
      status: "verified" },
    { id: "9-3.c11",
      text: "One wide, to show where. One of the mark with the skin around it. One close, with a coin or a ruler beside the mark. Check each for focus [4].",
      kind: "research", source: AAD_PICTURES, checked: TODAY,
      scope: "The AAD's three photos: an \"Orientation shot\" that shows where the concern is on the body, a \"Comparison shot\" that shows \"both your concern and unaffected skin around that concern\", and a \"Closeup shot\", where \"it can be helpful to show your dermatologist the size of a spot or rash by placing a coin, pencil eraser, or ruler next to it.\"",
      uncertainty: "The AAD suggests more than one picture of each. The focus check is the AAD's too: \"When taking pictures, check each photo to make sure it's in focus\".",
      status: "verified" },
    { id: "9-3.c12",
      text: "One extra frame with it held beside the mark. It is your witness.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The writer's device, proposed for Evelyn: a plain white object in the frame, so two photos can be checked against something that did not change. It follows the plan's \"same neutral object under two lights\".",
      uncertainty: "No source recommends a white envelope. Clinical protocols use color charts and scales (sources 1 and 3). A matching white shows the light and the camera's color were alike; it does not check angle, distance or focus, and the limits card now says so (c22). The note under the steps calls the envelope \"this lesson's addition\": the draft said \"The envelope is mine\", which claimed as hers a device that appears nowhere in knowledge/.",
      status: "pending-evelyn" },
    { id: "9-3.c13",
      text: "On how often to take one, the AAD's answer is to ask your dermatologist [4]",
      was: "Take a progress photo today. Check again in four weeks.",
      kind: "research", source: AAD_PICTURES, checked: TODAY,
      scope: "AAD, under \"How often should you take pictures of your skin?\": \"you need to ask your dermatologist how often to take pictures. Your dermatologist can provide you with a recommendation that is right for you.\"",
      uncertainty: "The old four-week interval has no source. A 2026 scoping review found almost no research on whether photographs help people keep to skin treatment at all (verified-facts-b B26.5); the lesson does not claim they do.",
      status: "verified" },
    { id: "9-3.c21",
      text: "and I won't set a schedule either.",
      kind: "script", source: CONSULT, checked: TODAY,
      scope: "A new first-person line. Her notes on how often to book a consultation, and on when results show, are unanswered (\"not answered yet\").",
      uncertainty: "Not her words. She may in fact give her own clients an interval for photographs; nothing in knowledge/ says either way.",
      status: "pending-evelyn" },
    { id: "9-3.c22",
      text: "Whether angle, distance and focus matched. The envelope vouches only for light and color.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A limit of the envelope, added by the checking desk from the writer's own note on c12. The recipe (same window, wall and distance) and the AAD's focus check cover what the envelope cannot.",
      uncertainty: "Logic, not a finding. A white object can also photograph as pure white in two different exposures; the lesson does not go into that.",
      status: "pending-evelyn" },
    { id: "9-3.c14",
      text: "If its white changed, the light or the camera changed, and the pair can't settle anything about the mark. If it matches, the pair is worth a look.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The reasoning behind the envelope: an object that did not change is a check on everything that could.",
      uncertainty: "Logic, not a finding. A large change might still show through a poor pair, but the pair cannot establish it, so the line says \"can't settle anything\" (it said \"can tell you nothing\").",
      status: "pending-evelyn" },
    { id: "9-3.c15",
      text: "in my notes \"sun is what brings dark spots back.\"",
      was: "Pigment is slow. Here's how to keep it from coming back.",
      kind: "evelyn", source: ROUTINE, checked: TODAY,
      scope: "Her answer to \"Anything you always say about sunscreen\": \"every active makes you burn more easily, and sun is what brings dark spots back.\"",
      uncertainty: "Her words to her own clients. Used here to say that a season can change a photo, not as advice on preventing anything. The first draft set a sentence from the AAD's melasma page beside it (people with that condition report darker patches in summer); the checking desk cut it, because the point needs one example and a diagnosed condition is not the student's to match themselves against. The old card's \"Heat darkens melasma too\" has no source (verified-facts-b B18.5) and its sunscreen quiz was condition advice: both stay out.",
      status: "verified" },
    { id: "9-3.c17",
      text: "A mark that is bigger between two fair photos, or has changed shape or color, is a doctor's appointment. So is one that itches or bleeds [5]. Book it now, and bring both photos and their dates.",
      kind: "research", source: AAD_ABCDE, checked: TODAY,
      scope: "Opened with curl on 2026-12-14. AAD: \"If you notice any new spots on your skin, spots that are different from others, or spots that are changing, itching or bleeding, make an appointment to see a board-certified dermatologist.\" The same page lists a spot \"changing in size, shape, or color\".",
      uncertainty: "\"Book it now\" is the course's wording, the same as lesson 9-1's (the draft said \"and soon\"); the AAD's own word for a pigmented spot changing in size, shape or color is \"immediately\". Evelyn's own notes say the same of a patch that is \"new, growing, uneven or changing\" (knowledge/concerns/dark-spots.md). Not reviewed by a clinician for this course.",
      status: "verified" },
    { id: "9-3.c18",
      text: "The photo stays on your phone: this course never asks to see it.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "The course as specified: no selfie is asked for (section 11) and a student's work is saved in their own browser only (section 4).",
      uncertainty: "True of the course as built. If Evelyn later offers to look at photos in a consultation, that is a separate service with its own terms.",
      status: "verified" },
    { id: "9-3.c19",
      text: "The light and the camera that changed the paper work on a mark too, and on the skin around it.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The step from the envelope to skin: the same light and the same camera processing apply to everything in the frame.",
      uncertainty: "The writer's inference, supported in general by source 1 (light and white balance change measured skin color). How much a given mark shifts in a given photo is not known.",
      status: "pending-evelyn" },
    { id: "9-3.c20",
      text: "What a mark is. Naming it takes a doctor who can examine you.",
      kind: "practice", source: HARD, checked: TODAY,
      scope: "Her hard lines hand to her \"anything where someone asks what's wrong with their skin from a photo\", and say \"Never say what someone's skin condition is\". The research desk found no source that a photograph can be used to tell what a mark is (verified-facts-b, B26).",
      uncertainty: "Dermatologists do use photographs in telemedicine, as the AAD's page says; that is a clinician reading them, with a history, not a student or a course.",
      status: "pending-evelyn" },
  ],

  approve: [
    "It was still doing arithmetic on your picture.",
    "The light and the camera that changed the paper work on a mark too, and on the skin around it.",
    "Clinics that compare photographs over months don't trust a casual pair either.",
    "When I can't see your skin in person, what I look at is \"close-up photos in natural light.\"",
    "What a mark is. Naming it takes a doctor who can examine you.",
    "The envelope. One extra frame with it held beside the mark. It is your witness.",
    "Steps one to five come from the American Academy of Dermatology (AAD), written for photos a dermatologist will read. The envelope is this lesson's addition.",
    "A comparison needs a second photo that copies the first: same window, same hour, same wall, same distance, envelope in hand.",
    "On how often to take one, the AAD's answer is to ask your dermatologist [4], and I won't set a schedule either.",
    "You take the first photo when you're worried and the second when you're hopeful. Neither time are you thinking about the lamp.",
    "Look at the envelope before the skin. If its white changed, the light or the camera changed, and the pair can't settle anything about the mark. If it matches, the pair is worth a look.",
    "Six weeks moved the season too, and in my notes \"sun is what brings dark spots back.\"",
    "Whether angle, distance and focus matched. The envelope vouches only for light and color.",
    "A mark that is bigger between two fair photos, or has changed shape or color, is a doctor's appointment. So is one that itches or bleeds [5]. Book it now, and bring both photos and their dates. Don't take a third to be sure.",
    "The photo stays on your phone: this course never asks to see it.",
    "One fair pair is a reason to keep going as you are. It is not a receipt for the product.",
    "Here are two photos taken at the same window, with my notes on each. What do you see, and what would you want to see in person?",
  ],

  // Proposals only. Nothing has been filmed. One phone, one window, one envelope.
  shoot: [
    { setup: "sink",
      shot: "The envelope under the bathroom light. Camera locked off at chest height facing the mirror wall, only the vanity light on, no daylight in the room. One hand holds a plain white envelope at arm's length, flat to the lens, for five seconds. Shot on a phone left on automatic, and not color corrected in the edit. Must stay visible: the whole envelope and a strip of the wall behind it.",
      length: "0:10",
      teaches: "Under the bulb she gets ready by, a white envelope does not photograph white.",
      needs: ["A plain white envelope with nothing printed on it", "The same phone for every shot in this lesson, with no filter and no editing", "Evelyn's consent to film her hand"] },
    { setup: "counter",
      shot: "The same envelope by the window. The same hand and the same envelope, now a step from the brightest window, turned so daylight falls on the paper and the window is behind the camera. Held five seconds. In the edit the two shots sit side by side as stills, uncorrected, for six seconds.",
      length: "0:20",
      teaches: "One envelope, photographed twice a minute apart, gives two different whites.",
      needs: ["The envelope and phone from the first shot", "A note in the caption that neither still was adjusted"] },
    { setup: "counter",
      shot: "Where the light comes from. Wide enough to see a person standing by the window from the side. She faces the window, phone in hand, then turns her back to it so her face falls into shadow, then turns to face it again. No close-up of skin. Must stay visible: the window, and which way she is facing.",
      length: "0:20",
      teaches: "The light should fall on the skin being photographed and not come from behind it.",
      needs: ["Evelyn's consent to appear, or a stand-in who has agreed to", "A plain wall on the room side"] },
    { setup: "counter",
      shot: "The witness in the frame. Close on a forearm resting on a plain towel by the window, with the envelope laid beside it so both are in one frame. A coin is set next to a freckle without covering it. Hold six seconds. No face, and no client's skin.",
      length: "0:15",
      teaches: "The white object and the size object share the frame with the skin, so every later photo can be checked against them.",
      needs: ["A coin", "The envelope", "Evelyn's consent to film her own forearm, and a mark on it she is comfortable showing"] },
    { setup: "desk",
      shot: "The recipe on paper. Top-down on a small card. A hand writes five short lines in pencil: the window, the hour, where to stand, the distance, the date. Even daylight, no shadow of the hand across the writing. Must stay visible: all five lines.",
      length: "0:30",
      teaches: "The setup is written down once, so the second photo can copy the first.",
      needs: ["A blank card and a pencil"] },
  ],

  changed: "The old free card said pigment \"fades in months\", set a photo every four weeks, said heat darkens melasma and named a sunscreen as best for a condition; no source supports the clock or the heat, and the rest is advice about a condition. Its one sound idea, comparing photos in the same light, is now the whole lesson: a demonstration the student runs with a white envelope and their own phone, the contract's light measure, and the AAD's steps for photographing skin.",
};
