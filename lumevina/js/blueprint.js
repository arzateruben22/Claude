/* Lumevina — The Acne Blueprint, shared by the client's view (js/portal.js) and Evelyn's editor (js/studio-blueprint.js)
 *
 * One renderer, so "Preview as this client" in Studio is exactly what the client sees.
 *
 *   LumevinaBlueprint.GUIDES / FIRST_TWO_WEEKS   her starting library (same as server/functions/_shared/blueprint.ts)
 *   LumevinaBlueprint.clean(b)                    a Blueprint with every field bounded
 *   LumevinaBlueprint.template(plan, guides, first)  a fresh draft from the skin plan
 *   LumevinaBlueprint.render(b, meta)             the client's page as HTML ({ first, version, published_at, changes, preview })
 *   LumevinaBlueprint.tonight(b)                  { day, row } where the two-week schedule is tonight, or null
 *   LumevinaBlueprint.store                       DEMO only: this browser's Blueprints, guides and messages
 */
(function () {
  "use strict";
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var str = function (v, n) { return String(v == null ? "" : v).trim().slice(0, n); };
  var list = function (v) { return Array.isArray(v) ? v : []; };
  var isDay = function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); };
  var on = function (v, d) { return v == null ? (d !== false) : !!v; };
  var iso = function (d) { d = d || new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); };
  var nice = function (d, o) { return d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-US", o || { month: "short", day: "numeric", year: "numeric" }) : ""; };
  var cat = function () { return (window.LUMEVINA_CATALOG && window.LUMEVINA_CATALOG.products) || []; };
  var prod = function (id) { var l = cat(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; };
  /* the shop's sun and moon (js/shop.js "When to use it"), and a calendar for weekly */
  var svg = function (body, cls) { return '<svg class="rt-ico' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + "</svg>"; };
  var ICON = {
    morning: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>', "is-sun"),
    night: svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', "is-moon"),
    weekly: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>', "is-week")
  };
  var STEP = { "Cleansers": "Cleanse", "Serums": "Serum", "Moisturizers": "Moisturize", "Sun care": "SPF", "Toners & mists": "Tone", "Masks": "Mask", "Eye care": "Eyes", "Acne & spot care": "Treat", "Supplements": "Supplement" };

  var GUIDES = [
    { id: "what-to-expect", sort: 10, title: "What to expect in your first 90 days",
      body: "Acne starts deep in the pore weeks before you ever see it, so the breakouts you get in the first month or two were already on their way before we started. That's normal, and it doesn't mean the routine isn't working.\n\nMost clients are clear or close to it in 3 to 6 months. We check in every 2 weeks so I can make your routine a little stronger at the right pace: strong enough to keep you moving forward, gentle enough that your skin stays comfortable.\n\nThe biggest thing you control is consistency. Use your routine exactly as written, every day, and don't run out of product." },
    { id: "when-to-message", sort: 20, title: "When to message me",
      body: "Message me right away if:\n• anything stings or burns, or tingles more than a 2 out of 10. Wash it off and skip it until you hear from me.\n• you get itching, swelling or a rash. That can be an allergy, which is different from normal dryness. Stop the Acne Med and message me.\n• your skin is so dry or tight that it's uncomfortable. Don't just stop: I'll adjust the routine with you.\n\nAlso tell me when you start or stop any medication, get a sunburn, plan waxing or laser, or become pregnant. A quick photo in good light helps me a lot." },
    { id: "acne-med", sort: 30, title: "Using your Acne Med",
      body: "• Keep it off your eyelids, under-eyes and neck; that skin is too delicate.\n• Smile lines get dry first. A very thin layer of Vaseline there for a few days helps.\n• Let it dry for a full minute before moisturizer, and before bed.\n• Wash it off before you work out or get hot in the sun.\n• It bleaches fabric: white pillowcases and an old T-shirt are your friends. Wash your hands after.\n• Some dryness is expected while your skin gets used to it. Uncomfortable dryness isn't: message me." },
    { id: "ingredients", sort: 40, title: "Checking your makeup, hair and body products",
      body: "Some very common ingredients clog acne-prone pores. Before you use anything new on your face, hairline, chest or back, check the ingredient list for:\n• coconut oil and coconut-derived ingredients\n• isopropyl myristate and isopropyl palmitate\n• lanolin and acetylated lanolin\n• algae and carrageenan, and anything with \"seaweed\" or \"kelp\"\n• sodium lauryl sulfate (SLS), common in shampoo and toothpaste\n• heavy butters and oils such as cocoa butter\n\nHaircare counts: conditioner and styling products run onto your forehead, cheeks and back. Not sure about something? Send me a photo of the ingredient list and I'll check it." },
    { id: "habits", sort: 50, title: "Little habits that help",
      body: "• Change your pillowcase often, twice a week if you can.\n• Skip fabric softener and dryer sheets; they leave a waxy film on towels and sheets. Dryer balls work instead.\n• Wipe your phone screen, and keep your hands off your face.\n• Breakouts around the mouth? Lip balm and toothpaste are common culprits. Plain petroleum jelly and an SLS-free toothpaste help.\n• Sleep and stress matter: stress tells your skin to make more oil." },
    { id: "food", sort: 60, title: "Food and supplements we talked about",
      body: "This isn't about cutting foods out completely; it's about noticing patterns and cutting back where it helps. For many acne-prone clients, the common triggers are:\n• iodides: iodized salt, seaweed and kelp, some seafood, and supplements with iodine or kelp\n• dairy, especially milk\n• whey and soy protein shakes and bars\n• biotin and high-dose B12 supplements\n\nTry swaps like sea salt, oat or almond milk, and a pea protein you've checked. Never stop a medication or prescribed supplement without talking to your doctor first: this is skincare guidance, not medical advice." },
    { id: "hands-off", sort: 70, title: "Hands off: ice instead of picking",
      body: "Picking turns a pimple that would heal in days into a mark that lasts months. When something comes up, hold an ice cube on it in slow circles for 1 to 2 minutes, twice a day. It calms the swelling and the urge to touch it." },
    { id: "spf", sort: 80, title: "SPF every single day",
      body: "Your routine makes your skin more sensitive to the sun, and sun deepens the dark marks we're fading. Wear your sunscreen every morning, even indoors (UV comes through windows) and even when it's cloudy. Reapply when you're outside for long." }
  ];
  var FIRST_TWO_WEEKS = [
    { from: 1, to: 3, what: "Acne Med on for 15 minutes, then wash it off" },
    { from: 4, to: 7, what: "Acne Med on for 30 minutes, then wash it off" },
    { from: 8, to: 10, what: "Acne Med on for 1 hour, then wash it off" },
    { from: 11, to: 13, what: "Acne Med on for 2 hours, then wash it off" },
    { from: 14, to: 0, what: "Leave Acne Med on overnight, if your skin isn't dry or irritated. Let it dry for a minute before moisturizer." }
  ];

  var steps = function (v) { return list(v).slice(0, 12).map(function (s) { return { id: str(s && s.id, 60), name: str(s && s.name, 80), how: str(s && s.how, 300) }; }).filter(function (s) { return s.name; }); };
  var clean = function (b) {
    b = b || {};
    var sch = b.schedule || {}, ro = b.routine || {};
    return {
      intro: { on: on(b.intro && b.intro.on), text: str(b.intro && b.intro.text, 1200) },
      goals: { on: on(b.goals && b.goals.on), items: list(b.goals && b.goals.items).slice(0, 8).map(function (g) { return str(g, 120); }).filter(Boolean) },
      routine: { on: on(ro.on), morning: steps(ro.morning), night: steps(ro.night), weekly: steps(ro.weekly) },
      schedule: { on: on(sch.on, false), title: str(sch.title, 80) || "Your first two weeks", start: isDay(sch.start) ? sch.start : "",
        rows: list(sch.rows).slice(0, 10).map(function (r) { return { from: Math.max(1, Math.min(120, Math.round(Number(r && r.from) || 1))), to: Math.max(0, Math.min(120, Math.round(Number(r && r.to) || 0))), what: str(r && r.what, 300) }; }).filter(function (r) { return r.what; }) },
      checkin: { on: on(b.checkin && b.checkin.on), date: isDay(b.checkin && b.checkin.date) ? b.checkin.date : "", note: str(b.checkin && b.checkin.note, 300) },
      personal: { on: on(b.personal && b.personal.on), text: str(b.personal && b.personal.text, 2000) },
      guides: list(b.guides).slice(0, 20).map(function (g) { return { id: str(g && g.id, 60), title: str(g && g.title, 120), body: str(g && g.body, 3000), on: on(g && g.on) }; }).filter(function (g) { return g.id && g.title; })
    };
  };
  var template = function (plan, guides, first) {
    var P = window.LumevinaPlans ? window.LumevinaPlans.clean(plan || {}) : (plan || {});
    return clean({
      intro: { on: true, text: (first ? first + ", this" : "This") + " is your Acne Blueprint: everything we went over, in one place. Open it any night you're not sure what to do, and message me any time." },
      goals: { on: true, items: (P.goals && P.goals.length ? P.goals : P.concerns) || [] },
      routine: { on: true, morning: P.morning || [], night: P.night || [], weekly: P.weekly || [] },
      schedule: { on: false, rows: FIRST_TWO_WEEKS, start: iso() },
      checkin: { on: true, date: "", note: "" },
      personal: { on: false, text: "" },
      guides: (guides || GUIDES).filter(function (g) { return ["what-to-expect", "when-to-message", "acne-med"].indexOf(g.id) !== -1; }).map(function (g) { return { id: g.id, title: g.title, body: g.body, on: true }; })
    });
  };

  /* where the two-week schedule is tonight */
  var tonight = function (b) {
    if (!b.schedule.on || !b.schedule.start || !b.schedule.rows.length) return null;
    var day = Math.floor((new Date(iso() + "T12:00:00") - new Date(b.schedule.start + "T12:00:00")) / 864e5) + 1;
    if (day < 1) return { day: day, row: null, before: true };
    var row = null;
    b.schedule.rows.forEach(function (r) { if (day >= r.from && (r.to === 0 || day <= r.to)) row = r; });
    return { day: day, row: row };
  };

  var para = function (t) {
    return String(t || "").split(/\n{2,}/).map(function (p) {
      var lines = p.split("\n");
      if (lines.every(function (l) { return /^\s*[•\-]/.test(l); })) return "<ul>" + lines.map(function (l) { return "<li>" + esc(l.replace(/^\s*[•\-]\s*/, "")) + "</li>"; }).join("") + "</ul>";
      return "<p>" + lines.map(function (l) { return /^\s*•/.test(l) ? "<span class=\"bp-bul\">" + esc(l.replace(/^\s*•\s*/, "")) + "</span>" : esc(l); }).join("<br>") + "</p>";
    }).join("");
  };
  var stepRow = function (s, i) {
    var p = prod(s.id), kind = p ? STEP[p.cat] || p.cat : "";
    return '<li class="bp-step">' + (p && p.photo ? '<img src="' + esc(p.photo) + '" alt="" width="64" height="64" loading="lazy">' : '<span class="bp-noimg"></span>') +
      '<div><span class="bp-k">Step ' + (i + 1) + (kind ? " · " + esc(kind) : "") + "</span><b>" + esc(p ? p.name : s.name) + "</b>" + (s.how ? "<p>" + esc(s.how) + "</p>" : "") + "</div></li>";
  };

  /* the client's page */
  var render = function (bIn, meta) {
    var b = clean(bIn), m = meta || {};
    var t = tonight(b), changes = list(m.changes), last = changes[0];
    var hour = new Date().getHours(), part = m.part || (hour >= 15 || hour < 4 ? "night" : "morning");
    if (!b.routine[part].length) part = b.routine.night.length ? "night" : "morning";
    var sec = function (cls, title, body) { return body ? '<section class="bp-sec ' + cls + '">' + (title ? "<h3>" + title + "</h3>" : "") + body + "</section>" : ""; };
    return '<article class="bp' + (m.preview ? " is-preview" : "") + '">' +
      (m.preview ? '<p class="bp-preview-tag">Preview: this is what ' + esc(m.first || "they") + " will see after you publish</p>" : "") +
      '<header class="bp-head"><p class="bp-eyebrow">The Acne Blueprint</p><h2>' + esc(m.first ? m.first + "’s plan" : "Your plan") + "</h2>" +
        (m.published_at ? '<p class="bp-date">Updated ' + esc(nice(m.published_at)) + (m.version ? " · version " + m.version : "") + "</p>" : "") +
        (b.intro.on && b.intro.text ? "<p class=\"bp-intro\">" + esc(b.intro.text) + "</p>" : "") + "</header>" +
      /* tonight, first: the question they open it with */
      '<section class="bp-tonight"><p class="bp-k">' + ICON[part === "night" ? "night" : "morning"] + (part === "night" ? "Tonight" : "This morning") + (t && t.row && part === "night" ? " · day " + t.day : "") + "</p>" +
        (t && t.row && part === "night" ? '<p class="bp-big">' + esc(t.row.what) + "</p>" : "") +
        (b.routine.on && b.routine[part].length ? '<ol class="bp-mini">' + b.routine[part].map(function (s) { var p = prod(s.id); return "<li>" + esc(p ? p.name : s.name) + (s.how ? "<small>" + esc(s.how) + "</small>" : "") + "</li>"; }).join("") + "</ol>" : "") +
        (t && t.row && part !== "night" ? '<p class="bp-later">Tonight, day ' + t.day + ": " + esc(t.row.what) + "</p>" : "") +
        '<button type="button" class="bp-msg-go">Message Evelyn</button></section>' +
      (last && last.text ? '<section class="bp-sec bp-changed"><p class="bp-k">What changed · ' + esc(nice(last.at)) + "</p><p>" + esc(last.text) + "</p>" +
        (changes.length > 1 ? '<details><summary>Earlier changes</summary><ul>' + changes.slice(1, 12).map(function (c) { return "<li><time>" + esc(nice(c.at)) + "</time> " + esc(c.text) + "</li>"; }).join("") + "</ul></details>" : "") + "</section>" : "") +
      (b.checkin.on && b.checkin.date ? '<section class="bp-sec bp-checkin"><p class="bp-k">Next check-in</p><p class="bp-big">' + esc(nice(b.checkin.date, { weekday: "long", month: "long", day: "numeric" })) + "</p>" + (b.checkin.note ? "<p>" + esc(b.checkin.note) + "</p>" : "") + '<button type="button" class="linklike bp-book">Book or change it</button></section>' : "") +
      (b.personal.on && b.personal.text ? sec("bp-personal", "Just for you", para(b.personal.text) + '<p class="bp-sign">Evelyn</p>') : "") +
      (b.goals.on && b.goals.items.length ? sec("", "What we’re working on", '<ol class="bp-goals">' + b.goals.items.map(function (g) { return "<li>" + esc(g) + "</li>"; }).join("") + "</ol>") : "") +
      (b.routine.on && (b.routine.morning.length || b.routine.night.length) ? '<section class="bp-sec"><div class="bp-rt-h"><h3>Your routine</h3><div class="bp-seg" role="tablist">' +
        ["morning", "night", "weekly"].filter(function (k) { return b.routine[k].length; }).map(function (k) { return '<button type="button" role="tab" data-bp-part="' + k + '" aria-selected="' + (k === part) + '">' + ICON[k] + { morning: "Morning", night: "Night", weekly: "Weekly" }[k] + "</button>"; }).join("") +
        '</div></div><ol class="bp-steps">' + b.routine[part].map(stepRow).join("") + "</ol></section>" : "") +
      (b.schedule.on && b.schedule.rows.length ? sec("bp-sched", esc(b.schedule.title), (b.schedule.start ? '<p class="bp-sub">Started ' + esc(nice(b.schedule.start, { month: "short", day: "numeric" })) + "</p>" : "") +
        '<ol class="bp-days">' + b.schedule.rows.map(function (r) { var now = t && t.row === r; return '<li class="' + (now ? "is-now" : "") + '"><span>Day' + (r.to === r.from ? " " + r.from : r.to ? "s " + r.from + "–" + r.to : " " + r.from + " on") + (now ? " · tonight" : "") + "</span><b>" + esc(r.what) + "</b></li>"; }).join("") + "</ol>") : "") +
      b.guides.filter(function (g) { return g.on; }).map(function (g) { return '<details class="bp-guide"><summary>' + esc(g.title) + "</summary>" + para(g.body) + "</details>"; }).join("") +
      '<section class="bp-sec bp-help"><h3>Questions between visits</h3><p>Message me any time, and add a photo in good light if something changed. I reply within a day.</p><button type="button" class="btn btn-solid bp-msg-go">Message Evelyn</button></section>' +
      "</article>";
  };

  /* DEMO only: this browser keeps her Blueprints, guides and the threads */
  var lget = function (k, d) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  var lset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var store = {
    row: function (email) { return lget("lumevina_blueprints", {})[email] || null; },
    saveRow: function (email, patch) { var all = lget("lumevina_blueprints", {}); all[email] = Object.assign(all[email] || { email: email, version: 0, changes: [], enrolled: true }, patch); lset("lumevina_blueprints", all); return all[email]; },
    all: function () { return lget("lumevina_blueprints", {}); },
    guides: function () {
      var mine = lget("lumevina_bp_guides", {}), out = GUIDES.map(function (g) { return mine[g.id] || g; });
      Object.keys(mine).forEach(function (id) { if (!GUIDES.some(function (g) { return g.id === id; })) out.push(mine[id]); });
      return out.sort(function (a, b) { return (a.sort || 100) - (b.sort || 100); });
    },
    saveGuide: function (g) { var mine = lget("lumevina_bp_guides", {}); mine[g.id] = g; lset("lumevina_bp_guides", mine); },
    thread: function (email) { return lget("lumevina_bp_messages", {})[email] || []; },
    addMessage: function (email, msg) { var all = lget("lumevina_bp_messages", {}); (all[email] = all[email] || []).push(msg); lset("lumevina_bp_messages", all); return all[email]; },
    setThread: function (email, list2) { var all = lget("lumevina_bp_messages", {}); all[email] = list2; lset("lumevina_bp_messages", all); }
  };

  window.LumevinaBlueprint = { ICON: ICON, GUIDES: GUIDES, FIRST_TWO_WEEKS: FIRST_TWO_WEEKS, clean: clean, template: template, render: render, tonight: tonight, store: store, nice: nice, iso: iso };
})();
