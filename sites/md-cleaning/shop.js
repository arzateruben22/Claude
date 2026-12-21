/* ============================================================
   MD Cleaning Solutions: every fact the site shows lives here.
   Prices and package contents are copied from the owner's flyer.
   ============================================================ */
window.MD = {
  name: "MD Cleaning Solutions",
  phone: "+19169454843",
  phoneLabel: "(916) 945-4843",
  instagram: "MD_Cleaning_Solutions",
  email: null, // on the flyer; left off the site until the owner says it can be shown

  area: "Los Angeles & Orange County",
  // Rough ZIP prefixes for LA and Orange County. Outside these, the site
  // still lets people send a request and says MD will confirm.
  zipPrefixes: ["900", "901", "902", "903", "904", "905", "906", "907", "908", "910", "911", "912", "913", "914", "915", "916", "917", "918", "926", "927", "928"],

  // Booking windows. Times are NOT confirmed by the owner yet, so the site
  // shows only the window names. Add `range: "8–11 AM"` once confirmed.
  windows: [
    { id: "morning", label: "Morning" },
    { id: "midday", label: "Midday" },
    { id: "afternoon", label: "Afternoon" }
  ],
  daysAhead: 14,
  closedDays: [], // 0 = Sunday … 6 = Saturday, once the owner says

  // What each package includes, in the flyer's words.
  items: {
    spot:    "Spot-free water",
    ext:     "Exterior car wash",
    vac:     "Interior vacuum",
    armor:   "Armor All interior",
    wheels:  "Rims, wheels and wheel wells",
    shampoo: "Carpet and seat shampoo, stain removal",
    wax:     "Wax and buff"
  },
  packages: [
    {
      id: "wash", price: 50,
      // The flyer calls this one "Top tier", but it's the starting package.
      // Name to confirm with the owner.
      name: "Wash & Vacuum",
      line: "The full wash, inside and out.",
      includes: ["spot", "ext", "vac", "armor", "wheels"]
    },
    {
      id: "interior", price: 150, name: "Interior Detail",
      line: "Everything in the wash, plus a deep clean of carpets and seats.",
      includes: ["spot", "ext", "vac", "armor", "wheels", "shampoo"]
    },
    {
      id: "exterior", price: 200, name: "Exterior Detail",
      line: "Everything in the wash, plus wax and buff.",
      includes: ["spot", "ext", "vac", "armor", "wheels", "wax"]
    },
    {
      id: "complete", price: 300, name: "Complete Detail",
      line: "All of it, inside and out, in one visit.",
      includes: ["spot", "ext", "vac", "armor", "wheels", "shampoo", "wax"]
    }
  ],

  // Add-ons: NOT on the flyer. Shown as "priced when MD confirms" until the
  // owner gives names and prices. Set showDraftAddons to false to hide them.
  showDraftAddons: true,
  addons: [
    { id: "pet", name: "Pet hair removal", price: null, draft: true },
    { id: "headlights", name: "Headlight restoration", price: null, draft: true },
    { id: "engine", name: "Engine bay clean", price: null, draft: true }
  ]
};
