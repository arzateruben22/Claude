// Skin School, lesson 11-2. A short reference: no list of ingredients, only the list the student writes and the two
// questions that go with it.
// Contract: docs/skin-school/CONTRACT.md sections 5 to 9. Draft, checked 2026-12-14. Not reviewed by Evelyn.
//
// Pregnancy and breastfeeding are both on Evelyn's hard-line list (knowledge/hard-lines.md). This lesson names no
// ingredient as safe or unsafe, gives no instruction to stop, pause or continue anything, and sends every prescription
// question to the prescriber at once. The one label line quoted is a label's own "ask a doctor". Her only words here
// are two fragments from her treatment notes, in the feedback to one option, about her own services.
// The evening, the blog and its columns are invented and say so.
//
// Saved work lives under these block ids: monday-night, my-list, check.

const AAD_PREG = "https://www.aad.org/public/everyday-care/skin-care-secrets/routine/pregnancy-skin-care";
const AAD_PREG_ACNE = "https://www.aad.org/public/diseases/acne/derm-treat/pregnancy";
const FDA_DRUG_FACTS = "https://www.fda.gov/drugs/understanding-over-counter-medicines/over-counter-drug-facts-label";
const FDA_LABEL = "https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/220736Orig1s000lbl.pdf";
const FDA_MED_PREG = "https://www.fda.gov/consumers/womens-health-topics/medicine-and-pregnancy";
const HARD = "knowledge/hard-lines.md";
const PROCELL = "knowledge/treatments/explained/explain-procell.md";
const PLAN = "docs/skin-school/research/lesson-plan.md";
const FACTS = "docs/skin-school/research/verified-facts-b.md";
const TODAY = "2026-12-14";

