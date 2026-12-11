/* Lumevina Studio — the skin plan editor (Dec 7 2026)
 *
 * One calm full screen instead of a long form. Five parts, a tap apart (a side list on a computer, tabs on a phone):
 *   Skin        skin type and what we're working on: tap to choose
 *   Plan        their goal, the numbered goals, the skin map by zone, the treatment plan, where they are now, next step
 *   Routine     Morning · Night · Weekly; each step a product found by name (with its photo) and how to use it;
 *               quick phrases ("Every other night", "2–3 drops") fill in the how; ↑ ↓ to reorder
 *   Care        care tips and aftercare (suggested ones a tap away), avoid for now, a note from Evelyn
 *   Visit notes dated notes they see in their plan
 * The save bar stays on screen with the dated "what changed" line it will add, worked out from her edits (she can edit it).
 * Saves through js/skin-plans.js (live: functions/client-plans), exactly like the old form did. */
(function () {
  "use strict";
  var PLAN = window.LumevinaPlans;
  if (!PLAN) return;
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var today = function () { var d = new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
  var nice = function (d) { return d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""; };
  var shelf = function () { return PLAN.shelf ? PLAN.shelf() : []; };
  var prod = function (id) { var l = shelf(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; };
  var copy = function (o) { return JSON.parse(JSON.stringify(o)); };

  var CONCERNS = ["Breakouts and acne", "Hormonal breakouts", "Blackheads and congestion", "Dark spots and post-acne marks", "Melasma and sun spots",
    "Redness and sensitivity", "Dryness and dehydration", "Oily skin and large pores", "Fine lines and firmness", "Texture", "Under-eyes", "Back and body breakouts", "Ingrown hairs"];
  var ZONES = ["Forehead", "T-zone", "Nose", "Cheek (client left)", "Cheek (client right)", "Cheeks", "Around the mouth", "Chin", "Jawline", "Under-eyes", "Neck", "Chest", "Back"];
  var EVERY = ["every 2 weeks", "every 4 weeks", "every 4–6 weeks", "every 6–8 weeks", "monthly", "series of 4, every 4 weeks", "as needed"];
  var HOW = { morning: ["Every morning", "Pea-sized amount", "2–3 drops", "On damp skin", "Reapply at lunch if outside"],
    night: ["Every night", "Every other night", "2–3 nights a week to start", "2–3 drops", "A thin layer", "After the serum dries"],
    weekly: ["Once a week", "Twice a week", "10–15 minutes, then rinse", "Skip the night before a treatment"] };
  var TIPS = ["Wear SPF every morning, even indoors; reapply every 2 hours in the sun.", "Don’t pick or squeeze: it deepens the marks we’re fading.",
    "Introduce one new product at a time.", "Lukewarm water only: hot water strips your barrier.", "Change your pillowcase twice a week.",
    "Stop exfoliating acids and retinol 4 days before your next peel.", "After ProCell: no makeup for 24 hours, and no retinol, acids or scrubs for 5 days.",
    "Anything stings or burns? Message me before you push through."];
  var SERVICES = function () { var B = window.LumevinaBooking; return B && B.list ? B.list().map(function (s) { return s.name; }) : []; };

  var sheet = null, c = null, orig = null, p = null, part = "morning", onSaved = null;

  /* "Night: added X; Acne Med: every other night" from what she changed */
  var changeText = function (a, b) {
    var out = [], L = { morning: "Morning", night: "Night", weekly: "Weekly" };
    ["morning", "night", "weekly"].forEach(function (k) {
      var was = a[k] || [], now = b[k] || [], bits = [];
      now.forEach(function (s) {
        if (!s.name) return;
        var o = was.filter(function (x) { return x.name === s.name; })[0];
        if (!o) bits.push("added " + s.name + (s.how ? " (" + s.how + ")" : ""));
        else if ((o.how || "") !== (s.how || "")) bits.push(s.name + ": " + (s.how || "see your plan"));
      });
      was.forEach(function (o) { if (!now.some(function (x) { return x.name === o.name; })) bits.push("paused " + o.name); });
      if (bits.length) out.push(L[k] + ": " + bits.join("; "));
    });
    if ((a.avoid || "") !== (b.avoid || "") && b.avoid) out.push("Avoid for now: " + b.avoid);
    if ((a.care || []).join("|") !== (b.care || []).join("|")) out.push("Updated your care tips");
    if ((a.treatments || []).map(function (t) { return t.name + t.every; }).join("|") !== (b.treatments || []).map(function (t) { return t.name + t.every; }).join("|")) out.push("Updated your treatment plan");
    return out.join(". ") + (out.length ? "." : "");
  };

  var build = function () {
    sheet = document.createElement("div");
    sheet.className = "ch pe2"; sheet.hidden = true;
    sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-labelledby", "pe2-title");
    sheet.innerHTML =
      '<div class="ch-wrap pe2-wrap">' +
        '<header class="ch-head"><button type="button" class="ch-back" data-pe="close">‹ Back</button>' +
          '<div class="ch-id"><h2 id="pe2-title"></h2><p class="ch-sub pe2-sub"></p></div><div></div></header>' +
        '<div class="pe2-grid">' +
          '<nav class="pe2-nav" aria-label="Plan sections"><a href="#pe2-skin">Skin</a><a href="#pe2-plan">Plan</a><a href="#pe2-routine">Routine</a><a href="#pe2-care">Care</a><a href="#pe2-notes">Visit notes</a></nav>' +
          '<div class="pe2-body"></div>' +
        "</div>" +
      "</div>" +
      '<div class="pe2-bar"><div class="pe2-bar-in">' +
        '<label class="pe2-chg"><span class="ch-tick"><input type="checkbox" data-chg checked><span></span></span><span class="pe2-chg-t"><b>Add a dated note to their plan</b><input type="text" data-chgtext placeholder="What changed, in a line they’ll read"></span></label>' +
        '<div class="pe2-bar-act"><button type="button" class="ch-link" data-pe="close">Cancel</button><button type="button" class="ch-btn" data-pe="save">Save plan</button></div>' +
        '<p class="pe2-status" role="status"></p>' +
      "</div></div>";
    document.body.appendChild(sheet);
    sheet.addEventListener("click", onClick);
    sheet.addEventListener("input", onInput);
    sheet.addEventListener("keydown", onKey);
    sheet.querySelector(".pe2-nav").addEventListener("click", function (e) {
      var a = e.target.closest("a"); if (!a) return;
      e.preventDefault(); var t = sheet.querySelector(a.getAttribute("href")); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sheet && !sheet.hidden) { if (sheet.querySelector(".pe2-pick.on")) closePick(); else close(); } });
  };

  /* ── painting ── */
  var chip = function (key, val, on) { return '<button type="button" class="pe2-chip" data-chip="' + key + '" data-val="' + esc(val) + '" aria-pressed="' + !!on + '">' + esc(val) + "</button>"; };
  var stepRow = function (s, i, n) {
    var pr = prod(s.id);
    return '<li class="pe2-step' + (s.how ? "" : " no-how") + '" data-i="' + i + '"><span class="pe2-num">' + (i + 1) + "</span>" +
      '<button type="button" class="pe2-prod" data-pick="' + i + '">' + (pr && pr.photo ? '<img src="' + esc(pr.photo) + '" alt="" width="48" height="48">' : '<span class="ch-noimg"></span>') +
        '<span>' + (s.name ? "<b>" + esc(pr ? pr.name : s.name) + "</b><small>" + esc(pr ? pr.brand + " · " + pr.cat : "Your own product (not on the website)") + "</small>" : '<b class="pe2-ph">Choose a product</b><small>Search the shelf, or add your own</small>') + "</span></button>" +
      '<div class="pe2-how"><input type="text" data-how="' + i + '" value="' + esc(s.how) + '" placeholder="How to use it" aria-label="How to use it">' +
        '<div class="pe2-quick">' + HOW[part].map(function (h) { return '<button type="button" data-q="' + i + '" data-v="' + esc(h) + '">' + esc(h) + "</button>"; }).join("") + "</div></div>" +
      '<div class="pe2-move"><button type="button" data-up="' + i + '" aria-label="Move up"' + (i ? "" : " disabled") + '>↑</button><button type="button" data-down="' + i + '" aria-label="Move down"' + (i < n - 1 ? "" : " disabled") + '>↓</button><button type="button" data-rm="' + i + '" aria-label="Remove step">×</button></div></li>';
  };
  var paintRoutine = function () {
    var box = sheet.querySelector(".pe2-rt");
    var list = p[part];
    var L = { morning: "Morning", night: "Night", weekly: "Weekly" };
    box.innerHTML = '<div class="pe2-seg" role="tablist">' + ["morning", "night", "weekly"].map(function (k) {
      return '<button type="button" role="tab" data-part="' + k + '" aria-selected="' + (k === part) + '">' + L[k] + ' <span>' + p[k].length + "</span></button>"; }).join("") + "</div>" +
      (list.length ? '<ol class="pe2-steps">' + list.map(function (s, i) { return stepRow(s, i, list.length); }).join("") + "</ol>" : '<p class="pe2-empty">No ' + L[part].toLowerCase() + " steps yet.</p>") +
      '<button type="button" class="pe2-add" data-addstep>+ Add a step</button>';
  };
  var listRows = function (key) {
    if (key === "skinMap") return p.skinMap.map(function (z, i) {
      return '<li><input list="pe2-zones" data-l="skinMap" data-i="' + i + '" data-k="zone" value="' + esc(z.zone) + '" placeholder="Zone" aria-label="Zone">' +
        '<input data-l="skinMap" data-i="' + i + '" data-k="note" value="' + esc(z.note) + '" placeholder="What you see" aria-label="What you see"><button type="button" data-rml="skinMap" data-i="' + i + '" aria-label="Remove">×</button></li>'; }).join("");
    if (key === "treatments") return p.treatments.map(function (t, i) {
      return '<li><input list="pe2-svcs" data-l="treatments" data-i="' + i + '" data-k="name" value="' + esc(t.name) + '" placeholder="Treatment" aria-label="Treatment">' +
        '<input list="pe2-every" data-l="treatments" data-i="' + i + '" data-k="every" value="' + esc(t.every) + '" placeholder="How often" aria-label="How often"><button type="button" data-rml="treatments" data-i="' + i + '" aria-label="Remove">×</button></li>'; }).join("");
    if (key === "care") return p.care.map(function (t, i) {
      return '<li class="one"><input data-l="care" data-i="' + i + '" value="' + esc(t) + '" aria-label="Care tip"><button type="button" data-rml="care" data-i="' + i + '" aria-label="Remove">×</button></li>'; }).join("");
    if (key === "log") return p.log.map(function (e, i) {
      return '<li class="log"><input type="date" data-l="log" data-i="' + i + '" data-k="at" value="' + esc(e.at) + '" aria-label="Date"><input data-l="log" data-i="' + i + '" data-k="text" value="' + esc(e.text) + '" aria-label="Note"><button type="button" data-rml="log" data-i="' + i + '" aria-label="Remove">×</button></li>'; }).join("");
    return "";
  };
  var paintList = function (key) { var ul = sheet.querySelector('[data-list="' + key + '"]'); if (ul) ul.innerHTML = listRows(key); };
  var paintGoals = function () {
    sheet.querySelector(".pe2-goals").innerHTML = p.goals.map(function (g, i) {
      return '<li><span>' + (i + 1) + ".</span> " + esc(g) + '<button type="button" data-rmg="' + i + '" aria-label="Remove ' + esc(g) + '">×</button></li>'; }).join("");
  };
  var paint = function () {
    var first = (c.name || "").split(" ")[0] || "them";
    sheet.querySelector("#pe2-title").textContent = (c.name || c.email) + (/s$/i.test(c.name || "") ? "’" : "’s") + " skin plan";
    sheet.querySelector(".pe2-sub").textContent = orig.updatedAt ? "Last updated " + nice(orig.updatedAt) : "New plan";
    sheet.querySelector(".pe2-body").innerHTML =
      '<datalist id="pe2-zones">' + ZONES.map(function (z) { return '<option value="' + esc(z) + '">'; }).join("") + "</datalist>" +
      '<datalist id="pe2-svcs">' + SERVICES().map(function (z) { return '<option value="' + esc(z) + '">'; }).join("") + "</datalist>" +
      '<datalist id="pe2-every">' + EVERY.map(function (z) { return '<option value="' + esc(z) + '">'; }).join("") + "</datalist>" +
      '<section class="ch-card pe2-sec" id="pe2-skin"><h3>Skin</h3>' +
        '<div class="pe2-f"><span class="pe2-l">Skin type</span><div class="pe2-chips">' + PLAN.SKIN_TYPES.map(function (t) { return chip("skinType", t, p.skinType === t); }).join("") + "</div></div>" +
        '<div class="pe2-f"><span class="pe2-l">Working on</span><div class="pe2-chips">' + CONCERNS.map(function (t) { return chip("concerns", t, p.concerns.indexOf(t) !== -1); }).join("") + "</div></div></section>" +
      '<section class="ch-card pe2-sec" id="pe2-plan"><h3>Plan</h3>' +
        '<label class="pe2-f"><span class="pe2-l">Their goal</span><input data-v="goal" value="' + esc(p.goal) + '" placeholder="In their words, or yours"></label>' +
        '<div class="pe2-f"><span class="pe2-l">What we’re working on <small>shown numbered, in this order</small></span><ol class="pe2-goals"></ol>' +
          '<input class="pe2-goal-in" placeholder="Type a goal and press Enter, e.g. Even skin tone" aria-label="Add a goal"></div>' +
        '<div class="pe2-f"><span class="pe2-l">Skin map</span><ul class="pe2-rows" data-list="skinMap"></ul><button type="button" class="pe2-add" data-addl="skinMap">+ Add a zone</button></div>' +
        '<div class="pe2-f"><span class="pe2-l">Treatment plan</span><ul class="pe2-rows" data-list="treatments"></ul><button type="button" class="pe2-add" data-addl="treatments">+ Add a treatment</button></div>' +
        '<label class="pe2-f"><span class="pe2-l">Where they are now</span><textarea data-v="phase" rows="2" placeholder="Where they are in the plan, in a sentence">' + esc(p.phase) + "</textarea></label>" +
        '<label class="pe2-f"><span class="pe2-l">Next step</span><input data-v="next" value="' + esc(p.next) + '" placeholder="What comes next, and when"></label></section>' +
      '<section class="ch-card pe2-sec" id="pe2-routine"><h3>Routine</h3><div class="pe2-rt"></div></section>' +
      '<section class="ch-card pe2-sec" id="pe2-care"><h3>Care</h3>' +
        '<div class="pe2-f"><span class="pe2-l">Care tips and aftercare</span><ul class="pe2-rows" data-list="care"></ul>' +
          '<div class="pe2-sugg"><span>Add:</span>' + TIPS.map(function (t, i) { return '<button type="button" data-tip="' + i + '">' + esc(t.split(/[:;.]/)[0]) + "</button>"; }).join("") + '<button type="button" data-addl="care">Write my own</button></div></div>' +
        '<label class="pe2-f"><span class="pe2-l">Avoid for now</span><textarea data-v="avoid" rows="2" placeholder="Products, habits or treatments to hold off on">' + esc(p.avoid) + "</textarea></label>" +
        '<label class="pe2-f"><span class="pe2-l">A note to ' + esc(first) + ' <small>signed “Warmly, Evelyn”</small></span><textarea data-v="note" rows="3" placeholder="A few words in your voice">' + esc(p.note) + "</textarea></label></section>" +
      '<section class="ch-card pe2-sec" id="pe2-notes"><h3>Visit notes <small>they see these</small></h3><ul class="pe2-rows" data-list="log"></ul><button type="button" class="pe2-add" data-addl="log">+ Add a visit note</button></section>';
    paintGoals(); paintRoutine(); ["skinMap", "treatments", "care", "log"].forEach(paintList);
    refreshChange();
  };
  var autoChg = "";
  var refreshChange = function () {
    var t = sheet.querySelector("[data-chgtext]"), next = changeText(orig, p);
    if (!t.value || t.value === autoChg) t.value = next;
    autoChg = next;
  };

  /* ── the product finder ── */
  var pickFor = -1;
  var openPick = function (i, anchor) {
    pickFor = i;
    var box = sheet.querySelector(".pe2-pick");
    if (!box) { box = document.createElement("div"); box.className = "pe2-pick"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Choose a product"); sheet.appendChild(box); }
    box.innerHTML = '<div class="pe2-pick-in"><div class="pe2-pick-h"><input type="search" placeholder="Search products, brands or types" aria-label="Search products"><button type="button" data-pe="pickclose" aria-label="Close">×</button></div><ul class="pe2-pick-l" role="listbox"></ul>' +
      /* Dec 11 2026: any product, not just what's on her website: always here, not only after a search */
      '<div class="pe2-own-box"><label for="pe2-own-in"><b>Not on your website?</b> Add your own product</label><div class="pe2-own-row">' +
      '<input id="pe2-own-in" type="text" maxlength="80" autocomplete="off" placeholder="Brand and product, e.g. CeraVe Hydrating Cleanser"><button type="button" class="pe2-own" data-own>Use it</button></div></div></div>';
    box.classList.add("on");
    var input = box.querySelector("input");
    var draw = function () {
      var q = input.value.trim().toLowerCase();
      var list = shelf().filter(function (x) { return !q || (x.brand + " " + x.name + " " + x.cat).toLowerCase().indexOf(q) !== -1; }).slice(0, 60);
      var groups = {}, order = [];
      list.forEach(function (x) { if (!groups[x.cat]) { groups[x.cat] = []; order.push(x.cat); } groups[x.cat].push(x); });
      box.querySelector(".pe2-pick-l").innerHTML = order.map(function (g) {
        return '<li class="pe2-pg">' + esc(g) + "</li>" + groups[g].map(function (x) {
          return '<li><button type="button" role="option" data-use="' + esc(x.id) + '">' + (x.photo ? '<img src="' + esc(x.photo) + '" alt="" width="44" height="44" loading="lazy">' : '<span class="ch-noimg"></span>') +
            "<span><b>" + esc(x.name) + "</b><small>" + esc(x.brand) + "</small></span></button></li>"; }).join("");
      }).join("") || '<li class="pe2-pg">No match on the shelf</li>';
      var ownIn = box.querySelector("#pe2-own-in"); if (!ownIn.dataset.typed) ownIn.value = input.value.trim();
    };
    input.addEventListener("input", draw);
    var ownIn = box.querySelector("#pe2-own-in");
    ownIn.addEventListener("input", function () { ownIn.dataset.typed = ownIn.value ? "1" : ""; });
    ownIn.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); box.querySelector("[data-own]").click(); } });
    var cur = p[part][i]; if (cur && cur.name && !cur.id) { ownIn.value = cur.name; ownIn.dataset.typed = "1"; }
    draw(); setTimeout(function () { input.focus(); }, 30);
  };
  var closePick = function () { var b = sheet.querySelector(".pe2-pick"); if (b) b.classList.remove("on"); pickFor = -1; };

  /* ── events ── */
  var read = function (el) {
    var l = el.getAttribute("data-l"), i = +el.getAttribute("data-i"), k = el.getAttribute("data-k");
    if (l === "care") p.care[i] = el.value; else if (l && p[l] && p[l][i]) p[l][i][k] = el.value;
  };
  function onInput(e) {
    var t = e.target;
    if (t.hasAttribute("data-v")) p[t.getAttribute("data-v")] = t.value;
    else if (t.hasAttribute("data-how")) p[part][+t.getAttribute("data-how")].how = t.value;
    else if (t.hasAttribute("data-l")) read(t);
    else return;
    refreshChange();
  }
  function onKey(e) {
    if (e.target.classList.contains("pe2-goal-in") && e.key === "Enter") {
      e.preventDefault(); var v = e.target.value.trim(); if (!v) return;
      p.goals.push(v); e.target.value = ""; paintGoals();
    }
  }
  function onClick(e) {
    var b = e.target.closest("button"); if (!b) return;
    var a = b.getAttribute("data-pe");
    if (a === "close") return close();
    if (a === "pickclose") return closePick();
    if (a === "save") return save(b);
    if (b.hasAttribute("data-chip")) {
      var key = b.getAttribute("data-chip"), v = b.getAttribute("data-val");
      if (key === "skinType") { p.skinType = p.skinType === v ? "" : v; sheet.querySelectorAll('[data-chip="skinType"]').forEach(function (x) { x.setAttribute("aria-pressed", String(x.getAttribute("data-val") === p.skinType)); }); }
      else { var i = p.concerns.indexOf(v); if (i === -1) p.concerns.push(v); else p.concerns.splice(i, 1); b.setAttribute("aria-pressed", String(i === -1)); }
      return;
    }
    if (b.hasAttribute("data-rmg")) { p.goals.splice(+b.getAttribute("data-rmg"), 1); paintGoals(); return; }
    if (b.hasAttribute("data-part")) { part = b.getAttribute("data-part"); paintRoutine(); return; }
    if (b.hasAttribute("data-addstep")) { p[part].push({ id: "", name: "", how: "" }); paintRoutine(); openPick(p[part].length - 1); return; }
    if (b.hasAttribute("data-pick")) { openPick(+b.getAttribute("data-pick")); return; }
    if (b.hasAttribute("data-use") || b.hasAttribute("data-own")) {
      var st = p[part][pickFor]; if (!st) return closePick();
      if (b.hasAttribute("data-use")) { var pr = prod(b.getAttribute("data-use")); st.id = pr.id; st.name = pr.name; }
      else {
        var own = sheet.querySelector("#pe2-own-in").value.replace(/\s+/g, " ").trim().slice(0, 80);
        if (!own) { sheet.querySelector("#pe2-own-in").focus(); return; }
        st.id = ""; st.name = own;
      }
      closePick(); paintRoutine(); refreshChange();
      var how = sheet.querySelector('[data-how="' + p[part].indexOf(st) + '"]'); if (how && !how.value) how.focus();
      return;
    }
    if (b.hasAttribute("data-q")) {
      var k2 = +b.getAttribute("data-q"), s2 = p[part][k2], add = b.getAttribute("data-v");
      s2.how = s2.how ? (s2.how.replace(/[.\s]+$/, "") + ", " + add.charAt(0).toLowerCase() + add.slice(1)) : add;
      var inp = sheet.querySelector('[data-how="' + k2 + '"]'); if (inp) inp.value = s2.how;
      refreshChange(); return;
    }
    if (b.hasAttribute("data-up") || b.hasAttribute("data-down")) {
      var from = +(b.getAttribute("data-up") || b.getAttribute("data-down")), to = b.hasAttribute("data-up") ? from - 1 : from + 1, L = p[part];
      if (to < 0 || to >= L.length) return;
      L.splice(to, 0, L.splice(from, 1)[0]); paintRoutine(); return;
    }
    if (b.hasAttribute("data-rm")) { p[part].splice(+b.getAttribute("data-rm"), 1); paintRoutine(); refreshChange(); return; }
    if (b.hasAttribute("data-addl")) {
      var l = b.getAttribute("data-addl");
      p[l].push(l === "skinMap" ? { zone: "", note: "" } : l === "treatments" ? { name: "", every: "" } : l === "log" ? { at: today(), text: "" } : "");
      paintList(l);
      var rows = sheet.querySelectorAll('[data-list="' + l + '"] li'); var last = rows[rows.length - 1]; if (last) last.querySelector(l === "log" ? 'input:not([type="date"])' : "input").focus();
      return;
    }
    if (b.hasAttribute("data-rml")) { var l2 = b.getAttribute("data-rml"); p[l2].splice(+b.getAttribute("data-i"), 1); paintList(l2); refreshChange(); return; }
    if (b.hasAttribute("data-tip")) { var tip = TIPS[+b.getAttribute("data-tip")]; if (p.care.indexOf(tip) === -1) { p.care.push(tip); paintList("care"); refreshChange(); } return; }
  }

  var save = function (btn) {
    var status = sheet.querySelector(".pe2-status");
    var out = copy(p);
    ["morning", "night", "weekly"].forEach(function (k) { out[k] = out[k].filter(function (s) { return s.name; }); });
    out.skinMap = out.skinMap.filter(function (z) { return z.zone && z.note; });
    out.treatments = out.treatments.filter(function (t) { return t.name; });
    out.care = out.care.map(function (x) { return String(x).trim(); }).filter(Boolean);
    out.log = out.log.filter(function (e) { return e.text; }).sort(function (a, b) { return a.at < b.at ? 1 : -1; });
    var chg = sheet.querySelector("[data-chgtext]").value.trim();
    if (sheet.querySelector("[data-chg]").checked && chg) out.changes = [{ at: today(), text: chg }].concat(out.changes || []);
    btn.disabled = true; btn.textContent = "Saving…"; status.textContent = "";
    PLAN.save(c.email, c.name, out, studioKey()).then(function (saved) {
      saved.name = c.name;
      if (window.LumevinaStudioPlans && window.LumevinaStudioPlans.set) window.LumevinaStudioPlans.set(c.email, saved, c.name);
      document.dispatchEvent(new CustomEvent("lumevina:plan-saved", { detail: { email: c.email } }));
      btn.disabled = false; btn.textContent = "Save plan";
      var done = onSaved; close(); if (done) done(saved);
    }, function (err) {
      btn.disabled = false; btn.textContent = "Save plan";
      status.textContent = err && err.reason === "studio_key" ? "Sign in to Studio again, then save." : "Couldn’t save just now. Check the connection and try again.";
    });
  };

  var lastFocus = null;
  var open = function (client, plan, cb) {
    if (!sheet) build();
    c = { email: String(client.email || "").toLowerCase(), name: client.name || "" };
    orig = PLAN.clean(plan || {}); orig.updatedAt = (plan && plan.updatedAt) || "";
    p = copy(orig); onSaved = cb || null;
    part = p.morning.length || !p.night.length ? "morning" : "night";
    sheet.querySelector("[data-chg]").checked = true; sheet.querySelector("[data-chgtext]").value = ""; autoChg = "";
    lastFocus = document.activeElement;
    paint();
    sheet.hidden = false; sheet.scrollTop = 0; document.documentElement.classList.add("ch-open");
  };
  var close = function () {
    if (!sheet) return;
    closePick();
    sheet.hidden = true;
    if (!document.querySelector(".ch:not([hidden])")) document.documentElement.classList.remove("ch-open");
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* gone */ } }
  };
  window.LumevinaPlanEditor = { open: open, close: close };
})();
