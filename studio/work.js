
window.STUDIO = {
  name: "Storefront Studio",   // a placeholder until the real name is chosen
  email: "",                   // empty: the form gives the message to copy instead of opening a mail app

  trades: [
    { id: "barbers", word: "barbers" },
    { id: "carcare", word: "car care" },
    { id: "restaurants", word: "restaurants" },
    { id: "spas", word: "spas" }
  ],

  pageWords: { site: "Website", client: "Client’s page", owner: "Your side", app: "Booking app" },

  
  behind: [
    "Every one takes ", { say: "bookings", id: "timetable", screen: "today" }, ". It can ", { say: "hold a card", id: "timetable", screen: "visit" }, ", ", { say: "take a deposit", id: "walk-in", screen: "visit" },
    ", ", { say: "charge", id: "timetable", screen: "checkout" }, " or ", { say: "refund", id: "timetable", screen: "refund" },
    ". It sells ", { say: "gift cards", id: "timetable", screen: "people-gifts" }, " and monthly plans if you do. It ", { say: "remembers every client", id: "timetable", screen: "client" },
    ", and you run it from ", { say: "your phone", id: "timetable", screen: "calendar" }, "."
  ],

  
  moved: {},

  
  styles: [
    { id: "walk-in", style: "Walk In", trade: "barbers", client: "Basalt", short: "Basalt", status: "sample",
      note: "Walk In, sample shop", asks: "Is there a chair open?", at: "11:20",
      leads: "Scroll and you walk in off the street, past the chairs, up to the one that is free.",
      try: "", // the first screen says it, and the hint would lie over the bar with the open chair
      built: ["Ends at the next open chair", "Books on a receipt that adds itself up", "Hot towel, lineup or wash on top", "$15 down, taken off the price"],
      palette: ["#0F0D0B", "#ECE7DC", "#8A8378", "#B5261C"], type: ["Archivo"],
      light: "#ECE7DC", ground: "#2B2723", strip: 330, mid: 380, slice: 420, band: 200,
      pages: [["site", "work/walk-in/index.html"], ["client", "work/walk-in/account.html", "Open a sample client’s page"], ["owner", "work/walk-in/owner.html", "Check out the one in the chair"]] },

    { id: "cut-index", style: "House List", trade: "barbers", client: "UPSCALE Members Barber Suite", short: "UPSCALE", status: "client",
      note: "House List, made for UPSCALE", asks: "What do they do here?", at: "11:20",
      leads: "Three services in large, light type. Then a black room for the work, every cut with its name.",
      try: "Tap Haircut, or see the work",
      built: ["Books on the page and keeps a card", "Every photo is labeled and says what to ask for", "Move or cancel from the emailed link", "Past cuts, and the same again"],
      palette: ["#DFE2E4", "#0B0B0C", "#FFFFFF", "#76B900"], type: ["Big Shoulders", "Familjen Grotesk"],
      light: "#DFE2E4", ground: "#DFE2E4", strip: 150, mid: 340, slice: 440, band: 205,
      pages: [["site", "work/upscale-site/index.html"], ["client", "work/upscale-site/account.html", "Open a sample client’s page"], ["owner", "work/upscale-site/owner.html", "Check in the next one"]] },

    { id: "timetable", style: "Sundial", trade: "barbers", client: "Layover Barbers", short: "Layover", status: "sample",
      note: "Sundial, sample shop", asks: "Can I get in today?", at: "11:20",
      leads: "The shop itself, from open to close. Pull the day along and the sun crosses the floor.",
      try: "Pull the day along",
      built: ["Books the next open chair", "Keeps a card. Nothing is charged until the visit", "$20 if they don’t come", "Five haircuts paid ahead", "Gift cards"],
      palette: ["#E3E6E9", "#5A3424", "#2B1A14", "#7E1F24", "#D9A94A"], type: ["Manufacturing Consent", "Libre Franklin"],
      light: "#F4E3BC", ground: "#C6C9CC", strip: 120, mid: 120, slice: 132, band: 180,
      pages: [["site", "work/timetable/index.html"], ["client", "work/timetable/account.html", "Open a sample client’s page"], ["owner", "work/timetable/owner.html", "Check out the one in the chair"]] },

    { id: "last-rinse", style: "Last Rinse", trade: "carcare", client: "Last Rinse Mobile Detail", short: "Last Rinse", status: "sample", // the car wash on the public copy
      note: "Last Rinse, sample car wash", asks: "How much if you come to me?", at: "10:10",
      leads: "Scroll and a muddy coupe is washed, buffed and driven into the sunset.",
      both: "Ask for a time on the left. It lands on the right",
      try: "Scroll slowly to wash the car",
      built: ["A film you scroll, with the prices at the end", "Four packages with their prices", "A ZIP check for LA and Orange County", "Ask for a time without leaving the page"],
      palette: ["#0B0D10", "#EAF6FA", "#A8E6FF", "#EEF1F4"], type: ["Anybody", "Onest"],
      light: "#A8E6FF", ground: "#0B0D10", strip: 30, mid: 390, slice: 40, band: 330,
      pages: [["site", "work/last-rinse/index.html"], ["client", "work/last-rinse/account.html", "Open a sample client’s visits"], ["owner", "work/last-rinse/owner.html", "Check out the car you’re at"]] },

  ]
};
