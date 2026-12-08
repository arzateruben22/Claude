/* Lumevina — dashboard: Deposits and Forms (Settings)
 *
 * Deposits   every bookable service, grouped like the menu: switch a deposit
 *            on or off and set its amount. Saved as she types (on change), and
 *            the website charges it from then on. "Menu amount" puts back the
 *            deposit from js/services.js.
 * Forms      her intake questions, waivers and consent forms: a title, the
 *            kind, an intro (the waiver or consent wording), questions (short
 *            answer, paragraph, yes/no, one choice, several choices, a tick to
 *            agree, a date; each can be required), and whether it asks for a
 *            signature. She picks which services each form goes with. Below,
 *            what clients filled in and signed, newest first.
 *
 * Everything is stored by js/service-settings.js (this browser in the demo;
 * the site_settings row "service_settings" once live).
 */
(function () {
  "use strict";

  var ST = window.LumevinaServiceSettings, SV = window.LUMEVINA_SERVICES;
  var depCard = document.getElementById("deposits-card"), formCard = document.getElementById("forms-card");
  var addCard = document.getElementById("addons-card");
  if (!ST || !SV || (!depCard && !formCard)) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = ST.live;

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var money = function (d) { d = Number(d) || 0; return "$" + (d % 1 ? d.toFixed(2) : d); };
  var KIND = { intake: "Intake questions", waiver: "Waiver", consent: "Consent form" };
  var TYPES = [["short", "Short answer"], ["long", "Paragraph"], ["yesno", "Yes / no"], ["choice", "One choice"], ["multi", "Several choices"], ["agree", "Tick to agree"], ["initials", "Initial beside a statement"], ["heading", "Section of text (no answer)"], ["date", "Date"]];

  /* the bookable services, grouped like the menu */
  var groups = function () {
    var out = [];
    SV.menu.forEach(function (g) {
      /* a deleted service isn't in its group: it's under "Deleted" at the bottom */
      var items = SV.all.filter(function (s) { return s.sector === g.key && !(ST.isDeleted && ST.isDeleted(s.id)); });
      if (items.length) out.push({ name: g.group, items: items });
    });
    return out;
  };
  var saveNote = function (node) {
    var s = ST.saveStatus();
    node.setAttribute("data-state", s || "");
    node.textContent = !LIVE ? "Saved on this device (demo)." : s === "saving" ? "Saving…" : s === "saved" ? "✓ Saved. It's on the website now (refresh the site to see it)." :
      s === "no_key" ? "Add your studio key (Lumevina Studio, above) to save this for the website." : s === "failed" ? "Didn't save. Check the connection and change it again." : "";
  };

  /* ═══ Deposits ═══ */
  if (depCard) {
    var depMsg = depCard.querySelector(".ss-msg"), depList = depCard.querySelector(".ss-dep");
    /* the Wording boxes that are open, what's typed in them, and which were just saved: kept across redraws */
    var WOPEN = {}, WDRAFT = {}, WSAVED = {};
    var paintDeposits = function () {
      depList.textContent = "";
      groups().forEach(function (g) {
        var sec = el("details", "ss-group"); sec.open = false;
        var off = g.items.filter(function (s) { return (ST.serviceEdit(s.id) || {}).hidden; }).length;
        sec.appendChild(el("summary", "", g.name + " · " + g.items.length + " services" + (off ? " · " + off + " off online" : "")));
        g.items.forEach(function (s) {
          var row = el("div", "ss-dep-row"), dep = ST.deposit(s.id), menu = ST.menuDeposit(s.id);
          var name = el("div", "ss-dep-name");
          name.appendChild(el("strong", "", s.name));
          var orig = ST.menuService ? ST.menuService(s.id) : {}, ed = ST.serviceEdit ? ST.serviceEdit(s.id) : {};
          var changed = ed.price != null || ed.min != null || ST.isCustom(s.id);
          name.appendChild(el("span", "", changed ? "Original: " + money(orig.price) + (orig.min ? " · " + orig.min + " min" : "") + " · " + money(menu) + " deposit" : (s.from ? "Price is the lowest option" : "")));
          /* her price and length */
          var pr = el("label", "ss-amt"), prIn = el("input");
          prIn.type = "number"; prIn.min = "0"; prIn.step = "1"; prIn.inputMode = "decimal"; prIn.value = String(s.price);
          prIn.setAttribute("aria-label", "Price for " + s.name + ", in dollars");
          pr.append(el("span", "", "Price $"), prIn);
          prIn.addEventListener("change", function () {
            var v = Math.max(0, Math.min(10000, Number(prIn.value) || 0));
            prIn.value = String(v);
            ST.setService(s.id, { price: v });
          });
          var mn = el("label", "ss-amt"), mnIn = el("input");
          mnIn.type = "number"; mnIn.min = "15"; mnIn.max = "480"; mnIn.step = "5"; mnIn.inputMode = "numeric"; mnIn.value = s.min ? String(s.min) : "";
          mnIn.setAttribute("aria-label", "Length of " + s.name + ", in minutes");
          mn.append(el("span", "", "Length"), mnIn, el("span", "", "min"));
          mnIn.addEventListener("change", function () {
            var v = Math.round(Number(mnIn.value) || 0);
            if (v < 15 || v > 480) { mnIn.value = s.min ? String(s.min) : ""; return; }
            ST.setService(s.id, { min: v });
          });
          var vis = el("label", "ss-tog"), visCb = el("input"); visCb.type = "checkbox"; visCb.checked = !ed.hidden;
          vis.append(visCb, el("span", "", "Online"));
          visCb.addEventListener("change", function () { ST.setService(s.id, { hidden: !visCb.checked }); });
          var tog = el("label", "ss-tog"), cb = el("input"); cb.type = "checkbox"; cb.checked = dep > 0;
          tog.append(cb, el("span", "", "Deposit"));
          var amt = el("label", "ss-amt"), inp = el("input");
          inp.type = "number"; inp.min = "0"; inp.step = "1"; inp.inputMode = "decimal"; inp.value = dep > 0 ? String(dep) : ""; inp.placeholder = "0";
          inp.disabled = !cb.checked; inp.setAttribute("aria-label", "Deposit for " + s.name + ", in dollars");
          amt.append(el("span", "", "$"), inp);
          cb.addEventListener("change", function () {
            if (cb.checked) { var v = Number(inp.value) || menu || 20; inp.value = String(v); inp.disabled = false; ST.setDeposit(s.id, v); inp.focus(); }
            else { inp.disabled = true; ST.setDeposit(s.id, 0); }
          });
          inp.addEventListener("change", function () {
            var v = Math.max(0, Math.min(5000, Number(inp.value) || 0));
            if (v > s.price) v = s.price;
            inp.value = v ? String(v) : "";
            if (!v) { cb.checked = false; inp.disabled = true; }
            ST.setDeposit(s.id, v);
          });
          /* her wording (Dec 8 2026): opens filled in with what the website shows now, so she edits rather than retypes; stays
             open with her text through saves and redraws (drafts below); tells her where each piece shows and when it's saved */
          var wb = el("button", "crm-plan-btn", "Wording"); wb.type = "button";
          var wbox = el("div", "ss-wording"); wbox.hidden = true;
          var openWording = function () {
            wbox.textContent = "";
            var host = s.parent || s.id, hostEd = ST.serviceEdit(host) || {}, own = ST.serviceEdit(s.id) || {};
            var orig = ST.menuWording(s.id), hostOrig = ST.menuWording(host);
            var isOpt = !!s.parent;
            /* an option has its OWN short and full description (Dec 8 2026). They used to be the heading's, shared by every
               option under it, so editing the Custom package changed the Advanced one too. What an option inherits when it has
               none of its own: the heading's full description plus its extra line. */
            /* the heading's own text exactly as the website shows it (ST.headText: never one of its options' text) */
            var ht = isOpt && ST.headText ? ST.headText(host) : { desc: "", about: "" };
            var inherited = isOpt ? [ht.about || "", orig.extra || ""].filter(Boolean).join("\n\n") : "";
            var hostDesc = ht.desc || "";
            var cur = { name: own.name || orig.name || "", note: hostEd.note === "none" ? "" : hostEd.note != null ? hostEd.note : (hostOrig.note || ""),
              desc: isOpt ? (own.desc || orig.ownDesc || "") : (hostEd.desc || hostOrig.desc || ""),
              about: isOpt ? (own.about || orig.ownAbout || inherited) : (hostEd.about || hostOrig.about || "") };
            if (isOpt) cur.hdesc = hostDesc;
            /* the draft remembers WHICH fields she typed in (d.__t). Everything else follows the site, so when another box
               changes the shared tag or heading line, this box shows the new one instead of quietly putting the old one back */
            var d = WDRAFT[s.id] || (WDRAFT[s.id] = { __t: {} });
            Object.keys(cur).forEach(function (k) { if (!d.__t[k]) d[k] = cur[k]; });
            var differs = function (k) { return !!d.__t[k] && String(d[k] || "") !== String(cur[k] || ""); };
            var dirty = function () { return Object.keys(cur).some(differs); };
            var hostName = (hostOrig && hostOrig.name) || "";
            wbox.appendChild(el("p", "ss-wtitle", "Wording for " + (own.name || orig.name || s.name)));
            var status = el("p", "ss-wstatus"); status.setAttribute("role", "status");
            var field = function (key, label, where, long) {
              var lab = el("label", "ss-wfield"), inp = el(long ? "textarea" : "input");
              if (!long) inp.type = "text"; else inp.rows = 3;
              inp.value = d[key] || "";
              /* long text grows with what's in it, so the whole description is visible while she edits */
              var grow = function () { if (!long) return; inp.style.height = "auto"; inp.style.height = Math.min(900, Math.max(76, inp.scrollHeight + 2)) + "px"; };
              if (long) setTimeout(grow, 0);
              inp.addEventListener("input", function () { d[key] = inp.value; d.__t[key] = 1; grow(); mark(); });
              var head = el("span", "ss-wlabel"); head.append(el("b", "", label), el("small", "", where));
              lab.append(head, inp); wbox.appendChild(lab); return inp;
            };
            if (isOpt) {
              var myName = own.name || orig.name || s.name;
              wbox.appendChild(el("p", "ss-wgroup", "This option only"));
              field("name", "Name", "The same everywhere: the menu, the pop-up, the booking page, confirmations and receipts");
              field("desc", "Short description (optional)", "Under “" + myName + "” on the menu. Only this option.", true);
              field("about", "Full description", "The pop-up when a client taps “" + myName + "”. Only this option: the others keep their own. A blank line starts a new paragraph.", true);
              wbox.appendChild(el("p", "ss-wgroup", "The heading “" + hostName + "” (above all its options)"));
              field("note", "Small tag", "Beside “" + hostName + "” on the menu, e.g. New or Save $400. Leave empty for none.");
              field("hdesc", "Line under the heading (optional)", "Under “" + hostName + "”, above its options. Leave empty for none.", true);
            } else {
              field("name", "Name", "Booking page, confirmations, receipts and the menu");
              field("note", "Small tag", "Beside the name on the menu, e.g. New. Leave empty for none.");
              field("desc", "Short description", "Under the name on the menu", true);
              field("about", "Full description", "The pop-up when a client taps it. A blank line starts a new paragraph.", true);
            }
            var save = el("button", "bk-export", "Save wording"); save.type = "button";
            var close = el("button", "crm-plan-btn", "Close"); close.type = "button";
            var back = el("button", "crm-plan-btn ss-wback", "Put back the original wording"); back.type = "button";
            var mark = function () {
              var dd = dirty();
              status.setAttribute("data-state", dd ? "dirty" : "");
              status.textContent = dd ? "Not saved yet: tap Save wording." : "";
              save.disabled = !dd;
            };
            /* store only what differs from the original menu, so "put back" and future menu updates stay clean */
            var keep = function (v, o) { v = String(v || "").trim(); return v && v !== String(o || "").trim() ? v : null; };
            save.addEventListener("click", function () {
              var v = JSON.parse(JSON.stringify(d)), noteVal = String(v.note || "").trim();
              delete WDRAFT[s.id]; WSAVED[s.id] = Date.now();
              /* one save for both (the option and its heading): an emptied tag is stored as "none" so the original doesn't come back */
              var notePatch = noteVal === String(hostOrig.note || "").trim() ? null : (noteVal || "none");
              /* ONLY the fields she changed in this box are written (Dec 8 2026). Each option's box shows the heading's tag
                 and line too; writing every field meant saving one box put back the old tag another box had just changed. */
              var ch = function (k) { return !!v.__t[k] && String(v[k] || "") !== String(cur[k] || ""); };
              var mine = {}, heading = {};
              if (ch("name")) mine.name = keep(v.name, orig.name);
              if (isOpt) {
                if (ch("desc")) mine.desc = keep(v.desc, orig.ownDesc);
                if (ch("about")) mine.about = keep(v.about, orig.ownAbout || inherited);
                if (ch("note")) heading.note = notePatch;
                var hd = String(v.hdesc || "").trim();
                if (ch("hdesc")) heading.desc = hd ? (hd === String(hostOrig.desc || "").trim() ? null : hd) : "none";
              } else {
                if (ch("desc")) mine.desc = keep(v.desc, hostOrig.desc);
                if (ch("about")) mine.about = keep(v.about, hostOrig.about);
                if (ch("note")) mine.note = notePatch;
              }
              var list = []; if (Object.keys(mine).length) list.push([s.id, mine]); if (Object.keys(heading).length) list.push([host, heading]);
              if (list.length) ST.setServices(list);
              if (document.body.contains(wbox)) openWording();
            });
            close.addEventListener("click", function () {
              if (dirty() && close.dataset.arm !== "1") { close.dataset.arm = "1"; close.textContent = "Close without saving?"; return; }
              delete WDRAFT[s.id]; delete WOPEN[s.id]; wbox.hidden = true;
            });
            back.addEventListener("click", function () {
              if (back.dataset.arm !== "1") { back.dataset.arm = "1"; back.textContent = "Tap again to put back the original"; return; }
              /* an option: its own wording only (the heading's tag and line are left as they are) */
              ST.setServices([[s.id, { name: null, desc: null, about: null, note: isOpt ? undefined : null }]]);
              delete WDRAFT[s.id]; WSAVED[s.id] = Date.now(); if (document.body.contains(wbox)) openWording();
            });
            var bar = el("div", "ss-wbar"); bar.append(save, close, back);
            wbox.append(status, bar);
            mark();
            if (WSAVED[s.id] && Date.now() - WSAVED[s.id] < 8000 && !dirty()) { status.setAttribute("data-state", "saved"); status.textContent = "✓ Saved. Refresh the website to see it."; }
            WOPEN[s.id] = 1; wbox.hidden = false;
          };
          wb.addEventListener("click", function () { if (!wbox.hidden && !dirty0()) { delete WOPEN[s.id]; wbox.hidden = true; return; } openWording(); wbox.scrollIntoView({ block: "nearest" }); });
          var dirty0 = function () { return !!WDRAFT[s.id] && wbox.querySelector(".ss-wstatus[data-state=dirty]"); };
          if (WOPEN[s.id]) openWording();
          /* the time she keeps free around it: prep before, clean-up or a break after (Dec 7 2026). Clients never see it. */
          var bf = el("div", "ss-buf"), cur = ST.buffer ? ST.buffer(s.id) : { pre: 0, post: 30 };
          var bufIn = function (label, key, val) {
            var lab = el("label", "ss-amt"), i = el("input");
            i.type = "number"; i.min = "0"; i.max = "120"; i.step = "5"; i.inputMode = "numeric"; i.value = String(val);
            i.setAttribute("aria-label", label + " " + s.name + ", in minutes");
            lab.append(el("span", "", label), i, el("span", "", "min"));
            i.addEventListener("change", function () {
              var v = Math.max(0, Math.min(120, Math.round((Number(i.value) || 0) / 5) * 5));
              i.value = String(v);
              var patch = {}; patch[key] = v; ST.setService(s.id, patch);
            });
            return lab;
          };
          bf.append(el("span", "ss-buf-k", "Blocked time"), bufIn("Prep before", "pre", cur.pre), bufIn("Clean-up after", "post", cur.post),
            el("span", "ss-buf-note", "Only you see this"));
          row.append(name, pr, mn, tog, amt, vis, wb, bf);
          /* Delete (Dec 8 2026): off the website everywhere; two taps so a slip doesn't delete it. "Online" off is for a
             short break; Delete is for a service she no longer offers (Wax Wednesday). It can be put back from Deleted. */
          var rm = el("button", "crm-plan-btn ss-del", "Delete service"); rm.type = "button";
          rm.setAttribute("aria-label", "Delete " + s.name);
          rm.addEventListener("click", function () {
            if (rm.dataset.arm !== "1") { rm.dataset.arm = "1"; rm.textContent = "Tap again to delete " + s.name; rm.classList.add("is-armed"); setTimeout(function () { if (document.body.contains(rm)) { rm.dataset.arm = ""; rm.textContent = "Delete service"; rm.classList.remove("is-armed"); } }, 6000); return; }
            ST.deleteService(s.id);
          });
          row.appendChild(rm);
          if (ed.hidden) row.classList.add("is-off");
          if (changed) {
            var r = el("button", "crm-plan-btn ss-reset", "Undo my changes"); r.type = "button";
            r.title = "Put back the original price, length and deposit";
            r.addEventListener("click", function () { ST.resetService(s.id); ST.resetDeposit(s.id); });
            row.appendChild(r);
          }
          row.appendChild(wbox);
          sec.appendChild(row);
        });
        depList.appendChild(sec);
      });
      /* what she deleted: off the website; Put back brings it back as it was (price, wording, deposit) */
      var gone = SV.all.filter(function (s) { return ST.isDeleted && ST.isDeleted(s.id); });
      if (gone.length) {
        var dsec = el("details", "ss-group ss-deleted");
        dsec.appendChild(el("summary", "", "Deleted · " + gone.length + (gone.length === 1 ? " service" : " services")));
        dsec.appendChild(el("p", "ss-del-note", "Not on the website, not bookable, not in the chat. Appointments already booked stay on your calendar."));
        gone.forEach(function (s) {
          var row = el("div", "ss-dep-row is-off"), nm = el("div", "ss-dep-name");
          nm.appendChild(el("strong", "", s.name));
          nm.appendChild(el("span", "", s.sectorName || ""));
          var back = el("button", "crm-plan-btn", "Put back"); back.type = "button";
          back.addEventListener("click", function () { ST.restoreService(s.id); });
          row.append(nm, back); dsec.appendChild(row);
        });
        depList.appendChild(dsec);
      }
    };
    var openGroups = function () { return [].map.call(depList.querySelectorAll("details"), function (d) { return d.open; }); };
    /* never redraw the list while she's typing in it (that wiped what she was typing, Dec 8 2026): just the save note,
       and the redraw waits until she leaves the field */
    var waiting = false;
    var repaint = function () {
      saveNote(depMsg);
      var a = document.activeElement;
      if (a && depList.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
        if (!waiting) {
          waiting = true;
          var later = function () {
            setTimeout(function () {
              var f = document.activeElement;
              if (f && depList.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) return;   /* moved to another field: keep waiting */
              depList.removeEventListener("focusout", later); waiting = false; repaint();
            }, 0);
          };
          depList.addEventListener("focusout", later);
        }
        return;
      }
      var o = openGroups(), y = window.scrollY; paintDeposits(); [].forEach.call(depList.querySelectorAll("details"), function (d, i) { if (o[i]) d.open = true; }); window.scrollTo(0, y);
    };
    paintDeposits();
    ST.onChange(repaint);
    /* Add a new service */
    var addBox = depCard.querySelector(".ss-add");
    if (addBox) {
      var q = function (c) { return addBox.querySelector(c); };
      SV.menu.forEach(function (g) { var o = el("option", "", g.group); o.value = g.key; q(".ss-add-sector").appendChild(o); });
      q(".ss-add-go").addEventListener("click", function () {
        var name = q(".ss-add-name").value.trim(), price = Number(q(".ss-add-price").value), min = Number(q(".ss-add-min").value), dep = Number(q(".ss-add-dep").value) || 0;
        if (!name) { depMsg.textContent = "Give the new service a name."; return; }
        if (!(price >= 0) || q(".ss-add-price").value === "") { depMsg.textContent = "Add its price."; return; }
        if (!(min >= 15 && min <= 480)) { depMsg.textContent = "Its length should be between 15 and 480 minutes."; return; }
        ST.addService({ sector: q(".ss-add-sector").value, name: name, price: price, min: Math.round(min), deposit: Math.min(dep, price), desc: q(".ss-add-desc").value.trim() });
        q(".ss-add-name").value = ""; q(".ss-add-price").value = ""; q(".ss-add-desc").value = "";
        addBox.open = false;
      });
    }
  }

  /* ═══ Forms ═══ */
  if (formCard) {
    var listEl = formCard.querySelector(".ss-forms"), editor = formCard.querySelector(".ss-editor"), resEl = formCard.querySelector(".ss-responses");
    var formMsg = formCard.querySelector(".ss-msg");
    var editing = null;

    /* Preview: the form as the client sees it (read-only), from the list, the editor or an appointment */
    var preview = function (f) {
      var back = el("div", "fp-back"), box = el("div", "fp-box");
      box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.tabIndex = -1;
      var x = el("button", "fp-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close preview");
      var close = function () { back.remove(); box.remove(); };
      x.addEventListener("click", close); back.addEventListener("click", close);
      box.append(x, el("p", "fp-kick", "Preview · what the client sees" + (f.status === "draft" ? " · Draft" : "")), el("h2", "fp-title", f.title || "Untitled form"));
      if (f.review) { var rv = el("div", "fp-review"); rv.appendChild(el("b", "", "Your notes (only you see this)")); String(f.review).split(/\n{2,}/).forEach(function (p3) { rv.appendChild(el("p", "", p3)); }); box.appendChild(rv); }
      if (f.everyVisit) box.appendChild(el("p", "fp-note", "Asked before every visit. Returning clients see their last answers filled in to confirm or update."));
      String(f.intro || "").split(/\n{2,}/).filter(Boolean).forEach(function (p2) { box.appendChild(el("p", "fp-intro", p2)); });
      var byId = {}; (f.questions || []).forEach(function (q) { if (q.id) byId[q.id] = q; });
      var nice = function (v) { return v === "yes" ? "Yes" : v === "no" ? "No" : v; };
      /* the real thing on the website, as a client sees it (follow-ups opening, "None" clearing, the guardian box);
         nothing is saved. Only for a saved form: the website reads her saved forms. */
      if (f.id && ST.form(f.id)) {
        var tryIt = el("button", "bk-export fp-try", "Try it as a client"); tryIt.type = "button";
        tryIt.addEventListener("click", function () { window.open("./#formpreview=" + encodeURIComponent(f.id), "_blank", "noopener"); });
        box.appendChild(tryIt);
        box.appendChild(el("p", "fp-note", "Opens the form on the website so you can answer it like a client. Follow-ups open as you answer, and at the end you see what would be flagged for you. Nothing is saved."));
      }
      var staffQs = (f.questions || []).filter(function (q) { return q.staff; });
      (f.questions || []).filter(function (q) { return !q.staff; }).forEach(function (q) {
        var w = el("div", "fp-q");
        if (q.addonsHere) { box.appendChild(el("div", "fp-sign", "The steps or add-ons you pick for the appointment appear after “" + String(q.label).split(/\n/)[0] + "”, each with its purpose, risks and price, for the client to agree to or skip.")); }
        if (q.when && byId[q.when.q]) { w.classList.add("is-cond"); w.appendChild(el("p", "fp-cond", "↳ Only if “" + String(byId[q.when.q].label).split(/\n/)[0].slice(0, 70) + "” is " + (q.when.any || []).map(nice).join(" or "))); }
        if (q.type === "heading") { var hp = String(q.label).split(/\n{2,}/); w.className = "fp-q fp-sec"; w.appendChild(el("h3", "fp-sec-h", hp.shift())); hp.forEach(function (t) { w.appendChild(el("p", "fp-intro", t)); }); box.appendChild(w); return; }
        if (q.type === "initials") { w.className = "fp-q fp-init"; w.append(el("p", "fp-label", q.label), el("div", "fp-field fp-ini", "Initials")); box.appendChild(w); return; }
        if (q.flag && q.flag.length) w.classList.add("is-flag");
        if (q.type === "agree") { var l = el("label", "fp-agree"); var c = el("input"); c.type = "checkbox"; c.disabled = true; l.append(c, el("span", "", q.label + (q.required ? " *" : ""))); w.appendChild(l); }
        else {
          w.appendChild(el("p", "fp-label", q.label + (q.required ? " *" : "")));
          if (q.type === "choice" || q.type === "multi" || q.type === "yesno") {
            (q.type === "yesno" ? ["Yes", "No"] : q.options || []).forEach(function (o) { var l2 = el("label", "fp-opt"); var r = el("input"); r.type = q.type === "multi" ? "checkbox" : "radio"; r.disabled = true; l2.append(r, el("span", "", o)); w.appendChild(l2); });
          } else w.appendChild(el("div", "fp-field" + (q.type === "long" ? " is-long" : "")));
        }
        if (q.help) w.appendChild(el("p", "fp-help", q.help));
        var bits = [];
        if (q.prefill) bits.push("filled in from their file");
        if (q.exclusive && q.exclusive.length) bits.push("“" + q.exclusive.join("” / “") + "” clears the other choices");
        if (q.appt) bits.push("shows on your appointment screen");
        if (bits.length) w.appendChild(el("p", "fp-help fp-bits", bits.join(" · ")));
        if (q.flag && q.flag.length) w.appendChild(el("p", "fp-flag", "⚑ Flagged for your review: " + q.flag.map(nice).join(", ")));
        box.appendChild(w);
      });
      if (f.guardian) { var gb = el("div", "fp-sign"); gb.appendChild(el("b", "", "If they're under 18: parent or legal guardian")); gb.appendChild(el("p", "", String(f.guardian))); gb.appendChild(el("p", "fp-help", "Their name, relationship and drawn signature, dated. Required for a client under 18.")); box.appendChild(gb); }
      if (staffQs.length) {
        var sb = el("div", "fp-review"); sb.appendChild(el("b", "", "Only you see this: you fill it in when you review their form"));
        var sul = el("ul"); staffQs.forEach(function (q) { sul.appendChild(el("li", "", String(q.label).split(/\n/)[0])); }); sb.appendChild(sul);
        box.appendChild(sb);
      }
      if (f.addons) box.appendChild(el("div", "fp-sign", "Add-ons you pick for the appointment show here, each with its price, risks and aftercare, for the client to consent to (with initials) or decline."));
      if (f.sign) box.appendChild(el("div", "fp-sign", "Signature: their typed full name and a drawn signature"));
      if (f.declinable) box.appendChild(el("p", "fp-decl", "They can also tap “No thanks” to decline this form."));
      document.body.append(back, box); box.focus();
    };
    window.LumevinaFormPreview = preview;
    var STATUS = { draft: "Draft · not used until you approve it", live: "Live", off: "Off · kept, never sent" };

    var countFor = function (f) {
      var n = 0; SV.all.forEach(function (s) { if (ST.formIdsFor(s.id).indexOf(f.id) !== -1) n++; }); return n;
    };
    var paintList = function () {
      listEl.textContent = "";
      var forms = ST.forms();
      if (!forms.length) { listEl.appendChild(el("li", "ss-none", "No forms yet. Start one below: intake questions, a waiver or a consent form.")); return; }
      forms.forEach(function (f) {
        var li = el("li", "ss-form-row"), t = el("div");
        t.appendChild(el("strong", "", f.title));
        var n = countFor(f);
        t.appendChild(el("span", "", (KIND[f.kind] || "Form") + " · " + (f.questions || []).length + " question" + ((f.questions || []).length === 1 ? "" : "s") +
          (f.sign ? " · signature" : "") + " · " + (n ? "goes with " + n + " service" + (n === 1 ? "" : "s") : "not on any service yet")));
        var stt = f.status || "live";
        t.insertBefore(el("em", "ss-fstat is-" + stt, STATUS[stt]), t.firstChild.nextSibling);
        var ed = el("button", "crm-plan-btn", "Edit"); ed.type = "button"; ed.addEventListener("click", function () { edit(f); });
        var pv = el("button", "crm-plan-btn", "Preview"); pv.type = "button"; pv.addEventListener("click", function () { preview(f); });
        /* approve a draft (it goes live), switch a live form off, or back on: the version stays, nobody re-signs */
        var go = el("button", stt === "live" ? "crm-plan-btn" : "bk-export", stt === "draft" ? "Approve" : stt === "live" ? "Turn off" : "Turn on"); go.type = "button";
        go.addEventListener("click", function () {
          var saved = ST.saveForm(Object.assign({}, f, { status: stt === "live" ? "off" : "live" }));
          formMsg.textContent = saved.status === "live" ? "“" + saved.title + "” is live." + (countFor(saved) ? "" : " It isn't on any service, so it's only sent when you choose it for a client.") : "“" + saved.title + "” is off. It won't be asked for or sent.";
          paintList();
        });
        var rm = el("button", "crm-plan-btn", "Delete"); rm.type = "button";
        rm.addEventListener("click", function () {
          if (rm.dataset.arm !== "1") { rm.dataset.arm = "1"; rm.textContent = "Tap again to delete"; return; }
          if (editing && editing.id === f.id) { editing = null; editor.hidden = true; }
          ST.removeForm(f.id);
        });
        var act = el("div", "ss-row-actions"); act.append(pv, go, ed, rm);
        li.append(t, act); listEl.appendChild(li);
      });
    };

    /* the editor: one form at a time */
    var STARTS = {
      intake: { title: "Intake questions", kind: "intake", sign: false, intro: "", questions: [
        { type: "long", label: "What would you like help with?", required: true },
        { type: "yesno", label: "Are you pregnant or breastfeeding?", required: true },
        { type: "long", label: "List any allergies or medications.", required: false }] },
      waiver: { title: "Waiver", kind: "waiver", sign: true, intro: "Write your waiver here.", questions: [
        { type: "agree", label: "I have read and understand this waiver.", required: true }] },
      blankconsent: { title: "Consent form", kind: "consent", sign: true, intro: "Write what the client consents to here.", questions: [
        { type: "agree", label: "I consent to this treatment.", required: true }] },
      /* ready-made templates (Dec 7 2026), in Lumevina's words; each starts as a Draft until she approves it */
      agreement: {"title": "Acne Bootcamp Agreement", "kind": "consent", "sign": true, "services": ["new-client-consultation-acne", "biweekly-acne-treatment", "monthly-acne-treatment"], "intro": "Clearing acne is a partnership. I do your treatments and adjust your plan; you do your home care every day, and about 80% of your progress happens at home. This agreement covers your part. You sign it once when you start Acne Bootcamp; I'll only ask again if the program changes.", "questions": [{"id": "checkins", "type": "agree", "label": "I'll check in every 2 weeks, in person or by Message Evelyn with a photo, so my routine can be adjusted. If it isn't adjusted often enough, my skin adapts and stops improving.", "required": true}, {"id": "homecare", "type": "agree", "label": "I'll do my home care exactly as written, every morning and night, and I won't run out of product. Skipped days or an empty bottle let new acne form, and it surfaces 30 to 90 days later.", "required": true}, {"id": "irritation", "type": "agree", "label": "I'll message Evelyn if my skin gets uncomfortably dry, stings or burns, itches, swells or gets a rash, and I'll stop the product until I hear back.", "required": true}, {"id": "products", "type": "agree", "label": "I won't add or change products (skincare, makeup, hair or body) or change my routine without checking with Evelyn first, and I'll check new products against the pore-clogging list.", "required": true}, {"id": "changes", "type": "agree", "label": "I'll tell Evelyn when I start or stop any medication (including birth control), if I become pregnant or start breastfeeding, and about big lifestyle changes like a new diet, supplements or a stressful stretch.", "required": true}, {"id": "other_tx", "type": "agree", "label": "I won't have other skin treatments elsewhere while I'm in the program, and I'll tell Evelyn before any laser, waxing or hair removal on my face.", "required": true}, {"id": "sun", "type": "agree", "label": "I'll wear sunscreen every morning, indoors or out, and avoid sunburn and windburn, which pause my active products and treatments.", "required": true}, {"id": "decline", "type": "agree", "label": "If my skin can't improve because of things within my control (home care, products, lifestyle), Evelyn may pause my treatments until we sort it out together.", "required": true}]},
      consent: {"title": "Acne Treatment Consent", "kind": "consent", "sign": true, "services": ["new-client-consultation-acne", "biweekly-acne-treatment", "monthly-acne-treatment"], "intro": "Your acne treatment is customized at each visit. It can include a deep cleanse, exfoliation (an enzyme or a mild acne peel), steam, extractions, antibacterial and corrective serums, a calming mask and sunscreen, and takes about 45 to 60 minutes. If I recommend a stronger peel during your program, I'll go over it with you first and you can say no. Every tool I use is single-use or properly sterilized. Any progress photos stay private in your chart (you chose this in your pre-visit form) and are never posted without a separate Model Release.\n\nWhat you may notice afterward: redness or pinkness for a few hours, mild sensitivity, light flaking for a few days, and sometimes a short purge as clogged pores come to the surface. Less often: small marks or bruising where extractions were done, temporary darkening or lightening of the skin, a cold sore flare if you're prone to them, or a reaction to a product. Tell me right away about anything that worries you.\n\nAftercare: no direct sun or tanning for 3 days and sunscreen every day; no picking; no heat, saunas or heavy sweat for 24 hours; skip your active products tonight unless I've told you otherwise, then follow your Blueprint.\n\nLumevina's policies: deposits are listed for each service and go toward your total. Cancel or reschedule at least 24 hours ahead using the link in your confirmation email. With less than 24 hours' notice, 50% of the service price is charged (any deposit counts toward it). No-shows are charged 100% of the service price. Saturday appointments can't be rescheduled, and Saturday cancellations carry a 50% fee. There's a 15-minute grace period; after that your appointment may be cancelled and your deposit kept. Services are non-refundable; if you have a concern after a visit, message me within 24 hours.", "questions": [{"id": "before", "type": "agree", "label": "Before each treatment I'll tell Evelyn if my skin is sunburned or irritated, if I've had a peel elsewhere in the last 14 days or facial waxing in the last 7, or if I have a cold sore.", "required": true}, {"id": "risks", "type": "agree", "label": "I understand the possible effects and the aftercare above, and that clearing acne takes a series of treatments plus consistent home care. Results vary and aren't guaranteed.", "required": true}, {"id": "policies", "type": "agree", "label": "I've read and agree to Lumevina's deposit, cancellation, no-show, late arrival and refund policies above.", "required": true}]},
      model: {"title": "Model Release", "kind": "consent", "sign": true, "declinable": true, "services": [], "intro": "I'd love to share your results. This is completely optional: saying no never affects your treatments, your price or your appointments.\n\nYour chart photos and treatment notes are private and stay that way. Nothing is posted unless you agree to it here, and only in the ways you choose below. You can change your mind for future posts at any time by messaging me.", "questions": [{"id": "uses", "type": "multi", "label": "Where may I use photos of you? Choose all that you're comfortable with.", "required": true, "options": ["Cropped before-and-after photos (eyes not shown) on the Lumevina website", "Full-face before-and-after photos on the Lumevina website", "Photos on Lumevina's Instagram and other social media", "Short videos of my treatment on social media", "Printed materials at the studio"]}, {"id": "name_use", "type": "choice", "label": "May I use your name with your photos?", "required": true, "options": ["Don't use my name", "First name only", "First name and last initial"]}, {"id": "approve_each", "type": "choice", "label": "Before anything is posted", "required": true, "options": ["Show me each photo first", "No need to check with me"]}, {"id": "avoid", "type": "long", "label": "Anything you'd like me to avoid? (for example tattoos, a certain angle, or tagging your account)", "required": false}, {"id": "adult", "type": "choice", "label": "Age", "required": true, "options": ["I'm 18 or older", "I'm under 18 (a parent or legal guardian signs below)"]}, {"id": "guardian_name", "type": "short", "label": "Parent or legal guardian's full name (only if under 18)", "required": false}, {"id": "guardian_sign", "type": "short", "label": "Parent or legal guardian: type your full name to sign (only if under 18)", "required": false}, {"id": "release", "type": "agree", "label": "I give Lumevina Aesthetics Spa permission to use photos of me only in the ways I chose above. No payment is owed, and I can withdraw permission for future posts at any time.", "required": true}]},
      /* ProCell Microchanneling Consent (Dec 8 2026), from the ProCell Therapies form, in Lumevina's words. Asked before every
         ProCell visit (returning clients confirm their last answers), carries the add-ons she picks for the appointment, and
         flags answers for her review. Her private review notes list what a lawyer should check. */
      procell: {"title": "ProCell Microchanneling Consent", "kind": "consent", "sign": true, "services": ["procell-microchanneling", "procell-microchanneling-dermaplaning", "procell-acne-scars-1", "procell-package-signature", "procell-package-deluxe", "procell-package-rebook"], "everyVisit": true, "addons": true, "intro": "Please read every section and answer honestly. Your answers help me decide whether microchanneling is safe for you today, and they stay private in your client chart.\n\nMicrochanneling is an elective procedure for cosmetic purposes only. If anything here is unclear, ask me before you sign, and you're welcome to take more time to decide.", "review": "Only you see these notes. Review before you approve this form.\n\nLAWYER REVIEW\n1. Not copied: the original's indemnity and \"hold harmless from any and all claims\" clause. In California a release generally can't excuse your own negligence (Civil Code §1668), and a broad indemnity can hurt more than help. If you want release language, have an attorney write it for Lumevina.\n2. Not copied: the original's marketing photo Yes/No and the \"blur my face\" option. Publishing permission now lives only in your separate Model Release.\n3. Kept but softened: the original says photos are \"a condition of\" the procedure. This version asks for clinical photos for the private chart. Ask the attorney whether to make them required, and how long you keep charts and photos.\n4. Electronic signatures (typed name plus drawn signature, date-stamped): confirm this meets your needs, including for clients under 18 (this form screens them out).\n5. Health questions (HIV, hepatitis, heart conditions) are flagged for your review, never an automatic \"no\". Ask how to store and handle this information.\n\nSCOPE OF PRACTICE (please confirm before going live)\n6. In California, estheticians may not perform procedures that go below the skin's surface (living layers). Confirm with the Board of Barbering and Cosmetology or your attorney that your ProCell device settings and needle depth are within your license, or whether a medical director is required.\n7. Numbing creams stronger than over-the-counter strength (for example above 4% lidocaine) need a prescription. Confirm the product and strength you use.\n8. Exosome masks: the FDA has warned about unapproved exosome products. Keep your claims cosmetic and confirm your product's status before offering it after microchanneling.\n\nADD-ON PRICES\n9. The suggested add-on prices in Settings → Enhancements are placeholders from your menu (dermaplaning $30). Set your real prices before turning each one on.", "questions": [{"id": "s_info", "type": "heading", "label": "Your details"}, {"id": "phone", "type": "short", "label": "Phone number", "required": true}, {"id": "address", "type": "short", "label": "Mailing address (street, city, state, ZIP)", "required": false}, {"id": "heard", "type": "short", "label": "How did you hear about Lumevina?", "required": false}, {"id": "s_about", "type": "heading", "label": "About ProCell microchanneling\n\nMicrochanneling uses a sterile, single-use automatic device to create tiny, controlled channels in the skin. These channels prompt the skin's natural healing response and collagen production, and let the treatment serums I apply reach deeper. It's non-ablative: the surface of your skin isn't removed.\n\nWhat it can help with: the look of acne scars, fine lines, enlarged pores, uneven texture and tone, and overall skin quality.\n\nWhat it can't do: results build gradually over weeks, most people need a series (often 3 to 6 sessions, about 4 to 6 weeks apart) and maintenance afterward, and it won't remove deep scars, sagging skin or lines completely.\n\nOther options: depending on your goals, alternatives include chemical peels, facials and home care, treatments by a physician (such as laser resurfacing or injectables), or choosing no treatment. I'm happy to talk through any of these."}, {"id": "s_elig", "type": "heading", "label": "Is it safe for you today?\n\nMicrochanneling is safe for most people, but some aren't good candidates. A \"yes\" below doesn't automatically rule you out: I review every answer before treating, and some may need a doctor's OK, a different date or a different treatment."}, {"id": "over18", "type": "yesno", "label": "Are you 18 or older?", "required": true, "flag": ["no"], "help": "Microchanneling is for adults 18 and over."}, {"id": "pregnant", "type": "yesno", "label": "Are you pregnant, breastfeeding, or trying to become pregnant?", "required": true, "flag": ["yes"], "help": "If so, please don't have microchanneling. There are no studies on how these treatments affect a baby, so as a general rule cosmetic and elective procedures wait until after pregnancy and breastfeeding."}, {"id": "coldsore_now", "type": "yesno", "label": "Do you have an active cold sore, fever blister or herpes outbreak on or near your face right now?", "required": true, "flag": ["yes"], "help": "We'll wait until it has fully healed."}, {"id": "skin_now", "type": "yesno", "label": "Is the area to be treated sunburned, broken, very dry, or inflamed right now (eczema, psoriasis, dermatitis, a rash, an infection, open sores or inflamed cysts)?", "required": true, "flag": ["yes"], "help": "Treating inflamed or very dry skin can make it worse; very dry skin needs to be moisturized and under control first."}, {"id": "healing", "type": "yesno", "label": "Do you have trouble healing, or do cuts take a long time to heal?", "required": true, "flag": ["yes"]}, {"id": "radiation", "type": "yesno", "label": "Are you currently having radiation or chemotherapy?", "required": true, "flag": ["yes"]}, {"id": "skin_disease", "type": "yesno", "label": "Do you have a history of skin disease?", "required": true, "flag": ["yes"]}, {"id": "sensitive", "type": "yesno", "label": "Do you have a history of skin sensitivity or reactions to skincare?", "required": true, "flag": ["yes"]}, {"id": "conditions", "type": "multi", "label": "Check any that apply to you", "required": true, "options": ["Heart condition or pacemaker", "Hepatitis", "HIV or another immune-system condition", "Autoimmune condition (such as lupus or scleroderma)", "History of cold sores or fever blisters", "Hyperpigmentation or dark marks that linger after breakouts", "Smoker or vape user", "Keloid or raised scars (anywhere above the neck)", "Allergy to stainless steel or nickel", "Accutane (isotretinoin) in the last 2 years", "Diabetes that isn't well controlled", "Chronic skin disease", "Hemophilia or another bleeding or clotting disorder", "Seizures or epilepsy", "None of these"], "flag": ["Heart condition or pacemaker", "Hepatitis", "HIV or another immune-system condition", "Autoimmune condition (such as lupus or scleroderma)", "History of cold sores or fever blisters", "Hyperpigmentation or dark marks that linger after breakouts", "Smoker or vape user", "Keloid or raised scars (anywhere above the neck)", "Allergy to stainless steel or nickel", "Accutane (isotretinoin) in the last 2 years", "Diabetes that isn't well controlled", "Chronic skin disease", "Hemophilia or another bleeding or clotting disorder", "Seizures or epilepsy"]}, {"id": "conditions_more", "type": "long", "label": "Anything else about your health I should know? (other conditions, recent surgery or illness)", "required": false}, {"id": "s_meds", "type": "heading", "label": "Medications and supplements"}, {"id": "thinners", "type": "yesno", "label": "Have you taken aspirin, ibuprofen, fish oil or any blood thinner in the past 7 days?", "required": true, "flag": ["yes"], "help": "These can increase bleeding and bruising."}, {"id": "alteringmood", "type": "yesno", "label": "Have you had alcohol or any mood-altering substance in the past 24 hours?", "required": true, "flag": ["yes"], "help": "Alcohol and some substances thin the blood and affect your ability to consent. My prep list asks for none in the 24 hours before."}, {"id": "exfoliants", "type": "yesno", "label": "Are you currently using Accutane, Retin-A (tretinoin), retinol, AHAs, BHAs, benzoyl peroxide or other exfoliating skincare?", "required": true, "flag": ["yes"]}, {"id": "exfoliants_last", "type": "short", "label": "If yes, which ones, and when did you last use them?", "required": false}, {"id": "steroids", "type": "yesno", "label": "Are you currently taking anti-inflammatory medication or steroids (pills, injections or creams)?", "required": true, "flag": ["yes"]}, {"id": "vitae", "type": "yesno", "label": "Are you currently taking vitamin A or vitamin E in any form?", "required": true, "flag": ["yes"]}, {"id": "photosens", "type": "yesno", "label": "Are you taking antibiotics or any medication that makes you sensitive to the sun?", "required": true, "flag": ["yes"]}, {"id": "meds", "type": "long", "label": "List every medication and supplement you take (or write \"none\")", "required": true}, {"id": "s_allergy", "type": "heading", "label": "Allergies"}, {"id": "latex", "type": "yesno", "label": "Are you sensitive or allergic to latex?", "required": true, "flag": ["yes"]}, {"id": "aloe", "type": "yesno", "label": "Are you allergic to aloe vera?", "required": true, "flag": ["yes"]}, {"id": "metal", "type": "yesno", "label": "Are you allergic to any metals?", "required": true, "flag": ["yes"]}, {"id": "metal_which", "type": "short", "label": "If yes, which metals?", "required": false}, {"id": "caines", "type": "yesno", "label": "Are you allergic to any numbing medicine or anesthetic (the \"-caines\", such as lidocaine, benzocaine or tetracaine)?", "required": true, "flag": ["yes"]}, {"id": "caines_which", "type": "short", "label": "If yes, which ones?", "required": false}, {"id": "allergies", "type": "long", "label": "Any other allergies (medications, foods, plants, skincare ingredients)? Write \"none\" if none.", "required": true}, {"id": "s_history", "type": "heading", "label": "Previous treatments"}, {"id": "peel", "type": "yesno", "label": "Have you had a chemical peel or laser treatment on your face?", "required": true, "flag": ["yes"]}, {"id": "peel_when", "type": "short", "label": "If yes, what was it and when?", "required": false}, {"id": "botox", "type": "yesno", "label": "Have you had Botox, other injectables or fillers?", "required": true, "flag": ["yes"]}, {"id": "botox_when", "type": "short", "label": "If yes, where and when?", "required": false}, {"id": "recent", "type": "yesno", "label": "In the last 4 weeks, have you had microneedling, microchanneling, IPL, laser, a facial treatment elsewhere, or surgery on your face?", "required": true, "flag": ["yes"]}, {"id": "wax", "type": "yesno", "label": "In the last 7 days, have you waxed, threaded or used a hair-removal cream on your face, or had sun exposure, tanning or self-tanner on your face?", "required": true, "flag": ["yes"]}, {"id": "derm", "type": "yesno", "label": "Are you currently being treated by a dermatologist?", "required": true, "flag": ["yes"]}, {"id": "derm_why", "type": "short", "label": "If yes, what for, and your dermatologist's name", "required": false}, {"id": "routine", "type": "long", "label": "Your current skincare routine (cleanser, serums, treatments, moisturizer, SPF)", "required": true}, {"id": "goals", "type": "multi", "label": "What would you like to improve?", "required": false, "options": ["Acne scars", "Fine lines", "Enlarged pores", "Uneven texture", "Uneven tone or dark spots", "Overall glow", "Other"]}, {"id": "s_risks", "type": "heading", "label": "Possible risks, side effects and complications\n\nExpected and temporary: redness and warmth for 12 to 48 hours, tightness, mild swelling, pinpoint bleeding during treatment, dryness, and light peeling or flaking around day 3.\n\nLess common: bruising, small scabs, breakouts or tiny white bumps (milia), faint track marks, redness that lasts longer, a cold sore flare, temporary darkening or lightening of the skin (more likely in deeper skin tones or with sun exposure), and irritation or an allergic reaction to the numbing cream or serums.\n\nRare: infection, lasting changes in skin color, and scarring.\n\nTell me right away (message me, or call your doctor or 911 if it's an emergency) about swelling that grows, redness that spreads instead of fading, blistering, pus, heat or fever, trouble breathing, or a cold sore starting."}, {"id": "i_nature", "type": "initials", "label": "I understand microchanneling is an elective cosmetic procedure. Its nature, purpose, benefits, limitations and alternatives have been explained to me, and my questions have been answered.", "required": true}, {"id": "i_risks", "type": "initials", "label": "I understand the possible risks, side effects and complications above, and that they've been explained to me.", "required": true}, {"id": "i_results", "type": "initials", "label": "I understand results vary depending on my skin type, medical history, sun damage, texture and how closely I follow the before and after instructions. No result is guaranteed, a series of treatments is usually needed, and the pricing for single sessions and packages has been explained to me.", "required": true}, {"id": "i_coldsore", "type": "initials", "label": "I understand that if I have a history of cold sores, herpes or fever blisters, I must take the medication my doctor prescribed before treatment, or tell Evelyn to skip treatment around my lips.", "required": true}, {"id": "i_pregnant", "type": "initials", "label": "I confirm I'm not pregnant or breastfeeding, and I'll tell Evelyn before any session if that changes.", "required": true}, {"id": "s_before", "type": "heading", "label": "Before each session (my prep list)\n\nPause retinoids, acids and scrubs 5 to 7 days before. No waxing, laser or tanning on your face for 7 days. Keep Botox or fillers at least 2 weeks apart from microchanneling. Skip alcohol for 24 hours before. Arrive with clean skin, no makeup if you can. Tell me about blood thinners, cold sores, new medications or anything that's changed. The full list is in FAQs & Policies → Treatment prep & aftercare."}, {"id": "i_before", "type": "initials", "label": "I'll follow the prep list above. If I haven't, Evelyn may need to adjust or reschedule my treatment for my safety.", "required": true}, {"id": "s_after", "type": "heading", "label": "After your session\n\nFirst 90 minutes: no products, keep your hair up and nothing touching your face. Tonight: wash your hands first, cleanse gently, then the mask (if given), hydrating serum, moisturizer and balm, pat dry with a clean towel, and use a fresh pillowcase. First week: gentle routine and mineral SPF only; no actives (acids, retinol, scrubs), sun, tanning, waxing or other treatments on the area; let flaking fall on its own. You'll get the full aftercare guide in writing."}, {"id": "i_after", "type": "initials", "label": "I'll follow the aftercare instructions, and I understand that not following them can affect my results and increase the risk of complications.", "required": true}, {"id": "s_numb", "type": "heading", "label": "Topical numbing\n\nWhen it's right for you, I apply a topical numbing cream for about 20 to 30 minutes before treatment so it's more comfortable. It can cause temporary redness, whitening, tingling or swelling. Rarely it can cause an allergic reaction, and very rarely, especially with large amounts, more serious reactions such as dizziness, a racing or irregular heartbeat, or trouble breathing. Please don't apply numbing cream at home before your visit unless I've told you to."}, {"id": "numbing", "type": "choice", "label": "Numbing for my treatment", "required": true, "options": ["I consent to topical numbing when Evelyn uses it", "I prefer no numbing"]}, {"id": "i_numb", "type": "initials", "label": "I've told Evelyn about any allergy to numbing medicines, and I'll tell her right away if I feel unwell during treatment.", "required": true}, {"id": "s_serums", "type": "heading", "label": "Treatment serums and topical preparations\n\nDuring and after microchanneling I apply the ProCell growth-factor serum and other topical preparations I choose for your skin, such as hydrating serums, a calming or hydrating mask and sunscreen. Add-ons I suggest for your visit are listed separately and consented to one by one."}, {"id": "i_serums", "type": "initials", "label": "I consent to Evelyn applying the treatment serums and topical preparations she determines are right for my skin, and I've told her about every allergy I know of.", "required": true}, {"id": "s_photos", "type": "heading", "label": "Clinical photos\n\nBefore-and-after photos are part of documenting your treatment and tracking your progress. They stay private in your client chart. They're never used on the website, social media or anywhere else unless you separately sign my optional Model Release, which you can say no to without it affecting your treatment."}, {"id": "i_photos", "type": "initials", "label": "I agree to clinical before-and-after photos for my private client chart.", "required": true}, {"id": "i_honest", "type": "initials", "label": "The information I've given is true and complete. Before each session I'll tell Evelyn about any change to my health, medications, skincare or recent treatments. I understand that leaving something out can put my safety at risk.", "required": true}, {"id": "policies", "type": "agree", "label": "I've read and agree to Lumevina's deposit, cancellation, no-show and late-arrival policies (shown when I booked and in FAQs & Policies).", "required": true}, {"id": "consent", "type": "agree", "label": "I've read and understand this entire form, I've had the chance to ask questions, and I authorize Evelyn Romero, licensed esthetician at Lumevina Aesthetics Spa, to perform microchanneling on my skin and apply the topical preparations she determines are necessary.", "required": true}]},
      pregnancy: { title: "Pregnancy & Breastfeeding Release", kind: "waiver", sign: true, services: [],
        intro: "Congratulations! While you're pregnant or breastfeeding, I need this release on file before I can do treatments or sell you active products (serums and Acne Med).\n\n" +
          "Please show your doctor the ingredient lists for your routine (message me and I'll send them) and ask which products are OK. Many prenatal vitamins contain iodine or biotin, which can trigger breakouts, so ask about those too. If you take Clear Skin Balance or Clear Skin Restore, check with your doctor before continuing.\n\n" +
          "If you can't or don't want to use active products during this time, treatments alone won't clear your skin, so I'll pause your treatments rather than have you keep paying for them.",
        questions: [
          { type: "choice", label: "Right now I am", required: true, options: ["Pregnant", "Breastfeeding", "Both"] },
          { type: "short", label: "My doctor's name", required: true },
          { type: "long", label: "Products in my routine my doctor approved", required: true },
          { type: "long", label: "Ingredients or products my doctor wants me to avoid", required: false },
          { type: "agree", label: "I've shared my product ingredient lists with my doctor and will only use the products they approved.", required: true },
          { type: "agree", label: "I understand Evelyn is not a doctor and this is skincare, not medical advice. I'll follow my doctor's guidance first.", required: true }] }
    };
    var SUGGESTED_ADDONS = [{"id": "enh-dermaplaning", "name": "Dermaplaning", "price": 30, "procell": true, "status": "off", "desc": "Before microchanneling, I gently remove fine facial hair and dead surface skin with a sterile single-use blade, so the skin is smooth and the treatment serums absorb evenly.", "risks": "Temporary redness or sensitivity, small nicks or scrapes, breakouts, and irritation if your skin is very sensitive. Not done over active acne lesions, a sunburn or a cold sore.", "aftercare": "Nothing extra beyond your microchanneling aftercare. Fine hair grows back the same; it won't come back thicker or darker."}, {"id": "enh-booster-peel", "name": "Customized booster peel", "price": 50, "procell": true, "status": "off", "desc": "A mild peel I customize for your skin and apply after microchanneling to help with the look of dark spots and uneven texture.", "risks": "More stinging, redness, tightness and flaking than microchanneling alone; a stronger reaction or temporary darkening or lightening of the skin, especially with sun exposure; rarely, irritation that lasts longer.", "aftercare": "Expect more flaking on days 3 to 5. Don't pick or peel. Mineral SPF every day and no actives for at least 7 days, or longer if I tell you."}, {"id": "enh-exosome-mask", "name": "Exosome mask", "price": 50, "procell": true, "status": "off", "desc": "A soothing, hydrating cosmetic sheet mask applied at the end of your treatment to calm and hydrate the skin.", "risks": "Temporary tingling or redness, and rarely irritation or an allergic reaction to an ingredient. Tell me about any allergies.", "aftercare": "Leave the remaining essence on your skin; don't rinse it off tonight. Then follow your normal aftercare."}, {"id": "enh-led", "name": "LED light therapy", "price": 0, "procell": true, "status": "off", "desc": "Celluma LED light therapy after treatment to calm redness and support healing. Included with ProCell.", "risks": "Very low risk: temporary warmth or redness. Tell me if you're light-sensitive, take light-sensitizing medication, or have a history of seizures triggered by light.", "aftercare": "No extra aftercare."}, {"id": "enh-co2-mask", "name": "CO₂ mask", "price": 40, "procell": false, "status": "off", "desc": "An oxygenating gel mask that boosts circulation and brightness. Offered with my other facials, not on the same day as microchanneling.", "risks": "Tingling, warmth and temporary redness; irritation on sensitive skin.", "aftercare": "Gentle routine and SPF for the rest of the day."}, {"id": "enh-chemical-peel", "name": "Chemical peel (separate visit)", "price": 50, "procell": false, "status": "off", "desc": "A light or medium chemical peel. Not combined with microchanneling on the same day; I schedule it at least 2 weeks apart.", "risks": "Stinging, redness, peeling for several days, temporary darkening or lightening of the skin, cold sore flare, and rarely scarring.", "aftercare": "No picking; mineral SPF daily; no actives until peeling is finished; avoid heat, sweat and sun for several days."}];
    window.LumevinaSuggestedAddons = SUGGESTED_ADDONS;
    /* unsaved work is never lost (Dec 8 2026): the editor knows when it has changes, keeps a copy on this device until
       it's saved (a refresh or an accidental close can restore it), and asks before throwing changes away */
    var DRAFT = "lumevina_form_draft", base = "";
    var isDirty = function () { return !!editing && JSON.stringify(editing) !== base; };
    var keepDraft = function () { try { if (isDirty()) localStorage.setItem(DRAFT, JSON.stringify({ at: new Date().toISOString(), form: editing })); else localStorage.removeItem(DRAFT); } catch (e) { /* private mode */ } };
    var dropDraft = function () { try { localStorage.removeItem(DRAFT); } catch (e) { /* private mode */ } };
    var fstatus = function (state, text) {
      var n = editor.querySelector(".ss-fstatus"); if (!n) return;
      n.setAttribute("data-state", state || ""); n.textContent = text || "";
    };
    var touched = function () { keepDraft(); if (isDirty()) fstatus("dirty", "Not saved yet: tap Save form when you're done."); };
    editor.addEventListener("input", function () { setTimeout(touched, 0); });
    editor.addEventListener("change", function () { setTimeout(touched, 0); });
    window.addEventListener("beforeunload", function (e) { if (isDirty()) { keepDraft(); e.preventDefault(); e.returnValue = ""; } });
    var edit = function (f, restoring) {
      if (isDirty() && !window.confirm("You have unsaved changes to “" + (editing.title || "this form") + "”. Discard them?")) return;
      editing = JSON.parse(JSON.stringify(f));
      editing.questions = editing.questions || [];
      editing.questions.forEach(function (q) { if (!q.id) q.id = qid(); });
      /* a ready-made form arrives with its usual services ticked; a saved one shows where it's attached now */
      editing.services = !f.id && Array.isArray(f.services) ? f.services.filter(function (id) { return SV.all.some(function (s) { return s.id === id; }); })
        : SV.all.filter(function (s) { return f.id && ST.formIdsFor(s.id).indexOf(f.id) !== -1; }).map(function (s) { return s.id; });
      if (restoring) { base = ""; } else { base = JSON.stringify(editing); dropDraft(); }
      paintEditor();
      editor.hidden = false;
      editor.scrollIntoView({ behavior: "smooth", block: "start" });
      var t = editor.querySelector(".ss-title"); if (t) t.focus();
      if (restoring) touched();
    };
    var qid = function () { return "q_" + Math.random().toString(36).slice(2, 10); };
    var short = function (t, n) { t = String(t || "").replace(/\s+/g, " ").trim(); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
    var PREFILL = [["", "Nothing filled in"], ["name", "Their name"], ["email", "Their email"], ["phone", "Their phone"], ["dob", "Their date of birth (under 18 asks for a guardian)"], ["visit", "The visit's date"], ["services", "The services they booked"]];
    var paintEditor = function () {
      var f = editing, y = window.scrollY, wasOpen = !editor.hidden;
      editor.textContent = "";
      editor.appendChild(el("h3", "ss-h3", f.id ? "Edit form" : "New form"));
      var st0 = el("p", "ss-fstatus"); st0.setAttribute("role", "status"); editor.appendChild(st0);
      setTimeout(function () { if (wasOpen) window.scrollTo(0, y); if (isDirty()) fstatus("dirty", "Not saved yet: tap Save form when you're done."); }, 0);
      var top = el("div", "ss-grid");
      var tl = el("label", "", "Title"), ti = el("input", "ss-title"); ti.type = "text"; ti.value = f.title || ""; ti.maxLength = 120;
      ti.addEventListener("input", function () { f.title = ti.value; }); tl.appendChild(ti);
      var kl = el("label", "", "Kind"), ks = el("select");
      Object.keys(KIND).forEach(function (k) { var o = el("option", "", KIND[k]); o.value = k; if (f.kind === k) o.selected = true; ks.appendChild(o); });
      ks.addEventListener("change", function () { f.kind = ks.value; }); kl.appendChild(ks);
      top.append(tl, kl); editor.appendChild(top);
      var il = el("label", "ss-wide", "Intro or wording (shown at the top; for a waiver or consent, the full text)"), ia = el("textarea"); ia.rows = 5; ia.value = f.intro || "";
      ia.addEventListener("input", function () { f.intro = ia.value; }); il.appendChild(ia); editor.appendChild(il);
      var sl = el("label", "ss-check"), sc = el("input"); sc.type = "checkbox"; sc.checked = !!f.sign;
      sc.addEventListener("change", function () { f.sign = sc.checked; });
      sl.append(sc, el("span", "", "Ask for a signature (typed name and drawn signature)")); editor.appendChild(sl);

      editor.appendChild(el("h4", "ss-h4", "Questions"));
      var ql = el("ol", "ss-qs");
      f.questions.forEach(function (q, i) {
        var li = el("li", "ss-q");
        /* a box that grows with the wording (consent sections are whole paragraphs) */
        var lab = el("textarea", "ss-q-label"); lab.value = q.label || ""; lab.placeholder = q.type === "heading" ? "Section title, then a blank line and its text" : "The question"; lab.setAttribute("aria-label", "Question " + (i + 1));
        var grow = function () { lab.style.height = "auto"; lab.style.height = Math.max(42, lab.scrollHeight + 2) + "px"; };
        lab.rows = 1; setTimeout(grow, 0);
        lab.addEventListener("input", function () { q.label = lab.value; grow(); });
        var ty = el("select"); ty.setAttribute("aria-label", "Answer type");
        TYPES.forEach(function (t) { var o = el("option", "", t[1]); o.value = t[0]; if (q.type === t[0]) o.selected = true; ty.appendChild(o); });
        ty.addEventListener("change", function () { q.type = ty.value; paintEditor(); touched(); });
        var rq = el("label", "ss-check"), rc = el("input"); rc.type = "checkbox"; rc.checked = !!q.required;
        rc.addEventListener("change", function () { q.required = rc.checked; }); rq.append(rc, el("span", "", "Required"));
        var up = el("button", "crm-plan-btn", "↑"), dn = el("button", "crm-plan-btn", "↓"), rm = el("button", "crm-plan-btn", "Remove");
        up.type = dn.type = rm.type = "button"; up.setAttribute("aria-label", "Move up"); dn.setAttribute("aria-label", "Move down");
        up.disabled = i === 0; dn.disabled = i === f.questions.length - 1;
        up.addEventListener("click", function () { f.questions.splice(i - 1, 0, f.questions.splice(i, 1)[0]); paintEditor(); });
        dn.addEventListener("click", function () { f.questions.splice(i + 1, 0, f.questions.splice(i, 1)[0]); paintEditor(); });
        rm.addEventListener("click", function () {
          if (rm.dataset.arm !== "1") { rm.dataset.arm = "1"; rm.textContent = "Tap again to remove"; setTimeout(function () { rm.dataset.arm = ""; rm.textContent = "Remove"; }, 4000); return; }
          f.questions.splice(i, 1); paintEditor(); touched();
        });
        var line = el("div", "ss-q-line"); line.append(lab, ty);
        var tools = el("div", "ss-q-tools"); tools.append(rq, up, dn, rm);
        li.append(line);
        if (q.type !== "heading") {
          var hl = el("input", "ss-q-help"); hl.type = "text"; hl.value = q.help || ""; hl.placeholder = "Optional explanation under the question";
          hl.setAttribute("aria-label", "Explanation for question " + (i + 1));
          hl.addEventListener("input", function () { q.help = hl.value; });
          li.appendChild(hl);
        }
        if (q.type === "heading") lab.placeholder = "Section title, then a blank line and its text";
        /* answers that need her review before she treats */
        if (q.type === "yesno" || q.type === "choice" || q.type === "multi") {
          var fl = el("div", "ss-q-flags"); fl.appendChild(el("span", "", "⚑ Flag for my review:"));
          (q.type === "yesno" ? [["yes", "Yes"], ["no", "No"]] : (q.options || []).map(function (o) { return [o, o]; })).forEach(function (o) {
            var l3 = el("label", "ss-check"), c3 = el("input"); c3.type = "checkbox"; c3.checked = (q.flag || []).indexOf(o[0]) !== -1;
            c3.addEventListener("change", function () { q.flag = (q.flag || []).filter(function (v) { return v !== o[0]; }); if (c3.checked) q.flag.push(o[0]); });
            l3.append(c3, el("span", "", o[1])); fl.appendChild(l3);
          });
          li.appendChild(fl);
        }
        if (q.type === "choice" || q.type === "multi") {
          var op = el("textarea", "ss-q-opts"); op.rows = 3; op.placeholder = "One choice per line"; op.value = (q.options || []).join("\n");
          op.setAttribute("aria-label", "Choices, one per line");
          op.addEventListener("input", function () { q.options = op.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean); });
          op.addEventListener("change", function () { paintEditor(); });
          li.appendChild(op);
        }
        /* Dec 8 2026: "None" choices that clear the others, follow-ups, what's filled in from their file, her own questions */
        if (q.type === "multi" && (q.options || []).length) {
          var ex = el("div", "ss-q-flags"); ex.appendChild(el("span", "", "Picking this clears the others:"));
          q.options.forEach(function (o) {
            var l4 = el("label", "ss-check"), c4 = el("input"); c4.type = "checkbox"; c4.checked = (q.exclusive || []).indexOf(o) !== -1;
            c4.addEventListener("change", function () { q.exclusive = (q.exclusive || []).filter(function (v) { return v !== o; }); if (c4.checked) q.exclusive.push(o); });
            l4.append(c4, el("span", "", o)); ex.appendChild(l4);
          });
          li.appendChild(ex);
        }
        var more = el("details", "ss-q-more"), msum = el("summary", "");
        var tags = [];
        if (q.when) { var par = f.questions.filter(function (p) { return p.id === q.when.q; })[0]; if (par) tags.push("Shows when “" + short(par.label, 40) + "” is " + q.when.any.map(function (v) { return v === "yes" ? "Yes" : v === "no" ? "No" : v; }).join(" or ")); }
        if (q.staff) tags.push("Only you see this");
        if (q.fresh) tags.push("Asked fresh each visit");
        if (q.addonsHere) tags.push("The steps you pick appear here");
        if (q.appt) tags.push("On your appointment screen");
        if (q.prefill) tags.push("Filled in: " + PREFILL.filter(function (x) { return x[0] === q.prefill; })[0][1].replace(/ \(.*\)$/, "").toLowerCase());
        msum.textContent = tags.length ? tags.join(" · ") : "More: show only when it applies, fill in from their file…";
        more.appendChild(msum);
        var parents = f.questions.slice(0, i).filter(function (p) { return p.id && (p.type === "yesno" || p.type === "choice" || p.type === "multi"); });
        if (parents.length || q.when) {
          var wl = el("label", "ss-wide", "Show this question"), ws = el("select");
          var o0 = el("option", "", "Always"); o0.value = ""; ws.appendChild(o0);
          parents.forEach(function (p) { var o5 = el("option", "", "Only when they answer: " + short(p.label, 60)); o5.value = p.id; if (q.when && q.when.q === p.id) o5.selected = true; ws.appendChild(o5); });
          ws.addEventListener("change", function () { q.when = ws.value ? { q: ws.value, any: [] } : undefined; paintEditor(); touched(); });
          wl.appendChild(ws); more.appendChild(wl);
          var par2 = q.when && parents.filter(function (p) { return p.id === q.when.q; })[0];
          if (par2) {
            var wv = el("div", "ss-q-flags"); wv.appendChild(el("span", "", "…with any of:"));
            (par2.type === "yesno" ? [["yes", "Yes"], ["no", "No"]] : (par2.options || []).map(function (o) { return [o, o]; })).forEach(function (o) {
              var l6 = el("label", "ss-check"), c6 = el("input"); c6.type = "checkbox"; c6.checked = q.when.any.indexOf(o[0]) !== -1;
              c6.addEventListener("change", function () { q.when.any = q.when.any.filter(function (v) { return v !== o[0]; }); if (c6.checked) q.when.any.push(o[0]); });
              l6.append(c6, el("span", "", o[1])); wv.appendChild(l6);
            });
            more.appendChild(wv);
          }
        }
        if (q.type !== "heading") {
          var pl = el("label", "ss-wide", "Fill in from what's on file (they can correct it)"), ps = el("select");
          PREFILL.forEach(function (x) { var o7 = el("option", "", x[1]); o7.value = x[0]; if ((q.prefill || "") === x[0]) o7.selected = true; ps.appendChild(o7); });
          ps.addEventListener("change", function () { q.prefill = ps.value || undefined; });
          pl.appendChild(ps); more.appendChild(pl);
          var al = el("label", "ss-check"), ac = el("input"); ac.type = "checkbox"; ac.checked = !!q.appt;
          ac.addEventListener("change", function () { q.appt = ac.checked ? q.appt || true : undefined; });
          al.append(ac, el("span", "", "Show their answer on my appointment screen")); more.appendChild(al);
          var sl2 = el("label", "ss-check"), sc2 = el("input"); sc2.type = "checkbox"; sc2.checked = !!q.staff;
          sc2.addEventListener("change", function () { q.staff = sc2.checked || undefined; if (sc2.checked) q.required = false; });
          sl2.append(sc2, el("span", "", "Only I see this: I fill it in when I review their form (clients never see it)")); more.appendChild(sl2);
          var fl2 = el("label", "ss-check"), fc2 = el("input"); fc2.type = "checkbox"; fc2.checked = !!q.fresh;
          fc2.addEventListener("change", function () { q.fresh = fc2.checked || undefined; });
          fl2.append(fc2, el("span", "", "Ask it fresh every visit (don't fill in their last answer)")); more.appendChild(fl2);
        }
        if (tags.length) more.classList.add("has-tags");
        li.appendChild(more);
        li.appendChild(tools); ql.appendChild(li);
      });
      editor.appendChild(ql);
      var add = el("button", "crm-plan-btn", "+ Add a question"); add.type = "button";
      add.addEventListener("click", function () { f.questions.push({ id: qid(), type: "short", label: "", required: false }); paintEditor(); var all = editor.querySelectorAll(".ss-q-label"); all[all.length - 1].focus(); });
      editor.appendChild(add);

      editor.appendChild(el("h4", "ss-h4", "Goes with these services"));
      var svc = el("div", "ss-svcs");
      groups().forEach(function (g) {
        var fs = el("fieldset", "ss-svc-group"); fs.appendChild(el("legend", "", g.name));
        g.items.forEach(function (s) {
          var l = el("label", "ss-check"), c = el("input"); c.type = "checkbox"; c.checked = f.services.indexOf(s.id) !== -1;
          c.addEventListener("change", function () {
            var i = f.services.indexOf(s.id);
            if (c.checked && i === -1) f.services.push(s.id); else if (!c.checked && i !== -1) f.services.splice(i, 1);
          });
          l.append(c, el("span", "", s.name)); fs.appendChild(l);
        });
        svc.appendChild(fs);
      });
      editor.appendChild(svc);

      var opts = el("div", "ss-fopts");
      var dl = el("label", "ss-check"), dc = el("input"); dc.type = "checkbox"; dc.checked = !!f.declinable;
      dc.addEventListener("change", function () { f.declinable = dc.checked; });
      dl.append(dc, el("span", "", "Clients can decline this form (“No thanks”) without it affecting their visit"));
      opts.appendChild(dl);
      var evl = el("label", "ss-check"), evc = el("input"); evc.type = "checkbox"; evc.checked = !!f.everyVisit;
      evc.addEventListener("change", function () { f.everyVisit = evc.checked; });
      evl.append(evc, el("span", "", "Ask again before every visit: returning clients see their last answers to confirm or update"));
      var adl = el("label", "ss-check"), adc = el("input"); adc.type = "checkbox"; adc.checked = !!f.addons;
      adc.addEventListener("change", function () { f.addons = adc.checked; });
      adl.append(adc, el("span", "", "Include the add-ons I pick for the appointment (each with its price, risks and aftercare, consented to separately)"));
      opts.append(evl, adl);
      /* Dec 8 2026: under 18, answers reused from her other forms, which add-ons she picks from, the email line */
      var gl = el("label", "ss-wide", "Parent or guardian statement for clients under 18 (needs a date-of-birth question filled in from their file; [client name] is filled in). Leave empty for none."), ga = el("textarea"); ga.rows = 3; ga.value = f.guardian || "";
      ga.addEventListener("input", function () { f.guardian = ga.value; }); gl.appendChild(ga); opts.appendChild(gl);
      var others = ST.forms().filter(function (x) { return x.id !== f.id; });
      if (others.length) {
        var ru = el("div", "ss-q-flags ss-reuse"); ru.appendChild(el("span", "", "Fill in answers they already gave on (same questions only):"));
        others.forEach(function (x) {
          var l8 = el("label", "ss-check"), c8 = el("input"); c8.type = "checkbox"; c8.checked = (f.reuse || []).indexOf(x.id) !== -1;
          c8.addEventListener("change", function () { f.reuse = (f.reuse || []).filter(function (v) { return v !== x.id; }); if (c8.checked) f.reuse.push(x.id); });
          l8.append(c8, el("span", "", x.title)); ru.appendChild(l8);
        });
        opts.appendChild(ru);
      }
      var stl = el("label", "ss-wide", "Add-ons I pick from for this form"), sts = el("select");
      [["", "My usual add-ons (Settings → Enhancements)"], ["acne", "Acne visit steps"]].forEach(function (x) { var o9 = el("option", "", x[1]); o9.value = x[0]; if ((f.steps || "") === x[0]) o9.selected = true; sts.appendChild(o9); });
      sts.addEventListener("change", function () { f.steps = sts.value || undefined; }); stl.appendChild(sts); opts.appendChild(stl);
      var lnl = el("label", "ss-wide", "A line for the email with the link (optional, e.g. when to fill it in)"), lni = el("textarea"); lni.rows = 2; lni.value = f.linkNote || "";
      lni.addEventListener("input", function () { f.linkNote = lni.value; }); lnl.appendChild(lni); opts.appendChild(lnl);
      var rvl = el("label", "ss-wide", "Your private notes on this form (never shown to clients)"), rva = el("textarea", "ss-review"); rva.rows = 6; rva.value = f.review || "";
      rva.addEventListener("input", function () { f.review = rva.value; }); rvl.appendChild(rva); opts.appendChild(rvl);
      var rs = null;
      if (f.id && (f.status || "live") === "live") {
        var rl = el("label", "ss-check"); rs = el("input"); rs.type = "checkbox";
        rl.append(rs, el("span", "", "This change needs a new signature: clients who signed version " + (f.version || 1) + " are asked to sign again"));
        opts.appendChild(rl);
      }
      editor.appendChild(opts);
      var msg = el("p", "ss-err"); msg.setAttribute("role", "status");
      var save = el("button", "bk-export", "Save form"), cancel = el("button", "crm-plan-btn", "Cancel"), pvw = el("button", "crm-plan-btn", "Preview");
      pvw.type = "button"; pvw.addEventListener("click", function () { preview(f); });
      save.type = cancel.type = "button";
      cancel.addEventListener("click", function () {
        if (isDirty() && !window.confirm("Discard your unsaved changes to “" + (f.title || "this form") + "”?")) return;
        editing = null; base = ""; dropDraft(); editor.hidden = true;
      });
      save.addEventListener("click", function () {
        if (!String(f.title || "").trim()) { msg.textContent = "Give the form a title."; return; }
        var qs = f.questions.filter(function (q) { return String(q.label || "").trim(); });
        var bad = qs.filter(function (q) { return (q.type === "choice" || q.type === "multi") && !(q.options && q.options.length >= 2); })[0];
        qs.forEach(function (q) { if (q.type === "heading") q.required = false; });
        if (bad) { msg.textContent = "“" + bad.label + "” needs at least two choices."; return; }
        if (!qs.length && !f.sign) { msg.textContent = "Add a question or ask for a signature."; return; }
        var services = f.services.slice();
        var saved = ST.saveForm({ id: f.id, title: f.title.trim(), kind: f.kind, intro: f.intro || "", sign: !!f.sign, version: f.version, status: f.status, declinable: !!f.declinable,
          everyVisit: !!f.everyVisit, addons: !!f.addons, review: String(f.review || "").trim() || undefined,
          /* Dec 8 2026: a guardian's statement for clients under 18, answers reused from other forms, the add-on group, the email line */
          guardian: String(f.guardian || "").trim() || undefined, reuse: f.reuse && f.reuse.length ? f.reuse : undefined, steps: f.steps || undefined, linkNote: String(f.linkNote || "").trim() || undefined,
          questions: qs.map(function (q) {
          var allowed = q.type === "yesno" ? ["yes", "no"] : q.type === "choice" || q.type === "multi" ? (q.options || []) : [];
          var flag = (q.flag || []).filter(function (v) { return allowed.indexOf(v) !== -1; });
          var excl = q.type === "multi" ? (q.exclusive || []).filter(function (v) { return allowed.indexOf(v) !== -1; }) : [];
          /* a follow-up keeps its rule while the question it follows is still on the form */
          var when = q.when && qs.some(function (p) { return p.id && p.id === q.when.q; }) && (q.when.any || []).length ? { q: q.when.q, any: q.when.any.slice() } : undefined;
          return { id: q.id, type: q.type, label: q.label.trim(), required: !!q.required && !q.staff, options: q.type === "choice" || q.type === "multi" ? q.options : undefined,
            flag: flag.length ? flag : undefined, help: String(q.help || "").trim() || undefined,
            when: when, exclusive: excl.length ? excl : undefined, prefill: q.prefill || undefined, appt: q.appt ? q.appt : undefined, staff: q.staff ? true : undefined,
            fresh: q.fresh ? true : undefined, addonsHere: q.type === "heading" && q.addonsHere ? true : undefined };
        }) }, { resign: !!(rs && rs.checked), services: services });
        /* the editor stays open on what was saved, so she can keep going */
        editing = JSON.parse(JSON.stringify(saved)); editing.services = services.slice(); base = JSON.stringify(editing); dropDraft();
        paintEditor();
        fstatus("saved", "✓ Saved" + (saved.status === "live" ? ". Clients see it now." : saved.status === "draft" ? ". It's a draft: Preview it, then Approve it in the list when it's ready." : ". It's off."));
        formMsg.textContent = "Saved “" + saved.title + "”." + (saved.status === "draft" ? " It's a draft: Preview it, then Approve when it's ready." : saved.status === "off" ? " It's off." : services.length ? " Clients booking those services are asked to fill it in." + (rs && rs.checked ? " Clients who signed an earlier version will be asked to sign again." : "") : " It isn't on any service, so it's only sent when you choose it for a client.");
      });
      var row = el("div", "ss-actions"); row.append(save, pvw, cancel);
      editor.append(msg, row);
    };

    formCard.querySelectorAll("[data-new-form]").forEach(function (b) {
      b.addEventListener("click", function () { edit(STARTS[b.getAttribute("data-new-form")]); });
    });

    /* what clients filled in */
    var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
    /* Dec 8 2026: answers flagged for her review show on the line (and first), with what was flagged and a button to mark
       them reviewed; the enhancements they agreed to and the visit it was signed for show too; a search box finds one
       client's forms. Before, she had to open every signed form to find a "yes" that mattered. */
    var ALLRES = [], RESQ = "";
    var resSearch = el("input", "ss-res-search"); resSearch.type = "search"; resSearch.placeholder = "Search by name, email or form"; resSearch.setAttribute("aria-label", "Search filled-in forms");
    resEl.parentNode.insertBefore(resSearch, resEl);
    resSearch.addEventListener("input", function () { RESQ = resSearch.value.trim().toLowerCase(); drawResponses(); });
    var toReview = function (r) { return !!(r.flags && r.flags.length && !r.reviewed_at); };
    var paintResponses = function (rows) { ALLRES = rows || []; drawResponses(); };
    var drawResponses = function () {
      var rows = ALLRES;
      resEl.textContent = "";
      resSearch.hidden = rows.length < 6;
      if (!rows.length) { resEl.appendChild(el("li", "ss-none", "Nothing filled in yet. When a client books a service with a form, their answers show here.")); return; }
      if (RESQ) rows = rows.filter(function (r) { return [r.name, r.email, r.form_title, r.signed_name].join(" ").toLowerCase().indexOf(RESQ) !== -1; });
      if (!rows.length) { resEl.appendChild(el("li", "ss-none", "No filled-in form matches “" + RESQ + "”.")); return; }
      /* the ones with answers she hasn't reviewed first, then newest */
      rows = rows.filter(toReview).concat(rows.filter(function (r) { return !toReview(r); }));
      var day = function (v) { return new Date(String(v).length === 10 ? v + "T12:00:00" : v).toLocaleDateString("en-US", { month: "short", day: "numeric" }); };
      rows.slice(0, 60).forEach(function (r) {
        var li = el("li", "ss-res" + (toReview(r) ? " is-flag" : "")), d = el("details");
        var when = new Date(r.signed_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
        var sum = el("summary", "", (r.name || r.email || "A client") + " · " + r.form_title + " · " + when);
        if (toReview(r)) sum.appendChild(el("em", "sf-tag is-flag", "⚑ " + r.flags.length + " to review"));
        d.appendChild(sum);
        if (r.for_date) d.appendChild(el("p", "ss-signed", "For their visit on " + day(r.for_date)));
        if (r.flags && r.flags.length) {
          var fb = el("div", "sf-flags" + (r.reviewed_at ? " is-ok" : ""));
          if (r.reviewed_at) fb.textContent = "⚑ " + r.flags.length + " flagged answer" + (r.flags.length === 1 ? "" : "s") + " · reviewed " + day(r.reviewed_at);
          else {
            fb.appendChild(el("b", "", "⚑ Review before treating"));
            var ul = el("ul"); r.flags.forEach(function (x) { var it = el("li"); it.append(el("b", "", String(x.answer)), document.createTextNode(" · " + String(x.label))); ul.appendChild(it); }); fb.appendChild(ul);
            if (LIVE && r.id) {
              var rb = el("button", "crm-plan-btn", "I’ve reviewed these"); rb.type = "button";
              rb.addEventListener("click", function () {
                rb.disabled = true; rb.textContent = "Saving…";
                fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
                  method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
                  body: JSON.stringify({ action: "form_review", id: r.id })
                }).then(function (x) { if (!x.ok) throw new Error("review"); return x.json(); }).then(function (j) { r.reviewed_at = j.reviewed_at || new Date().toISOString(); drawResponses(); },
                  function () { rb.disabled = false; rb.textContent = "Couldn’t save. Try again"; });
              });
              fb.appendChild(rb);
            }
          }
          d.appendChild(fb);
        }
        var dl = el("dl", "ss-answers");
        (window.LumevinaShownAnswers ? window.LumevinaShownAnswers(r) : r.questions || []).forEach(function (q) {
          if (q.type === "heading") { var h = el("dt", "ss-ans-head", q.label); dl.appendChild(h); return; }
          var a = (r.answers || {})[q.id];
          var txt = Array.isArray(a) ? a.join(", ") : a === true ? "Agreed" : a === false ? "Not ticked" : a === "yes" ? "Yes" : a === "no" ? "No" : (a || "—");
          dl.append(el("dt", "", q.label), el("dd", "", txt));
        });
        d.appendChild(dl);
        if (r.addons && r.addons.length) {
          var yes = r.addons.filter(function (a) { return a.consent; }).map(function (a) { return a.name; }), no = r.addons.filter(function (a) { return !a.consent; }).map(function (a) { return a.name; });
          d.appendChild(el("p", "ss-signed", "Enhancements: " + (yes.length ? "agreed to " + yes.join(", ") : "none agreed to") + (no.length ? " · declined " + no.join(", ") : "")));
        }
        if (r.signed_name) d.appendChild(el("p", "ss-signed", "Signed: " + r.signed_name + (r.email ? " · " + r.email : "")));
        if (r.signature_png && /^data:image\/png;base64,/.test(r.signature_png)) { var img = el("img", "ss-sig"); img.src = r.signature_png; img.alt = "Signature of " + (r.signed_name || "the client"); d.appendChild(img); }
        /* her review: decision, private note, the form's provider-only questions (Dec 8 2026) */
        if (window.LumevinaFormReviewBox) d.appendChild(window.LumevinaFormReviewBox(r, function () { drawResponses(); }));
        li.appendChild(d); resEl.appendChild(li);
      });
      if (rows.length > 60) resEl.appendChild(el("li", "ss-none", "Showing the first 60. Search by name to find an older one."));
    };
    var loadResponses = function () {
      if (!LIVE) {
        var rows = []; try { rows = JSON.parse(localStorage.getItem("lumevina_form_responses")) || []; } catch (e) { /* private mode */ }
        paintResponses(rows.slice().reverse());
        return;
      }
      if (!studioKey()) { resEl.textContent = ""; resEl.appendChild(el("li", "ss-none", "Add your studio key (Lumevina Studio, above) to see what clients filled in.")); return; }
      fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
        method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
        body: JSON.stringify({ action: "form_responses" })
      }).then(function (r) { return r.json(); }).then(function (j) { paintResponses(j.responses || []); }, function () {
        resEl.textContent = ""; resEl.appendChild(el("li", "ss-none", "Couldn't load them. Check the connection."));
      });
    };

    paintList(); loadResponses();
    ST.onChange(function () { paintList(); saveNote(formMsg); });
    /* a form she was editing when the page closed: offer it back */
    (function () {
      var d = null; try { d = JSON.parse(localStorage.getItem(DRAFT)); } catch (e) { /* private mode */ }
      if (!d || !d.form) return;
      var bar = el("div", "ss-restore");
      bar.appendChild(el("span", "", "You have unsaved changes to “" + (d.form.title || "a form") + "” from " + new Date(d.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "."));
      var yes = el("button", "bk-export", "Open them"), no = el("button", "crm-plan-btn", "Discard"); yes.type = no.type = "button";
      yes.addEventListener("click", function () { bar.remove(); edit(d.form, true); });
      no.addEventListener("click", function () { if (no.dataset.arm !== "1") { no.dataset.arm = "1"; no.textContent = "Tap again to discard"; return; } dropDraft(); bar.remove(); });
      bar.append(yes, no);
      listEl.parentNode.insertBefore(bar, listEl);
    })();
    window.addEventListener("storage", function (e) { if (e.key === "lumevina_form_responses") loadResponses(); });
    document.addEventListener("lumevina:studio-key", loadResponses);
  }

  /* ═══ Enhancements (Dec 8 2026): her add-ons library ═══ */
  if (addCard && ST.addons) {
    var adList = addCard.querySelector(".ad-list"), adEd = addCard.querySelector(".ad-editor"), adMsg = addCard.querySelector(".ad-msg");
    var mny = function (n) { n = Number(n) || 0; return n ? "$" + (n % 1 ? n.toFixed(2) : n) : "Included"; };
    var paintAddons = function () {
      adList.textContent = "";
      var all = ST.addons();
      if (!all.length) { adList.appendChild(el("li", "ss-none", "No enhancements yet. Add the suggested ones (they start off, so you can check the wording and price first) or write your own.")); return; }
      all.forEach(function (a) {
        var li = el("li", "ad-row" + (a.status === "live" ? "" : " is-off")), t = el("div");
        t.appendChild(el("strong", "", a.name + " · " + mny(a.price)));
        t.appendChild(el("span", "", (a.status === "live" ? "On" : "Off") + " · " + (a.group === "acne" ? "an acne visit step (offered with the acne forms)" : a.procell ? "can be added to ProCell microchanneling" : "with your other treatments only (not the same day as ProCell)")));
        var act = el("div", "ss-row-actions");
        var tg = el("button", a.status === "live" ? "crm-plan-btn" : "bk-export", a.status === "live" ? "Turn off" : "Turn on"); tg.type = "button";
        tg.addEventListener("click", function () { ST.saveAddon(Object.assign({}, a, { status: a.status === "live" ? "off" : "live" })); });
        var ed = el("button", "crm-plan-btn", "Edit"); ed.type = "button"; ed.addEventListener("click", function () { editAddon(a); });
        var rm = el("button", "crm-plan-btn", "Delete"); rm.type = "button";
        rm.addEventListener("click", function () { if (rm.dataset.arm !== "1") { rm.dataset.arm = "1"; rm.textContent = "Tap again to delete"; return; } ST.removeAddon(a.id); adEd.hidden = true; });
        act.append(tg, ed, rm); li.append(t, act); adList.appendChild(li);
      });
    };
    /* the add-on being edited: unsaved work is never lost (Dec 8 2026). It knows when it has changes, keeps a copy on this
       device until saved (offered back after a refresh), asks before throwing changes away, and stays open after Save. */
    var ADRAFT = "lumevina_addon_draft", adCur = null, adBase = "";
    var adDirty = function () { return !!adCur && JSON.stringify(adCur) !== adBase; };
    var adStatus = function (state, text) { var n = adEd.querySelector(".ss-fstatus"); if (n) { n.setAttribute("data-state", state || ""); n.textContent = text || ""; } };
    var adKeep = function () { try { if (adDirty()) localStorage.setItem(ADRAFT, JSON.stringify({ at: new Date().toISOString(), addon: adCur })); else localStorage.removeItem(ADRAFT); } catch (e) { /* private mode */ } };
    var adDrop = function () { try { localStorage.removeItem(ADRAFT); } catch (e) { /* private mode */ } };
    var adTouched = function () { adKeep(); if (adDirty()) adStatus("dirty", "Not saved yet: tap Save when you're done."); };
    adEd.addEventListener("input", function () { setTimeout(adTouched, 0); });
    adEd.addEventListener("change", function () { setTimeout(adTouched, 0); });
    window.addEventListener("beforeunload", function (e) { if (adDirty()) { adKeep(); e.preventDefault(); e.returnValue = ""; } });
    var adLeave = function () { return !adDirty() || window.confirm("You have unsaved changes to “" + (adCur.name || "this enhancement") + "”. Discard them?"); };
    var editAddon = function (a, restoring) {
      if (!restoring && !adLeave()) return;
      var e = adCur = JSON.parse(JSON.stringify(a || { name: "", price: 0, desc: "", risks: "", aftercare: "", procell: false, status: "off" }));
      if (!restoring) { adBase = JSON.stringify(e); adDrop(); } else adBase = JSON.stringify(ST.addons().filter(function (x) { return x.id === e.id; })[0] || {});
      adEd.textContent = "";
      adEd.appendChild(el("h3", "ss-h3", e.id ? "Edit enhancement" : "New enhancement"));
      var stl = el("p", "ss-fstatus"); stl.setAttribute("role", "status"); adEd.appendChild(stl);
      var fld = function (label, key, long, type, hint) {
        var l = el("label", long ? "ss-wide ss-wfield" : "ss-wfield"), i = el(long ? "textarea" : "input");
        var head = el("span", "ss-wlabel"); head.appendChild(el("b", "", label)); if (hint) head.appendChild(el("small", "", hint));
        if (long) i.rows = 3; else i.type = type || "text";
        i.value = e[key] == null ? "" : e[key];
        var grow = function () { if (!long) return; i.style.height = "auto"; i.style.height = Math.max(70, i.scrollHeight + 2) + "px"; };
        i.addEventListener("input", function () { e[key] = type === "number" ? Number(i.value) : i.value; grow(); });
        if (long) { i.style.resize = "none"; i.style.overflow = "hidden"; setTimeout(grow, 0); }
        l.append(head, i); adEd.appendChild(l); return i;
      };
      var nm = fld("Name", "name", false, "text", "What the client sees, e.g. Dermaplaning");
      fld("Price ($)", "price", false, "number", "0 if it's included");
      fld("What it is", "desc", true, null, "The client reads this before consenting");
      fld("Possible risks and side effects", "risks", true, null, "Required: the client consents to these");
      fld("Extra aftercare", "aftercare", true, null, "Anything beyond the treatment's usual aftercare");
      var pl = el("label", "ss-check"), pc = el("input"); pc.type = "checkbox"; pc.checked = !!e.procell;
      pc.addEventListener("change", function () { e.procell = pc.checked; });
      pl.append(pc, el("span", "", "Can be added on the same visit as ProCell microchanneling (only if it's safe on freshly microchanneled skin and within your scope)"));
      adEd.appendChild(pl);
      /* Dec 8 2026: the steps of an acne visit (extractions, enzyme, peel...) are picked only with the acne forms */
      var gl2 = el("label", "ss-check"), gc2 = el("input"); gc2.type = "checkbox"; gc2.checked = e.group === "acne";
      gc2.addEventListener("change", function () { e.group = gc2.checked ? "acne" : undefined; });
      gl2.append(gc2, el("span", "", "An acne visit step: offered only with the acne forms (not with my other forms)"));
      adEd.appendChild(gl2);
      var m = el("p", "ss-err"); m.setAttribute("role", "status");
      var sv = el("button", "bk-export", "Save"), cn = el("button", "crm-plan-btn", "Close"); sv.type = cn.type = "button";
      cn.addEventListener("click", function () { if (!adLeave()) return; adCur = null; adBase = ""; adDrop(); adEd.hidden = true; });
      sv.addEventListener("click", function () {
        if (!String(e.name || "").trim()) { m.textContent = "Give it a name."; return; }
        if (!(Number(e.price) >= 0) || e.price === "") { m.textContent = "Add its price (0 if it's included)."; return; }
        if (!String(e.risks || "").trim()) { m.textContent = "Add its risks and side effects: the client consents to them."; return; }
        m.textContent = "";
        e.name = e.name.trim(); e.price = Number(e.price) || 0;
        /* on/off is set in the list: keep whatever it is now */
        var now = e.id ? ST.addons().filter(function (x) { return x.id === e.id; })[0] : null;
        if (now) e.status = now.status;
        var saved = ST.saveAddon(JSON.parse(JSON.stringify(e)));
        adDrop();
        editAddon(saved, true); adBase = JSON.stringify(adCur);   /* stays open on what was saved */
        adStatus("saved", "✓ Saved." + (saved.status === "live" ? " It's offered now." : " It's off: turn it on in the list when it's ready to offer."));
        adMsg.textContent = "";
      });
      var row = el("div", "ss-row-actions"); row.append(sv, cn); adEd.append(m, row);
      adEd.hidden = false;
      if (!restoring) nm.focus();
      if (restoring) adTouched();
    };
    addCard.querySelector(".ad-new").addEventListener("click", function () { editAddon(null); });
    /* an enhancement she was editing when the page closed: offer it back */
    (function () {
      var d = null; try { d = JSON.parse(localStorage.getItem(ADRAFT)); } catch (e) { /* private mode */ }
      if (!d || !d.addon) return;
      var bar = el("div", "ss-restore");
      bar.appendChild(el("span", "", "You have unsaved changes to “" + (d.addon.name || "an enhancement") + "” from " + new Date(d.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + "."));
      var yes = el("button", "bk-export", "Open them"), no = el("button", "crm-plan-btn", "Discard"); yes.type = no.type = "button";
      yes.addEventListener("click", function () { bar.remove(); editAddon(d.addon, true); });
      no.addEventListener("click", function () { if (no.dataset.arm !== "1") { no.dataset.arm = "1"; no.textContent = "Tap again to discard"; return; } adDrop(); bar.remove(); });
      bar.append(yes, no);
      adList.parentNode.insertBefore(bar, adList);
    })();
    addCard.querySelector(".ad-suggest").addEventListener("click", function () {
      var have = ST.addons().map(function (a) { return a.id; }), n = 0;
      var add = (window.LumevinaSuggestedAddons || []).filter(function (a) { return have.indexOf(a.id) === -1; }).map(function (a) { return JSON.parse(JSON.stringify(a)); });
      n = add.length; if (n) ST.saveAddons(add);
      adMsg.textContent = n ? "Added " + n + " suggested enhancements, all off. Check each one's wording and price, then turn it on." : "The suggested ones are already in your list.";
    });
    ST.onChange(paintAddons);
    paintAddons();
  }
})();
