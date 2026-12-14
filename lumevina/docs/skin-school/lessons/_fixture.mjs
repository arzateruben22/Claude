// Skin School: the engine's test lesson. NOT part of the course and never built without --dev.
// It uses every body block so the builder, the stylesheet and the script can be tested on one page
// (skin-school/lesson/_fixture/): each block once, except the two that have variants, which appear once per variant
// (label: inci and drugfacts; measure: two-finger, pea, rice and light). Everything in it is filler, and says so; only
// the pull quote and the photograph are real (the checker insists a quote is verbatim and a photograph is Evelyn's own).

export default {
  id: "_fixture",
  title: "Fixture lesson: not part of the course",
  format: "exercise",
  minutes: 8,
  skill: "Operate every kind of block the lesson engine can draw.",
  dek: "A test page for the people building Skin School. Every block appears once, with filler text that teaches nothing and claims nothing.",
  lede: "You are standing at a made-up bathroom counter with three made-up bottles, and none of it matters, because this page exists to test the lesson engine. Every block the course can use appears below once. Fill things in, reload the page, and check that your answers come back the way you left them.",

  body: [
    { type: "p", x: "This paragraph is filler with <em>italic</em>, <strong>strong</strong> and a <a href=\"journal/\">link to the guides</a>. It also carries one cite, so the sources list has something to point at [1]. It has \"quoted words\" and an apostrophe that isn't straight once it's set in type." },
    { type: "h", x: "A section head, used once" },
    { type: "quote", x: "Daily SPF is one of my biggest non-negotiables.", from: "from her client notes", src: "knowledge/concerns/breakouts-and-acne.md" },
    { type: "fig", name: "label-anatomy", cap: "A figure slot. If the drawing is missing, this caption still shows.", alt: "A placeholder figure for the fixture page." },
    { type: "photo", src: "img/about/approach.webp", alt: "Evelyn's hands resting on a client's shoulders, seen from above.", cap: "A real photograph from the About section, here only to test the frame." },
    {
      type: "steps", title: "A demonstration in words",
      items: [
        { h: "Pick up the first bottle.", x: "It is fictional, so it weighs nothing." },
        { h: "Turn it around.", x: "The back has more words than the front, as backs do." },
        { h: "Put it down again.", x: "One action to a step is the whole rule." },
      ],
      note: "A note under the steps says what could change them.",
    },
    {
      type: "table", cap: "A ruled table with filler rows. On a phone it scrolls inside its own frame.",
      head: ["Bottle", "Where it lives", "How full"],
      rows: [["The tall one", "Left of the sink", "Half"], ["The short one", "In the drawer", "Nearly empty"], ["The sample", "Behind the mirror", "Unopened"]],
    },
    { type: "callout", kind: "limit", h: "What this fixture cannot tell you", items: ["Whether a real lesson is any good.", "Anything at all about skin."] },
    {
      type: "ref", title: "A reference card of filler",
      rows: [{ k: "First row", v: "A short value." }, { k: "Second row", v: "A longer value, to see how a reference card wraps when the words run past one line on a phone." }, { k: "Third row", v: "Printable by itself." }],
      note: "Cards print one to a sheet from the button below them.",
    },
    { type: "mistake", what: "Treating the fixture as a lesson.", why: "It sits in the lessons folder and has all the parts of one.", fix: "Read the first line of the file. It says what this is." },
    {
      type: "label", id: "label-one", title: "A made-up ingredient list", kind: "inci",
      fiction: "A fictional label, written for this test page.",
      lines: [
        { x: "Ingredients: Water, Filler One,", note: "A note on the first line. It opens in place when the line is tapped." },
        { x: "Filler Two, Filler Three, Filler Four," },
        { x: "Filler Five.", note: "A note on the last line." },
      ],
      ask: { q: "Which line had no note?", opts: [{ x: "The first.", fb: "It had one. Tap it again to see." }, { x: "The second.", fb: "Yes. It is plain text, so nothing opens." }, { x: "The third.", fb: "It had one too." }] },
    },
    {
      type: "case", id: "case-one", title: "A decision about nothing",
      fiction: "The counter, the bottles and the $12 price are invented for this test page.",
      scene: "Three fictional bottles sit on a fictional counter. A fourth waits in a cart at $12.",
      steps: [
        { say: "A line the teacher might say goes here, as a draft.", ask: "What happens to the fourth bottle?", opts: [{ x: "Buy it.", fb: "Feedback for buying, which takes the choice seriously." }, { x: "Leave it.", fb: "Feedback for leaving it, equally serious." }, { x: "Find out more.", fb: "Feedback for waiting, with a question back to you." }], then: "One new fact arrives before the next step: the tall bottle is nearly empty." },
        { ask: "Does the new fact change your answer?", opts: [{ x: "Yes.", fb: "Then say what changed, in the box below." }, { x: "No.", fb: "Then say why it holds, in the box below." }] },
      ],
      save: { prompt: "In one sentence, what did you decide and why?" },
    },
    {
      type: "sort", id: "sort-one", title: "Three bottles, three places",
      intro: "Tap a bottle, then tap where it goes. More than one place can be defended.",
      bins: [{ id: "stays", name: "Stays", hint: "Already doing a clear job." }, { id: "goes", name: "Goes", hint: "Off the list." }, { id: "waits", name: "Waits", hint: "Needs more information." }],
      items: [
        { x: "The tall bottle", ok: ["stays"], fb: { stays: "It has a job, so it stays.", goes: "It was doing a job. What replaces it?", waits: "What would you need to know?" } },
        { x: "The short bottle", ok: ["goes", "waits"], fb: { stays: "It is nearly empty, and you were not using it.", goes: "A fair call.", waits: "Also fair, if a question is still open." } },
        { x: "The unopened sample", ok: ["waits"], fb: { waits: "Its directions are unreadable, so it waits." } },
      ],
    },
    {
      type: "order", id: "order-one", title: "Put the filler steps in order",
      intro: "Move each step up or down until the order looks right to you.",
      items: [{ x: "Open the cabinet", why: "Nothing else can happen first." }, { x: "Take out the bottle", why: "It has to leave the cabinet before it is read." }, { x: "Read the back", why: "Reading comes before deciding." }, { x: "Close the cabinet", why: "Last, so nothing is left out." }],
      note: "A bottle's own directions can change this order.",
    },
    {
      type: "check", id: "check-one",
      items: [
        { ask: "Is this page part of the course?", opts: [{ x: "Yes.", fb: "It is a test page for the engine." }, { x: "No.", ok: true, fb: "Right. It is only built with the --dev flag." }] },
        { ask: "Where is your work saved?", opts: [{ x: "On a server.", fb: "Nothing leaves this browser." }, { x: "On this device only.", ok: true, fb: "Yes, in this browser's own storage." }, { x: "Nowhere.", fb: "It is saved, on this device." }] },
      ],
    },
    {
      type: "try", id: "try-one", title: "Write something and reload",
      x: "Fill in the three fields, then reload the page. What you typed should still be there.",
      fields: [{ id: "one", label: "One word", kind: "text" }, { id: "many", label: "A few sentences", kind: "area" }, { id: "pick", label: "Pick one", kind: "choice", opts: ["Morning", "Evening", "Both"] }],
      done: "all three fields survive a reload.",
    },
    {
      type: "label", id: "label-two", title: "A made-up Drug Facts panel", kind: "drugfacts",
      fiction: "A fictional panel, written for this test page. No such product exists.",
      lines: [
        { x: "<strong>Active ingredient</strong> Filler oxide 10%", note: "A drug panel prints the amount of each active ingredient. An ingredient list does not." },
        { x: "<strong>Uses</strong> tests the layout of a panel" },
        { x: "<strong>Directions</strong> read every line, then close the page", note: "Directions are the maker's instructions. They outrank a general rule." },
      ],
    },
    { type: "measure", kind: "two-finger" },
    { type: "measure", kind: "pea" },
    { type: "measure", kind: "rice" },
    { type: "measure", kind: "light" },
    { type: "shelf", stage: "start", prompt: "The Shelf Edit mounts here once its script is loaded. Until then this is a short notice and a link." },
    { type: "p", x: "A closing paragraph of filler, so the end mark has a paragraph to sit on." },
  ],

  takeaway: ["Every block rendered once.", "Answers came back after a reload.", "Nothing on this page is advice."],
  ask: { evelyn: "A filler question for an esthetician, to test the tinted box.", clinician: "A filler question for a doctor or pharmacist, to test the solid box." },
  sources: [{ n: 1, title: "Cosmetics Labeling Guide", publisher: "U.S. Food and Drug Administration", url: "https://www.fda.gov/cosmetics/cosmetics-labeling-regulations/cosmetics-labeling-guide" }],
  claims: [
    { id: "_fixture.c1", text: "It also carries one cite, so the sources list has something to point at", kind: "regulation", source: "https://www.fda.gov/cosmetics/cosmetics-labeling-regulations/cosmetics-labeling-guide", checked: "2026-12-14", scope: "The fixture page only.", uncertainty: "Filler: it states nothing about the source.", status: "pending-source" },
    { id: "_fixture.c2", text: "Daily SPF is one of my biggest non-negotiables.", kind: "evelyn", source: "knowledge/concerns/breakouts-and-acne.md", checked: "2026-12-14", scope: "Her general advice to clients.", uncertainty: "Quoted to test the pull quote, not to teach.", status: "verified" },
  ],
  approve: ["A line the teacher might say goes here, as a draft."],
  shoot: [{ setup: "counter", shot: "Proposed: hands and three bottles from above, window light from the left, labels kept readable.", length: "0:20", teaches: "Nothing. This row tests the shoot list.", needs: ["three unbranded bottles"] }],
  changed: "New. This page replaces nothing: it exists to test the engine.",
};
