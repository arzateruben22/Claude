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
  if (!ST || !SV || (!depCard && !formCard)) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = ST.live;

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var money = function (d) { d = Number(d) || 0; return "$" + (d % 1 ? d.toFixed(2) : d); };
  var KIND = { intake: "Intake questions", waiver: "Waiver", consent: "Consent form" };
  var TYPES = [["short", "Short answer"], ["long", "Paragraph"], ["yesno", "Yes / no"], ["choice", "One choice"], ["multi", "Several choices"], ["agree", "Tick to agree"], ["date", "Date"]];

  /* the bookable services, grouped like the menu */
  var groups = function () {
    var out = [];
    SV.menu.forEach(function (g) {
      var items = SV.all.filter(function (s) { return s.sector === g.key; });
      if (items.length) out.push({ name: g.group, items: items });
    });
    return out;
  };
  var saveNote = function (node) {
    var s = ST.saveStatus();
    node.textContent = !LIVE ? "Saved on this device (demo)." : s === "saving" ? "Saving…" : s === "saved" ? "Saved. The website uses it now." :
      s === "no_key" ? "Add your studio key (Lumevina Studio, above) to save this for the website." : s === "failed" ? "Didn't save. Check the connection and change it again." : "";
  };

  /* ═══ Deposits ═══ */
  if (depCard) {
    var depMsg = depCard.querySelector(".ss-msg"), depList = depCard.querySelector(".ss-dep");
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
          name.appendChild(el("span", "", changed ? "Menu: " + money(orig.price) + (orig.min ? " · " + orig.min + " min" : "") + " · " + money(menu) + " deposit" : (s.from ? "Price is the lowest option" : "")));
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
          mn.append(mnIn, el("span", "", "min"));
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
          /* her wording: the name, the menu line, the short and the full description (an option's descriptions are its heading's) */
          var wb = el("button", "crm-plan-btn", "Wording"); wb.type = "button";
          var wbox = el("div", "ss-wording"); wbox.hidden = true;
          wb.addEventListener("click", function () {
            if (!wbox.hidden) { wbox.hidden = true; return; }
            wbox.textContent = "";
            var host = s.parent || s.id, hostEd = ST.serviceEdit(host) || {}, own = ST.serviceEdit(s.id) || {};
            var orig = ST.menuWording(s.id), hostOrig = ST.menuWording(host);
            var field = function (label, val, ph, long) {
              var lab = el("label", "ss-wfield"), inp = el(long ? "textarea" : "input");
              if (!long) inp.type = "text"; else inp.rows = 4;
              inp.value = val || ""; inp.placeholder = ph || "";
              lab.append(el("span", "", label), inp); wbox.appendChild(lab); return inp;
            };
            var fName = field("Name (booking, emails, receipts)", own.name, orig.name);
            var fLine = s.parent ? field("Line on the menu", own.line, orig.line) : null;
            var fDesc = field(s.parent ? "Short description (shared by its options)" : "Short description", hostEd.desc, hostOrig.desc, true);
            var fAbout = field("Full description (the pop-up)", hostEd.about, hostOrig.about, true);
            var save = el("button", "bk-export", "Save wording"); save.type = "button";
            var back = el("button", "crm-plan-btn", "Menu wording"); back.type = "button";
            save.addEventListener("click", function () {
              ST.setService(s.id, { name: fName.value.trim(), line: fLine ? fLine.value.trim() : null });
              ST.setService(host, { desc: fDesc.value.trim(), about: fAbout.value.trim() });
            });
            back.addEventListener("click", function () {
              ST.setService(s.id, { name: null, line: null });
              ST.setService(host, { desc: null, about: null });
            });
            var bar = el("div", "ss-wbar"); bar.append(save, back); wbox.appendChild(bar);
            wbox.hidden = false;
          });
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
          if (/^x-/.test(s.id)) {
            var rm = el("button", "crm-plan-btn", "Remove"); rm.type = "button";
            rm.addEventListener("click", function () { if (confirm("Take " + s.name + " off the menu? Appointments already booked stay.")) ST.removeService(s.id); });
            row.appendChild(rm);
          }
          if (ed.hidden) row.classList.add("is-off");
          if (changed) {
            var r = el("button", "crm-plan-btn ss-reset", "Menu"); r.type = "button";
            r.title = "Put back the menu's price, length and deposit";
            r.addEventListener("click", function () { ST.resetService(s.id); ST.resetDeposit(s.id); });
            row.appendChild(r);
          }
          sec.appendChild(row);
          sec.appendChild(wbox);
        });
        depList.appendChild(sec);
      });
    };
    var openGroups = function () { return [].map.call(depList.querySelectorAll("details"), function (d) { return d.open; }); };
    var repaint = function () { var o = openGroups(); paintDeposits(); [].forEach.call(depList.querySelectorAll("details"), function (d, i) { if (o[i]) d.open = true; }); saveNote(depMsg); };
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
      String(f.intro || "").split(/\n{2,}/).filter(Boolean).forEach(function (p2) { box.appendChild(el("p", "fp-intro", p2)); });
      (f.questions || []).forEach(function (q) {
        var w = el("div", "fp-q");
        if (q.type === "agree") { var l = el("label", "fp-agree"); var c = el("input"); c.type = "checkbox"; c.disabled = true; l.append(c, el("span", "", q.label + (q.required ? " *" : ""))); w.appendChild(l); }
        else {
          w.appendChild(el("p", "fp-label", q.label + (q.required ? " *" : "")));
          if (q.type === "choice" || q.type === "multi" || q.type === "yesno") {
            (q.type === "yesno" ? ["Yes", "No"] : q.options || []).forEach(function (o) { var l2 = el("label", "fp-opt"); var r = el("input"); r.type = q.type === "multi" ? "checkbox" : "radio"; r.disabled = true; l2.append(r, el("span", "", o)); w.appendChild(l2); });
          } else w.appendChild(el("div", "fp-field" + (q.type === "long" ? " is-long" : "")));
        }
        box.appendChild(w);
      });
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
      consent: {"title": "Acne Treatment Consent", "kind": "consent", "sign": true, "services": ["new-client-consultation-acne", "biweekly-acne-treatment", "monthly-acne-treatment"], "intro": "Your acne treatment is customized at each visit. It can include a deep cleanse, exfoliation (an enzyme or a mild acne peel), steam, extractions, antibacterial and corrective serums, a calming mask and sunscreen, and takes about 45 to 60 minutes. If I recommend a stronger peel during your program, I'll go over it with you first and you can say no. Every tool I use is single-use or properly sterilized. Any progress photos stay private in your chart (you chose this in your pre-visit form) and are never posted without a separate Model Release.\n\nWhat you may notice afterward: redness or pinkness for a few hours, mild sensitivity, light flaking for a few days, and sometimes a short purge as clogged pores come to the surface. Less often: small marks or bruising where extractions were done, temporary darkening or lightening of the skin, a cold sore flare if you're prone to them, or a reaction to a product. Tell me right away about anything that worries you.\n\nAftercare: no direct sun or tanning for 3 days and sunscreen every day; no picking; no heat, saunas or heavy sweat for 24 hours; skip your active products tonight unless I've told you otherwise, then follow your Blueprint.\n\nLumevina's policies: deposits are listed for each service and go toward your total. Cancel or reschedule at least 24 hours ahead using the link in your confirmation email. With less than 24 hours' notice, 50% of the service price is charged (any deposit counts toward it). No-shows are charged 100% of the service price. Saturday appointments can't be rescheduled, and Saturday cancellations carry a 50% fee. There's a 10-minute grace period; after that your appointment may be cancelled and your deposit kept. Services are non-refundable; if you have a concern after a visit, message me within 24 hours.", "questions": [{"id": "before", "type": "agree", "label": "Before each treatment I'll tell Evelyn if my skin is sunburned or irritated, if I've had a peel elsewhere in the last 14 days or facial waxing in the last 7, or if I have a cold sore.", "required": true}, {"id": "risks", "type": "agree", "label": "I understand the possible effects and the aftercare above, and that clearing acne takes a series of treatments plus consistent home care. Results vary and aren't guaranteed.", "required": true}, {"id": "policies", "type": "agree", "label": "I've read and agree to Lumevina's deposit, cancellation, no-show, late arrival and refund policies above.", "required": true}]},
      model: {"title": "Model Release", "kind": "consent", "sign": true, "declinable": true, "services": [], "intro": "I'd love to share your results. This is completely optional: saying no never affects your treatments, your price or your appointments.\n\nYour chart photos and treatment notes are private and stay that way. Nothing is posted unless you agree to it here, and only in the ways you choose below. You can change your mind for future posts at any time by messaging me.", "questions": [{"id": "uses", "type": "multi", "label": "Where may I use photos of you? Choose all that you're comfortable with.", "required": true, "options": ["Cropped before-and-after photos (eyes not shown) on the Lumevina website", "Full-face before-and-after photos on the Lumevina website", "Photos on Lumevina's Instagram and other social media", "Short videos of my treatment on social media", "Printed materials at the studio"]}, {"id": "name_use", "type": "choice", "label": "May I use your name with your photos?", "required": true, "options": ["Don't use my name", "First name only", "First name and last initial"]}, {"id": "approve_each", "type": "choice", "label": "Before anything is posted", "required": true, "options": ["Show me each photo first", "No need to check with me"]}, {"id": "avoid", "type": "long", "label": "Anything you'd like me to avoid? (for example tattoos, a certain angle, or tagging your account)", "required": false}, {"id": "adult", "type": "choice", "label": "Age", "required": true, "options": ["I'm 18 or older", "I'm under 18 (a parent or legal guardian signs below)"]}, {"id": "guardian_name", "type": "short", "label": "Parent or legal guardian's full name (only if under 18)", "required": false}, {"id": "guardian_sign", "type": "short", "label": "Parent or legal guardian: type your full name to sign (only if under 18)", "required": false}, {"id": "release", "type": "agree", "label": "I give Lumevina Aesthetics Spa permission to use photos of me only in the ways I chose above. No payment is owed, and I can withdraw permission for future posts at any time.", "required": true}]},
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
    var edit = function (f) {
      editing = JSON.parse(JSON.stringify(f));
      editing.questions = editing.questions || [];
      /* a ready-made form arrives with its usual services ticked; a saved one shows where it's attached now */
      editing.services = !f.id && Array.isArray(f.services) ? f.services.filter(function (id) { return SV.all.some(function (s) { return s.id === id; }); })
        : SV.all.filter(function (s) { return f.id && ST.formIdsFor(s.id).indexOf(f.id) !== -1; }).map(function (s) { return s.id; });
      paintEditor();
      editor.hidden = false;
      editor.scrollIntoView({ behavior: "smooth", block: "start" });
      var t = editor.querySelector(".ss-title"); if (t) t.focus();
    };
    var paintEditor = function () {
      var f = editing;
      editor.textContent = "";
      editor.appendChild(el("h3", "ss-h3", f.id ? "Edit form" : "New form"));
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
        var lab = el("input", "ss-q-label"); lab.type = "text"; lab.value = q.label || ""; lab.placeholder = "The question"; lab.setAttribute("aria-label", "Question " + (i + 1));
        lab.addEventListener("input", function () { q.label = lab.value; });
        var ty = el("select"); ty.setAttribute("aria-label", "Answer type");
        TYPES.forEach(function (t) { var o = el("option", "", t[1]); o.value = t[0]; if (q.type === t[0]) o.selected = true; ty.appendChild(o); });
        ty.addEventListener("change", function () { q.type = ty.value; paintEditor(); });
        var rq = el("label", "ss-check"), rc = el("input"); rc.type = "checkbox"; rc.checked = !!q.required;
        rc.addEventListener("change", function () { q.required = rc.checked; }); rq.append(rc, el("span", "", "Required"));
        var up = el("button", "crm-plan-btn", "↑"), dn = el("button", "crm-plan-btn", "↓"), rm = el("button", "crm-plan-btn", "Remove");
        up.type = dn.type = rm.type = "button"; up.setAttribute("aria-label", "Move up"); dn.setAttribute("aria-label", "Move down");
        up.disabled = i === 0; dn.disabled = i === f.questions.length - 1;
        up.addEventListener("click", function () { f.questions.splice(i - 1, 0, f.questions.splice(i, 1)[0]); paintEditor(); });
        dn.addEventListener("click", function () { f.questions.splice(i + 1, 0, f.questions.splice(i, 1)[0]); paintEditor(); });
        rm.addEventListener("click", function () { f.questions.splice(i, 1); paintEditor(); });
        var line = el("div", "ss-q-line"); line.append(lab, ty);
        var tools = el("div", "ss-q-tools"); tools.append(rq, up, dn, rm);
        li.append(line);
        if (q.type === "choice" || q.type === "multi") {
          var op = el("textarea", "ss-q-opts"); op.rows = 3; op.placeholder = "One choice per line"; op.value = (q.options || []).join("\n");
          op.setAttribute("aria-label", "Choices, one per line");
          op.addEventListener("input", function () { q.options = op.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean); });
          li.appendChild(op);
        }
        li.appendChild(tools); ql.appendChild(li);
      });
      editor.appendChild(ql);
      var add = el("button", "crm-plan-btn", "+ Add a question"); add.type = "button";
      add.addEventListener("click", function () { f.questions.push({ type: "short", label: "", required: false }); paintEditor(); var all = editor.querySelectorAll(".ss-q-label"); all[all.length - 1].focus(); });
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
      cancel.addEventListener("click", function () { editing = null; editor.hidden = true; });
      save.addEventListener("click", function () {
        if (!String(f.title || "").trim()) { msg.textContent = "Give the form a title."; return; }
        var qs = f.questions.filter(function (q) { return String(q.label || "").trim(); });
        var bad = qs.filter(function (q) { return (q.type === "choice" || q.type === "multi") && !(q.options && q.options.length >= 2); })[0];
        if (bad) { msg.textContent = "“" + bad.label + "” needs at least two choices."; return; }
        if (!qs.length && !f.sign) { msg.textContent = "Add a question or ask for a signature."; return; }
        var services = f.services.slice();
        var saved = ST.saveForm({ id: f.id, title: f.title.trim(), kind: f.kind, intro: f.intro || "", sign: !!f.sign, version: f.version, status: f.status, declinable: !!f.declinable, questions: qs.map(function (q) {
          return { id: q.id, type: q.type, label: q.label.trim(), required: !!q.required, options: q.type === "choice" || q.type === "multi" ? q.options : undefined };
        }) }, { resign: !!(rs && rs.checked) });
        SV.all.forEach(function (s) {
          var ids = ST.formIdsFor(s.id), has = ids.indexOf(saved.id) !== -1, want = services.indexOf(s.id) !== -1;
          if (want && !has) ST.setFormsFor(s.id, ids.concat(saved.id));
          if (!want && has) ST.setFormsFor(s.id, ids.filter(function (x) { return x !== saved.id; }));
        });
        editing = null; editor.hidden = true;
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
    var paintResponses = function (rows) {
      resEl.textContent = "";
      if (!rows.length) { resEl.appendChild(el("li", "ss-none", "Nothing filled in yet. When a client books a service with a form, their answers show here.")); return; }
      rows.slice(0, 60).forEach(function (r) {
        var li = el("li", "ss-res"), d = el("details");
        var when = new Date(r.signed_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
        d.appendChild(el("summary", "", (r.name || r.email || "A client") + " · " + r.form_title + " · " + when));
        var dl = el("dl", "ss-answers");
        (r.questions || []).forEach(function (q) {
          var a = (r.answers || {})[q.id];
          var txt = Array.isArray(a) ? a.join(", ") : a === true ? "Agreed" : a === false ? "Not ticked" : a === "yes" ? "Yes" : a === "no" ? "No" : (a || "—");
          dl.append(el("dt", "", q.label), el("dd", "", txt));
        });
        d.appendChild(dl);
        if (r.signed_name) d.appendChild(el("p", "ss-signed", "Signed: " + r.signed_name + (r.email ? " · " + r.email : "")));
        if (r.signature_png && /^data:image\/png;base64,/.test(r.signature_png)) { var img = el("img", "ss-sig"); img.src = r.signature_png; img.alt = "Signature of " + (r.signed_name || "the client"); d.appendChild(img); }
        li.appendChild(d); resEl.appendChild(li);
      });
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
    window.addEventListener("storage", function (e) { if (e.key === "lumevina_form_responses") loadResponses(); });
    document.addEventListener("lumevina:studio-key", loadResponses);
  }
})();
