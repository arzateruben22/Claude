/* ============================================================
   Everything the studio says about itself and the work.
   Edit here only: the home page (app.js) and the live viewer
   (viewer.js) both read this file.
   ============================================================ */
window.STUDIO = {
  // Working name until the real one is chosen. Change it here only.
  name: "Storefront Studio",
  // Where inquiries go. Empty = the form shows the message to copy
  // instead of opening an email app (labelled as a preview).
  email: "",

  // Order here = order on the page and in the viewer.
  // word: finishes the hero line "Sites that take the ___"
  // lead: the style whose phone the hero shows for this industry
  industries: [
    { id: "barbers",     label: "Barbers",     word: "booking.", cap: "booking",            lead: "cut-index" },
    { id: "carcare",     label: "Car care",    word: "request.", cap: "requests by text",   lead: "studio-bay" },
    { id: "restaurants", label: "Restaurants", word: "order.",   cap: "ordering",           lead: "candlelit" },
    { id: "spas",        label: "Spas",        word: "deposit.", cap: "booking + deposit",  lead: "linen" }
  ],

  // Status kinds: client (a real business, not live yet), study (an
  // alternative direction for a real client), concept (made-up shop),
  // request (no live link here). The text says the specifics.
  //
  // Each entry is one style: a design direction with the site it was
  // built for. pages[0] is the main site; the rest open in the viewer
  // under it. A page without href is listed but can't be opened.
  // off: true keeps an entry here but off the page and out of the viewer.
  styles: [
    {
      id: "cut-index",
      style: "Cut Index",
      industry: "barbers",
      client: "UPSCALE Members Barber Suite",
      short: "UPSCALE",
      place: "Solo barber",
      status: { kind: "client", text: "Client demo · shown with the owner's OK" },
      leads: "The work: a contact sheet of real cuts, each one saying what to ask for.",
      line: "A price list you can read in one look, a picker for people who aren't sure, and a chair the barber runs from their phone.",
      built: [
        "Services with add-ons like hot towel and beard lineup",
        "“Not sure which one?” picker that lands on the right cut",
        "Photo portfolio with a window reveal",
        "Booking app with rewards, installable",
        "Barber dashboard: today's chair, clients, hours, prices, CSV export"
      ],
      palette: ["#0d0d0e", "#f2f1ec", "#a3a29c", "#3355ff"],
      type: ["Big Shoulders", "Familjen Grotesk", "Archivo"],
      phone: "shots/upscale-site-phone.jpg",
      pages: [
        { id: "site",      label: "Website",          href: "work/upscale-site/index.html" },
        { id: "app",       label: "Booking app",      href: "work/upscale-app/index.html",     note: "book, rewards, installable" },
        { id: "dashboard", label: "Barber dashboard", href: "work/upscale-app/dashboard.html", note: "demo PIN 2468" }
      ]
    },
    {
      id: "house-menu",
      style: "House Menu",
      industry: "barbers",
      client: "UPSCALE Members Barber Suite",
      short: "UPSCALE",
      place: "Solo barber",
      status: { kind: "study", text: "Style study · UPSCALE's services" },
      leads: "The price list: a green sign board over a printed menu card.",
      line: "For the regular who knows what they want: every price and time in view with no taps, and a “Book your usual” link.",
      built: [
        "Menu card with prices on dotted leaders",
        "Look-alike services explained in the row",
        "Photo viewer that keeps your place",
        "Same services, add-ons and booking sheet as Cut Index"
      ],
      palette: ["#1f3d32", "#f3ede1", "#7a2430", "#2a1d16"],
      type: ["Fraunces", "Instrument Sans"],
      phone: "shots/style-house-menu-phone.jpg",
      pages: [{ id: "site", label: "Website", href: "work/upscale-templates/house-menu/index.html" }]
    },
    {
      id: "studio",
      style: "Studio",
      industry: "barbers",
      client: "UPSCALE Members Barber Suite",
      short: "UPSCALE",
      place: "Solo barber",
      status: { kind: "study", text: "Style study · UPSCALE's services" },
      leads: "A question: “What are you coming in for?”",
      line: "For first-timers: one tap shows the closest service, its look-alike, and one sentence on the difference.",
      built: [
        "Numbered answer rows that land on a service",
        "Look-alike service and the difference, side by side",
        "Hair-unit services explained before booking",
        "Same services, add-ons and booking sheet as Cut Index"
      ],
      palette: ["#f3f2ee", "#e3e1da", "#4c5233", "#26282a"],
      type: ["Source Sans 3", "Newsreader"],
      phone: "shots/style-studio-phone.jpg",
      pages: [{ id: "site", label: "Website", href: "work/upscale-templates/studio/index.html" }]
    },
    {
      id: "guard-steel",
      style: "Guard Steel",
      industry: "barbers",
      client: "Fade District",
      short: "Fade District",
      place: "Sample shop",
      status: { kind: "concept", text: "Concept · sample shop and prices" },
      leads: "The prices, sorted by clipper guard, under a headline that fades out.",
      line: "One page: prices by guard, hours that say if the shop is open right now, a map, and one Book now that goes to the shop's own booking page.",
      built: [
        "Price list sorted by clipper guard, with time per cut",
        "Open-now status worked out from the hours",
        "Hours table with today marked",
        "Drawn street map with the address",
        "Book now opens the shop's Booksy, Square or Vagaro page",
        "Gallery frames ready for the shop's photos"
      ],
      palette: ["#0e0f11", "#16181b", "#eceded", "#9a9ea4", "#ff5b2e"],
      type: ["Bricolage Grotesque", "Geist", "Geist Mono"],
      phone: "shots/fade-district-phone.jpg",
      pages: [{ id: "site", label: "Website", href: "work/fade-district/index.html" }]
    },
    {
      id: "studio-bay",
      style: "Studio Bay",
      industry: "carcare",
      client: "MD Cleaning Solutions",
      short: "MD Cleaning",
      place: "Mobile · LA & Orange County",
      status: { kind: "client", text: "Client preview · waiting on the owner's details" },
      leads: "The wash: the car comes clean as you scroll.",
      line: "Mobile detailing that comes to you: four packages from the price flyer, a before and after, and a request that arrives as a text.",
      built: [
        "Scroll-driven wash: the grime wipes off as you scroll",
        "Four packages from the price flyer, with add-ons to price",
        "Before and after slider",
        "ZIP check for the LA and Orange County service area",
        "Request a time: the details arrive as a text message",
        "Instagram link and one-tap call"
      ],
      palette: ["#07080a", "#13161a", "#eef1f4", "#9aa3ad", "#a8e6ff"],
      type: ["Anybody", "Onest", "Martian Mono"],
      phone: "shots/md-cleaning-phone.jpg",
      pages: [{ id: "site", label: "Website", href: "work/md-cleaning/index.html" }]
    },
    {
      id: "candlelit",
      style: "Candlelit",
      industry: "restaurants",
      client: "Taqueria Los Güeros",
      short: "Los Güeros",
      place: "Anaheim, CA",
      status: { kind: "client", text: "Client demo · not live yet" },
      leads: "The food, with the order button one tap away.",
      line: "Tacos, burritos and mulitas, ordered from the phone in a few taps.",
      built: [
        "Order drawer with salsa cups and ingredients to leave off",
        "Pickup now or at a set time, inside opening hours",
        "Delivery with a $50 order minimum",
        "Card checkout, staged in test mode",
        "Puntos Güeros rewards and a catering quote builder",
        "Installs to the home screen"
      ],
      palette: ["#100c09", "#f3e9d7", "#e8a356", "#b3402f"],
      type: ["Cormorant Garamond", "Jost"],
      phone: "shots/los-gueros-phone.jpg",
      pages: [{ id: "site", label: "Website", href: "work/los-gueros/index.html" }]
    },
    {
      id: "linen",
      style: "Linen",
      industry: "spas",
      client: "Lumevina",
      short: "Lumevina",
      place: "Woodland Hills, CA",
      status: { kind: "request", text: "On request · the live demo is shown in a walkthrough" },
      leads: "The appointment, held with a deposit.",
      line: "Appointments that hold with a deposit, and a shop that ships.",
      built: [
        "Tuesday–Saturday booking with a 50% deposit",
        "Shop cart with shipping and gift certificates",
        "Client dashboard and invoices",
        "“Ask Lumevina” chat"
      ],
      palette: ["#F6F4EF", "#D8D4CD", "#9A8E82", "#403D39"],
      type: ["Cormorant Garamond", "Jost"],
      phone: "shots/lumevina-phone.jpg",
      pages: [{ id: "site", label: "Website", href: null, note: "shown on request" }]
    },
    {
      id: "shawarma-queen",
      off: true, // taken off for now; set to false (and copy it in build.sh) to show it again
      style: "Grill Sign",
      industry: "restaurants",
      client: "Shawarma Queen",
      short: "Shawarma Queen",
      place: "Anaheim, CA",
      status: { kind: "client", text: "Client demo · not live yet" },
      leads: "The late-night grill menu and a sauce picker.",
      line: "A late-night grill menu with a sauce picker and a rewards card that scans.",
      built: ["Sauce picker on every plate", "Crown Rewards with a scannable card", "Catering request form"],
      palette: ["#130b08", "#f5e9d8", "#f0ae3a", "#d5421f", "#8fae5d"],
      type: ["Oswald", "Hanken Grotesk"],
      phone: "shots/shawarma-queen-phone.jpg",
      pages: [{ id: "site", label: "Website", href: "work/shawarma-queen/index.html" }]
    }
  ]
};

// Shared helpers for both pages: the visible styles, in page order,
// and every page that can be opened, in viewer order.
(function (S) {
  var order = S.industries.map(function (i) { return i.id; });
  S.visible = S.styles
    .filter(function (s) { return !s.off; })
    .sort(function (a, b) { return order.indexOf(a.industry) - order.indexOf(b.industry); });
  S.industry = {};
  S.industries.forEach(function (i) { S.industry[i.id] = i; });
  S.byId = {};
  S.visible.forEach(function (s) { S.byId[s.id] = s; });
  S.stops = [];
  S.visible.forEach(function (s) {
    s.pages.forEach(function (p) { if (p.href) S.stops.push({ key: s.id + "/" + p.id, style: s, page: p }); });
  });
})(window.STUDIO);
