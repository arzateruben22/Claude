// Skin School, lesson 1-1: a demonstration at the sink, matched to the skin-layers figure.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// Evelyn has said nothing about skin anatomy (knowledge/school/module-1.md is empty, and research/knowledge.md,
// section 3, lists "Skin basics, type: [NONE]"). So every fact here comes from a reference that was opened, and every
// first-person line is a script for her: see `approve`. No line is presented as something she has said.
//
// Cut on purpose from the old card: "about four weeks" for skin renewal, "judge a routine after a month" and
// "about pH 5". The first has no source, the second is a results clock, and none of the three gave the student
// anything to do. The old summary ("Skin keeps water in and the world out") is kept as the model sentence.
//
// Saved work lives under these block ids: guess, my-sentence, check.

const SP_EPIDERMIS = "https://pubmed.ncbi.nlm.nih.gov/29262154/";
const SP_MOISTURIZERS = "https://pubmed.ncbi.nlm.nih.gov/31424755/";
const SP_HISTOLOGY = "https://pubmed.ncbi.nlm.nih.gov/30726010/";
const SP_CORNEUM = "https://pubmed.ncbi.nlm.nih.gov/30020671/";
const NORLEN = "https://pubmed.ncbi.nlm.nih.gov/9341970/";
const WARNER = "https://pubmed.ncbi.nlm.nih.gov/12542533/";
const AAD_CONTACT = "https://www.aad.org/public/diseases/eczema/types/contact-dermatitis/causes";
const KAREKLAS = "https://pubmed.ncbi.nlm.nih.gov/23302867/";
const FDA_BOTH = "https://www.fda.gov/cosmetics/cosmetics-laws-regulations/it-cosmetic-drug-or-both-or-it-soap";
const FIGURES = "docs/skin-school/figures/README.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const CONTRACT = "docs/skin-school/CONTRACT.md";
const OLD = "docs/school/curriculum.js";
const TODAY = "2026-12-14";

