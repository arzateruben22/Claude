/* UPSCALE — shared data layer for the public site and the barber dashboard.

   Two modes, same API:
   • Local (default): everything lives in localStorage on this device. Good for
     a demo or a preview; bookings don't leave the phone they were made on.
   • Supabase: fill in CONFIG.supabaseUrl + supabaseKey and js/remote.js takes
     over the data calls. See server/README.md.

   Pages call ready() once, then read with load() and the query helpers.
   Every change (book, cancel, review, save…) returns a promise. */
(function (global) {
  "use strict";

  var KEY = "basalt.v1";
  var DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

  /* ── Config the barber can't edit from the dashboard (edit here) ── */
  var CONFIG = {
    shop: "UPSCALE Members Barber Suite",
    barber: "UPSCALE",
    // TODO: real address, phone and handles before launch. Square brackets
    // mark a placeholder; the Directions button stays hidden until it's real.
    street: "[Street address, suite]",
    city: "[City, State ZIP]",
    phone: "(714) 555-0186",
    instagram: "",   // handle without @; empty hides the link
    tiktok: "",
    // Optional: a Stripe/Square/Venmo payment link for deposits. Empty = deposit paid at the chair.
    depositLink: "",
    tz: "America/Los_Angeles",
    // Supabase (see server/README.md). Both empty = everything stays on this
    // device, which is fine for a demo. Fill both in to take real bookings.
    // The anon key is meant to be public; the database rules protect the data.
    supabaseUrl: "",
    supabaseKey: ""
  };

  // Three services. Add-ons are offered only with the services listed in
  // `fits` (empty = every service), and the booking rules enforce it.
  // days/win: a service with its own window (Early Bird: Saturdays, 6 to 8 AM, before the doors open).
  var SEED_SERVICES = [
    { id: "cut", cat: "cut", name: "Haircut", price: 60, mins: 30, tag: "Most booked", desc: "Any cut you want. Clean and finished, no extras." },
    { id: "cutbeard", cat: "cut", name: "Haircut + Beard", price: 65, mins: 30, desc: "Any cut, with the beard lined up to match." },
    { id: "full", cat: "cut", name: "Full Service", price: 80, mins: 60, desc: "Haircut, head wash and hot towel. Beard lined up if it needs it." },
    { id: "scissor", cat: "cut", name: "Scissor Cut", price: 75, mins: 60, desc: "Shears only, with a head wash and styled to finish." },
    { id: "kids", cat: "cut", name: "Kids & Students", price: 50, mins: 30, desc: "Kids through high school. Same chair, same care." },
    { id: "lineup", cat: "quick", name: "Line-Up", price: 25, mins: 20, desc: "Hairline and nape, sharpened between cuts." },
    { id: "early", cat: "quick", name: "Early Bird", price: 100, mins: 30, tag: "Sat · 6 AM", days: [6], win: [360, 480], desc: "Any cut, before the doors open. Saturdays only, from 6 AM." },
    { id: "unitconsult", cat: "unit", name: "Hair System Consult", price: 0, mins: 20, desc: "Twenty minutes, no cost. We talk options, match and upkeep." },
    { id: "unitinstall", cat: "unit", name: "Hair System Install", price: 450, mins: 120, desc: "Full install: fit, bond, cut-in and blend to your own hair." },
    { id: "unitreapply", cat: "unit", name: "Hair System Reapply", price: 125, mins: 90, desc: "Remove, clean, re-bond and blend. Every three to five weeks." },
    { id: "towel", cat: "extra", name: "Hot Towel", price: 10, mins: 10, fits: ["cut", "cutbeard", "scissor", "early"], desc: "Steamed towel and a cold-towel finish." },
    { id: "wash", cat: "extra", name: "Head Wash", price: 12, mins: 10, fits: ["cut", "cutbeard", "kids", "early"], desc: "Wash and scalp scrub before the cut." },
    { id: "design", cat: "extra", name: "Hair Design", price: 10, mins: 10, fits: ["cut", "cutbeard", "full", "kids", "early"], desc: "A hard part or a simple razor design." },
    { id: "enh", cat: "extra", name: "Hairline Enhancement", price: 10, mins: 5, fits: ["cut", "cutbeard", "full", "early", "lineup"], desc: "Semi-permanent fill for a sharper line. About a week." },
    { id: "brows", cat: "extra", name: "Eyebrow Clean-Up", price: 8, mins: 5, fits: ["cut", "cutbeard", "full", "scissor", "kids", "early", "lineup"], desc: "Razor and scissor tidy. Natural, never drawn on." },
    { id: "condition", cat: "extra", name: "Beard Conditioning", price: 8, mins: 5, fits: ["cutbeard", "full"], desc: "Wash, conditioner and balm. Softer for days." }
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
  // UUIDs, so ids made on this device are valid database ids too.
  var uid = function () {
    if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, function (c) {
      return (c ^ (Math.random() * 16) >> (c / 4)).toString(16);
    });
  };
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
      ["Marcus Webb", "7145550111", "cut", 21, "Skin fade, #3 on top, keep the part."],
      ["Daniel Ochoa", "9495550142", "cutbeard", 21, "Beard: keep length, sharpen cheek line."],
      ["Jordan Pike", "7145550173", "cut", 28, "Low taper, textured crop."],
      ["Andre Lewis", "6575550120", "cut", 14, ""],
      ["Kevin Tran", "7145550134", "scissor", 35, "Growing it out. Only clean the neck."],
      ["Sam Rivera", "9495550156", "lineup", 28, ""],
      ["Luis Mendoza", "7145550168", "kids", 28, "Son, 9. Low taper, nothing too short."],
      ["Chris Hall", "6575550181", "cut", 14, "Mid drop fade, #2 on top."],
      ["Ray Valdez", "9495550190", "cutbeard", 14, ""],
      ["Tomás García", "7145550102", "cut", 21, "Scissor over comb on top, light texture."],
      ["Eli Brooks", "7145550115", "full", 28, ""],
      ["Nate Kim", "9495550127", "cut", 21, "High fade, line-up, no part."],
      ["Omar Haddad", "6575550139", "cut", 35, ""],
      ["Gabe Ortiz", "7145550146", "cut", 14, "Burst taper, keep the curls."],
      ["Devin Price", "9495550151", "cut", 28, ""],
      ["Isaiah Cole", "7145550163", "cutbeard", 21, "Beard fade into a #1."],
      ["Mateo Ruiz", "6575550178", "cut", 21, ""],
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
          id: uid(), code: code(), serviceId: s.id, addons: c[5] || (rnd() < .2 ? ["brows"] : []), date: isoDate(d), start: t,
          mins: s.mins, total: s.price, name: c[0], phone: c[1], email: "", notes: c[4], first: false,
          status: status, created: Date.now(), sample: true
        });
        var last = bookings[bookings.length - 1];
        last.addons.forEach(function (a) { var x = SEED_SERVICES.filter(function (y) { return y.id === a; })[0]; last.mins += x.mins; last.total += x.price; });
        t += Math.ceil((last.mins + 5) / 15) * 15 + (rnd() < .4 ? 30 : rnd() < .5 ? 60 : 0);
        due[i] = off + c[3] + Math.round((rnd() - .5) * 6);
        n++;
      }
    }
    var ago = function (n) { return isoDate(addDays(today, -n)); };
    return {
      v: 3,
      services: SEED_SERVICES.slice(),
      hours: JSON.parse(JSON.stringify(SEED_HOURS)),
      styles: SEED_STYLES.slice(),
      blocks: [],
      bookings: bookings,
      waitlist: [],
      notes: {},
      photos: [],
      reviews: [
        { id: uid(), name: "Marcus W.", stars: 5, service: "Haircut", date: ago(4), status: "live", sample: true, body: "Three years, same chair. He remembers what I said last time, down to the guard on top." },
        { id: uid(), name: "Daniel O.", stars: 5, service: "Haircut + Beard", date: ago(9), status: "live", sample: true, body: "Showed him a blurry screenshot. Walked out looking better than the screenshot." },
        { id: uid(), name: "Jordan P.", stars: 5, service: "Haircut", date: ago(12), status: "live", sample: true, body: "On time to the minute. No waiting room, no TV, no small talk unless you want it." },
        { id: uid(), name: "Andre L.", stars: 5, service: "Haircut + Hair Design", date: ago(15), status: "live", sample: true, body: "Asked for a hard part and got exactly the line I pictured. Clean for two weeks." },
        { id: uid(), name: "Kevin T.", stars: 4, service: "Scissor Cut", date: ago(21), status: "live", sample: true, body: "Growing my hair out and he actually talked me through the awkward stage instead of buzzing it." },
        { id: uid(), name: "Sam R.", stars: 5, service: "Haircut + Beard + Hot Towel", date: ago(26), status: "live", sample: true, body: "Sharpest cheek line I've had, and the hot towel is worth every dollar." },
        { id: uid(), name: "Luis M.", stars: 5, service: "Kids & Students", date: ago(30), status: "live", sample: true, body: "My son sat still for thirty minutes. That has never happened anywhere." },
        { id: uid(), name: "Chris H.", stars: 5, service: "Haircut", date: ago(33), status: "live", sample: true, body: "Blend is so clean it still looks right at week three." },
        { id: uid(), name: "Ray V.", stars: 5, service: "Haircut + Beard", date: ago(40), status: "live", sample: true, body: "Finally a beard that looks intentional. Lines are razor straight." },
        { id: uid(), name: "Tomás G.", stars: 5, service: "Early Bird", date: ago(44), status: "live", sample: true, body: "Booked, got a text the day before, in and out in thirty. That's the whole review." }
      ],
      settings: { pin: "2468", deposit: 10, step: 15, buffer: 5, leadMins: 120, daysOut: 21, rewardEvery: 8, cancelHours: 24, rebookWeeks: 3 }
    };
  };

  var cache = null;
  var listeners = [];
  // A page that fails to redraw must not turn a saved booking into an error.
  var notify = function () {
    listeners.forEach(function (fn) {
      try { fn(cache); } catch (e) { setTimeout(function () { throw e; }); }
    });
  };
  var remote = !!(CONFIG.supabaseUrl && CONFIG.supabaseKey);

  // Synchronous view of the data. In Supabase mode this is the copy the page
  // loaded in ready(); in local mode it is localStorage.
  var load = function () {
    if (cache) return cache;
    if (remote) throw new Error("Basalt.ready() has not finished yet.");
    try { cache = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { cache = null; }
    if (!cache || cache.v !== 3) { cache = seed(); saveLocal(); }
    return cache;
  };
  var saveLocal = function () {
    try { localStorage.setItem(KEY, JSON.stringify(cache)); }
    catch (e) { throw new Error("Storage is full. Remove a few portfolio photos and try again."); }
  };
  // Persist whatever the page changed in load(). Always returns a promise.
  var save = function () {
    try { saveLocal(); } catch (e) { return Promise.reject(e); }
    notify();
    return Promise.resolve();
  };
  // Another tab (e.g. the dashboard) changed data: reload and notify.
  window.addEventListener("storage", function (e) {
    if (e.key !== KEY || remote) return;
    cache = null; load(); notify();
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
  // With a service: its own window if it has one (and only on its days), else shop hours.
  var hoursFor = function (iso, svcId) {
    var dow = fromIso(iso).getDay(), sv = svcId && service(svcId);
    if (sv && sv.win) return (!sv.days || !sv.days.length || sv.days.indexOf(dow) > -1) ? sv.win : null;
    return load().hours[dow] || null;
  };
  var active = function (b) { return b.status === "booked" || b.status === "done"; };

  var bookingEnd = function (b) { return b.start + b.mins; };

  /* Open start times for a date and a total duration. A slot is free when
     [start, start+mins+buffer) misses every active booking and block, ends
     before close, and is at least leadMins from now. */
  /* Busy [start, end) ranges on a day. The barber's copy has every booking;
     a client's copy (Supabase mode) only has anonymous busy ranges. `ignore`
     is a booking being moved, so its own slot counts as free. */
  var taken = function (iso, ignore) {
    var db = load(), st = db.settings;
    if (db.busy) {
      return db.busy.filter(function (r) {
        return r.date === iso && !(ignore && ignore.date === iso && r.start === ignore.start && r.end === ignore.start + ignore.mins + st.buffer);
      }).map(function (r) { return [r.start, r.end]; });
    }
    return db.bookings.filter(function (b) { return b.date === iso && b.status === "booked" && !(ignore && b.id === ignore.id); })
      .map(function (b) { return [b.start, bookingEnd(b) + st.buffer]; })
      .concat(db.blocks.filter(function (x) { return x.date === iso; }).map(function (x) { return x.start == null ? [0, 1440] : [x.start, x.end]; }));
  };

  var slots = function (iso, mins, ignore, svcId) {
    var db = load(), st = db.settings, h = hoursFor(iso, svcId);
    if (!h) return [];
    var busy = taken(iso, ignore);
    var out = [], isToday = iso === isoDate(new Date()), earliest = isToday ? nowMins() + st.leadMins : -1;
    if (iso < isoDate(new Date())) return [];
    for (var t = h[0]; t + mins <= h[1]; t += st.step) {
      if (t < earliest) continue;
      var end = t + mins + st.buffer;
      var clash = busy.some(function (r) { return t < r[1] && end > r[0]; });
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

  /* ── Mutations ──
     Every one returns a promise, in both modes. The local versions apply the
     same rules as the database functions in server/schema.sql, so the site
     behaves the same before and after Supabase is connected. */
  var fail = function (msg) { return Promise.reject(new Error(msg)); };
  var hoursUntil = function (b) {
    var start = fromIso(b.date); start.setMinutes(b.start);
    return (start - new Date()) / 36e5;
  };
  var liveByCode = function (codeStr, phone) {
    var c = String(codeStr || "").trim().toUpperCase(), p = digits(phone);
    return load().bookings.filter(function (b) { return b.code === c && b.phone === p && b.status === "booked"; })[0] || null;
  };

  // An add-on with no `fits` list goes with any service.
  var fits = function (addon, svcId) { return !addon.fits || !addon.fits.length || addon.fits.indexOf(svcId) > -1; };

  // data: serviceId, addons, date, start, name, phone, email, notes, first,
  // and to move a booking: moveCode + phone of the original.
  var book = function (data) {
    var db = load(), st = db.settings, p = digits(data.phone);
    if (p.length !== 10) return fail("A 10-digit mobile, please.");
    if (String(data.name || "").trim().length < 2) return fail("What should I call you?");
    var sv = service(data.serviceId);
    if (!sv || sv.cat === "extra") return fail("Pick a service.");
    var addons = (data.addons || []).filter(function (id) { var a = service(id); return a && a.cat === "extra" && fits(a, sv.id); });
    var mins = sv.mins, total = sv.price;
    addons.forEach(function (id) { var a = service(id); mins += a.mins; total += a.price; });
    var old = null;
    if (data.moveCode) {
      old = liveByCode(data.moveCode, p);
      if (!old) return fail("No upcoming booking matches that code and number.");
      if (hoursUntil(old) < st.cancelHours) return fail("Inside the cutoff. Text the shop to change it.");
    } else {
      var today = isoDate(new Date());
      if (db.bookings.filter(function (b) { return b.phone === p && b.status === "booked" && b.date >= today; }).length >= 3) {
        return fail("You already have 3 upcoming bookings. Text the shop for more.");
      }
    }
    if (slots(data.date, mins, old, sv.id).indexOf(data.start) === -1) return fail("That time was just taken. Pick another.");
    var b = {
      id: uid(), code: old ? old.code : code(), serviceId: sv.id, addons: addons, date: data.date,
      start: data.start, mins: mins, total: total, name: String(data.name).trim(), phone: p,
      email: (data.email || "").trim(), notes: (data.notes || "").trim(), first: !!data.first,
      status: "booked", created: Date.now()
    };
    if (old) { old.status = "cancelled"; old.movedTo = b.id; }
    db.bookings.push(b);
    return save().then(function () { return b; });
  };

  // Resolves to the booking (with hoursUntil) or null.
  var findBooking = function (codeStr, phone) {
    var b = liveByCode(codeStr, phone);
    return Promise.resolve(b ? Object.assign({}, b, { hoursUntil: hoursUntil(b) }) : null);
  };

  var cancelBooking = function (codeStr, phone) {
    var b = liveByCode(codeStr, phone);
    if (!b) return fail("No upcoming booking matches that code and number.");
    if (hoursUntil(b) < load().settings.cancelHours) return fail("Inside the cutoff. Text the shop to change it.");
    b.status = "cancelled";
    return save().then(function () { return true; });
  };

  // Barber only: done / noshow / cancelled / booked (undo).
  var setStatus = function (id, status) {
    var b = load().bookings.filter(function (x) { return x.id === id; })[0];
    if (!b) return fail("Booking not found.");
    b.status = status;
    return save().then(function () { return b; });
  };

  var joinWaitlist = function (date, name, phone) {
    var p = digits(phone), db = load();
    if (p.length !== 10 || String(name || "").trim().length < 2) return fail("Name and a 10-digit mobile, please.");
    if (!db.waitlist.some(function (w) { return w.date === date && w.phone === p; })) {
      db.waitlist.push({ id: uid(), date: date, name: String(name).trim(), phone: p, created: Date.now() });
    }
    return save().then(function () { return true; });
  };

  // Only from a finished appointment, one per booking, held for approval.
  var submitReview = function (codeStr, phone, stars, body) {
    var c = String(codeStr || "").trim().toUpperCase(), p = digits(phone), db = load();
    var today = isoDate(new Date()), now = nowMins();
    var b = db.bookings.filter(function (x) {
      return x.code === c && x.phone === p && (x.status === "done" ||
        (x.status === "booked" && (x.date < today || (x.date === today && x.start + x.mins <= now))));
    }).sort(function (a, z) { return z.date.localeCompare(a.date); })[0];
    if (!b) return fail("Reviews come from finished appointments. Check the code from your booking.");
    if (db.reviews.some(function (r) { return r.bookingId === b.id; })) return fail("You already reviewed that visit. Thank you.");
    if (String(body || "").trim().length < 8) return fail("A sentence, at least.");
    var parts = b.name.trim().split(/\s+/);
    db.reviews.unshift({
      id: uid(), bookingId: b.id, name: parts[0] + (parts[1] ? " " + parts[1][0] + "." : ""),
      stars: Math.max(1, Math.min(5, +stars || 5)), service: (service(b.serviceId) || {}).name || "",
      body: String(body).trim().slice(0, 240), date: today, status: "pending"
    });
    return save().then(function () { return true; });
  };

  /* Rewards: every Nth completed cut is free. Counted from bookings the barber
     marked done, matched on phone number. Counts only, never a name. */
  var cardFrom = function (done, every) { return { done: done, onCard: done % every, every: every, free: Math.floor(done / every) }; };
  var punches = function (phone) {
    var p = digits(phone), every = load().settings.rewardEvery;
    var done = load().bookings.filter(function (b) { return b.phone === p && b.status === "done"; }).length;
    return Promise.resolve(cardFrom(done, every));
  };

  /* Calendar file for the client's phone. */
  var ics = function (b) {
    var s = service(b.serviceId), d = fromIso(b.date);
    var stamp = function (mins) {
      var x = new Date(d); x.setMinutes(mins);
      return x.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    };
    var lines = [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//UPSCALE//Booking//EN", "BEGIN:VEVENT",
      "UID:" + b.id + "@upscale", "DTSTAMP:" + stamp(nowMins()),
      "DTSTART:" + stamp(b.start), "DTEND:" + stamp(b.start + b.mins),
      "SUMMARY:" + (s ? s.name : "Haircut") + " at " + CONFIG.barber,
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
      encodeURIComponent((s ? s.name : "Haircut") + " at " + CONFIG.barber) +
      "&dates=" + f(b.start) + "/" + f(b.start + b.mins) +
      "&location=" + encodeURIComponent(CONFIG.street + ", " + CONFIG.city) +
      "&details=" + encodeURIComponent("Booking " + b.code);
  };

  global.Basalt = {
    CONFIG: CONFIG, DAY_NAMES: DAY_NAMES, remote: remote,
    // ready(opts) loads data; resolves when load() is safe to call.
    // opts.barber: the dashboard, which needs every booking (Supabase mode).
    ready: function () { load(); return Promise.resolve(); },
    load: load, save: save, onChange: function (fn) { listeners.push(fn); },
    reset: function () { localStorage.removeItem(KEY); cache = null; load(); notify(); },
    isoDate: isoDate, fromIso: fromIso, addDays: addDays, digits: digits, uid: uid, pad: pad,
    fmtTime: fmtTime, fmtDate: fmtDate, nowMins: nowMins,
    service: service, hoursFor: hoursFor, slots: slots, bookableDays: bookableDays, nextOpening: nextOpening,
    book: book, findBooking: findBooking, cancelBooking: cancelBooking, hoursUntil: hoursUntil, setStatus: setStatus, fits: fits,
    active: active, joinWaitlist: joinWaitlist, submitReview: submitReview, punches: punches, ics: ics, gcal: gcal,
    refresh: function () { return Promise.resolve(); },
    onError: function () {},
    auth: null, // set by js/remote.js in Supabase mode
    // For js/remote.js
    _set: function (db) { cache = db; notify(); }, _notify: notify, _cardFrom: cardFrom, _seedStyles: SEED_STYLES
  };
})(window);
