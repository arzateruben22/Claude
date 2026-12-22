/* MD Cleaning Solutions: every fact the site shows lives here, once.
   Prices and package contents are copied from the business's flyer.
   null means the business has not said yet, and its piece of the page stays away.
   The shape is described in sites/core/API.md, section 4. Money is in cents. */
window.SHOP = {
  id: "md-cleaning", name: "MD Cleaning Solutions", trade: "carcare",
  demo: false, preview: true,
  tz: "America/Los_Angeles", currency: "USD", locale: "en-US",

  phone: "+19169454843", phoneLabel: "(916) 945-4843",
  email: null,            // there is one on the flyer; off the site until the business says it can be shown
  address: null, mapsUrl: null, privacyUrl: null, reviewUrl: null,
  texts: false,
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },

  hours: null,
  policy: null,

  // Stand-ins, used only while preview is true and live is null. Every screen that shows one says so.
  // Take this block out and the sample times, the sample deposit and their notes all go with it.
  sample: {
    hours: { 0: null, 1: ["09:00", "17:00"], 2: ["09:00", "17:00"], 3: ["09:00", "17:00"], 4: ["09:00", "17:00"], 5: ["09:00", "17:00"], 6: ["09:00", "17:00"] },
    policy: { type: "deposit", depositCents: 2500, cancelHours: 24, lateFee: "deposit", noShow: "deposit" }
  },

  // One van and no person: nobody's name is on the site until it is supplied.
  resources: [
    { id: "van", kind: "van", name: "The van",
      zoneDays: { 0: ["la-oc"], 1: ["la-oc"], 2: ["la-oc"], 3: ["la-oc"], 4: ["la-oc"], 5: ["la-oc"], 6: ["la-oc"] } }
  ],

  // Rough prefixes, not confirmed. 913 and 917 spill into the next counties; Lancaster and Palmdale (935) are missing.
  zones: [
    { id: "la-oc", name: "Los Angeles and Orange County",
      zips: ["900", "901", "902", "903", "904", "905", "906", "907", "908", "910", "911", "912", "913", "914", "915", "916", "917", "918", "926", "927", "928"] }
  ],

  // minutes: planning figures for the preview, so that times do not overlap. The business has not given any,
  // so no page may show a length or an end time.
  // The $50 package has no confirmed name: until there is one it is called by what is in it.
  services: [
    { id: "wash", name: "Wash, wheels, vacuum", mode: "appointment", resourceKind: "van", minutes: 90, priceCents: 5000, vehicle: true, address: true,
      desc: "Spot-free water, Armor All inside",
      includes: ["Spot-free water", "Exterior car wash", "Rims, wheels and wheel wells", "Interior vacuum", "Armor All interior"] },
    { id: "interior", name: "Interior Detail", mode: "appointment", resourceKind: "van", minutes: 180, priceCents: 15000, vehicle: true, address: true,
      desc: "Plus carpet and seat shampoo",
      includes: ["Spot-free water", "Exterior car wash", "Rims, wheels and wheel wells", "Interior vacuum", "Armor All interior", "Carpet and seat shampoo, stain removal"] },
    { id: "exterior", name: "Exterior Detail", mode: "appointment", resourceKind: "van", minutes: 180, priceCents: 20000, vehicle: true, address: true,
      desc: "Plus wax and buff",
      includes: ["Spot-free water", "Exterior car wash", "Rims, wheels and wheel wells", "Interior vacuum", "Armor All interior", "Wax and buff"] },
    { id: "complete", name: "Complete Detail", mode: "appointment", resourceKind: "van", minutes: 270, priceCents: 30000, vehicle: true, address: true,
      desc: "Plus the shampoo and the wax",
      includes: ["Spot-free water", "Exterior car wash", "Rims, wheels and wheel wells", "Interior vacuum", "Armor All interior", "Carpet and seat shampoo, stain removal", "Wax and buff"] }
  ],

  tax: { percent: 0, on: [] },
  tips: { percents: [] },
  booking: { slotMinutes: 60, leadMinutes: 1080, horizonDays: 28, holdMinutes: 10, moves: 2, travelMinutes: 30, contact: "email", maxUpcoming: 2 },

  visitFields: [{ id: "did", label: "What we did", type: "long", toClient: true }],
  alerts: { email: null, on: ["booking", "cancel"] },
  console: { accent: "#0B0D10", ink: "#0B0D10", ground: "#EAF6FA", mark: "img/icon-192.png" },
  seed: { busy: 0.4 },    // how full the sample days are
  demoPin: "2468",
  live: null,

  // Read by this site's own pages, not by the core.
  site: {
    instagram: "MD_Cleaning_Solutions",
    // What each package adds to the wash. The amounts are worked out from the prices above:
    // the interior's price minus the wash is the shampoo, the exterior's minus the wash is the wax.
    base: { id: "wash", word: "wash" },
    adds: { shampoo: "interior", wax: "exterior" },
    sums: { interior: ["shampoo"], exterior: ["wax"], complete: ["shampoo", "wax"] },
    // true once the business has said how long each package takes and "minutes" above is right. Only then may a page
    // offer a calendar entry, because an entry needs an end time.
    lengths: false,
    // Asked instead of a start time when no hours are known at all.
    windows: ["Morning", "Midday", "Afternoon"]
  }
};
