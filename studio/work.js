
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
    "Every one takes ", { say: "bookings", id: "timetable", screen: "today" }, " or ", { say: "orders", id: "tray-and-tongs", screen: "orders" },
    ". It can ", { say: "hold a card", id: "the-room", screen: "visit" }, ", ", { say: "take a deposit", id: "walk-in", screen: "visit" },
    ", ", { say: "charge", id: "timetable", screen: "checkout" }, " or ", { say: "refund", id: "timetable", screen: "refund" },
    ". It sells ", { say: "gift cards", id: "stationery", screen: "people-gifts" }, " and ", { say: "monthly plans", id: "route", screen: "people-members" },
    " if you do. It ", { say: "remembers every client", id: "timetable", screen: "client" },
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
      palette: ["#E9EDE4", "#17584A", "#12332B", "#8C2B20", "#D9A94A"], type: ["Manufacturing Consent", "Libre Franklin"],
      light: "#F4E3BC", ground: "#C9CBC1", strip: 120, mid: 120, slice: 132, band: 180,
      pages: [["site", "work/timetable/index.html"], ["client", "work/timetable/account.html", "Open a sample client’s page"], ["owner", "work/timetable/owner.html", "Check out the one in the chair"]] },

    { id: "route", style: "Route", trade: "carcare", client: "Marea Mobile Detail", short: "Marea", status: "sample",
      note: "Route, sample shop", asks: "Which day are you near me?", at: "10:10",
      leads: "The coast from above, alive. Pick a day and the van drives there.",
      both: "Book a day on the left. It lands on the right",
      try: "Tap a day and watch the van",
      built: ["A ZIP gives the day the van is near", "Books with a $40 deposit", "Monthly plans by size of car", "Gift cards"],
      palette: ["#1D64A8", "#E1EBD3", "#E2441F", "#0C5A3C"], type: ["Barlow"],
      light: "#5FA0DA", ground: "#E1EBD3", strip: 317, mid: 38, slice: 216, band: 90,
      pages: [["site", "work/route/index.html"], ["client", "work/route/account.html", "Open a sample client’s bookings"], ["owner", "work/route/owner.html", "Check out the car at this stop"]] },

    { id: "paint-code", style: "Paint Code", trade: "carcare", client: "Halide Paint Studio", short: "Halide", status: "sample",
      note: "Paint Code, sample shop", asks: "What does my paint need?", at: "10:10",
      leads: "A car in your color under a lamp, half corrected. The light shows the difference.",
      both: "Book the bay on the left. It lands on the right",
      try: "Move the lamp across the tape",
      built: ["What you see in the sun picks the service", "Books the bay for days at a time", "Holds $300 on a card, charges nothing yet"],
      palette: ["#C9CAC6", "#141516", "#8E1220", "#D9C48F"], type: ["Schibsted Grotesk"],
      light: "#E4574E", ground: "#C9CAC6", strip: 142, mid: 170, slice: 452, band: 150,
      pages: [["site", "work/paint-code/index.html"], ["client", "work/paint-code/account.html", "Open a sample car’s record"], ["owner", "work/paint-code/owner.html", "Check in the next car"]] },

    { id: "lane-board", style: "Lane Board", trade: "carcare", client: "Skylark Hand Car Wash", short: "Skylark", status: "sample",
      note: "Lane Board, sample shop", asks: "How long is the line?", at: "11:40",
      leads: "The lot from above. The cars are the line, the bays are the prices.",
      both: "Pay ahead on the left. It lands on the right",
      try: "Tap a number and pay ahead",
      built: ["The line, live, from the owner’s side", "Pay ahead and skip the pay lane", "All month plans", "Books of five and gift cards"],
      palette: ["#3FC9C0", "#14254F", "#FFF6E0", "#FFD23F"], type: ["Shrikhand", "Figtree"],
      light: "#3FC9C0", ground: "#3FC9C0", strip: 219, mid: 274, slice: 548, band: 28,
      pages: [["site", "work/lane-board/index.html"], ["client", "work/lane-board/account.html", "Open a sample member’s plan"], ["owner", "work/lane-board/owner.html", "Scan a code"]] },

    { id: "the-room", style: "The Room", trade: "restaurants", client: "Damson", short: "Damson", status: "sample",
      note: "The Room, sample restaurant", asks: "Can I get a table tonight?", at: "17:05",
      leads: "The dining room from above, a lamp lit on every table you can still have.",
      both: "Take a table on the left. It lands on the right",
      try: "Tap a table with a time on it",
      built: ["Pick your table in the room itself", "Holds $20 a person, charged only if they don’t come", "Gift cards"],
      palette: ["#6B1D2E", "#F5EFE4", "#D4AFA9", "#C9D6A3"], type: ["Libre Caslon Display", "Libre Caslon Text", "Work Sans"],
      light: "#D4AFA9", ground: "#6B1D2E", strip: 44, mid: 34, slice: 668, band: 78,
      pages: [["site", "work/the-room/index.html"], ["client", "work/the-room/account.html", "Open a sample guest’s tables"], ["owner", "work/the-room/owner.html", "Seat the next party"]] },

    { id: "tray-and-tongs", style: "Tray & Tongs", trade: "restaurants", client: "La Vitrina", short: "La Vitrina", status: "sample",
      note: "Tray & Tongs, sample bakery", asks: "What is still in the case?", at: "10:40",
      leads: "The bakery case, count for count. Take a concha and it leaves the pan.",
      both: "Order on the left. It lands on the right",
      try: "Tap a concha onto your tray",
      built: ["Counts the bread down as it sells", "Pays for a tray before pickup", "Cakes booked for a day", "Gift cards"],
      palette: ["#F2A9B8", "#37190F", "#FFFBF4", "#C98A45", "#8E1230"], type: ["Sansita", "Asap"],
      light: "#F2A9B8", ground: "#F2A9B8", strip: 274, mid: 250, slice: 28, band: 336,
      pages: [["site", "work/tray-and-tongs/index.html"], ["client", "work/tray-and-tongs/account.html", "Open a sample customer’s orders"], ["owner", "work/tray-and-tongs/owner.html", "Start the next order"]] },

    { id: "over-the-coals", style: "Over the Coals", trade: "restaurants", client: "Pinquito Barbecue Co.", short: "Pinquito", status: "sample",
      note: "Over the Coals, sample caterer", asks: "How much food for 40 people?", at: "11:30",
      leads: "Say how many people. The pit fills and the price changes with it.",
      both: "Ask for a date on the left. It lands on the right",
      try: "Change how many people",
      built: ["Pounds, sides and price for any crowd", "Checks the date before anyone calls", "Pickup, brought to you, or cooked there", "Gift cards"],
      palette: ["#EFA92F", "#A3160F", "#17120D", "#FFF6E0"], type: ["Dela Gothic One", "Zilla Slab"],
      light: "#EFA92F", ground: "#EFA92F", strip: 296, mid: 392, slice: 484, band: 330,
      pages: [["site", "work/over-the-coals/index.html"], ["client", "work/over-the-coals/account.html", "Open a sample customer’s jobs"], ["owner", "work/over-the-coals/owner.html", "Open a day with a party on it", "calendar"]] },

    { id: "cat-eye", style: "Cat Eye", trade: "spas", client: "Slow Magnet", short: "Slow Magnet", status: "sample",
      note: "Cat Eye, sample nail studio", asks: "What does my set cost?", at: "11:20",
      leads: "Your set on your own skin tone. The price and the time change as you build it.",
      both: "Book a set on the left. It lands on the right",
      try: "Move across the nails",
      built: ["Priced by length, finish and pearls", "Books as long as that set takes, $30 down", "Keeps every set, to book it again"],
      palette: ["#7B4730", "#FFF1E2", "#1F5F62", "#33170C"], type: ["Chonburi", "Wix Madefor Text"],
      light: "#6FE3CF", ground: "#7B4730", strip: 250, mid: 300, slice: 125, band: 230,
      pages: [["site", "work/cat-eye/index.html"], ["client", "work/cat-eye/account.html", "See a sample client’s sets"], ["owner", "work/cat-eye/owner.html", "Check in the next set"]] },

    { id: "stationery", style: "Stationery", trade: "spas", client: "Marchbank", short: "Marchbank", status: "sample",
      note: "Stationery, sample spa", asks: "Can I send a gift today?", at: "11:20",
      leads: "A gift card you write on, in an envelope lined with the room’s wallpaper.",
      both: "Book or send on the left. It lands on the right",
      try: "Write a name on the card",
      built: ["Write it, sign it, send it or print it", "What is left on a card, counted down", "Books a visit with a 20% deposit"],
      palette: ["#CBBFE8", "#15392C", "#FFFDF6", "#C93A1E"], type: ["Rosarivo", "Ysabeau Office"],
      light: "#CBBFE8", ground: "#CBBFE8", strip: 198, mid: 284, slice: 658, band: 230,
      pages: [["site", "work/stationery/index.html"], ["client", "work/stationery/account.html", "Open a sample guest’s visits"], ["owner", "work/stationery/owner.html", "Check in the next one"]] },

    { id: "the-hour", style: "The Hour", trade: "spas", client: "Back by One", short: "Back by One", status: "sample",
      note: "The Hour, sample spa", asks: "What fits in 30 minutes?", at: "11:20",
      leads: "The hour as a dish. Say how long you have and it fills with your facial.",
      try: "Tap 45 and watch the dish fill",
      built: ["Every minute of a facial, laid out", "Says when they are done, not only when they start", "Shows who is at the chairs, day by day"],
      palette: ["#FFAE73", "#3A1230", "#FFF4E6", "#EE4F7E"], type: ["Parkinsans", "Reddit Sans"],
      light: "#FFAE73", ground: "#FFAE73", strip: 366, mid: 420, slice: 668, band: 300,
      pages: [["site", "work/the-hour/index.html"], ["client", "work/the-hour/account.html", "Open a sample client’s visits"], ["owner", "work/the-hour/owner.html", "Check out the one in the chair"]] },

  ]
};
