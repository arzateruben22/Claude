/* UPSCALE — Supabase mode. Does nothing unless CONFIG.supabaseUrl and
   CONFIG.supabaseKey are set in js/store.js.

   Clients (index.html) load prices, hours, rules, live reviews, photos and
   anonymous busy ranges; every booking action goes through the database
   functions in server/schema.sql, which re-check every rule.

   The barber (dashboard.html) signs in with an emailed link and loads
   everything. Edits the dashboard makes to load() are written back by save(),
   which compares each table with what was last loaded and sends only the
   changed rows. */
(function () {
  "use strict";
  var B = window.Basalt;
  if (!B || !B.remote) return;
  var C = B.CONFIG;

  var sb = null, snap = {}, barberMode = false, errorFns = [];
  var reportError = function (e) { errorFns.forEach(function (fn) { fn(e); }); };

  var lib = function () {
    if (window.supabase) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement("script");
      s.src = "js/vendor/supabase.js";
      s.onload = res; s.onerror = function () { rej(new Error("Couldn't load the booking system. Check your connection.")); };
      document.head.appendChild(s);
    });
  };
  var client = function () {
    return lib().then(function () {
      if (!sb) sb = window.supabase.createClient(C.supabaseUrl, C.supabaseKey, { auth: { persistSession: true, detectSessionInUrl: true } });
      return sb;
    });
  };
  // Unwrap { data, error } into a promise with a readable message.
  var q = function (p) {
    return Promise.resolve(p).then(function (r) {
      if (r.error) {
        var m = r.error.message || "Something went wrong.";
        if (/Failed to fetch|NetworkError|network/i.test(m)) m = "Couldn't reach the booking system. Check your connection and try again.";
        throw new Error(m);
      }
      return r.data;
    });
  };

  /* ── Row mapping (database ↔ page) ── */
  var SET = { deposit: "deposit", cancel_hours: "cancelHours", reward_every: "rewardEvery", rebook_weeks: "rebookWeeks", buffer_mins: "buffer", step_mins: "step", lead_mins: "leadMins", days_out: "daysOut" };
  var settingsIn = function (r) { var o = {}; Object.keys(SET).forEach(function (k) { o[SET[k]] = r[k]; }); return o; };
  var settingsOut = function (s) { var o = { id: 1 }; Object.keys(SET).forEach(function (k) { o[k] = s[SET[k]]; }); return o; };
  var svcIn = function (r) { return { id: r.id, cat: r.cat, name: r.name, price: r.price, mins: r.mins, desc: r.descr, sort: r.sort, fits: r.fits || [], tag: r.tag || "",
    days: r.only_dow || [], win: r.win_open != null && r.win_close != null ? [r.win_open, r.win_close] : null }; };
  var svcOut = function (s, i) { return { id: s.id, cat: s.cat, name: s.name, price: s.price, mins: s.mins, descr: s.desc || "", sort: i + 1, active: true, fits: s.cat === "extra" ? (s.fits || []) : [],
    tag: s.tag || "", only_dow: s.days || [], win_open: s.win ? s.win[0] : null, win_close: s.win ? s.win[1] : null }; };
  var bookIn = function (r) {
    return { id: r.id, code: r.code, serviceId: r.service_id, addons: r.addons || [], date: r.day, start: r.start_min, mins: r.mins,
      total: r.total, name: r.name, phone: r.phone, email: r.email || "", notes: r.notes || "", first: !!r.first_visit,
      status: r.status, created: r.created_at ? Date.parse(r.created_at) : Date.now() };
  };
  var blockIn = function (r) { return { id: r.id, date: r.day, start: r.start_min, end: r.end_min, note: r.note || "" }; };
  var blockOut = function (x) { return { id: x.id, day: x.date, start_min: x.start, end_min: x.end, note: x.note || "" }; };
  var reviewIn = function (r) { return { id: r.id, bookingId: r.booking_id, name: r.name, stars: r.stars, service: r.service, body: r.body, date: r.day, status: r.status }; };
  var photoIn = function (r) { return { id: r.id, style: r.style, caption: r.caption, data: r.data }; };
  var photoOut = function (p) { return { id: p.id, style: p.style, caption: p.caption || "", data: p.data }; };
  var hoursIn = function (rows) { var h = {}; rows.forEach(function (r) { h[r.dow] = r.open_min == null ? null : [r.open_min, r.close_min]; }); return h; };
  var hoursOut = function (h) { return [0, 1, 2, 3, 4, 5, 6].map(function (d) { var x = h[d]; return { dow: d, open_min: x ? x[0] : null, close_min: x ? x[1] : null }; }); };

  /* ── Snapshots for save() ── */
  var TABLES = {
    services:     { key: "id",    rows: function (db) { return db.services.map(svcOut); } },
    hours:        { key: "dow",   rows: function (db) { return hoursOut(db.hours); } },
    settings:     { key: "id",    rows: function (db) { return [settingsOut(db.settings)]; } },
    blocks:       { key: "id",    rows: function (db) { return db.blocks.map(blockOut); } },
    client_notes: { key: "phone", rows: function (db) { return Object.keys(db.notes).map(function (p) { return { phone: p, note: db.notes[p] || "" }; }); } },
    reviews:      { key: "id",    rows: function (db) { return db.reviews.map(function (r) { return { id: r.id, status: r.status }; }); } },
    photos:       { key: "id",    rows: function (db) { return db.photos.map(photoOut); } }
  };
  var index = function (rows, key) { var m = {}; rows.forEach(function (r) { m[r[key]] = JSON.stringify(r); }); return m; };
  var takeSnap = function () {
    var db = B.load();
    Object.keys(TABLES).forEach(function (t) { snap[t] = index(TABLES[t].rows(db), TABLES[t].key); });
  };

  /* ── Loading ── */
  var loadPublic = function (s) {
    return Promise.all([
      q(s.from("settings").select("*").eq("id", 1).single()),
      q(s.from("services").select("*").eq("active", true).order("sort")),
      q(s.from("hours").select("*")),
      q(s.from("reviews").select("*").eq("status", "live").order("day", { ascending: false }).limit(60)),
      q(s.from("photos").select("id,style,caption,data").order("created_at", { ascending: false }).limit(24))
    ]).then(function (r) {
      var settings = settingsIn(r[0]);
      var db = {
        v: 3, settings: settings, services: r[1].map(svcIn), hours: hoursIn(r[2]), reviews: r[3].map(reviewIn),
        photos: r[4].map(photoIn), styles: B._seedStyles.slice(), bookings: [], blocks: [], waitlist: [], notes: {}, busy: []
      };
      return db;
    });
  };
  var loadBusy = function (s, db) {
    var from = B.isoDate(B.addDays(new Date(), -1)), to = B.isoDate(B.addDays(new Date(), db.settings.daysOut + 1));
    return q(s.rpc("busy", { p_from: from, p_to: to })).then(function (rows) {
      db.busy = rows.map(function (r) { return { date: r.day, start: r.start_min, end: r.end_min }; });
      return db;
    });
  };
  var loadBarber = function (s, db) {
    var since = B.isoDate(B.addDays(new Date(), -180));
    return Promise.all([
      q(s.from("bookings").select("*").gte("day", since).order("day").order("start_min").limit(5000)),
      q(s.from("blocks").select("*").gte("day", B.isoDate(B.addDays(new Date(), -30)))),
      q(s.from("waitlist").select("*").gte("day", B.isoDate(new Date()))),
      q(s.from("client_notes").select("*")),
      q(s.from("reviews").select("*").order("day", { ascending: false }).limit(300)),
      q(s.from("photos").select("id,style,caption,data").order("created_at", { ascending: false }))
    ]).then(function (r) {
      db.bookings = r[0].map(bookIn);
      db.blocks = r[1].map(blockIn);
      db.waitlist = r[2].map(function (w) { return { id: w.id, date: w.day, name: w.name, phone: w.phone, created: Date.parse(w.created_at) }; });
      db.notes = {}; r[3].forEach(function (n) { db.notes[n.phone] = n.note; });
      db.reviews = r[4].map(reviewIn);
      db.photos = r[5].map(photoIn);
      delete db.busy; // the barber sees every booking, so slots come from them
      return db;
    });
  };

  var loaded = null;
  B.ready = function (opts) {
    barberMode = !!(opts && opts.barber);
    loaded = client().then(function (s) {
      return loadPublic(s).then(function (db) { return barberMode ? loadBarber(s, db) : loadBusy(s, db); });
    }).then(function (db) { B._set(db); takeSnap(); return db; });
    return loaded;
  };
  B.refresh = function () { return loaded ? B.ready({ barber: barberMode }) : Promise.resolve(); };

  /* ── Writes ── */
  B.save = function () {
    if (!barberMode) { B._notify(); return Promise.resolve(); }
    var db = B.load();
    var jobs = [];
    Object.keys(TABLES).forEach(function (t) {
      var def = TABLES[t], now = index(def.rows(db), def.key), was = snap[t] || {};
      var changed = Object.keys(now).filter(function (k) { return now[k] !== was[k]; }).map(function (k) { return JSON.parse(now[k]); });
      var gone = Object.keys(was).filter(function (k) { return !(k in now); });
      if (t === "reviews") {
        changed.forEach(function (r) { jobs.push(function () { return q(sb.from("reviews").update({ status: r.status }).eq("id", r.id)); }); });
        return;
      }
      if (changed.length) jobs.push(function () { return q(sb.from(t).upsert(changed, { onConflict: def.key })); });
      if (gone.length) {
        // Services stay in the table (old bookings point at them); just hidden.
        if (t === "services") jobs.push(function () { return q(sb.from(t).update({ active: false }).in("id", gone)); });
        else jobs.push(function () { return q(sb.from(t).delete().in(def.key, gone)); });
      }
    });
    B._notify();
    var run = jobs.reduce(function (p, job) { return p.then(job); }, Promise.resolve());
    return run.then(takeSnap, function (e) {
      reportError(e);
      return B.refresh().then(function () { throw e; }, function () { throw e; });
    });
  };

  B.setStatus = function (id, status) {
    var b = B.load().bookings.filter(function (x) { return x.id === id; })[0];
    if (!b) return Promise.reject(new Error("Booking not found."));
    var was = b.status;
    b.status = status; B._notify();
    return q(sb.from("bookings").update({ status: status }).eq("id", id)).then(function () { return b; }, function (e) {
      b.status = was; B._notify(); reportError(e); throw e;
    });
  };

  var afterBooking = function (row) {
    var db = B.load(), b = bookIn(row);
    if (barberMode) db.bookings.push(b);
    else if (db.busy) db.busy.push({ date: b.date, start: b.start, end: b.start + b.mins + db.settings.buffer });
    return b;
  };

  B.book = function (data) {
    return client().then(function (s) {
      return q(s.rpc("book", {
        p_service: data.serviceId, p_addons: data.addons || [], p_day: data.date, p_start: data.start,
        p_name: data.name, p_phone: B.digits(data.phone), p_email: data.email || "", p_notes: data.notes || "",
        p_first: !!data.first, p_move_code: data.moveCode || null
      }));
    }).then(function (rows) {
      var db = B.load();
      if (data.moveCode && data.moveFrom) {
        if (barberMode) {
          db.bookings.forEach(function (x) { if (x.code === rows[0].code && x.status === "booked") x.status = "cancelled"; });
        } else if (db.busy) {
          var f = data.moveFrom;
          db.busy = db.busy.filter(function (r) { return !(r.date === f.date && r.start === f.start); });
        }
      }
      var b = afterBooking(rows[0]);
      B._notify();
      return b;
    }, function (e) {
      // A slot can go between loading and booking; get fresh busy ranges.
      if (/taken/.test(e.message) && !barberMode) {
        return client().then(function (s) { return loadBusy(s, B.load()); }).then(function () { B._notify(); throw e; });
      }
      throw e;
    });
  };

  B.findBooking = function (codeStr, phone) {
    return client().then(function (s) { return q(s.rpc("find_booking", { p_code: codeStr, p_phone: phone })); })
      .then(function (rows) { return rows[0] ? Object.assign(bookIn(rows[0]), { hoursUntil: +rows[0].hours_until }) : null; });
  };
  B.cancelBooking = function (codeStr, phone) {
    return client().then(function (s) { return q(s.rpc("cancel_booking", { p_code: codeStr, p_phone: phone })); })
      .then(function () { return barberMode ? B.refresh() : loadBusy(sb, B.load()); }).then(function () { B._notify(); return true; });
  };
  B.joinWaitlist = function (date, name, phone) {
    return client().then(function (s) { return q(s.rpc("join_waitlist", { p_day: date, p_name: name, p_phone: phone })); });
  };
  B.submitReview = function (codeStr, phone, stars, body) {
    return client().then(function (s) { return q(s.rpc("submit_review", { p_code: codeStr, p_phone: phone, p_stars: +stars, p_body: body })); });
  };
  B.punches = function (phone) {
    return client().then(function (s) { return q(s.rpc("punches", { p_phone: phone })); })
      .then(function (rows) { var r = rows[0] || { done: 0, every: B.load().settings.rewardEvery }; return B._cardFrom(r.done, r.every); });
  };

  /* ── Barber sign-in (emailed link) ── */
  B.auth = {
    // Resolves to "barber", "not-barber" or "signed-out".
    status: function () {
      return client().then(function (s) {
        return q(s.auth.getSession()).then(function (d) {
          if (!d || !d.session) return "signed-out";
          return q(s.rpc("is_barber")).then(function (ok) { return ok ? "barber" : "not-barber"; });
        });
      });
    },
    email: function () { return sb ? sb.auth.getSession().then(function (r) { return r.data.session ? r.data.session.user.email : ""; }) : Promise.resolve(""); },
    sendLink: function (email) {
      return client().then(function (s) {
        return q(s.auth.signInWithOtp({ email: email, options: { emailRedirectTo: location.href.split("#")[0], shouldCreateUser: true } }));
      });
    },
    signOut: function () { return client().then(function (s) { return s.auth.signOut(); }); }
  };
  B.onError = function (fn) { errorFns.push(fn); };
})();
