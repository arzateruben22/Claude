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
      BP.store.saveGuide({ id: g.id, title: g.title, body: g.body, sort: g.sort || 100, starter: !!g.starter });
      return Promise.resolve(BP.store.guides());
    },
    shareGuide: function (g, emails, note) {
      if (LIVE) return call({ action: "guide_share", id: g.id, emails: emails, note: note }).then(function (j) { return j.shared || []; });
      var done = [];
      emails.forEach(function (email) {
        var row = BP.store.row(email); if (!row) return;
        var add = function (b) { var x = BP.clean(b || {}), had = x.guides.filter(function (y) { return y.id === g.id; })[0]; if (had) had.on = true; else x.guides.push({ id: g.id, on: true }); return BP.clean(x); };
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

  /* ══ the editor: sections on the left, one at a time on the right, publish bar at the bottom ══ */
  var sheet = null, c = null, st = null;   /* st: { draft, version, changes, published_at, guides, mode, part, sec, editStep } */
  var ICON = {
    welcome: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
    routine: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    schedule: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M9 14h.01M12 14h.01M15 14h.01M9 17h.01M12 17h.01"/>',
    checkin: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="m9 15 2 2 4-4"/>',
    personal: '<path d="M4 20c0-3.3 3.6-6 8-6s8 2.7 8 6"/><circle cx="12" cy="8" r="4"/>',
    guides: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    pen: '<path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
    grip: '<circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="M15 6l-6 6 6 6"/>'
  };
  var ico = function (k, fill) { return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="' + (fill ? "currentColor" : "none") + '" stroke="' + (fill ? "none" : "currentColor") + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + "</svg>"; };
  var SECS = [["welcome", "Welcome & goals"], ["routine", "Routine"], ["schedule", "First two weeks"], ["checkin", "Next check-in"], ["personal", "Personal note"], ["guides", "Guides"]];
  var shownOf = function (k) {
    var d = st.draft;
    if (k === "welcome") return d.intro.on || d.goals.on;
    if (k === "guides") return d.guides.some(function (g) { return g.on; });
    return d[k] && d[k].on !== false;
  };
  var build = function () {
    sheet = document.createElement("div");
    sheet.className = "ch pe2 bpe"; sheet.hidden = true;
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "bpe-title");
    sheet.innerHTML = '<div class="ch-wrap pe2-wrap bpe-wrap">' +
      '<header class="bpe-top"><nav class="bpe-crumb" aria-label="Breadcrumb"><button type="button" data-b="close">Clients</button><span aria-hidden="true">/</span><span class="bpe-crumb-name"></span></nav>' +
        '<div class="bpe-title-row"><h2 id="bpe-title"></h2><span class="bpe-pill"></span></div><p class="bpe-status"></p>' +
        '<button type="button" class="bpe-prev" data-mode="preview"></button></header>' +
      '<div class="bpe-body"></div></div>' +
      '<div class="pe2-bar bpe-bar"><div class="bpe-bar-in">' +
        '<label class="bpe-note"><span class="bpe-note-l"></span><input type="text" data-b-note placeholder="What changed, in a line. They see it, dated, when you publish."></label>' +
        '<div class="bpe-bar-act"><button type="button" class="bpe-btn ghost" data-b="save">Save draft</button><button type="button" class="bpe-btn" data-b="publish">Publish blueprint</button></div>' +
        '<p class="pe2-status" role="status"></p></div></div>';
    document.body.appendChild(sheet);
    sheet.addEventListener("click", onClick);
    sheet.addEventListener("input", onInput);
    sheet.addEventListener("change", onInput);
    /* drag a routine step by its handle to reorder */
    var from = -1;
    sheet.addEventListener("dragstart", function (e) { var li = e.target.closest && e.target.closest(".bpe-step[draggable]"); if (!li) return; from = +li.getAttribute("data-i"); li.classList.add("is-drag"); try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(from)); } catch (x) { /* old browser */ } });
    sheet.addEventListener("dragover", function (e) { var li = e.target.closest && e.target.closest(".bpe-step[draggable]"); if (!li || from < 0) return; e.preventDefault(); sheet.querySelectorAll(".bpe-step.is-over").forEach(function (x) { x.classList.remove("is-over"); }); li.classList.add("is-over"); });
    sheet.addEventListener("drop", function (e) {
      var li = e.target.closest && e.target.closest(".bpe-step[draggable]"); if (!li || from < 0) return;
      e.preventDefault(); var to = +li.getAttribute("data-i"), L = st.draft.routine[st.part];
      if (to !== from) { L.splice(to, 0, L.splice(from, 1)[0]); st.dirty = true; st.editStep = -1; }
      from = -1; paint();
    });
    sheet.addEventListener("dragend", function () { from = -1; sheet.querySelectorAll(".is-drag,.is-over").forEach(function (x) { x.classList.remove("is-drag", "is-over"); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sheet && !sheet.hidden) close(); });
  };
  var vis = function (k, label) {
    var on = st.draft[k] && st.draft[k].on !== false;
    return '<label class="bpe-sw"><input type="checkbox" data-on="' + k + '"' + (on ? " checked" : "") + '><span></span><em>' + (label || (on ? "Visible to client" : "Hidden from client")) + "</em></label>";
  };
  var head = function (title, k) { return '<div class="bpe-ph"><h3>' + title + "</h3>" + (k ? vis(k) : "") + "</div>"; };
  var stepRow = function (s, i, n) {
    var p = prod(s.id), open = st.editStep === i;
    var row = '<li class="bpe-step' + (open ? " is-open" : "") + '" draggable="true" data-i="' + i + '">' +
      '<div class="bpe-step-row"><span class="bpe-grip" title="Drag to reorder">' + ico("grip", true) + '</span><span class="bpe-num">' + ("0" + (i + 1)).slice(-2) + "</span>" +
      (p && p.photo ? '<img src="' + esc(p.photo) + '" alt="" width="40" height="40">' : "") +
      '<span class="bpe-step-t"><b>' + esc(p ? p.name : s.name || "New step") + "</b>" + (s.how ? "<small>" + esc(s.how) + "</small>" : "") + "</span>" +
      '<button type="button" class="bpe-ic" data-edit-step="' + i + '" aria-expanded="' + open + '" aria-label="Edit step ' + (i + 1) + '">' + ico("pen") + "</button></div>";
    if (open) {
      /* Dec 11 2026: "Your own product" for anything not on her website, typed in */
      var own = !s.id && (!!s.name || !!s.own);
      var opts = '<option value="">Choose a product</option>' + cat().filter(function (x) { return !x.draft; }).map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === s.id ? " selected" : "") + ">" + esc(x.brand + " " + x.name) + "</option>"; }).join("") +
        '<option value="__own"' + (own ? " selected" : "") + ">Your own product (not on the website)…</option>";
      row += '<div class="bpe-step-edit"><label>Product<select data-step-id="' + i + '">' + opts + '</select></label>' +
        (own ? '<label>Product name<input data-step-own="' + i + '" maxlength="80" value="' + esc(s.name) + '" placeholder="Brand and product, e.g. CeraVe Hydrating Cleanser"></label>' : "") + '<label>How and how often<input data-step-how="' + i + '" value="' + esc(s.how) + '" placeholder="e.g. A pea-size amount, every night"></label>' +
        '<div class="bpe-step-act"><button type="button" class="bpe-mini" data-up="' + i + '"' + (i ? "" : " disabled") + '>Move up</button><button type="button" class="bpe-mini" data-down="' + i + '"' + (i < n - 1 ? "" : " disabled") + '>Move down</button>' +
        '<button type="button" class="bpe-mini danger" data-rm="' + i + '">Remove</button><button type="button" class="bpe-mini solid" data-edit-step="' + i + '">Done</button></div></div>';
    }
    return row + "</li>";
  };
  var panel = function () {
    var d = st.draft, lib = st.guides || [], k = st.sec;
    if (k === "welcome") return head("Welcome & goals") +
      '<div class="bpe-sub"><div class="bpe-sub-h"><h4>Welcome note</h4>' + vis("intro") + '</div><textarea data-f="intro.text" rows="4">' + esc(d.intro.text) + "</textarea></div>" +
      '<div class="bpe-sub"><div class="bpe-sub-h"><h4>What we’re working on</h4>' + vis("goals") + '</div><ol class="bpe-goals">' + d.goals.items.map(function (g, i) { return '<li><span>' + (i + 1) + "</span>" + esc(g) + '<button type="button" data-rmg="' + i + '" aria-label="Remove ' + esc(g) + '">×</button></li>'; }).join("") +
        '</ol><input class="bpe-goal-in" placeholder="Type a goal and press Enter"></div>';
    if (k === "routine") {
      var part = st.part || "night", R = d.routine[part];
      return head("Routine", "routine") +
        '<div class="bpe-seg" role="tablist">' + ["morning", "night", "weekly"].map(function (x) { return '<button type="button" role="tab" data-part="' + x + '" aria-selected="' + (x === part) + '">' + BP.ICON[x] + { morning: "Morning", night: "Night", weekly: "Weekly" }[x] + (d.routine[x].length ? " <span>" + d.routine[x].length + "</span>" : "") + "</button>"; }).join("") + "</div>" +
        (R.length ? '<ol class="bpe-steps">' + R.map(function (s, i) { return stepRow(s, i, R.length); }).join("") + "</ol>" : '<p class="bpe-empty">No ' + part + " steps yet.</p>") +
        '<div class="bpe-acts"><button type="button" class="bpe-out" data-b="addstep">' + ico("plus") + 'Add a step</button><button type="button" class="bpe-out" data-b="fromplan">' + ico("routine") + "Import current skin plan</button></div>";
    }
    if (k === "schedule") return head("First two weeks", "schedule") +
      '<div class="bpe-row"><label>Title<input data-f="schedule.title" value="' + esc(d.schedule.title) + '"></label><label>Day 1 is<input type="date" data-f="schedule.start" value="' + esc(d.schedule.start) + '"></label></div>' +
      '<ol class="bpe-days">' + d.schedule.rows.map(function (r, i) { return '<li><label>From day<input type="number" min="1" data-sch="' + i + '" data-k="from" value="' + r.from + '"></label><label>To day<input type="number" min="0" data-sch="' + i + '" data-k="to" value="' + (r.to || "") + '" placeholder="on"></label><label class="bpe-what">What to do<input data-sch="' + i + '" data-k="what" value="' + esc(r.what) + '"></label><button type="button" class="bpe-x" data-rmsch="' + i + '" aria-label="Remove row">×</button></li>'; }).join("") + "</ol>" +
      '<div class="bpe-acts"><button type="button" class="bpe-out" data-b="addsch">' + ico("plus") + 'Add a row</button><button type="button" class="bpe-out" data-b="defsch">' + ico("schedule") + "Use the standard Acne Med schedule</button></div>";
    if (k === "checkin") return head("Next check-in", "checkin") +
      '<div class="bpe-row"><label>Date<input type="date" data-f="checkin.date" value="' + esc(d.checkin.date) + '"></label></div>' +
      '<label class="bpe-lab">A note for that visit<input data-f="checkin.note" value="' + esc(d.checkin.note) + '" placeholder="e.g. Bring your products; we’ll check the dryness"></label>';
    if (k === "personal") return head("Personal note", "personal") +
      '<p class="bpe-help">Anything just for them, in your words. It shows as “Just for you”, signed by you.</p><textarea data-f="personal.text" rows="6" placeholder="e.g. Around the corners of your mouth, use the Acne Med every other night for now…">' + esc(d.personal.text) + "</textarea>";
    /* every guide in her library, each with its own switch for this client; the library is the one version */
    var f = first(c.name) || "them", refOf = function (id) { return d.guides.filter(function (x) { return x.id === id; })[0] || null; };
    var shown = lib.filter(function (g) { var r = refOf(g.id); return r && r.on; }).length;
    return head("Guides") + '<p class="bpe-help">' + shown + " of " + lib.length + " showing in " + esc(f) + "’s Blueprint. The wording comes from your library (Features → Blueprint guides), so one edit there updates everyone who has it. Add a note, or your own wording, just for " + esc(f) + ".</p>" +
      '<ul class="bpe-glist">' + lib.map(function (g) {
        var r = refOf(g.id) || {}, on = !!r.on, open = st.openGuide === g.id;
        var tags = (g.starter ? '<em class="bpe-gtag">Starting guide</em>' : "") + (r.custom ? '<em class="bpe-gtag is-custom">Your wording for ' + esc(f) + "</em>" : "") + (r.note ? '<em class="bpe-gtag is-note">Note</em>' : "");
        var body = "";
        if (open) {
          body = '<div class="bpe-gbody">' +
            '<label class="bpe-lab">A note just for ' + esc(f) + ' (shows at the top of this guide)<textarea data-gnote="' + esc(g.id) + '" rows="2" placeholder="e.g. Your foundation has isopropyl myristate in it; let’s find you a swap.">' + esc(r.note || "") + "</textarea></label>" +
            (r.custom
              ? '<label class="bpe-lab">Title for ' + esc(f) + '<input data-gt="' + esc(g.id) + '" value="' + esc(r.title || g.title) + '"></label><label class="bpe-lab">Wording for ' + esc(f) + '<textarea data-gb="' + esc(g.id) + '" rows="10">' + esc(r.body || g.body) + '</textarea></label>' +
                '<button type="button" class="bpe-mini" data-greset="' + esc(g.id) + '">Use the library version again</button>'
              : '<div class="bpe-gprev">' + BP.para(g.body, g.id) + '</div><button type="button" class="bpe-mini" data-gcustom="' + esc(g.id) + '">Change the wording just for ' + esc(f) + "</button>") +
            "</div>";
        }
        return '<li class="bpe-gi' + (on ? " is-on" : "") + (open ? " is-open" : "") + '"><div class="bpe-grow">' +
          '<button type="button" class="bpe-gname" data-gopen="' + esc(g.id) + '" aria-expanded="' + open + '"><b>' + esc(g.title) + "</b>" + (tags ? '<span class="bpe-gtags">' + tags + "</span>" : "") + "</button>" +
          '<label class="bpe-sw sm"><input type="checkbox" data-gon="' + esc(g.id) + '"' + (on ? " checked" : "") + ' aria-label="Show ' + esc(g.title) + " in " + esc(f) + '’s Blueprint"><span></span><em>' + (on ? "Shown" : "Off") + "</em></label></div>" + body + "</li>";
      }).join("") + "</ul>";
  };
  var paintEdit = function () {
    return '<div class="bpe-layout"><nav class="bpe-nav" aria-label="Blueprint sections"><p class="bpe-nav-h">Blueprint sections</p><ul>' +
      SECS.map(function (x) { var on = shownOf(x[0]); return '<li><button type="button" data-sec="' + x[0] + '"' + (st.sec === x[0] ? ' aria-current="true"' : "") + ">" + ico(x[0]) + "<span>" + x[1] + "</span>" + (on ? "" : '<em class="bpe-off">Hidden</em>') + "</button></li>"; }).join("") +
      '</ul></nav><section class="bpe-panel">' + panel() + "</section></div>";
  };
  var paint = function () {
    var f = first(c.name) || "Client", y = window.scrollY;
    var nm = c.name || c.email;
    sheet.querySelector("#bpe-title").textContent = nm + (/s$/i.test(nm) ? "’" : "’s") + " Acne Blueprint";
    sheet.querySelector(".bpe-crumb-name").textContent = nm;
    var pill = sheet.querySelector(".bpe-pill");
    pill.textContent = !st.version ? "Draft" : st.dirty ? "Edited · v" + st.version + " live" : "Published · v" + st.version;
    pill.className = "bpe-pill" + (st.version && !st.dirty ? " is-live" : "");
    sheet.querySelector(".bpe-status").textContent = st.version ? "Last published " + BP.nice(st.published_at) + (st.dirty ? ". " + f + " still sees that version until you publish." : ".") : f + " sees nothing until you publish.";
    sheet.querySelector(".bpe-note-l").textContent = "Change note for " + f;
    var pv = sheet.querySelector(".bpe-prev");
    pv.setAttribute("data-mode", st.mode === "preview" ? "edit" : "preview");
    pv.innerHTML = st.mode === "preview" ? ico("back") + "Back to editing" : ico("eye") + "Preview as client";
    var body = sheet.querySelector(".bpe-body");
    body.innerHTML = st.mode === "preview"
      ? '<div class="bpe-phone"><div class="bpe-phone-in">' + BP.render(st.draft, { library: st.guides, first: f, version: st.version + 1, published_at: new Date().toISOString(), changes: [{ at: BP.iso(), text: sheet.querySelector("[data-b-note]").value || "(your change note)" }].concat(st.changes || []), preview: true }) + "</div></div>"
      : paintEdit();
  };

  /* this client's entry for a library guide (made when she first touches it; off until she switches it on) */
  var ref = function (id) {
    var d = st.draft, r = d.guides.filter(function (x) { return x.id === id; })[0];
    if (!r) { r = { id: id, on: false, note: "", custom: false, title: "", body: "" }; d.guides.push(r); }
    return r;
  };
  var libOf = function (id) { return (st.guides || []).filter(function (g) { return g.id === id; })[0] || {}; };
  var setPath = function (path, v) { var a = path.split("."); st.draft[a[0]][a[1]] = v; };
  function onInput(e) {
    var t = e.target, d = st.draft;
    if (t.hasAttribute("data-f")) setPath(t.getAttribute("data-f"), t.value);
    else if (t.hasAttribute("data-on")) { d[t.getAttribute("data-on")].on = t.checked; if (e.type === "change") paint(); }
    else if (t.hasAttribute("data-step-how")) d.routine[st.part][+t.getAttribute("data-step-how")].how = t.value;
    else if (t.hasAttribute("data-step-id") && e.type === "change") {
      var si = +t.getAttribute("data-step-id"), s = d.routine[st.part][si], p = prod(t.value);
      if (p) { s.id = p.id; s.name = p.name; delete s.own; }
      else if (t.value === "__own") { if (s.id) s.name = ""; s.id = ""; s.own = true; }
      paint();
      if (t.value === "__own") { var oi = document.querySelector('[data-step-own="' + si + '"]'); if (oi) oi.focus(); }
    }
    else if (t.hasAttribute("data-step-own")) { var so = d.routine[st.part][+t.getAttribute("data-step-own")]; so.id = ""; so.name = t.value.slice(0, 80); }
    else if (t.hasAttribute("data-sch")) { var r = d.schedule.rows[+t.getAttribute("data-sch")], k = t.getAttribute("data-k"); r[k] = k === "what" ? t.value : Math.max(0, parseInt(t.value, 10) || 0); }
    else if (t.hasAttribute("data-gon")) { if (e.type !== "change") return; ref(t.getAttribute("data-gon")).on = t.checked; st.dirty = true; paint(); return; }
    else if (t.hasAttribute("data-gnote")) ref(t.getAttribute("data-gnote")).note = t.value;
    else if (t.hasAttribute("data-gt")) ref(t.getAttribute("data-gt")).title = t.value;
    else if (t.hasAttribute("data-gb")) ref(t.getAttribute("data-gb")).body = t.value;
    else return;
    st.dirty = true;
  }
  function onClick(e) {
    var b = e.target.closest("button"); if (!b) return;
    var d = st.draft, a = b.getAttribute("data-b"), mode = b.getAttribute("data-mode");
    if (a === "close") return close();
    if (mode) { st.mode = mode; paint(); sheet.scrollTop = 0; return; }
    if (b.hasAttribute("data-sec")) { st.sec = b.getAttribute("data-sec"); st.editStep = -1; paint(); var pn = sheet.querySelector(".bpe-panel"); if (pn && window.innerWidth < 900) pn.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    if (b.hasAttribute("data-edit-step")) { var ei = +b.getAttribute("data-edit-step"); st.editStep = st.editStep === ei ? -1 : ei; paint(); return; }
    if (b.hasAttribute("data-part")) { st.part = b.getAttribute("data-part"); st.editStep = -1; paint(); return; }
    if (b.hasAttribute("data-rmg")) { d.goals.items.splice(+b.getAttribute("data-rmg"), 1); st.dirty = true; paint(); return; }
    if (b.hasAttribute("data-up") || b.hasAttribute("data-down")) {
      var L = d.routine[st.part], from = +(b.getAttribute("data-up") || b.getAttribute("data-down")), to = b.hasAttribute("data-up") ? from - 1 : from + 1;
      if (to >= 0 && to < L.length) { L.splice(to, 0, L.splice(from, 1)[0]); st.dirty = true; st.editStep = to; paint(); } return;
    }
    if (b.hasAttribute("data-rm")) { d.routine[st.part].splice(+b.getAttribute("data-rm"), 1); st.dirty = true; st.editStep = -1; paint(); return; }
    if (b.hasAttribute("data-rmsch")) { d.schedule.rows.splice(+b.getAttribute("data-rmsch"), 1); st.dirty = true; paint(); return; }
    if (b.hasAttribute("data-gopen")) { var go = b.getAttribute("data-gopen"); st.openGuide = st.openGuide === go ? null : go; paint(); return; }
    if (b.hasAttribute("data-gcustom")) { var gc = b.getAttribute("data-gcustom"), L = libOf(gc), R = ref(gc); R.custom = true; R.title = R.title || L.title; R.body = R.body || L.body; st.dirty = true; paint(); return; }
    if (b.hasAttribute("data-greset")) { var R2 = ref(b.getAttribute("data-greset")); R2.custom = false; R2.title = ""; R2.body = ""; st.dirty = true; paint(); return; }
    if (a === "addstep") { d.routine[st.part].push({ id: "", name: "", how: "" }); st.editStep = d.routine[st.part].length - 1; paint(); return; }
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
      if (a === "publish" && st.version && !note) { status.textContent = "Add a change note, so they know what’s new."; sheet.querySelector("[data-b-note]").focus(); return; }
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
    st = { draft: null, mode: "edit", part: "night", sec: "routine", editStep: -1 };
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
        return '<li><div class="bpg-top"><b>' + esc(g.title) + '</b><label class="bpe-sw sm bpg-st"><input type="checkbox" data-gstarter="' + esc(g.id) + '"' + (g.starter ? " checked" : "") + '><span></span><em>Starting guide</em></label></div><span>' + esc(g.body.replace(/\s+/g, " ").slice(0, 110)) + '…</span><div class="bpc-act"><button type="button" class="ch-link" data-gedit="' + esc(g.id) + '">Edit</button><button type="button" class="ch-btn ghost sm" data-gshare="' + esc(g.id) + '">Share with clients</button></div></li>';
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
        g = { id: g.id, title: li.querySelector("[data-gt]").value.trim(), body: li.querySelector("[data-gb]").value.trim(), sort: g.sort, starter: !!g.starter };
        if (!g.title || !g.body) { toast("Give it a title and some words."); return; }
        api.saveGuide(g).then(function (l) { lib = l; editing = null; paintLib(); toast("Guide saved. It’s used for new Blueprints; share it to add it to existing ones."); });
        return;
      }
      if (b.hasAttribute("data-gshare")) {
        var gid = b.getAttribute("data-gshare"), gg = lib.filter(function (x) { return x.id === gid; })[0];
        api.list().then(function (clients) {
          var box = gcard.querySelector(".bpg-share");
          box.hidden = false;
          box.innerHTML = '<h3>Share “' + esc(gg.title) + '”</h3><p class="cr-sub">Switches just this guide on in each person’s Blueprint, publishes it with a dated note, and emails them.</p>' +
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
    /* Starting guide: switched on in every new Blueprint (each client's own switches still decide) */
    gcard.addEventListener("change", function (e) {
      var id = e.target.getAttribute && e.target.getAttribute("data-gstarter"); if (!id) return;
      var g = lib.filter(function (x) { return x.id === id; })[0]; if (!g) return;
      var on = e.target.checked;
      api.saveGuide({ id: g.id, title: g.title, body: g.body, sort: g.sort, starter: on }).then(function (l) { lib = l; paintLib(); toast(on ? "“" + g.title + "” is now a starting guide for new Blueprints." : "“" + g.title + "” is no longer a starting guide."); },
        function () { e.target.checked = !on; toast("Couldn’t save just now."); });
    });
    loadLib();
  }

  window.LumevinaBlueprintStudio = { open: open, close: close };
})();
