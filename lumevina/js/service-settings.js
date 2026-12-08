/* Lumevina — Evelyn's per-service settings: deposits and forms
 *
 * One store the dashboard edits (Settings → Deposits, Settings → Forms,
 * js/studio-services.js) and the website reads:
 *
 *   deposits   { serviceId: dollars }   her deposit for a service, overriding
 *              the menu's (js/services.js). 0 = no deposit. A service not
 *              listed keeps the menu's deposit.
 *   forms      [ { id, title, kind, intro, sign, questions: [...] } ]
 *              kind: "intake" | "waiver" | "consent"; sign: true asks for a
 *              signature; questions: { id, type, label, required, options }
 *              with type "short" | "long" | "yesno" | "choice" | "multi" |
 *              "agree" | "date"
 *   formsFor   { serviceId: [formId, ...] }  which forms go with a service
 *
 * Loaded right after js/services.js, it writes her deposits onto the menu
 * (LUMEVINA_SERVICES and every Book button's data-deposit and deposit line),
 * so the booking calendar, the service pop-ups and the Book section all show
 * and charge her amount. A change in the dashboard reaches an open website
 * tab straight away.
 *
 * DEMO: saved in this browser (lumevina_service_settings).
 * LIVE (js/site-config.js → shop): the site_settings row "service_settings".
 * Every page reads it on load; the dashboard saves with her studio key
 * (functions/studio → service_settings_set); functions/book charges the
 * deposit from it (_shared/service-settings.ts).
 */
