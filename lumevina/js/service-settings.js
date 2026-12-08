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
      if (e.deleted) o.deleted = true;   /* deleted in Studio (Dec 8 2026): gone from the site; Studio lists it under Deleted */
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
        procell: !!e.procell, status: e.status === "live" ? "live" : "off", group: e.group === "acne" ? "acne" : undefined });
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
  /* A heading's own text (the line under it and its pop-up text when no option is picked). Text that is one of its
     options' own descriptions is never the heading's: it would show for every option and on the heading card (Dec 8 2026:
     the Custom package's description, saved on the heading, showed for the Advanced package on the booking page). */
  var headText = function (hid, st) {
    var t = TXT[hid] || {}, e = editOf(hid, st), opts = (ENTRIES[hid] && ENTRIES[hid].options) || [];
    var owns = function (k) { return opts.map(function (o) { var oe = editOf(o.id, st), ot = TXT[o.id] || {}; return String((k === "desc" ? oe.desc || ot.ownDesc : oe.about || ot.ownAbout) || "").trim(); }).filter(Boolean); };
    var pick = function (k) {
      var mine = k === "desc" && e.desc === "none" ? "" : String(e[k] || "").trim(), base = String(t[k] || "").trim(), taken = owns(k);
      if (mine && taken.indexOf(mine) === -1) return mine;
      if (k === "desc" && e.desc === "none") return "";
      return base && taken.indexOf(base) === -1 ? base : "";
    };
    return { desc: pick("desc"), about: pick("about") };
  };
  var wording = function (st) {
    Object.keys(ENTRIES).forEach(function (id) {
      var it = ENTRIES[id], t = TXT[id], e = editOf(id, st), p = t.parent ? editOf(t.parent, st) : {};
      /* an option's line on the menu follows the name she gave it, unless she wrote a separate menu line (Dec 8 2026:
         renaming "Skin Consultation + Custom Facial" to "First Visit Facial" in Studio didn't show on the menu) */
      it.name = e.name || t.name;
      /* an option is called by its name everywhere (menu, pop-up, booking page, cart, receipt): one name, no separate
         menu line (Dec 8 2026) */
      it.line = t.parent ? it.name : t.line;
      if (t.parent) it.short = it.name;
      it.note = e.note === "none" ? "" : e.note || t.note;
      if (t.parent) {
        /* an option's own short and full description: hers for this option, or the menu's for it. Only without its own
           does it show its heading's (Dec 8 2026: the heading's one description used to show on every option) */
        var h = headText(t.parent, st);
        it.ownDesc = e.desc || t.ownDesc || "";
        it.ownAbout = e.about || t.ownAbout || "";
        it.desc = it.ownDesc || h.desc;
        it.about = it.ownAbout || h.about;
      } else if (ENTRIES[id].options) {
        var hh = headText(id, st);
        it.desc = hh.desc; it.about = hh.about;
      } else {
        it.desc = e.desc === "none" ? "" : e.desc || t.desc;   /* "none": she emptied the line under a heading */
        it.about = e.about || t.about;
      }
      /* a service can have more than one row (After-Hours Appointment sits in every section): each gets her wording */
      [].forEach.call(document.querySelectorAll('.wax-row[data-service="' + id + '"]'), function (row) {
      var strong = row.querySelector(".wax-item > strong");
      if (strong) strong.textContent = it.name;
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
        /* rewritten only when it differs from what's shown, so the menu's booking links inside a description stay */
        if (e.desc || dm.dataset.edited || dm.textContent.replace(/\s+/g, " ").trim() !== String(it.desc || "").replace(/\s+/g, " ").trim()) { dm.textContent = it.desc || ""; dm.dataset.edited = "1"; }
        /* a heading's line is only ever its own (headText): never one of its options' */
        dm.hidden = !it.desc;
      }
      });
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
      s.hidden = !!e.hidden || !!e.deleted;
      s.deleted = !!e.deleted;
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
    /* the layout follows what's left (Dec 8 2026, deleting a service): a group with nothing in it goes, a whole section
       with nothing in it goes from the grid (the other cards close up), and each section's "from $" is its lowest price now */
    document.querySelectorAll(".sector-panel[data-sector] .wax-group").forEach(function (g) {
      g.hidden = !g.querySelector(".wax-row:not([hidden])");
    });
    document.querySelectorAll(".sector-btn[data-sector]").forEach(function (b) {
      var key = b.getAttribute("data-sector"), panel = document.querySelector('.sector-panel[data-sector="' + key + '"]');
      /* the After-Hours row that closes every section doesn't keep an emptied section open */
      var left = panel ? !!panel.querySelector('.wax-row:not([hidden]):not([data-service="after-hours-facial"])') : true;
      b.hidden = !left;
      if (!left && panel) panel.hidden = true;
      var prices = SV.all.filter(function (s) { return s.sector === key && !s.hidden && !s.addon && !s.ask && s.price > 0; }).map(function (s) { return s.price; });
      var pe = b.querySelector(".sector-price");
      if (pe && prices.length) pe.textContent = "from " + money(Math.min.apply(null, prices));
    });
    var grid = document.querySelector(".sector-grid");
    if (grid) grid.setAttribute("data-count", String(grid.querySelectorAll(".sector-btn:not([hidden])").length));
    /* gift certificates: none for a service that's off */
    document.querySelectorAll(".gift-svc[data-svc]").forEach(function (g) {
      var s = SV.get(g.getAttribute("data-svc"));
      g.hidden = !!(s && s.hidden);
      if (g.hidden && g.getAttribute("aria-pressed") === "true") {
        var next = document.querySelector(".gift-svc[data-svc]:not([hidden])");
        if (next) next.click();
      }
    });
  };

  var emit = function () { apply(); listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } }); };
  /* Saving (Dec 8 2026). Every change is kept here at once, then sent to the server one save at a time, always the newest
     copy: two quick edits can't arrive out of order and undo each other. A change not yet on the server is marked pending,
     so opening Studio (or reloading) never replaces it with the server's older copy; it's sent again instead.

     Two devices (her phone and her laptop). Each save says which server copy it started from (BASEKEY keeps the last copy
     known to be on the server). When the server's copy has moved on, nothing is overwritten: only what she changed HERE
     is laid over the newer copy, and that goes up. A tab left open all day used to save its old copy over everything she
     had changed since on the other device. A save that fails is tried again by itself, and a tab she comes back to
     reads the server's copy again. */
  var PENDING = KEY + "_pending", BASEKEY = KEY + "_base";
  var pending = function () { try { return localStorage.getItem(PENDING) || ""; } catch (e) { return ""; } };
  var baseCopy = function () { try { var v = JSON.parse(localStorage.getItem(BASEKEY)); return v && typeof v === "object" ? clean(v) : null; } catch (e) { return null; } };
  var setBase = function (v) { try { localStorage.setItem(BASEKEY, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var store = function (st, mark) {
    try { localStorage.setItem(KEY, JSON.stringify(st)); if (mark) localStorage.setItem(PENDING, mark); else localStorage.removeItem(PENDING); } catch (e) { /* private mode */ }
  };
  /* the same content, whatever order its fields are in (the server stores them sorted) */
  var canon = function (v) {
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === "object") { var o = {}; Object.keys(v).sort().forEach(function (k) { if (v[k] !== undefined) o[k] = canon(v[k]); }); return o; }
    return v;
  };
  var same = function (a, b) { return JSON.stringify(canon(a === undefined ? null : a)) === JSON.stringify(canon(b === undefined ? null : b)); };
  var body = function (st) { return { deposits: st.deposits, forms: st.forms, formsFor: st.formsFor, services: st.services, added: st.added, enhancements: st.enhancements }; };
  /* b: the server copy this device started from, l: this device's copy, r: the server's copy now.
     What she changed here (l differs from b) wins; everything else is the server's. */
  var mergeMap = function (b, l, r, deep) {
    var out = {}, keys = {};
    Object.keys(r).forEach(function (k) { out[k] = r[k]; });
    Object.keys(b).forEach(function (k) { keys[k] = 1; }); Object.keys(l).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      if (same(l[k], b[k])) return;                          /* not touched here */
      if (l[k] === undefined) { delete out[k]; return; }     /* taken off here */
      /* a service's wording, price and time are separate fields: her new price here and a new name from the other device both stay */
      out[k] = deep && r[k] && l[k] && typeof l[k] === "object" ? mergeMap(b[k] || {}, l[k], r[k], false) : l[k];
    });
    return out;
  };
  var mergeList = function (b, l, r) {
    var idx = function (list) { var m = {}; list.forEach(function (x) { m[x.id] = x; }); return m; };
    var bm = idx(b), lm = idx(l), rm = idx(r), out = [];
    r.forEach(function (x) {
      if (bm[x.id] && !lm[x.id]) return;                                  /* removed here */
      out.push(lm[x.id] && !same(lm[x.id], bm[x.id]) ? lm[x.id] : x);     /* changed here, else the server's */
    });
    l.forEach(function (x) { if (!rm[x.id] && (!bm[x.id] || !same(x, bm[x.id]))) out.push(x); });   /* added here (or changed here after it was removed there) */
    return out;
  };
  var merge = function (b, l, r) {
    return clean({ deposits: mergeMap(b.deposits, l.deposits, r.deposits), formsFor: mergeMap(b.formsFor, l.formsFor, r.formsFor),
      services: mergeMap(b.services, l.services, r.services, true), forms: mergeList(b.forms, l.forms, r.forms),
      added: mergeList(b.added, l.added, r.added), enhancements: mergeList(b.enhancements, l.enhancements, r.enhancements) });
  };
  var tell = function () { listeners.forEach(function (fn) { try { fn(); } catch (e) { /* keep going */ } }); };
  var inFlight = false, again = false, lastWrite = 0, lastLoad = 0, retryTimer = null, retryN = 0;
  /* a save that didn't get through (no signal, a server hiccup) goes again by itself: 4 s, 10 s, 30 s, then every minute */
  var retryLater = function () {
    if (retryTimer || !pending()) return;
    var wait = [4000, 10000, 30000, 60000][Math.min(retryN, 3)]; retryN++;
    retryTimer = setTimeout(function () { retryTimer = null; if (pending()) push(); }, wait);
  };
  var push = function () {
    if (!LIVE) return;
    var key = "";
    try { key = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
    if (!key) { saveStatus = "no_key"; emit(); return; }
    if (inFlight) { again = true; return; }
    inFlight = true; again = false;
    var st = read(), at = st.at || new Date().toISOString(), bc = baseCopy();
    var value = body(st); value.at = at;
    var req = { action: "service_settings_set", value: value };
    if (bc && bc.at) req.base = bc.at;
    saveStatus = "saving"; tell();
    fetch(base + "/functions/v1/studio", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
      body: JSON.stringify(req)
    }).then(function (r) {
      if (!r.ok) throw new Error("save " + r.status);
      return r.json().catch(function () { return {}; });
    }).then(function (j) {
      inFlight = false; retryN = 0;
      if (j && j.conflict && j.value && bc) {
        /* her other device saved first: what she changed here goes onto that newer copy, and up again */
        var remote = clean(j.value), m = merge(bc, read(), remote);
        m.at = new Date().toISOString();
        setBase(remote); store(m, m.at);
        again = true; saveStatus = "saving"; apply();
        return;
      }
      setBase(clean(value));
      if (pending() === at && !again) { try { localStorage.removeItem(PENDING); } catch (e) { /* private mode */ } }
      saveStatus = again ? "saving" : "saved";
    }, function () { inFlight = false; saveStatus = "failed"; retryLater(); }).then(function () {
      tell();
      if (again) push();
    });
  };
  var write = function (st) {
    st = clean(st);
    st.at = new Date().toISOString();
    lastWrite = Date.now();
    store(st, st.at);
    emit();
    push();
  };

  /* live: everyone books against the saved settings */
  var loaded = false;
  var load = function () {
    if (!LIVE || !window.fetch) return;
    var asked = Date.now(); lastLoad = asked;
    fetch(base + "/rest/v1/site_settings?key=eq.service_settings&select=value", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (rows) {
        var v = rows && rows[0] && rows[0].value, first = !loaded;
        if (!v) return;
        loaded = true;
        var remote = clean(v), bc = baseCopy(), local = read(), key = "";
        try { key = localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { /* private mode */ }
        var take = function () { var changed = !same(body(remote), body(local)); store(remote, ""); setBase(remote); if (changed || first) emit(); };
        /* nothing of hers waiting here: the server's copy */
        if (!(lastWrite > asked) && !pending()) { take(); return; }
        if (bc) {
          /* a change made here that isn't on the server yet. If the server's copy has moved on (her other device), lay
             her change over it; then send it. */
          if (remote.at !== bc.at) {
            var m = merge(bc, local, remote);
            setBase(remote);
            if (same(body(m), body(remote))) { take(); return; }      /* her change is already there */
            m.at = new Date().toISOString(); store(m, m.at); emit();
          }
          push(); return;
        }
        /* an unsent change from before this device kept a server copy to compare with: it's sent whole when she's signed
           in and it's the newer one; otherwise the server's copy stands (a signed-out page used to show a stale copy forever) */
        if (key && (lastWrite > asked || !v.at || pending() > v.at)) { push(); return; }
        take();
      }, function () { /* offline: the last copy stands */ });
  };
  load();
  /* coming back to a tab that's been open a while: read the server's copy again (her other device may have changed it),
     and send anything still waiting */
  var refresh = function () {
    if (document.visibilityState === "hidden" || inFlight) return;
    if (pending() && !retryTimer) { push(); return; }
    if (Date.now() - lastLoad > 30000) load();
  };
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("focus", refresh);
  window.addEventListener("online", function () { if (pending()) push(); });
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
    /* what the site shows for a heading, an option or a service right now: name, short and full description */
    shown: function (id) { var it = ENTRIES[id]; return it ? { name: it.name, desc: it.desc || "", about: it.about || "", ownDesc: it.ownDesc || "", ownAbout: it.ownAbout || "", extra: it.extra || "" } : null; },
    headText: function (id) { return headText(id); },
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
    /* Delete a service (Dec 8 2026): off the website everywhere (menu, booking, gift certificates, the chat), not
       bookable, and listed under "Deleted" in Studio, where Put back brings it back as it was. Booked appointments stay. */
    deleteService: function (id) { this.setServices([[id, { deleted: true }]]); },
    restoreService: function (id) { this.setServices([[id, { deleted: null, hidden: null }]]); },
    isDeleted: function (id) { return !!editOf(id).deleted; },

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
