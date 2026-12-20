/* UPSCALE Members Barber Suite: the one place for shop facts.
   All three sites read this file. Edit here, not in the pages.

   Source of every service below: the shop's own booking page
   (screenshots supplied by the client, 10 services). Names, prices,
   durations and inclusions are copied as written. Where their page
   cut a description off ("read more"), only the visible part is used.

   null = not supplied yet. Pages hide the matching UI, and in preview
   mode show a small "Preview" note so the gap is visible. Never fill a
   null with a guess. */
(function () {
  "use strict";

  var SHOP = {
    // true while the site is a private preview. Shows preview notes for
    // missing facts and keeps sample/placeholder states visible.
    preview: true,

    name: "UPSCALE",
    fullName: "UPSCALE Members Barber Suite",

    // Not supplied yet. Fill these to switch on directions, call and hours.
    location: null,      // short line under the name, e.g. "Downtown Santa Ana"
    address: null,       // { street: "", city: "", mapsUrl: "" }
    phone: null,         // "(714) 555-0100"; enables tap-to-call / text
    hours: null,         // [["Tue–Fri", "10 AM – 7 PM"], ...]
    parking: null,
    walkIns: null,       // e.g. "Appointments only"
    cancellation: null,
    instagram: null,     // handle without @
    barbers: null,       // [{ name: "", photo: "" }]

    // Their booking page runs on wlbooking. The screenshot shows the
    // address cut off ("aldomata178113.wlbookin…"), so the URL is NOT
    // verified and stays empty. Paste the full link from their Instagram
    // bio here. Deep links per service are unverified: leave false.
    booking: {
      provider: "wlbooking",
      url: null,
      urlSeen: "aldomata178113.wlbookin… (cut off in screenshot)",
      perServiceLinks: false
    },

    categories: [
      { id: "cuts", label: "Haircuts" },
      { id: "lineup", label: "Line up" },
      { id: "hours", label: "Early & after hours" },
      { id: "units", label: "Hair unit systems", plain: "A hair unit is a non-surgical hair system, fitted and blended into your own hair." }
    ],

    // Stable IDs. Photos, comparisons and booking all point at these.
    services: [
      { id: "haircut", cat: "cuts", name: "Haircut", price: 60, mins: 30,
        includes: ["Any haircut of choice", "No enhancements"] },
      { id: "haircut-beard", cat: "cuts", name: "Haircut/Beard", price: 65, mins: 30,
        includes: ["Any haircut of choice", "Beard line up"] },
      { id: "full-service", cat: "cuts", name: "Haircut Wash/Hot Towel Full Service", short: "Full Service", price: 80, mins: 60,
        includes: ["Haircut of choice", "Beard line up (if necessary)"], plain: "The haircut with a wash and a hot towel, as the name says." },
      { id: "scissor", cat: "cuts", name: "Scissor Haircut w/ Head Wash and Styled", short: "Scissor Haircut", price: 75, mins: 60,
        includes: ["Scissor haircut", "Complimentary head wash"] },
      { id: "kids", cat: "cuts", name: "Kids/Middle/Highschool Haircut", short: "Kids & Students", price: 50, mins: 30,
        includes: ["Any haircut of choice"] },
      { id: "line-up", cat: "lineup", name: "Line Up", price: 25, mins: 20,
        includes: ["Hairline & nape area"] },
      { id: "early-bird", cat: "hours", name: "Early Bird 6AM Cut (Saturdays Only)", short: "Early Bird 6AM Cut", price: 100, mins: 30,
        includes: ["Before/after hour haircut or Sunday appointment"] },
      { id: "unit-consult", cat: "units", name: "Free Hair Unit System Consultation", short: "Hair Unit Consultation", price: 0, mins: 20,
        includes: ["Free talk-through before any install"], shopText: "Thank you for your interest in our Hair Unit System services. (rest cut off in screenshot)" },
      { id: "unit-install", cat: "units", name: "Men's Hair Unit Installation Service", short: "Hair Unit Installation", price: 450, mins: 120,
        includes: ["Full install of a hair unit system"], shopText: "Men's Hair Unit Installation Service. Experience a premium grooming serv… (rest cut off in screenshot)" },
      { id: "unit-reapply", cat: "units", name: "Hair Unit Reapplication Service", short: "Hair Unit Reapplication", price: 125, mins: 90,
        includes: ["Maintain a fresh, secure, and natural look"], shopText: "Maintain a fresh, secure, and natural look with our professional hair unit reapplicatio… (rest cut off in screenshot)" }
    ],

    // Approved photography: the shop's own Instagram posts (owner OK'd).
    // Cropped clear of the app interface and upscaled 2x; colour untouched.
    // look/finish: plain descriptions of what is visible. Barber to confirm.
    // options: services that could produce the look, best fit first.
    //   The difference between them is written from the menu, never guessed.
    // shopTile: the service the shop itself shows this photo with on their
    //   booking page (seen in their screenshots). That is the only
    //   verified photo-to-service link.
    photos: [
      { id: "waves-taper", look: "Waves + Taper", finish: "360 waves on top, taper at the temple and nape, sharp front line, full beard lined up.",
        tags: ["waves", "taper", "beard"], options: ["haircut-beard", "haircut"], focus: "55% 45%" },
      { id: "high-fade", look: "High Skin Fade", finish: "Skin fade high on the sides, short textured top, squared front line.",
        tags: ["fade"], options: ["haircut-beard", "haircut"], shopTile: "haircut-beard", focus: "50% 45%" },
      { id: "taper-lineup", look: "Low Taper", finish: "Taper at the sideburn and nape, sponge texture on top, crisp line up.",
        tags: ["taper", "line-up"], options: ["haircut", "full-service"], shopTile: "full-service", focus: "45% 45%" },
      { id: "lineup-waves", look: "Line Up", finish: "Hard corner at the temple and a crisp front hairline on a wave set.",
        tags: ["line-up", "waves"], options: ["line-up", "haircut"], shopTile: "early-bird", focus: "50% 50%" },
      { id: "mullet-burst", look: "Burst Fade, Length Kept", finish: "Burst fade around the ear, curls left long on top and at the back.",
        tags: ["fade", "longer"], options: ["scissor", "haircut"], shopTile: "scissor", focus: "50% 40%" },
      { id: "braids-fade", look: "Fade Around Braids", finish: "Fade and line up cut clean around braids.",
        tags: ["fade", "line-up"], options: ["haircut"], note: "The menu doesn't list braiding. Ask the barber before booking if you need the braids done too.", focus: "45% 45%" },
      { id: "drop-fade", look: "Drop Fade", finish: "Fade that drops behind the ear, short even top, shape-up at the temple.",
        tags: ["fade", "line-up"], options: ["haircut", "kids"], focus: "55% 40%" },
      { id: "low-taper", look: "Taper + Beard", finish: "Soft taper, short even top, beard trimmed close to match.",
        tags: ["taper", "beard"], options: ["haircut-beard", "haircut"], focus: "50% 40%" }
    ]
  };

  /* ── Helpers shared by all three pages ── */
  var byId = {};
  SHOP.services.forEach(function (s) { byId[s.id] = s; });
  SHOP.service = function (id) { return byId[id] || null; };
  SHOP.photo = function (id) { return SHOP.photos.filter(function (p) { return p.id === id; })[0] || null; };
  SHOP.inCat = function (cat) { return SHOP.services.filter(function (s) { return s.cat === cat; }); };
  SHOP.price = function (s) { return s.price === 0 ? "Free" : "$" + s.price; };
  SHOP.time = function (s) {
    var m = s.mins; if (m < 60) return m + " min";
    return Math.floor(m / 60) + " hr" + (m % 60 ? " " + (m % 60) + " min" : "");
  };
  SHOP.label = function (s) { return s.short || s.name; };
  SHOP.img = function (id, w) { return "../shared/photos/" + id + "-" + (w || 960) + ".jpg"; };
  SHOP.srcset = function (id) { return SHOP.img(id, 480) + " 480w, " + SHOP.img(id, 960) + " 960w"; };
  // The one sentence that separates two services, from the menu text only.
  SHOP.difference = function (a, b) {
    var A = byId[a], B = byId[b], key = [a, b].sort().join("|");
    var known = {
      "haircut|haircut-beard": "Haircut/Beard adds a beard line up for $5 more, in the same 30 minutes.",
      "full-service|haircut": "Full Service adds a wash and hot towel, and a beard line up if you need one. It takes an hour instead of 30 minutes.",
      "haircut|scissor": "Scissor Haircut is cut with scissors and includes a head wash and styling. It takes an hour.",
      "haircut|kids": "Kids/Middle/Highschool Haircut is the same any-cut-of-choice service for kids through high school, $10 less.",
      "haircut|line-up": "A Line Up only sharpens the hairline and nape. Choose Haircut if you want the length taken down.",
      "haircut-beard|line-up": "A Line Up is just the hairline and nape. Haircut/Beard is a full cut with the beard lined up.",
      "full-service|haircut-beard": "Full Service adds a wash and a hot towel and takes an hour. The beard line up is included if you need it.",
      "early-bird|haircut": "Same any-haircut-of-choice, booked outside regular hours: 6 AM Saturday, before/after hours or Sunday. $40 more.",
      "full-service|scissor": "Both take an hour. Scissor Haircut is cut with scissors and styled; Full Service adds a hot towel and a beard line up if needed."
    };
    if (known[key]) return known[key];
    if (!A || !B) return "";
    return A.name + " is " + SHOP.price(A) + " and " + SHOP.time(A) + "; " + B.name + " is " + SHOP.price(B) + " and " + SHOP.time(B) + ".";
  };
  SHOP.esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  };

  window.SHOP = SHOP;
})();
