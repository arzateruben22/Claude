// Skin School, lesson 7-2: facial massage and the tools sold for it. A reading: one made-up box of claims, read
// against the published studies, and massage kept as something to try for how it feels.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// Evelyn has written nothing about massage technique (knowledge/school/module-7.md is empty; the only mention is her
// first-visit facial in visits.md). The lesson therefore teaches no technique beyond spreading a moisturizer slowly,
// and that one instruction is hers to approve. The old lesson's lymph, direction and "always use an oil" lines are
// gone: verified-facts-b B25 found no source for any of them.
// The six studies are cited from their PubMed abstracts, which were fetched again on 2026-12-14 through the NCBI
// E-utilities service and read in full; no full text was opened. The box, the ad and the friend are invented.
// The photograph is Evelyn's own (img/about/evelyn-at-work.webp, used on the site's About section).
//
// Saved work lives under these block ids: the-box (its sentence), try-it, check.

const VISITS = "knowledge/visits.md";
const ACNE = "knowledge/concerns/breakouts-and-acne.md";
const HARD = "knowledge/hard-lines.md";
const WORKBOOK = "docs/skin-school/reference/LumeVina_The_Shelf_Edit.pdf";
const FACTS_B = "docs/skin-school/research/verified-facts-b.md";
const GUIDES = "scripts/journal-articles.mjs";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const PM_REVIEW_2025 = "https://pubmed.ncbi.nlm.nih.gov/41322034/";
const PM_REVIEW_2014 = "https://pubmed.ncbi.nlm.nih.gov/24327764/";
const PM_TRIAL = "https://pubmed.ncbi.nlm.nih.gov/40439289/";
const PM_FLOW = "https://pubmed.ncbi.nlm.nih.gov/30477852/";
const PM_LYMPH = "https://pubmed.ncbi.nlm.nih.gov/28872503/";
const PM_SALON = "https://pubmed.ncbi.nlm.nih.gov/12121555/";
const AAD_ROSACEA = "https://www.aad.org/public/diseases/rosacea/triggers/tips";
const TODAY = "2026-12-14";