export default {
  id: "11-2",
  title: "Pregnancy and breastfeeding: one list, two questions",
  format: "reference",
  minutes: 8,
  skill: "Make a short product list and two questions to take to your own clinician, with pregnancy and breastfeeding kept separate.",
  dek: "This lesson has no list of what is safe. It has the list only you can write, and the two questions that go with it.",
  lede: "Say the test is positive on Sunday. By Monday night you are at the bathroom counter turning bottles over, as if the answer were printed on the back. Then a friend sends a blog post with two tidy columns, safe and not safe. Before you open it, tell me what happens next.",

  body: [
    {
      type: "case",
      id: "monday-night",
      title: "Monday night",
      fiction: "A fictional evening. The blog and its columns are invented.",
      scene: "Eleven products on the counter, one of them prescribed. Your first appointment is three weeks away.",
      steps: [
        {
          ask: "What do you do with the blog's list?",
          opts: [
            { x: "Follow it tonight.",
              fb: "You would be doing something, and tonight that feels like care. But look at what the blog is asking. One of the eleven is prescribed, and stopping a prescription is a medical decision that belongs to whoever wrote it. For the rest, lists like this one disagree: two of the dermatologists' association's own pages on the subject don't name the same ingredients [1][2]. The blog post can come to the appointment. It can't run the counter." },
            { x: "Ignore it. Change nothing for three weeks.",
              fb: "I understand not wanting a stranger's blog to run your week. But ignoring the blog and waiting three weeks are two separate choices. The American Academy of Dermatology says to tell your obstetrician and your dermatologist about all the medications and prescription skin care you use [1], and a phone call counts as telling. The prescribed one shouldn't wait for the appointment at all." },
            { x: "Write my own list and call the office.",
              fb: "That is what I'd do, and the rest of this page is that list. Read it out over the phone and you may have an answer this week. The prescription goes first, to whoever prescribed it, now." },
            { x: "Ask my esthetician.",
              fb: "Tell her, certainly. For some of my own treatments, my notes to clients put pregnancy among the things to \"tell me first,\" and one adds that \"some of those wait, some need your doctor's OK.\" But I can't clear a product for pregnancy. I'd send you to your doctor with your list." },
          ],
        },
      ],
      save: { prompt: "The office I would call, and its number." },
    },

    { type: "p",
      x: "I won't print a list. Researchers don't give pregnant women medications, the American Academy of Dermatology explains, so no studies show what happens when they use a treatment [2]. Two of the Academy's own pages on pregnancy name different ingredients, and both send you to an obstetrician or a dermatologist [1][2]." },

    {
      type: "ref",
      title: "What each product tells you",
      rows: [
        { k: "Pharmacy label", v: "Prescribed. Call the prescriber or pharmacist now." },
        { k: "Drug Facts panel", v: "The boxed panel on sunscreens and other nonprescription drugs. Its Warnings carry any pregnancy or breastfeeding line [3]. One acne gel's reads: \"If pregnant or breast-feeding, ask a doctor before use\" [4]." },
        { k: "Ingredient list alone", v: "A cosmetic. A box that is silent on pregnancy has told you nothing." },
      ],
    },

    {
      type: "callout",
      kind: "doctor",
      h: "Two questions, asked separately",
      items: [
        "<strong>Pregnant, or trying.</strong> \"Here is everything I use, prescriptions first. What do you want stopped, changed or checked with someone else?\" The Academy names your obstetrician and your dermatologist [1]. If a midwife looks after you, start there.",
        "<strong>Breastfeeding.</strong> \"Does any answer change while I'm nursing?\" The FDA lists breastfeeding as a separate question to ask [5]. The references checked for this course say little more, so there is no list here either.",
      ],
    },

    {
      type: "try",
      id: "my-list",
      title: "Your list",
      x: "Names as printed. The list is useful at any skin appointment, pregnant or not.",
      fields: [
        { id: "rx", label: "Medications and prescription skin care, and who prescribed each", kind: "area" },
        { id: "df", label: "Anything with a Drug Facts panel", kind: "area" },
        { id: "rest", label: "Everything else I put on my skin", kind: "area" },
        { id: "booked", label: "Treatments I have booked", kind: "text" },
        { id: "q-pregnancy", label: "My pregnancy question", kind: "text" },
        { id: "q-breastfeeding", label: "My breastfeeding question", kind: "text" },
      ],
      done: "prescriptions come first and both questions could be read out over the phone.",
    },

    {
      type: "mistake",
      what: "Trimming the list to the products that seem strong.",
      why: "A short call feels considerate, and a face wash seems too plain to mention.",
      fix: "Read out everything, prescriptions first. Deciding what matters is the job you are calling them to do.",
    },

    {
      type: "check",
      id: "check",
      fiction: "Both situations are invented.",
      items: [
        {
          ask: "You use a prescribed cream nightly. The test was positive this morning, a Saturday, and the prescriber's office reopens Monday.",
          opts: [
            { x: "Stop it tonight, to be safe.",
              fb: "A cautious instinct. Whether stopping is the careful choice depends on the medicine, and that isn't mine or a blog's to tell you. A pharmacist can take that question today, before you would next use it." },
            { x: "Keep using it until Monday.",
              fb: "Following the directions you were given is a sound instinct. But those directions were written before this morning. Whether they still stand is the question, and it doesn't have to wait for Monday. A pharmacist can take it today." },
            { x: "Call a pharmacist today.", ok: true,
              fb: "Yes. Today, before you next use it, with the name and strength from the pharmacy label in front of you. The prescriber's office still hears about it on Monday. I can't tell you to stop it and I can't tell you to continue it. They can." },
          ],
        },
        {
          ask: "Your doctor went through your list during pregnancy. Now you are nursing, and the shelf is the same.",
          opts: [
            { x: "The pregnancy answers still stand.",
              fb: "Same person, same shelf: I see why. But the question changed. The FDA lists breastfeeding as a separate thing to ask about a medicine: some can get into breast milk and may affect the baby [5]. An answer about pregnancy wasn't an answer about that." },
            { x: "Ask again, with the same list.", ok: true,
              fb: "Yes. The list is already written, so the call is short. Your own doctor, the baby's doctor or a pharmacist can each take it." },
            { x: "Stop everything until I've weaned.",
              fb: "It looks like the careful choice, and for a cosmetic it is yours to make. If anything on the shelf is prescribed, stopping it is a medical decision and not one to make alone. Ask about that one first." },
          ],
        },
      ],
    },
  ],

  takeaway: [
    "No safe list here: the Academy says researchers don't give pregnant women medications, and its own pages differ.",
    "Write down everything you put on your skin, prescriptions first, and read it to your own clinician.",
    "Pregnancy and breastfeeding are two questions. Anything prescribed: call the prescriber or a pharmacist now.",
  ],

  ask: {
    evelyn: "I'm pregnant, or breastfeeding, and I have an appointment with you. What do you need to know from me before I come in?",
    clinician: "Here is everything I put on my skin, prescriptions first. While I'm pregnant, or trying: what do you want stopped, changed or checked with someone else? And later: does any answer change while I'm breastfeeding?",
  },

  sources: [
    { n: 1, title: "Dermatologist-approved pregnancy skin care", publisher: "American Academy of Dermatology", url: AAD_PREG },
    { n: 2, title: "Is any acne treatment safe to use during pregnancy?", publisher: "American Academy of Dermatology", url: AAD_PREG_ACNE },
    { n: 3, title: "The Over-the-Counter Drug Facts Label", publisher: "U.S. Food and Drug Administration", url: FDA_DRUG_FACTS },
    { n: 4, title: "Drug Facts labeling for adapalene 0.1% and benzoyl peroxide 2.5% gel (NDA 220736)", publisher: "U.S. Food and Drug Administration", url: FDA_LABEL },
    { n: 5, title: "Medicine and Pregnancy", publisher: "U.S. Food and Drug Administration", url: FDA_MED_PREG },
  ],

  // Every address below was opened with curl on 2026-12-14 and the quoted words were read on the page (the label as
  // text from the PDF). Source 5 is not in verified-facts-b.md; the writer opened it for this lesson.
  claims: [
    { id: "11-2.c1",
      text: "Researchers don't give pregnant women medications, the American Academy of Dermatology explains, so no studies show what happens when they use a treatment [2].",
      was: "Pause every retinoid and high-strength salicylic peels.",
      kind: "research", source: AAD_PREG_ACNE, checked: TODAY,
      scope: "AAD, \"Is any acne treatment safe to use during pregnancy?\": \"Researchers don’t give pregnant women medications, so there are no studies to tell us what happens when pregnant women use a treatment.\" The page adds: \"What we know comes from animal studies and women who have used acne treatments while pregnant.\"",
      uncertainty: "The AAD says this of acne treatments; the lesson uses it as the reason it prints no list for any product. The page shows no date. The old instruction was advice on a hard-line topic, prescriptions included, and was cut.",
      status: "verified" },
    { id: "11-2.c2",
      text: "Two of the Academy's own pages on pregnancy name different ingredients, and both send you to an obstetrician or a dermatologist [1][2].",
      was: "Commonly fine: azelaic acid, vitamin C, niacinamide, gentle lactic, mineral SPF.",
      kind: "research", source: AAD_PREG, checked: TODAY,
      scope: "Both pages were read side by side on the day. The skin care page (last updated 6/26/25) has a list headed \"Ingredients to avoid during pregnancy\" and one headed \"Ingredients to use sparingly during pregnancy\"; the acne page goes through acne treatments one by one. Several ingredients appear on one page and not the other, and two nonprescription acne ingredients are framed differently on each (verified-facts-b B21.3, B21.4). Skin care page: \"tell your obstetrician and dermatologist about all the medications and prescription skin care you use\". Acne page: \"it helps to get expert advice from your obstetrician or a dermatologist before using any acne treatment.\"",
      uncertainty: "The lesson deliberately names none of the ingredients. \"Name different ingredients\" is the writer's summary of a comparison, not a sentence from the AAD. The old \"commonly fine\" list has no source for two of its five entries and was removed whole.",
      status: "verified" },
    { id: "11-2.c3",
      text: "The American Academy of Dermatology says to tell your obstetrician and your dermatologist about all the medications and prescription skin care you use [1]",
      was: "Take your product list to your doctor.",
      kind: "research", source: AAD_PREG, checked: TODAY,
      scope: "AAD, \"Dermatologist-approved pregnancy skin care\": \"If you’re pregnant or trying to become pregnant, tell your obstetrician and dermatologist about all the medications and prescription skin care you use. They can help update your treatment plan during pregnancy and breastfeeding, if necessary.\"",
      uncertainty: "The AAD asks for medications and prescription skin care. The lesson asks the student to list everything they put on their skin; that wider list is the course's, and the mistake block says why. The AAD says \"obstetrician\"; the callout adds \"If a midwife looks after you, start there\", which is the writer's and should be confirmed by a clinician.",
      status: "verified" },
    { id: "11-2.c4",
      text: "The boxed panel on sunscreens and other nonprescription drugs. Its Warnings carry any pregnancy or breastfeeding line [3].",
      kind: "regulation", source: FDA_DRUG_FACTS, checked: TODAY,
      scope: "FDA, \"The Over-the-Counter Drug Facts Label\" (content current as of 09/02/2026): \"FDA regulation makes sure the labels on all OTC medicines (from a bottle of sunscreen to a bottle of cough syrup) have information listed in the same order\" and \"Warning(s). When not to use the product; conditions that may require advice from a doctor before taking the product; possible interactions or side effects; when to stop taking the product and when to contact a doctor; pregnancy or breastfeeding warnings; when it is appropriate to talk to a doctor or pharmacist; keep product out of children’s reach.\"",
      uncertainty: "The page says where such a warning goes. It does not say every nonprescription drug carries one, and the lesson says \"any\" for that reason. \"Boxed\" describes how the panel looks and is not a word from this page.",
      status: "verified" },
    { id: "11-2.c5",
      text: "One acne gel's reads: \"If pregnant or breast-feeding, ask a doctor before use\" [4].",
      kind: "label", source: FDA_LABEL, checked: TODAY,
      scope: "The Drug Facts labeling of a nonprescription adapalene 0.1% and benzoyl peroxide 2.5% gel, as filed with the FDA in 2026: \"If pregnant or breast-feeding, ask a doctor before use.\" The same label lists under \"Stop use and ask a doctor if\": \"you become pregnant, or are planning to become pregnant, while using the product\".",
      uncertainty: "One product's label, quoted as an example of the line and not as advice about that product. The AAD's wording about the same ingredients is stronger than the label's (verified-facts-b B21.5); the lesson does not referee. No brand is named.",
      status: "verified" },
    { id: "11-2.c6",
      text: "A box that is silent on pregnancy has told you nothing.",
      kind: "practice", source: FACTS, checked: TODAY,
      scope: "Reasoning, not a rule read on a page: the absence of a warning on a cosmetic is not evidence either way. Suggested in the source desk's notes (B21.5). The two words before it, \"A cosmetic\", restate lessons 2-3 and 3-1: a nonprescription drug carries a Drug Facts panel, so a product with an ingredient list and no such panel is sold as a cosmetic.",
      uncertainty: "Whether US law requires any pregnancy statement on a cosmetic was not checked, so the lesson does not say cosmetics are exempt. It says only that silence is not an answer.",
      status: "pending-source" },
    { id: "11-2.c7",
      text: "The FDA lists breastfeeding as a separate question to ask [5].",
      was: "What to pause in pregnancy, and the one rule: ask your doctor.",
      kind: "regulation", source: FDA_MED_PREG, checked: TODAY,
      scope: "FDA, \"Medicine and Pregnancy\" (content current as of 02/03/2025), under \"Consider asking these questions when talking with your health care provider\": \"Can I keep taking this medicine when I start breastfeeding? Some medicines can get into your breast milk and may affect your baby.\" The same page: \"Always talk with your health care provider before you take any medicines, dietary supplements, or vitamins.\"",
      uncertainty: "The page is about medicines, prescription and over the counter. Sunscreens and acne treatments with a Drug Facts panel are nonprescription drugs; for plain cosmetics the lesson borrows the FDA's question by analogy. The FDA's question is worded for one medicine (\"Can I keep taking this medicine when I start breastfeeding?\"); the student's line in the callout is the writer's, and the lesson says only that the FDA lists breastfeeding separately. The old title and summary treated pregnancy and breastfeeding as one question.",
      status: "verified" },
    { id: "11-2.c8",
      text: "The references checked for this course say little more, so there is no list here either.",
      kind: "research", source: FACTS, checked: TODAY,
      scope: "The source desk searched every AAD and FDA page it saved for \"breastfeed\", \"breast-feed\", \"nursing\" and \"lactat\" and found one AAD sentence and one label line (verified-facts-b B21.6). The writer found the FDA's question above and nothing more specific. The sentence says \"checked for this course\" because the course's desk opened them, not Evelyn.",
      uncertainty: "NOT VERIFIED: any statement about which skin care ingredients matter while breastfeeding. The review the AAD cites (Murase and others, 2014) was not opened, and no lactation reference was searched. A clinician should say whether the lesson ought to point to one.",
      status: "pending-source" },
    { id: "11-2.c9",
      text: "Your own doctor, the baby's doctor or a pharmacist can each take it.",
      kind: "practice", source: FDA_DRUG_FACTS, checked: TODAY,
      scope: "Who to ask about breastfeeding. The FDA's pages say \"your health care provider\" and, of a label, \"ask your doctor, pharmacist, or other health care professional for advice.\"",
      uncertainty: "\"The baby's doctor\" is the writer's addition and is in no source opened. A clinician should confirm the route before a student sees it.",
      status: "pending-source" },
    { id: "11-2.c10",
      text: "For some of my own treatments, my notes to clients put pregnancy among the things to \"tell me first,\" and one adds that \"some of those wait, some need your doctor's OK.\"",
      was: "Tell your esthetician.",
      kind: "evelyn", source: PROCELL, checked: TODAY,
      scope: "Her answer to \"Who has to wait, or can't have it\" for microchanneling: \"If you're on Accutane or finished it in the last 6 to 12 months, have active breakouts or cold sores, are pregnant, scar with keloids, or take blood thinners, tell me first: some of those wait, some need your doctor's OK.\" Both fragments are from that one note. \"Tell me first\" also covers pregnancy in her two peel notes (explain-refresh-peel.md, explain-corrective-peel.md) and in her waxing answer (client-questions/cq-before.md), whose wording after it differs; hence \"my notes\" and \"one adds\".",
      uncertainty: "Said about her own services. The website's treatment notes go further (microchanneling is not done in pregnancy or while breastfeeding), but that line is in index.html and not in knowledge/, so it is not quoted. The lesson names no treatment.",
      status: "verified" },
    { id: "11-2.c11",
      text: "But I can't clear a product for pregnancy. I'd send you to your doctor with your list.",
      kind: "script", source: HARD, checked: TODAY,
      scope: "A first-person line written for her. \"Pregnancy or breastfeeding\" is first on her list of what is always handed to her personally, and her notes say \"anything about medications is your doctor's\".",
      uncertainty: "Her hard line says these questions come to her; it does not say what she then answers. Every \"Pregnant or breastfeeding?\" box in her product guide (knowledge/products/*.md) is still empty, and the guide is built for her to fill them in, so the line no longer says she keeps no list of her own. If she does advise clients on products in pregnancy, this line is wrong and she must say so.",
      status: "pending-evelyn" },
    { id: "11-2.c12",
      text: "Prescribed. Call the prescriber or pharmacist now.",
      kind: "practice", source: PLAN, checked: TODAY,
      scope: "The course's rule for anything prescribed (contract, section 5: no instruction to start, stop or change a prescription; such questions go to the right professional and do not wait).",
      uncertainty: "The lesson says to call, not what the answer will be. The AAD's pages give instructions about particular prescription medicines in pregnancy; none is repeated here.",
      status: "pending-evelyn" },
    { id: "11-2.c13",
      text: "\"Here is everything I use, prescriptions first. What do you want stopped, changed or checked with someone else?\"",
      kind: "script", source: PLAN, checked: TODAY,
      scope: "A model question written for the student to read out. Its breastfeeding partner: \"Does any answer change while I'm nursing?\"",
      uncertainty: "The writer's wording. A clinician should say whether these are the questions they would want to be asked.",
      status: "pending-evelyn" },
    { id: "11-2.c14",
      text: "A pharmacist can take that question today, before you would next use it.",
      kind: "practice", source: FDA_MED_PREG, checked: TODAY,
      scope: "The check's first question: a prescribed cream, a positive test, the prescriber's office closed for the weekend. The FDA's page says \"Always talk with your health care provider before you take any medicines\" and lists \"Will I need to change my medicines if I want to get pregnant or if I find out I am pregnant?\" among the questions to ask; its Drug Facts page names \"your doctor, pharmacist, or other health care professional\".",
      uncertainty: "No page opened says a pharmacist will answer this question on a Saturday, or sets \"before the next use\" as the moment to ask; both are the course's. The feedback tells nobody to stop or to continue the cream. The AAD's acne page tells readers to stop three named prescription medicines immediately in pregnancy (verified-facts-b B21.3), which the course may not repeat; asking before the next use is the nearest the lesson can come. A clinician must read this question before a student sees it.",
      status: "pending-source" },
  ],

  approve: [
    "This lesson has no list of what is safe. It has the list only you can write, and the two questions that go with it.",
    "Before you open it, tell me what happens next.",
    "The blog post can come to the appointment. It can't run the counter.",
    "I understand not wanting a stranger's blog to run your week.",
    "The prescribed one shouldn't wait for the appointment at all.",
    "That is what I'd do, and the rest of this page is that list.",
    "For some of my own treatments, my notes to clients put pregnancy among the things to \"tell me first,\" and one adds that \"some of those wait, some need your doctor's OK.\"",
    "But I can't clear a product for pregnancy. I'd send you to your doctor with your list.",
    "I won't print a list.",
    "Prescribed. Call the prescriber or pharmacist now.",
    "A box that is silent on pregnancy has told you nothing.",
    "\"Here is everything I use, prescriptions first. What do you want stopped, changed or checked with someone else?\"",
    "\"Does any answer change while I'm nursing?\"",
    "The references checked for this course say little more, so there is no list here either.",
    "Read out everything, prescriptions first. Deciding what matters is the job you are calling them to do.",
    "A cautious instinct. Whether stopping is the careful choice depends on the medicine, and that isn't mine or a blog's to tell you. A pharmacist can take that question today, before you would next use it.",
    "Whether they still stand is the question, and it doesn't have to wait for Monday. A pharmacist can take it today.",
    "Yes. Today, before you next use it, with the name and strength from the pharmacy label in front of you. The prescriber's office still hears about it on Monday.",
    "I can't tell you to stop it and I can't tell you to continue it. They can.",
    "Same person, same shelf: I see why.",
    "It looks like the careful choice, and for a cosmetic it is yours to make. If anything on the shelf is prescribed, stopping it is a medical decision and not one to make alone. Ask about that one first.",
    "I'm pregnant, or breastfeeding, and I have an appointment with you. What do you need to know from me before I come in?",
    "Pickup question for Evelyn, not a line: when a client tells you she is pregnant or breastfeeding, what do you say about her products? Every \"Pregnant or breastfeeding?\" box in your product guide is empty, and this lesson assumes your answer is \"ask your doctor\".",
    "Pickup question for Evelyn, not a line: your website says microchanneling isn't done during pregnancy or while breastfeeding. That sentence is not in your playbook answers. Should the lesson say it?",
    "This lesson should be read by a clinician (an obstetric provider or a pharmacist) before any student sees it, in particular the routing for breastfeeding and the check's \"before you next use it\": the lesson tells nobody to stop or to continue a prescription, only to ask before the next use.",
  ],

  // Proposals only. Nothing has been filmed.
  shoot: [
    { setup: "counter",
      shot: "Three kinds of label. Counter height, three-quarter angle, window light from one side. A row of plain prop bottles and one prop pharmacy bag. Two hands sort them into three groups without hurry: the pharmacy bag alone on the left, two bottles with a boxed Drug Facts panel in the middle, the rest on the right. Hands leave the frame and the shot holds. Must stay visible: the three groups, with clear counter between them.",
      length: "0:35",
      teaches: "A shelf sorts by the kind of label a product carries, and each kind sends its question somewhere different.",
      needs: ["Prop bottles with printed fictional labels, two of them with a fictional Drug Facts panel, no real brand", "A plain pharmacy bag with a blank label, marked as a prop"] },
    { setup: "counter",
      shot: "The line itself. Close insert on the back of one prop bottle, square to the lens, a white card opposite the window to lift the glare. A fingertip travels down the fictional Drug Facts panel to Warnings and rests under a line that reads \"If pregnant or breast-feeding, ask a doctor before use.\" Hold eight seconds. Must stay visible: the whole Warnings section, sharp.",
      length: "0:20",
      teaches: "Where on a Drug Facts panel the pregnancy or breastfeeding line is printed, and that it tells you to ask.",
      needs: "Fictional Drug Facts artwork set large enough to read on a phone, marked as written for the lesson" },
    { setup: "desk",
      shot: "The list. Top-down on a sheet of paper beside a phone lying face down, daylight from the left. A hand writes three headings down the page, Prescribed, Drug Facts, Everything else, then two short lines at the foot marked Pregnancy and Breastfeeding. No product names are written. Must stay visible: the five headings in order.",
      length: "0:30",
      teaches: "The list has prescriptions at the top and two separate questions at the bottom.",
      needs: ["Paper and a dark pen", "Evelyn's consent to film her hands, or a stand-in's"] },
  ],

  changed: "The old card said which ingredients to pause, printed a \"commonly fine\" list and treated pregnancy and breastfeeding as one question; the list has no source as written, the dermatology pages disagree with each other, and Evelyn's own rule hands both topics to a doctor. The new reference prints no ingredient list: the student writes their own product list, prescriptions first, with two separate questions, and learns where a label speaks and where it is silent. \"Tell your esthetician\" and \"take your product list to your doctor\" are kept.",
};
