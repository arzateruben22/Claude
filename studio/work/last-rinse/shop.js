/* Last Rinse Mobile Detail: a made-up shop. Every fact is a sample. Money is in cents. */
window.SHOP = {
  id: "last-rinse", name: "Last Rinse Mobile Detail", trade: "carcare",
  demo: true, preview: false,
  tz: "America/Los_Angeles", currency: "USD", locale: "en-US",

  phone: "+17145550187", phoneLabel: "(714) 555-0187",
  email: null,
  address: null, mapsUrl: null, privacyUrl: null, reviewUrl: null,
  texts: false,
  links: { manage: "account.html", account: "account.html", order: "", gift: "", pass: "", pay: "account.html" },

  hours: { 0: null, 1: ["09:00", "17:00"], 2: ["09:00", "17:00"], 3: ["09:00", "17:00"], 4: ["09:00", "17:00"], 5: ["09:00", "17:00"], 6: ["09:00", "17:00"] },
  policy: { type: "deposit", depositCents: 2500, cancelHours: 24, lateFee: "deposit", noShow: "deposit" },
  resources: [
    { id: "van", kind: "van", name: "The van",
      zoneDays: { 0: ["la-oc"], 1: ["la-oc"], 2: ["la-oc"], 3: ["la-oc"], 4: ["la-oc"], 5: ["la-oc"], 6: ["la-oc"] } }
  ],
  zones: [
    { id: "la-oc", name: "Los Angeles and Orange County",
      zips: ["900", "901", "902", "903", "904", "905", "906", "907", "908", "910", "911", "912", "913", "914", "915", "916", "917", "918", "926", "927", "928"] }
  ],
  services: [
    { id: "wash", name: "Wash, wheels, vacuum", mode: "appointment", resourceKind: "van", minutes: 90, priceCents: 6000, vehicle: true, address: true,
      desc: "Spot-free water, wiped down inside",
      includes: ["Spot-free water", "Exterior car wash", "Rims, wheels and wheel wells", "Interior vacuum", "Interior wipe-down"] },
    { id: "interior", name: "Interior Detail", mode: "appointment", resourceKind: "van", minutes: 180, priceCents: 16000, vehicle: true, address: true,
      desc: "Plus carpet and seat shampoo",
      includes: ["Spot-free water", "Exterior car wash", "Rims, wheels and wheel wells", "Interior vacuum", "Interior wipe-down", "Carpet and seat shampoo, stain removal"] },
    { id: "exterior", name: "Exterior Detail", mode: "appointment", resourceKind: "van", minutes: 180, priceCents: 22000, vehicle: true, address: true,
      desc: "Plus wax and buff",
      includes: ["Spot-free water", "Exterior car wash", "Rims, wheels and wheel wells", "Interior vacuum", "Interior wipe-down", "Wax and buff"] },
    { id: "complete", name: "Complete Detail", mode: "appointment", resourceKind: "van", minutes: 270, priceCents: 32000, vehicle: true, address: true,
      desc: "Plus the shampoo and the wax",
      includes: ["Spot-free water", "Exterior car wash", "Rims, wheels and wheel wells", "Interior vacuum", "Interior wipe-down", "Carpet and seat shampoo, stain removal", "Wax and buff"] }
  ],

  tax: { percent: 0, on: [] },
  tips: { percents: [] },
  booking: { slotMinutes: 60, leadMinutes: 1080, horizonDays: 28, holdMinutes: 10, moves: 2, travelMinutes: 30, contact: "email", maxUpcoming: 2 },

  visitFields: [{ id: "did", label: "What we did", type: "long", toClient: true }],
  alerts: { email: null, on: ["booking", "cancel"] },
  console: { accent: "#0B0D10", ink: "#0B0D10", ground: "#EAF6FA", mark: "img/icon-192.png" },
  seed: { busy: 0.4 },
  demoPin: "2468",
  live: null,
  site: {
    instagram: null,
    base: { id: "wash", word: "wash" },
    adds: { shampoo: "interior", wax: "exterior" },
    sums: { interior: ["shampoo"], exterior: ["wax"], complete: ["shampoo", "wax"] },
    lengths: false,
    windows: ["Morning", "Midday", "Afternoon"]
  }
};
