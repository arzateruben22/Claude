// Skin School: the sample shelf. A fictional person and nine fictional products, for students who would rather not
// start with their own. Draft, 2026-12-14. Not reviewed by Evelyn.
//
// How to load it. `items` match v2.shelf.items in docs/skin-school/CONTRACT.md section 4 (id, name, kind, when, own,
// rx) plus a `note` shown under the name. A decision row { id, decision, why, question?, who? } is merged onto the
// item with the same id. `firstDraft.decisions` is the shelf as first sorted (a draft at stage "first");
// `worked.decisions` is where it ends (stage "final"). `worked.routine` matches v2.routine and `worked.question`
// matches v2.question. `worked.shopping` is the edited list: every row is a purchase that was considered, with
// `on: false` when it came off the list. `worked.whatIf` is the workbook's twist, used in lessons 3-1 and 3-2.
//
// The three objects (jar-1, jar-2, sample) are the owner's worked example, and their final "why" lines are the
// owner's workbook sentences used as written (reference/LumeVina_The_Shelf_Edit.pdf, page 1). Everything else here
// is new and written to the same pattern: first person, one or two plain sentences.
// "Goes" refers to shopping. The prescribed cream (rx: true) can never go, and its place in the evening is whatever
// its own directions say: the order in `routine.pm` is a placeholder, not advice.
// The two moisturizers carry the same invented names as the two labels in lesson 3-1.

export default {
  fiction: "Dana and her shelf are invented for this course. No product here is real, and the $38 price is illustrative.",

  person: {
    name: "Dana",
    line: "Dana is 34 and wears makeup on workdays. About half of what is on her shelf arrived after a video.",
  },

  items: [
    { id: "cleanser", name: "Gentle gel cleanser", kind: "cleanser", when: "both", own: "have", rx: false,
      note: "Half a bottle. Used morning and night." },
    { id: "toner", name: "Hydrating toner", kind: "toner", when: "sometimes", own: "have", rx: false,
      note: "Nearly full. Used when she remembers." },
    { id: "jar-1", name: "Daily Moisture Cream, her usual moisturizer", kind: "moisturizer", when: "evening", own: "have", rx: false,
      note: "At home. Half a jar left." },
    { id: "jar-2", name: "Niacinamide Barrier Cream, a second moisturizer", kind: "moisturizer", when: "never", own: "cart", rx: false,
      note: "In her cart for $38. The front says \"niacinamide.\"" },
    { id: "sunscreen", name: "Broad-spectrum SPF 30 lotion", kind: "sunscreen", when: "morning", own: "have", rx: false,
      note: "Its Drug Facts panel names the active ingredients and their amounts." },
    { id: "exfoliant", name: "Exfoliating liquid", kind: "treatment", when: "sometimes", own: "have", rx: false,
      note: "The front says \"with AHA.\" No strength is printed anywhere on the bottle or the box." },
    { id: "serum", name: "Vitamin C serum", kind: "serum", when: "never", own: "have", rx: false,
      note: "Bought after a video. Used for a week in the spring." },
    { id: "sample", name: "Free sample", kind: "unsure", when: "never", own: "have", rx: false,
      note: "Turned up in her bag. Directions rubbed off." },
    { id: "rx", name: "Prescribed cream", kind: "treatment", when: "evening", own: "have", rx: true,
      note: "From a dermatology visit. Used the way the pharmacy label says." },
  ],

  // Where the shelf ends, after the label lesson and the routine lesson.
  worked: {
    stage: "final",
    decisions: [
      { id: "cleanser", decision: "stays",
        why: "It's the only cleanser I own, and my face feels comfortable after it." },
      { id: "toner", decision: "stays",
        why: "This is my hydrating step and I already own it. It goes on after cleansing, not only when I remember." },
      { id: "jar-1", decision: "stays",
        why: "I use my usual moisturizer most nights. I like how it feels, and I still have plenty left." },
      { id: "jar-2", decision: "goes",
        why: "I take the $38 jar out of my cart. I can't think of anything I'd want it to do differently." },
      { id: "sunscreen", decision: "stays",
        why: "It's broad spectrum, SPF 30, and I wear it. It is the last step of my morning." },
      { id: "exfoliant", decision: "waits",
        why: "The label says \"with AHA\" and not how strong it is, and I'm using a prescribed cream. I won't guess whether they belong in the same week.",
        question: "How strong is this, and is it all right to use while I'm on my prescription?",
        who: "my doctor or pharmacist" },
      { id: "serum", decision: "goes",
        why: "I won't buy this again. I bought it after a video, used it for a week, and can't say what I wanted it to do." },
      { id: "sample", decision: "waits",
        why: "I'll set the sample aside. I want to read the full directions before I decide whether to try it.",
        question: "What are the full directions for this sample?",
        who: "the maker" },
      { id: "rx", decision: "stays",
        why: "My doctor prescribed it. It stays exactly as directed, and any question about it goes to my doctor or pharmacist." },
    ],
    routine: {
      am: ["cleanser", "toner", "jar-1", "sunscreen"],
      pm: ["cleanser", "toner", "rx", "jar-1"],
      note: "The prescribed cream goes on where its pharmacy label and my prescriber say. Its place on this card is a placeholder.",
    },
    shopping: [
      { id: "jar-2", name: "Niacinamide Barrier Cream, $38", on: false,
        why: "I take the $38 jar out of my cart. I can't think of anything I'd want it to do differently." },
      { id: "serum", name: "Another vitamin C serum when this one runs out", on: false,
        why: "I can't say what I wanted it to do." },
    ],
    question: {
      text: "How strong is my exfoliating liquid, and is it all right to use while I'm on my prescription?",
      who: "my doctor or pharmacist",
    },
    whatIf: "What if your moisturizer balls up under makeup? Now you have a reason to compare the two. You could ask for a labeled sample of the $38 cream and see how it wears under your usual foundation.",
  },

  // The same shelf as Dana first sorted it, before the label lesson. Less sure, and wrong in ordinary ways.
  firstDraft: {
    stage: "first",
    decisions: [
      { id: "cleanser", decision: "stays",
        why: "It's what I wash with." },
      { id: "toner", decision: null,
        why: "I'm not sure what this one is for." },
      { id: "jar-1", decision: "stays",
        why: "I like it." },
      { id: "jar-2", decision: "waits",
        why: "Niacinamide is third on its list and ninth on mine, so it's probably stronger. I'm leaning toward buying it.",
        question: "Is the second jar stronger than the one I have?",
        who: "the label" },
      { id: "sunscreen", decision: "stays",
        why: "I use it most mornings." },
      { id: "exfoliant", decision: "stays",
        why: "It cost a lot, so I use it when I remember." },
      { id: "serum", decision: "stays",
        why: "Everyone in the video used one." },
      { id: "sample", decision: "stays",
        why: "It was free. I may as well use it." },
      { id: "rx", decision: "stays",
        why: "Prescribed." },
    ],
  },
};
