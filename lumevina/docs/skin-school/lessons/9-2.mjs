// Skin School, lesson 9-2: a claim audit. One invented product page, four claims, three questions.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// The serum, its page, its footnote study, the moisturizer and the market-stall jar in the check, and every price are
// invented and say so where they appear. The serum is called Daily Brightening Serum on purpose: the first draft's name
// ("Tone Correcting Serum") read like the serum Evelyn sells, and the invented page is the one whose claims fall short.
// "Clinically proven" is on the contract's banned list for the course's own voice; here it appears only inside
// quotation marks, as a claim under examination.
// The one real label line is from a serum Evelyn sells ("Targets discoloration", knowledge/products/
// fr-glowtone-corrective.md). It is disclosed as hers, not named, and what she says about it is a script in `approve`.
// The old card's instruction to buy a pair of brighteners is gone, and so is "two work better than one" (no source).
//
// Saved work lives under these block ids: the-pull, my-claim, check, and the shelf block at stage "labels".

const DARK = "knowledge/concerns/dark-spots.md";
const GLOWTONE = "knowledge/products/fr-glowtone-corrective.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const FDA_CLAIMS = "https://www.fda.gov/cosmetics/cosmetics-labeling/cosmetics-labeling-claims";
const AAD_SELECT = "https://www.aad.org/public/everyday-care/skin-care-secrets/anti-aging/selecting-anti-aging-products";
const AAD_FADE = "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/fade-dark-spots";
const FDA_BOTH = "https://www.fda.gov/cosmetics/cosmetics-laws-regulations/it-cosmetic-drug-or-both-or-it-soap";
const FDA_LIGHTENING = "https://www.fda.gov/drugs/drug-safety-communications/fda-works-protect-consumers-potentially-harmful-otc-skin-lightening-products";
const FDA_SKIN_SAFETY = "https://www.fda.gov/consumers/skin-facts-what-you-need-know-about-skin-lightening-products/skin-product-safety";
const AAD_AGE_SPOTS = "https://www.aad.org/public/cosmetic/age-spots-marks/get-rid-spots";
const FDA_WARNS = "https://www.fda.gov/consumers/health-fraud-scams/fda-warns-consumers-skin-products-containing-mercury-andor-hydroquinone";
const TODAY = "2026-12-14";