export default {
  id: "7-2",
  title: "What facial massage can honestly claim",
  format: "reading",
  minutes: 9,
  skill: "Tell a measured effect of facial massage from a claim that has not been shown, and try massage for how it feels.",
  dek: "Massage is a pleasant part of a facial. The boxes that rollers and stones come in say a good deal more. Read one made-up box against what has been measured.",
  lede: "A stone roller comes in a small box, and the box has a lot to say. Lifts and sculpts. Drains puffiness. Wakes up circulation. A calming ritual. I made this box up, and you have read every line of it somewhere. They are four different kinds of claim, and only one of them is something you can check for yourself by tonight. Before I show you what the studies found, pick.",

  body: [
    {
      type: "case",
      id: "the-box",
      title: "Read the box",
      fiction: "A made-up box for a made-up roller.",
      scene: "<strong>Lifts and sculpts.</strong> <strong>Drains puffiness.</strong> <strong>Wakes up circulation.</strong> <strong>A calming ritual.</strong>",
      steps: [
        {
          ask: "Which line do you think has the most evidence behind it?",
          opts: [
            { x: "Lifts and sculpts.",
              fb: "It is the line that sells the roller, so it ought to be the strongest. One small trial did report a change: 34 women used a roller or a gua sha stone, the flat kind drawn across the skin, for eight weeks, and measurements of facial contour came down by 2 to 3 millimeters in both groups [3]. Nobody in the trial went without, so it can't say what eight weeks and a second round of measuring would have shown anyway. Two reviews of this field, in 2014 and 2025, both called the evidence insufficient [1][2]." },
            { x: "Drains puffiness.",
              fb: "A reasonable guess, because the word comes from medicine. Manual lymphatic drainage is a hands-on technique, and one trial tested it on swelling after jaw surgery, with mixed results [5]. The research check for this course turned up no study of a tool or a massage draining anything from a healthy face. That is not proof it does nothing. It means the box is ahead of the evidence." },
            { x: "Wakes up circulation.",
              fb: "Yes, and it is worth seeing how small a yes it is. In one study, five minutes with a roller raised blood flow in the skin of that cheek for at least ten minutes afterward. Twelve people were measured [4]. Nothing in the study's summary is about how skin looks the next morning." },
            { x: "A calming ritual.",
              fb: "Notice what kind of claim this is. It is about how a few minutes feel, and you can test it tonight without a study. In a 2002 study that followed 142 women after salon facials, 84 of them reported a feeling of freshness and rejuvenation [6]. Whether you would call yours calming is for you to say." },
            { x: "None of them.",
              fb: "Closer than the box would like. One line has a small measurement behind it, blood flow for ten minutes [4], and one is a feeling you can check yourself. The two that sell the roller are the two that have not been shown." },
          ],
        },
      ],
      save: { prompt: "A claim you have seen on a tool, a box or a video. Write it the way you remember it." },
    },

    { type: "p",
      x: "Here is what the published studies measured, and what each measurement leaves open. Count the people behind each line." },

    {
      type: "table",
      cap: "From the abstracts of six published papers. Only the abstracts were read.",
      head: ["Claim", "What was measured", "What it leaves open"],
      rows: [
        ["Circulation", "More blood flow in one cheek for at least 10 minutes. 12 people [4].", "How skin looks afterward."],
        ["Contour", "2 to 3 mm less after 8 weeks. 34 women [3].", "What 8 weeks without massage would have shown."],
        ["A younger look", "Two reviews: evidence insufficient [1][2].", "Whether it works at all."],
        ["Drainage", "Tested on swelling after jaw surgery. Mixed results [5].", "Anything about a healthy face."],
        ["Feeling", "84 of 142 women reported freshness after a salon facial [6].", "Why. Nothing was compared."],
      ],
    },

    { type: "p",
      x: "The 2014 review is the one to keep. It searched for studies of facial exercise, facial massage and face yoga and found nine reports. All nine described a positive result. None had a comparison group, and in most of them success was a matter of opinion, the researchers' own or the patients' [2]. So the reviewers would not say whether any of it works. Nine happy endings and still no answer, because nothing was compared with anything. That gives you one short question for any claim: compared with what?" },

    {
      type: "mistake",
      what: "Taking \"it worked in a study\" to mean \"it works.\"",
      why: "A positive result sounds like proof, and a box has no room to say how small the study was or what it was compared with.",
      fix: "Ask three things of any claim: how many people, measured how, and compared with what. If the last answer is \"with nothing,\" the claim may still be true. It hasn't been shown.",
    },

    { type: "p",
      x: "None of this argues against massage. In my treatment room it is one step of a facial. Enjoying it and believing it reshapes a face are separate things, and nobody has shown the second." },

    { type: "photo",
      src: "img/about/evelyn-at-work.webp",
      alt: "Evelyn, in a white shirt, holds a pair of metal globes against the cheek of a person lying on a treatment table, whose eyes are covered by a mask of pale stone tiles.",
      cap: "Me at work, holding a pair of cooling globes to a cheek. A first-visit facial with me includes \"a targeted mask, massage, LED and cryo globes.\" A photograph can show a step. It can't show what the step does." },

    { type: "p",
      x: "Massage has not been shown to be harmless for everyone, either. In the salon study in the table, about a third of the 142 women had an acne-like breakout in the weeks after facials that combined vigorous massage with creams, steam and a mask [6]. Nothing was compared there, so the study can't say which step was responsible. I take it as a reason to keep a home version gentle and plain." },

    {
      type: "callout",
      kind: "doctor",
      h: "Ask first",
      x: "The American Academy of Dermatology tells people with rosacea to avoid rubbing, scrubbing or massaging their skin [7]. If you have a diagnosed skin condition, broken skin, or skin that was treated recently, whether to massage it is a question for whoever treats it. Burning, a rash or swelling is a doctor's question. Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
    },

    {
      type: "try",
      id: "try-it",
      title: "Try it for what it is",
      x: "Tonight, with clean hands and the moisturizer you already use, take your time spreading it. Flat fingers, slow, and no more pressure than spreading takes. No tool, no extra oil. Skip any spot that is broken or sore, and stop if anything stings.",
      fields: [
        { id: "felt", label: "How it felt, in a few words", kind: "text" },
        { id: "again", label: "Would I do it again for the feeling alone?", kind: "choice", opts: ["Yes", "No", "Not sure yet"] },
        { id: "spend", label: "Before I spend: what would I want a tool to do that my hands don't do now?", kind: "text" },
      ],
      done: "your first answer doesn't borrow a word from a box.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "An ad for another tool, also invented: \"In a four-week trial, 9 in 10 users said their skin looked firmer.\" What does that tell you?",
          opts: [
            { x: "It works. Nine in ten is a lot.",
              fb: "It is a lot, which is why the number is in the ad. Look at what was counted: what users said, after four weeks with something they had been given to try. Nobody is described as using nothing, or using something else, so the tool can't be told apart from four weeks of paying closer attention to their skin." },
            { x: "Nine in ten liked what they saw. It doesn't say why.", ok: true,
              fb: "Yes. It reports what users said, with nothing to compare it against. That can be true and still tell you very little about the tool." },
            { x: "Nothing. Ads lie.",
              fb: "Too far the other way. The sentence may be perfectly accurate. The skill is seeing how little it claims: an opinion, from users, compared with nothing." },
          ],
        },
        {
          ask: "An invented friend has run a stone along her jaw every morning for a month. She says it looks sharper. What is the fair reading?",
          opts: [
            { x: "The stone reshaped her jaw.",
              fb: "It is what she sees, and I wouldn't argue with her mirror. No study has shown it, though. The one trial that measured contour had no group that went without [3], and a month of mornings differ in more ways than the stone." },
            { x: "She's imagining it.",
              fb: "Unkind, and you can't know that. She may be seeing a real difference. What neither of you can tell is what made it." },
            { x: "She sees a difference. Nobody can say what caused it.", ok: true,
              fb: "Yes. Her observation is hers, and it counts. The cause is the open part: one person, one month and nothing to compare against can't separate the stone from everything else that changed. If she enjoys the five minutes, that reason needs no study." },
          ],
        },
      ],
    },

    { type: "p",
      x: "If you tried it tonight and liked it, you now hold the one claim on the box that stands without a footnote." },
  ],

  takeaway: [
    "Measured: more blood flow in one cheek for at least ten minutes after rolling. Reshaping and draining have not been shown.",
    "Ask of any claim: how many people, measured how, compared with what?",
    "Massage for how it feels needs no study. With a diagnosed condition, broken or freshly treated skin, ask first.",
  ],

  ask: {
    evelyn: "I like massaging my face at home. Is there anything about my skin or my products that should make me go easier, or skip it?",
    clinician: "I have rosacea, eczema or another diagnosed skin condition. Is it all right to massage my face, or to use a roller or a stone on it?",
  },

  sources: [
    { n: 1, title: "Efficacy of Conservative Techniques for Mechanical Facial Rejuvenation: A Systematic Review (Aesthetic Surgery Journal Open Forum, 2025), abstract", publisher: "PubMed, U.S. National Library of Medicine", url: PM_REVIEW_2025 },
    { n: 2, title: "The effectiveness of facial exercises for facial rejuvenation: a systematic review (Aesthetic Surgery Journal, 2014), abstract", publisher: "PubMed, U.S. National Library of Medicine", url: PM_REVIEW_2014 },
    { n: 3, title: "Comparative Effects of Facial Roller and Gua Sha Massage on Facial Contour, Muscle Tone, and Skin Elasticity: Randomized Controlled Trial (Journal of Cosmetic Dermatology, 2025), abstract", publisher: "PubMed, U.S. National Library of Medicine", url: PM_TRIAL },
    { n: 4, title: "Short- and long-term effects of using a facial massage roller on facial skin blood flow and vascular reactivity (Complementary Therapies in Medicine, 2018), abstract", publisher: "PubMed, U.S. National Library of Medicine", url: PM_FLOW },
    { n: 5, title: "Postoperative Orthognathic Surgery Edema Assessment With and Without Manual Lymphatic Drainage (Journal of Craniofacial Surgery, 2017), abstract", publisher: "PubMed, U.S. National Library of Medicine", url: PM_LYMPH },
    { n: 6, title: "Rejuvenating facial massage: a bane or boon? (International Journal of Dermatology, 2002), abstract", publisher: "PubMed, U.S. National Library of Medicine", url: PM_SALON },
    { n: 7, title: "7 rosacea skin care tips dermatologists recommend", publisher: "American Academy of Dermatology", url: AAD_ROSACEA },
  ],

  // The six PubMed records are in docs/skin-school/research/verified-facts-b.md (B25.1 to B25.6) and were fetched
  // again for this lesson on 2026-12-14 (citation and abstract, through the NCBI E-utilities service). The AAD rosacea
  // line is B25.6 and B20.4.
  claims: [
    { id: "7-2.c1",
      text: "34 women used a roller or a gua sha stone, the flat kind drawn across the skin, for eight weeks, and measurements of facial contour came down by 2 to 3 millimeters in both groups [3].",
      was: "Gentle massage moves fluid and wakes the skin up.",
      kind: "research", source: PM_TRIAL, checked: TODAY,
      scope: "Ahn SH, Hwang UJ, Han HS, and others. J Cosmet Dermatol. 2025;24(6):e70236. Abstract: \"Thirty-four women aged 20-50 years were randomly assigned to facial roller (n = 17) or gua sha (n = 17) groups. Participants performed the designated massage technique for 10 min, five times per week for 8 weeks.\" and \"reductions ranging from 2.23 to 2.40 mm in the gua sha group (p < 0.001 for all measurements) and 2.75-3.26 mm in the facial roller group\".",
      uncertainty: "The upper figure is 3.26 mm; the lesson rounds to \"2 to 3\". The authors conclude that both tools \"effectively improved facial contours\", which is stronger than the two systematic reviews allow. Whether the measurers knew the groups, and whether any change lasted, are not in the abstract. Full text not read. The trial's ten minutes, five times a week is its protocol, not a recommendation, and is not repeated to students.",
      status: "verified" },
    { id: "7-2.c2",
      text: "Nobody in the trial went without, so it can't say what eight weeks and a second round of measuring would have shown anyway.",
      kind: "research", source: PM_TRIAL, checked: TODAY,
      scope: "The same abstract describes two groups, roller and gua sha, compared with each other. It describes no group that did nothing.",
      uncertainty: "Read from the abstract only: if the full paper had an untreated group the abstract would be expected to say so, but that was not confirmed.",
      status: "verified" },
    { id: "7-2.c3",
      text: "Two reviews of this field, in 2014 and 2025, both called the evidence insufficient [1][2].",
      kind: "research", source: PM_REVIEW_2025, checked: TODAY,
      scope: "Seraj SS, Moses O, Kamel Y, and others. Aesthet Surg J Open Forum. 2025;7:ojaf144. Abstract: \"current evidence remains insufficient to establish the efficacy of these mechanical facial rejuvenation techniques with confidence.\" Twelve studies, 321 women; six of facial exercises, four of myofunctional therapy, two of manual massage. Van Borsel J and others. Aesthet Surg J. 2014;34(1):22-7. Abstract: \"The evidence to date is insufficient to determine whether facial exercises are effective for facial rejuvenation.\"",
      uncertainty: "Both reviews are mostly about facial exercises; only two of the twelve studies in the 2025 review were of manual massage. The 2025 abstract also says \"some region-specific aesthetic improvements have been observed\" and that no adverse events were reported.",
      status: "verified" },
    { id: "7-2.c4",
      text: "Manual lymphatic drainage is a hands-on technique, and one trial tested it on swelling after jaw surgery, with mixed results [5].",
      was: "Work from the center outward, then down the neck to the lymph nodes.",
      kind: "research", source: PM_LYMPH, checked: TODAY,
      scope: "Yaedú RYF and others. J Craniofac Surg. 2017;28(7):1816-1820. Abstract: 30 patients after surgery on both jaws; \"treatment group showed faster and greater regression of swelling compared with placebo (P < 0.001). Manual lymphatic drainage was not effective in relieving pain in these patients and nor in edema perception\".",
      uncertainty: "One trial in surgical patients, against a sham of light sliding strokes. \"Mixed\" is our word for measured swelling going down faster while the patients noticed no difference in swelling or pain.",
      status: "verified" },
    { id: "7-2.c5",
      text: "The research check for this course turned up no study of a tool or a massage draining anything from a healthy face.",
      was: "Lymph drains to the nodes at the jaw and neck.",
      kind: "research", source: FACTS_B, checked: TODAY,
      scope: "verified-facts-b B25.5: PubMed searches on 2026-12-14 for facial massage, gua sha, jade roller, facial roller and lymphatic drainage with facial, cosmetic, edema, swelling or aesthetic. The lymphatic results were all about surgery or disease.",
      uncertainty: "A search on one day in one database, abstracts only. A 2023 letter on gua sha, rollers and facial massage in dermatology has no abstract and could not be read. The anatomy of lymph nodes was not looked up and is not taught.",
      status: "verified" },
    { id: "7-2.c6",
      text: "In one study, five minutes with a roller raised blood flow in the skin of that cheek for at least ten minutes afterward. Twelve people were measured [4].",
      kind: "research", source: PM_FLOW, checked: TODAY,
      scope: "Miyaji A, Sugimori K, Hayashi N. Complement Ther Med. 2018;41:271-276. Abstract: \"We measured the facial SkBF change to 5 min massage roller to the right cheek in 12 subjects.\" and \"The short-term massage significantly increased facial SkBF solely in the right cheek for at least 10 min after the massage.\"",
      uncertainty: "Twelve people, one cheek. The same abstract reports a second part, five weeks of daily use in 14 people, which found a stronger response to local heat in that cheek; the lesson does not use it. One author is listed at a company's research center; who paid for the study is not in the abstract. Nothing in it is about appearance, lymph or shape.",
      status: "verified" },
    { id: "7-2.c7",
      text: "In a 2002 study that followed 142 women after salon facials, 84 of them reported a feeling of freshness and rejuvenation [6].",
      kind: "research", source: PM_SALON, checked: TODAY,
      scope: "Khanna N, Datta Gupta S. Int J Dermatol. 2002;41(7):407-10. Abstract: 142 women followed for 12 weeks after facials in three beauty parlours in New Delhi; \"a feeling of freshness and rejuvenation in 84 (59.1%)\".",
      uncertainty: "The facials combined vigorous massage with creams, steaming and a mask; some included comedone extraction. It is not a study of gentle massage at home, and there was no comparison group.",
      status: "verified" },
    { id: "7-2.c8",
      text: "It searched for studies of facial exercise, facial massage and face yoga and found nine reports. All nine described a positive result. None had a comparison group, and in most of them success was a matter of opinion, the researchers' own or the patients' [2].",
      kind: "research", source: PM_REVIEW_2014, checked: TODAY,
      scope: "Van Borsel J, De Vos MC, Bastiaansen K, Welvaert J, Lambert J. Abstract: \"A literature search was performed [...] for the terms facial rejuvenation, facial exercises, facial massage, face building, face yoga [...] Nine reports were identified\"; \"Although positive outcomes were achieved in all 9 studies, none of the studies used a control group and randomization process.\" and \"the effectiveness assessments in most of the studies were purely subjective, carried out by the authors and/or the patients themselves, without blinding.\"",
      uncertainty: "The nine reports were case reports, small series and single-group studies, and the review is titled for facial exercises: how many of the nine involved massage is not in the abstract. \"So the reviewers would not say whether any of it works\" is our summary of \"insufficient to determine\"; \"a matter of opinion\" is ours for \"purely subjective\".",
      status: "verified" },
    { id: "7-2.c9",
      text: "In my treatment room it is one step of a facial.",
      kind: "evelyn", source: VISITS, checked: TODAY,
      scope: "Her description of a first visit: \"a fully customized facial: double cleanse, enzyme exfoliation, extractions, a targeted mask, massage, LED and cryo globes.\" The photo caption quotes the end of the list.",
      uncertainty: "A paraphrase in first person. She has written nothing about massage technique or about what she believes it does.",
      status: "verified" },
    { id: "7-2.c10",
      text: "Me at work, holding a pair of cooling globes to a cheek.",
      kind: "practice", source: "index.html", checked: TODAY,
      scope: "The photograph img/about/evelyn-at-work.webp, used on the site's About section with the alt text \"Evelyn Romero, licensed esthetician and owner of Lumevina Aesthetics Spa, giving a facial with cooling globes\".",
      uncertainty: "The picture has a plain backdrop and does not show which room it is, so the caption no longer says \"my treatment room\". \"Cooling globes\" is the site's wording; that they are the \"cryo globes\" she names is likely and not confirmed. The picture shows the globes, not massage. Whether the person on the table is a client or a model, and whether she has agreed to appear in a paid course, was not checked. Evelyn must confirm before this publishes.",
      status: "pending-evelyn" },
    { id: "7-2.c11",
      text: "about a third of the 142 women had an acne-like breakout in the weeks after facials that combined vigorous massage with creams, steam and a mask [6].",
      was: "Light pressure, never marks. Skip breakouts, broken skin and fresh peels.",
      kind: "research", source: PM_SALON, checked: TODAY,
      scope: "The same 2002 abstract: \"In 47 (33.1%) subjects, an acneiform eruption was observed 3-10 weeks after the facial beauty treatment\" and \"vigorous massaging of the face with creams, steaming (using a hot towel or a steaming gadget), and application of a face mask\".",
      uncertainty: "No comparison group, varied creams, and extraction in some women: the study cannot say which step caused what. One study, one city, 2002.",
      status: "verified" },
    { id: "7-2.c12",
      text: "I take it as a reason to keep a home version gentle and plain.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A first-person line written for her, drawing a cautious conclusion from the 2002 study.",
      uncertainty: "Her view of that study is unknown. The study does not test a gentle version.",
      status: "pending-evelyn" },
    { id: "7-2.c13",
      text: "The American Academy of Dermatology tells people with rosacea to avoid rubbing, scrubbing or massaging their skin [7].",
      kind: "research", source: AAD_ROSACEA, checked: TODAY,
      scope: "People diagnosed with rosacea. AAD: \"Avoid rubbing, scrubbing, or massaging skin with rosacea.\"",
      uncertainty: "Reported and attributed, not advice from the course: a condition is a hard line and the question goes to whoever treats it. Page last updated 4/3/24.",
      status: "verified" },
    { id: "7-2.c14",
      text: "If you have a diagnosed skin condition, broken skin, or skin that was treated recently, whether to massage it is a question for whoever treats it.",
      kind: "practice", source: HARD, checked: TODAY,
      scope: "Her hard lines hand conditions and reactions to her or to a doctor. Her facial aftercare says \"no touching or picking\" for the rest of the day (knowledge/treatments/facials.md).",
      uncertainty: "No source opened addresses massage on broken or freshly treated skin as such. The wording is the writer's.",
      status: "pending-evelyn" },
    { id: "7-2.c15",
      text: "Swelling of the lips, tongue or around the eyes, or trouble breathing, is an emergency: call 911.",
      kind: "practice", source: GUIDES, checked: TODAY,
      scope: "The emergency line already used in the owner's approved skin guides and in lesson 3-2, repeated word for word.",
      uncertainty: "Not reviewed by a clinician for this course.",
      status: "pending-evelyn" },
    { id: "7-2.c16",
      text: "Tonight, with clean hands and the moisturizer you already use, take your time spreading it. Flat fingers, slow, and no more pressure than spreading takes. No tool, no extra oil. Skip any spot that is broken or sore, and stop if anything stings.",
      was: "Always use slip, an oil or rich serum. Never drag dry skin.",
      kind: "script", source: ACNE, checked: TODAY,
      scope: "The only instruction in the lesson, written for her to approve. \"Clean hands\" follows her tip \"Keep your hands clean before applying skincare products.\"",
      uncertainty: "She has given no technique. No source was found for any pressure, direction or length of time, so the lesson gives none. \"No extra oil\" replaces the old lesson's requirement, which sat against her caution about heavy oils and against the AAD's line that oils in products can clog pores (B25.6).",
      status: "pending-evelyn" },
    { id: "7-2.c17",
      text: "Before I spend: what would I want a tool to do that my hands don't do now?",
      kind: "script", source: WORKBOOK, checked: TODAY,
      scope: "The owner's workbook question (page 2, \"Before I spend\": \"What would I want this product to do that nothing I own does now?\"), adapted from a product to a tool.",
      uncertainty: "An adaptation, so not the owner's exact wording.",
      status: "pending-evelyn" },
    { id: "7-2.c18",
      text: "Enjoying it and believing it reshapes a face are separate things, and nobody has shown the second.",
      was: "Which direction do you usually move for lymphatic massage? Outward and down toward the neck.",
      kind: "research", source: FACTS_B, checked: TODAY,
      scope: "verified-facts-b B25.1 to B25.5: two systematic reviews find the evidence insufficient, and the one trial reporting contour change had no untreated group.",
      uncertainty: "\"Nobody has shown\" means not shown in the sources found, which is not the same as shown to be false.",
      status: "verified" },
  ],

  approve: [
    "I made this box up, and you have read every line of it somewhere.",
    "Before I show you what the studies found, pick.",
    "That is not proof it does nothing. It means the box is ahead of the evidence.",
    "Yes, and it is worth seeing how small a yes it is.",
    "Whether you would call yours calming is for you to say.",
    "The two that sell the roller are the two that have not been shown.",
    "The 2014 review is the one to keep.",
    "Nine happy endings and still no answer, because nothing was compared with anything. That gives you one short question for any claim: compared with what?",
    "Ask three things of any claim: how many people, measured how, and compared with what. If the last answer is \"with nothing,\" the claim may still be true. It hasn't been shown.",
    "None of this argues against massage. In my treatment room it is one step of a facial. Enjoying it and believing it reshapes a face are separate things, and nobody has shown the second.",
    "Me at work, holding a pair of cooling globes to a cheek. A first-visit facial with me includes",
    "A photograph can show a step. It can't show what the step does.",
    "I take it as a reason to keep a home version gentle and plain.",
    "If you have a diagnosed skin condition, broken skin, or skin that was treated recently, whether to massage it is a question for whoever treats it. Burning, a rash or swelling is a doctor's question.",
    "Tonight, with clean hands and the moisturizer you already use, take your time spreading it. Flat fingers, slow, and no more pressure than spreading takes. No tool, no extra oil. Skip any spot that is broken or sore, and stop if anything stings.",
    "Before I spend: what would I want a tool to do that my hands don't do now?",
    "It is what she sees, and I wouldn't argue with her mirror.",
    "If she enjoys the five minutes, that reason needs no study.",
    "If you tried it tonight and liked it, you now hold the one claim on the box that stands without a footnote.",
    "I like massaging my face at home. Is there anything about my skin or my products that should make me go easier, or skip it?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "desk",
      shot: "The box, questioned. Top-down on a plain prop box printed with the lesson's four fictional lines. A pencil underlines \"Lifts and sculpts\" and writes \"compared with what?\" beside it, then puts a small tick next to \"A calming ritual\". Window light from the left, no shadow of the hand across the print. Must stay visible: all four lines, start to finish.",
      length: "0:25",
      teaches: "One question sorts a claim: compared with what?",
      needs: ["A prop box with the four fictional lines printed on it, marked as a prop, no real brand", "A pencil"] },
    { setup: "counter",
      shot: "Spreading, slowly. Side-on at counter height, soft daylight. One hand spreads a small amount of plain moisturizer over the back of the other with flat fingers, at about half the usual speed. The skin just ahead of the fingers stays smooth and does not bunch. Hold on the hand for two seconds after the fingers lift. Must stay visible: the skin ahead of the fingers.",
      length: "0:30",
      teaches: "The pressure that spreading takes is all the exercise asks for.",
      needs: ["A plain moisturizer with no brand toward the lens", "Evelyn's consent to film her hands", "Her approval of this as the lesson's only instruction"] },
    { setup: "treatment-room",
      shot: "The step, as she does it. Overhead, locked off, even light. Her hands carry out the massage step of a facial on a model's cheek and jaw the way she ordinarily would, at her own pace, with no narration and no caption about effects. The model's eyes are covered. Must stay visible: both hands and the side of the face they are working on.",
      length: "0:40",
      teaches: "What massage looks like as one step of a facial in a treatment room.",
      needs: ["A model's written consent for use in a paid course", "Evelyn's choice of what to show", "No on-screen text that says what the step does"] },
  ],

  changed: "The old card said massage \"moves fluid\", taught strokes toward the lymph nodes, required an oil and quizzed the direction; none of it has a source, so the new lesson reads a made-up box against six published abstracts and keeps massage as something to try for how it feels. It is a reading with a table, not the short reference the plan proposed, because the skill (telling a measured effect from an untested claim) needs the evidence laid out. A figure of one study drawn with and without a comparison group would teach \"compared with what?\" better than words, and does not exist.",
};
