/* Lumevina Studio — The Acne Blueprint: Evelyn's editor, the Message Evelyn thread, and her guide library (Dec 7 2026)
 *
 * From a client's chart ("Acne Blueprint"): one template, sections on or off, her wording, personal instructions.
 * Save draft → Preview as this client → Publish. The client keeps seeing the last published version while she edits;
 * publishing dates it, adds her "What changed" note, puts the routine back in their skin plan, and emails them.
 *
 * In the chart, the Messages section: the thread, newest at the bottom, each waiting message with its drafted reply
 * (the assistant's, hers to edit) and Send; "Write to …" for a check-in she starts. Their routine stays in view on the left.
 *
 * Features → Blueprint guides: her library. Edit a guide, add her own, and share one guide with several clients at once
 * (it's added to each one's Blueprint as its own section, with a dated note).
 *
 * LIVE   functions/studio → blueprint_get / _save / _publish / _list, guide_save / guide_share, thread, answer,
 *        message_start, message_draft
 * DEMO   this browser (js/blueprint.js → store)
 */
(function () {
  "use strict";
  var BP = window.LumevinaBlueprint, PLAN = window.LumevinaPlans;
  if (!BP) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var call = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var copy = function (o) { return JSON.parse(JSON.stringify(o)); };
  var cat = function () { return (window.LUMEVINA_CATALOG && window.LUMEVINA_CATALOG.products) || []; };
  var prod = function (id) { var l = cat(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; };
  var first = function (n) { return String(n || "").split(" ")[0]; };
  var toast = function (msg) {
    var t = document.querySelector(".ch-toast.bp-toast");
    if (!t) { t = document.createElement("div"); t.className = "ch-toast bp-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 2800);
  };

  /* ── data ── */
  var api = {
    get: function (c) {
      if (LIVE) return call({ action: "blueprint_get", email: c.email, name: c.name });
      var row = BP.store.row(c.email);
      return Promise.resolve({ row: row, guides: BP.store.guides(), template: row && row.draft ? null : BP.template(c.plan, BP.store.guides(), first(c.name)) });
    },
    save: function (c, draft, enrolled) {
      if (LIVE) return call({ action: "blueprint_save", email: c.email, name: c.name, draft: draft, enrolled: enrolled });
      return Promise.resolve({ row: BP.store.saveRow(c.email, { name: c.name, draft: BP.clean(draft), draft_saved_at: new Date().toISOString(), enrolled: enrolled !== false }) });
    },
    publish: function (c, note) {
      if (LIVE) return call({ action: "blueprint_publish", email: c.email, note: note });
      var row = BP.store.row(c.email) || {}, version = (row.version || 0) + 1, text = note || (version === 1 ? "Your first Blueprint." : "");
      var pub = BP.clean(row.draft), now = new Date().toISOString();
      var changes = [{ at: BP.iso(), version: version, text: text }].concat(row.changes || []).slice(0, 60);
      BP.store.saveRow(c.email, { published: pub, published_at: now, version: version, changes: changes });
      /* the routine is entered once: back into their skin plan too */
      if (PLAN) {
        var p = PLAN.clean(PLAN.get(c.email) || {});
        p.morning = pub.routine.morning; p.night = pub.routine.night; p.weekly = pub.routine.weekly;
        if (pub.goals.items.length) p.goals = pub.goals.items;
        if (text) p.changes.unshift({ at: BP.iso(), text: text });
        PLAN.save(c.email, c.name, p, studioKey());
      }
      return Promise.resolve({ published: pub, published_at: now, version: version, changes: changes, emailed: false });
    },
    list: function () {
      if (LIVE) return call({ action: "blueprint_list" }).then(function (j) { return j.clients || []; });
      var all = BP.store.all();
      return Promise.resolve(Object.keys(all).map(function (k) { return all[k]; }).filter(function (r) { return r.enrolled !== false; }));
    },
    saveGuide: function (g) {
      if (LIVE) return call(Object.assign({ action: "guide_save" }, g)).then(function (j) { return j.guides; });
      if (!g.id) g.id = "g-" + Date.now().toString(36);
      BP.store.saveGuide({ id: g.id, title: g.title, body: g.body, sort: g.sort || 100 });
      return Promise.resolve(BP.store.guides());
    },
    shareGuide: function (g, emails, note) {
      if (LIVE) return call({ action: "guide_share", id: g.id, emails: emails, note: note }).then(function (j) { return j.shared || []; });
      var done = [];
      emails.forEach(function (email) {
        var row = BP.store.row(email); if (!row) return;
        var add = function (b) { var x = BP.clean(b || {}); x.guides = x.guides.filter(function (y) { return y.id !== g.id; }).concat([{ id: g.id, title: g.title, body: g.body, on: true }]); return x; };
        var version = (row.version || 0) + 1, text = note || "Added: " + g.title + ".";
        BP.store.saveRow(email, { published: add(row.published), draft: row.draft ? add(row.draft) : null, published_at: new Date().toISOString(), version: version,
          changes: [{ at: BP.iso(), version: version, text: text }].concat(row.changes || []).slice(0, 60) });
        done.push(email);
      });
      return Promise.resolve(done);
    },
    thread: function (email) {
      if (LIVE) return call({ action: "thread", email: email }).then(function (j) { return j.messages || []; });
      return Promise.resolve(BP.store.thread(email));
    },
    reply: function (c, msg, text) {
      if (LIVE) return call({ action: "answer", id: msg.id, reply: text, teach: false }).then(function () { return api.thread(c.email); });
      var list = BP.store.thread(c.email).map(function (m) { if (m.id === msg.id) { m.waiting = false; delete m.draft; } return m; });
      list.push({ id: msg.id + ":r", from: "evelyn", text: text, at: new Date().toISOString(), photos: [] });
      BP.store.setThread(c.email, list);
      return Promise.resolve(list);
    },
    start: function (c, text) {
      if (LIVE) return call({ action: "message_start", email: c.email, name: c.name, text: text }).then(function (j) { return j.messages || []; });
      return Promise.resolve(BP.store.addMessage(c.email, { id: "e" + Date.now().toString(36), from: "evelyn", text: text, at: new Date().toISOString(), photos: [] }));
    },
    redraft: function (c, msg, plan) {
      if (LIVE) return call({ action: "message_draft", email: c.email, id: msg.id }).then(function (j) { return j.draft || ""; });
      return Promise.resolve(demoDraft(msg.text, plan, first(c.name)));
    }
  };
  /* the preview's stand-in for the assistant: short, in her voice, from their routine */
  var demoDraft = function (text, plan, name) {
    var t = String(text || "").toLowerCase(), p = PLAN ? PLAN.clean(plan || {}) : { night: [] };
    var med = (p.night || []).filter(function (s) { return /acne med/i.test(s.name); })[0];
    if (/burn|sting|itch|swell|rash/.test(t)) return "Thanks for telling me right away" + (name ? ", " + name : "") + ". Wash it off and skip the " + (med ? med.name : "active step") + " tonight; use just your cleanser and moisturizer. Send me a photo in good light tomorrow morning and I'll adjust your plan. If the swelling gets worse, please see a doctor.";
    if (/dry|flak|tight|peel/.test(t)) return "Some dryness is normal while your skin adjusts. For the next few nights, use your " + (med ? med.name : "Acne Med") + " every other night and add your moisturizer a little thicker. Let me know how it feels in 3 days.";
    if (/makeup|foundation|shampoo|conditioner|ingredient/.test(t)) return "Great question. Send me a photo of the ingredient list and I'll check it for pore-cloggers. Until then, keep using what's in your Blueprint.";
    return "Thanks for the update" + (name ? ", " + name : "") + "! Keep going exactly as your Blueprint says, and send me a photo before your next check-in so I can see your progress.";
  };

  /* ══ the editor ══════════════════════════════════════════ */
  var sheet = null, c = null, st = null;   /* st: { draft, published, version, changes, published_at, enrolled, guides, mode, part } */
  var SECTIONS = [["intro", "Welcome"], ["goals", "What we’re working on"], ["routine", "Routine"], ["schedule", "First two weeks"], ["checkin", "Next check-in"], ["personal", "Personal instructions"], ["guides", "Guides"]];
  var build = function () {
    sheet = document.createElement("div");
    sheet.className = "ch pe2 bpe"; sheet.hidden = true;
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "bpe-title");
    sheet.innerHTML = '<div class="ch-wrap pe2-wrap">' +
      '<header class="ch-head"><button type="button" class="ch-back" data-b="close">‹ Back</button><div class="ch-id"><h2 id="bpe-title"></h2><p class="ch-sub bpe-status"></p></div>' +
        '<div class="ch-head-act"><div class="pe2-seg" role="tablist"><button type="button" role="tab" data-mode="edit" aria-selected="true">Edit</button><button type="button" role="tab" data-mode="preview" aria-selected="false">Preview as client</button></div></div></header>' +
      '<div class="bpe-body"></div></div>' +
      '<div class="pe2-bar"><div class="pe2-bar-in">' +
        '<label class="pe2-chg"><span class="pe2-chg-t"><b>What changed (they see this, dated, when you publish)</b><input type="text" data-b-note placeholder="e.g. Acne Med every other night for a week, because of the dryness around your mouth"></span></label>' +
        '<div class="pe2-bar-act"><button type="button" class="ch-link" data-b="save">Save draft</button><button type="button" class="ch-btn ghost" data-mode="preview">Preview</button><button type="button" class="ch-btn" data-b="publish">Publish</button></div>' +
        '<p class="pe2-status" role="status"></p></div></div>';
    document.body.appendChild(sheet);
    sheet.addEventListener("click", onClick);
    sheet.addEventListener("input", onInput);
    sheet.addEventListener("change", onInput);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sheet && !sheet.hidden) close(); });
  };
  var swRow = function (k, label) { var on = st.draft[k] && st.draft[k].on !== false; return '<div class="bpe-h"><h3>' + label + '</h3><label class="bpe-sw"><input type="checkbox" data-on="' + k + '"' + (k === "guides" ? " hidden" : on ? " checked" : "") + '><span></span>' + (k === "guides" ? "" : '<em>' + (on ? "Shown" : "Hidden") + "</em>") + "</label></div>"; };
  var stepEdit = function (s, i, n) {
    var p = prod(s.id);
    var opts = '<option value="">' + (s.id || !s.name ? "Choose a product" : esc(s.name)) + "</option>" + cat().filter(function (x) { return !x.draft; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === s.id ? " selected" : "") + ">" + esc(x.brand + " " + x.name) + "</option>"; }).join("");
    return '<li class="bpe-step">' + (p && p.photo ? '<img src="' + esc(p.photo) + '" alt="" width="44" height="44">' : '<span class="ch-noimg"></span>') +
      '<div><select data-step-id="' + i + '" aria-label="Product">' + opts + '</select><input data-step-how="' + i + '" value="' + esc(s.how) + '" placeholder="How and how often"></div>' +
      '<div class="pe2-move"><button type="button" data-up="' + i + '"' + (i ? "" : " disabled") + ' aria-label="Up">↑</button><button type="button" data-down="' + i + '"' + (i < n - 1 ? "" : " disabled") + ' aria-label="Down">↓</button><button type="button" data-rm="' + i + '" aria-label="Remove">×</button></div></li>';
  };
  var paintEdit = function () {
    var d = st.draft, part = st.part || "night", lib = st.guides || [];
    var inBp = {}; d.guides.forEach(function (g) { inBp[g.id] = 1; });
    var R = d.routine[part];
    return '<div class="bpe-grid">' +
      '<section class="ch-card bpe-sec">' + swRow("intro", "Welcome") + '<textarea data-f="intro.text" rows="3">' + esc(d.intro.text) + "</textarea></section>" +
      '<section class="ch-card bpe-sec">' + swRow("goals", "What we’re working on") + '<ol class="pe2-goals bpe-goals">' + d.goals.items.map(function (g, i) { return "<li><span>" + (i + 1) + ".</span> " + esc(g) + '<button type="button" data-rmg="' + i + '" aria-label="Remove">×</button></li>'; }).join("") + '</ol><input class="bpe-goal-in" placeholder="Type a goal and press Enter"></section>' +
      '<section class="ch-card bpe-sec">' + swRow("routine", "Routine") +
        '<div class="bpe-rt-h"><div class="pe2-seg" role="tablist">' + ["morning", "night", "weekly"].map(function (k) { return '<button type="button" data-part="' + k + '" aria-selected="' + (k === part) + '">' + { morning: "Morning", night: "Night", weekly: "Weekly" }[k] + " <span>" + d.routine[k].length + "</span></button>"; }).join("") +
        '</div><button type="button" class="ch-link" data-b="fromplan">Use their current skin plan</button></div>' +
        '<ol class="bpe-steps">' + R.map(function (s, i) { return stepEdit(s, i, R.length); }).join("") + '</ol><button type="button" class="pe2-add" data-b="addstep">+ Add a step</button></section>' +
      '<section class="ch-card bpe-sec">' + swRow("schedule", "First two weeks") +
        '<div class="bpe-row"><label>Title <input data-f="schedule.title" value="' + esc(d.schedule.title) + '"></label><label>Day 1 is <input type="date" data-f="schedule.start" value="' + esc(d.schedule.start) + '"></label></div>' +
        '<ol class="bpe-days">' + d.schedule.rows.map(function (r, i) { return '<li><label>Days <input type="number" min="1" data-sch="' + i + '" data-k="from" value="' + r.from + '"></label><label>to <input type="number" min="0" data-sch="' + i + '" data-k="to" value="' + (r.to || "") + '" placeholder="on"></label><input data-sch="' + i + '" data-k="what" value="' + esc(r.what) + '"><button type="button" data-rmsch="' + i + '" aria-label="Remove">×</button></li>'; }).join("") +
        '</ol><div class="bpe-row"><button type="button" class="pe2-add" data-b="addsch">+ Add a row</button><button type="button" class="ch-link" data-b="defsch">Use the standard Acne Med schedule</button></div></section>' +
      '<section class="ch-card bpe-sec">' + swRow("checkin", "Next check-in") + '<div class="bpe-row"><label>Date <input type="date" data-f="checkin.date" value="' + esc(d.checkin.date) + '"></label></div><input data-f="checkin.note" value="' + esc(d.checkin.note) + '" placeholder="e.g. Bring your products; we’ll check the dryness"></section>' +
      '<section class="ch-card bpe-sec">' + swRow("personal", "Personal instructions") + '<textarea data-f="personal.text" rows="4" placeholder="Anything just for them, in your words">' + esc(d.personal.text) + "</textarea></section>" +
      '<section class="ch-card bpe-sec bpe-wide">' + swRow("guides", "Guides") +
        d.guides.map(function (g, i) { return '<details class="bpe-guide"' + (i === st.openGuide ? " open" : "") + '><summary><label class="bpe-sw sm"><input type="checkbox" data-gon="' + i + '"' + (g.on ? " checked" : "") + '><span></span></label><b>' + esc(g.title) + '</b></summary><input data-g="' + i + '" data-k="title" value="' + esc(g.title) + '"><textarea data-g="' + i + '" data-k="body" rows="7">' + esc(g.body) + '</textarea><button type="button" class="ch-link" data-rmguide="' + i + '">Remove from this Blueprint</button></details>'; }).join("") +
        '<div class="bpe-row"><select data-b-addguide aria-label="Add a guide"><option value="">+ Add a guide</option>' + lib.filter(function (g) { return !inBp[g.id]; }).map(function (g) { return '<option value="' + esc(g.id) + '">' + esc(g.title) + "</option>"; }).join("") + "</select></div></section>" +
      "</div>";
  };
  var paint = function () {
    var f = first(c.name) || "Client";
    sheet.querySelector("#bpe-title").textContent = (c.name || c.email) + (/s$/i.test(c.name || "") ? "’" : "’s") + " Acne Blueprint";
    sheet.querySelector(".bpe-status").innerHTML = st.version ? '<span class="ch-pill">Published · v' + st.version + "</span> " + esc(BP.nice(st.published_at)) + (st.dirty ? " · <b>unpublished changes</b>" : "") : '<span class="ch-pill bpe-new">Not published yet</span> ' + esc(f) + " sees nothing until you publish";
    sheet.querySelectorAll("[data-mode]").forEach(function (b) { if (b.getAttribute("role") === "tab") b.setAttribute("aria-selected", String(b.getAttribute("data-mode") === st.mode)); });
    var body = sheet.querySelector(".bpe-body");
    body.innerHTML = st.mode === "preview"
      ? '<div class="bpe-phone"><div class="bpe-phone-in">' + BP.render(st.draft, { first: f, version: st.version + 1, published_at: new Date().toISOString(), changes: [{ at: BP.iso(), text: sheet.querySelector("[data-b-note]").value || "(your What changed note)" }].concat(st.changes || []), preview: true }) + "</div></div>"
      : paintEdit();
  };

  var setPath = function (path, v) { var a = path.split("."); st.draft[a[0]][a[1]] = v; };
  function onInput(e) {
    var t = e.target, d = st.draft;
    if (t.hasAttribute("data-f")) setPath(t.getAttribute("data-f"), t.value);
    else if (t.hasAttribute("data-on")) { d[t.getAttribute("data-on")].on = t.checked; if (e.type === "change") paint(); }
    else if (t.hasAttribute("data-step-how")) d.routine[st.part][+t.getAttribute("data-step-how")].how = t.value;
    else if (t.hasAttribute("data-step-id") && e.type === "change") { var s = d.routine[st.part][+t.getAttribute("data-step-id")], p = prod(t.value); if (p) { s.id = p.id; s.name = p.name; } paint(); }
    else if (t.hasAttribute("data-sch")) { var r = d.schedule.rows[+t.getAttribute("data-sch")], k = t.getAttribute("data-k"); r[k] = k === "what" ? t.value : Math.max(0, parseInt(t.value, 10) || 0); }
    else if (t.hasAttribute("data-gon")) d.guides[+t.getAttribute("data-gon")].on = t.checked;
    else if (t.hasAttribute("data-g")) d.guides[+t.getAttribute("data-g")][t.getAttribute("data-k")] = t.value;
    else if (t.hasAttribute("data-b-addguide") && e.type === "change" && t.value) {
      var g = (st.guides || []).filter(function (x) { return x.id === t.value; })[0];
      if (g) { d.guides.push({ id: g.id, title: g.title, body: g.body, on: true }); st.openGuide = d.guides.length - 1; paint(); }
      return;
    } else return;
    st.dirty = true;
  }
  function onClick(e) {
    var b = e.target.closest("button"); if (!b) return;
    var d = st.draft, a = b.getAttribute("data-b"), mode = b.getAttribute("data-mode");
    if (a === "close") return close();
    if (mode) { st.mode = mode; paint(); sheet.scrollTop = 0; return; }
    if (b.hasAttribute("data-part")) { st.part = b.getAttribute("data-part"); paint(); return; }
    if (b.hasAttribute("data-rmg")) { d.goals.items.splice(+b.getAttribute("data-rmg"), 1); st.dirty = true; paint(); return; }
    if (b.hasAttribute("data-up") || b.hasAttribute("data-down")) {
      var L = d.routine[st.part], from = +(b.getAttribute("data-up") || b.getAttribute("data-down")), to = b.hasAttribute("data-up") ? from - 1 : from + 1;
      if (to >= 0 && to < L.length) { L.splice(to, 0, L.splice(from, 1)[0]); st.dirty = true; paint(); } return;
    }
    if (b.hasAttribute("data-rm")) { d.routine[st.part].splice(+b.getAttribute("data-rm"), 1); st.dirty = true; paint(); return; }
    if (b.hasAttribute("data-rmsch")) { d.schedule.rows.splice(+b.getAttribute("data-rmsch"), 1); st.dirty = true; paint(); return; }
    if (b.hasAttribute("data-rmguide")) { d.guides.splice(+b.getAttribute("data-rmguide"), 1); st.dirty = true; paint(); return; }
    if (a === "addstep") { d.routine[st.part].push({ id: "", name: "", how: "" }); paint(); return; }
    if (a === "addsch") { var last = d.schedule.rows[d.schedule.rows.length - 1]; d.schedule.rows.push({ from: last ? (last.to || last.from) + 1 : 1, to: 0, what: "" }); paint(); return; }
    if (a === "defsch") { d.schedule.rows = copy(BP.FIRST_TWO_WEEKS); d.schedule.on = true; if (!d.schedule.start) d.schedule.start = BP.iso(); st.dirty = true; paint(); return; }
    if (a === "fromplan") {
      var p = PLAN ? PLAN.clean(c.plan || {}) : null; if (!p) return;
      d.routine.morning = p.morning; d.routine.night = p.night; d.routine.weekly = p.weekly; st.dirty = true; paint(); toast("Routine copied from their skin plan."); return;
    }
    if (a === "save" || a === "publish") {
      var status = sheet.querySelector(".pe2-status");
      ["morning", "night", "weekly"].forEach(function (k) { d.routine[k] = d.routine[k].filter(function (s) { return s.name; }); });
      var note = sheet.querySelector("[data-b-note]").value.trim();
      if (a === "publish" && st.version && !note) { status.textContent = "Add a line for What changed, so they know what’s new."; sheet.querySelector("[data-b-note]").focus(); return; }
      b.disabled = true; status.textContent = a === "publish" ? "Publishing…" : "Saving…";
      api.save(c, d, true).then(function () {
        if (a === "save") { st.dirty = false; b.disabled = false; status.textContent = ""; paint(); toast("Draft saved. " + (first(c.name) || "They") + " still sees the last published version."); return; }
        return api.publish(c, note).then(function (r) {
          st.version = r.version; st.published_at = r.published_at; st.changes = r.changes; st.dirty = false;
          sheet.querySelector("[data-b-note]").value = ""; b.disabled = false; status.textContent = "";
          paint(); refreshChart();
          toast("Published v" + r.version + ". " + (LIVE ? (r.emailed ? first(c.name) + " was emailed." : "Couldn’t email them; it’s in their Blueprint.") : "They’d get an email now (live site)."));
          document.dispatchEvent(new CustomEvent("lumevina:plan-changed", { detail: { email: c.email } }));
        });
      }).catch(function () { b.disabled = false; status.textContent = "Couldn’t save just now. Check the connection and try again."; });
    }
  }
  /* Enter in the goal box adds it */
  (function () {
    document.addEventListener("keydown", function (e) {
      if (!sheet || sheet.hidden || !e.target.classList || !e.target.classList.contains("bpe-goal-in") || e.key !== "Enter") return;
      e.preventDefault(); var v = e.target.value.trim(); if (!v) return;
      st.draft.goals.items.push(v); st.dirty = true; paint(); var inp = sheet.querySelector(".bpe-goal-in"); if (inp) inp.focus();
    });
  })();

  var open = function (client, plan) {
    if (!sheet) build();
    c = { email: String(client.email || "").toLowerCase(), name: client.name || "", plan: plan || (PLAN ? PLAN.get(client.email) : null) };
    st = { draft: null, mode: "edit", part: "night" };
    sheet.hidden = false; sheet.scrollTop = 0; document.documentElement.classList.add("ch-open");
    sheet.querySelector(".bpe-body").innerHTML = '<p class="ch-none">Loading…</p>';
    api.get(c).then(function (j) {
      var row = j.row || {};
      st.draft = BP.clean(row.draft || j.template || BP.template(c.plan, j.guides, first(c.name)));
      st.version = row.version || 0; st.published_at = row.published_at || ""; st.changes = row.changes || []; st.guides = j.guides || BP.GUIDES;
      st.part = st.draft.routine.night.length ? "night" : "morning";
      st.dirty = !row.draft;
      paint();
    }, function () { sheet.querySelector(".bpe-body").innerHTML = '<p class="ch-none">Couldn’t load the Blueprint just now.</p>'; });
  };
  var close = function () {
    if (!sheet) return;
    sheet.hidden = true;
    if (!document.querySelector(".ch:not([hidden])")) document.documentElement.classList.remove("ch-open");
  };

  /* ══ in the chart: the Blueprint status and the Message Evelyn thread ══ */
  var chart = null;
  var refreshChart = function () { if (chart) paintThread(); };
  var time = function (iso) { return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); };
  var paintThread = function () {
    var box = chart.box, cc = chart.c;
    var row = LIVE ? null : BP.store.row(cc.email);
    Promise.all([api.thread(cc.email), LIVE ? call({ action: "blueprint_get", email: cc.email, name: cc.name }).then(function (j) { return j.row; }, function () { return null; }) : Promise.resolve(row)]).then(function (r) {
      var msgs = r[0] || [], bp = r[1];
      box.hidden = false;
      var f = first(cc.name) || "them";
      box.innerHTML = '<div class="ch-sec-h"><h3>Messages</h3><span class="ch-lock">Private between you and ' + esc(f) + "</span></div>" +
        '<div class="bpc-status ch-card">' + (bp && bp.version ? '<span><b>Acne Blueprint</b> · published v' + bp.version + " · " + esc(BP.nice(bp.published_at)) + "</span>" : bp ? "<span><b>Acne Blueprint</b> · draft, not published yet</span>" : "<span><b>Acne Blueprint</b> · not enrolled</span>") +
          '<button type="button" class="ch-btn ghost sm" data-bpc="open">' + (bp ? "Open" : "Start one") + "</button></div>" +
        (msgs.length ? '<ol class="bpc-thread">' + msgs.map(function (m) {
          return '<li class="' + (m.from === "evelyn" ? "me" : "them") + '"><div class="bpc-b">' + (m.text ? "<p>" + esc(m.text).replace(/\n/g, "<br>") + "</p>" : "") +
            (m.photos && m.photos.length ? '<div class="bpc-ph">' + m.photos.map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener"><img src="' + esc(u) + '" alt="Photo from ' + esc(f) + '" loading="lazy"></a>'; }).join("") + "</div>" : "") +
            "</div><time>" + esc(time(m.at)) + (m.from === "evelyn" ? " · you" : "") + "</time>" +
            (m.waiting ? '<div class="bpc-reply"><p class="ch-k">Drafted reply · only you see this until you send</p><textarea rows="4" data-reply="' + esc(m.id) + '">' + esc(m.draft || "") + '</textarea><div class="bpc-act"><button type="button" class="ch-link" data-redraft="' + esc(m.id) + '">Suggest another</button><button type="button" class="ch-btn sm" data-send="' + esc(m.id) + '">Send reply</button></div></div>' : "") + "</li>";
        }).join("") + "</ol>" : '<p class="ch-none">No messages yet. ' + esc(f) + " can message you from their Blueprint, or you can write first.</p>") +
        '<div class="bpc-new"><textarea rows="2" data-start placeholder="Write to ' + esc(f) + ', e.g. a check-in: how is your skin doing with the new routine?"></textarea><button type="button" class="ch-btn sm" data-bpc="start">Send</button></div>';
      chart.msgs = msgs;
    });
  };
  document.addEventListener("lumevina:chart-opened", function (e) {
    var d = e.detail || {};
    chart = { box: d.box, c: { email: d.email, name: d.name }, plan: d.plan };
    if (!d.box) return;
    if (!d.box._wired) {
      d.box._wired = true;
      d.box.addEventListener("click", function (ev) {
        var b = ev.target.closest("button"); if (!b) return;
        var cc = chart.c, f = first(cc.name);
        if (b.getAttribute("data-bpc") === "open") return open(cc, chart.plan ? chart.plan() : null);
        var msgOf = function (id) { return (chart.msgs || []).filter(function (m) { return m.id === id; })[0]; };
        if (b.hasAttribute("data-send")) {
          var id = b.getAttribute("data-send"), ta = d.box.querySelector('[data-reply="' + id + '"]'), text = ta ? ta.value.trim() : "";
          if (!text) { if (ta) ta.focus(); return; }
          b.disabled = true; b.textContent = "Sending…";
          api.reply(cc, msgOf(id), text).then(function () { toast("Sent to " + (f || "them") + "."); paintThread(); }, function () { b.disabled = false; b.textContent = "Send reply"; toast("Couldn’t send just now."); });
          return;
        }
        if (b.hasAttribute("data-redraft")) {
          var rid = b.getAttribute("data-redraft"); b.textContent = "Drafting…";
          api.redraft(cc, msgOf(rid), chart.plan ? chart.plan() : null).then(function (t) { var ta2 = d.box.querySelector('[data-reply="' + rid + '"]'); if (ta2 && t) ta2.value = t; b.textContent = "Suggest another"; }, function () { b.textContent = "Suggest another"; toast("Couldn’t draft just now."); });
          return;
        }
        if (b.getAttribute("data-bpc") === "start") {
          var t = d.box.querySelector("[data-start]"), txt = t.value.trim(); if (!txt) { t.focus(); return; }
          b.disabled = true;
          api.start(cc, txt).then(function () { toast("Sent to " + (f || "them") + "."); paintThread(); }, function () { b.disabled = false; toast("Couldn’t send just now."); });
        }
      });
    }
    paintThread();
  });

  /* ══ Features → Blueprint guides ══ */
  var gcard = document.getElementById("bp-guides-card");
  if (gcard) {
    var lib = [], editing = null;
    var paintLib = function () {
      var host = gcard.querySelector(".bpg-list");
      host.innerHTML = lib.map(function (g) {
        if (editing === g.id) return '<li class="bpg-edit"><input data-gt value="' + esc(g.title) + '"><textarea data-gb rows="8">' + esc(g.body) + '</textarea><div class="bpc-act"><button type="button" class="ch-link" data-gcancel>Cancel</button><button type="button" class="ch-btn sm" data-gsave="' + esc(g.id) + '">Save guide</button></div></li>';
        return '<li><b>' + esc(g.title) + '</b><span>' + esc(g.body.slice(0, 110)) + '…</span><div class="bpc-act"><button type="button" class="ch-link" data-gedit="' + esc(g.id) + '">Edit</button><button type="button" class="ch-btn ghost sm" data-gshare="' + esc(g.id) + '">Share with clients</button></div></li>';
      }).join("");
    };
    var loadLib = function () {
      (LIVE ? call({ action: "blueprint_guides" }).then(function (j) { return j.guides; }) : Promise.resolve(BP.store.guides())).then(function (g) { lib = g || BP.GUIDES; paintLib(); }, function () { lib = BP.GUIDES; paintLib(); });
    };
    gcard.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-gedit")) { editing = b.getAttribute("data-gedit"); paintLib(); return; }
      if (b.hasAttribute("data-gcancel")) { editing = null; paintLib(); return; }
      if (b.hasAttribute("data-gnew")) { var ng = { id: "g-" + Date.now().toString(36), title: "New guide", body: "", sort: 200 }; lib.push(ng); editing = ng.id; paintLib(); return; }
      if (b.hasAttribute("data-gsave")) {
        var li = b.closest("li"), g = lib.filter(function (x) { return x.id === b.getAttribute("data-gsave"); })[0];
        g = { id: g.id, title: li.querySelector("[data-gt]").value.trim(), body: li.querySelector("[data-gb]").value.trim(), sort: g.sort };
        if (!g.title || !g.body) { toast("Give it a title and some words."); return; }
        api.saveGuide(g).then(function (l) { lib = l; editing = null; paintLib(); toast("Guide saved. It’s used for new Blueprints; share it to add it to existing ones."); });
        return;
      }
      if (b.hasAttribute("data-gshare")) {
        var gid = b.getAttribute("data-gshare"), gg = lib.filter(function (x) { return x.id === gid; })[0];
        api.list().then(function (clients) {
          var box = gcard.querySelector(".bpg-share");
          box.hidden = false;
          box.innerHTML = '<h3>Share “' + esc(gg.title) + '”</h3><p class="cr-sub">Adds just this guide to each person’s Blueprint, dated, and emails them.</p>' +
            (clients.length ? '<ul class="bpg-people">' + clients.map(function (cl) { return '<li><label><input type="checkbox" value="' + esc(cl.email) + '"> ' + esc(cl.name || cl.email) + "</label></li>"; }).join("") + "</ul>" : '<p class="ch-none">No one is enrolled yet. Start a Blueprint from a client’s chart first.</p>') +
            '<input data-gnote placeholder="What changed (optional), e.g. Added the makeup guide we talked about">' +
            '<div class="bpc-act"><button type="button" class="ch-link" data-gsharecancel>Cancel</button><button type="button" class="ch-btn sm" data-gsharego="' + esc(gid) + '">Share</button></div>';
        });
        return;
      }
      if (b.hasAttribute("data-gsharecancel")) { gcard.querySelector(".bpg-share").hidden = true; return; }
      if (b.hasAttribute("data-gsharego")) {
        var box2 = gcard.querySelector(".bpg-share"), emails = Array.prototype.map.call(box2.querySelectorAll("input[type=checkbox]:checked"), function (x) { return x.value; });
        if (!emails.length) { toast("Pick at least one client."); return; }
        var g2 = lib.filter(function (x) { return x.id === b.getAttribute("data-gsharego"); })[0];
        api.shareGuide(g2, emails, box2.querySelector("[data-gnote]").value.trim()).then(function (done) { box2.hidden = true; toast("Shared with " + done.length + (done.length === 1 ? " client." : " clients.")); });
      }
    });
    loadLib();
  }

  window.LumevinaBlueprintStudio = { open: open, close: close };
})();
