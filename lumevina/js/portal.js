/* Lumevina — the client portal (Dec 7 2026)
 *
 * One full screen for a signed-in client with everything about their skin with me:
 *   Overview     next visit, Glow Points, membership, how many visits so far
 *   Routine      morning / night / weekly, from the skin plan I write (js/skin-plans.js)
 *   Treatments   how many facials, microneedling (ProCell) sessions, peels… and when
 *   Products     what they use: the routine's products plus what they've bought, one tap back into the bag
 *   Visits       every visit, newest first, with my notes from that day
 *
 * Opens from My Profile ("Open my portal"), the account panel, or a link to #portal.
 * LIVE   functions/book → history (visits and counts), the orders table (their own rows), the skin plan
 * DEMO   this browser's bookings and orders; with nothing there yet, a clearly marked sample so the screen
 *        shows how it works. */
(function () {
  "use strict";

  var sheet = document.getElementById("portal");
  var A = window.LumevinaAccount;
  if (!sheet || !A) return;

  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var $ = function (s) { return sheet.querySelector(s); };
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var norm = function (e) { return String(e || "").trim().toLowerCase(); };
  var token = function () { return A.token ? A.token() : ""; };
  var lget = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var today = function () { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
  var day = function (iso, withYear) {
    if (!iso) return "";
    var d = new Date(String(iso).length === 10 ? iso + "T12:00:00" : iso);
    return d.toLocaleDateString("en-US", withYear ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
  };
  var price = function (n) { n = Number(n || 0); return "$" + (n % 1 ? n.toFixed(2) : String(n)); };

  /* the same groups as server/functions/_shared/treatments.ts */
  var KINDS = [
    { id: "facial", many: "Facials", one: "Facial" },
    { id: "microneedling", many: "Microneedling (ProCell)", one: "Microneedling (ProCell)" },
    { id: "peel", many: "Peels", one: "Peel" },
    { id: "acne", many: "Acne treatments", one: "Acne treatment" },
    { id: "consult", many: "Consultations", one: "Consultation" },
    { id: "wax", many: "Waxing visits", one: "Waxing visit" }
  ];
  var kindOf = function (id) {
    var s = String(id || "");
    if (/^procell/.test(s)) return "microneedling";
    if (/acne/.test(s)) return "acne";
    if (/peel/.test(s) && !/ageless-grace-peel/.test(s)) return "peel";
    if (/consult/.test(s) && s !== "new-client-consultation") return "consult";
    if (/wax|brazilian|bikini|brow|lip|nostril|nose|sideburn|hairline|thigh|stomach|arm|leg|butt/.test(s) && !/facial/.test(s)) return "wax";
    return "facial";
  };
  var svcName = function (id) {
    var B = window.LumevinaBooking, s = null;
    if (B && B.list) B.list().some(function (x) { if (x.id === id) { s = x; return true; } return false; });
    return s && s.name ? s.name : String(id).replace(/-/g, " ").replace(/^./, function (c) { return c.toUpperCase(); });
  };

  /* ── data ─────────────────────────────────────────────── */
  var data = null, sample = false;

  var historyLive = function () {
    return fetch(base + "/functions/v1/book", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + token() },
      body: JSON.stringify({ action: "history" })
    }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; });
  };
  var historyDemo = function (email) {
    var t = today(), done = [], up = [], bookedName = "";
    lget("lumevina_bookings", []).forEach(function (b) {
      if (norm(b.email) !== email || b.cancelled) return;
      var tm = Number(b.time), hh = Math.floor(tm / 60), mm = tm % 60;
      var when = new Date(b.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" }) +
        (isFinite(tm) && b.time != null ? " at " + ((hh % 12) || 12) + ":" + ("0" + mm).slice(-2) + (hh >= 12 ? " PM" : " AM") : "");
      var v = { date: b.date, services: b.services || [], names: (b.services || []).map(svcName).join(" + "), when: when };
      (b.date < t ? done : up).push(v);
      if (b.name && !/@/.test(b.name)) bookedName = b.name;
    });
    done.sort(function (a, b) { return a.date < b.date ? 1 : -1; });
    up.sort(function (a, b) { return a.date > b.date ? 1 : -1; });
    var counts = {};
    done.forEach(function (v) { v.services.forEach(function (id) { var k = kindOf(id); counts[k] = (counts[k] || 0) + 1; }); });
    return Promise.resolve({ name: bookedName, visits: done, upcoming: up, counts: counts, total: done.length,
      first: done.length ? done[done.length - 1].date : null, last: done.length ? done[0].date : null });
  };
  var ordersLive = function () {
    return fetch(base + "/rest/v1/orders?select=items,paid_at,source&status=eq.paid&order=paid_at.desc&limit=40", {
      headers: { apikey: SHOP.key, Authorization: "Bearer " + token() }
    }).then(function (r) { return r.ok ? r.json() : []; }, function () { return []; });
  };
  var ordersDemo = function (email) {
    return Promise.resolve(lget("lumevina_orders", []).filter(function (o) { return norm(o.email) === email; })
      .map(function (o) { return { items: o.items || [], paid_at: o.at || o.date || o.created || null }; }));
  };
  /* orders → one row per product: when last bought, how many times */
  var boughtFrom = function (orders) {
    var seen = {}, out = [];
    (orders || []).forEach(function (o) {
      (o.items || []).forEach(function (it) {
        var id = String((it && it.id) || "").replace(/^retail-/, "");
        if (!id || (it && it.kind)) return;
        if (seen[id]) { seen[id].times++; return; }
        seen[id] = { id: id, last: o.paid_at, times: 1 };
        out.push(seen[id]);
      });
    });
    return out;
  };

  /* their skin profile, in their own words (js/profile.js); Evelyn can edit it in Studio */
  var profileLive = function () {
    return fetch(base + "/functions/v1/profile", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + token() },
      body: JSON.stringify({ action: "get" })
    }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; }).then(function (j) { return j && j.profile ? { profile: j.profile, updated: j.updated_at } : null; });
  };
  /* the progress photos Evelyn shared (live: functions/client-plans → mine; demo: this browser) */
  var photosLive = function () {
    return fetch(base + "/functions/v1/client-plans", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + token() },
      body: JSON.stringify({ action: "mine" })
    }).then(function (r) { return r.ok ? r.json() : {}; }, function () { return {}; }).then(function (j) { return (j.photos || []).filter(function (p) { return p.url; }); });
  };
  var photosDemo = function (email) { return Promise.resolve((lget("lumevina_client_photos", {})[email] || []).filter(function (p) { return p.shared; })); };
  var profileDemo = function (email) { var p = lget("lumevina_profiles", {})[email]; return Promise.resolve(p && p.profile ? { profile: p.profile, updated: p.updated } : null); };

  /* The Acne Blueprint: only what Evelyn published, and the private Message Evelyn thread (js/blueprint.js) */
  var cp = function (body) {
    return fetch(base + "/functions/v1/client-plans", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + token() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var bpLive = function () {
    return Promise.all([cp({ action: "blueprint" }), cp({ action: "messages" }).then(null, function () { return {}; })]).then(function (r) {
      var b = r[0] || {};
      return b.blueprint ? { live: true, blueprint: b.blueprint, published_at: b.published_at, version: b.version, changes: b.changes || [], messages: r[1].messages || [] } : null;
    }, function () { return null; });
  };
  var bpDemo = function (email) {
    var BP = window.LumevinaBlueprint, row = BP && BP.store.row(email);
    if (!row || row.enrolled === false || !row.published) return Promise.resolve(null);
    return Promise.resolve({ blueprint: row.published, published_at: row.published_at, version: row.version, changes: row.changes || [],
      messages: BP.store.thread(email).map(function (m) { var x = Object.assign({}, m); delete x.draft; return x; }) });
  };
  var bpSend = function (email, text, photos) {
    if (LIVE && token() && !sample) return cp({ action: "message_send", text: text, photos: photos.map(function (p) { return p.full; }) }).then(function (j) { return j.messages || []; });
    var BP = window.LumevinaBlueprint;
    BP.store.addMessage(email, { id: "m" + Date.now().toString(36), from: "client", text: text || "Sent a photo", at: new Date().toISOString(),
      photos: photos.map(function (p) { return p.small; }), waiting: true, draft: "" });
    return Promise.resolve(BP.store.thread(email).map(function (m) { var x = Object.assign({}, m); delete x.draft; return x; }));
  };
  var bpShots = [], bpPart = "";
  var shrinkPhoto = function (file, max, q) {
    return new Promise(function (ok, bad) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", q));
      };
      img.onerror = function () { URL.revokeObjectURL(url); bad(new Error("photo")); };
      img.src = url;
    });
  };
  var stamp = function (iso) { return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); };
  var threadHtml = function (d) {
    var msgs = (d.bp && d.bp.messages) || [];
    return '<section class="bp-sec bp-thread" id="bp-thread"><div class="bp-th-h"><h3>Message Evelyn</h3><span class="bp-lock">Private: only you and Evelyn</span></div>' +
      (msgs.length ? '<ol class="bp-msgs">' + msgs.map(function (m) {
        return '<li class="' + (m.from === "evelyn" ? "her" : "me") + '"><div class="bp-bub">' + (m.text ? "<p>" + esc(m.text).replace(/\n/g, "<br>") + "</p>" : "") +
          (m.photos && m.photos.length ? '<div class="bp-msg-ph">' + m.photos.map(function (u) { return '<img src="' + esc(u) + '" alt="Your photo" loading="lazy">'; }).join("") + "</div>" : "") +
          "</div><time>" + (m.from === "evelyn" ? "Evelyn · " : "") + esc(stamp(m.at)) + "</time></li>";
      }).join("") + "</ol>" : '<p class="bp-sub">Ask anything about your routine. A photo in daylight helps.</p>') +
      (msgs.length && msgs[msgs.length - 1].from !== "evelyn" ? '<p class="bp-sub bp-wait">Evelyn usually replies within a day.</p>' : "") +
      '<div class="bp-compose"><textarea id="bp-text" rows="3" placeholder="How’s your skin doing? Anything stinging, dry or new?"></textarea>' +
      '<div class="bp-shots">' + bpShots.map(function (sh, i) { return '<span class="bp-shot"><img src="' + sh.small + '" alt="Photo ' + (i + 1) + '"><button type="button" data-bp-unshot="' + i + '" aria-label="Remove photo ' + (i + 1) + '">&times;</button></span>'; }).join("") +
        (bpShots.length < 3 ? '<label class="bp-shot-add"><input type="file" accept="image/*" multiple class="sr-only" id="bp-file">' + (bpShots.length ? "Add another photo" : "Add a photo") + "</label>" : "") + "</div>" +
      '<p class="bp-err" role="alert"></p><button type="button" class="btn btn-solid bp-send">Send to Evelyn</button></div></section>';
  };
  var blueprint = function (d) {
    var BP = window.LumevinaBlueprint;
    if (!BP || !d.bp) return '<p class="pt-empty">Your Acne Blueprint shows up here once Evelyn shares it.</p>';
    /* live: the server already put Evelyn's current wording into each guide, so that's the library here */
    var lib = d.bp.live ? (d.bp.blueprint.guides || []) : null;
    return BP.render(d.bp.blueprint, { first: firstName(d), version: d.bp.version, published_at: d.bp.published_at, changes: d.bp.changes, part: bpPart, library: lib }) + threadHtml(d);
  };

  /* the preview: look at a sample client without signing in as them (js/sample-clients.js) */
  var viewAs = "";
  var samples = function () { return LIVE ? [] : (window.LumevinaSamples || []); };

  var load = function () {
    var s = A.current && A.current();
    if (!s) return Promise.resolve(null);
    var sm = null;
    samples().forEach(function (c) { if (c.email === viewAs) sm = c; });
    var email = sm ? sm.email : norm(s.email), PL = window.LumevinaPlans;
    var useLive = LIVE && !!token();
    return Promise.all([
      useLive ? historyLive() : historyDemo(email),
      useLive ? ordersLive() : ordersDemo(email),
      PL ? (useLive && PL.live ? PL.mine().then(null, function () { return PL.get(email); }) : Promise.resolve(PL.get(email))) : Promise.resolve(null),
      useLive ? profileLive() : profileDemo(email),
      useLive ? photosLive() : photosDemo(email),
      useLive ? bpLive() : bpDemo(email)
    ]).then(function (r) {
      var h = r[0] || { visits: [], upcoming: [], counts: {}, total: 0 };
      var d = { who: sm ? { name: sm.name, email: sm.email } : s, history: h, plan: r[2], bought: boughtFrom(r[1]), profile: r[3], photos: r[4] || [], bp: r[5] };
      sample = !!sm;
      /* the preview, nothing of their own yet: show the first sample client */
      if (!sm && !viewAs && samples().length && !h.total && !(h.upcoming || []).length && !d.bought.length && !d.plan && !d.profile) {
        viewAs = samples()[0].email;
        return load();
      }
      return d;
    });
  };

  /* ── painting ─────────────────────────────────────────── */
  var tab = "overview";
  var INV = function () { return window.LumevinaInventory; };
  var product = function (id) { var I = INV(); return id && I ? I.get(id) : null; };

  var countsHtml = function (h, big) {
    var rows = KINDS.filter(function (k) { return h.counts && h.counts[k.id]; });
    if (!rows.length) return '<p class="pt-empty">Your treatments show up here after your first visit.</p>';
    return '<ul class="pt-counts' + (big ? " is-big" : "") + '" role="list">' + rows.map(function (k) {
      var n = h.counts[k.id];
      var last = null;
      (h.visits || []).some(function (v) { if (v.services.some(function (id) { return kindOf(id) === k.id; })) { last = v.date; return true; } return false; });
      return '<li><b>' + n + '</b><span class="pt-ck">' + esc(n === 1 ? k.one : k.many) + '</span>' + (big && last ? '<span class="pt-cd">Last one ' + esc(day(last, true)) + "</span>" : "") + "</li>";
    }).join("") + "</ul>";
  };

  /* product photo tiles: what they use, or where most routines start */
  var STARTERS = ["fr-ultra-gentle-cleanser", "fr-hydrabalance-gel", "fr-moisture-balance-toner", "fr-brilliant-defense-50"];
  var tiles = function (list) {
    return '<ul class="pt-tiles" role="list">' + list.map(function (p) {
      return '<li>' + (p.photo ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" width="120" height="120">' : '<span class="pt-noimg"></span>') +
        '<span class="pt-tn">' + esc(p.brand + " " + p.name) + '</span><span class="pt-tp">' + price(p.price) + "</span>" +
        '<button type="button" class="linklike pt-add" data-id="' + esc(p.id) + '">Add to cart</button></li>';
    }).join("") + "</ul>";
  };

  var stepsHtml = function (list) {
    return '<ol class="pt-steps">' + list.map(function (st) {
      var p = product(st.id);
      var name = p ? p.brand + " " + p.name : (st.name || "");
      var img = p && p.photo ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" width="56" height="56">' : '<span class="pt-noimg" aria-hidden="true"></span>';
      return '<li>' + img + '<span class="pt-sn">' + esc(name) + '</span>' + (st.how ? '<span class="pt-sh">' + esc(st.how) + "</span>" : "") +
        (p ? '<button type="button" class="linklike pt-add" data-id="' + esc(p.id) + '">Add to cart</button>' : "") + "</li>";
    }).join("") + "</ol>";
  };

  /* "Your skin": Evelyn's plan first, then what they told us (their profile, which she can edit too) */
  var skinCard = function (P, pr) {
    var f = pr && pr.profile ? pr.profile : null;
    if (!P && !f) return "";
    var row = function (k, v) { return v ? "<dt>" + k + "</dt><dd>" + esc(v) + "</dd>" : ""; };
    var type = (P && P.skinType) || (f && f.skinType) || "";
    var working = (P && P.concerns && P.concerns.length ? P.concerns : (f && f.concerns) || []).join(", ");
    return '<section class="pt-card pt-wide"><h3>Your skin</h3>' +
      (type ? '<p class="pt-type"><span>' + esc(type) + "</span>" + (working ? " " + esc(working) : "") + "</p>" : "") +
      '<dl class="pt-dl">' + row("Goal", (P && P.goal) || (f && f.goal)) + row("Where you are now", P && P.phase) + row("Next step", P && P.next) +
      row("Reacts to", f && f.sensitivities) + row("Supplements", f && f.supplements) + row("Treatments before", f && f.treatments) + "</dl>" +
      (P && P.note ? '<blockquote class="pt-note">' + esc(P.note) + "<cite>Evelyn</cite></blockquote>" : "") +
      (f ? '<p class="pt-sub pt-fine">Your skin profile' + (pr.updated ? ", updated " + esc(day(pr.updated, true)) : "") + ". I keep it up to date after your visits; anything to change, tell me in the chat.</p>" : "") +
      "</section>";
  };

  var routineStrip = function (P) {
    if (!P) return "";
    var seen = {}, list = [];
    ["morning", "night", "weekly"].forEach(function (k) { (P[k] || []).forEach(function (st) { var p = product(st.id); if (p && !seen[p.id]) { seen[p.id] = 1; list.push(p); } }); });
    if (!list.length) return "";
    return '<section class="pt-card pt-wide"><h3>Products in your routine</h3><ul class="pt-strip" role="list">' + list.map(function (p) {
      return '<li>' + (p.photo ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" width="96" height="96">' : '<span class="pt-noimg"></span>') + "<span>" + esc(p.name) + "</span></li>";
    }).join("") + '</ul><button type="button" class="linklike pt-go-routine" data-tab="routine">See how to use them</button></section>';
  };

  var overview = function (d) {
    var h = d.history, P = d.plan, R = window.LumevinaRewards;
    var next = (h.upcoming || [])[0];
    var pts = R && R.points ? R.points() : null;
    return '<div class="pt-grid">' +
      '<section class="pt-card pt-next"><h3>Next visit</h3>' + (next
        ? '<p class="pt-big">' + esc(next.when) + '</p><p class="pt-sub">' + esc(next.names) + "</p>"
        : '<p class="pt-big">None booked</p><p class="pt-sub">Pick a time whenever you’re ready.</p>') +
        '<button type="button" class="btn btn-solid pt-book">' + (next ? "Book another visit" : "Book a visit") + "</button></section>" +
      '<section class="pt-card"><h3>With me so far</h3><p class="pt-big">' + (h.total || 0) + (h.total === 1 ? " visit" : " visits") + "</p>" +
        (h.first ? '<p class="pt-sub">Since ' + esc(day(h.first, true)) + (h.last ? " · last on " + esc(day(h.last)) : "") + "</p>" : "") + countsHtml(h) + "</section>" +
      (pts != null ? '<section class="pt-card"><h3>Glow Points</h3><p class="pt-big">' + pts + '</p><p class="pt-sub">Earned on every visit and order.</p></section>' : "") +
      '<section class="pt-card pt-mem" data-feature="membership"><h3>Membership</h3><div class="pt-mem-body"></div></section>' +
      routineStrip(P) +
      skinCard(P, d.profile) +
      "</div>";
  };

  var routine = function (d) {
    var P = d.plan;
    if (!P || !((P.morning || []).length || (P.night || []).length || (P.weekly || []).length)) {
      var f = d.profile && d.profile.profile;
      var own = f && (f.morning || f.night || f.weekly) ? '<div class="pt-card"><h3>Your routine now, in your words</h3><dl class="pt-dl">' +
        (f.morning ? "<dt>Morning</dt><dd>" + esc(f.morning) + "</dd>" : "") + (f.night ? "<dt>Night</dt><dd>" + esc(f.night) + "</dd>" : "") +
        (f.weekly ? "<dt>Weekly</dt><dd>" + esc(f.weekly) + "</dd>" : "") + "</dl></div>" : "";
      var used = d.bought.map(function (b) { return product(b.id); }).filter(Boolean);
      var starters = STARTERS.map(product).filter(function (p) { return p && used.indexOf(p) === -1; });
      return '<p class="pt-empty">After your visit, I write your routine here: what to use morning and night, and how. Until then, ask me anything in the chat.</p>' + own +
        (used.length ? '<h3 class="pt-h">Products you’re using</h3>' + tiles(used) : "") +
        (starters.length ? '<h3 class="pt-h">Where most of my routines start</h3><p class="pt-sub">A gentle cleanser, a balancing toner, a light moisturizer and daily SPF. I’ll tailor yours at your visit.</p>' + tiles(starters) : "");
    }
    return planPage(d);
  };

  /* ── My skin plan: everything we went over, in one place (the page the video shows) ── */
  var STEP = { "Cleansers": "Cleanser", "Serums": "Serum", "Moisturizers": "Moisturizer", "Sun care": "SPF", "Toners & mists": "Toner / mist", "Masks": "Mask",
    "Eye care": "Eye care", "Acne & spot care": "Treatment", "Supplements": "Supplement" };
  var planPage = function (d) {
    var P = d.plan, first = firstName(d);
    var hour = new Date().getHours();
    var part = sheet.getAttribute("data-rt") || (hour >= 15 || hour < 4 ? "night" : "morning");
    var has = { morning: (P.morning || []).length, night: (P.night || []).length, weekly: (P.weekly || []).length };
    if (!has[part]) part = has.morning ? "morning" : has.night ? "night" : "weekly";
    var label = { morning: "Morning", night: "Night", weekly: "Weekly" }, BPI = (window.LumevinaBlueprint && window.LumevinaBlueprint.ICON) || {}, icon = { morning: BPI.morning || "☀", night: BPI.night || "☾", weekly: BPI.weekly || "✦" };
    var steps = (P[part] || []).map(function (st, i) {
      var p = product(st.id);
      var kind = p ? STEP[p.cat] || p.cat : "";
      return '<li class="sp-step">' + (p && p.photo ? '<img src="' + esc(p.photo) + '" alt="" width="84" height="84" loading="lazy">' : '<span class="pt-noimg"></span>') +
        '<div><span class="sp-k">Step ' + (i + 1) + (kind ? " · " + esc(kind) : "") + '</span><b>' + esc(p ? p.name : st.name) + "</b>" + (p ? '<span class="sp-brand">' + esc(p.brand) + "</span>" : "") +
        (st.how ? "<p>" + esc(st.how) + "</p>" : "") + "</div></li>";
    }).join("");
    /* every product in the plan, once, with the total */
    var seen = {}, prods = [];
    ["morning", "night", "weekly"].forEach(function (k) { (P[k] || []).forEach(function (st) { var p = product(st.id); if (p && !seen[p.id]) { seen[p.id] = 1; prods.push(p); } }); });
    var total = prods.reduce(function (a, p) { return a + Number(p.price || 0); }, 0);
    var goals = (P.goals && P.goals.length ? P.goals : P.concerns || []);
    var photos = d.photos || [];
    var when = P.updatedAt ? day(P.updatedAt, true) : "";
    var sec = function (title, body, cls) { return body ? '<section class="sp-sec' + (cls ? " " + cls : "") + '"><h3>' + title + "</h3>" + body + "</section>" : ""; };
    return '<article class="sp">' +
      '<header class="sp-head">' + (when ? '<p class="sp-date">Updated ' + esc(when) + "</p>" : "") +
        "<h3>" + esc(first ? first + "’s skin plan" : "Your skin plan") + "</h3><p>Everything we went over, in one place. Come back any time; I keep it up to date.</p></header>" +
      sec("What we’re working on", goals.length ? '<ol class="sp-goals">' + goals.map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ol>" : "") +
      sec("Your skin map", (P.skinMap || []).length ? '<ul class="sp-map">' + P.skinMap.map(function (z) { return "<li><b>" + esc(z.zone) + "</b><span>" + esc(z.note) + "</span></li>"; }).join("") + "</ul>" : "") +
      sec("Your treatment plan", (P.treatments || []).length ? '<ul class="sp-tx">' + P.treatments.map(function (t) { return "<li><b>" + esc(t.name) + "</b>" + (t.every ? "<span>" + esc(t.every) + "</span>" : "") + "</li>"; }).join("") + "</ul>" +
        (P.phase ? '<p class="sp-now"><span>Where you are now</span>' + esc(P.phase) + "</p>" : "") : (P.phase ? '<p class="sp-now"><span>Where you are now</span>' + esc(P.phase) + "</p>" : "")) +
      '<section class="sp-sec sp-routine"><div class="sp-rt-h"><h3 class="sp-rt-t">' + icon[part] + label[part] + " routine</h3>" +
        '<div class="pt-seg" role="tablist" aria-label="Routine">' + ["morning", "night", "weekly"].filter(function (k) { return has[k]; }).map(function (k) {
          return '<button type="button" role="tab" aria-selected="' + (k === part) + '" data-rt="' + k + '">' + icon[k] + label[k] + "</button>"; }).join("") + "</div></div>" +
        '<p class="sp-sub">' + (part === "morning" ? "Every morning, in this order." : part === "night" ? "Every night, in this order." : "Once or twice a week.") + "</p>" +
        '<ol class="sp-steps">' + steps + "</ol></section>" +
      (prods.length ? '<section class="sp-sec"><h3>Your products</h3><ul class="sp-prods" role="list">' + prods.map(function (p) {
          return '<li>' + (p.photo ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy">' : '<span class="pt-noimg"></span>') + '<b>' + esc(p.name) + '</b><span class="sp-brand">' + esc(p.brand) + "</span>" +
            (p.about ? "<p>" + esc(p.about) + "</p>" : "") + '<span class="sp-price">' + price(p.price) + '</span><button type="button" class="btn btn-solid pt-add" data-id="' + esc(p.id) + '">Shop</button></li>';
        }).join("") + '</ul><div class="sp-total"><span>Total <b>' + price(total) + '</b></span><button type="button" class="btn btn-solid sp-all">Shop all products</button></div></section>' : "") +
      sec("Care tips and aftercare", ((P.care || []).length || P.avoid) ? '<ul class="sp-care">' + (P.care || []).map(function (c) { return "<li>" + esc(c) + "</li>"; }).join("") + "</ul>" +
        (P.avoid ? '<p class="sp-avoid"><span>Avoid for now</span>' + esc(P.avoid) + "</p>" : "") : "") +
      sec("Your progress", photos.length ? '<ul class="sp-photos" role="list">' + photos.map(function (ph) {
          return '<li><img src="' + esc(ph.url) + '" alt="' + esc(ph.caption || "Progress photo") + '" loading="lazy"><span>' + esc(day(ph.taken_on, true)) + (ph.caption ? " · " + esc(ph.caption) : "") + "</span></li>"; }).join("") + "</ul>" : "") +
      sec("What changed", (P.changes || []).length ? '<ol class="sp-changes">' + P.changes.slice(0, 12).map(function (c) {
          return '<li><time>' + esc(day(c.at, true)) + "</time><p>" + esc(c.text) + "</p></li>"; }).join("") + "</ol>" : "") +
      (P.note ? '<section class="sp-sec sp-letter"><p>' + esc(P.note) + '</p><p class="sp-sign">Warmly,<br>Evelyn</p></section>' : "") +
      (P.next ? '<p class="sp-next"><span>Next step</span>' + esc(P.next) + ' <button type="button" class="linklike pt-book">Book it</button></p>' : "") +
      '<p class="pt-sub sp-help">Something not working, or ran out? <button type="button" class="linklike pt-ask">Ask me in the chat</button>.</p>' +
      "</article>";
  };

  var treatments = function (d) {
    var h = d.history;
    return countsHtml(h, true) +
      (h.total ? '<p class="pt-sub">' + h.total + (h.total === 1 ? " visit" : " visits") + " in all" + (h.first ? ", since " + esc(day(h.first, true)) : "") + ".</p>" : "") +
      ((d.plan && d.plan.phase) ? '<div class="pt-card"><h3>Where you are now</h3><p>' + esc(d.plan.phase) + "</p></div>" : "");
  };

  var products = function (d) {
    var P = d.plan, seen = {}, rows = [];
    var where = {};
    if (P) ["morning", "night", "weekly"].forEach(function (k) {
      (P[k] || []).forEach(function (st) { if (st.id) (where[st.id] = where[st.id] || []).push(k === "weekly" ? "weekly" : k); });
    });
    Object.keys(where).forEach(function (id) { if (!seen[id]) { seen[id] = 1; rows.push({ id: id }); } });
    d.bought.forEach(function (b) { if (!seen[b.id]) { seen[b.id] = 1; rows.push({ id: b.id }); } });
    var bmap = {}; d.bought.forEach(function (b) { bmap[b.id] = b; });
    var list = rows.map(function (r) { return product(r.id); }).filter(function (p) { return p && !p.draft; });
    var named = P ? ["morning", "night", "weekly"].reduce(function (a, k) { return a.concat((P[k] || []).filter(function (s) { return !s.id; })); }, []) : [];
    if (!list.length && !named.length) return '<p class="pt-empty">Products from your routine and anything you buy from me show up here, ready to reorder.</p>';
    var cards = list.map(function (p) {
      var b = bmap[p.id], w = where[p.id];
      var meta = [];
      if (w) meta.push("In your " + w.filter(function (x, i) { return w.indexOf(x) === i; }).join(" and ") + " routine");
      if (b) meta.push("Last bought " + day(b.last, true) + (b.times > 1 ? " · " + b.times + " times" : ""));
      return '<li class="pt-prod">' + (p.photo ? '<img src="' + esc(p.photo) + '" alt="" loading="lazy" width="72" height="72">' : '<span class="pt-noimg"></span>') +
        '<span class="pt-pn">' + esc(p.brand + " " + p.name) + '</span><span class="pt-pm">' + esc(meta.join(" · ")) + '</span>' +
        '<span class="pt-pp">' + price(p.price) + '</span><button type="button" class="btn btn-ghost pt-add" data-id="' + esc(p.id) + '">Add to cart</button></li>';
    }).join("");
    var others = named.length ? '<p class="pt-sub">Also in your routine: ' + esc(named.map(function (s) { return s.name; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(", ")) + ".</p>" : "";
    return (list.length ? '<ul class="pt-prods" role="list">' + cards + "</ul>" : "") + others;
  };

  var visits = function (d) {
    var h = d.history, log = (d.plan && d.plan.log) || [];
    var byDay = {}; log.forEach(function (e) { (byDay[e.at] = byDay[e.at] || []).push(e.text); });
    var up = (h.upcoming || []).map(function (v) { return '<li class="pt-v is-up"><span class="pt-vd">' + esc(v.when) + '</span><span class="pt-vn">' + esc(v.names) + '</span><span class="pt-vt">Coming up</span></li>'; }).join("");
    var past = (h.visits || []).map(function (v) {
      var notes = byDay[v.date]; if (notes) delete byDay[v.date];
      return '<li class="pt-v"><span class="pt-vd">' + esc(day(v.date, true)) + '</span><span class="pt-vn">' + esc(v.names) + "</span>" +
        (notes ? '<p class="pt-vnote">' + esc(notes.join(" ")) + "</p>" : "") + "</li>";
    }).join("");
    var loose = Object.keys(byDay).sort().reverse().map(function (k) { return '<li class="pt-v"><span class="pt-vd">' + esc(day(k, true)) + '</span><p class="pt-vnote">' + esc(byDay[k].join(" ")) + "</p></li>"; }).join("");
    if (!up && !past && !loose) return '<p class="pt-empty">Your visits, and my notes from each one, show up here.</p>';
    return '<ul class="pt-visits" role="list">' + up + past + loose + "</ul>";
  };

  var VIEWS = { blueprint: blueprint, overview: overview, routine: routine, treatments: treatments, products: products, visits: visits };

  /* their first name: what they told us, else what Evelyn has on file, else the name they booked under; never their email */
  var firstName = function (d) {
    var em = String((d.who && d.who.email) || "").toLowerCase(), stand = em.split("@")[0];
    var real = function (n) { n = String(n || "").trim(); return n && !/@/.test(n) && n.toLowerCase() !== stand ? n : ""; };
    var n = real(d.who && d.who.name) || real(d.plan && d.plan.name) || real(d.history && d.history.name);
    return n ? n.split(/\s+/)[0].replace(/^./, function (c) { return c.toUpperCase(); }) : "";
  };

  var paint = function () {
    if (!data) return;
    var first = firstName(data);
    var askName = $(".pt-name");
    if (askName) askName.hidden = !!first || sample;
    $(".pt-hi").textContent = first ? "Hi, " + first : "Hi there";
    $(".pt-sample").hidden = !sample;
    var pv = $(".pt-preview"), list = samples();
    if (pv) {
      pv.hidden = !list.length;
      var me = A.current && A.current();
      pv.innerHTML = list.length ? '<span class="pt-pv-k">Preview as</span>' + list.map(function (c) {
        var type = (c.plan && c.plan.skinType) || "";
        return '<button type="button" data-viewas="' + esc(c.email) + '" aria-pressed="' + (viewAs === c.email) + '">' + esc(c.name.split(" ")[0]) + (type ? " <small>" + esc(type) + "</small>" : "") + "</button>";
      }).join("") + (me ? '<button type="button" data-viewas="" aria-pressed="' + (!viewAs || viewAs === "__me") + '">Me</button>' : "") : "";
    }
    if (tab === "blueprint" && !data.bp) tab = "routine";
    sheet.querySelectorAll(".pt-tabs [data-tab]").forEach(function (b) {
      b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === tab));
      if (b.getAttribute("data-tab") === "blueprint") b.hidden = !data.bp;
    });
    $(".pt-body").innerHTML = VIEWS[tab](data);
    if (tab === "blueprint") paintChecks();
    var mem = $(".pt-mem-body"), M = window.LumevinaMembership;
    if (mem) {
      if (M && M.renderAccount && data.who) { try { M.renderAccount(mem, data.who.email); } catch (e) { /* keep the card quiet */ } }
      if (!mem.innerHTML.trim()) mem.closest(".pt-mem").hidden = true;
    }
    paintCart();
  };
  var paintCart = function () {
    var C = window.LumevinaCart;
    sheet.querySelectorAll(".pt-add").forEach(function (b) { if (C && C.has && C.has(b.dataset.id)) { b.textContent = "In your cart"; b.classList.add("is-in"); } });
  };

  /* ── open / close ─────────────────────────────────────── */
  var lastFocus = null, spot = { x: 0, y: 0 };
  var open = function (which) {
    if (!(A.current && A.current())) { if (A.open) A.open(); return; }
    lastFocus = document.activeElement; spot = { x: window.pageXOffset || 0, y: window.pageYOffset || 0 };
    if (which && VIEWS[which]) tab = which; else tab = "";
    var acct = document.querySelector(".account-modal");
    if (acct && acct.getAttribute("aria-hidden") === "false") { var x = acct.querySelector(".account-close"); if (x) x.click(); }
    sheet.hidden = false; sheet.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("pt-open");
    $(".pt-body").innerHTML = '<p class="pt-empty">Loading your portal…</p>';
    setTimeout(function () { var c = $(".pt-close"); if (c) c.focus({ preventScroll: true }); }, 30);
    load().then(function (d) {
      data = d; if (!d) return close();
      if (!tab) tab = d.bp ? "blueprint" : d.plan && ((d.plan.morning || []).length || (d.plan.night || []).length) ? "routine" : "overview";
      paint();
    });
  };
  var close = function () {
    sheet.hidden = true; sheet.setAttribute("aria-hidden", "true");
    document.documentElement.classList.remove("pt-open");
    if (location.hash === "#portal") { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* file:// */ } }
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
    window.scrollTo(spot.x, spot.y);
  };

  sheet.addEventListener("click", function (e) {
    var t = e.target.closest ? e.target.closest("button") : null;
    if (!t) return;
    if (t.classList.contains("pt-close")) return close();
    if (t.classList.contains("pt-name-go")) {
      var v = $(".pt-name input").value.trim();
      if (!v) { $(".pt-name input").focus(); return; }
      A.setName(v).then(function () { if (data && data.who) data.who = { name: v, email: data.who.email }; paint(); });
      return;
    }
    if (t.hasAttribute("data-tab")) { tab = t.getAttribute("data-tab"); paint(); $(".pt-body").scrollTop = 0; return; }
    if (t.hasAttribute("data-viewas")) {
      viewAs = t.getAttribute("data-viewas") || "__me";
      $(".pt-body").innerHTML = '<p class="pt-empty">Loading…</p>';
      bpShots = [];
      load().then(function (d) { data = d; if (d) { if (d.bp) tab = "blueprint"; else if (tab === "blueprint") tab = "routine"; paint(); } });
      return;
    }
    /* the Blueprint */
    if (t.hasAttribute("data-bp-part")) { bpPart = t.getAttribute("data-bp-part"); paint(); var rt = $(".bp-rt-h"); if (rt) rt.scrollIntoView({ block: "nearest" }); return; }
    if (t.classList.contains("bp-msg-go")) { var th = $("#bp-thread"); if (th) { th.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(function () { var x = $("#bp-text"); if (x) x.focus({ preventScroll: true }); }, 350); } return; }
    if (t.classList.contains("bp-book")) { close(); if (window.LumevinaBooking && window.LumevinaBooking.open) window.LumevinaBooking.open(); else location.hash = "#book"; return; }
    if (t.hasAttribute("data-bp-unshot")) { var keep = $("#bp-text").value; bpShots.splice(+t.getAttribute("data-bp-unshot"), 1); paint(); $("#bp-text").value = keep; return; }
    if (t.classList.contains("bp-send")) {
      var ta = $("#bp-text"), txt = ta.value.trim(), err = $(".bp-err");
      if (!txt && !bpShots.length) { err.textContent = "Write a message or add a photo first."; ta.focus(); return; }
      t.disabled = true; t.textContent = "Sending…"; err.textContent = "";
      bpSend(data.who.email, txt, bpShots).then(function (msgs) {
        bpShots = []; data.bp.messages = msgs; paint();
        var th2 = $("#bp-thread"); if (th2) th2.scrollIntoView({ block: "end" });
      }, function () { t.disabled = false; t.textContent = "Send to Evelyn"; err.textContent = "That didn’t send. Check your connection and try again; your message is still here."; });
      return;
    }
    if (t.hasAttribute("data-rt")) { sheet.setAttribute("data-rt", t.getAttribute("data-rt")); paint(); return; }
    if (t.classList.contains("pt-add")) {
      var C = window.LumevinaCart; if (!C) return;
      var r = C.add(t.dataset.id);
      t.textContent = r.ok || r.reason === "max" ? "In your cart" : r.reason === "consult" ? "Needs a quick consult" : "Not available right now";
      t.classList.toggle("is-in", r.ok || r.reason === "max");
      return;
    }
    if (t.classList.contains("sp-all")) {
      var C2 = window.LumevinaCart, n = 0; if (!C2) return;
      sheet.querySelectorAll(".sp-prods .pt-add").forEach(function (x) { var r2 = C2.add(x.dataset.id); if (r2.ok || r2.reason === "max") { n++; x.textContent = "In your cart"; x.classList.add("is-in"); } });
      t.textContent = n ? "Added " + n + " to your cart" : "Nothing to add right now";
      if (n && C2.open) setTimeout(function () { close(); C2.open(); }, 500);
      return;
    }
    if (t.classList.contains("pt-book")) { close(); var bk = document.querySelector("[data-open-booking]"); if (window.LumevinaBooking && window.LumevinaBooking.open) window.LumevinaBooking.open(); else if (bk) bk.click(); else location.hash = "#book"; return; }
    if (t.classList.contains("pt-ask")) { close(); if (window.LumevinaAsk && window.LumevinaAsk.open) window.LumevinaAsk.open(); return; }
    if (t.classList.contains("pt-account")) { close(); if (A.open) A.open(); }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !sheet.hidden) close(); });
  var CHECKS = "lumevina_bp_checks";
  var checksFor = function () { try { return (JSON.parse(localStorage.getItem(CHECKS)) || {})[data && data.who ? data.who.email : ""] || {}; } catch (x) { return {}; } };
  var paintChecks = function () { var c = checksFor(); sheet.querySelectorAll("[data-bp-check]").forEach(function (i) { i.checked = !!c[i.getAttribute("data-bp-check")]; }); };
  sheet.addEventListener("change", function (e) {
    if (e.target.hasAttribute && e.target.hasAttribute("data-bp-check")) {
      try { var all = JSON.parse(localStorage.getItem(CHECKS)) || {}, em = data.who.email; all[em] = all[em] || {}; all[em][e.target.getAttribute("data-bp-check")] = e.target.checked; localStorage.setItem(CHECKS, JSON.stringify(all)); } catch (x) { /* private mode */ }
      return;
    }
    if (e.target.id !== "bp-file") return;
    var keep = $("#bp-text").value, files = Array.prototype.slice.call(e.target.files || [], 0, 3 - bpShots.length);
    Promise.all(files.map(function (f) {
      return shrinkPhoto(f, 1568, 0.85).then(function (full) { return shrinkPhoto(f, 480, 0.72).then(function (small) { return { full: full, small: small }; }); }).catch(function () { return null; });
    })).then(function (got) {
      var bad = got.filter(function (x) { return !x; }).length;
      bpShots = bpShots.concat(got.filter(Boolean)).slice(0, 3); paint(); $("#bp-text").value = keep;
      if (bad) $(".bp-err").textContent = "That photo didn’t open. Try a screenshot of it, or a JPEG.";
    });
  });
  sheet.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.id === "pt-name-in") { e.preventDefault(); $(".pt-name-go").click(); } });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-open-portal]");
    if (!t) return;
    e.preventDefault(); open(t.getAttribute("data-open-portal") || "");
  });
  /* show the portal buttons only to someone signed in */
  var paintButtons = function () {
    var on = !!(A.current && A.current());
    document.querySelectorAll(".pt-entry").forEach(function (b) { b.hidden = !on; });
  };
  document.addEventListener("lumevina:account-changed", function () { paintButtons(); if (!sheet.hidden && !(A.current && A.current())) close(); });
  document.addEventListener("lumevina:plan-changed", function () { if (!sheet.hidden) load().then(function (d) { if (d) { data = d; paint(); } }); });
  paintButtons();
  var fromHash = function () { if (location.hash === "#portal") open(); else if (location.hash === "#blueprint") open("blueprint"); };
  window.addEventListener("hashchange", fromHash);
  setTimeout(fromHash, 400);

  window.LumevinaPortal = { open: open, close: close, kindOf: kindOf };
})();
