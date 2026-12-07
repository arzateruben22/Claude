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
  var profileDemo = function (email) { var p = lget("lumevina_profiles", {})[email]; return Promise.resolve(p && p.profile ? { profile: p.profile, updated: p.updated } : null); };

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
      useLive ? profileLive() : profileDemo(email)
    ]).then(function (r) {
      var h = r[0] || { visits: [], upcoming: [], counts: {}, total: 0 };
      var d = { who: sm ? { name: sm.name, email: sm.email } : s, history: h, plan: r[2], bought: boughtFrom(r[1]), profile: r[3] };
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
    var part = sheet.getAttribute("data-rt") || "morning";
    var has = { morning: (P.morning || []).length, night: (P.night || []).length, weekly: (P.weekly || []).length };
    if (!has[part]) part = has.morning ? "morning" : has.night ? "night" : "weekly";
    var label = { morning: "Morning", night: "Night", weekly: "Weekly" };
    return '<div class="pt-seg" role="tablist" aria-label="Routine">' + ["morning", "night", "weekly"].filter(function (k) { return has[k]; }).map(function (k) {
      return '<button type="button" role="tab" aria-selected="' + (k === part) + '" data-rt="' + k + '">' + label[k] + "</button>";
    }).join("") + "</div>" +
      '<p class="pt-sub pt-rt-sub">' + (part === "morning" ? "Every morning, in this order." : part === "night" ? "Every night, in this order." : "Once or twice a week.") + "</p>" +
      stepsHtml(P[part] || []) +
      (P.avoid ? '<div class="pt-card pt-avoid"><h3>Avoid for now</h3><p>' + esc(P.avoid) + "</p></div>" : "") +
      '<p class="pt-sub">Something not working, or ran out? <button type="button" class="linklike pt-ask">Ask me in the chat</button>.</p>';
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

  var VIEWS = { overview: overview, routine: routine, treatments: treatments, products: products, visits: visits };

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
    sheet.querySelectorAll(".pt-tabs [data-tab]").forEach(function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === tab)); });
    $(".pt-body").innerHTML = VIEWS[tab](data);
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
    if (which && VIEWS[which]) tab = which;
    var acct = document.querySelector(".account-modal");
    if (acct && acct.getAttribute("aria-hidden") === "false") { var x = acct.querySelector(".account-close"); if (x) x.click(); }
    sheet.hidden = false; sheet.setAttribute("aria-hidden", "false");
    document.documentElement.classList.add("pt-open");
    $(".pt-body").innerHTML = '<p class="pt-empty">Loading your portal…</p>';
    setTimeout(function () { var c = $(".pt-close"); if (c) c.focus({ preventScroll: true }); }, 30);
    load().then(function (d) { data = d; if (!d) return close(); paint(); });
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
      load().then(function (d) { data = d; if (d) paint(); });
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
    if (t.classList.contains("pt-book")) { close(); var bk = document.querySelector("[data-open-booking]"); if (window.LumevinaBooking && window.LumevinaBooking.open) window.LumevinaBooking.open(); else if (bk) bk.click(); else location.hash = "#book"; return; }
    if (t.classList.contains("pt-ask")) { close(); if (window.LumevinaAsk && window.LumevinaAsk.open) window.LumevinaAsk.open(); return; }
    if (t.classList.contains("pt-account")) { close(); if (A.open) A.open(); }
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !sheet.hidden) close(); });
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
  var fromHash = function () { if (location.hash === "#portal") open(); };
  window.addEventListener("hashchange", fromHash);
  setTimeout(fromHash, 400);

  window.LumevinaPortal = { open: open, close: close, kindOf: kindOf };
})();
