/* Lumevina — the forms that go with a booking (Evelyn's own)
 *
 * Evelyn writes her intake questions, waivers and consent forms in the
 * dashboard (Settings → Forms, js/studio-services.js) and picks which go with
 * each service. When a client books one of those services, the booking's
 * success screen shows "Fill in your forms (N)"; the manage window (js/manage.js)
 * shows the same while any are left. Each form is filled in here and, when she
 * asked for one, signed: their full name typed, plus a drawn signature.
 *
 *   LumevinaVisitForms.pending(serviceIds, ref)   forms for those services not signed yet for ref
 *   LumevinaVisitForms.open({ services, ref, token, name, email, onDone })
 *
 * DEMO: answers are saved in this browser (lumevina_form_responses), and the
 * dashboard's Forms card lists them on the same device.
 * LIVE: sent to functions/book → forms_submit with the booking's link token
 * (the form_responses table); Evelyn reads them through functions/studio.
 */
(function () {
  "use strict";

  var KEY = "lumevina_form_responses";
  var ST = window.LumevinaServiceSettings;
  if (!ST) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var KIND = { intake: "Intake questions", waiver: "Waiver", consent: "Consent form" };

  var saved = function () { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  var keep = function (rows) { try { localStorage.setItem(KEY, JSON.stringify(rows.slice(-300))); } catch (e) { /* private mode */ } };

  var formsFor = function (services) {
    var seen = {}, out = [];
    (services || []).forEach(function (id) {
      ST.formsFor(id).forEach(function (f) { if (!seen[f.id]) { seen[f.id] = 1; out.push(f); } });
    });
    return out;
  };
  var signedFor = function (ref) {
    return saved().filter(function (r) { return r.ref === ref; }).map(function (r) { return r.form_id; });
  };
  var pending = function (services, ref, done) {
    var had = (done || []).concat(ref ? signedFor(ref) : []);
    return formsFor(services).filter(function (f) { return had.indexOf(f.id) === -1; });
  };

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* a small signature pad: pointer drawing on a canvas, exported as a PNG */
  var pad = function () {
    var wrap = el("div", "vf-pad"), c = el("canvas"), clear = el("button", "vf-pad-clear", "Clear");
    clear.type = "button";
    c.width = 600; c.height = 180; c.setAttribute("aria-label", "Draw your signature");
    var ctx = c.getContext("2d"), drawing = false, inked = false;
    ctx.lineWidth = 2.4; ctx.lineCap = "round"; ctx.strokeStyle = "#1d1a17";
    var at = function (e) { var r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
    c.addEventListener("pointerdown", function (e) { drawing = true; inked = true; c.setPointerCapture(e.pointerId); var p = at(e); ctx.beginPath(); ctx.moveTo(p[0], p[1]); e.preventDefault(); });
    c.addEventListener("pointermove", function (e) { if (!drawing) return; var p = at(e); ctx.lineTo(p[0], p[1]); ctx.stroke(); });
    ["pointerup", "pointercancel", "pointerleave"].forEach(function (t) { c.addEventListener(t, function () { drawing = false; }); });
    clear.addEventListener("click", function () { ctx.clearRect(0, 0, c.width, c.height); inked = false; });
    wrap.append(c, clear);
    return { node: wrap, png: function () { return inked ? c.toDataURL("image/png") : ""; } };
  };

  /* pv: their answer last time (a form asked every visit), filled in for them to confirm or change */
  var field = function (q, pv) {
    var box = el("div", "vf-q"), id = "vf-" + q.id;
    if (q.type === "heading") {
      /* a titled block of the form's own text: no answer */
      box.className = "vf-q vf-sec";
      var parts = String(q.label).split(/\n{2,}/);
      box.appendChild(el("h3", "vf-sec-h", parts.shift()));
      parts.forEach(function (p) { box.appendChild(el("p", "vf-intro", p)); });
      return { node: box, q: q, get: function () { return null; }, skip: true };
    }
    var label = el(q.type === "multi" || q.type === "yesno" || q.type === "choice" ? "p" : "label", "vf-label", q.type === "initials" ? q.label : q.label + (q.required ? " *" : ""));
    if (label.tagName === "LABEL") label.htmlFor = id;
    var get;
    if (q.type === "initials") {
      /* a statement they initial, like on paper */
      box.className = "vf-q vf-init";
      var ii = el("input"); ii.type = "text"; ii.id = id; ii.maxLength = 8; ii.autocomplete = "off"; ii.setAttribute("autocapitalize", "characters");
      ii.placeholder = "Initials"; ii.setAttribute("aria-label", "Your initials" + (q.required ? " (required)" : ""));
      box.append(label, ii);
      if (q.help) box.appendChild(el("p", "vf-help", q.help));
      return { node: box, q: q, get: function () { return ii.value.trim().toUpperCase(); } };
    }
    if (q.type === "agree") {
      var l = el("label", "vf-agree"), cb = el("input"); cb.type = "checkbox"; cb.id = id;
      l.append(cb, el("span", "", q.label + (q.required ? " *" : "")));
      box.appendChild(l);
      get = function () { return cb.checked; };
      return { node: box, q: q, get: get };
    }
    box.appendChild(label);
    if (q.help) box.appendChild(el("p", "vf-help", q.help));
    var had = pv != null && pv !== "" && !(Array.isArray(pv) && !pv.length);
    if (q.type === "long") { var ta = el("textarea"); ta.id = id; ta.rows = 3; if (had) ta.value = String(pv); box.appendChild(ta); get = function () { return ta.value.trim(); }; }
    else if (q.type === "date") { var d = el("input"); d.type = "date"; d.id = id; if (had) d.value = String(pv); box.appendChild(d); get = function () { return d.value; }; }
    else if (q.type === "yesno" || q.type === "choice" || q.type === "multi") {
      var opts = q.type === "yesno" ? [["yes", "Yes"], ["no", "No"]] : (q.options || []).map(function (o) { return [o, o]; });
      var grp = el("div", "vf-opts"); grp.setAttribute("role", q.type === "multi" ? "group" : "radiogroup");
      opts.forEach(function (o, i) {
        var l2 = el("label", "vf-opt"), inp = el("input");
        inp.type = q.type === "multi" ? "checkbox" : "radio"; inp.name = id; inp.value = o[0]; inp.id = id + "-" + i;
        if (had && (Array.isArray(pv) ? pv.indexOf(o[0]) !== -1 : String(pv) === o[0])) inp.checked = true;
        l2.append(inp, el("span", "", o[1])); grp.appendChild(l2);
      });
      box.appendChild(grp);
      get = function () {
        var on = [].slice.call(grp.querySelectorAll("input:checked")).map(function (x) { return x.value; });
        return q.type === "multi" ? on : (on[0] || "");
      };
    } else { var t = el("input"); t.type = "text"; t.id = id; if (had) t.value = String(pv); box.appendChild(t); get = function () { return t.value.trim(); }; }
    if (had) box.classList.add("is-prev");
    return { node: box, q: q, get: get };
  };

  var money = function (n) { n = Number(n) || 0; return "$" + (n % 1 ? n.toFixed(2) : String(n)); };
  /* the add-ons Evelyn picked for this visit: each one read and consented to (with initials) or turned down */
  var addonCards = function (list) {
    var wrap = el("div", "vf-addons");
    wrap.appendChild(el("h3", "vf-sec-h", "Add-ons for this visit"));
    wrap.appendChild(el("p", "vf-intro", "Evelyn has suggested " + (list.length === 1 ? "this add-on" : "these add-ons") + " for your treatment. Read each one, then choose. Saying no to an add-on doesn't affect your treatment."));
    var rows = list.map(function (a) {
      var card = el("div", "vf-addon"), nm = "vf-ad-" + a.id;
      var h = el("div", "vf-addon-h"); h.append(el("b", "", a.name), el("span", "vf-addon-p", money(a.price)));
      card.appendChild(h);
      [["What it is", a.desc], ["Possible risks and side effects", a.risks], ["Extra aftercare", a.aftercare]].forEach(function (x) {
        if (!x[1]) return;
        card.appendChild(el("p", "vf-addon-k", x[0]));
        String(x[1]).split(/\n+/).forEach(function (p) { card.appendChild(el("p", "vf-addon-t", p)); });
      });
      var grp = el("div", "vf-opts"); grp.setAttribute("role", "radiogroup"); grp.setAttribute("aria-label", a.name);
      var yes = el("input"), no = el("input"), ly = el("label", "vf-opt"), ln = el("label", "vf-opt");
      yes.type = no.type = "radio"; yes.name = no.name = nm; yes.value = "yes"; no.value = "no";
      ly.append(yes, el("span", "", "Yes, I consent to " + a.name + " (" + money(a.price) + ")")); ln.append(no, el("span", "", "Not today"));
      grp.append(ly, ln); card.appendChild(grp);
      var ini = el("input"); ini.type = "text"; ini.maxLength = 8; ini.placeholder = "Initials"; ini.className = "vf-addon-i"; ini.hidden = true;
      ini.setAttribute("aria-label", "Your initials to consent to " + a.name);
      grp.addEventListener("change", function () { ini.hidden = !yes.checked; if (yes.checked) ini.focus(); });
      card.appendChild(ini);
      wrap.appendChild(card);
      return { a: a, get: function () { return { consent: yes.checked ? true : no.checked ? false : null, initials: ini.value.trim().toUpperCase() }; }, node: card };
    });
    return { node: wrap, rows: rows };
  };

  var open = function (o) {
    /* collect: true (the booking's consent step): every form for these services, handed back with
       onCollect(rows) instead of being saved, so they're saved with the booking once it's made */
    /* forms: [form] (a form Evelyn sent from their chart, opened by its link: request = its token) */
    var list = o.forms ? o.forms.slice() : o.collect ? formsFor(o.services) : pending(o.services, o.ref, o.done), collected = [];
    if (!list.length) { if (o.onDone) o.onDone(0); return; }
    var last = document.activeElement, i = 0, sent = 0;
    var back = el("div", "vf-overlay"), box = el("div", "vf-modal");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "vf-title"); box.tabIndex = -1;
    document.body.append(back, box);
    var close = function () { back.remove(); box.remove(); if (last && last.focus) last.focus(); if (o.onDone) o.onDone(sent); };
    back.addEventListener("click", close);

    var show = function () {
      var f = list[i];
      box.textContent = "";
      var x = el("button", "vf-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close (finish later)"); x.addEventListener("click", close);
      box.appendChild(x);
      box.appendChild(el("p", "vf-kick", (KIND[f.kind] || "Form") + (list.length > 1 ? " · " + (i + 1) + " of " + list.length : "")));
      box.appendChild(el("h2", "vf-title", f.title)).id = "vf-title";
      if (f.intro) f.intro.split(/\n{2,}/).forEach(function (p) { box.appendChild(el("p", "vf-intro", p)); });
      /* a form asked every visit: their last answers are filled in to confirm or update */
      var prev = o.previous && o.previous[f.id];
      if (prev && prev.answers) box.appendChild(el("p", "vf-prev", "Welcome back. Your answers from " + new Date(prev.signed_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) +
        " are filled in below. Please check every one and change anything that's different now: new medications, treatments, health changes or skincare. The agreements and initials are signed fresh each visit."));
      var fields = (f.questions || []).map(function (q) { return field(q, prev && prev.answers ? prev.answers[q.id] : null); });
      var form = el("form", "vf-form"); form.noValidate = true;
      fields.forEach(function (fl) { form.appendChild(fl.node); });
      var ads = f._addons && f._addons.length ? addonCards(f._addons) : null;
      if (ads) form.appendChild(ads.node);
      var sig = null, nameIn = null;
      if (f.sign) {
        var s = el("div", "vf-sign");
        s.appendChild(el("p", "vf-label", "Signature *"));
        nameIn = el("input"); nameIn.type = "text"; nameIn.placeholder = "Type your full name"; nameIn.value = o.name || ""; nameIn.setAttribute("aria-label", "Your full name");
        sig = pad();
        s.append(nameIn, sig.node, el("p", "vf-fine", "Typing your name and signing means you agree to this form, the same as signing on paper."));
        form.appendChild(s);
      }
      var msg = el("p", "vf-msg"); msg.setAttribute("role", "status");
      var go = el("button", "btn btn-solid vf-go", i < list.length - 1 ? "Save and next" : "Save and finish"); go.type = "submit";
      var later = el("button", "btn btn-ghost", "Finish later"); later.type = "button"; later.addEventListener("click", close);
      var row = el("div", "vf-actions"); row.append(go, later);
      /* an optional form (Model Release): "No thanks" is recorded and changes nothing about their visit */
      var decTok = f.declinable && ((o.reqFor && o.reqFor[f.id]) || o.request);
      if (decTok) {
        var no = el("button", "btn btn-ghost vf-no", "No thanks"); no.type = "button";
        no.addEventListener("click", function () {
          var after = function () { if (++i < list.length) show(); else { box.textContent = ""; box.appendChild(el("h2", "vf-title", "All set")); box.appendChild(el("p", "vf-intro", "Thank you. Saying no doesn't change anything about your visits."));
            var ok = el("button", "btn btn-solid", "Done"); ok.type = "button"; ok.addEventListener("click", close); box.appendChild(ok); ok.focus(); } };
          if (!LIVE) { markDeclined(decTok); after(); return; }
          no.disabled = true;
          fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/book", { method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key },
            body: JSON.stringify({ action: "form_request_decline", token: decTok }) }).then(function () { after(); }, function () { no.disabled = false; msg.textContent = "That didn't go through. Try again."; });
        });
        row.appendChild(no);
        form.insertBefore(el("p", "vf-optional", "Optional: you can say no, and it won’t affect your treatments."), form.firstChild);
      }
      form.append(msg, row);
      box.appendChild(form);
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var answers = {}, missing = null;
        fields.forEach(function (fl) {
          if (fl.skip) return;
          var v = fl.get(); answers[fl.q.id] = v;
          var empty = Array.isArray(v) ? !v.length : v === "" || v === false;
          if (fl.q.required && empty && !missing) missing = fl;
        });
        if (missing) { msg.textContent = missing.q.type === "initials" ? "Please add your initials beside: " + missing.q.label.slice(0, 90) + (missing.q.label.length > 90 ? "…" : "") : "Please answer: " + missing.q.label; var inp = missing.node.querySelector("input, textarea"); if (inp) inp.focus(); return; }
        var addons = null;
        if (ads) {
          addons = {};
          for (var k = 0; k < ads.rows.length; k++) {
            var ar = ads.rows[k], av = ar.get();
            if (av.consent === null) { msg.textContent = "Choose yes or not today for " + ar.a.name + "."; ar.node.scrollIntoView({ block: "center" }); return; }
            if (av.consent && !av.initials) { msg.textContent = "Add your initials to consent to " + ar.a.name + "."; var ai = ar.node.querySelector(".vf-addon-i"); if (ai) ai.focus(); return; }
            addons[ar.a.id] = av;
          }
        }
        var signedName = nameIn ? nameIn.value.trim() : "";
        if (f.sign && !signedName) { msg.textContent = "Type your full name to sign."; nameIn.focus(); return; }
        var row2 = { ref: o.ref || null, form_id: f.id, form_title: f.title, form_kind: f.kind, form_version: f.version || 1,
          questions: f.questions, answers: answers, signed_name: signedName || null, signature_png: sig ? sig.png() : "",
          name: o.name || signedName || "", email: o.email || "", services: o.services || [], signed_at: new Date().toISOString(),
          addons: ads ? ads.rows.map(function (ar) { var av = addons[ar.a.id]; return Object.assign({}, ar.a, { consent: av.consent, initials: av.consent ? av.initials : null }); }) : null,
          flags: (f.questions || []).filter(function (q) { var a = answers[q.id]; return q.flag && q.flag.length && (Array.isArray(a) ? a.some(function (x) { return q.flag.indexOf(x) !== -1; }) : q.flag.indexOf(String(a)) !== -1); })
            .map(function (q) { var a = answers[q.id]; return { id: q.id, label: q.label, answer: Array.isArray(a) ? a.filter(function (x) { return q.flag.indexOf(x) !== -1; }).join(", ") : String(a) }; }) };
        if (!row2.flags.length) row2.flags = null;
        var next = function () {
          if (o.collect) {
            collected.push(row2); sent++;
            if (++i < list.length) show(); else { if (o.onCollect) o.onCollect(collected); close(); }
            return;
          }
          var all = saved().filter(function (r) { return !(r.ref && r.ref === row2.ref && r.form_id === row2.form_id); });
          all.push(row2); keep(all); sent++;
          document.dispatchEvent(new CustomEvent("lumevina:forms-changed"));
          var rqt = (o.reqFor && o.reqFor[f.id]) || o.request;
          if (rqt) markSigned(rqt);
          if (++i < list.length) show(); else { box.textContent = ""; box.appendChild(el("h2", "vf-title", "All set")); box.appendChild(el("p", "vf-intro", o.request ? "Thank you. Evelyn has your signed form." : "Thank you. Evelyn has your forms for this visit."));
            var ok = el("button", "btn btn-solid", "Done"); ok.type = "button"; ok.addEventListener("click", close); box.appendChild(ok); ok.focus(); }
        };
        var reqTok = (o.reqFor && o.reqFor[f.id]) || o.request;
        if (!LIVE || (!o.token && !reqTok) || o.collect) { next(); return; }
        go.disabled = true; msg.textContent = "Saving…";
        fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/book", {
          method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key },
          body: JSON.stringify(reqTok
            ? { action: "form_request_submit", token: reqTok, response: { answers: answers, signed_name: signedName, signature_png: row2.signature_png, addons: addons } }
            : { action: "forms_submit", token: o.token, responses: [{ form_id: f.id, answers: answers, signed_name: signedName, signature_png: row2.signature_png }] })
        }).then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (j) {
          go.disabled = false;
          if (j && j.saved) { msg.textContent = ""; next(); return; }
          msg.textContent = j && j.reason === "required" ? "A required answer is missing." : j && /^addon/.test(j.reason || "") ? "Please choose for each add-on, with your initials to consent." : j && j.reason === "signature" ? "Type your full name to sign." : "It didn't save. Check your connection and try again.";
        }, function () { go.disabled = false; msg.textContent = "It didn't save. Check your connection and try again."; });
      });
      box.focus();
      var first = form.querySelector("input, textarea"); if (first) first.focus();
    };
    show();
  };

  /* ── a form Evelyn sent from a client's chart: SITE/#form=<token> ── */
  var REQ = "lumevina_form_requests";   /* DEMO: the requests she sent from this browser */
  var reqs = function () { try { return JSON.parse(localStorage.getItem(REQ)) || []; } catch (e) { return []; } };
  var markSigned = function (token) {
    if (LIVE) return;
    try { localStorage.setItem(REQ, JSON.stringify(reqs().map(function (r) { if (r.token === token && !r.signed_at) r.signed_at = new Date().toISOString(); return r; }))); } catch (e) { /* private mode */ }
  };
  var markDeclined = function (token) {
    try { localStorage.setItem(REQ, JSON.stringify(reqs().map(function (r) { if (r.token === token && !r.signed_at) r.declined_at = new Date().toISOString(); return r; }))); } catch (e) { /* private mode */ }
  };
  var notice = function (title, text) {
    var back = el("div", "vf-overlay"), box = el("div", "vf-modal"), ok = el("button", "btn btn-solid", "Done");
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); ok.type = "button";
    var close = function () { back.remove(); box.remove(); };
    ok.addEventListener("click", close); back.addEventListener("click", close);
    box.append(el("h2", "vf-title", title), el("p", "vf-intro", text), ok);
    document.body.append(back, box); ok.focus();
  };
  var openRequest = function (token) {
    if (!/^[0-9a-f]{32}$/.test(token)) return notice("That link didn’t work", "Ask Evelyn to send the form again.");
    var got = LIVE
      ? fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/book", { method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key },
          body: JSON.stringify({ action: "form_request_get", token: token }) }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; })
      : Promise.resolve((function () {
          var rows = reqs().filter(function (x) { return x.token === token || x.batch === token; });
          if (!rows.length) return null;
          var items = rows.map(function (r) { var f = ST.form(r.form_id);
            var last = f && f.everyVisit ? saved().filter(function (x) { return x.form_id === r.form_id && String(x.email || "").toLowerCase() === String(r.email || "").toLowerCase(); }).pop() : null;
            return { token: r.token, form: f && f.status !== "off" ? f : null, form_title: r.form_title, signed_at: r.signed_at, declined_at: r.declined_at, declinable: !!(f && f.declinable),
              addons: r.addons || null, previous: last ? { answers: last.answers, signed_at: last.signed_at } : null }; });
          return { items: items, name: rows[0].name, email: rows[0].email, note: rows[0].note };
        })());
    got.then(function (r) {
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* file:// */ }
      if (!r) return notice("That link didn’t work", "It may have been replaced by a newer one. Check your latest email from Evelyn, or ask her to send it again.");
      var items = r.items || [{ token: token, form: r.form, form_title: r.form_title, signed_at: r.signed_at, declinable: false }];
      var todo = items.filter(function (it) { return !it.signed_at && !it.declined_at && it.form; });
      if (!todo.length) return notice(items.some(function (it) { return it.signed_at; }) ? "All done" : "Nothing to fill in", items.some(function (it) { return !it.form && !it.signed_at; }) ? "Evelyn changed her forms since sending this. Ask her to send it again." : "Thank you. Evelyn has everything she needs.");
      var reqFor = {}, previous = {}, forms = todo.map(function (it, n) {
        var f = Object.assign({}, it.form, { declinable: it.declinable || it.form.declinable, _addons: it.addons || null });
        if (it.previous) previous[f.id] = it.previous;
        if (r.note && n === 0) f.intro = r.note + (f.intro ? "\n\n" + f.intro : "");
        reqFor[f.id] = it.token; return f;
      });
      open({ forms: forms, reqFor: reqFor, previous: previous, ref: "req:" + token, name: r.name || "", email: r.email || "" });
    });
  };
  var fromHash = function () { var m = /^#form=([0-9a-zA-Z]+)$/.exec(location.hash); if (m) openRequest(m[1]); };
  window.addEventListener("hashchange", fromHash);
  setTimeout(fromHash, 300);

  window.LumevinaVisitForms = { pending: pending, open: open, formsFor: formsFor, responses: saved, openRequest: openRequest };

  /* the booking's success screen: "Fill in your forms (N)" */
  var lastRef = null;
  document.addEventListener("lumevina:booked", function (e) {
    var d = (e && e.detail) || {}, services, ref, token = null, name = "", email = "";
    if (d.live && d.booking) { services = d.booking.services; ref = d.booking.token; token = d.booking.token; name = d.booking.name || ""; }
    else {
      var all = []; try { all = JSON.parse(localStorage.getItem("lumevina_bookings")) || []; } catch (x) { /* private mode */ }
      var b = all[all.length - 1] || {};
      services = b.services || []; ref = b.order || ("b" + Date.now()); name = b.name || ""; email = b.email || "";
    }
    if (ref === lastRef || d.formsDone) return;
    lastRef = ref;
    setTimeout(function () {
      var view = document.querySelector(".booking-success");
      if (!view) return;
      var old = view.querySelector(".vf-cta"); if (old) old.remove();
      var left = pending(services, ref);
      if (!left.length) return;
      var cta = el("div", "vf-cta");
      cta.appendChild(el("p", "", "Evelyn asks you to fill in " + (left.length === 1 ? "one form" : left.length + " forms") + " before this visit: " + left.map(function (f) { return f.title; }).join(", ") + "."));
      var btn = el("button", "btn btn-solid", "Fill in your forms (" + left.length + ")"); btn.type = "button";
      btn.addEventListener("click", function () {
        open({ services: services, ref: ref, token: token, name: name, email: email, onDone: function () {
          var n = pending(services, ref).length;
          if (!n) cta.textContent = "Your forms are in. Thank you.";
          else btn.textContent = "Fill in your forms (" + n + ")";
        } });
      });
      cta.appendChild(btn);
      var acts = view.querySelector(".success-actions");
      view.insertBefore(cta, acts || null);
    }, 0);
  });
})();
