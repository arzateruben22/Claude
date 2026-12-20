/* ============================================================
   Everything the studio page says about itself and the work.
   Edit here; app.js reads it. Nothing else holds these facts.
   ============================================================ */
window.STUDIO = {
  // Working name until the real one is chosen. Change it here only.
  name: "Storefront Studio",
  // Where inquiries go. Empty = the form shows the message to copy
  // instead of opening an email app (labelled as a preview).
  email: "",

  disciplines: {
    restaurants: { label: "Restaurants", word: "order.",   lead: "los-gueros" },
    barbers:     { label: "Barbers",     word: "booking.", lead: "upscale" },
    spas:        { label: "Spas",        word: "deposit.", lead: "lumevina" },
    carwash:     { label: "Car wash",    index: true }
  },

  // off: true keeps a project in this file but off the page (and out of the build).
  // layout: picks one of four arrangements in style.css so no two
  // projects sit on the page the same way.
  work: [
    {
      id: "los-gueros",
      name: "Taqueria Los Güeros",
      place: "Anaheim, CA",
      discipline: "restaurants",
      layout: "wide",
      status: "Demo · not live yet",
      demo: "work/los-gueros/index.html",
      pages: [{ label: "Website", href: "work/los-gueros/index.html", note: "ordering, rewards, catering" }],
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
      shots: { desk: "shots/los-gueros-desk.jpg", desk960: "shots/los-gueros-desk-960.jpg", phone: "shots/los-gueros-phone.jpg" }
    },
    {
      id: "shawarma-queen",
      off: true, // taken off the showcase for now; set to false to show it again
      name: "Shawarma Queen",
      place: "Anaheim, CA",
      discipline: "restaurants",
      layout: "phone",
      status: "Demo · not live yet",
      demo: "work/shawarma-queen/index.html",
      pages: [{ label: "Website", href: "work/shawarma-queen/index.html", note: "ordering, Crown Rewards" }],
      line: "A late-night grill menu with a sauce picker and a rewards card that scans.",
      built: [
        "Sauce picker on every plate",
        "Scheduled pickup and a delivery check",
        "Crown Rewards, membership and a scannable Crown Card",
        "Order history on the device",
        "Catering request form",
        "Installs to the home screen"
      ],
      palette: ["#130b08", "#f5e9d8", "#f0ae3a", "#d5421f", "#8fae5d"],
      type: ["Oswald", "Hanken Grotesk"],
      shots: { desk: "shots/shawarma-queen-desk.jpg", desk960: "shots/shawarma-queen-desk-960.jpg", phone: "shots/shawarma-queen-phone.jpg" }
    },
    {
      id: "upscale",
      name: "UPSCALE Members Barber Suite",
      place: "Solo barber",
      discipline: "barbers",
      layout: "set",
      status: "Demo · name used with the owner's OK",
      demo: "work/upscale-site/index.html",
      pages: [
        { label: "Website", href: "work/upscale-site/index.html", note: "the finished site (Cut Index)" },
        { label: "Booking app", href: "work/upscale-app/index.html", note: "book, rewards, installable" },
        { label: "Barber dashboard", href: "work/upscale-app/dashboard.html", note: "demo PIN 2468" },
        { label: "Template · House Menu", href: "work/upscale-templates/house-menu/index.html", note: "green sign board, menu card" },
        { label: "Template · Cut Index", href: "work/upscale-templates/cut-index/index.html", note: "index list, photo contact sheet" },
        { label: "Template · Studio", href: "work/upscale-templates/studio/index.html", note: "consultation form" },
        { label: "All three side by side", href: "work/upscale-templates/index.html", note: "template chooser page" }
      ],
      templates: [
        { label: "House Menu", img: "shots/upscale-dir-house-menu.jpg", href: "work/upscale-templates/house-menu/index.html" },
        { label: "Cut Index",  img: "shots/upscale-dir-cut-index.jpg",  href: "work/upscale-templates/cut-index/index.html" },
        { label: "Studio",     img: "shots/upscale-dir-studio.jpg",     href: "work/upscale-templates/studio/index.html" }
      ],
      line: "A price list you can read in one look, a picker for people who aren't sure, and a chair the barber runs from their phone.",
      built: [
        "Services with add-ons like hot towel and beard lineup",
        "“Not sure which one?” picker that lands on the right cut",
        "Photo portfolio with a window reveal",
        "Booking app with rewards, installable",
        "Barber dashboard: today's chair, clients, hours, prices, CSV export"
      ],
      screens: [
        { label: "Site",      img: "shots/upscale-site-phone.jpg",      href: "work/upscale-site/index.html" },
        { label: "Booking app", img: "shots/upscale-app-phone.jpg",     href: "work/upscale-app/index.html" },
        { label: "Dashboard", img: "shots/upscale-dashboard-phone.jpg", href: "work/upscale-app/dashboard.html", note: "Demo PIN 2468" }
      ],
      palette: ["#0d0d0e", "#f2f1ec", "#a3a29c", "#3355ff"],
      type: ["Big Shoulders", "Familjen Grotesk", "Archivo"],
      shots: { desk: "shots/upscale-site-desk.jpg", desk960: "shots/upscale-site-desk-960.jpg", phone: "shots/upscale-site-phone.jpg" }
    },
    {
      id: "lumevina",
      name: "Lumevina",
      place: "Woodland Hills, CA",
      discipline: "spas",
      layout: "quiet",
      status: "Demo on request",
      demo: null,
      pages: [{ label: "Website", href: null, note: "shown on request" }],
      line: "Appointments that hold with a deposit, and a shop that ships.",
      built: [
        "Tuesday–Saturday booking with a 50% deposit",
        "Shop cart with shipping and gift certificates",
        "Client dashboard and invoices",
        "“Ask Lumevina” chat"
      ],
      palette: ["#F6F4EF", "#D8D4CD", "#9A8E82", "#403D39"],
      type: ["Cormorant Garamond", "Jost"],
      shots: { desk: "shots/lumevina-desk.jpg", desk960: "shots/lumevina-desk-960.jpg", phone: "shots/lumevina-phone.jpg" }
    }
  ],

  // Shown in the Index only, until there's something to open.
  inProgress: [
    { name: "MD Cleaning Solutions", discipline: "carwash", note: "Car detailing site, being built" }
  ]
};
