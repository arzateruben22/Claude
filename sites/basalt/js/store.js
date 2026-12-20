/* BASALT — shared data layer for the public site and the barber dashboard.

   Everything lives in localStorage under one key, so both pages on the same
   device see the same bookings, hours, prices, reviews and photos. That makes
   the whole product work today with zero backend; to take real bookings from
   many phones, swap load()/save() for a database (Supabase, Firebase, a POS)
   and keep every function signature below the same. */
(function (global) {
  "use strict";

  var KEY = "basalt.v1";
  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  /* ── Config the barber can't edit from the dashboard (edit here) ── */
  var CONFIG = {
    shop: "BASALT",
    barber: "Teo Marín",
    // TODO: real address, phone and handles before launch
    street: "1840 Placentia Ave, Suite 6",
    city: "Costa Mesa, CA 92627",
    phone: "(714) 555-0186",
    instagram: "basalt.teo",
    tiktok: "basalt.teo",
    // Optional: a Stripe/Square/Venmo payment link for deposits. Empty = deposit paid at the chair.
    depositLink: "",
    tz: "America/Los_Angeles"
  };

  var SEED_SERVICES = [
    { id: "cut", cat: "cut", name: "The Cut", price: 55, mins: 45, desc: "Consult, clipper and scissor work, hot towel, style. Every cut starts here." },
    { id: "skin", cat: "cut", name: "Skin Fade", price: 60, mins: 50, desc: "Foil-finish fade from the skin up, blended into whatever length you're keeping." },
    { id: "scissor", cat: "cut", name: "All-Scissor Cut", price: 65, mins: 55, desc: "No clippers. For longer textures, curtains, and grown-out shapes." },
    { id: "kids", cat: "cut", name: "Under 12", price: 40, mins: 35, desc: "Same chair, same attention. Parent stays close." },
    { id: "cutbeard", cat: "beard", name: "Cut + Beard", price: 80, mins: 65, desc: "Full cut plus beard shape-up, line work, and a hot-towel finish." },
    { id: "beard", cat: "beard", name: "Beard Sculpt", price: 35, mins: 25, desc: "Shape, bulk removal, razor lines on cheek and neck." },
    { id: "shave", cat: "beard", name: "Hot-Towel Shave", price: 45, mins: 35, desc: "Three towels, pre-shave oil, straight razor, cold finish." },
    { id: "enh", cat: "extra", name: "Hairline Enhancement", price: 15, mins: 10, desc: "Semi-permanent fill for a sharper line. Lasts about a week." },
    { id: "brows", cat: "extra", name: "Brow Clean-Up", price: 10, mins: 5, desc: "Razor and scissor tidy. Natural, never drawn on." },
    { id: "wash", cat: "extra", name: "Wash + Scalp Massage", price: 12, mins: 10, desc: "Cold rinse, scalp scrub, five quiet minutes." },
    { id: "house", cat: "house", name: "House Call", price: 140, mins: 75, desc: "I bring the chair. Within 10 miles of the studio. Weddings and groups: text me." },
    { id: "lineup", cat: "house", name: "Line-Up Between Cuts", price: 25, mins: 20, desc: "Edges and neck only, for regulars inside three weeks of their last cut." }
  ];

  // Minutes from midnight. null = closed.
  var SEED_HOURS = { 0: null, 1: null, 2: [600, 1140], 3: [600, 1140], 4: [600, 1200], 5: [540, 1200], 6: [480, 960] };

  var SEED_STYLES = [
    { id: "fade", name: "Fades" },
    { id: "taper", name: "Tapers" },
    { id: "crop", name: "Crops" },
    { id: "beard", name: "Beards" }
  ];

  var pad = function (n) { return (n < 10 ? "0" : "") + n; };
  var isoDate = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  var fromIso = function (s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]); };
  var addDays = function (d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
  var digits = function (s) { return String(s || "").replace(/\D/g, "").slice(-10); };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
  var code = function () {
    var a = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", s = "";
    for (var i = 0; i < 5; i++) s += a[Math.floor(Math.random() * a.length)];
    return s;
  };

  /* Sample data so the dashboard and the reviews wall aren't empty on a fresh
     install. Everything seeded is flagged sample:true; the dashboard's
     Settings tab has a one-tap "Clear sample data" before launch. */
  var seed = function () {
    var today = new Date();
    var bookings = [];
    // A believable book: 18 regulars on their own 2–5 week cycles.
    var POOL = [
      ["Marcus Webb", "7145550111", "skin", 21, "Skin fade, #3 on top, keep the part."],
      ["Daniel Ochoa", "9495550142", "cutbeard", 21, "Beard: keep length, sharpen cheek line."],
      ["Jordan Pike", "7145550173", "cut", 28, "Low taper, textured crop."],
      ["Andre Lewis", "6575550120", "skin", 14, ""],
      ["Kevin Tran", "7145550134", "scissor", 35, "Growing it out. Only clean the neck."],
      ["Sam Rivera", "9495550156", "shave", 28, ""],
      ["Luis Mendoza", "7145550168", "kids", 28, "Son, 9. Low taper, nothing too short."],
      ["Chris Hall", "6575550181", "skin", 14, "Mid drop fade, #2 on top."],
      ["Ray Valdez", "9495550190", "beard", 14, ""],
      ["Tomás García", "7145550102", "cut", 21, "Scissor over comb on top, light texture."],
      ["Eli Brooks", "7145550115", "cutbeard", 28, ""],
      ["Nate Kim", "9495550127", "skin", 21, "High fade, line-up, no part."],
      ["Omar Haddad", "6575550139", "cut", 35, ""],
      ["Gabe Ortiz", "7145550146", "skin", 14, "Burst taper, keep the curls."],
      ["Devin Price", "9495550151", "cut", 28, ""],
      ["Isaiah Cole", "7145550163", "cutbeard", 21, "Beard fade into a #1."],
      ["Mateo Ruiz", "6575550178", "skin", 21, ""],
      ["Brandon Lee", "9495550185", "scissor", 42, "Curtains. Don't go above the ear."]
    ];
    var r = 7;
    var rnd = function () { r = (r * 9301 + 49297) % 233280; return r / 233280; };
    var due = POOL.map(function (c, i) { return -56 + (i * 5) % c[3]; });
    for (var off = -56; off <= 13; off++) {
      var d = addDays(today, off), h = SEED_HOURS[d.getDay()];
      if (!h) continue;
      var t = h[0] + (rnd() < .5 ? 0 : 30), cap = off < 0 ? 6 : (off < 4 ? 4 : 2), n = 0;
      for (var i = 0; i < POOL.length && n < cap; i++) {
        var c = POOL[i], s = SEED_SERVICES.filter(function (x) { return x.id === c[2]; })[0];
        if (due[i] > off || t + s.mins > h[1]) continue;
        var status = off < 0 ? (rnd() < .05 ? "noshow" : "done") : "booked";
        bookings.push({
          id: uid(), code: code(), serviceId: s.id, addons: rnd() < .2 ? ["brows"] : [], date: isoDate(d), start: t,
          mins: s.mins, total: s.price, name: c[0], phone: c[1], email: "", notes: c[4], first: false,
          status: status, created: Date.now(), sample: true
        });
        var last = bookings[bookings.length - 1];
        if (last.addons.length) { last.mins += 5; last.total += 10; }
        t += Math.ceil((last.mins + 5) / 15) * 15 + (rnd() < .4 ? 30 : rnd() < .5 ? 60 : 0);
        due[i] = off + c[3] + Math.round((rnd() - .5) * 6);
        n++;
      }
    }
    var ago = function (n) { return isoDate(addDays(today, -n)); };
    return {
      v: 1,
      services: SEED_SERVICES.slice(),
      hours: JSON.parse(JSON.stringify(SEED_HOURS)),
      styles: SEED_STYLES.slice(),
      blocks: [],
      bookings: bookings,
      waitlist: [],
      notes: {},
      photos: [],
      reviews: [
        { id: uid(), name: "Marcus W.", stars: 5, service: "Skin Fade", date: ago(4), status: "live", sample: true, body: "Three years, same chair. He remembers what I said last time, down to the guard on top." },
        { id: uid(), name: "Daniel O.", stars: 5, service: "Cut + Beard", date: ago(9), status: "live", sample: true, body: "Showed him a blurry screenshot. Walked out looking better than the screenshot." },
        { id: uid(), name: "Jordan P.", stars: 5, service: "The Cut", date: ago(12), status: "live", sample: true, body: "On time to the minute. No waiting room, no TV, no small talk unless you want it." },
        { id: uid(), name: "Andre L.", stars: 5, service: "House Call", date: ago(15), status: "live", sample: true, body: "Did my whole wedding party in the hotel suite. Nobody's fade was rushed." },
        { id: uid(), name: "Kevin T.", stars: 4, service: "All-Scissor Cut", date: ago(21), status: "live", sample: true, body: "Growing my hair out and he actually talked me through the awkward stage instead of buzzing it." },
        { id: uid(), name: "Sam R.", stars: 5, service: "Hot-Towel Shave", date: ago(26), status: "live", sample: true, body: "First straight-razor shave of my life. Not a single nick and the towel thing is real." },
        { id: uid(), name: "Luis M.", stars: 5, service: "Under 12", date: ago(30), status: "live", sample: true, body: "My son sat still for 35 minutes. That has never happened anywhere." },
        { id: uid(), name: "Chris H.", stars: 5, service: "Skin Fade", date: ago(33), status: "live", sample: true, body: "Blend is so clean it still looks right at week three." },
        { id: uid(), name: "Ray V.", stars: 5, service: "Beard Sculpt", date: ago(40), status: "live", sample: true, body: "Finally a beard that looks intentional. Lines are razor straight." },
        { id: uid(), name: "Tomás G.", stars: 5, service: "The Cut", date: ago(44), status: "live", sample: true, body: "Booked, got a text the day before, in and out in 45. That's the whole review." }
      ],
      settings: { pin: "2468", deposit: 10, step: 15, buffer: 5, leadMins: 120, daysOut: 21, rewardEvery: 8, cancelHours: 24, rebookWeeks: 3 }
    };
  };

  var cache = null;
  var listeners = [];

  var load = function () {
    if (cache) return cache;
    try { cache = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { cache = null; }
    if (!cache || cache.v !== 1) { cache = seed(); save(); }
    return cache;
  };
  var save = function () {
    try { localStorage.setItem(KEY, JSON.stringify(cache)); }
    catch (e) { throw new Error("Storage is full. Remove a few portfolio photos and try again."); }
    listeners.forEach(function (fn) { fn(cache); });
  };
  // Another tab (e.g. the dashboard) changed data: reload and notify.
  window.addEventListener("storage", function (e) {
    if (e.key !== KEY) return;
    cache = null; load();
    listeners.forEach(function (fn) { fn(cache); });
  });

  /* ── Time helpers ── */
  var fmtTime = function (m) {
    var h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? "PM" : "AM", hh = h % 12 || 12;
    return hh + ":" + pad(mm) + " " + ap;
  };
  var fmtDate = function (iso, opts) {
    return fromIso(iso).toLocaleDateString("en-US", opts || { weekday: "short", month: "short", day: "numeric" });
  };
  var nowMins = function () { var n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

  /* ── Queries ── */
  var service = function (id) { return load().services.filter(function (s) { return s.id === id; })[0]; };
  var hoursFor = function (iso) { return load().hours[fromIso(iso).getDay()] || null; };
  var active = function (b) { return b.status === "booked" || b.status === "done"; };

  var bookingEnd = function (b) { return b.start + b.mins; };

  /* Open start times for a date and a total duration. A slot is free when
     [start, start+mins+buffer) misses every active booking and block, ends
     before close, and is at least leadMins from now. */
  var slots = function (iso, mins, ignoreId) {
    var db = load(), st = db.settings, h = hoursFor(iso);
    if (!h) return [];
    var blocks = db.blocks.filter(function (x) { return x.date === iso; });
    if (blocks.some(function (x) { return x.start == null; })) return [];
    var taken = db.bookings.filter(function (b) { return b.date === iso && b.status === "booked" && b.id !== ignoreId; })
      .map(function (b) { return [b.start, bookingEnd(b) + st.buffer]; })
      .concat(blocks.map(function (x) { return [x.start, x.end]; }));
    var out = [], isToday = iso === isoDate(new Date()), earliest = isToday ? nowMins() + st.leadMins : -1;
    if (iso < isoDate(new Date())) return [];
    for (var t = h[0]; t + mins <= h[1]; t += st.step) {
      if (t < earliest) continue;
      var end = t + mins + st.buffer;
      var clash = taken.some(function (r) { return t < r[1] && end > r[0]; });
      if (!clash) out.push(t);
    }
    return out;
  };

  var bookableDays = function () {
    var db = load(), out = [], d = new Date();
    for (var i = 0; i < db.settings.daysOut; i++) out.push(isoDate(addDays(d, i)));
    return out;
  };

  var nextOpening = function (mins) {
    var days = bookableDays();
    for (var i = 0; i < days.length; i++) {
      var s = slots(days[i], mins || 45);
      if (s.length) return { date: days[i], start: s[0] };
    }
    return null;
  };

  /* ── Mutations ── */
  var book = function (data) {
    var db = load();
    var free = slots(data.date, data.mins, data.replaces);
    if (free.indexOf(data.start) === -1) throw new Error("That time was just taken. Pick another.");
    var b = {
      id: uid(), code: code(), serviceId: data.serviceId, addons: data.addons || [], date: data.date,
      start: data.start, mins: data.mins, total: data.total, name: data.name.trim(), phone: digits(data.phone),
      email: (data.email || "").trim(), notes: (data.notes || "").trim(), first: !!data.first,
      status: "booked", created: Date.now()
    };
    if (data.replaces) {
      var old = db.bookings.filter(function (x) { return x.id === data.replaces; })[0];
      if (old) { old.status = "cancelled"; old.movedTo = b.id; b.code = old.code; }
    }
    db.bookings.push(b);
    save();
    return b;
  };

  var findBooking = function (codeStr, phone) {
    var c = String(codeStr || "").trim().toUpperCase(), p = digits(phone);
    return load().bookings.filter(function (b) {
      return b.code === c && b.phone === p && b.status === "booked";
    })[0] || null;
  };

  var hoursUntil = function (b) {
    var start = fromIso(b.date); start.setMinutes(b.start);
    return (start - new Date()) / 36e5;
  };

  var setStatus = function (id, status) {
    var b = load().bookings.filter(function (x) { return x.id === id; })[0];
    if (b) { b.status = status; save(); }
    return b;
  };

  var joinWaitlist = function (date, name, phone) {
    load().waitlist.push({ id: uid(), date: date, name: name.trim(), phone: digits(phone), created: Date.now() });
    save();
  };

  var addReview = function (r) {
    load().reviews.unshift({ id: uid(), name: r.name.trim(), stars: r.stars, service: r.service, body: r.body.trim(), date: isoDate(new Date()), status: "pending" });
    save();
  };

  /* Rewards: every Nth completed cut is free. Counted from bookings the barber
     marked done, matched on phone number. */
  var punches = function (phone) {
    var p = digits(phone), every = load().settings.rewardEvery;
    var done = load().bookings.filter(function (b) { return b.phone === p && b.status === "done"; }).length;
    return { done: done, onCard: done % every, every: every, free: Math.floor(done / every) };
  };

  /* Calendar file for the client's phone. */
  var ics = function (b) {
    var s = service(b.serviceId), d = fromIso(b.date);
    var stamp = function (mins) {
      var x = new Date(d); x.setMinutes(mins);
      return x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    };
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//BASALT//Booking//EN", "BEGIN:VEVENT",
      "UID:" + b.id + "@basalt", "DTSTAMP:" + stamp(nowMins()),
      "DTSTART:" + stamp(b.start), "DTEND:" + stamp(b.start + b.mins),
      "SUMMARY:" + (s ? s.name : "Haircut") + " with " + CONFIG.barber,
      "LOCATION:" + CONFIG.street + "\\, " + CONFIG.city,
      "DESCRIPTION:Booking " + b.code + ". Running late? Text " + CONFIG.phone + ".",
      "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:Haircut in 2 hours", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"
    ];
    return lines.join("\r\n");
  };

  var gcal = function (b) {
    var s = service(b.serviceId), d = fromIso(b.date);
    var f = function (mins) { var x = new Date(d); x.setMinutes(mins); return x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); };
    return "https://calendar.google.com/calendar/render?action=TEMPLATE&text=" +
      encodeURIComponent((s ? s.name : "Haircut") + " with " + CONFIG.barber) +
      "&dates=" + f(b.start) + "/" + f(b.start + b.mins) +
      "&location=" + encodeURIComponent(CONFIG.street + ", " + CONFIG.city) +
      "&details=" + encodeURIComponent("Booking " + b.code);
  };

  global.Basalt = {
    CONFIG: CONFIG, DAY_NAMES: DAY_NAMES,
    load: load, save: save, onChange: function (fn) { listeners.push(fn); },
    reset: function () { localStorage.removeItem(KEY); cache = null; return load(); },
    isoDate: isoDate, fromIso: fromIso, addDays: addDays, digits: digits, uid: uid, pad: pad,
    fmtTime: fmtTime, fmtDate: fmtDate, nowMins: nowMins,
    service: service, hoursFor: hoursFor, slots: slots, bookableDays: bookableDays, nextOpening: nextOpening,
    book: book, findBooking: findBooking, hoursUntil: hoursUntil, setStatus: setStatus, active: active,
    joinWaitlist: joinWaitlist, addReview: addReview, punches: punches, ics: ics, gcal: gcal
  };
})(window);
