// Lumevina Skin School, rebuilt: the course's structure and the words the pages share.
//
// Private working copy. Read docs/skin-school/CONTRACT.md first.
//
// The structure (three levels, fourteen modules, forty lessons, in this order, with these ids) is the original's,
// taken from docs/school/curriculum.js: ids and order never change, so a student's saved progress
// (localStorage "lumevina_school": done, last, tier) keeps its meaning. Level and module NAMES were re-edited to
// plain, specific ones. scripts/check-skin-school.mjs compares this file with docs/school/curriculum.js and
// fails the build if an id or the order drifts.
//
// A lesson's real title, format and minutes come from its own file (docs/skin-school/lessons/<id>.mjs).
// `titles` below are WORKING titles, shown only on the placeholder page of a lesson that has no file yet.
// The old titles are not reused where they promised a result or called a reaction "normal".
//
// Everything under `offer` and `friday` is a proposal for Evelyn and Ruben. Nothing here is confirmed, and no
// page may present it as confirmed.

export default {
  name: "Skin School",
  teacher: "Evelyn Romero",
  teacherRole: "Licensed esthetician, Woodland Hills",

  levels: [
    {
      n: 1, id: "basics", name: "Skin basics", tag: "Level 1",
      blurb: "What skin does, what your own shelf is for, and a morning and evening routine built from what you already own.",
      modules: [
        { n: 1, name: "How skin works", lessons: ["1-1", "1-2", "1-3"] },
        { n: 2, name: "The core routine", lessons: ["2-1", "2-2", "2-3"] },
        { n: 3, name: "Labels and the shelf", lessons: ["3-1", "3-2", "3-3"] },
      ],
    },
    {
      n: 2, id: "actives", name: "Actives and order", tag: "Level 2",
      blurb: "Exfoliants, vitamin C and retinoids: what a label can tell you, what order they go in, and which questions belong to someone else.",
      modules: [
        { n: 4, name: "Exfoliation", lessons: ["4-1", "4-2", "4-3"] },
        { n: 5, name: "Vitamin C and retinoids", lessons: ["5-1", "5-2", "5-3"] },
        { n: 6, name: "Order and mixing", lessons: ["6-1", "6-2", "6-3"] },
        { n: 7, name: "At home, unhurried", lessons: ["7-1", "7-2", "7-3"] },
      ],
    },
    {
      n: 3, id: "treat", name: "Your own concerns", tag: "Level 3",
      blurb: "Breakouts, dark marks, skin over time and sensitive skin: what you can observe, what the evidence says, and when to bring in a professional.",
      modules: [
        { n: 8, name: "Breakouts", lessons: ["8-1", "8-2", "8-3"] },
        { n: 9, name: "Dark marks and even tone", lessons: ["9-1", "9-2", "9-3"] },
        { n: 10, name: "Skin over time", lessons: ["10-1", "10-2", "10-3"] },
        { n: 11, name: "Sensitive skin, and your plan", lessons: ["11-1", "11-2", "11-3"] },
        { n: 12, name: "Before and after a treatment", optional: true, lessons: ["12-1", "12-2", "12-3"] },
        { n: 13, name: "Waxing", optional: true, lessons: ["13-1", "13-2"] },
        { n: 14, name: "Visiting a studio", optional: true, lessons: ["14-1", "14-2"] },
      ],
    },
  ],

  // Free without enrolling (contract, section 11). The old free list was 8-2, 2-1, 11-1, 10-1, 9-3: the change is a
  // proposal, logged for the owner.
  free: ["3-1", "1-2", "2-3"],

  // Optional chapters: never count toward finishing.
  optionalModules: [12, 13, 14],

  // Work a student types in a lesson that a tool page shows again, so nothing is asked for twice blind.
  // `routine`: the "Write your first draft" exercise in 3-2 (a `try` block). My routine shows its morning and evening
  // beside the builder and offers its question for the card. The build checks that the block and fields exist.
  carry: {
    routine: { lesson: "3-2", block: "my-draft", am: "am", pm: "pm", question: "question" },
  },

  // Three ways in, all into the same content. `to` is a list of stops: "shelf", "course", or a lesson id.
  paths: {
    simplify: { label: "Help me simplify my routine", to: ["shelf", "3-2"] },
    labels: { label: "Help me understand labels", to: ["3-1"] },
    full: { label: "Show me the full course", to: ["course"] },
  },

  // Working titles for lessons that have no file yet (placeholder pages only).
  titles: {
    "1-1": "What skin does all day",
    "1-2": "Two mornings, not a skin type",
    "1-3": "When three things change in one week",
    "2-1": "Washing your face at the sink",
    "2-2": "Choosing a moisturizer you will wear",
    "2-3": "Reading a sunscreen label",
    "3-1": "What an ingredient list can and cannot tell you",
    "3-2": "A first routine from what you own",
    "3-3": "Making the routine easier to keep",
    "4-1": "The exfoliants on your shelf, by name",
    "4-2": "How often to exfoliate, and who decides",
    "4-3": "Scrubs, tools and when to ask a professional",
    "5-1": "Vitamin C, from opening to storage",
    "5-2": "A cosmetic retinoid and a prescription one",
    "5-3": "Does a separate serum have a job?",
    "6-1": "The order of your products",
    "6-2": "Checking a claim about mixing products",
    "6-3": "A breakout after a new product",
    "7-1": "An optional evening ritual, and a shorter one",
    "7-2": "Facial massage, without the big claims",
    "7-3": "Packing your routine for a trip",
    "8-1": "How a breakout forms",
    "8-2": "The questions that come before an acne routine",
    "8-3": "Food, hormones and what the evidence shows",
    "9-1": "Describing a dark mark without naming it",
    "9-2": "Auditing a brightening claim",
    "9-3": "How light changes a photo of your skin",
    "10-1": "Your own priorities as skin changes",
    "10-2": "Editing an expensive cart to one goal",
    "10-3": "Three questions for any treatment provider",
    "11-1": "Three observations to bring to a clinician",
    "11-2": "A product list for your doctor",
    "11-3": "Your morning and evening card",
    "12-1": "Preparing for an appointment",
    "12-2": "Aftercare for the service you had",
    "12-3": "Who to contact after a treatment, and when",
    "13-1": "Questions to ask before a wax",
    "13-2": "After a wax, by the state of your skin",
    "14-1": "Preparing for a first visit, anywhere",
    "14-2": "What stays on the shelf, and why",
  },

  // What each lesson format is called in the kicker.
  formats: {
    case: "Case",
    demonstration: "Demonstration",
    label: "Label reading",
    reference: "Reference",
    exercise: "Exercise",
    reading: "Reading",
  },

  // The words the pages share. Plain text; the builder sets the quotes.
  copy: {
    frame: {
      skip: "Skip to the page",
      home: "Lumevina Aesthetics Spa, home",
      school: "Skin School",
      continue: "Continue",
      lessons: "Lessons",
      routine: "My routine",
      footSaved: "Your work is saved on this device only.",
      footLinks: { home: "Lumevina home", shop: "Shop", guides: "Skin guides", privacy: "Privacy" },
      education: "Skin School is general skincare education. It is not medical advice and it is not individual care. Questions about a medication, a reaction, pregnancy, breastfeeding or a skin condition belong with your doctor or pharmacist, and urgent signs never wait for a lesson.",
      preview: "Private review copy. Not published.",
    },
    lesson: {
      skill: "After this you can",
      keep: "What to keep",
      askEvelyn: "Worth asking your esthetician",
      askClinician: "A question for a doctor or pharmacist",
      done: "Mark as done",
      doneNote: "Marking a lesson done is yours to do. Nothing here does it for you.",
      undone: "Not done after all",
      previous: "Previous",
      next: "Next",
      backToLessons: "All lessons",
      waiting: "Not written yet",
      byLead: "Taught by",
      byDraft: "Draft of {date}",
      byDraftUndated: "Draft",
      nextReady: "Next lesson that is ready",
      sources: "Sources and review",
      draft: "Draft, last checked {date}. Not yet reviewed by Evelyn.",
      draftUndated: "Draft. Not yet reviewed by Evelyn.",
      noSources: "This lesson cites no outside sources.",
      optional: "Optional chapter. It does not count toward finishing the course.",
      figureWait: "Figure to come",
      // A pull quote is signed in the lesson's own voice. A lesson's `from` that starts with a capital is printed as
      // written ("From my client notes on breakouts"); an older one in the third person still follows her name.
      quoteBy: "From my client notes",
    },
    placeholder: {
      kicker: "Not written yet",
      head: "This lesson is not written yet",
      body: "There is nothing to read here for now. Your saved progress is untouched.",
      meanwhile: "Lessons that are ready",
    },
    gate: {
      kicker: "Full course",
      head: "This lesson is part of the full course",
      body: "Enrollment is not open yet. This is a private preview: nothing is charged, and unlocking only changes what this browser shows.",
      button: "Unlock the private preview (no payment)",
      free: "Free lessons, no unlocking needed",
      freeOne: "A free lesson, no unlocking needed",
    },
    // Real enrollment (scripts/build-skin-school.mjs --protect, functions/course). Shown only in a protected build.
    pay: {
      gateBody: "Enrolled students sign in with the email they enrolled with, and the lesson opens here on any device.",
      enrollHead: "Enroll",
      name: "Your name",
      email: "Email",
      agree: "I understand Skin School is education, not personal or medical advice.",
      enroll: "Enroll and pay",
      paying: "Opening the payment form…",
      signinHead: "Already enrolled?",
      signin: "Email me a sign-in link",
      sent: "Check your email for the sign-in link. It opens this page, signed in.",
      signedIn: "Signed in as {email}.",
      signOut: "Sign out",
      notEnrolled: "{email} is not enrolled, or the enrollment has ended. Enroll above, or sign in with the email you enrolled with.",
      loading: "Opening the lesson…",
      failed: "The lesson could not be opened just now. Check your connection and reload the page.",
      closed: "Enrollment is not open right now.",
      full: "This group is full.",
      already: "You are already enrolled. Sign in below with the same email.",
      price: "{price}, once. Full refund within {days} days.",
      thanks: "Payment received. We emailed you a receipt and a way in: sign in below with the same email.",
      offline: "Enrollment can't open here. Reload the page, or reply to your Lumevina email for help.",
      error: "Something went wrong. Nothing was charged. Please try again in a minute.",
      badEmail: "Add your name and a real email address.",
      mustAgree: "Tick the box to say you understand what the course is.",
    },
    device: {
      head: "Your saved work",
      saved: "Saved on this device only.",
      undo: "Undo last change",
      export: "Export a copy",
      import: "Import a copy",
      print: "Print this page",
      clear: "Clear my work",
      other: "Someone else using this device?",
      otherBody: "Export your copy first, then start a clean one. Nothing leaves this device unless you export it.",
      startClean: "Export, then start clean",
    },

    // ── The pages around the lessons. Lines where Evelyn is the speaker are in the first person and are ALL listed
    // in `approve` below, word for word, so she can approve or rewrite them. Nothing here has been approved by her.
    entry: {
      crumb: "Online course",
      title: "Start at the shelf: a skincare course built on what you already own",
      dek: "Bring the products on your bathroom counter. You will sort them, read their labels, and lay out a morning and an evening you can explain. You do not need to buy anything, and you do not need to live near my studio.",
      byLead: "Taught by",
      // The only photographs of her are of treatments. Until the counter shot in lesson 3-1's shoot list exists, the
      // caption says plainly where the course happens (and the page crops toward her face: css .sk-entry-photo).
      photo: { src: "img/about/evelyn-at-work.webp", alt: "Evelyn Romero, licensed esthetician, giving a facial with cooling globes.", cap: "Evelyn in her studio. The course happens at your own sink." },
      primary: "Try the five-minute case",
      primaryNote: "Free, on this page. Nothing to sign up for.",
      returning: "Continue",
      returningNote: "Picks up where you left off on this device.",
      waysK: "First visit",
      waysH: "Three ways in",
      waysX: "All three lead into the same course. None of them asks for a photo of you, a medical history or a purchase.",
      ways: {
        simplify: "Sort what you own into stays, goes and waits, then build a first routine from it.",
        labels: "Two ingredient lists, side by side, and what they can and cannot tell you.",
        full: "The contents, lesson by lesson, with what is ready today.",
      },
      caseK: "Free, on this page",
      caseH: "Five minutes, one decision you can explain",
      caseX: "This is how the label lesson opens. Answer before you read on. There is no wrong first answer, and I will tell you what I would say back to each one.",
      caseNext: "Carry on with the whole lesson",
      caseMissing: "The free case is not written yet and will sit here.",
      exampleK: "A filled-in example",
      exampleH: "What the work looks like when it is done",
      exampleX: "Two pages from the course, filled in for an invented person so you can see where this goes. Yours will say different things.",
      leaveK: "By the end",
      leaveH: "What you leave with",
      leave: [
        { h: "A one-page routine you made", x: "Morning and evening, in the order you follow them. It prints on one sheet, for the inside of a cabinet door." },
        { h: "A shopping list you edited", x: "Each line kept for a reason or crossed off for one. A list with nothing left on it counts." },
        { h: "One question worth asking", x: "Written down, with who can answer it: the label, the maker, an esthetician, a doctor or a pharmacist." },
      ],
      leaveLine: "Your skin does not have to look any different for this course to have been worth your money. If you can say what is on your shelf and why it is there, it did its job.",
      suitsK: "Before you enroll",
      suitsH: "Who this suits, and what it does not replace",
      suits: [
        "You own products you could not fully explain to a friend.",
        "You are about to buy something because of a video, and you would like a second opinion that is your own.",
        "You want a routine short enough to keep.",
        "You live nowhere near Woodland Hills. Nothing in the course needs a visit.",
      ],
      notH: "It does not replace",
      nots: [
        { h: "Medical care.", x: "Questions about a medication, a reaction, pregnancy, breastfeeding or a skin condition belong with your doctor or pharmacist, and urgent signs never wait for a lesson." },
        { h: "A personal consultation.", x: "I cannot see your skin through a course, and nothing here assesses a photo of it." },
        { h: "Professional training.", x: "This is education for your own shelf. It does not qualify anyone to treat other people." },
      ],
      contentsK: "The curriculum",
      contentsH: "What is in the course",
      contentsOptional: "Optional chapter",
      contentsLink: "See every lesson",
      taughtK: "How it is taught",
      taughtH: "One lesson, from start to finish",
      taught: [
        "The label lesson puts two jars in front of you, one of them still in a cart, and asks whether you would buy the second before either is turned around. Then you read both ingredient lists and answer one question: the same ingredient is third on one list and ninth on the other, so does that prove anything?",
        "After that comes a table from the FDA with the percentages put back in, one mistake that is easy to make with a list, and one new fact that changes the decision. You finish by writing down a decision about a product of your own, and your reason.",
        "There is no video. Every lesson is complete as text, drawings and exercises.",
        "Sources, and the date they were last checked, sit at the foot of each lesson.",
      ],
      offerK: "The offer",
      offerH: "What it costs, and what that includes",
      offerProposed: "Proposed, not yet confirmed.",
      offerProposedX: "Enrollment is not open. Every figure and term below is a proposal for a first group. Evelyn has not approved it, and it may change before anyone is asked to pay.",
      offerUndecided: "Not decided yet. The terms will be shown here before anyone is asked to pay.",
      unlockNote: "This button takes no payment and creates no account. It only changes what this browser shows.",
      unlocked: "The private preview is unlocked on this device.",
      unlockedGo: "Open the course",
      sellK: "A disclosure",
      sellH: "I sell skincare, and this course does not need you to buy it",
      sellX: "I am an esthetician, and I sell the products I use, in my studio and in the Lumevina shop. When one of them is the example in a lesson, the lesson says so and gives the version that works with any product. You can finish this course without buying anything from me.",
      faqH: "Questions",
      faq: [
        { q: "Do I need to buy anything?", a: "No. The course runs on the products you already own, or on the sample shelf if you would rather not use your own." },
        { q: "Is there video?", a: "No. Every lesson is complete as text, drawings and exercises." },
        { q: "Where is my work saved?", a: "In this browser, on this device, and nowhere else. Nothing is sent to Lumevina. You can print it, export a copy, import that copy on another device, or clear it." },
        { q: "Can the course tell me what is wrong with my skin?", a: "No. It does not diagnose, and nothing in it assesses a photo. It teaches what to observe, how to write it down, and who to take it to." },
        { q: "I am pregnant, breastfeeding or using a prescription. Is this for me?", a: "The lessons on labels and routines are general education. None of it is advice about your situation. Keep prescribed and supervised care exactly as directed, and take any question about it to your prescriber or pharmacist." },
        { q: "What if I cannot make the live class?", a: "No lesson depends on having been there. The class is one part of the proposed offer for a first group, and its date is not set. The class itself would not be recorded; the plan is a short recap, recorded separately afterwards and added to the course within seven days." },
        { q: "How long does it take?", a: "A lesson takes between four and fourteen minutes, and each one ends with something finished. Three chapters about treatments, waxing and visiting a studio are optional and never count toward finishing." },
      ],
    },

    home: {
      crumb: "Your course",
      title: "Lessons",
      dek: "Everything in the course, in order, with where you are in each part of it.",
      notStarted: "You have not started yet.",
      continueK: "Continue",
      startK: "Start here",
      allDone: "Every lesson that is ready is marked done. The rest are not written yet.",
      chapterWait: "Not written yet.",
      lessonsH: "The lessons",
      toolsH: "Your own work",
      tools: {
        shelf: { h: "The Shelf Edit", x: "What stays, what goes and what waits." },
        routine: { h: "My routine", x: "Morning and evening, the shopping list, one question." },
        finish: { h: "The finish", x: "Your first draft beside the shelf you have now. Open it any time." },
      },
      states: { todo: "Not started", done: "Done", free: "Free", wait: "Not written yet", full: "In the full course", last: "Last opened" },
      optional: "Optional. Does not count toward finishing.",
      fridayK: "The Friday class",
      fridayProposal: "Proposal, shown in review mode only. Students see nothing here until the class is confirmed.",
      otherH: "Someone else using this device?",
      otherX: "Your work is saved in this browser, so the next person would see it. This exports your copy as a file, then clears the device so they start clean. You can import your file again later.",
      otherButton: "Export my work, then start a clean copy",
      guestK: "Not enrolled",
      guestX: "You are reading as a guest. The free lessons, the Shelf Edit and your routine are open. Enrollment is not open yet; the private preview unlocks the rest in this browser without a payment.",
    },

    // The Shelf Edit. The section names, field labels, "Before I spend" and the footers are the owner's workbook
    // wording (docs/skin-school/reference/LumeVina_The_Shelf_Edit.pdf) and are used as written.
    shelfEdit: {
      crumb: "The Shelf Edit",
      title: "The shelf <em>edit</em>",
      dek: "Everything on your counter and in your cart gets one of three words: stays, goes or waits. Read the worked example, then try it with one product of your own.",
      worked: {
        k: "Worked example",
        intro: "You like the moisturizer you use now. Another jar is sitting in your cart for $38. Then a sample turns up in your bag. Which one needs a decision today?",
        objects: [
          { k: "At home", x: "Half a jar left", art: "jar" },
          { k: "In your cart", x: "A second moisturizer", art: "jar-lid" },
          { k: "Free sample", x: "Directions rubbed off", art: "tube" },
        ],
        sortK: "One way to sort it",
        rows: [
          { k: "Stays", x: "I use my usual moisturizer most nights. I like how it feels, and I still have plenty left." },
          { k: "Goes", x: "I take the $38 jar out of my cart. I can't think of anything I'd want it to do differently." },
          { k: "Waits", x: "I'll set the sample aside. I want to read the full directions before I decide whether to try it." },
        ],
        whatIfH: "What if your moisturizer balls up under makeup?",
        whatIfX: "Now you have a reason to compare the two. You could ask for a labeled sample of the $38 cream and see how it wears under your usual foundation.",
        foot: "Fictional exercise. The price is illustrative.",
        again: "The worked example",
      },
      jump: "Go straight to your turn",
      turnH: "Your <em>turn</em>",
      turnX: "Start with what you use, then look at what you might buy. One decision is enough.",
      words: [
        { id: "stays", k: "Stays", x: "It already serves a clear purpose." },
        { id: "goes", k: "Goes", x: "It comes off the shopping list: a purchase to skip, or something you will not buy again. It never means stopping prescribed care." },
        { id: "waits", k: "Waits", x: "It needs more information first. Write the question and who can answer it." },
      ],
      sections: {
        stays: { h: "What <em>stays</em>", q: "Which product already does its job?", a: "Product I use", b: "Why it works for me" },
        goes: { h: "What <em>goes</em>", q: "What can come off my shopping list?", a: "Purchase to skip", b: "Why I can skip it" },
        waits: { h: "What <em>waits</em>", q: "What do I need to check first?", a: "Item to revisit", b: "My question and who to ask" },
      },
      spendK: "Before I spend",
      spendQ: "What would I want this product to do that nothing I own does now?",
      foot: "\"Goes\" refers to shopping. Keep prescribed care decisions with your clinician.",
      rxGuard: "This one isn't yours to edit here. Its question goes to whoever prescribed it.",
      noScript: "This page saves your shelf with JavaScript, which is not running in this browser. The sheet below is the same exercise on paper: print it and write on it.",
      sampleK: "The sample shelf",
    },

    routine: {
      crumb: "My routine",
      title: "My routine: by the mirror",
      dek: "Your morning and your evening, built from what stays on your shelf, with the shopping list and the one question that are left over.",
      cardH: "By the <em>mirror</em>",
      cardX: "Write down your current routine in the order you follow it. Leave unused lines blank. Keep this page somewhere you'll see it. You can update it when something changes.",
      morning: "Morning",
      evening: "Evening",
      questionH: "One question I want to ask",
      weekH: "After a week",
      weekQ: "Which step felt easy? Which did I tend to skip?",
      monthH: "After a month",
      monthQ: "Would I make the same shopping decision today? Why?",
      foot: "A personal record of your choices. Follow your clinician's instructions.",
      orderNote: "The order here is yours to set. Where a product's own directions say when to use it, the directions win.",
      rxNote: "Prescribed. Its place is wherever its own directions and your prescriber say.",
      noScript: "This page builds your routine with JavaScript, which is not running in this browser. The card below is the same page on paper: print it and write on it.",
    },

    finish: {
      crumb: "The finish",
      title: "The finish: your first draft beside the shelf you have now",
      dek: "Nothing here is graded. This page puts what you decided at the start next to what you would decide today, and asks you to explain one choice in your own words.",
      openH: "What is still open",
      draftsH: "Your shelf, then and now",
      scenarioH: "One new shelf",
      scenarioX: "A situation you have not seen in the course. Use whatever you would use at your own sink.",
      explainH: "Explain one choice in your own words",
      explainX: "Pick one product and say why it stays, goes or waits, the way you would tell a friend. No prompts this time.",
      routineH: "Your routine",
      questionH: "Your next question",
      // The second of the two places the consultation is mentioned (offer.privateHelp). {consult} becomes a link to its
      // own listing; the course never prints its price. A script for Evelyn, listed in `approve`.
      questionHelp: "If the question is about your own skin, it is one for a person who can look at it. With me that is a {consult}, booked and paid for separately, and I sell the products I may recommend in it. A question about a prescription, a pregnancy or a reaction goes to your doctor or pharmacist, and it should not wait.",
      checkH: "Two check-ins, if you want them",
      checkX: "Each one is a calendar file you download and add yourself. Nothing is sent to you, and nothing is sent to anyone else.",
      recordH: "A course record",
      recordX: "A plain record of the lessons you marked done on this device. It is not a certificate or a credential, and it says nothing about anyone's skin.",
      recordTitle: "Course record",
      recordLine: "Lessons marked done by the student, on their own device.",
      recordFoot: "Skin School is general skincare education. This record is not a certificate, a license or a credential, and it makes no statement about anyone's skin.",
      noScript: "This page reads the work saved in your browser, and JavaScript is not running here. The new scenario below still reads as it stands.",
    },

    // Every line above (and in `finish` below) where Evelyn is the speaker, word for word. Each is a script for her
    // to approve, change or strike. None is a quote: she has not said any of them.
    approve: [
      "Bring the products on your bathroom counter. You will sort them, read their labels, and lay out a morning and an evening you can explain. You do not need to buy anything, and you do not need to live near my studio.",
      "This is how the label lesson opens. Answer before you read on. There is no wrong first answer, and I will tell you what I would say back to each one.",
      "Your skin does not have to look any different for this course to have been worth your money. If you can say what is on your shelf and why it is there, it did its job.",
      "I cannot see your skin through a course, and nothing here assesses a photo of it.",
      "I sell skincare, and this course does not need you to buy it",
      "I am an esthetician, and I sell the products I use, in my studio and in the Lumevina shop. When one of them is the example in a lesson, the lesson says so and gives the version that works with any product. You can finish this course without buying anything from me.",
      "Nothing on the shelf changed. The money did.",
      // the offer block on the entry page (offer.student, from docs/skin-school/review/OFFER.md)
      "Skin School is one course at one price. I am teaching it to a first group of up to 20 students, and I will ask that group what helped and what they could have skipped.",
      "Every lesson in all three levels, and the optional chapters. The Shelf Edit and your routine card, on screen and as pages you can print at home. One live class with me. A recap I record afterwards for anyone who could not come.",
      "One 45-minute group class on a Friday evening, Pacific time. Cameras are optional. You send general questions ahead of time, without health details, and I choose a few to answer. I do not assess anyone's skin in the group.",
      "The class itself is not recorded. I record a short recap on my own afterwards, and it is in your course within seven days.",
      "I will offer one new date. If that does not suit you, ask for a full refund any time before it.",
      "Private messages with me, and personal advice about your own skin. If you want me to look at your skin and your routine, that is my Personalized Skin Consultation. It is booked and paid for separately, at its listed price, and I sell the products I may recommend in it.",
      "Skin School is education for adults. It is not personal or medical advice, and I do not promise a change in your skin. You can finish it without buying anything from me.",
      // beside the one question at the finish (copy.finish.questionHelp)
      "If the question is about your own skin, it is one for a person who can look at it. With me that is a Personalized Skin Consultation, booked and paid for separately, and I sell the products I may recommend in it. A question about a prescription, a pregnancy or a reaction goes to your doctor or pharmacist, and it should not wait.",
    ],
  },

  // The finish (/skin-school/finish/). DRAFT, written 2026-12-14, not reviewed by Evelyn.
  // `scenario` is one body block (a `case`, docs/skin-school/CONTRACT.md section 6): rewrite it here and rebuild.
  // Every feedback line in the scenario is written as the teacher answering a student, so the whole block is a script
  // for Evelyn to approve or rewrite, like the lines in copy.approve. She has not seen it.
  // The person, the shelf and every price are invented. The check-in questions are the routine card's own (the
  // owner's workbook, page 3). `pilot` holds the brief's two survey questions for the OWNER'S pilot survey (sent by
  // hand, see review/OFFER.md): they are kept here for the record and are not shown on the student's finish
  // (contract, section 10). Nothing is ever sent: a check-in is a calendar file the student downloads.
  finish: {
    scenario: {
      type: "case",
      id: "new-shelf",
      title: "The same shelf, a smaller budget",
      fiction: "Fictional exercise. Dana, her shelf and every price are invented.",
      scene: "Dana is the invented person whose <a href=\"skin-school/shelf/\">sample shelf</a> is in the Shelf Edit. Three months on, her sunscreen is nearly empty and her moisturizer has about a month left. This month she has $25 for skincare. Her cart holds two things: a broad-spectrum SPF 30 for $19, and the $38 jar again, now marked \"back in stock.\"",
      steps: [
        {
          say: "Nothing on the shelf changed. The money did.",
          ask: "What happens to the cart?",
          opts: [
            { x: "The sunscreen stays in. The jar comes out.",
              fb: "You put the money on the step that is about to run out. The jar is the same jar it was three months ago, and \"back in stock\" is a fact about the store, not about her skin. One thing to check before she pays: is this a sunscreen she will wear every morning?" },
            { x: "The jar stays in, while it is in stock. She makes the sunscreen last.",
              fb: "Look at what \"make it last\" means at the sink: less on the face each morning, or some mornings without. A sunscreen is tested at the amount in its directions, so using less generally means less protection than the label states. The jar would be replacing a moisturizer she likes and still has a month of. What would it need to do better?" },
            { x: "Both come out. She buys nothing this month.",
              fb: "Buying nothing is a real ending, and for the jar it holds up. The sunscreen is different, because it is about to be empty and she uses it every morning. An empty list works when nothing on the shelf is running out." },
            { x: "Nothing yet. There is a question to ask first.",
              fb: "Then name it, and who answers it. \"Is the $19 one broad spectrum, SPF 30 or higher?\" is a question for the label. \"Will I wear it?\" is one only she can answer, with a sample or a small size. Neither needs to wait for anyone else." },
          ],
          then: "She tried a sample of the $19 sunscreen last summer. It felt greasy on her, and within a week she had stopped putting it on.",
        },
        {
          ask: "Does that change the answer?",
          opts: [
            { x: "No. It is in budget. She buys it and puts up with it.",
              fb: "She already ran that experiment, and it ended with the tube in a drawer. A sunscreen she does not put on protects nothing, whatever the label says. The price was never the only test." },
            { x: "Yes. She looks for another broad-spectrum SPF 30 or higher that she will wear, inside the $25.",
              fb: "That keeps both facts in play: the label has to say broad spectrum and SPF 30 or higher, and she has to be willing to wear it. Texture is a fair reason to pass on a product. It tells her nothing about how well the other one protects, only whether it will get used." },
            { x: "Yes. She skips sunscreen until next month.",
              fb: "That solves the budget and leaves the gap. If nothing in the $25 suits her, that is a question worth taking to someone who knows the products: which broad-spectrum SPF 30 or higher has a lighter finish. Shade, a hat and timing help in the meantime, and they are not a replacement." },
          ],
        },
      ],
      save: { prompt: "In one sentence: what did you check here that you would not have checked before the course?" },
    },
    // What a reviewer should verify in the scenario before it is shown to students.
    claims: [
      { text: "A sunscreen is tested at the amount in its directions, so using less generally means less protection than the label states.", kind: "regulation", source: "https://www.fda.gov/drugs/understanding-over-counter-medicines/sunscreen-how-help-protect-your-skin-sun", status: "pending-source", uncertainty: "Recalled, not opened on the day this was written. Check the wording against the FDA page and the product's own directions." },
      { text: "Broad spectrum, SPF 30 or higher.", kind: "evelyn", source: "knowledge/client-questions/cq-routine.md", status: "verified", uncertainty: "Her answer to \"Which sunscreen should I use?\" It is general, not a recommendation for one person." },
      { text: "Shade, a hat and timing help in the meantime, and they are not a replacement.", kind: "research", source: "https://www.aad.org/public/everyday-care/sun-protection/shade-clothing-sunscreen/how-to-apply-sunscreen", status: "pending-source", uncertainty: "Recalled, not opened on the day this was written." },
    ],
    checkins: {
      d7: { days: 7, h: "After a week", q: "Which step felt easy? Which did I tend to skip?", pilot: "What did you do differently the next time you reached for a product?" },
      d30: { days: 30, h: "After a month", q: "Would I make the same shopping decision today? Why?", pilot: "Which part could you have skipped?" },
    },
  },

  // PROPOSAL ONLY: the offer decision of December 14, 2026 (docs/skin-school/review/OFFER.md has the working).
  // `confirmed` stays false until the owner says otherwise, and while it is false the entry page prints
  // "Proposed, not yet confirmed" above everything read from here. Nothing is on sale, and no money is taken until
  // the three gates in `gates` are true.
  offer: {
    status: "proposal",
    confirmed: false,
    currency: "USD",
    name: "Skin School, the first group",
    pilot: {
      price: 99,
      seats: 20,
      access: "12 months from the day of enrollment (proposed). Not lifetime. Printed pages are the student's to keep. Cannot be honoured today: there are no accounts, and access is one browser's storage.",
      includes: [
        "Every lesson in all three levels, and the optional chapters (40 lessons)",
        "The Shelf Edit and the routine card, on screen and as pages to print at home",
        "One 45-minute live group class with Evelyn on a Friday evening, Pacific time",
        "A recap Evelyn records on her own afterwards, in the course within seven days",
      ],
    },
    // The later test price. INTERNAL: never printed on a student page (no struck-through or "afterwards" price).
    standard: { price: 129, printed: false, note: "Tested on a second group only if the pilot's thresholds hold (OFFER.md). Later groups get the recorded recap in place of the live class." },
    supportLimits: "No private messages with Evelyn and no personal skin assessments, in the course or in the group class. Access and payment questions get a reply within two days (who answers is an open decision). General lesson questions go on the class question form, without health details. Personal questions belong in a separately booked consultation. Anything about a prescription, a pregnancy or a reaction goes to a doctor or pharmacist and never waits for a class.",
    refund: "Proposed: a full refund within 14 days of enrolling, for any reason, with no lesson-count test (the shop's existing window). Missing the class is not a separate reason; the recap covers it. If Evelyn moves the class she offers one new date, or a full refund on request until that date. Not yet confirmed.",
    privateHelp: {
      name: "Personalized Skin Consultation",
      listing: "#svc-menu",   // the consultation's own listing on the home page; the course never prints its price
      note: "Not bundled, credited or discounted. Mentioned twice only: under \"What is not included\" on the offer, and beside the one question at the finish. Never inside a lesson. No messaging plan. Whether video consultations can be offered to students outside California is unverified.",
    },
    promotion: "One only: the first group itself. Twenty places at $99 with one live class with Evelyn, for the true reason (first group, feedback asked for). The cap is real because it is the class size. Not run: a struck-through or \"$129 afterwards\" price, a countdown, a seats-left counter, a code, a member rate, an upgrade credit, a kit, money off a first visit, a free or credited consultation, points or a welcome reward on the course.",
    enrollment: "simulated", // tier "preview", set by the button "Unlock the private preview (no payment)"
    // What the entry page prints, in this order (OFFER.md, "Student-facing copy for the offer block").
    // First person: scripts for Evelyn, NOT her words; every line is repeated in copy.approve. `unset` is shown in
    // place of a bracketed line that may appear only once it is confirmed.
    student: {
      intro: "Skin School is one course at one price. I am teaching it to a first group of up to 20 students, and I will ask that group what helped and what they could have skipped.",
      priceNote: "once, in US dollars",
      rows: [
        { id: "price", k: "Price", price: true, x: "The same for everyone in the first group." },
        { id: "get", k: "What you get", x: "Every lesson in all three levels, and the optional chapters. The Shelf Edit and your routine card, on screen and as pages you can print at home. One live class with me. A recap I record afterwards for anyone who could not come." },
        { id: "access", k: "How long you have it", x: "12 months from the day you enroll. Anything you print is yours to keep." },
        { id: "class", k: "The live class", x: "One 45-minute group class on a Friday evening, Pacific time. Cameras are optional. You send general questions ahead of time, without health details, and I choose a few to answer. I do not assess anyone's skin in the group.",
          unset: "The date is not set. It will be shown here, with your local time beside Pacific time, once it is." },
        { id: "miss", k: "If you miss it", x: "The class itself is not recorded. I record a short recap on my own afterwards, and it is in your course within seven days." },
        { id: "move", k: "If I have to move it", x: "I will offer one new date. If that does not suit you, ask for a full refund any time before it." },
        { id: "not", k: "What is not included", x: "Private messages with me, and personal advice about your own skin. If you want me to look at your skin and your routine, that is my {consult}. It is booked and paid for separately, at its listed price, and I sell the products I may recommend in it." },
        { id: "questions", k: "Questions", x: "If you cannot get into the course, or it is about your payment, you get an answer within two days. A question about a prescription, a pregnancy or a reaction belongs with your doctor or pharmacist, and it should not wait for a class." },
        { id: "refund", k: "Refunds", x: "Ask within 14 days of enrolling and you get all of it back. It does not matter how many lessons you have opened." },
        { id: "what", k: "What this is", x: "Skin School is education for adults. It is not personal or medical advice, and I do not promise a change in your skin. You can finish it without buying anything from me." },
        { id: "after", k: "After the first group", x: "Later groups get the recorded recap in place of the live class. Their price is not set yet." },
      ],
      button: "Enroll in the first group",   // not rendered while the offer is a proposal
    },
    // Take no money until all three are true (OFFER.md, "The decision").
    gates: [
      "The class date is confirmed",
      "Evelyn has reviewed the lessons",
      "Paid access exists on the server (today every lesson ships in the static files and the unlock changes one browser only)",
    ],
    open: [
      "Whether Evelyn will hold a lower first price ($99) or start at $129",
      "Whether she will teach live on a Friday at 5:30 PM Pacific, or prefers 9:00 AM Pacific",
      "Who answers student messages, and whether the two-day reply is promised",
      "Video consultations for students outside California (unverified)",
      "Under-18 buyers, the refund window, and tax on a digital course",
      "Real paid access (needs server work; nothing in these static pages is protected)",
    ],
  },

  // PROPOSAL ONLY. No date is set. A student sees the date, their local time with Pacific time, the capacity, the
  // missed-class option and the rescheduling term as confirmed facts only once `confirmed` is true and `date` is set.
  // Until then the course home shows this block to a reviewer only (?review=1).
  friday: {
    status: "proposal",
    confirmed: false,
    date: null,
    timePacific: "5:30 to 6:15 PM",
    timeEastern: "8:30 to 9:15 PM",
    when: "A Friday, 5:30 to 6:15 PM Pacific (8:30 to 9:15 PM Eastern), half an hour after the studio closes at 5. The date is not set. Evelyn's alternative is 9:00 AM Pacific (noon Eastern).",
    capacity: 20,
    minutes: 45,
    agenda: [
      { minutes: 5, what: "A student poll on the second jar: buy, leave it, or find out more" },
      { minutes: 15, what: "Evelyn does a live Shelf Edit on the course's fictional shelf, with props she has approved" },
      { minutes: 10, what: "One fact changes and the group re-sorts the shelf in the chat" },
      { minutes: 10, what: "Four or five general questions, chosen in advance, without health details" },
      { minutes: 5, what: "Everyone saves one decision of their own" },
    ],
    recap: "The live room is not recorded, so no student appears in anything. Evelyn records 10 to 15 minutes alone straight afterwards, with captions and a transcript, and it is in the course within seven days. It becomes the walkthrough for later groups.",
    rules: [
      "Cameras optional",
      "Questions by chat, collected in advance on a form that says no health details and closes at 5 PM Pacific on the Wednesday before",
      "No open microphone and no personal assessments in the group; anything personal gets her existing hand-off line",
      "Someone other than Evelyn admits people and runs the chat",
      "One class only: no second class or series is promised",
      "If she must move it: one new date, or a full refund on request until that date",
    ],
  },
};