(function () {
  "use strict";

  var KEY = "lumevina_service_settings";
  /* the time kept free around an appointment when a service doesn't say: none before, 30 minutes of cleaning after
     (server: _shared/service-settings.ts → BUFFER) */
  var BUFFER = { pre: 0, post: 30 };
  var SV = window.LUMEVINA_SERVICES;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var listeners = [], saveStatus = null;

  /* her price (dollars), length (minutes) and hidden switch per service (dashboard → Services, Dec 2 2026) */
  var cleanEdits = function (v) {
    var out = {};
    Object.keys(v && typeof v === "object" ? v : {}).forEach(function (id) {
      var e = v[id] || {}, o = {}, p = Number(e.price), m = Number(e.min);
      if (e.price != null && e.price !== "" && isFinite(p) && p >= 0 && p <= 10000) o.price = Math.round(p * 100) / 100;
      if (e.min != null && e.min !== "" && isFinite(m) && m >= 15 && m <= 480) o.min = Math.round(m);
      if (e.hidden) o.hidden = true;
      /* minutes she keeps free before (prep) and after (clean-up, a break) it: never shown to clients (Dec 7 2026) */
      ["pre", "post"].forEach(function (f) {
        var n = Number(e[f]);
        if (e[f] != null && e[f] !== "" && isFinite(n) && n >= 0 && n <= 120) o[f] = Math.round(n);
      });
      [["name", 80], ["line", 80], ["note", 40], ["desc", 600], ["about", 4000]].forEach(function (f) {
        var t = String(e[f[0]] == null ? "" : e[f[0]]).trim().slice(0, f[1]);
        if (t) o[f[0]] = t;
      });
      if (Object.keys(o).length) out[id] = o;
    });
    return out;
  };
  var SECTORS = ["facials", "procell", "peels", "acne", "consult", "waxing"];
  var cleanAdded = function (list) {
    var out = [];
    (Array.isArray(list) ? list : []).slice(0, 40).forEach(function (a) {
      a = a || {};
      var id = String(a.id || ""), name = String(a.name || "").trim().slice(0, 80), price = Number(a.price), min = Number(a.min), dep = Number(a.deposit) || 0;
      if (!/^x-[\w-]+$/.test(id) || !name || !(price >= 0 && price <= 10000) || !(min >= 15 && min <= 480)) return;
      if (out.some(function (x) { return x.id === id; })) return;
      out.push({ id: id, sector: SECTORS.indexOf(a.sector) !== -1 ? a.sector : "facials", name: name, price: Math.round(price * 100) / 100,
        min: Math.round(min), deposit: Math.max(0, Math.min(price, Math.round(dep * 100) / 100)), desc: String(a.desc || "").trim().slice(0, 600) });
    });
    return out;
  };
  /* her add-ons library (Settings → Enhancements, Dec 8 2026): what a client reads and consents to before one is performed */
  var cleanAddons = function (list) {
    var out = [];
    (Array.isArray(list) ? list : []).slice(0, 40).forEach(function (e) {
      e = e || {};
      var id = String(e.id || "").replace(/[^\w-]/g, ""), name = String(e.name || "").trim().slice(0, 80), price = Number(e.price);
      if (!/^enh-[\w-]+$/.test(id) || !name || !(price >= 0 && price <= 5000) || out.some(function (x) { return x.id === id; })) return;
      var t = function (v, n) { return String(v || "").trim().slice(0, n); };
      out.push({ id: id, name: name, price: Math.round(price * 100) / 100, desc: t(e.desc, 1500), risks: t(e.risks, 2500), aftercare: t(e.aftercare, 2500),
        procell: !!e.procell, status: e.status === "live" ? "live" : "off" });
    });
    return out;
  };
  var clean = function (s) {
    s = s && typeof s === "object" ? s : {};
    var dep = {};
    Object.keys(s.deposits || {}).forEach(function (id) {
      var v = Number(s.deposits[id]);
      if (isFinite(v) && v >= 0 && v <= 5000) dep[id] = Math.round(v * 100) / 100;
    });
    return {
      deposits: dep,
      forms: Array.isArray(s.forms) ? s.forms.filter(function (f) { return f && f.id && f.title; }) : [],
      formsFor: s.formsFor && typeof s.formsFor === "object" ? s.formsFor : {},
      services: cleanEdits(s.services),
      added: cleanAdded(s.added),
      enhancements: cleanAddons(s.enhancements),
      at: s.at || null
    };
  };
  var read = function () {
    try { return clean(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return clean(null); }
  };

  /* the menu's own deposits, kept before hers are written over them */
  var MENU_DEP = {}, MENU = {};
  if (SV) SV.all.forEach(function (s) { MENU_DEP[s.id] = Number(s.deposit) || 0; MENU[s.id] = { price: s.price, min: s.min }; });
  var editOf = function (id, st) { return (st || read()).services[id] || {}; };
  /* every menu entry (a service, a heading with options, each option) and its own wording, before hers */
  var ENTRIES = {}, TXT = {};
  if (SV) SV.menu.forEach(function (g) { (g.subs || [{ items: g.items }]).forEach(function (sg) { sg.items.forEach(function (it) {
    ENTRIES[it.id] = it; TXT[it.id] = { name: it.name, line: it.line, note: it.note, desc: it.desc, about: it.about };
    (it.options || []).forEach(function (o) { ENTRIES[o.id] = o; TXT[o.id] = { name: o.name, line: o.line, desc: o.desc, about: o.about, ownDesc: o.ownDesc || "", ownAbout: o.ownAbout || "", extra: o.extra || "", parent: it.id }; });
  }); }); });
  var wording = function (st) {
    Object.keys(ENTRIES).forEach(function (id) {
      var it = ENTRIES[id], t = TXT[id], e = editOf(id, st), p = t.parent ? editOf(t.parent, st) : {};
      /* an option's line on the menu follows the name she gave it, unless she wrote a separate menu line (Dec 8 2026:
         renaming "Skin Consultation + Custom Facial" to "First Visit Facial" in Studio didn't show on the menu) */
      it.name = e.name || t.name; it.line = e.line || (t.parent && e.name ? e.name : t.line);
      /* an option shows its heading's descriptions unless it has its own */
      it.note = e.note === "none" ? "" : e.note || t.note;
      if (t.parent) {
        /* an option's own short and full description: hers for this option, or the menu's for it. Only without its own
           does it show its heading's (Dec 8 2026: the heading's one description used to show on every option) */
        it.ownDesc = e.desc || t.ownDesc || "";
        it.ownAbout = e.about || t.ownAbout || "";
        it.desc = it.ownDesc || (p.desc === "none" ? "" : p.desc) || TXT[t.parent].desc;
        it.about = it.ownAbout || p.about || TXT[t.parent].about;
      } else {
        it.desc = e.desc === "none" ? "" : e.desc || t.desc;   /* "none": she emptied the line under a heading */
        it.about = e.about || t.about;
      }
      var row = document.querySelector('.wax-row[data-service="' + id + '"]');
      if (!row) return;
      var strong = row.querySelector(".wax-item > strong");
      if (strong) strong.textContent = strong.classList.contains("wax-opt") ? (it.line || it.name) : it.name;
      var tag = row.querySelector(".wax-item > .wax-note");
      if (tag && (e.note || tag.dataset.edited)) { tag.textContent = it.note || ""; tag.hidden = !it.note; tag.dataset.edited = "1"; }
      var dm = row.querySelector(".wax-desc-main");
      if (t.parent) {
        /* an option's own short description sits under its line on the menu */
        if (!dm && it.ownDesc) {
          var wrap = document.createElement("span"); wrap.className = "wax-desc wax-desc--opt";
          dm = document.createElement("span"); dm.className = "wax-desc-main"; wrap.appendChild(dm);
          var meta = row.querySelector(".wax-item > .wax-meta"), item = row.querySelector(".wax-item");
          if (item) item.insertBefore(wrap, meta || null);
        }
        if (dm) { dm.textContent = it.ownDesc; dm.parentNode.hidden = !it.ownDesc; }
      } else if (dm) {
        if (e.desc || dm.dataset.edited) { dm.textContent = it.desc || ""; dm.dataset.edited = "1"; }
        /* a heading never repeats a description that one of its options shows as its own */
        var same = (it.options || []).some(function (o) { var oe = editOf(o.id, st), ot = TXT[o.id] || {}; return (oe.desc || ot.ownDesc || "") === (it.desc || ""); });
        if (it.options) dm.hidden = same;
      }
    });
    document.querySelectorAll(".add-to-cart[data-id], .wax-book[data-id]").forEach(function (b) {
      var it = ENTRIES[b.dataset.id];
      if (it && it.name) b.dataset.name = it.name;
    });
  };
  var money = function (d) { d = Number(d) || 0; return "$" + (d % 1 ? d.toFixed(2) : d.toLocaleString("en-US")); };
  var depositOf = function (id, st) {
    var d = (st || read()).deposits;
    return Object.prototype.hasOwnProperty.call(d, id) ? d[id] : (MENU_DEP[id] || 0);
  };

  /* write her deposits onto the menu and the page */
  /* the services she added: into the menu list (so SV.get, the pop-up and the booking find them) and onto the page */
  var ADDED_ROWS = {};
  var addRows = function (st) {
    var want = {};
    st.added.forEach(function (a) {
      want[a.id] = true;
      var s = SV.get(a.id);
      if (!s) {
        s = { id: a.id, added: true };
        SV.all.push(s);
        var g = SV.menu.filter(function (x) { return x.key === a.sector; })[0];
        if (g) { s.sector = g.key; s.sectorName = g.group; }
      }
      s.name = a.name; s.price = a.price; s.min = a.min; s.desc = a.desc; s.about = a.desc; s.block = Math.max(30, Math.ceil(a.min / 30) * 30);
      MENU_DEP[a.id] = a.deposit; MENU[a.id] = { price: a.price, min: a.min };
      ENTRIES[a.id] = s; TXT[a.id] = { name: a.name, desc: a.desc, about: a.desc };
      if (document.querySelector('.wax-row[data-service="' + a.id + '"]')) return;
      var list = document.querySelector('.sector-panel[data-sector="' + a.sector + '"] .wax-list');
      if (!list) return;
      var li = document.createElement("li");
      li.className = "wax-row"; li.setAttribute("data-service", a.id);
      var item = document.createElement("span"); item.className = "wax-item"; item.setAttribute("role", "button"); item.tabIndex = 0;
      item.setAttribute("aria-label", a.name + ": full details");
      var strong = document.createElement("strong"); strong.textContent = a.name; item.appendChild(strong);
      var meta = document.createElement("span"); meta.className = "wax-meta"; item.appendChild(meta);
      if (a.desc) { var d = document.createElement("span"); d.className = "wax-desc"; var dm = document.createElement("span"); dm.className = "wax-desc-main"; dm.textContent = a.desc; d.appendChild(dm); item.appendChild(d); }
      var dots = document.createElement("span"); dots.className = "dots";
      var pr = document.createElement("span"); pr.className = "wax-price";
      var facts = document.createElement("span"); facts.className = "wax-facts";
      var btn = document.createElement("button"); btn.type = "button"; btn.className = "wax-add add-to-cart"; btn.textContent = "+";
      btn.dataset.id = a.id; btn.dataset.name = a.name; btn.dataset.price = String(a.price); btn.dataset.dur = String(s.block); btn.dataset.deposit = String(a.deposit);
      btn.setAttribute("aria-label", "Add " + a.name + " to cart");
      li.append(item, dots, pr, facts, btn);
      list.appendChild(li);
      ADDED_ROWS[a.id] = li;
    });
    /* one she took off again */
    Object.keys(ADDED_ROWS).forEach(function (id) {
      if (want[id]) return;
      if (ADDED_ROWS[id].parentNode) ADDED_ROWS[id].parentNode.removeChild(ADDED_ROWS[id]);
      delete ADDED_ROWS[id];
      var i = SV.all.indexOf(SV.get(id)); if (i !== -1) SV.all.splice(i, 1);
      delete MENU_DEP[id]; delete MENU[id]; delete ENTRIES[id]; delete TXT[id];
    });
  };
  var apply = function () {
    if (!SV) return;
    var st = read();
    addRows(st);
    SV.all.forEach(function (s) {
      var e = editOf(s.id, st), m = MENU[s.id] || {};
      s.deposit = depositOf(s.id, st);
      s.price = e.price != null ? e.price : m.price;
      s.min = e.min != null ? e.min : m.min;
      s.hidden = !!e.hidden;
      s.pre = e.pre != null ? e.pre : BUFFER.pre;
      s.post = e.post != null ? e.post : BUFFER.post;
    });
    /* every Book button and menu line: her price, length, deposit, or the line hidden */
    document.querySelectorAll(".add-to-cart[data-id], .wax-book[data-id]").forEach(function (b) {
      var id = b.dataset.id;
      if (!Object.prototype.hasOwnProperty.call(MENU_DEP, id)) return;
      var s = SV.get(id);
      b.dataset.deposit = String(depositOf(id, st));
      b.dataset.price = String(s.price);
      if (s.min) b.dataset.dur = String(Math.max(30, Math.ceil(s.min / 30) * 30));
    });
    document.querySelectorAll(".wax-row[data-service]").forEach(function (row) {
      var id = row.getAttribute("data-service");
      if (!Object.prototype.hasOwnProperty.call(MENU_DEP, id)) return;
      var s = SV.get(id), d = depositOf(id, st), b = row.querySelector("[data-id]");
      row.hidden = s.hidden;
      var dep = d ? (s.price > 0 && d >= s.price ? "paid in full" : money(d) + " deposit") : "";
      var priceText = (id === "after-hours-facial" ? "+" : s.from || (b && b.dataset.from) ? "from " : "") + money(s.price);
      if (s.parent && !(s.price > 0)) priceText = "Already paid";   /* a package session that's paid for, not "$0" */
      var meta = row.querySelector(".wax-meta"), facts = row.querySelector(".wax-facts"), pr = row.querySelector(".wax-price");
      if (meta) meta.textContent = [s.min ? s.min + " min" : "", dep].filter(Boolean).join(" · ");
      if (pr) pr.textContent = priceText;
      if (facts) {
        facts.textContent = "";
        var bold = document.createElement("b"); bold.textContent = priceText; facts.appendChild(bold);
        [s.min ? s.min + " min" : "", dep].filter(Boolean).forEach(function (x) { facts.appendChild(document.createTextNode(" · " + x)); });
      }
    });
    wording(st);
    /* gift certificates for a treatment: her name and price */
    document.querySelectorAll(".gift-svc[data-svc]").forEach(function (g) {
      var s = SV.get(g.getAttribute("data-svc")); if (!s) return;
      var it = ENTRIES[s.id], nm = (it && it.name) || s.name;
      g.setAttribute("data-amount", String(s.price)); g.setAttribute("data-name", nm);
      var gn = g.querySelector(".gift-amt-name"); if (gn) gn.textContent = nm + " · " + money(s.price);
    });
    /* memberships: "Regularly $X" is the facial's price as she set it */
    var M = window.LumevinaMembership;
    if (M && M.plan) ["glow", "ageless"].forEach(function (pid) {
      var p = M.plan(pid), s = p && SV.get(p.primary);
      if (!s || !(s.price > 0)) return;
      p.value = s.price;
      var r = M.current && M.current(), mine = r && r.plan === pid && (r.status === "active" || r.status === "cancelling");
      if (!mine) document.querySelectorAll('[data-rate="' + pid + '"]').forEach(function (e) { e.textContent = "Save " + money(p.value - p.price) + " per visit · Regularly " + money(p.value); });
    });
    /* a menu heading whose options are all hidden goes too */
    document.querySelectorAll(".wax-row--parent[data-service]").forEach(function (p) {
      var opts = [], n = p.nextElementSibling;
      while (n && n.classList.contains("wax-row--option")) { opts.push(n); n = n.nextElementSibling; }
      if (opts.length) p.hidden = opts.every(function (o) { return o.hidden; });
    });
  };

  var emit = function () { apply(); listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } }); };
  /* Saving (Dec 8 2026). Every change is kept here at once, then sent to the server one save at a time, always the newest
     copy: two quick edits can't arrive out of order and undo each other. A change not yet on the server is marked pending,
     so opening Studio (or reloading) never replaces it with the server's older copy; it's sent again instead. */
  var PENDING = KEY + "_pending";
  var pending = function () { try { return localStorage.getItem(PENDING) || ""; } catch (e) { return ""; } };
  var inFlight = false, again = false, lastWrite = 0;
  var push = function () {
    if (!LIVE) return;
    var key = "";
    try { key = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
    if (!key) { saveStatus = "no_key"; emit(); return; }
    if (inFlight) { again = true; return; }
    inFlight = true; again = false;
    var st = read(), at = st.at || new Date().toISOString();
    saveStatus = "saving"; listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } });
    fetch(base + "/functions/v1/studio", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
      body: JSON.stringify({ action: "service_settings_set", value: { deposits: st.deposits, forms: st.forms, formsFor: st.formsFor, services: st.services, added: st.added, enhancements: st.enhancements, at: at } })
    }).then(function (r) {
      inFlight = false;
      if (r.ok) { if (pending() === at && !again) { try { localStorage.removeItem(PENDING); } catch (e) { /* private mode */ } } saveStatus = again ? "saving" : "saved"; }
      else saveStatus = "failed";
    }, function () { inFlight = false; saveStatus = "failed"; }).then(function () {
      listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } });
      if (again) push();
    });
  };
  var write = function (st) {
    st = clean(st);
    st.at = new Date().toISOString();
    lastWrite = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(st)); localStorage.setItem(PENDING, st.at); } catch (e) { /* private mode */ }
    emit();
    push();
  };

  /* live: everyone books against the saved settings */
  if (LIVE && window.fetch) {
    var asked = Date.now();
    fetch(base + "/rest/v1/site_settings?key=eq.service_settings&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var v = rows && rows[0] && rows[0].value;
        if (!v) return;
        /* a change made here while this loaded, or one that never reached the server, wins: send it again */
        if (lastWrite > asked || (pending() && (!v.at || pending() > v.at))) { push(); return; }
        try { localStorage.setItem(KEY, JSON.stringify(clean(v))); localStorage.removeItem(PENDING); } catch (e) { /* private mode */ }
        emit();
      }, function () { /* offline: the last copy stands */ });
  }
  window.addEventListener("storage", function (e) { if (e.key === KEY) emit(); });

  var uid = function (p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  window.LumevinaServiceSettings = {
    live: LIVE,
    menuDeposit: function (id) { return MENU_DEP[id] || 0; },
    deposit: function (id) { return depositOf(id); },
    isCustom: function (id) { return Object.prototype.hasOwnProperty.call(read().deposits, id); },
    setDeposit: function (id, dollars) { var st = read(); st.deposits[id] = Math.max(0, Number(dollars) || 0); write(st); },
    resetDeposit: function (id) { var st = read(); delete st.deposits[id]; write(st); },

    /* her price, length and hidden switch (dashboard → Services) */
    menuService: function (id) { return MENU[id] || {}; },
    menuWording: function (id) { return TXT[id] || {}; },
    entry: function (id) { return ENTRIES[id] || null; },
    serviceEdit: function (id) { return editOf(id); },
    setService: function (id, patch) { this.setServices([[id, patch]]); },
    /* several services' changes in one save (the Wording editor changes an option and its heading together) */
    setServices: function (list) {
      var st = read();
      list.forEach(function (x) {
        var id = x[0], patch = x[1], e = st.services[id] || {};
        Object.keys(patch).forEach(function (k) { if (patch[k] == null || patch[k] === "" || patch[k] === false) delete e[k]; else e[k] = patch[k]; });
        if (e.price != null && MENU[id] && Number(e.price) === MENU[id].price) delete e.price;
        if (e.min != null && MENU[id] && Number(e.min) === MENU[id].min) delete e.min;
        if (e.pre === BUFFER.pre) delete e.pre;
        if (e.post === BUFFER.post) delete e.post;
        if (Object.keys(e).length) st.services[id] = e; else delete st.services[id];
      });
      write(st);
    },
    /* her prep before and clean-up after a service, and for a visit (several treatments are one appointment: the longest of each) */
    bufferDefault: BUFFER,
    buffer: function (id) {
      /* apply() keeps these on the menu entry (fast: the booking calendar asks for every time it shows) */
      var s = SV && SV.get(id);
      if (s && s.post != null) return { pre: s.pre || 0, post: s.post };
      var e = editOf(id) || {};
      return { pre: e.pre != null ? e.pre : BUFFER.pre, post: e.post != null ? e.post : BUFFER.post };
    },
    buffers: function (ids) {
      var api = this, out = { pre: 0, post: 0 };
      if (!ids || !ids.length) return { pre: BUFFER.pre, post: BUFFER.post };
      ids.forEach(function (id) { var b = api.buffer(id); out.pre = Math.max(out.pre, b.pre); out.post = Math.max(out.post, b.post); });
      return out;
    },
    resetService: function (id) { var st = read(); delete st.services[id]; write(st); },
    added: function () { return read().added; },
    addService: function (a) {
      var st = read(), slug = String(a.name || "service").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "service";
      a.id = "x-" + slug + "-" + Date.now().toString(36).slice(-4);
      st.added.push(a); write(st); return a.id;
    },
    removeService: function (id) {
      var st = read();
      st.added = st.added.filter(function (x) { return x.id !== id; });
      delete st.services[id]; delete st.deposits[id];
      write(st);
    },

    addons: function () { return read().enhancements; },
    saveAddon: function (a) {
      var st = read();
      if (!a.id) a.id = "enh-" + String(a.name || "addon").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) + "-" + Date.now().toString(36).slice(-4);
      var i = st.enhancements.map(function (x) { return x.id; }).indexOf(a.id);
      if (i === -1) st.enhancements.push(a); else st.enhancements[i] = a;
      write(st); return a;
    },
    /* several add-ons in one save ("Add the suggested ones") */
    saveAddons: function (list) {
      var st = read();
      list.forEach(function (a) { var i = st.enhancements.map(function (x) { return x.id; }).indexOf(a.id); if (i === -1) st.enhancements.push(a); else st.enhancements[i] = a; });
      write(st);
    },
    removeAddon: function (id) { var st = read(); st.enhancements = st.enhancements.filter(function (x) { return x.id !== id; }); write(st); },
    forms: function () { return read().forms; },
    form: function (id) { return read().forms.filter(function (f) { return f.id === id; })[0] || null; },
    /* opts.resign: this change needs a new signature from clients who signed an earlier version (the version goes up).
       Otherwise (a typo, a draft) the version stays, so nobody is asked to sign again for nothing. */
    saveForm: function (f, opts) {
      var st = read();
      f = JSON.parse(JSON.stringify(f));
      if (!f.id) f.id = uid("form_");
      f.updatedAt = new Date().toISOString();
      f.version = !f.version ? 1 : (opts && opts.resign ? Number(f.version) + 1 : Number(f.version));
      if (!f.status) f.status = "draft";
      (f.questions || []).forEach(function (q) { if (!q.id) q.id = uid("q_"); });
      var i = st.forms.map(function (x) { return x.id; }).indexOf(f.id);
      if (i === -1) st.forms.push(f); else st.forms[i] = f;
      /* opts.services: the services it goes with, set in the same save (one save, not one per service) */
      if (opts && Array.isArray(opts.services)) {
        var want = {}; opts.services.forEach(function (id) { want[id] = 1; });
        Object.keys(st.formsFor).forEach(function (sid) { if (!want[sid]) st.formsFor[sid] = (st.formsFor[sid] || []).filter(function (x) { return x !== f.id; }); });
        opts.services.forEach(function (sid) { var l = st.formsFor[sid] || []; if (l.indexOf(f.id) === -1) st.formsFor[sid] = l.concat(f.id); });
      }
      write(st);
      return f;
    },
    removeForm: function (id) {
      var st = read();
      st.forms = st.forms.filter(function (f) { return f.id !== id; });
      Object.keys(st.formsFor).forEach(function (s) { st.formsFor[s] = (st.formsFor[s] || []).filter(function (x) { return x !== id; }); });
      write(st);
    },
    /* only live forms go with a booking (a draft waits for her approval; "off" is kept but never asked for) */
    formsFor: function (serviceId) {
      var st = read(), ids = st.formsFor[serviceId] || [];
      return st.forms.filter(function (f) { return ids.indexOf(f.id) !== -1 && (f.status || "live") === "live"; });
    },
    isLive: function (f) { return !!f && (f.status || "live") === "live"; },
    formIdsFor: function (serviceId) { return (read().formsFor[serviceId] || []).slice(); },
    setFormsFor: function (serviceId, ids) { var st = read(); st.formsFor[serviceId] = ids.slice(); write(st); },

    saveStatus: function () { return saveStatus; },
    onChange: function (fn) { listeners.push(fn); },
    apply: apply
  };

  /* the menu's Book buttons may not exist yet when this runs in <head>; they do at the end of <body> */
  apply();
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", apply);
})();