export default {
  id: "9-2",
  title: "Brighter in 14 days, according to whom?",
  format: "case",
  minutes: 12,
  skill: "Check a brightening claim for its evidence, its time frame and its limits before it goes in your cart.",
  dek: "A made-up serum makes four claims on one page. Ask each for its evidence, its time frame and its limits, and see what is left standing.",
  lede: "The mark has been on your cheek since summer, and tonight a serum for it sits in a cart: Daily Brightening Serum, $46. The serum and the price are invented, and so is everything its page says. One of four lines above the button did the persuading. Before you read anything of mine, find out which.",

  body: [
    {
      type: "case",
      id: "the-pull",
      title: "Which line did the work?",
      fiction: "A fictional product page: serum, claims, study and price are all invented.",
      scene: "<strong>Daily Brightening Serum</strong>, $46. Above the button: \"Visibly fades dark spots in 14 days.\" \"Clinically proven\" with an asterisk. \"With kojic acid and vitamin C.\" \"Stops pigment at the source.\"",
      steps: [
        {
          ask: "Which line put the serum in the cart?",
          opts: [
            { x: "\"In 14 days.\"",
              fb: "A number makes a promise feel measured. Hold on to it, because a number has an owner: someone counted something, on someone, by day fourteen. In a few minutes you'll look for who, and find the page doesn't say." },
            { x: "\"Clinically proven\"",
              fb: "Two words that sound like a laboratory. They came with an asterisk, and the asterisk leads to the only evidence on this page. Follow it before you decide what the two words are worth." },
            { x: "The two ingredients.",
              fb: "The most reasonable pull of the four. These are real ingredients, and dermatologists do name them. What the front leaves out is how much of each is in the bottle, and what this particular bottle did for anyone. An ingredient's reputation and a product's evidence are separate things." },
            { x: "\"At the source.\"",
              fb: "It sounds the most like an explanation, and explanations persuade. It is also the line that sounds most like a drug's job. Keep reading." },
          ],
        },
        {
          ask: "Who has looked at the mark you'd use it on?",
          opts: [
            { x: "A doctor.",
              fb: "Then you have something this page can't give you: a name for the mark, from someone qualified to give it. Take the serum's ingredient list to that person before you buy." },
            { x: "An esthetician.",
              fb: "Good. Someone has seen your skin in person. Put to that person what you're about to put to the page: what should this do, by when, and what would send me to a doctor first?" },
            { x: "Only me.",
              fb: "That is most of us, most of the time, and it changes what the cart is for. You would be treating a mark nobody has identified. For anything that looks like an age spot, the dermatologists' advice is a skin exam before any cream [7]." },
            { x: "No mark. I want an even tone.",
              fb: "Then the headline isn't about your goal at all: it promises something for spots. The line that fits you is in the footnote, where people said their skin looked brighter. Read on with that in mind." },
          ],
        },
      ],
      save: { prompt: "Copy the line that pulled you, word for word." },
    },

    { type: "p",
      x: "The FDA didn't check that page before you did. It doesn't approve cosmetic claims before sale and keeps no list of accepted ones. The law requires them to be truthful and not misleading [1]. So each line is the maker's statement. That doesn't make it false. It makes it answerable: what is your evidence, by when, and within what limits?" },

    { type: "h", x: "Evidence" },

    { type: "p",
      x: "Follow the asterisk to the gray type at the foot of the page: a consumer study, 32 people, four weeks, 81 percent agreeing their skin \"looked brighter.\" The American Academy of Dermatology (AAD) reads \"clinically proven\" on a product to mean it \"was given to consumers to try,\" not that it went through clinical trials [2]. This is the page's only study, and it measured brightness, by opinion, at four weeks. The headline promised dark spots, at two." },

    { type: "p",
      x: "The two ingredients have more behind them. Both are on the AAD's list of ingredients that \"can fade existing dark spots\" [3]. Can, not will, and the list attaches no strength and no number of days. Evidence about an ingredient is not evidence about this bottle." },

    { type: "h", x: "Time frame" },

    { type: "p",
      x: "Nothing on the page supports the fourteen days. The AAD's own figure for a spot a few shades darker than the skin around it is 6 to 12 months, \"usually,\" once the cause has been found and stopped, and years if the color lies deep. It adds that treatment can speed the fading, and gives no figure [3]. Fourteen days may still be true of something: \"visibly\" can mean a small change, in some light. But the number is the maker's to explain." },

    { type: "h", x: "Limits" },

    { type: "p",
      x: "\"Stops pigment at the source\" is the line to read twice. US law sorts cosmetics from drugs by what a product is sold to do, and the FDA's examples of a drug claim include one to \"increase or decrease the production of melanin (pigment) in the skin\" [4]. I can't rule on a product from its page, and neither can you. You can notice when a cosmetic's claim has wandered past how skin looks." },

    { type: "p",
      x: "I hold my own shelf to this. One serum I sell says \"Targets discoloration\" on its label. That names an aim and nothing more. Ask me, and evidence, a time frame and limits are what I owe you." },

    {
      type: "ref",
      title: "Lightening products to put down",
      rows: [
        { k: "Hydroquinone, no prescription", v: "A skin lightener. Sold that way it is illegal in the US, and the FDA advises against using it [5]." },
        { k: "Mercury, by any name", v: "It may be listed as mercurous chloride, calomel, mercuric, mercurio or Hg [6]." },
        { k: "A label you can't check", v: "Handmade, not in English, or missing. The FDA says to avoid all three [6]." },
      ],
      note: "My own avoid list for dark marks includes \"lightening products from the internet.\"",
    },

    {
      type: "mistake",
      what: "Day fourteen passes, the mark is still there, and a second brightener goes on over the first.",
      why: "More feels like effort, and the box did say days.",
      fix: "A product that irritates is on the AAD's list of things that leave dark spots behind, and its advice for dark spots \"begins with sunscreen\" [3]. Before a second bottle is opened, take the claim's question back to the maker, or to someone who can look at the mark.",
    },

    { type: "quote",
      x: "Dark marks fade with time, protection and gentle consistent care, not with force.",
      from: "on what to avoid with dark marks",
      src: DARK },

    {
      type: "callout",
      kind: "doctor",
      h: "Before a brightener, a look",
      x: "The AAD recommends seeing a dermatologist before putting a cream on an age spot, because what looks like one could be skin cancer [7]. A mark that is new, changing, itching or bleeding goes to a doctor, not into a cart. So does any question about melasma, a prescription, pregnancy or breastfeeding.",
    },

    {
      type: "try",
      id: "my-claim",
      title: "Audit one claim of your own",
      x: "One promise on a product you own, or on a page in your cart.",
      fields: [
        { id: "claim", label: "The claim, word for word", kind: "text" },
        { id: "evidence", label: "Evidence on the page", kind: "choice", opts: ["A study, with details", "A phrase", "None"] },
        { id: "time", label: "Time frame, and whose number", kind: "text" },
        { id: "limits", label: "What it leaves out", kind: "text" },
        { id: "question", label: "One question for the maker", kind: "text" },
        { id: "decision", label: "For now it", kind: "choice", opts: ["Stays", "Goes", "Waits"] },
      ],
      done: "you can say what the claim shows, and what it leaves open.",
    },

    {
      type: "check",
      id: "check",
      items: [
        {
          ask: "An invented moisturizer page: \"92% saw a more even tone in 4 weeks.\" Small print: 25 people, judging their own skin.",
          opts: [
            { x: "Strong. That's nine in ten.",
              fb: "Of 25 people, judging their own faces, with nothing to compare against. It is a real finding about how 23 people felt. It can't tell you what a camera or a clinician would have seen, or what the other cream on their shelf would have scored." },
            { x: "Thin, but it shows its working.", ok: true,
              fb: "Yes. That is more than a bare phrase gives, and it lets you ask the next question: compared with what? The page doesn't say whether people using their old moisturizer for a month would have answered the same way." },
            { x: "Worthless. Percentages are marketing.",
              fb: "Too far. This one tells you its size, its length and its judge, which is how you were able to weigh it at all. A claim that shows its working has earned a fairer reading than one that doesn't." },
          ],
        },
        {
          ask: "A relative brings a jar of fade cream from a market stall (invented). Its label is a handwritten sticker, and the ingredients include calomel.",
          opts: [
            { x: "Try it on one small spot.",
              fb: "A patch test asks whether your skin objects. It can't answer this. Calomel is one of the names the FDA gives for mercury [6], and its advice doesn't wait on how your skin reacts." },
            { x: "Don't use it.", ok: true,
              fb: "Yes. A mercury name on the list and a handmade label are two of the FDA's own warning signs [6]. This is the rare jar that needs no audit. If someone has been using it, that is a call to their doctor. For questions, the FDA also gives the Poison Center's number, 1-800-222-1222 [8]." },
            { x: "Ask the seller what's in it.",
              fb: "Asking the maker is usually the right move. Here the label has already answered, and the FDA adds that some illegal products don't list these ingredients at all [6]. Nothing the seller says would change what to do." },
          ],
        },
      ],
    },

    {
      type: "shelf",
      stage: "labels",
      prompt: "Now your shelf. A cart item whose claim you can't account for waits, with a question for its maker. A product you already use and like stays.",
    },
  ],

  takeaway: [
    "A cosmetic claim is the maker's statement. The FDA didn't approve it before it reached you.",
    "Ask for evidence, a time frame and limits. Evidence about an ingredient is not evidence about a bottle.",
    "When a claim runs out, don't add force. Ask the maker, or have the mark looked at.",
  ],

  ask: {
    evelyn: "Here is a product's claim about dark marks, word for word. What would you expect from it on my skin, by when, and what would make you send me to a doctor instead?",
    clinician: "Should this mark be examined before I put a brightening product on it, and is this ingredient list all right alongside what I'm prescribed? A mark that is new, changing, itching or bleeding should be seen promptly.",
  },

  sources: [
    { n: 1, title: "Cosmetics Labeling Claims", publisher: "U.S. Food and Drug Administration", url: FDA_CLAIMS },
    { n: 2, title: "How to select anti-aging skin care products", publisher: "American Academy of Dermatology", url: AAD_SELECT },
    { n: 3, title: "How to fade dark spots in darker skin tones", publisher: "American Academy of Dermatology", url: AAD_FADE },
    { n: 4, title: "Is It a Cosmetic, a Drug, or Both? (Or Is It Soap?)", publisher: "U.S. Food and Drug Administration", url: FDA_BOTH },
    { n: 5, title: "FDA works to protect consumers from potentially harmful OTC skin lightening products", publisher: "U.S. Food and Drug Administration", url: FDA_LIGHTENING },
    { n: 6, title: "Skin Product Safety", publisher: "U.S. Food and Drug Administration", url: FDA_SKIN_SAFETY },
    { n: 7, title: "What can get rid of age spots?", publisher: "American Academy of Dermatology", url: AAD_AGE_SPOTS },
    { n: 8, title: "FDA Warns Consumers of Skin Products Containing Mercury and/or Hydroquinone", publisher: "U.S. Food and Drug Administration", url: FDA_WARNS },
  ],

  // Every source is in research/verified-facts-a.md or -b.md (A2.1, A2.5, B18.2, B18.3, B18.6 to B18.9, B19.7) and was
  // opened again with curl on 2026-12-14; the quoted words were read on the page. Source 8 is B18.9's second page.
  claims: [
    { id: "9-2.c1",
      text: "The FDA didn't check that page before you did. It doesn't approve cosmetic claims before sale and keeps no list of accepted ones. The law requires them to be truthful and not misleading [1].",
      was: "The brighteners with real evidence, and how to pair them.",
      kind: "regulation", source: FDA_CLAIMS, checked: TODAY,
      scope: "Cosmetics sold in the US. FDA: \"The law does not require cosmetic labeling to have FDA approval before cosmetic products go on the market, and FDA does not have a list of approved or accepted claims for cosmetics.\" And: \"Under the law, information on cosmetic labeling, including claims, must be truthful and not misleading.\"",
      uncertainty: "The page speaks for the FDA only, so the lesson no longer says \"no regulator\": the same page says the Federal Trade Commission regulates advertising claims, and nothing opened says what the FTC looks at or when. \"So each line is the maker's statement\" is the writer's summary; the page says FDA can act against companies after the fact. Drugs are different: their claims are set by an approval or a monograph. Content current as of 11/21/2022.",
      status: "verified" },
    { id: "9-2.c2",
      text: "The American Academy of Dermatology (AAD) reads \"clinically proven\" on a product to mean it \"was given to consumers to try,\" not that it went through clinical trials [2].",
      kind: "research", source: AAD_SELECT, checked: TODAY,
      scope: "The AAD's gloss in a tip box: \"\"Clinically proven\" means that the product was given to consumers to try. It does not mean the product underwent clinical trials and received approval from the U.S. Food and Drug Administration (FDA).\"",
      uncertainty: "Not a legal definition, and no FDA page defining the phrase was found. A particular maker may have done more than the gloss allows; the way to find out is to ask for the study. The AAD page is about products sold for aging skin and shows no date.",
      status: "verified" },
    { id: "9-2.c3",
      text: "Both are on the AAD's list of ingredients that \"can fade existing dark spots\" [3].",
      was: "Vitamin C, niacinamide, azelaic and tranexamic acid: two work better than one.",
      kind: "research", source: AAD_FADE, checked: TODAY,
      scope: "\"Both\" are the invented serum's kojic acid and vitamin C. A page written for people with medium to dark skin tones, about products bought without a prescription. The AAD's list: azelaic acid, glycolic acid, kojic acid, a retinoid, vitamin C. \"These ingredients can fade existing dark spots.\"",
      uncertainty: "\"Can\" is as far as the source goes. The list mixes cosmetic ingredients with prescription retinoids. Niacinamide is on no AAD page opened, tranexamic acid appears only as a medicine a dermatologist may prescribe, and \"two work better than one\" has no source: all three were cut. Page last updated 3/10/25.",
      status: "verified" },
    { id: "9-2.c4",
      text: "Can, not will, and the list attaches no strength and no number of days.",
      kind: "research", source: AAD_FADE, checked: TODAY,
      scope: "The AAD's list of five ingredients on its dark spots page. No strength, percentage or time frame is given for any of them.",
      uncertainty: "An absence on one page: the AAD may say more elsewhere, and a dermatologist can. The AAD adds that such a product \"tends to be more effective\" once the cause of the spots is dealt with and the skin is protected from sunlight.",
      status: "verified" },
    { id: "9-2.c5",
      text: "The AAD's own figure for a spot a few shades darker than the skin around it is 6 to 12 months, \"usually,\" once the cause has been found and stopped, and years if the color lies deep.",
      kind: "research", source: AAD_FADE, checked: TODAY,
      scope: "AAD: \"Once what's causing the dark spots or patches is found and stopped, fading can take time. A spot that is a few shades darker than your natural skin color will usually fade within 6 to 12 months. If the color lies deep in your skin, however, fading can take years.\"",
      uncertainty: "The AAD's figure, with its condition and its \"usually\", reported so a fourteen-day claim has something to stand beside. It is not the course's clock and not a promise. It is a figure for fading once the cause has stopped, not for any product, and the page is written for medium to dark skin tones.",
      status: "verified" },
    { id: "9-2.c19",
      text: "It adds that treatment can speed the fading, and gives no figure [3].",
      kind: "research", source: AAD_FADE, checked: TODAY,
      scope: "AAD, the sentence after its 6 to 12 months and its years: \"Treatment can speed up the fading of dark spots and patches.\" No number of days, weeks or months follows it.",
      uncertainty: "Added by the checking desk so the comparison is fair to the invented claim: without it the lesson set a fourteen-day promise beside a figure for untreated fading and left out the page's next sentence. \"Treatment\" on that page begins with sunscreen and runs to prescriptions; it is not a statement about any serum.",
      status: "verified" },
    { id: "9-2.c6",
      text: "US law sorts cosmetics from drugs by what a product is sold to do, and the FDA's examples of a drug claim include one to \"increase or decrease the production of melanin (pigment) in the skin\" [4].",
      kind: "regulation", source: FDA_BOTH, checked: TODAY,
      scope: "US law. FDA: \"Whether a product is a cosmetic or a drug under the law is determined by a product's intended use.\" And, among claims that may cause a product to be considered a drug: \"claims that products will restore hair growth, reduce cellulite, treat varicose veins, increase or decrease the production of melanin (pigment) in the skin, or regenerate cells.\"",
      uncertainty: "A product can be both. The FDA says intended use is established from claims, consumer perception and ingredients together, so a reader cannot always tell from a page which side a product falls on; the lesson says so. Content current as of 09/11/2024.",
      status: "verified" },
    { id: "9-2.c7",
      text: "You can notice when a cosmetic's claim has wandered past how skin looks.",
      kind: "regulation", source: FDA_BOTH, checked: TODAY,
      scope: "The FDA page quotes the law's definition of a cosmetic: articles for \"cleansing, beautifying, promoting attractiveness, or altering the appearance\". A claim to affect the structure or function of the body is a drug claim.",
      uncertainty: "The serum and its claim are invented. Nothing here says any real product is unlawful.",
      status: "verified" },
    { id: "9-2.c8",
      text: "One serum I sell says \"Targets discoloration\" on its label.",
      kind: "label", source: GLOWTONE, checked: TODAY,
      scope: "The label line recorded for a serum on her shelf: \"On the label: Targets discoloration, with Hexa-Bright Complex.\" The product is not named in the lesson and no price is given.",
      uncertainty: "The label was not photographed for this lesson; the line is taken from the knowledge file. Every question about the product in her notes is still unanswered.",
      status: "verified" },
    { id: "9-2.c9",
      text: "That names an aim and nothing more. Ask me, and evidence, a time frame and limits are what I owe you.",
      kind: "script", source: GLOWTONE, checked: TODAY,
      scope: "A new first-person passage in which she applies the lesson's three questions to a product she sells.",
      uncertainty: "She has said nothing about this serum: who it is for, how long it takes, or what it should not be used with. Whether she wants her own product used as the example at all is her decision.",
      status: "pending-evelyn" },
    { id: "9-2.c10",
      text: "Sold that way it is illegal in the US, and the FDA advises against using it [5].",
      was: "Hydroquinone is prescription-only in the US since 2020.",
      kind: "regulation", source: FDA_LIGHTENING, checked: TODAY,
      scope: "\"That way\" is hydroquinone in a skin lightening product sold without a prescription, in the United States. FDA: \"FDA is alerting consumers there are no FDA-approved or otherwise legally marketed OTC skin lightening products.\" And, of skin lightening products containing hydroquinone: \"FDA advises consumers not to use these products due to the potential harm they may cause\".",
      uncertainty: "The FDA's advice is about products marketed as skin lightening drugs; it says many of its concerns also apply to hydroquinone in cosmetics. Hydroquinone is available by prescription, and that is a prescriber's question. The old sentence was right in substance; the date the FDA gives for removal is September 23, 2020. Communication dated 4/19/2022, content current as of 05/01/2026.",
      status: "verified" },
    { id: "9-2.c11",
      text: "It may be listed as mercurous chloride, calomel, mercuric, mercurio or Hg [6].",
      kind: "regulation", source: FDA_SKIN_SAFETY, checked: TODAY,
      scope: "FDA: \"Note that mercury may be listed as mercurous chloride, calomel, mercuric, mercurio, or Hg.\" The same page: \"The use of mercury in skin lightening products is banned.\"",
      uncertainty: "The FDA adds that some illegal products do not list these ingredients at all, so a clean label is not proof. Content current as of 05/11/2026.",
      status: "verified" },
    { id: "9-2.c12",
      text: "Handmade, not in English, or missing. The FDA says to avoid all three [6].",
      kind: "regulation", source: FDA_SKIN_SAFETY, checked: TODAY,
      scope: "Advice to US shoppers. FDA: \"Avoid products with handmade labels, labels in languages other than English, or no label at all.\"",
      uncertainty: "The FDA's wording is \"labels in languages other than English\", under the heading \"What else should I consider when purchasing an over-the-counter skin lightening product?\" It is advice about skin lightening products sold in the US, not about every cosmetic and not a judgment on products made elsewhere; the card's title now says which products it means.",
      status: "verified" },
    { id: "9-2.c13",
      text: "My own avoid list for dark marks includes \"lightening products from the internet.\"",
      kind: "evelyn", source: DARK, checked: TODAY,
      scope: "Her answer to \"What should they avoid?\" in her dark spots notes: \"Picking, sun without SPF, Not using daily SPF properly, harsh scrubs, over-exfoliating, and lightening products from the internet.\"",
      uncertainty: "Five words quoted from a longer list.",
      status: "verified" },
    { id: "9-2.c14",
      text: "A product that irritates is on the AAD's list of things that leave dark spots behind, and its advice for dark spots \"begins with sunscreen\" [3].",
      was: "Pick one brightener for morning and one for night.",
      kind: "research", source: AAD_FADE, checked: TODAY,
      scope: "The AAD's list headed \"Dark spots and patches often appear when:\" includes \"A skin or hair care product irritates your skin.\" And: \"Effective treatment for dark spots and patches begins with sunscreen.\"",
      uncertainty: "Reported as the AAD's advice, with no product recommended; the AAD's own page goes on to recommend a tinted sunscreen. The old instruction to use a pair of brighteners had no source and was removed, and so were \"one afternoon undoes a month of fading\" and the quiz built on it. The same page says to stop a product that burns or stings; a reaction is on Evelyn's hard lines and goes to her or to a doctor.",
      status: "verified" },
    { id: "9-2.c15",
      text: "Dark marks fade with time, protection and gentle consistent care, not with force.",
      kind: "evelyn", source: DARK, checked: TODAY,
      scope: "The second sentence of her answer to \"What should they avoid?\", verbatim.",
      uncertainty: "Her words to her own clients. The course makes no promise that any mark will fade.",
      status: "verified" },
    { id: "9-2.c16",
      text: "The AAD recommends seeing a dermatologist before putting a cream on an age spot, because what looks like one could be skin cancer [7].",
      kind: "research", source: AAD_AGE_SPOTS, checked: TODAY,
      scope: "AAD: \"If you'd prefer to use a cream or lotion to treat age spots, the American Academy of Dermatology recommends seeing a board-certified dermatologist first.\" And: \"What looks like an age spot could be skin cancer\".",
      uncertainty: "The AAD is the dermatologists' association. Page last updated 9/28/21.",
      status: "verified" },
    { id: "9-2.c17",
      text: "Calomel is one of the names the FDA gives for mercury [6], and its advice doesn't wait on how your skin reacts.",
      kind: "regulation", source: FDA_SKIN_SAFETY, checked: TODAY,
      scope: "FDA: \"Do not purchase over-the-counter skin lightening products containing these ingredients.\" The jar in the question is invented.",
      uncertainty: "The jar and the stall are invented. The page cited says only to contact a health care provider after a bad reaction; what to do after using such a product is in c20.",
      status: "verified" },
    { id: "9-2.c20",
      text: "If someone has been using it, that is a call to their doctor. For questions, the FDA also gives the Poison Center's number, 1-800-222-1222 [8].",
      kind: "regulation", source: FDA_WARNS, checked: TODAY,
      scope: "Opened with curl on 2026-12-14 (it is the second page under verified-facts-b B18.9). FDA, under its list of skin lightening products found to contain mercury or hydroquinone: \"If you have questions, call your health care professional or the Poison Center at 1-800-222-1222, which is available 24 hours a day.\" The same page: \"The agency also recommends consumers talk to their doctor about treatment options\".",
      uncertainty: "\"A call to their doctor\" is the course's routing, in the FDA's order. A United States number. The page names sellers and products in a table; none is named in the course. Content current as of 08/24/2026.",
      status: "verified" },
    { id: "9-2.c18",
      text: "Evidence about an ingredient is not evidence about this bottle.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The lesson's own inference: the AAD's list names ingredients, without strengths, and says nothing about any product.",
      uncertainty: "A line of reasoning written for her to approve, not a finding.",
      status: "pending-evelyn" },
    { id: "9-2.c21",
      text: "I hold my own shelf to this.",
      kind: "script", source: GLOWTONE, checked: TODAY,
      scope: "A new first-person line that opens the passage about a serum she sells (c8, c9).",
      uncertainty: "Nothing in her notes says she asks these three questions of the products she carries; the line says she does. If she does not want to say it, the paragraph can go without loss to the lesson.",
      status: "pending-evelyn" },
    { id: "9-2.c22",
      text: "I can't rule on a product from its page, and neither can you.",
      kind: "script", source: FDA_BOTH, checked: TODAY,
      scope: "A new first-person line. The FDA page says intended use is established from claims, consumer perception and ingredients together (c6).",
      uncertainty: "Not her words. With it goes \"Fourteen days may still be true of something: 'visibly' can mean a small change, in some light\", the writer's reading of an invented claim, which has no source and is offered as fairness to the maker.",
      status: "pending-evelyn" },
    { id: "9-2.c23",
      text: "A product you already use and like stays.",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "The Shelf Edit prompt. \"Stays\" in the contract is \"something already serving a clear purpose\"; a claim the student cannot account for is a reason for a cart item to wait, not a reason to stop using something that suits them.",
      uncertainty: "Added by the checking desk: the earlier prompt told every product with an unexplained claim to wait, owned or not. Does not apply to anything on the card above it (hydroquinone without a prescription, a mercury name, a label that can't be checked).",
      status: "pending-evelyn" },
  ],

  approve: [
    "Before you read anything of mine, find out which.",
    "So each line is the maker's statement. That doesn't make it false. It makes it answerable: what is your evidence, by when, and within what limits?",
    "Evidence about an ingredient is not evidence about this bottle.",
    "Fourteen days may still be true of something: \"visibly\" can mean a small change, in some light. But the number is the maker's to explain.",
    "I can't rule on a product from its page, and neither can you. You can notice when a cosmetic's claim has wandered past how skin looks.",
    "I hold my own shelf to this. One serum I sell says \"Targets discoloration\" on its label. That names an aim and nothing more. Ask me, and evidence, a time frame and limits are what I owe you.",
    "My own avoid list for dark marks includes \"lightening products from the internet.\"",
    "Before a second bottle is opened, take the claim's question back to the maker, or to someone who can look at the mark.",
    "A mark that is new, changing, itching or bleeding goes to a doctor, not into a cart. So does any question about melasma, a prescription, pregnancy or breastfeeding.",
    "Put to that person what you're about to put to the page: what should this do, by when, and what would send me to a doctor first?",
    "Now your shelf. A cart item whose claim you can't account for waits, with a question for its maker. A product you already use and like stays.",
    "Here is a product's claim about dark marks, word for word. What would you expect from it on my skin, by when, and what would make you send me to a doctor instead?",
  ],

  // Proposals only. Nothing has been filmed. Every product and page in them is a prop.
  shoot: [
    { setup: "counter",
      shot: "The page on the phone. Camera locked off over the shoulder, phone held in one hand above the counter, window light from the side, screen brightness turned down so it doesn't blow out. A thumb scrolls a mock product page once, top to bottom, slowly enough to read the four claims, and stops at the gray footnote. Must stay visible: the four lines above the button, then the footnote, in focus.",
      length: "0:25",
      teaches: "The only evidence on the page is at the bottom, in the smallest type.",
      needs: ["A mock product page for the invented serum, marked as a prop, with no real brand, logo or photograph", "The claims and footnote as on-screen text in the transcript"] },
    { setup: "desk",
      shot: "Three questions, one claim. Top-down on a sheet of paper with one claim printed large across the top. A pen writes three short words down the margin, Evidence, By when, Limits, then draws a line from each to the part of the claim that answers it. Two of the three lines end in empty space. Even daylight, no shadow of the hand across the writing.",
      length: "0:35",
      teaches: "A claim can be checked against three questions, and the gaps are visible once they are written down.",
      needs: ["A printed sheet with the invented claim", "A pen"] },
    { setup: "counter",
      shot: "Reading the back of a jar for two names. Close, three-quarter angle. A plain prop jar with a printed fictional ingredient list is turned so the list faces the lens and fills the frame. A fingertip moves down the list and stops under the word calomel, without covering it. Soft side light, a white card opposite to take the glare off the curve. Must stay visible: the whole list, sharp.",
      length: "0:25",
      teaches: "The names to look for are on the ingredient list, and one of them does not say mercury.",
      needs: ["A prop jar with a printed fictional label, marked as a prop", "No real product of this kind in the room"] },
    { setup: "shelf",
      shot: "Her own label. Eye level on the retail shelf, daylight. One hand takes down a serum she sells and turns the front to the lens; a fingertip rests under the label line. Hold four seconds, then the bottle goes back where it was. No price tag in frame.",
      length: "0:15",
      teaches: "A label line on a product she sells is put to the same three questions.",
      needs: ["Evelyn's decision on whether her own product is the example", "Her consent to film her hands", "The brand's permission, if she wants it, to show the label"] },
  ],

  changed: "The old two-minute card listed \"brighteners that work\", said two work better than one and told the student to pick one for morning and one for night; none of that has a source, so the new lesson is a case in which the student audits four claims on an invented product page for evidence, time frame and limits. The hydroquinone line survives in the FDA's own wording, and the quiz about what \"undoes a month of fading\" is gone with its numbers.",
};
