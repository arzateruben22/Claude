/* Lumevina Studio — a client's forms: what's signed, waiting, declined or out of date, and sending more (Dec 7 2026)
 *
 * One checklist, used from an appointment ("Forms" on the row) and from the client's chart (its Forms section, and
 * "Send a form" at the top): every LIVE form (Settings → Forms), each with this client's status. Forms that go with the
 * appointment's services are ticked when they still need signing; the Model Release and anything optional never are.
 * Preview any of them, add a note, "Send selected forms": one email, one private link that opens them in turn
 * (#form=<batch>, js/visit-forms.js). An optional form can be declined ("No thanks").
 *
 * The chart also shows signed copies (dated, with answers and signature), declined ones, forms that need signing again
 * because she changed them (a newer version), and the photo permissions from the latest Model Release, to check before
 * posting anything.
 *
 * LIVE   functions/studio → form_request (form_ids), form_requests, form_responses
 * DEMO   this browser (lumevina_form_requests, lumevina_form_responses); Copy link opens the forms here
 */
(function () {
  "use strict";
  var ST = window.LumevinaServiceSettings;
  if (!ST) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var call = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() }, body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var lget = function (k) { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  var lset = function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  var day = function (iso) { return iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""; };
  var first = function (n) { return String(n || "").split(" ")[0]; };
  var hex = function () { var a = new Uint8Array(16); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); };
  var siteRoot = function () { return location.origin + location.pathname.replace(/[^/]*$/, ""); };
  var toast = function (msg) {
    var t = document.querySelector(".ch-toast.sf-toast");
    if (!t) { t = document.createElement("div"); t.className = "ch-toast sf-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 3400);
  };

  var api = {
    send: function (c, ids, note, extra) {
      extra = extra || {};
      if (LIVE) return call({ action: "form_request", email: c.email, name: c.name, form_ids: ids, note: note, booking_id: extra.booking || null, addon_ids: extra.addons || [] });
      var batch = hex(), now = new Date().toISOString();
      var picked = (extra.addons || []).map(function (id) { return ST.addons().filter(function (a) { return a.id === id; })[0]; }).filter(Boolean);
      var rows = ids.map(function (id) { var f = ST.form(id); return { token: hex(), batch: batch, email: c.email, name: c.name, form_id: id, form_title: f ? f.title : id, note: note, created_at: now, signed_at: null, declined_at: null,
        for_date: extra.date || null, addons: f && f.addons && picked.length ? picked : null }; });
      lset("lumevina_form_requests", lget("lumevina_form_requests").concat(rows));
      return Promise.resolve({ requests: rows, emailed: false, link: siteRoot() + "#form=" + batch });
    },
    list: function (c) {
      if (LIVE) return Promise.all([call({ action: "form_requests", email: c.email }).then(function (j) { return j.requests || []; }), call({ action: "form_responses", email: c.email, limit: 80 }).then(function (j) { return j.responses || []; })]);
      return Promise.resolve([lget("lumevina_form_requests").filter(function (r) { return r.email === c.email; }).reverse(),
        lget("lumevina_form_responses").filter(function (r) { return String(r.email || "").toLowerCase() === c.email; }).reverse()]);
    }
  };

  /* where this client stands on each form: newest signature, open request, decline */
  var standing = function (data) {
    var reqs = data[0], resps = data[1], out = {};
    ST.forms().forEach(function (f) {
      var signed = resps.filter(function (r) { return r.form_id === f.id; })[0] || null;     /* newest first */
      var open = reqs.filter(function (r) { return r.form_id === f.id && !r.signed_at && !r.declined_at; })[0] || null;
      var declined = reqs.filter(function (r) { return r.form_id === f.id && r.declined_at; })[0] || null;
      var outdated = !!signed && (Number(signed.form_version) || 1) < (Number(f.version) || 1);
      var state = signed && !outdated ? "signed" : open ? "waiting" : signed && outdated ? "resign" : declined && (!signed || declined.declined_at > signed.signed_at) ? "declined" : "none";
      out[f.id] = { form: f, state: state, signed: signed, open: open, declined: declined };
    });
    return out;
  };
  /* she marks a signed form's flagged answers reviewed (before treating) */
  api.review = function (r) {
    if (LIVE && r.id) return call({ action: "form_review", id: r.id });
    lset("lumevina_form_responses", lget("lumevina_form_responses").map(function (x) { if (x.signed_at === r.signed_at && x.form_id === r.form_id) x.reviewed_at = new Date().toISOString(); return x; }));
    return Promise.resolve({ reviewed_at: new Date().toISOString() });
  };
  /* Dec 8 2026: her review of a signed form: proceed / with changes / need more info / postpone / another service, her
     private note, and the form's own provider-only questions (peel used, skin response, guardian present...). Saved on the
     signed form; the client's answers and signature never change. Also used by Settings → Forms (studio-services.js). */
  var DECIDE = [["proceed", "Proceed as planned"], ["modify", "Proceed with changes"], ["more_info", "Need more information"], ["defer", "Postpone"], ["other_service", "Offer another service"]];
  api.saveReview = function (r, rev) {
    if (LIVE && r.id) return call(Object.assign({ action: "form_review", id: r.id }, rev));
    var at = new Date().toISOString(), out = { reviewed_at: at, review_note: rev.note || null, review_decision: rev.decision || null, staff_answers: Object.assign({}, r.staff_answers || {}, rev.staff || {}) };
    lset("lumevina_form_responses", lget("lumevina_form_responses").map(function (x) { if (x.signed_at === r.signed_at && x.form_id === r.form_id) Object.assign(x, out); return x; }));
    return Promise.resolve(out);
  };
  var reviewBox = function (r, onSaved) {
    var mk = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    var wrap = mk("div", "sf-rev"), uid = "rv" + Math.random().toString(36).slice(2, 8);
    if (r.guardian && r.guardian.name) {
      var g = mk("p", "sf-guard", "Under 18 · parent or guardian: " + r.guardian.name + " (" + (r.guardian.relationship || "relationship not given") + ")" + (r.guardian.signed_at ? ", signed " + day(r.guardian.signed_at) : ""));
      wrap.appendChild(g);
      if (/^data:image\/png;base64,/.test(r.guardian.signature_png || "")) { var gi = mk("img", "sf-sig"); gi.src = r.guardian.signature_png; gi.alt = "Signature of " + r.guardian.name; wrap.appendChild(gi); }
    }
    wrap.appendChild(mk("b", "", "Your review (only you see this)"));
    if (r.reviewed_at) wrap.appendChild(mk("span", "sf-rev-done", "✓ Reviewed " + day(r.reviewed_at) + (r.review_decision ? " · " + (DECIDE.filter(function (d) { return d[0] === r.review_decision; })[0] || ["", ""])[1] : "")));
    var dl = mk("div", "sf-rev-opts"); dl.setAttribute("role", "radiogroup"); dl.setAttribute("aria-label", "Your decision");
    DECIDE.forEach(function (d) { var l = mk("label"), c = mk("input"); c.type = "radio"; c.name = uid + "-d"; c.value = d[0]; c.checked = r.review_decision === d[0]; l.append(c, mk("span", "", d[1])); dl.appendChild(l); });
    wrap.appendChild(dl);
    var get = [];
    (r.questions || []).filter(function (q) { return q.staff; }).forEach(function (q, k) {
      var v = (r.staff_answers || {})[q.id], l = mk("label", "", q.label), id = uid + "-" + k;
      if (q.type === "long") { var t = mk("textarea"); t.rows = 2; t.value = v || ""; l.appendChild(t); get.push([q.id, function () { return t.value.trim(); }]); }
      else if (q.type === "yesno" || q.type === "choice" || q.type === "multi") {
        var box2 = mk("div", "sf-rev-opts"), opts = q.type === "yesno" ? [["yes", "Yes"], ["no", "No"]] : (q.options || []).map(function (o) { return [o, o]; });
        opts.forEach(function (o) { var l2 = mk("label"), c2 = mk("input"); c2.type = q.type === "multi" ? "checkbox" : "radio"; c2.name = id; c2.value = o[0];
          c2.checked = Array.isArray(v) ? v.indexOf(o[0]) !== -1 : v === o[0]; l2.append(c2, mk("span", "", o[1])); box2.appendChild(l2); });
        l.appendChild(box2);
        get.push([q.id, function () { var on = [].slice.call(box2.querySelectorAll("input:checked")).map(function (x) { return x.value; }); return q.type === "multi" ? on : on[0] || ""; }]);
      } else if (q.type === "agree") { var c3 = mk("input"); c3.type = "checkbox"; c3.checked = v === true; l.insertBefore(c3, l.firstChild); l.style.display = "flex"; l.style.gap = "0.4rem"; get.push([q.id, function () { return c3.checked; }]); }
      else { var t2 = mk("input"); t2.type = q.type === "date" ? "date" : "text"; t2.value = v || ""; l.appendChild(t2); get.push([q.id, function () { return t2.value.trim(); }]); }
      wrap.appendChild(l);
    });
    var nl = mk("label", "", "Private note: reason, follow-up, what you changed"), na = mk("textarea"); na.rows = 2; na.value = r.review_note || ""; nl.appendChild(na); wrap.appendChild(nl);
    var save = mk("button", "ch-btn sm", r.reviewed_at ? "Update my review" : "Save my review"); save.type = "button";
    save.addEventListener("click", function () {
      var dc = dl.querySelector("input:checked"), staff = {};
      get.forEach(function (x) { staff[x[0]] = x[1](); });
      save.disabled = true; save.textContent = "Saving…";
      api.saveReview(r, { decision: dc ? dc.value : null, note: na.value.trim(), staff: staff }).then(function (j) {
        Object.assign(r, { reviewed_at: j.reviewed_at || new Date().toISOString(), review_note: j.review_note, review_decision: j.review_decision, staff_answers: j.staff_answers || staff });
        toast("Review saved."); if (onSaved) onSaved(r); else { save.disabled = false; save.textContent = "Update my review"; }
      }, function () { save.disabled = false; save.textContent = "Couldn’t save. Try again"; });
    });
    wrap.appendChild(save);
    return wrap;
  };
  window.LumevinaFormReviewBox = reviewBox;
  /* a signed form's answers to show her: not the follow-ups that were skipped, not her own questions */
  window.LumevinaShownAnswers = function (r) { return (r.questions || []).filter(function (q) { return !q.staff && !(q.when && !Object.prototype.hasOwnProperty.call(r.answers || {}, q.id)); }); };
  var flagBox = function (r, i) {
    if (!r || !r.flags || !r.flags.length) return "";
    if (r.reviewed_at) return '<div class="sf-flags is-ok">⚑ ' + r.flags.length + " flagged answer" + (r.flags.length === 1 ? "" : "s") + " · reviewed " + esc(day(r.reviewed_at)) + "</div>";
    return '<div class="sf-flags"><b>⚑ Review before treating</b><ul>' + r.flags.map(function (x) { return "<li><b>" + esc(x.answer) + "</b> · " + esc(x.label) + "</li>"; }).join("") + "</ul>" +
      '<button type="button" class="ch-btn sm sf-reviewed" data-r="' + i + '">I’ve reviewed these</button></div>';
  };
  var LABEL = { signed: "Signed", waiting: "Sent, waiting", resign: "Needs signing again", declined: "Declined", none: "Not signed yet" };
  var stateLine = function (s) {
    return s.state === "signed" ? "Signed " + day(s.signed.signed_at) + (s.signed.signed_name ? " by " + s.signed.signed_name : "")
      : s.state === "waiting" ? "Sent " + day(s.open.created_at) + ", not signed yet"
      : s.state === "resign" ? "Signed version " + (s.signed.form_version || 1) + " on " + day(s.signed.signed_at) + "; you've changed it since"
      : s.state === "declined" ? "Said no thanks " + day(s.declined.declined_at)
      : "Never signed";
  };

  /* a signed form's answers, flagged ones marked, with add-ons and the signature (the chart and a visit's Forms use it) */
  var answersHtml = function (r) {
    var fl = r.flags && r.flags.length ? r.flags : null, flagIds = fl ? fl.map(function (x) { return x.id; }) : [];
    return '<dl class="sf-ans">' + window.LumevinaShownAnswers(r).filter(function (q) { return q.type !== "heading"; }).map(function (q) { var a = (r.answers || {})[q.id], hit = flagIds.indexOf(q.id) !== -1;
      return "<dt" + (hit ? ' class="is-flag"' : "") + ">" + (hit ? "⚑ " : "") + esc(q.type === "initials" ? "Initialed: " + q.label : q.label) + "</dt><dd>" + esc(a === true ? "Agreed" : a === false ? "No" : Array.isArray(a) ? a.join(", ") : a || "—") + "</dd>"; }).join("") +
      ((r.addons || []).length ? "<dt>Add-ons for this visit</dt><dd>" + r.addons.map(function (a) { return esc(a.name) + " ($" + esc(a.price) + "): " + (a.consent ? "consented, initials " + esc(a.initials || "") : "declined"); }).join("<br>") + "</dd>" : "") +
      (r.signature_png ? '<dt>Signature</dt><dd><img src="' + esc(r.signature_png) + '" alt="Signature of ' + esc(r.signed_name || "") + '" class="sf-sig"></dd>' : "") + "</dl>";
  };

  /* after sending (or for forms already sent and not signed yet): the message to text them, ready in Messages.
     Dec 8 2026 (Evelyn): forms are texted to clients. Texting from the server isn't set up, so her phone does it:
     "Text the link" opens Messages with their number and the link written out, ready to send */
  var textScreen = function (box, c, count, visit, r, onDone) {
    var digits = String(c.phone || "").replace(/\D/g, ""), e164 = digits.length === 10 ? "+1" + digits : digits.length === 11 && digits[0] === "1" ? "+" + digits : "";
    var when = visit && visit.date ? new Date(visit.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "";
    var msg = "Hi " + (first(c.name) || "there") + ", here " + (count === 1 ? "is your form" : "are your forms") + " for your appointment" + (when ? " on " + when : "") + ": " + r.link +
      " Please complete " + (count === 1 ? "it" : "them") + " 24 hours before your appointment so I can review your chart. — Evelyn";
    var head = r.resend ? "Text " + esc(first(c.name) || "them") + " the link:" : "<b>" + (LIVE ? (r.emailed ? "Emailed" : "Saved (the email didn't go out)") : "Saved (preview: no email)") + "</b>. Text " + esc(first(c.name) || "them") + " the link too:";
    box.innerHTML = '<div class="sf-sent"><p>' + head + "</p>" +
      '<p class="sf-sms-text">' + esc(msg) + "</p>" +
      '<div class="sf-act">' + (e164 ? '<a class="ch-btn sm sf-sms" href="sms:' + e164 + "?&body=" + encodeURIComponent(msg) + '">Text the link</a>' : '<span class="sf-fine">No mobile number on file: copy the message and text it.</span>') +
      '<button type="button" class="ch-link sf-copy-msg">Copy message</button><button type="button" class="ch-link sf-fin">Done</button></div></div>';
    box.hidden = false;
    box.querySelector(".sf-copy-msg").onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(msg) : Promise.reject()).then(function () { toast("Copied. Paste it in a text."); }, function () { window.prompt("Copy this message", msg); }); };
    box.querySelector(".sf-fin").onclick = function () { if (onDone) onDone(true); };
    box.onclick = null; box.onchange = null;
    if (!r.resend) document.dispatchEvent(new CustomEvent("lumevina:forms-changed"));
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  /* ── the checklist ── */
  var picker = function (box, c, services, onDone, visit) {
    visit = visit || {};
    box.innerHTML = '<p class="ch-none">Loading their forms…</p>';
    api.list(c).then(function (data) {
      var st = standing(data), live = ST.forms().filter(ST.isLive);
      var needed = {}; (services || []).forEach(function (sid) { ST.formsFor(sid).forEach(function (f) { needed[f.id] = 1; }); });
      if (!live.length) { box.innerHTML = '<p class="ch-none">No live forms yet. In Settings → Forms, Preview and Approve the ones you want to use.</p>'; return; }
      var f1 = first(c.name) || "them";
      var resps = data[1], isPro = (services || []).some(function (id) { return /^procell/.test(id); });
      /* a form asked every visit (ProCell consent) is ticked for each visit of its services, even when signed before */
      /* ...unless it's already signed for THIS visit (at its booking, from a link sent for it, or for its date): then it
         isn't ticked again, and the line says so (it used to look unsigned for a visit they had just signed for) */
      var signedHere = function (f) {
        if (!visit.booking && !visit.date) return null;
        return resps.filter(function (r) {
          return r.form_id === f.id && (Number(r.form_version) || 1) >= (Number(f.version) || 1) &&
            ((visit.booking && (r.booking_id === visit.booking || r.for_booking === visit.booking)) || (visit.date && r.for_date && String(r.for_date) === String(visit.date)));
        })[0] || null;
      };
      var forThisVisit = function (f) { var s = st[f.id]; return needed[f.id] && !f.declinable && (f.everyVisit ? !signedHere(f) : s.state === "none" || s.state === "resign"); };
      var adds = ST.addons ? ST.addons().filter(function (a) { return a.status === "live"; }) : [];
      box.innerHTML = '<ul class="sf-pick-list">' + live.map(function (f) {
        var s = st[f.id], on = forThisVisit(f);
        var latest = resps.filter(function (r) { return r.form_id === f.id; })[0];
        return '<li class="is-' + s.state + '"><label><input type="checkbox" value="' + esc(f.id) + '"' + (on ? " checked" : "") + '><span><b>' + esc(f.title) + "</b>" +
          (needed[f.id] ? '<em class="sf-tag">For this visit</em>' : "") + (f.declinable ? '<em class="sf-tag is-opt">Optional</em>' : "") +
          (latest && latest.flags && latest.flags.length && !latest.reviewed_at ? '<em class="sf-tag is-flag">⚑ ' + latest.flags.length + " to review</em>" : "") +
          '<small>' + esc(f.everyVisit && needed[f.id] && signedHere(f) ? "Signed for this visit " + day(signedHere(f).signed_at) + (signedHere(f).signed_name ? " by " + signedHere(f).signed_name : "")
            : stateLine(s) + (f.everyVisit && s.state === "signed" ? (needed[f.id] && (visit.booking || visit.date) ? " · not signed for this visit yet" : " · asked again each visit") : "")) + "</small></span></label>" +
          '<button type="button" class="ch-link sf-prev" data-prev="' + esc(f.id) + '">Preview</button>' + flagBox(latest, resps.indexOf(latest)) + "</li>";
      }).join("") + "</ul>" +
        (adds.length ? '<div class="sf-addons" hidden><b>Add-ons for this visit</b><small class="sf-fine">Ticked add-ons go in the consent form: the client reads each one’s risks, aftercare and price and consents with their initials, or says not today.</small>' +
          adds.map(function (a) {
            var no = isPro && !a.procell;
            return '<label data-group="' + esc(a.group || "") + '"' + (no ? ' class="is-no"' : "") + '><input type="checkbox" value="' + esc(a.id) + '"' + (no ? " disabled" : "") + '><span>' + esc(a.name) + " · " + (a.price ? "$" + esc(a.price) : "included") +
              (no ? " · not on the same day as ProCell" : "") + "</span></label>";
          }).join("") + "</div>" : "") +
        '<label class="sf-l">A note for ' + esc(f1) + ' (optional, shown above the first form)<textarea class="sf-note" rows="2" placeholder="e.g. Please have these done before Thursday."></textarea></label>' +
        '<div class="sf-act">' + (onDone ? '<button type="button" class="ch-link sf-cancel">Cancel</button>' : "") + '<button type="button" class="ch-btn sm sf-send">Send selected forms</button></div>' +
        '<p class="sf-fine">One email, one private link: they fill in and sign each on their phone. Signed forms show in their chart.</p>';
      var addBox = box.querySelector(".sf-addons");
      var syncAdd = function () {
        if (!addBox) return;
        var ticked = Array.prototype.map.call(box.querySelectorAll(".sf-pick-list input:checked"), function (x) { return ST.form(x.value); }).filter(function (f) { return f && f.addons; });
        addBox.hidden = !ticked.length;
        /* an acne visit's forms offer the acne steps; her other forms offer her usual add-ons (Dec 8 2026) */
        var groupsOn = {}; ticked.forEach(function (f) { groupsOn[f.steps || ""] = 1; });
        Array.prototype.forEach.call(addBox.querySelectorAll("label[data-group]"), function (l) { var on = !!groupsOn[l.getAttribute("data-group")]; l.hidden = !on; if (!on) l.querySelector("input").checked = false; });
      };
      box.onchange = syncAdd; syncAdd();
      box.onclick = function (e) {
        var b = e.target.closest("button"); if (!b) return;
        if (b.classList.contains("sf-reviewed")) {
          var rr = resps[+b.getAttribute("data-r")]; b.disabled = true;
          api.review(rr).then(function (j) { rr.reviewed_at = j.reviewed_at || new Date().toISOString(); toast("Marked reviewed."); picker(box, c, services, onDone, visit); document.dispatchEvent(new CustomEvent("lumevina:forms-changed")); }, function () { b.disabled = false; toast("Couldn’t save that just now."); });
          return;
        }
        if (b.hasAttribute("data-prev")) { var pf = ST.form(b.getAttribute("data-prev")); if (pf && window.LumevinaFormPreview) window.LumevinaFormPreview(pf); return; }
        if (b.classList.contains("sf-cancel")) { if (onDone) onDone(false); return; }
        if (b.classList.contains("sf-send")) {
          var ids = Array.prototype.map.call(box.querySelectorAll(".sf-pick-list input:checked"), function (x) { return x.value; });
          if (!ids.length) { toast("Tick at least one form."); return; }
          var note = box.querySelector(".sf-note").value.trim();
          var addonIds = addBox && !addBox.hidden ? Array.prototype.map.call(addBox.querySelectorAll("input:checked"), function (x) { return x.value; }) : [];
          b.disabled = true; b.textContent = "Sending…";
          api.send(c, ids, note, { booking: visit.booking || null, date: visit.date || null, addons: addonIds }).then(function (r) {
            /* Dec 8 2026 (Evelyn): forms are texted to clients. Texting from the server isn't set up, so her phone does it:
               "Text the link" opens Messages with their number and the link written out, ready to send */
            if (r && r.link) { textScreen(box, c, ids.length, visit, r, onDone); return; }
            toast(LIVE ? (r.emailed ? "Sent " + ids.length + (ids.length === 1 ? " form" : " forms") + ". " + (first(c.name) || "They") + " will get an email with the link." : "Saved, but the email didn't go out. Use Copy link in their chart to text it.") : "Sent (preview: no email). Copy link in their chart opens it as the client.");
            if (onDone) onDone(true);
            document.dispatchEvent(new CustomEvent("lumevina:forms-changed"));
          }, function () { b.disabled = false; b.textContent = "Send selected forms"; toast("Couldn't send just now."); });
        }
      };
    }, function () { box.innerHTML = '<p class="ch-none">Couldn’t load their forms just now.</p>'; });
  };

  /* Dec 17 2026 (Evelyn): the appointment's Forms button used to open the send-a-form checklist, so what a client had
     filled in was never in front of her before work. Now it opens THIS VISIT's forms: a one-line status, each signed
     form with its flagged answers up top ("See all answers" for the rest, her review under it), what's still needed with
     one button to send it, and the old checklist behind "Send a different form". */
  var visitView = function (body, c, services, when, booking) {
    body.innerHTML = '<p class="ch-none">Loading their forms…</p>';
    var mk = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    api.list(c).then(function (data) {
      var resps = data[1], st = standing(data);
      var needed = {}; (services || []).forEach(function (sid) { ST.formsFor(sid).forEach(function (f) { needed[f.id] = 1; }); });
      var here = function (r) { return !!((booking && (r.booking_id === booking || r.for_booking === booking)) || (when && r.for_date && String(r.for_date) === String(when))); };
      var picked = {}, shown = [];
      resps.filter(here).forEach(function (r) { if (!picked[r.form_id]) { picked[r.form_id] = "here"; shown.push(r); } });          /* signed for THIS visit */
      resps.forEach(function (r) { if (!picked[r.form_id] && needed[r.form_id]) { picked[r.form_id] = "before"; shown.push(r); } });  /* newest earlier copy of a form that goes with it */
      var flagged = function (r) { return !!(r.flags && r.flags.length && !r.reviewed_at); };
      shown = shown.map(function (r, i) { return [r, i]; }).sort(function (x, y) { return (flagged(y[0]) ? 1 : 0) - (flagged(x[0]) ? 1 : 0) || x[1] - y[1]; }).map(function (x) { return x[0]; });
      var missing = ST.forms().filter(function (f) { return ST.isLive(f) && needed[f.id] && !f.declinable && (!picked[f.id] || (f.everyVisit && picked[f.id] !== "here" && (booking || when))); });
      var unrev = shown.filter(flagged).length, f1 = first(c.name) || "They";
      /* sent and not signed yet: the open request's link can be texted again; the rest still need sending */
      var unsent = missing.filter(function (f) { return !st[f.id].open; }), openLink = missing.map(function (f) { return st[f.id].open; }).filter(Boolean).map(function (o) { return o.batch || o.token; })[0];
      var banner = unrev ? ["is-flag", "⚑ " + unrev + (unrev === 1 ? " form has" : " forms have") + " answers to review before treating"]
        : missing.length ? ["is-wait", "Waiting on " + missing.length + (missing.length === 1 ? " form" : " forms") + " from " + f1]
        : shown.length ? ["is-ok", "✓ All signed. Nothing flagged."]
        : ["is-none", "No forms go with this visit."];
      body.innerHTML = '<p class="sv-banner ' + banner[0] + '">' + esc(banner[1]) + "</p>" +
        (shown.length ? '<ul class="sv-list">' + shown.map(function (r, i) {
          var fl = r.flags && r.flags.length ? r.flags : null, old = ST.form(r.form_id) && (Number(r.form_version) || 1) < (Number(ST.form(r.form_id).version) || 1);
          return '<li class="sv-card' + (flagged(r) ? " is-flag" : "") + '"><div class="sv-head"><b>' + esc(r.form_title) + "</b><span>Signed " + esc(day(r.signed_at)) + (r.signed_name ? " by " + esc(r.signed_name) : "") +
            (picked[r.form_id] === "here" ? "" : " · from an earlier visit") + (old ? " · older version" : "") + "</span></div>" +
            flagBox(r, resps.indexOf(r)) + '<button type="button" class="sv-more" data-i="' + i + '" aria-expanded="false">See all answers</button><div class="sv-detail" hidden></div></li>';
        }).join("") + "</ul>" : "") +
        (missing.length ? '<p class="sv-sub">Still needed</p><ul class="sv-need">' + missing.map(function (f) { return "<li><b>" + esc(f.title) + "</b><span>" + esc(stateLine(st[f.id])) + "</span></li>"; }).join("") + "</ul>" +
          /* Dec 18 2026 (Evelyn): clients said they'd filled in their form when it was the general pre-visit form from the
             booking emails (a separate form, the "Form ✓" on the appointment). Say so here, so the two aren't mixed up. */
          (c.intake ? '<p class="sv-note">' + esc(f1) + " filled in the general pre-visit form from the booking emails. " + (missing.length === 1 ? "This form is separate" : "These forms are separate") + (unsent.length ? " and hasn’t been sent to " + esc(f1 === "They" ? "them" : f1) + " yet." : ".") + "</p>" : "") +
          (unsent.length ? '<button type="button" class="ch-btn sv-send">Send ' + esc(unsent.length === 1 ? "this form" : "these " + unsent.length + " forms") + " to " + esc(f1 === "They" ? "them" : f1) + "</button>"
            : '<button type="button" class="ch-btn sv-resend">Text ' + esc(f1 === "They" ? "them" : f1) + " the link again</button>") : "") +
        '<button type="button" class="ch-link sv-other">Send a different form</button><div class="sv-pick" hidden></div>';
      var pick = body.querySelector(".sv-pick"), openPick = function () {
        pick.hidden = false;
        picker(pick, c, services, function () { pick.hidden = true; visitView(body, c, services, when, booking); }, { booking: booking || null, date: when || null });
        pick.scrollIntoView({ behavior: "smooth", block: "nearest" });
      };
      var back = function () { pick.hidden = true; visitView(body, c, services, when, booking); };
      /* one tap: send what's still needed for this visit, then the text to send them (it used to open the checklist first) */
      var send = body.querySelector(".sv-send");
      if (send) send.onclick = function () {
        var ids = unsent.map(function (f) { return f.id; });
        send.disabled = true; send.textContent = "Sending…";
        api.send(c, ids, "", { booking: booking || null, date: when || null, addons: [] }).then(function (r) {
          send.style.display = "none";
          if (r && r.link) return textScreen(pick, c, ids.length, { date: when }, r, back);
          toast(r && r.emailed ? "Sent. " + f1 + " will get an email with the link." : "Saved, but the email didn't go out."); back();
        }, function () { send.disabled = false; send.textContent = "Send again"; toast("Couldn't send just now."); });
      };
      var resend = body.querySelector(".sv-resend");
      if (resend) resend.onclick = function () { resend.style.display = "none"; textScreen(pick, c, missing.length, { date: when }, { link: siteRoot() + "#form=" + openLink, resend: true }, back); };
      body.querySelector(".sv-other").onclick = openPick;
      body.onclick = function (e) {
        var rb = e.target.closest("button"); if (!rb || rb.closest(".sv-pick")) return;
        if (rb.classList.contains("sf-reviewed")) {
          var rr = resps[+rb.getAttribute("data-r")]; rb.disabled = true;
          api.review(rr).then(function (j) { rr.reviewed_at = j.reviewed_at || new Date().toISOString(); toast("Marked reviewed."); document.dispatchEvent(new CustomEvent("lumevina:forms-changed")); visitView(body, c, services, when, booking); },
            function () { rb.disabled = false; toast("Couldn’t save that just now."); });
          return;
        }
        if (rb.classList.contains("sv-more")) {
          var card = rb.closest(".sv-card"), det = card.querySelector(".sv-detail"), r2 = shown[+rb.getAttribute("data-i")], opening = det.hidden;
          if (opening && !det.firstChild) { det.innerHTML = answersHtml(r2); det.appendChild(reviewBox(r2, function () { visitView(body, c, services, when, booking); document.dispatchEvent(new CustomEvent("lumevina:forms-changed")); })); }
          det.hidden = !opening; rb.setAttribute("aria-expanded", String(opening)); rb.textContent = opening ? "Hide answers" : "See all answers";
        }
      };
    }, function () { body.innerHTML = '<p class="ch-none">Couldn’t load their forms just now.</p>'; });
  };

  var sheet = function (c, services, when, booking) {
    var back = document.createElement("div"), sh = document.createElement("div");
    back.className = "fp-back"; sh.className = "fp-box sf-sheet"; sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true"); sh.tabIndex = -1;
    sh.innerHTML = '<button type="button" class="fp-x" aria-label="Close">×</button><p class="fp-kick">Forms for this visit' + (when ? " · " + esc(day(when + "T12:00:00")) : "") + '</p><h2 class="fp-title">' + esc(c.name || c.email) + '</h2><div class="sf-body"></div>';
    var close = function () { back.remove(); sh.remove(); };
    back.addEventListener("click", close); sh.querySelector(".fp-x").addEventListener("click", close);
    document.body.append(back, sh); sh.focus();
    visitView(sh.querySelector(".sf-body"), c, services, when, booking);
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".ap-forms"); if (!b) return;
    sheet({ email: String(b.getAttribute("data-email") || "").toLowerCase(), name: b.getAttribute("data-name") || "", phone: b.getAttribute("data-phone") || "", intake: b.getAttribute("data-intake") === "1" }, String(b.getAttribute("data-services") || "").split(",").filter(Boolean), b.getAttribute("data-date"), b.getAttribute("data-booking") || "");
  });

  /* ── in the chart ── */
  var cur = null, box = null, data = [[], []], picking = false, openResp = -1;
  var perms = function (resps) {
    var mr = resps.filter(function (r) { return (r.questions || []).some(function (q) { return q.id === "uses"; }); })[0];
    var reqs = data[0], dec = reqs.filter(function (r) { return r.declined_at && /model/i.test(r.form_title || ""); })[0];
    if (!mr && !dec) return '<div class="ch-card sf-perm is-none"><b>Photo &amp; marketing permission</b><p>No Model Release on file: keep everything private.</p></div>';
    if (dec && (!mr || dec.declined_at > mr.signed_at)) return '<div class="ch-card sf-perm is-no"><b>Photo &amp; marketing permission</b><p>Declined ' + esc(day(dec.declined_at)) + ". Don’t post anything.</p></div>";
    var a = mr.answers || {}, uses = Array.isArray(a.uses) ? a.uses : [];
    var minor = /under 18/i.test(String(a.adult || ""));
    return '<div class="ch-card sf-perm is-yes"><b>Photo &amp; marketing permission</b><span class="sf-perm-d">Model Release signed ' + esc(day(mr.signed_at)) + (minor ? " · under 18, guardian: " + esc(a.guardian_name || "—") : "") + "</span>" +
      '<ul class="sf-perm-list">' + (uses.length ? uses.map(function (u) { return '<li class="ok">' + esc(u) + "</li>"; }).join("") : '<li class="no">No uses chosen</li>') + "</ul>" +
      '<p class="sf-perm-meta"><b>Name:</b> ' + esc(a.name_use || "Don’t use my name") + " · <b>Before posting:</b> " + esc(a.approve_each || "Show me each photo first") + (a.avoid ? " · <b>Avoid:</b> " + esc(a.avoid) : "") + "</p>" +
      '<p class="sf-fine">Chart photos and notes stay private unless a use above covers them.</p></div>';
  };
  var paint = function () {
    if (!box || !cur) return;
    var st = standing(data), resps = data[1], f = first(cur.name) || "them";
    var groups = { waiting: [], resign: [], declined: [] };
    Object.keys(st).forEach(function (id) { var s = st[id]; if (groups[s.state] && ST.isLive(s.form)) groups[s.state].push(s); });
    var line = function (s, cls, extra) { return '<li class="' + cls + '"><b>' + esc(s.form.title) + "</b><span>" + esc(stateLine(s)) + "</span>" + (extra || "") + "</li>"; };
    box.innerHTML = '<div class="ch-sec-h"><h3>Forms</h3><button type="button" class="ch-btn ghost sm sf-open">' + (picking ? "Close" : "Send forms") + "</button></div>" +
      (picking ? '<div class="ch-card sf-pick"></div>' : "") +
      perms(resps) +
      (groups.waiting.length || groups.resign.length || groups.declined.length ? '<ul class="sf-list">' +
        groups.waiting.map(function (s) { return line(s, "sf-wait", '<button type="button" class="ch-link sf-copy" data-token="' + esc(s.open.batch || s.open.token || "") + '">Copy link</button>'); }).join("") +
        groups.resign.map(function (s) { return line(s, "sf-resign"); }).join("") +
        groups.declined.map(function (s) { return line(s, "sf-decl"); }).join("") + "</ul>" : "") +
      (resps.length ? '<p class="sf-sub">Signed copies</p><ul class="sf-list">' + resps.map(function (r, i) {
        var F = ST.form(r.form_id), old = F && (Number(r.form_version) || 1) < (Number(F.version) || 1);
        var fl = r.flags && r.flags.length ? r.flags : null, flagIds = fl ? fl.map(function (x) { return x.id; }) : [];
        return '<li class="sf-done"><b>' + esc(r.form_title) + (old ? ' <em class="sf-tag is-old">older version</em>' : "") + (fl && !r.reviewed_at ? ' <em class="sf-tag is-flag">⚑ ' + fl.length + " to review</em>" : "") + '</b><span>Signed ' + esc(day(r.signed_at)) + (r.signed_name ? " by " + esc(r.signed_name) : "") + " · version " + esc(r.form_version || 1) + (r.for_date ? " · for the visit on " + esc(day(r.for_date + "T12:00:00")) : "") + "</span>" +
          flagBox(r, i) +
          '<button type="button" class="ch-link sf-view" data-i="' + i + '">' + (openResp === i ? "Hide" : "View") + "</button>" +
          (openResp === i ? answersHtml(r) : "") + "</li>";
      }).join("") + "</ul>" : '<p class="ch-none">Nothing signed yet. Forms they sign when booking show here too.</p>');
    if (picking) picker(box.querySelector(".sf-pick"), cur, [], function () { picking = false; refresh(); });
    /* the open signed copy: her review under it */
    if (openResp >= 0 && resps[openResp]) { var li = box.querySelectorAll(".sf-done")[openResp]; if (li) li.appendChild(reviewBox(resps[openResp], function () { paint(); })); }
  };
  var refresh = function () { if (!cur) return; api.list(cur).then(function (d) { data = d; paint(); }, function () { paint(); }); };
  var startPick = function () { picking = true; paint(); if (box) box.scrollIntoView({ behavior: "smooth", block: "start" }); };

  document.addEventListener("lumevina:chart-opened", function (e) {
    var d = e.detail || {};
    cur = { email: d.email, name: d.name }; picking = false; openResp = -1; data = [[], []];
    box = document.querySelector("#client-chart #ch-forms") || document.querySelector("#ch-forms");
    if (!box) return;
    if (!box._wired) {
      box._wired = true;
      box.addEventListener("click", function (ev) {
        var b = ev.target.closest("button"); if (!b || b.closest(".sf-pick")) return;
        if (b.classList.contains("sf-open")) { picking = !picking; return paint(); }
        if (b.classList.contains("sf-view")) { var i = +b.getAttribute("data-i"); openResp = openResp === i ? -1 : i; return paint(); }
        if (b.classList.contains("sf-reviewed")) {
          var rv = data[1][+b.getAttribute("data-r")]; if (!rv) return; b.disabled = true;
          api.review(rv).then(function (j) { rv.reviewed_at = j.reviewed_at || new Date().toISOString(); toast("Marked reviewed."); paint(); }, function () { b.disabled = false; toast("Couldn’t save that just now."); });
          return;
        }
        if (b.classList.contains("sf-copy")) {
          var link = siteRoot() + "#form=" + b.getAttribute("data-token");
          (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { toast("Link copied. Text it to them if the email went astray."); }, function () { window.prompt("Copy this link", link); });
        }
      });
    }
    paint(); refresh();
  });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".ch-sendform")) startPick(); });
  document.addEventListener("lumevina:forms-changed", refresh);

  window.LumevinaClientForms = { standing: standing, list: api.list };
})();
