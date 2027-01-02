/* Everything the studio says about itself and about each site. Both pages read this file. */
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

  /* The sentence in the second section. Words in order; an entry with an id is a link to that screen of that
     site's owner page, and its picture is shots/behind-<n>-390.webp and -834.webp. A screen that is not in the console yet has no
     picture, and then its phrase is a plain word. */
  behind: [
    "Every one takes ", { say: "bookings", id: "timetable", screen: "today" }, ". It can ", { say: "hold a card", id: "timetable", screen: "visit" }, ", ", { say: "take a deposit", id: "walk-in", screen: "visit" },
    ", ", { say: "charge", id: "timetable", screen: "checkout" }, " or ", { say: "refund", id: "timetable", screen: "refund" },
    ". It sells ", { say: "gift cards", id: "timetable", screen: "people-gifts" }, " and monthly plans if you do. It ", { say: "remembers every client", id: "timetable", screen: "client" },
    ", and you run it from ", { say: "your phone", id: "timetable", screen: "calendar" }, "."
  ],

  /* Addresses that were handed out before. */
  moved: { "studio-bay": "curbside", "candlelit": "con-todo" },

  /* status: client   a real shop, shown with its owner's OK
             study    a second style on that shop's prices
             sample   a made-up shop
             preview  a real shop that has not approved it yet
             request  nothing to open here
     off: true takes a site off both pages and out of the count.
     at: the hour of the shop's day its demo opens at (?demoTime). Pick one when the shop is open and half full.
     try is the line under the name while the site is open, both the line when its two sides stand next to each other.
     pages: which, where, the line to try on it, and for the shop's side the screen it opens on when that is not its first.
     Order here is the order on the shelf.
     strip and slice: where the small pictures of the viewer's lists are cut out of the 390 and the 1024 wide one, in pixels from the top and
     from the left. mid and band are not used any more.
     Pictures: shots/<id>-390.webp, -768, -1440 and -slice, all taken by tools/shoot.mjs.
     Linen's were made by hand: there is no copy of it here to photograph. */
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

    { id: "timetable", style: "Lamplight", trade: "barbers", client: "Layover Barbers", short: "Layover", status: "sample",
      note: "Lamplight, sample shop", asks: "Can I get in today?", at: "11:20",
      leads: "A dark shop. A lamp is on over every chair that’s free, and the time stands in that barber’s mirror.",
      try: "Pull the times along",
      built: ["Books the next open chair", "Keeps a card. Nothing is charged until the visit", "$20 if they don’t come", "Five haircuts paid ahead", "Gift cards"],
      palette: ["#0E0907", "#862329", "#FFDFA6", "#F1E8DA"], type: ["Manufacturing Consent", "Libre Franklin"],
      light: "#FFDFA6", ground: "#0E0907", strip: 120, mid: 120, slice: 132, band: 180,
      pages: [["site", "work/timetable/index.html"], ["client", "work/timetable/account.html", "Open a sample client’s page"], ["owner", "work/timetable/owner.html", "Check out the one in the chair"]] },

    { id: "house-menu", style: "House Menu", trade: "barbers", client: "UPSCALE Members Barber Suite", short: "UPSCALE", status: "study", off: true, // not one of the three for its trade
      note: "House Menu, made for UPSCALE", asks: "What does it cost?", at: "11:20",
      leads: "The price wall. Every price and time in view before a single tap.",
      try: "Tap a price, then pick a time",
      built: ["All ten prices with nothing to open", "Books on the page", "Same as last time, in two taps"],
      palette: ["#1F3D32", "#F3EDE1", "#7A2430", "#FBF9F4"], type: ["Eczar", "Instrument Sans"],
      light: "#F3EDE1", ground: "#1F3D32", strip: 119, mid: 100, slice: 20, band: 100,
      pages: [["site", "work/upscale-templates/house-menu/index.html"], ["client", "work/upscale-templates/house-menu/account.html", "Book first, then find it here"],
        ["owner", "work/upscale-templates/house-menu/owner.html", "Check in the next one"]] },

    { id: "guard-steel", style: "Guard Light", trade: "barbers", client: "Low Guard Barbers", short: "Low Guard", status: "sample", off: true, // not one of the three for its trade
      note: "Guard Light, sample shop", asks: "What number should I get?", at: "11:20",
      leads: "Five clipper guards in the sun, 0 to 4. The prices stand in the light each one throws.",
      try: "Press a guard, then a time",
      built: ["Books with a $10 deposit", "Remembers the guard they had last time", "Gift cards and a first-visit code"],
      palette: ["#F8FAFB", "#BDE8FB", "#93D1FB", "#77B4FA", "#6D9BF6", "#0A1020"], type: ["M PLUS Rounded 1c"],
      light: "#77B4FA", ground: "#F8FAFB", strip: 384, mid: 330, slice: 425, band: 300,
      pages: [["site", "work/fade-district/index.html"], ["client", "work/fade-district/account.html", "Open a sample client’s page"], ["owner", "work/fade-district/owner.html", "Check out the one in the chair"]] },

    { id: "studio", style: "Studio", trade: "barbers", client: "UPSCALE Members Barber Suite", short: "UPSCALE", status: "study", off: true, // not one of the three for its trade
      note: "Studio, made for UPSCALE", asks: "Which one do I need?", at: "11:20",
      leads: "One question, one answer, one price.",
      try: "Answer it, then pick a time",
      built: ["One answer lands on one service", "Shows the service it is easily confused with", "Books on the page"],
      palette: ["#CDC9AE", "#4C5233", "#26282A", "#F3F2EE"], type: ["Young Serif", "Source Sans 3"],
      light: "#CDC9AE", ground: "#CDC9AE", strip: 112, mid: 104, slice: 10, band: 70,
      pages: [["site", "work/upscale-templates/studio/index.html"], ["client", "work/upscale-templates/studio/account.html", "Book first, then find it here"],
        ["owner", "work/upscale-templates/studio/owner.html", "Check in the next one"]] },

    { id: "work-order", style: "Work Order", trade: "carcare", client: "Hilltop Detail Shop", short: "Hilltop", status: "sample", off: true, // not one of the three for its trade
      note: "Work Order, sample shop", asks: "How much for my car?", at: "10:10",
      leads: "The shop’s yellow work order. Tick the boxes and it adds itself up.",
      both: "Book a day on the left. It lands on the right",
      try: "Tick what you drive",
      built: ["One tick changes every price", "Books a day with a $50 deposit", "Small jobs keep a card instead", "Gift cards"],
      palette: ["#F7EA9A", "#18233D", "#FFFDF2", "#2E2A6B", "#B3261E"], type: ["Sofia Sans Extra Condensed", "Sofia Sans", "Courier Prime"],
      light: "#F7EA9A", ground: "#F7EA9A", strip: 32, mid: 36, slice: 4, band: 25,
      pages: [["site", "work/work-order/index.html"], ["client", "work/work-order/account.html", "Book first, then find it here"], ["owner", "work/work-order/owner.html", "Check out the first car"]] },

    { id: "curbside", style: "Curbside", trade: "carcare", client: "MD Cleaning Solutions", short: "MD Cleaning", status: "preview",
      note: "Curbside, MD Cleaning preview", asks: "How much if you come to me?", at: "10:10",
      leads: "Scroll and a muddy coupe is washed, buffed and driven into the sunset.",
      both: "Ask for a time on the left. It lands on the right",
      try: "Scroll slowly to wash the car",
      built: ["A film you scroll, with the prices at the end", "Four packages at the flyer’s prices", "A ZIP check for LA and Orange County", "Ask for a time without leaving the page"],
      palette: ["#0B0D10", "#EAF6FA", "#A8E6FF", "#EEF1F4"], type: ["Anybody", "Onest"],
      light: "#A8E6FF", ground: "#0B0D10", strip: 30, mid: 390, slice: 40, band: 330,
      pages: [["site", "work/md-cleaning/index.html"], ["client", "work/md-cleaning/account.html", "Open a sample client’s visits"], ["owner", "work/md-cleaning/owner.html", "Check out the car you’re at"]] },

    { id: "cumulus", style: "Foam", trade: "carcare", client: "Cumulus Hand Car Wash", short: "Cumulus", status: "sample",
      note: "Foam, sample shop", asks: "When can you take my car?", at: "11:20",
      leads: "One wet car, seen from above. A cloud of foam rolls over it, and the next free time is written in the foam with a finger.",
      both: "Book a wash on the left. It lands on the right",
      try: "Wipe the foam off with a finger",
      built: ["Prices change with your car", "The page takes your car’s own paint", "Books the day and the time in place", "Keeps a card. Nothing is charged until the day"],
      palette: ["#8FBDE6", "#FFFFFF", "#0C2033", "#5C0F14"], type: ["Zen Maru Gothic"],
      light: "#8FBDE6", ground: "#8FBDE6", strip: 196, mid: 200, slice: 760, band: 200,
      pages: [["site", "work/cumulus/index.html"], ["client", "work/cumulus/account.html", "Open a sample client’s visits"], ["owner", "work/cumulus/owner.html", "Check out the car in bay 1"]] },

    { id: "last-rinse", style: "Last Rinse", trade: "carcare", client: "Last Rinse Mobile Detail", short: "Last Rinse", status: "sample", off: true, stands: true, // the car wash on the public copy
      note: "Last Rinse, sample car wash", asks: "How much if you come to me?", at: "10:10",
      leads: "Scroll and a muddy coupe is washed, buffed and driven into the sunset.",
      both: "Ask for a time on the left. It lands on the right",
      try: "Scroll slowly to wash the car",
      built: ["A film you scroll, with the prices at the end", "Four packages with their prices", "A ZIP check for LA and Orange County", "Ask for a time without leaving the page"],
      palette: ["#0B0D10", "#EAF6FA", "#A8E6FF", "#EEF1F4"], type: ["Anybody", "Onest"],
      light: "#A8E6FF", ground: "#0B0D10", strip: 30, mid: 390, slice: 40, band: 330,
      pages: [["site", "work/last-rinse/index.html"], ["client", "work/last-rinse/account.html", "Open a sample client’s visits"], ["owner", "work/last-rinse/owner.html", "Check out the car you’re at"]] },

    { id: "route", style: "Route", trade: "carcare", client: "Marea Mobile Detail", short: "Marea", status: "sample", off: true, // archived for now, December 30, 2026
      note: "Route, sample shop", asks: "Which day are you near me?", at: "10:10",
      leads: "The coast from above, alive. Pick a day and the van drives there.",
      both: "Book a day on the left. It lands on the right",
      try: "Tap a day and watch the van",
      built: ["A ZIP gives the day the van is near", "Books with a $40 deposit", "Monthly plans by size of car", "Gift cards"],
      palette: ["#1D64A8", "#E1EBD3", "#E2441F", "#0C5A3C"], type: ["Barlow"],
      light: "#5FA0DA", ground: "#E1EBD3", strip: 317, mid: 38, slice: 216, band: 90,
      pages: [["site", "work/route/index.html"], ["client", "work/route/account.html", "Open a sample client’s bookings"], ["owner", "work/route/owner.html", "Check out the car at this stop"]] },

    { id: "paint-code", style: "Paint Code", trade: "carcare", client: "Halide Paint Studio", short: "Halide", status: "sample", off: true, // archived for now, December 30, 2026
      note: "Paint Code, sample shop", asks: "What does my paint need?", at: "10:10",
      leads: "A car in your color under a lamp, half corrected. The light shows the difference.",
      both: "Book the bay on the left. It lands on the right",
      try: "Move the lamp across the tape",
      built: ["What you see in the sun picks the service", "Books the bay for days at a time", "Holds $300 on a card, charges nothing yet"],
      palette: ["#C9CAC6", "#141516", "#8E1220", "#D9C48F"], type: ["Schibsted Grotesk"],
      light: "#E4574E", ground: "#C9CAC6", strip: 142, mid: 170, slice: 452, band: 150,
      pages: [["site", "work/paint-code/index.html"], ["client", "work/paint-code/account.html", "Open a sample car’s record"], ["owner", "work/paint-code/owner.html", "Check in the next car"]] },

    { id: "lane-board", style: "Lane Board", trade: "carcare", client: "Skylark Hand Car Wash", short: "Skylark", status: "sample", off: true, // archived for now, December 30, 2026
      note: "Lane Board, sample shop", asks: "How long is the line?", at: "11:40",
      leads: "The lot from above. The cars are the line, the bays are the prices.",
      both: "Pay ahead on the left. It lands on the right",
      try: "Tap a number and pay ahead",
      built: ["The line, live, from the owner’s side", "Pay ahead and skip the pay lane", "All month plans", "Books of five and gift cards"],
      palette: ["#3FC9C0", "#14254F", "#FFF6E0", "#FFD23F"], type: ["Shrikhand", "Figtree"],
      light: "#3FC9C0", ground: "#3FC9C0", strip: 219, mid: 274, slice: 548, band: 28,
      pages: [["site", "work/lane-board/index.html"], ["client", "work/lane-board/account.html", "Open a sample member’s plan"], ["owner", "work/lane-board/owner.html", "Scan a code"]] },

    { id: "now-serving", style: "Now Serving", trade: "restaurants", client: "Ostuni Bros. Delicatessen", short: "Ostuni Bros.", status: "sample", off: true, // not one of the three for its trade
      note: "Now Serving, sample deli", asks: "When would mine be ready?", at: "11:50",
      leads: "The deli counter’s red number, and your place in the same line.",
      both: "Order on the left. It lands on the right",
      try: "Tap a price and take a number",
      built: ["Order ahead, pay, and get a number", "Rolls counted down as they sell", "Gift cards"],
      palette: ["#F6F7F4", "#15181A", "#C8241B", "#0B6B3A"], type: ["Libre Franklin"],
      light: "#EE4B41", ground: "#F6F7F4", strip: 190, mid: 180, slice: 24, band: 145,
      pages: [["site", "work/now-serving/index.html"], ["client", "work/now-serving/account.html", "Order first, then watch it here"], ["owner", "work/now-serving/owner.html", "Start the next number"]] },

    { id: "the-room", style: "The Room", trade: "restaurants", client: "Damson", short: "Damson", status: "sample", off: true, // archived for now, December 30, 2026
      note: "The Room, sample restaurant", asks: "Can I get a table tonight?", at: "17:05",
      leads: "The dining room from above, a lamp lit on every table you can still have.",
      both: "Take a table on the left. It lands on the right",
      try: "Tap a table with a time on it",
      built: ["Pick your table in the room itself", "Holds $20 a person, charged only if they don’t come", "Gift cards"],
      palette: ["#6B1D2E", "#F5EFE4", "#D4AFA9", "#C9D6A3"], type: ["Libre Caslon Display", "Libre Caslon Text", "Work Sans"],
      light: "#D4AFA9", ground: "#6B1D2E", strip: 44, mid: 34, slice: 668, band: 78,
      pages: [["site", "work/the-room/index.html"], ["client", "work/the-room/account.html", "Open a sample guest’s tables"], ["owner", "work/the-room/owner.html", "Seat the next party"]] },

    { id: "tray-and-tongs", style: "Tray & Tongs", trade: "restaurants", client: "La Vitrina", short: "La Vitrina", status: "sample", off: true, // archived for now, December 30, 2026
      note: "Tray & Tongs, sample bakery", asks: "What is still in the case?", at: "10:40",
      leads: "The bakery case, count for count. Take a concha and it leaves the pan.",
      both: "Order on the left. It lands on the right",
      try: "Tap a concha onto your tray",
      built: ["Counts the bread down as it sells", "Pays for a tray before pickup", "Cakes booked for a day", "Gift cards"],
      palette: ["#F2A9B8", "#37190F", "#FFFBF4", "#C98A45", "#8E1230"], type: ["Sansita", "Asap"],
      light: "#F2A9B8", ground: "#F2A9B8", strip: 274, mid: 250, slice: 28, band: 336,
      pages: [["site", "work/tray-and-tongs/index.html"], ["client", "work/tray-and-tongs/account.html", "Open a sample customer’s orders"], ["owner", "work/tray-and-tongs/owner.html", "Start the next order"]] },

    { id: "over-the-coals", style: "Over the Coals", trade: "restaurants", client: "Pinquito Barbecue Co.", short: "Pinquito", status: "sample", off: true, // archived for now, December 30, 2026
      note: "Over the Coals, sample caterer", asks: "How much food for 40 people?", at: "11:30",
      leads: "Say how many people. The pit fills and the price changes with it.",
      both: "Ask for a date on the left. It lands on the right",
      try: "Change how many people",
      built: ["Pounds, sides and price for any crowd", "Checks the date before anyone calls", "Pickup, brought to you, or cooked there", "Gift cards"],
      palette: ["#EFA92F", "#A3160F", "#17120D", "#FFF6E0"], type: ["Dela Gothic One", "Zilla Slab"],
      light: "#EFA92F", ground: "#EFA92F", strip: 296, mid: 392, slice: 484, band: 330,
      pages: [["site", "work/over-the-coals/index.html"], ["client", "work/over-the-coals/account.html", "Open a sample customer’s jobs"], ["owner", "work/over-the-coals/owner.html", "Open a day with a party on it", "calendar"]] },

    { id: "con-todo", style: "Con Todo", trade: "restaurants", client: "Taqueria Los Güeros", short: "Los Güeros", status: "preview", off: true, // archived for now, December 30, 2026
      note: "Con Todo, Los Güeros preview", asks: "What do you have?", at: "12:10",
      leads: "The whole menu on one screen. Pick the meat, then what it goes in.",
      both: "Order on the left. It lands on the right",
      try: "Tap a price to order it",
      built: ["One table of prices is the menu and the order", "In English and Spanish", "Pickup now or at a set time"],
      palette: ["#C3D640", "#14301F", "#FBFAEE", "#B8321B"], type: ["Truculenta", "Chivo"],
      light: "#C3D640", ground: "#C3D640", strip: 44, mid: 42, slice: 44, band: 45,
      pages: [["site", "work/los-gueros/index.html"], ["client", "work/los-gueros/account.html", "Order first, then watch it here"], ["owner", "work/los-gueros/owner.html", "Start the next order"]] },

    { id: "cat-eye", style: "Cat Eye", trade: "spas", client: "Slow Magnet", short: "Slow Magnet", status: "sample", off: true, // archived for now, December 30, 2026
      note: "Cat Eye, sample nail studio", asks: "What does my set cost?", at: "11:20",
      leads: "Your set on your own skin tone. The price and the time change as you build it.",
      both: "Book a set on the left. It lands on the right",
      try: "Move across the nails",
      built: ["Priced by length, finish and pearls", "Books as long as that set takes, $30 down", "Keeps every set, to book it again"],
      palette: ["#7B4730", "#FFF1E2", "#1F5F62", "#33170C"], type: ["Chonburi", "Wix Madefor Text"],
      light: "#6FE3CF", ground: "#7B4730", strip: 250, mid: 300, slice: 125, band: 230,
      pages: [["site", "work/cat-eye/index.html"], ["client", "work/cat-eye/account.html", "See a sample client’s sets"], ["owner", "work/cat-eye/owner.html", "Check in the next set"]] },

    { id: "stationery", style: "Stationery", trade: "spas", client: "Marchbank", short: "Marchbank", status: "sample", off: true, // archived for now, December 30, 2026
      note: "Stationery, sample spa", asks: "Can I send a gift today?", at: "11:20",
      leads: "A gift card you write on, in an envelope lined with the room’s wallpaper.",
      both: "Book or send on the left. It lands on the right",
      try: "Write a name on the card",
      built: ["Write it, sign it, send it or print it", "What is left on a card, counted down", "Books a visit with a 20% deposit"],
      palette: ["#CBBFE8", "#15392C", "#FFFDF6", "#C93A1E"], type: ["Rosarivo", "Ysabeau Office"],
      light: "#CBBFE8", ground: "#CBBFE8", strip: 198, mid: 284, slice: 658, band: 230,
      pages: [["site", "work/stationery/index.html"], ["client", "work/stationery/account.html", "Open a sample guest’s visits"], ["owner", "work/stationery/owner.html", "Check in the next one"]] },

    { id: "the-hour", style: "The Hour", trade: "spas", client: "Back by One", short: "Back by One", status: "sample", off: true, // archived for now, December 30, 2026
      note: "The Hour, sample spa", asks: "What fits in 30 minutes?", at: "11:20",
      leads: "The hour as a dish. Say how long you have and it fills with your facial.",
      try: "Tap 45 and watch the dish fill",
      built: ["Every minute of a facial, laid out", "Says when they are done, not only when they start", "Shows who is at the chairs, day by day"],
      palette: ["#FFAE73", "#3A1230", "#FFF4E6", "#EE4F7E"], type: ["Parkinsans", "Reddit Sans"],
      light: "#FFAE73", ground: "#FFAE73", strip: 366, mid: 420, slice: 668, band: 300,
      pages: [["site", "work/the-hour/index.html"], ["client", "work/the-hour/account.html", "Open a sample client’s visits"], ["owner", "work/the-hour/owner.html", "Check out the one in the chair"]] },

    { id: "hot-cold", style: "Hot / Cold", trade: "spas", client: "Rounds Bathhouse", short: "Rounds", status: "sample", off: true, // not one of the three for its trade
      note: "Hot / Cold, sample bathhouse", asks: "When can I come in?", at: "14:10",
      leads: "Twelve lockers, so twelve places. The board shows what is left.",
      both: "Take a locker on the left. It lands on the right",
      try: "Open a session and take a locker",
      built: ["Places left in every session", "Paid when they book", "Five sessions, or by the month"],
      palette: ["#DAF0F0", "#E65A34", "#0F222D", "#175467"], type: ["Epilogue", "Azeret Mono"],
      light: "#F0653E", ground: "#DAF0F0", strip: 288, mid: 276, slice: 836, band: 250,
      pages: [["site", "work/hot-cold/index.html"], ["client", "work/hot-cold/account.html", "Book first, then find it here"], ["owner", "work/hot-cold/owner.html", "Finish the first session"]] },

    { id: "pressure-map", style: "Pressure Map", trade: "spas", client: "Rhomboid", short: "Rhomboid", status: "sample", off: true, // not one of the three for its trade
      note: "Pressure Map, sample studio", asks: "What do I book for my neck?", at: "11:20",
      leads: "A drawn body. Mark where it hurts and the therapist gets the map.",
      try: "Tap where it hurts",
      built: ["Marks go to the therapist with the booking", "Works out how long it takes", "Keeps a card. Nothing is charged until the visit"],
      palette: ["#A7CDBD", "#1B1D1F", "#FBFCFD", "#33403A"], type: ["Spectral", "Albert Sans"],
      light: "#A7CDBD", ground: "#A7CDBD", strip: 318, mid: 336, slice: 172, band: 270,
      pages: [["site", "work/pressure-map/index.html"], ["client", "work/pressure-map/account.html", "Book first, then find it here"], ["owner", "work/pressure-map/owner.html", "Check in the next one"]] },

    { id: "linen", style: "Linen", trade: "spas", client: "Lumevina", short: "Lumevina", status: "request", off: true, // until its owner agrees
      note: "Linen, shown on request", asks: "What is right for my skin?", at: "",
      leads: "Made for Lumevina. There is no copy here to open.",
      try: "",
      built: [], palette: ["#F6F4EF", "#D8D4CD", "#9A8E82", "#403D39"], type: ["Cormorant Garamond", "Jost"],
      light: "#D8D4CD", ground: "#D8D4CD", strip: 544, mid: 314, slice: 560, band: 302,
      pages: [] }
  ]
};