export default {
  id: "1-1",
  title: "Start with a wet hand",
  format: "demonstration",
  minutes: 8,
  skill: "Explain in one everyday sentence what the outermost layer of your skin does.",
  dek: "Ten seconds under the tap, then a drawing of what the tap can't show. You leave with one sentence of your own about the thin layer everything on your shelf meets first.",
  lede: "This one starts at a sink. In a minute I'll ask you to hold the back of one hand under the tap for ten seconds, then watch what the water does before you reach for the towel. It is the closest look most of us get at the outermost layer of our skin doing its job. If there's no sink where you are, a glass of water will do. First, a guess.",

  body: [
    {
      type: "try",
      id: "guess",
      title: "Before the tap goes on",
      x: "Pick one. You'll check it yourself in a minute, and a wrong guess costs nothing.",
      fields: [
        { id: "guess", label: "Ten seconds of cool water on the back of my hand will mostly", kind: "choice",
          opts: ["Sit on top and run off", "Soak in", "Some of each", "No idea"] },
      ],
      done: "one is picked.",
    },

    {
      type: "steps",
      title: "Ten seconds at the sink",
      items: [
        { h: "Hold one hand under cool water and count to ten.", x: "The back of the hand only, in good light." },
        { h: "Lift it out and tilt it.", x: "Before the towel, watch where the water goes: beads, a thin film, a run toward the wrist." },
        { h: "Pat it dry.", x: "One pat, with a dry towel." },
        { h: "Look at the towel.", x: "Then at the back of your hand again." },
      ],
      note: "Cool water and no soap, so the only thing you're watching is the water.",
    },

    { type: "p",
      x: "I can't see your hand, so I won't tell you what the water did on it. The towel I can guess at. On most hands, most of those ten seconds of water ends up there or down the drain: skin does not take it in the way a sponge takes a spill. That is the skin's outermost layer at work, and it works the other way too, keeping your own water from leaving. Skin regulates how much of the body's water is released into the air around it [1], and this layer is the main barrier that keeps that balance [2]." },

    {
      type: "fig",
      name: "skin-layers",
      cap: "A section through skin, drawn for teaching and not to scale. The band marked at the top is the part the water touched, and the part anything from your shelf meets first.",
      alt: "A drawn section through skin in three layers. At the top is the thin epidermis, with its outermost layer marked as where what you put on acts first. Below it is the thicker dermis, holding a hair follicle, an oil gland and a small vessel. At the bottom is the subcutaneous layer, which is mostly fat.",
    },

    { type: "p",
      x: "The drawing shows what a tap can't. Skin has three main layers: the epidermis on top, the dermis beneath it, and under both a layer that is mostly fat [1][3]. The band marked at the top of the epidermis is its outermost layer: this lesson's subject. Lesson 1-3 looks inside it. Here I only want its job." },

    {
      type: "ref",
      title: "The outermost layer, in four lines",
      rows: [
        { k: "Made of", v: "Flat cells that have reached their final stage, with fats packed between them [4]." },
        { k: "Keeps out", v: "It is the body's first line of defense against the outside world [4]. Skin as a whole is the first barrier against germs, ultraviolet light, chemicals and injury [1]." },
        { k: "Keeps in", v: "Water. It helps skin hold enough to stay flexible and not crack [2][4]." },
        { k: "Short of water", v: "Old cells stay joined and build up, which shows as dry, flaky skin [2]." },
      ],
      note: "From medical reference summaries, in plain words. They describe skin in general, not yours.",
    },

    { type: "p",
      x: "Barrier is the right word, and seal would be the wrong one. In one laboratory study, pieces of this layer left in water swelled, mostly in thickness, and had finished swelling by ninety minutes [5]. In another, hours of water exposure pulled apart the layered fats between the cells [6]. Dermatologists describe the everyday version: dip your hands in water throughout the day, nearly every day, and the water itself can strip away the skin's protective barrier [7]." },

    {
      type: "mistake",
      what: "Calling skin a sponge: \"my face drank that right up.\"",
      why: "A lotion disappears as you rub it in, and fingertips wrinkle in the bath. Soaking in looks like the thing skin does.",
      fix: "Say what you saw and stop there: \"it spread, and now I can't see it.\" Out of sight is not the same as deep. The wrinkles aren't plain waterlogging either: they are an active response, controlled by the nervous system [8]. Start any sentence about this layer with the barrier, then add the exceptions.",
    },

    {
      type: "callout",
      kind: "limit",
      h: "What a wet hand cannot tell you",
      items: [
        "How well your own outermost layer is doing its job.",
        "Where a product goes once you can no longer see it.",
        "Whether a cream \"works in the deeper layers.\" In US law, a product intended to affect the structure or any function of the body is a drug, even if it is sold as a cosmetic [9]. A box can't tell you which side its claim falls on.",
      ],
    },

    {
      type: "try",
      id: "my-sentence",
      title: "Your sentence",
      x: "One sentence, in everyday words, as you'd say it to a ten-year-old. Here is one, to show the size: \"It keeps my water in and most of the world out.\" Yours should sound like you.",
      fields: [
        { id: "saw", label: "What the water did on the back of my hand", kind: "text" },
        { id: "guess-was", label: "My guess was", kind: "choice", opts: ["Right", "Half right", "Wrong"] },
        { id: "sentence", label: "What the outermost layer of my skin does, in one sentence", kind: "area" },
      ],
      done: "you can say your sentence out loud without looking at the screen.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "After a long bath your fingertips are wrinkled. Your nephew, who is ten, announces that skin is a sponge. Which reply is closest to what the outermost layer does?",
          opts: [
            { x: "\"You're right. It soaked up the bath.\"",
              fb: "It looks that way, which is why the sponge idea lasts. Two things it misses. The wrinkles come from his nervous system, not from the water alone [8]. And a sponge isn't trying to keep anything out, while this layer is the body's first line of defense [4]." },
            { x: "\"No. Skin is waterproof. Nothing got in.\"",
              fb: "Right about the job, too strong on the claim. In a laboratory soak, pieces of this layer swelled with water [5], and dermatologists say hands dipped in water through the day, nearly every day, can lose their protective barrier to the water itself [7]. A barrier slows things down. It doesn't stop everything." },
            { x: "\"More wall than sponge. It kept most of the bath out, though a long soak gets some water into the top of it.\"", ok: true,
              fb: "Yes. Barrier first, exception second, in words a ten-year-old can carry. If he asks about the wrinkles, the answer is better than the sponge story: his nervous system did that [8]." },
          ],
        },
        {
          ask: "A cream's box says it \"works deep in the dermis.\" With the drawing in mind, what can you say?",
          opts: [
            { x: "Deeper sounds better, so that's a point in its favor.",
              fb: "It is written to read that way. Look at the drawing again: the dermis is the second layer down, and anything you put on meets the outermost band first. The box gives you no way to check that trip. US law adds a reason for care: a product intended to affect the structure or any function of the body is a drug [9], and the box doesn't say which side of that line its claim sits on." },
            { x: "It can't be true. Nothing gets past the outermost layer.",
              fb: "Too far the other way. This layer is a barrier, not a seal: water gets into it in a long soak [5]. How far this cream travels is a fact the box doesn't give you, and I can't supply it either." },
            { x: "I know where it starts: the outermost layer. The box doesn't show how far it gets.", ok: true,
              fb: "That is as much as the evidence in your hands supports, and it is a complete answer. If the claim matters to your decision, the maker can be asked what it rests on." },
          ],
        },
      ],
    },
  ],

  takeaway: [
    "The outermost layer is the body's first line of defense and the keeper of the skin's water.",
    "A barrier is not a seal: long or constant soaking gets water in and can wear the barrier down.",
    "Out of sight is not the same as deep. Say what you saw.",
  ],

  ask: {
    evelyn: "Here is my one sentence about what the outermost layer of skin does. What would you add, or take out?",
    clinician: "My skin stays dry, cracked or flaky whatever I put on it, or products that used to be fine now burn or sting. What could be behind that?",
  },

  sources: [
    { n: 1, title: "Anatomy, Skin (Integument), Epidermis (StatPearls, updated June 8, 2024)", publisher: "StatPearls Publishing, summary in the PubMed record", url: SP_EPIDERMIS },
    { n: 2, title: "Moisturizers (StatPearls, updated February 12, 2024)", publisher: "StatPearls Publishing, summary in the PubMed record", url: SP_MOISTURIZERS },
    { n: 3, title: "Histology, Skin (StatPearls, updated May 1, 2023)", publisher: "StatPearls Publishing, summary in the PubMed record", url: SP_HISTOLOGY },
    { n: 4, title: "Histology, Stratum Corneum (StatPearls, updated November 14, 2022)", publisher: "StatPearls Publishing, summary in the PubMed record", url: SP_CORNEUM },
    { n: 5, title: "Stratum corneum swelling. Biophysical and computer assisted quantitative assessments", publisher: "Archives of Dermatological Research, 1997 (PubMed abstract)", url: NORLEN },
    { n: 6, title: "Hydration disrupts human stratum corneum ultrastructure", publisher: "Journal of Investigative Dermatology, 2003 (PubMed abstract)", url: WARNER },
    { n: 7, title: "Eczema types: Contact dermatitis causes", publisher: "American Academy of Dermatology", url: AAD_CONTACT },
    { n: 8, title: "Water-induced finger wrinkles improve handling of wet objects", publisher: "Biology Letters, 2013 (PubMed abstract)", url: KAREKLAS },
    { n: 9, title: "Is It a Cosmetic, a Drug, or Both? (Or Is It Soap?)", publisher: "U.S. Food and Drug Administration", url: FDA_BOTH },
  ],

  // The AAD and FDA pages were opened with curl on 2026-12-14 and the quoted words read on the page. The seven PubMed
  // records were read as citation and abstract through the NCBI E-utilities service (the PubMed web pages answer with a
  // browser check); for the four StatPearls chapters that means the opening summary only, not the chapter.
  claims: [
    { id: "1-1.c1",
      text: "Skin regulates how much of the body's water is released into the air around it [1], and this layer is the main barrier that keeps that balance [2].",
      was: "Skin keeps water in and the world out. Here's how.",
      kind: "research", source: SP_EPIDERMIS, checked: TODAY,
      scope: "Human skin in general. StatPearls, Epidermis: \"This organ also regulates temperature and the amount of water released into the environment.\" StatPearls, Moisturizers: \"The stratum corneum, the outermost layer of the epidermis, is the primary physiologic barrier of the skin and is of critical importance in maintaining water balance.\"",
      uncertainty: "Read from the chapters' opening summaries in the PubMed records, not the chapters. Neither says how well any one person's skin does this.",
      status: "verified" },
    { id: "1-1.c2",
      text: "On most hands, most of those ten seconds of water ends up there or down the drain: skin does not take it in the way a sponge takes a spill.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "What a student is likely to see in ten seconds at a sink. The lesson plan asks for the wet-hand demonstration; this sentence is the writer's everyday observation, put in Evelyn's first person for her to confirm.",
      uncertainty: "No source was opened for ten seconds of water on a hand. The laboratory soaks cited later ran ninety minutes and longer. A student may see a film, not beads, on freshly washed skin, and the lesson does not tell them what they saw.",
      status: "pending-evelyn" },
    { id: "1-1.c3",
      text: "Skin has three main layers: the epidermis on top, the dermis beneath it, and under both a layer that is mostly fat [1][3].",
      was: "The epidermis on top is where home care works; the dermis below holds collagen, oil and blood.",
      kind: "research", source: SP_HISTOLOGY, checked: TODAY,
      scope: "Human skin in general. StatPearls, Histology, Skin: \"There are three main layers of skin: the epidermis, the dermis, and the hypodermis (subcutaneous fat).\" StatPearls, Epidermis: \"The skin has 3 layers—the epidermis, dermis, and hypodermis\".",
      uncertainty: "What sits in the dermis (the old card's \"collagen, oil and blood\") is not in any summary read. The figure's own labels (fibers, glands, vessels) rest on a review that the figure's author read through a fetch tool; see docs/skin-school/figures/README.md.",
      status: "verified" },
    { id: "1-1.c4",
      text: "Flat cells that have reached their final stage, with fats packed between them [4].",
      kind: "research", source: SP_CORNEUM, checked: TODAY,
      scope: "The stratum corneum. StatPearls: it \"is made up of corneocytes, which are anucleated keratinocytes that have reached the final stage of keratinocyte differentiation\" and \"These flat cells organize in a brick-and-mortar formation within a lipid-rich extracellular matrix.\"",
      uncertainty: "Summary only. Bricks and mortar is a model; lesson 1-3 uses it and says so.",
      status: "verified" },
    { id: "1-1.c5",
      text: "It is the body's first line of defense against the outside world [4]. Skin as a whole is the first barrier against germs, ultraviolet light, chemicals and injury [1].",
      kind: "research", source: SP_CORNEUM, checked: TODAY,
      scope: "StatPearls, Stratum Corneum: \"the stratum corneum is the first line of defense for the body, serving an essential role as a protective skin barrier against the external environment.\" StatPearls, Epidermis: skin \"serves as the body's initial barrier against pathogens, ultraviolet (UV) light, chemicals, and mechanical injury.\"",
      uncertainty: "The second sentence is said of the skin's structure as a whole, which is why the card says \"skin as a whole\".",
      status: "verified" },
    { id: "1-1.c6",
      text: "Water. It helps skin hold enough to stay flexible and not crack [2][4].",
      kind: "research", source: SP_CORNEUM, checked: TODAY,
      scope: "StatPearls, Stratum Corneum: \"The stratum corneum aids in hydration and water retention, which prevents skin cracking\". StatPearls, Moisturizers: \"Water allows for the increased flexibility of the tissues\".",
      uncertainty: "Neither summary says what any product does for this.",
      status: "verified" },
    { id: "1-1.c7",
      text: "Old cells stay joined and build up, which shows as dry, flaky skin [2].",
      kind: "research", source: SP_MOISTURIZERS, checked: TODAY,
      scope: "StatPearls, Moisturizers: \"Below a critical water concentration, the corneodesmosomal connections remain intact, which results in a build-up of corneocytes and the appearance of dry, flaky skin.\"",
      uncertainty: "One mechanism for flaking, from a summary. Flaking has other causes, some of them medical; the lesson's clinician question covers skin that stays dry or flaky.",
      status: "verified" },
    { id: "1-1.c8",
      text: "In one laboratory study, pieces of this layer left in water swelled, mostly in thickness, and had finished swelling by ninety minutes [5].",
      kind: "research", source: NORLEN, checked: TODAY,
      scope: "Norlén, Emilson and Forslind 1997 (abstract): stratum corneum pieces from the breast region of 20 women, in distilled water. \"The swelling was most pronounced in the thickness dimension and was complete after 90 min of water immersion\". Thickness rose by 26.3% on average at 20 degrees C.",
      uncertainty: "Isolated pieces in a laboratory, not a hand in a basin, and one study. The abstract gives no figure for shorter times.",
      status: "verified" },
    { id: "1-1.c9",
      text: "In another, hours of water exposure pulled apart the layered fats between the cells [6].",
      kind: "research", source: WARNER, checked: TODAY,
      scope: "Warner, Stone and Boissy 2003 (abstract): \"extended water exposure leads to extensive disruption of stratum corneum intercellular lipid lamellae\"; exposure for 4 or 24 hours gave \"a 3- or 4-fold expansion of the stratum corneum thickness\".",
      uncertainty: "The authors' address in the record is a consumer products company's laboratory. The exposures were 4 and 24 hours, far longer than a bath; the abstract does not say what happens in minutes.",
      status: "verified" },
    { id: "1-1.c10",
      text: "Dermatologists describe the everyday version: dip your hands in water throughout the day, nearly every day, and the water itself can strip away the skin's protective barrier [7].",
      kind: "research", source: AAD_CONTACT, checked: TODAY,
      scope: "AAD, on irritant contact dermatitis: \"if you dip your hands in water throughout the day and do this nearly every day, the water can strip away your skin’s protective barrier.\" Page last updated 12/14/20.",
      uncertainty: "\"Can\", and it describes frequent, repeated exposure. The AAD goes on to name the skin disease this may lead to; the lesson does not, and diagnoses nothing.",
      status: "verified" },
    { id: "1-1.c11",
      text: "The wrinkles aren't plain waterlogging either: they are an active response, controlled by the nervous system [8].",
      kind: "research", source: KAREKLAS, checked: TODAY,
      scope: "Hairless skin of the hands and feet under water. Kareklas, Nettle and Smulders 2013 (abstract): \"The formation of these wrinkles is known to be an active process, controlled by the autonomic nervous system.\" A 2014 paper (PubMed 24416318, abstract read) agrees: \"Wrinkling is a sympathetic nervous system-dependent process\".",
      uncertainty: "What the wrinkles are for is disputed: the 2013 study found wrinkled fingers handled wet objects faster, and the 2014 study found no difference. The lesson says nothing about purpose. \"Plain\" is the hedge: the abstracts say the wrinkling is nerve-controlled, not that water plays no part.",
      status: "verified" },
    { id: "1-1.c12",
      text: "In US law, a product intended to affect the structure or any function of the body is a drug, even if it is sold as a cosmetic [9].",
      was: "The surface is slightly acidic, about pH 5. Anything deeper is medical, not a facial.",
      kind: "regulation", source: FDA_BOTH, checked: TODAY,
      scope: "US law. FDA: the FD&C Act defines drugs, in part, as \"articles (other than food) intended to affect the structure or any function of the body of man or other animals\", and \"Certain claims may cause a product to be considered a drug, even if the product is marketed as if it were a cosmetic.\" Content current as of 09/11/2024.",
      uncertainty: "A product can be both a cosmetic and a drug. FDA says intended use is established from claims, consumer perception and ingredients together, so a reader cannot always tell from a box which side a product falls on: the callout now says so in its last sentence, and the lesson does not say any product breaks the law. The FDA page does not say that a claim about deeper layers is a structure-or-function claim; the lesson sets the two side by side and draws no conclusion from one to the other. The old pH line was cut, not replaced.",
      status: "verified" },
    { id: "1-1.c13",
      text: "The band marked at the top is the part the water touched, and the part anything from your shelf meets first.",
      kind: "script", source: FIGURES, checked: TODAY,
      scope: "The caption for the skin-layers figure, following the line drawn into it (\"what you put on acts here first\"), which the figure's notes flag as new wording for Evelyn to check.",
      uncertainty: "Plain logic: it is the layer a product touches. \"First\" is the hedge; the caption does not say nothing goes further.",
      status: "pending-evelyn" },
    { id: "1-1.c14",
      text: "It keeps my water in and most of the world out.",
      was: "Skin keeps water in and the world out. Here's how.",
      kind: "script", source: OLD, checked: TODAY,
      scope: "The model sentence in the last exercise. It is the old lesson's summary, kept because the references support it, with \"most of\" added.",
      uncertainty: "A plain-words version of the StatPearls summaries, offered as an example and not as Evelyn's own sentence.",
      status: "pending-evelyn" },
    { id: "1-1.c15",
      text: "If the claim matters to your decision, the maker can be asked what it rests on.",
      kind: "practice", source: CONTRACT, checked: TODAY,
      scope: "Makers of cosmetics in general. The course lists \"the maker\" among the people who can answer a question about a product (contract, section 4).",
      uncertainty: "No outside source was opened for this. Whether a maker answers, and how well, varies.",
      status: "pending-source" },
    { id: "1-1.c16",
      text: "Below it is the thicker dermis, holding a hair follicle, an oil gland and a small vessel.",
      kind: "research", source: FIGURES, checked: TODAY,
      scope: "The alt text of the skin-layers figure, describing what is drawn in the dermis. The figure's notes give a review as the source for fibers, glands and vessels in the dermis.",
      uncertainty: "The figure's author read that review through a fetch tool and nobody has compared the passages with the page; the notes ask for it to be treated as pending. That an oil gland opens into a hair follicle was drawn from general anatomy, with no quoted sentence. A reviewer who knows histology should look once.",
      status: "pending-source" },
  ],

  approve: [
    "This one starts at a sink. In a minute I'll ask you to hold the back of one hand under the tap for ten seconds, then watch what the water does before you reach for the towel.",
    "It is the closest look most of us get at the outermost layer of our skin doing its job.",
    "Pick one. You'll check it yourself in a minute, and a wrong guess costs nothing.",
    "Hold one hand under cool water and count to ten. The back of the hand only, in good light.",
    "Lift it out and tilt it. Before the towel, watch where the water goes: beads, a thin film, a run toward the wrist.",
    "Pat it dry. One pat, with a dry towel.",
    "Look at the towel. Then at the back of your hand again.",
    "Cool water and no soap, so the only thing you're watching is the water.",
    "I can't see your hand, so I won't tell you what the water did on it. The towel I can guess at.",
    "On most hands, most of those ten seconds of water ends up there or down the drain: skin does not take it in the way a sponge takes a spill.",
    "That is the skin's outermost layer at work, and it works the other way too, keeping your own water from leaving.",
    "The band marked at the top is the part the water touched, and the part anything from your shelf meets first.",
    "Lesson 1-3 looks inside it. Here I only want its job.",
    "Barrier is the right word, and seal would be the wrong one.",
    "Say what you saw and stop there: \"it spread, and now I can't see it.\" Out of sight is not the same as deep.",
    "Start any sentence about this layer with the barrier, then add the exceptions.",
    "How well your own outermost layer is doing its job.",
    "Where a product goes once you can no longer see it.",
    "One sentence, in everyday words, as you'd say it to a ten-year-old. Here is one, to show the size: \"It keeps my water in and most of the world out.\" Yours should sound like you.",
    "A barrier slows things down. It doesn't stop everything.",
    "How far this cream travels is a fact the box doesn't give you, and I can't supply it either.",
    "If the claim matters to your decision, the maker can be asked what it rests on.",
    "Here is my one sentence about what the outermost layer of skin does. What would you add, or take out?",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "sink",
      shot: "The dry hand. Camera locked off above the basin, looking down at about forty-five degrees, window light from one side and the overhead light off. One hand comes into frame, back up, fingers relaxed, and holds still for three seconds. Must stay visible: the whole back of the hand from knuckles to wrist, with the fine lines in focus.",
      length: "0:08",
      teaches: "What the skin looks like before anything touches it, so there is something to compare with.",
      needs: ["Evelyn's consent to film her hands", "A plain basin with no product or brand in frame"] },
    { setup: "sink",
      shot: "Ten seconds of water, at normal speed and in one take. Same frame. The tap runs cool and thin; the back of the hand goes under it for a counted ten, then lifts and tilts toward the wrist. Keep the sound of the water and no music. Must stay visible: the water arriving, and where it goes when the hand tilts.",
      length: "0:20",
      teaches: "The whole action once, so the viewer can copy it at their own sink.",
      needs: "Cool water only, so no steam on the lens. No soap in frame" },
    { setup: "sink",
      shot: "The tilt again, closer. A second angle from the side at the level of the hand, with the window behind the camera so drops catch the light. Hold on the back of the hand for five seconds after it tilts. No slow motion. Show whatever the water does on the day; nothing is rubbed on the hand beforehand to make it bead.",
      length: "0:12",
      teaches: "Where to look in the three seconds before the towel: at the water still on the skin.",
      needs: "A second take if the first is out of focus. The hand is left as it is" },
    { setup: "sink",
      shot: "The towel. Back in the first frame. A white towel pats the hand dry once and is laid flat beside the basin, damp patch up, where the lens can see it. The hand rests beside it, dry again.",
      length: "0:15",
      teaches: "Most of the water went to the towel, not into the hand.",
      needs: "A plain white towel, dry at the start" },
    { setup: "desk",
      shot: "The hand beside the drawing. Top-down on a printed copy of the skin-layers figure in even daylight. A hand rests beside the page, back up. A pencil touches the back of the hand, then the marked band at the top of the drawing, then moves down through the two layers under it without writing anything. Must stay visible: every label on the drawing.",
      length: "0:25",
      teaches: "The band at the top of the drawing is the surface that was under the tap.",
      needs: ["A print of docs/skin-school/figures/skin-layers.svg", "A proposed voice-over for Evelyn, to be written from this lesson once she has approved its wording"] },
  ],

  changed: "The old two-minute card listed anatomy, said new cells reach the surface \"in about four weeks\" and told the student to judge a routine after a month; no source opened gives four weeks (published estimates run from 39 to 48 days) and no results clock follows from cell renewal, so both are cut, along with the pH figure. The new lesson is a ten-second demonstration at the sink matched to the skin-layers figure, with every fact tied to a reference that was opened. It keeps the old summary, that skin keeps water in and the world out, as the model for the one sentence the student writes and saves.",
};
