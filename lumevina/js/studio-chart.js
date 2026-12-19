/* Lumevina Studio — each client's chart (Dec 7 2026)
 *
 * One screen per client, opened from their card in Clients ("Open chart") or from a reminder on Home:
 *   Where we left off   what to check today, their current routine (with photos), what we're working on, next visit
 *   Today               one box: type a quick note, "Draft it", and review three drafts before anything is saved:
 *                         · the chart entry (private): what I did, how the skin responded, what I changed, check next time
 *                         · their skin plan (only what she ticks): routine changes, a dated line in their words
 *                         · a follow-up reminder for her
 *                       or "Write it myself" for the same fields, empty
 *   History             every entry, newest first; what was shared is marked; follow-ups with Done
 *   Photos              progress photos, each one private until she taps "Client can see"
 * Nothing reaches the client until she saves with those boxes ticked.
 *
 * LIVE   functions/studio → chart, chart_save, chart_draft (the assistant), chart_reminders, photo_add/update/delete
 * DEMO   this browser (lumevina_chart, lumevina_client_photos); the draft is written by simple rules here, so the
 *        preview works without the assistant. */
(function () {
  "use strict";

  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var PLAN = window.LumevinaPlans;
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var lget = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var lset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var call = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var iso = function (d) { d = d || new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
  var today = function () { return iso(); };
  var plusDays = function (n) { return iso(new Date(Date.now() + n * 864e5)); };
  var nice = function (d, opt) { if (!d) return ""; return new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-US", opt || { month: "short", day: "numeric", year: "numeric" }); };
  var rel = function (d) {
    if (!d) return "";
    var n = Math.round((new Date(d + "T12:00:00") - new Date(today() + "T12:00:00")) / 864e5);
    return n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 1 ? "in " + n + " days" : -n + " days ago";
  };
  var uid = function () { return "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };
  var cat = function () { return (window.LUMEVINA_CATALOG && window.LUMEVINA_CATALOG.products) || []; };
  var prod = function (id) { var l = cat(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; };
  var svcName = function (id) {
    var B = window.LumevinaBooking, s = null;
    if (B && B.list) B.list().some(function (x) { if (x.id === id) { s = x; return true; } return false; });
    return s ? s.name : String(id || "").replace(/-/g, " ");
  };

  /* ── the client's plan, as Studio has it (dashboard keeps the map; the demo reads this browser) ── */
  var planOf = function (email) {
    var S = window.LumevinaStudioPlans;
    var p = S && S.get ? S.get(email) : null;
    if (!p && PLAN && !LIVE) p = PLAN.get(email);
    return p ? PLAN.clean(p) : PLAN ? PLAN.clean({}) : null;
  };
  var savePlanLocal = function (email, name, plan) {
    if (!PLAN) return Promise.resolve(plan);
    return PLAN.save(email, name, plan, studioKey()).then(function (saved) {
      if (window.LumevinaStudioPlans && window.LumevinaStudioPlans.set) window.LumevinaStudioPlans.set(email, saved, name);
      return saved;
    });
  };

  /* ── chart storage ── */
  var demoChart = function (email) { return (lget("lumevina_chart", {})[email] || []).slice(); };
  var demoPhotos = function (email) { return (lget("lumevina_client_photos", {})[email] || []).slice(); };
  var load = function (email) {
    if (LIVE) return call({ action: "chart", email: email }).then(function (j) {
      return { entries: (j.entries || []).map(function (e) { e.id = e.id; return e; }), photos: j.photos || [] };
    });
    return Promise.resolve({ entries: demoChart(email).sort(function (a, b) { return a.visit_date < b.visit_date ? 1 : -1; }), photos: demoPhotos(email) });
  };
  var visitsOf = function (email) {
    return lget("lumevina_bookings", []).filter(function (b) { return String(b.email || "").toLowerCase() === email && !b.cancelled; })
      .sort(function (a, b) { return a.date < b.date ? 1 : -1; });
  };

  /* ── the draft: the assistant live; simple rules in the demo (and if the assistant is unavailable) ── */
  var NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  var ruleDraft = function (note, plan) {
    var n = " " + note.replace(/\s+/g, " ").trim() + " ";
    var lower = n.toLowerCase();
    var steps = [];
    ["morning", "night", "weekly"].forEach(function (k) { (plan[k] || []).forEach(function (s) { steps.push({ part: k, s: s }); }); });
    var findStep = function (words) {
      var w = words.toLowerCase().replace(/[^a-z0-9% ]/g, " ").trim();
      if (!w) return null;
      var best = null;
      steps.forEach(function (x) {
        var nm = x.s.name.toLowerCase();
        var hit = nm.indexOf(w) !== -1 || w.split(" ").filter(function (t) { return t.length > 2 && nm.indexOf(t) !== -1; }).length >= Math.min(2, w.split(" ").length);
        if (hit && !best) best = x;
      });
      return best;
    };
    var routine = [], changed = [];
    var re = /\b(reduce|lower|cut|drop|increase|bump|move|switch|change|keep|go)\s+(?:her|his|their|the)?\s*([a-z0-9%.\- ]+?)\s+(?:back\s+)?(?:to|down to|up to)\s+([a-z0-9 \-]+?)(?=\s+and\s|[.,;!]|\s+then\s|$)/gi, m;
    while ((m = re.exec(n))) {
      var st = findStep(m[2]);
      var how = m[3].trim().replace(/^every other night$/i, "every other night");
      var part = /night|pm|evening/.test(how) ? "night" : /morning|am\b/.test(how) ? "morning" : st ? st.part : "night";
      var name = st ? st.s.name : m[2].trim();
      var nice1 = how.charAt(0).toUpperCase() + how.slice(1);
      routine.push({ part: st ? st.part : part, action: "update", product: name, how: nice1 + " for now" + (st && st.s.how && /drop|pump|layer|amount/i.test(st.s.how) ? "; " + st.s.how.replace(/^(every[^;,]*[;,]\s*)/i, "") : ""), id: st ? st.s.id : "" });
      changed.push(name + ": " + how);
    }
    var re2 = /\b(stop|pause|hold off on|remove)\s+(?:her|his|their|the)?\s*([a-z0-9%.\- ]+?)(?=\s+and\s|[.,;!]|\s+for\s|$)/gi;
    while ((m = re2.exec(n))) { var st2 = findStep(m[2]); routine.push({ part: st2 ? st2.part : "night", action: "remove", product: st2 ? st2.s.name : m[2].trim(), how: "" }); changed.push("Paused " + (st2 ? st2.s.name : m[2].trim())); }
    var re3 = /\b(add|start)\s+(?:her on\s+|him on\s+|them on\s+)?([a-z0-9%.\- ]+?)\s+(?:in the\s+)?(morning|at night|nightly|every night|weekly|once a week)/gi;
    while ((m = re3.exec(n))) { var pt = /morning/.test(m[3]) ? "morning" : /week/.test(m[3]) ? "weekly" : "night"; routine.push({ part: pt, action: "add", product: m[2].trim(), how: m[3].charAt(0).toUpperCase() + m[3].slice(1) }); changed.push("Added " + m[2].trim() + " (" + m[3] + ")"); }
    /* how the skin looked: the sentence parts about skin */
    var parts = note.split(/[.;]|,\s*(?=reduce|increase|move|switch|stop|add|check|follow)|\s+and\s+(?=reduce|increase|move|switch|stop|add|check|follow)/i).map(function (x) { return x.trim(); }).filter(Boolean);
    var response = parts.filter(function (x) { return /skin|dry|red|irritat|flak|peel|breakout|spot|clear|calm|oily|sensitiv|texture|pink|tight|healed|bump/i.test(x) && !/^(reduce|increase|move|switch|stop|add|check)/i.test(x); }).join(". ");
    var did = /procell|microneedl/i.test(note) ? "ProCell microneedling" : /peel/i.test(note) && !/peeling/i.test(note) ? "Chemical peel" : /facial/i.test(note) ? "Facial" : /acne treatment/i.test(note) ? "Acne treatment" : "Check-in";
    var days = 0;
    if (/next week|in a week|1 week/.test(lower)) days = 7;
    else if (/tomorrow/.test(lower)) days = 1;
    else if ((m = /in (\d+|one|two|three|four|five|six) (day|week)s?/.exec(lower))) days = (NUM[m[1]] || +m[1]) * (m[2] === "week" ? 7 : 1);
    else if (/two weeks/.test(lower)) days = 14;
    /* what to check: what she asked to check, else the thing she saw ("Dryness around the mouth") */
    var NOUN = { dry: "Dryness", dryness: "Dryness", red: "Redness", redness: "Redness", irritated: "Irritation", irritation: "Irritation", flaky: "Flaking", flaking: "Flaking",
      oily: "Oiliness", tight: "Tightness", sensitive: "Sensitivity", breaking: "Breakouts", congested: "Congestion", pink: "Pinkness", peeling: "Peeling" };
    var check = "";
    if ((m = /check (?:on |in on )(?!next|tomorrow)(.+?)(?:\s+(?:next week|tomorrow|in \d+ \w+))?(?:[.]|$)/i.exec(note))) check = m[1].trim();
    else if ((m = /\b(dry|dryness|red|redness|irritated|irritation|flaky|flaking|oily|tight|sensitive|breaking|congested|pink|peeling)\b[^.,;]*?\b(around|on|at|along|near)\s+(?:her|his|their|the)?\s*([a-z ]+?)(?=\s+and\s|[.,;]|$)/i.exec(note)))
      check = NOUN[m[1].toLowerCase()] + " " + m[2].toLowerCase() + " the " + m[3].trim();
    else if (routine.length) check = "How the skin is doing after the change";
    response = response.replace(/\b(her|his|their)\b/gi, "the");
    if (response) response = response.charAt(0).toUpperCase() + response.slice(1);
    var share = "";
    if (routine.length) {
      var why = response ? response.replace(/\bthe\b/gi, "your").replace(/^skin (was|is)/i, "your skin $1") : "";
      share = (why ? why.charAt(0).toUpperCase() + why.slice(1) + ", so I" : "I") + " changed your routine: " +
        routine.map(function (r) { return r.action === "remove" ? "pause " + r.product + " for now" : r.action === "add" ? "add " + r.product + " (" + r.how.toLowerCase() + ")" : r.product + " " + r.how.toLowerCase().replace(/ for now.*$/, "") + " for now"; }).join("; ") + "." +
        (days ? " I’ll check in " + (days === 7 ? "next week" : days === 1 ? "tomorrow" : "in " + days + " days") + "." : "");
    }
    return {
      chart: { did: did, response: response, changed: changed.join("; "), check_next: check },
      routine: routine, share: share, follow_up: { in_days: days, text: check }
    };
  };
  var draft = function (email, note, plan) {
    if (!LIVE) return new Promise(function (res) { setTimeout(function () { res(ruleDraft(note, plan)); }, 450); });
    return call({ action: "chart_draft", email: email, note: note }).then(function (j) { return j.draft; }, function () { return ruleDraft(note, plan); });
  };

  /* ── saving: the entry (private), plus what she ticked into their plan ── */
  var applyLocal = function (plan, share, day) {
    var norm = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
    (share.routine || []).forEach(function (r) {
      var list = plan[r.part] || (plan[r.part] = []);
      var want = norm(r.product), i = -1;
      list.forEach(function (s, k) { if (i === -1 && want && (norm(s.name).indexOf(want) !== -1 || want.indexOf(norm(s.name)) !== -1)) i = k; });
      if (r.action === "remove") { if (i !== -1) list.splice(i, 1); return; }
      if (i !== -1) list[i].how = r.how || list[i].how;
      else list.push({ id: r.id || "", name: r.product, how: r.how });
    });
    if (share.change) plan.changes.unshift({ at: day, text: share.change });
    if (share.visit_note) plan.log.unshift({ at: day, text: share.visit_note });
    return plan;
  };
  var saveEntry = function (c, entry, share) {
    var hasShare = share && (share.change || share.visit_note || (share.routine || []).length);
    if (LIVE) return call({ action: "chart_save", email: c.email, entry: entry, share: hasShare ? share : null }).then(function (j) {
      if (j.shared && window.LumevinaStudioPlans && window.LumevinaStudioPlans.set) window.LumevinaStudioPlans.set(c.email, Object.assign(j.shared.plan, { updatedAt: j.shared.updatedAt }), c.name);
      document.dispatchEvent(new CustomEvent("lumevina:plan-changed", { detail: { email: c.email } }));
      return j.entry;
    });
    var all = lget("lumevina_chart", {}), list = all[c.email] || [];
    if (entry.id) list = list.map(function (e) { return e.id === entry.id ? Object.assign(e, entry) : e; });
    else { entry.id = uid(); entry.created_at = new Date().toISOString(); list.unshift(entry); }
    all[c.email] = list; lset("lumevina_chart", all);
    if (!hasShare) return Promise.resolve(entry);
    var plan = applyLocal(planOf(c.email), share, entry.visit_date);
    return savePlanLocal(c.email, c.name, plan).then(function () { document.dispatchEvent(new CustomEvent("lumevina:plan-changed", { detail: { email: c.email } })); return entry; });
  };

  /* photos: shrunk to a JPEG in the browser first (1600px live; 700px in the demo, which keeps them in this browser) */
  var shrink = function (file, max) {
    return new Promise(function (res, rej) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement("canvas");
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); res(cv.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(); };
      img.src = url;
    });
  };
  var addPhoto = function (email, file, caption) {
    return shrink(file, LIVE ? 1600 : 700).then(function (data) {
      if (LIVE) return call({ action: "photo_add", email: email, photo: data, caption: caption || "", shared: false }).then(function (j) { return j.photo; });
      var all = lget("lumevina_client_photos", {}), list = all[email] || [];
      var ph = { id: uid(), url: data, taken_on: today(), caption: caption || "", shared: false };
      list.unshift(ph); all[email] = list;
      if (!lset("lumevina_client_photos", all)) throw { reason: "full" };
      return ph;
    });
  };
  var updatePhoto = function (email, id, patch) {
    if (LIVE) return call(Object.assign({ action: "photo_update", id: id }, patch));
    var all = lget("lumevina_client_photos", {});
    all[email] = (all[email] || []).map(function (p) { return p.id === id ? Object.assign(p, patch) : p; });
    lset("lumevina_client_photos", all); return Promise.resolve();
  };
  var deletePhoto = function (email, id) {
    if (LIVE) return call({ action: "photo_delete", id: id });
    var all = lget("lumevina_client_photos", {});
    all[email] = (all[email] || []).filter(function (p) { return p.id !== id; });
    lset("lumevina_client_photos", all); return Promise.resolve();
  };
  var followDone = function (email, id) {
    if (LIVE) return call({ action: "chart_followup_done", id: id });
    var all = lget("lumevina_chart", {});
    all[email] = (all[email] || []).map(function (e) { if (e.id === id) e.follow_up_done = true; return e; });
    lset("lumevina_chart", all); return Promise.resolve();
  };

  /* ── reminders, for Home: visits to chart, follow-ups due, tomorrow's prep ── */
  var reminders = function () {
    if (LIVE) return call({ action: "chart_reminders" }).then(function (j) { return j.reminders || []; }, function () { return []; });
    var out = [], t = today(), since = plusDays(-14), tom = plusDays(1), chart = lget("lumevina_chart", {});
    var last = function (em) { return (chart[em] || []).slice().sort(function (a, b) { return a.visit_date < b.visit_date ? 1 : -1; })[0]; };
    var seen = {};
    lget("lumevina_bookings", []).forEach(function (b) {
      var em = String(b.email || "").toLowerCase(); if (!em || b.cancelled) return;
      var l = last(em);
      if (b.date < t && b.date >= since && !(l && l.visit_date >= b.date) && !seen["c" + em]) { seen["c" + em] = 1; out.push({ kind: "chart", email: em, name: b.name || em, text: "Chart " + (b.name || em).split(" ")[0] + "’s visit", due: b.date }); }
      if (b.date === tom && l && l.check_next && !seen["p" + em]) { seen["p" + em] = 1; out.push({ kind: "prep", email: em, name: b.name || em, text: (b.name || em).split(" ")[0] + " comes in tomorrow. Check: " + l.check_next, due: b.date }); }
    });
    Object.keys(chart).forEach(function (em) {
      (chart[em] || []).forEach(function (e) {
        if (e.follow_up_on && !e.follow_up_done && e.follow_up_on <= t) {
          var nm = (visitsOf(em)[0] || {}).name || em;
          out.push({ kind: "follow", email: em, name: nm, id: e.id, text: "Check in with " + nm.split(" ")[0] + (e.check_next ? ": " + e.check_next : ""), due: e.follow_up_on });
        }
      });
    });
    return Promise.resolve(out.sort(function (a, b) { return a.due < b.due ? -1 : 1; }));
  };

  /* ══ the screen ══════════════════════════════════════════ */
  var sheet = null, cur = null, data = null, dr = null;
  var build = function () {
    sheet = document.createElement("div");
    sheet.className = "ch"; sheet.id = "client-chart"; sheet.hidden = true;
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "ch-name");
    sheet.innerHTML =
      '<div class="ch-wrap">' +
        '<header class="ch-head"><button type="button" class="ch-back" data-ch="close" aria-label="Back to clients">‹ Clients</button>' +
          '<div class="ch-id"><h2 id="ch-name"></h2><p class="ch-sub"></p></div>' +
          '<div class="ch-head-act"><button type="button" class="ch-btn ghost" data-ch="blueprint">Acne Blueprint</button><button type="button" class="ch-btn ghost ch-sendform">Send a form</button><button type="button" class="ch-btn ghost" data-ch="plan">Edit skin plan</button><button type="button" class="ch-btn ghost" data-ch="preview">Client view</button></div></header>' +
        '<nav class="ch-nav" aria-label="Chart sections"><a href="#ch-today">Today</a><a href="#ch-left">Where we left off</a><a href="#ch-msgs">Messages</a><a href="#ch-forms">Forms</a><a href="#ch-recs">Products</a><a href="#ch-hist">History</a><a href="#ch-photos">Photos</a></nav>' +
        '<div class="ch-grid">' +
          '<aside class="ch-side" id="ch-left"></aside>' +
          '<main class="ch-main"><section class="ch-card ch-today" id="ch-today"></section>' +
            '<section class="ch-sec" id="ch-msgs" hidden></section>' +
            '<section class="ch-sec" id="ch-forms"></section>' +
            '<section class="ch-sec" id="ch-recs"></section>' +
            '<section class="ch-sec" id="ch-hist"><div class="ch-sec-h"><h3>History</h3><span class="ch-lock">Private to you</span></div><ol class="ch-tl"></ol></section>' +
            '<section class="ch-sec" id="ch-photos"><div class="ch-sec-h"><h3>Progress photos</h3><label class="ch-btn ghost ch-up">Add photos<input type="file" accept="image/*" multiple hidden></label></div>' +
              '<p class="ch-hint">Every photo is private until you tap <b>Client can see</b>.</p><ul class="ch-ph" role="list"></ul></section>' +
          "</main>" +
        "</div>" +
      "</div>";
    document.body.appendChild(sheet);
    sheet.addEventListener("click", onClick);
    sheet.addEventListener("input", onInput);
    sheet.querySelector(".ch-up input").addEventListener("change", function (e) {
      var files = Array.prototype.slice.call(e.target.files || []);
      e.target.value = "";
      var chain = Promise.resolve();
      files.forEach(function (f) { chain = chain.then(function () { return addPhoto(cur.email, f).then(function (ph) { data.photos.unshift(ph); paintPhotos(); }); }); });
      chain.catch(function () { toast("A photo couldn’t be added. Try a smaller one."); });
    });
    sheet.querySelector(".ch-nav").addEventListener("click", function (e) {
      var a = e.target.closest("a"); if (!a) return;
      e.preventDefault(); var t = sheet.querySelector(a.getAttribute("href")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sheet && !sheet.hidden) close(); });
  };
  var toast = function (msg) {
    var t = sheet.querySelector(".ch-toast");
    if (!t) { t = document.createElement("div"); t.className = "ch-toast"; t.setAttribute("role", "status"); sheet.appendChild(t); }
    t.textContent = msg; t.classList.add("on");
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 2600);
  };

  var stepHtml = function (s, i) {
    var p = prod(s.id);
    return '<li>' + (p && p.photo ? '<img src="' + esc(p.photo) + '" alt="" width="44" height="44" loading="lazy">' : '<span class="ch-noimg"></span>') +
      '<span><b>' + esc(p ? p.name : s.name) + "</b>" + (s.how ? "<small>" + esc(s.how) + "</small>" : "") + "</span></li>";
  };
  var paintSide = function () {
    var p = planOf(cur.email), v = visitsOf(cur.email), t = today();
    var past = v.filter(function (b) { return b.date < t; }), next = v.filter(function (b) { return b.date >= t; }).reverse()[0];
    var lastE = data.entries[0];
    var due = data.entries.filter(function (e) { return e.follow_up_on && !e.follow_up_done; })[0];
    var side = sheet.querySelector(".ch-side");
    side.innerHTML =
      (lastE && lastE.check_next ? '<div class="ch-check"><span class="ch-k">Check today</span><p>' + esc(lastE.check_next) + '</p><small>From ' + esc(nice(lastE.visit_date, { month: "short", day: "numeric" })) + "</small></div>" : "") +
      (due ? '<div class="ch-follow"><span class="ch-k">Follow-up ' + esc(rel(due.follow_up_on)) + '</span><p>' + esc(due.check_next || due.changed || "Check in") + '</p><button type="button" class="ch-link" data-done="' + esc(due.id) + '">Mark done</button></div>' : "") +
      '<div class="ch-card"><span class="ch-k">Visits</span><div class="ch-stats"><div><b>' + past.length + "</b><small>so far</small></div>" +
        "<div><b>" + (past[0] ? esc(nice(past[0].date, { month: "short", day: "numeric" })) : "—") + "</b><small>last visit</small></div>" +
        "<div><b>" + (next ? esc(nice(next.date, { month: "short", day: "numeric" })) : "—") + "</b><small>" + (next ? esc((next.services || []).map(svcName).join(" + ")) : "next visit") + "</small></div></div></div>" +
      ((p.goals || []).length || p.concerns.length ? '<div class="ch-card"><span class="ch-k">Working on</span><ol class="ch-goals">' + (p.goals.length ? p.goals : p.concerns).map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ol></div>" : "") +
      ['morning', 'night', 'weekly'].map(function (k) {
        var list = p[k] || []; if (!list.length) return "";
        return '<div class="ch-card"><span class="ch-k">' + { morning: "Morning routine", night: "Night routine", weekly: "Weekly" }[k] + '</span><ol class="ch-steps">' + list.map(stepHtml).join("") + "</ol></div>";
      }).join("") +
      (!p.morning.length && !p.night.length ? '<div class="ch-card ch-empty"><p>No routine yet.</p><button type="button" class="ch-btn" data-ch="plan">Write their skin plan</button></div>' : "") +
      (p.avoid ? '<div class="ch-card"><span class="ch-k">Avoid for now</span><p>' + esc(p.avoid) + "</p></div>" : "");
  };

  /* Today: the note box, then the drafts to review */
  var paintToday = function () {
    var box = sheet.querySelector(".ch-today");
    var first = (cur.name || "").split(" ")[0] || "them";
    if (!dr) {
      box.innerHTML = '<div class="ch-today-h"><h3>Today</h3><input type="date" class="ch-date" value="' + today() + '" aria-label="Visit date"></div>' +
        '<label class="ch-note"><span class="sr">Quick note</span><textarea rows="4" placeholder="Type it the way you’d say it. e.g. skin was dry around her mouth, reduce Acne Med to every other night and check in next week"></textarea></label>' +
        '<div class="ch-today-act"><button type="button" class="ch-btn" data-ch="draft">Draft it</button><button type="button" class="ch-link" data-ch="manual">Write it myself</button>' +
        '<span class="ch-fine">I draft the chart, ' + esc(first) + '’s routine change and a reminder. You approve before anything is saved or shared.</span></div>';
      return;
    }
    var p = planOf(cur.email);
    var field = function (k, label, ph) { return '<label class="ch-f"><span>' + label + '</span><textarea rows="2" data-f="' + k + '" placeholder="' + esc(ph) + '">' + esc(dr.chart[k] || "") + "</textarea></label>"; };
    var rows = (dr.routine || []).map(function (r, i) {
      var st = null; (p[r.part] || []).forEach(function (s) { if (!st && s.name.toLowerCase().indexOf(String(r.product).toLowerCase()) !== -1) st = s; });
      var pr = prod(r.id || (st && st.id));
      return '<li class="ch-rc"><label class="ch-tick"><input type="checkbox" data-rt="' + i + '"' + (r.on === false ? "" : " checked") + '><span></span></label>' +
        (pr && pr.photo ? '<img src="' + esc(pr.photo) + '" alt="" width="44" height="44">' : '<span class="ch-noimg"></span>') +
        '<div><b>' + esc(r.action === "remove" ? "Pause " + r.product : r.action === "add" ? "Add " + r.product : r.product) + '</b><span class="ch-part">' + esc({ morning: "Morning", night: "Night", weekly: "Weekly" }[r.part] || r.part) + "</span>" +
        (st && st.how && r.action !== "add" ? '<small class="ch-was">Was: ' + esc(st.how) + "</small>" : "") +
        (r.action !== "remove" ? '<input class="ch-how" data-how="' + i + '" value="' + esc(r.how) + '" aria-label="New instructions">' : "") + "</div></li>";
    }).join("");
    box.innerHTML =
      '<div class="ch-today-h"><h3>Review before saving</h3><button type="button" class="ch-link" data-ch="redo">Start over</button></div>' +
      (dr.note ? '<blockquote class="ch-said">“' + esc(dr.note) + '”</blockquote>' : "") +
      '<div class="ch-block"><div class="ch-block-h"><span class="ch-dot priv"></span><h4>Chart entry</h4><span class="ch-tag">Only you</span></div>' +
        '<div class="ch-fields">' + field("did", "What I did", "Treatment, or check-in") + field("response", "How the skin responded", "What you saw") +
        field("changed", "What I changed", "Routine changes") + field("check_next", "Check next time", "What to look at") + "</div></div>" +
      '<div class="ch-block"><div class="ch-block-h"><span class="ch-dot share"></span><h4>Their skin plan</h4><span class="ch-tag share">' + esc(first) + ' sees what’s ticked</span></div>' +
        (rows ? '<ul class="ch-rcs" role="list">' + rows + "</ul>" : '<p class="ch-fine">No routine changes in this note.</p>') +
        '<label class="ch-share"><span class="ch-share-h"><label class="ch-tick"><input type="checkbox" data-sh="change"' + (dr.share && dr.shareOn !== false ? " checked" : "") + '><span></span></label>A note in their plan, dated ' + esc(nice(dr.date || today(), { month: "short", day: "numeric" })) + '</span>' +
          '<textarea rows="3" data-share>' + esc(dr.share || "") + "</textarea></label></div>" +
      '<div class="ch-block"><div class="ch-block-h"><span class="ch-dot rem"></span><h4>Reminder for you</h4></div>' +
        '<div class="ch-rem"><label class="ch-tick"><input type="checkbox" data-fu' + (dr.follow_up && dr.follow_up.in_days ? " checked" : "") + '><span></span></label>' +
        '<span>Check in on</span><input type="date" class="ch-fu-date" value="' + esc(plusDays((dr.follow_up && dr.follow_up.in_days) || 7)) + '"></div></div>' +
      '<div class="ch-save"><button type="button" class="ch-btn" data-ch="save">Save' + ((dr.routine || []).length || dr.share ? " and share" : "") + '</button><button type="button" class="ch-link" data-ch="redo">Cancel</button></div>';
  };

  var paintHistory = function () {
    var ol = sheet.querySelector(".ch-tl");
    if (!data.entries.length) { ol.innerHTML = '<li class="ch-none">No chart entries yet. Your first note today starts it.</li>'; return; }
    ol.innerHTML = data.entries.map(function (e) {
      var row = function (k, v) { return v ? "<div><dt>" + k + "</dt><dd>" + esc(v) + "</dd></div>" : ""; };
      return '<li><div class="ch-tl-d"><b>' + esc(nice(e.visit_date, { month: "short", day: "numeric" })) + "</b><small>" + esc(String(e.visit_date).slice(0, 4)) + "</small></div>" +
        '<div class="ch-tl-c"><dl>' + row("Did", e.did) + row("Skin", e.response) + row("Changed", e.changed) + row("Check next", e.check_next) + "</dl>" +
        (e.shared_note ? '<p class="ch-shared"><span>Shared</span>' + esc(e.shared_note) + "</p>" : "") +
        (e.follow_up_on ? '<p class="ch-fu ' + (e.follow_up_done ? "done" : "") + '">Follow-up ' + esc(nice(e.follow_up_on, { month: "short", day: "numeric" })) + (e.follow_up_done ? " · done" : ' · <button type="button" class="ch-link" data-done="' + esc(e.id) + '">Mark done</button>') + "</p>" : "") +
        "</div></li>";
    }).join("");
  };
  var paintPhotos = function () {
    var ul = sheet.querySelector(".ch-ph");
    ul.innerHTML = data.photos.length ? data.photos.map(function (p) {
      return '<li class="' + (p.shared ? "is-shared" : "") + '"><img src="' + esc(p.url || "") + '" alt="' + esc(p.caption || "Progress photo") + '" loading="lazy">' +
        '<div class="ch-ph-b"><small>' + esc(nice(p.taken_on, { month: "short", day: "numeric", year: "numeric" })) + (p.caption ? " · " + esc(p.caption) : "") + "</small>" +
        '<button type="button" class="ch-eye" data-share-ph="' + esc(p.id) + '" aria-pressed="' + !!p.shared + '">' + (p.shared ? "Client can see" : "Private") + "</button>" +
        '<button type="button" class="ch-x" data-del-ph="' + esc(p.id) + '" aria-label="Delete photo">×</button></div></li>';
    }).join("") : '<li class="ch-none">No photos yet. Add before and after shots; they stay private until you share one.</li>';
  };
  var paintAll = function () {
    var p = planOf(cur.email), v = visitsOf(cur.email);
    sheet.querySelector("#ch-name").textContent = cur.name || cur.email;
    sheet.querySelector(".ch-sub").innerHTML = (p.skinType ? '<span class="ch-pill">' + esc(p.skinType) + "</span>" : "") + esc(cur.email) +
      (p.updatedAt ? ' · plan updated ' + esc(nice(p.updatedAt, { month: "short", day: "numeric" })) : "");
    paintSide(); paintToday(); paintHistory(); paintPhotos();
  };

  var collect = function () {
    var box = sheet.querySelector(".ch-today");
    box.querySelectorAll("[data-f]").forEach(function (t) { dr.chart[t.getAttribute("data-f")] = t.value.trim(); });
    (dr.routine || []).forEach(function (r, i) {
      var cb = box.querySelector('[data-rt="' + i + '"]'), h = box.querySelector('[data-how="' + i + '"]');
      r.on = !cb || cb.checked; if (h) r.how = h.value.trim();
    });
    var sh = box.querySelector("[data-share]"); if (sh) dr.share = sh.value.trim();
    var so = box.querySelector('[data-sh="change"]'); dr.shareOn = !!(so && so.checked);
    var fu = box.querySelector("[data-fu]"), fd = box.querySelector(".ch-fu-date");
    dr.fuOn = !!(fu && fu.checked); dr.fuDate = fd ? fd.value : "";
  };

  function onInput(e) {
    if (e.target.matches("[data-share]")) { var so = sheet.querySelector('[data-sh="change"]'); if (so && e.target.value.trim()) so.checked = true; }
  }
  function onClick(e) {
    var b = e.target.closest("button, [data-ch]"); if (!b) return;
    var a = b.getAttribute("data-ch");
    if (a === "close") return close();
    if (a === "plan") {
      if (window.LumevinaPlanEditor) { window.LumevinaPlanEditor.open(cur, planOf(cur.email), function () { paintAll(); }); return; }
      var c = cur; close(); document.dispatchEvent(new CustomEvent("lumevina:edit-plan", { detail: { email: c.email } })); return;
    }
    if (a === "blueprint") { if (window.LumevinaBlueprintStudio) window.LumevinaBlueprintStudio.open(cur, planOf(cur.email)); return; }
    if (a === "preview") { toast("This is what " + ((cur.name || "they").split(" ")[0]) + " sees in their portal → My skin plan."); return; }
    if (a === "draft" || a === "manual") {
      var ta = sheet.querySelector(".ch-note textarea"), note = ta ? ta.value.trim() : "", date = (sheet.querySelector(".ch-date") || {}).value || today();
      if (a === "draft" && !note) { ta.focus(); toast("Type a quick note first."); return; }
      if (a === "manual") { dr = { note: "", date: date, chart: { did: "", response: "", changed: "", check_next: "" }, routine: [], share: "", follow_up: { in_days: 0 } }; paintToday(); return; }
      b.disabled = true; b.textContent = "Drafting…";
      draft(cur.email, note, planOf(cur.email)).then(function (d) {
        dr = Object.assign({ note: note, date: date }, d || {}); dr.chart = dr.chart || {}; paintToday();
        var first = sheet.querySelector(".ch-today textarea"); if (first) first.focus({ preventScroll: true });
      }, function () { b.disabled = false; b.textContent = "Draft it"; toast("Couldn’t draft that just now. Write it yourself, or try again."); });
      return;
    }
    if (a === "redo") { dr = null; paintToday(); return; }
    if (a === "save") {
      collect();
      var entry = { visit_date: dr.date || today(), did: dr.chart.did, response: dr.chart.response, changed: dr.chart.changed, check_next: dr.chart.check_next,
        follow_up_on: dr.fuOn ? dr.fuDate : null, follow_up_done: false, shared_note: dr.shareOn && dr.share ? dr.share : null };
      var routine = (dr.routine || []).filter(function (r) { return r.on !== false; });
      var share = { routine: routine, change: dr.shareOn ? dr.share : "", visit_note: "" };
      if (!entry.did && !entry.response && !entry.changed && !entry.check_next && !routine.length && !share.change) { toast("Nothing to save yet."); return; }
      b.disabled = true; b.textContent = "Saving…";
      saveEntry(cur, entry, share).then(function (saved) {
        data.entries.unshift(saved || entry);
        data.entries.sort(function (x, y) { return x.visit_date < y.visit_date ? 1 : x.visit_date > y.visit_date ? -1 : 0; });
        var sharedSome = routine.length || share.change;
        dr = null; paintAll(); refreshHome();
        toast(sharedSome ? "Saved to the chart, and their skin plan is updated." : "Saved to the chart.");
      }, function () { b.disabled = false; b.textContent = "Save"; toast("Couldn’t save just now. Check the connection and try again."); });
      return;
    }
    var done = b.getAttribute("data-done");
    if (done) { followDone(cur.email, done).then(function () { data.entries.forEach(function (x) { if (x.id === done) x.follow_up_done = true; }); paintSide(); paintHistory(); refreshHome(); }); return; }
    var sp = b.getAttribute("data-share-ph");
    if (sp) {
      var ph = data.photos.filter(function (x) { return x.id === sp; })[0]; if (!ph) return;
      ph.shared = !ph.shared; paintPhotos();
      updatePhoto(cur.email, sp, { shared: ph.shared }).then(function () { toast(ph.shared ? "They can see this photo in their skin plan." : "Private again."); });
      return;
    }
    var dp = b.getAttribute("data-del-ph");
    if (dp) {
      if (b.getAttribute("data-sure") !== "1") { b.setAttribute("data-sure", "1"); b.textContent = "Delete?"; b.classList.add("sure"); return; }
      deletePhoto(cur.email, dp).then(function () { data.photos = data.photos.filter(function (x) { return x.id !== dp; }); paintPhotos(); });
    }
  }

  var lastFocus = null;
  var open = function (c) {
    if (!c || !c.email) return;
    if (!sheet) build();
    cur = { email: String(c.email).toLowerCase(), name: c.name || "" };
    if (!cur.name) { var v = visitsOf(cur.email)[0]; if (v) cur.name = v.name; }
    data = { entries: [], photos: [] }; dr = null;
    lastFocus = document.activeElement;
    sheet.hidden = false; document.documentElement.classList.add("ch-open");
    /* the Message Evelyn thread and the Blueprint status (js/studio-blueprint.js) fill in their own section */
    document.dispatchEvent(new CustomEvent("lumevina:chart-opened", { detail: { email: cur.email, name: cur.name, box: sheet.querySelector("#ch-msgs"), plan: function () { return planOf(cur.email); } } }));
    sheet.scrollTop = 0;
    paintAll();
    load(cur.email).then(function (d) { data = d; paintAll(); }, function () { toast("Couldn’t load the chart just now."); });
    setTimeout(function () { var t = sheet.querySelector(".ch-note textarea"); if (t && window.innerWidth > 820) t.focus({ preventScroll: true }); }, 60);
  };
  var close = function () {
    if (!sheet) return;
    sheet.hidden = true; document.documentElement.classList.remove("ch-open");
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
  };

  /* ── Home: the charting card ── */
  var homeCard = null;
  var refreshHome = function () {
    homeCard = homeCard || document.getElementById("chart-reminders");
    if (!homeCard) return;
    reminders().then(function (list) {
      homeCard.hidden = !list.length;
      var ico = { chart: "✎", follow: "↻", prep: "☀" };
      homeCard.querySelector(".cr-list").innerHTML = list.slice(0, 6).map(function (r) {
        return '<li><span class="cr-ico cr-' + r.kind + '" aria-hidden="true">' + ico[r.kind] + '</span><span class="cr-t">' + esc(r.text) + "<small>" +
          esc(r.kind === "chart" ? "Visit " + nice(r.due, { month: "short", day: "numeric" }) : r.kind === "follow" ? "Due " + rel(r.due) : "Tomorrow") + "</small></span>" +
          '<button type="button" class="ch-btn ghost sm" data-open-chart="' + esc(r.email) + '" data-name="' + esc(r.name) + '">Open chart</button></li>';
      }).join("");
      var n = homeCard.querySelector(".cr-n"); if (n) n.textContent = list.length;
    });
  };
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-open-chart]");
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    open({ email: t.getAttribute("data-open-chart"), name: t.getAttribute("data-name") || "" });
  });
  setTimeout(refreshHome, 300);

  window.LumevinaChart = { open: open, close: close, draft: ruleDraft, reminders: reminders, refresh: refreshHome };
})();
