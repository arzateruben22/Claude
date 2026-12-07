/* Lumevina Studio — Send a form, from a client's chart (Dec 2026)
 *
 * "Send a form" at the top of the chart, and the chart's Forms section: pick one of her forms (Settings → Forms,
 * e.g. the Pregnancy & Breastfeeding Release), add a note if she likes, Send. The client is emailed a private link
 * (#form=<token>, js/visit-forms.js) to fill it in and sign on their phone. The section lists what was sent, waiting
 * or signed, and every form this client has signed (from bookings too), each one viewable.
 *
 * LIVE   functions/studio → form_request, form_requests, form_responses
 * DEMO   this browser (lumevina_form_requests, lumevina_form_responses); the link opens the form here
 */
(function () {
  "use strict";
  var ST = window.LumevinaServiceSettings;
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
  var toast = function (msg) {
    var t = document.querySelector(".ch-toast.sf-toast");
    if (!t) { t = document.createElement("div"); t.className = "ch-toast sf-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 3200);
  };
  var hex = function () { var a = new Uint8Array(16); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); };

  var api = {
    send: function (c, formId, note) {
      if (LIVE) return call({ action: "form_request", email: c.email, name: c.name, form_id: formId, note: note });
      var f = ST.form(formId), r = { token: hex(), email: c.email, name: c.name, form_id: formId, form_title: f ? f.title : formId, note: note, created_at: new Date().toISOString(), signed_at: null };
      lset("lumevina_form_requests", lget("lumevina_form_requests").concat([r]));
      return Promise.resolve({ request: r, emailed: false, link: location.origin + location.pathname.replace(/dashboard[^/]*$/, "") + "#form=" + r.token });
    },
    list: function (c) {
      if (LIVE) return Promise.all([call({ action: "form_requests", email: c.email }).then(function (j) { return j.requests || []; }), call({ action: "form_responses", email: c.email, limit: 50 }).then(function (j) { return j.responses || []; })]);
      return Promise.resolve([lget("lumevina_form_requests").filter(function (r) { return r.email === c.email; }).reverse(),
        lget("lumevina_form_responses").filter(function (r) { return String(r.email || "").toLowerCase() === c.email; }).reverse()]);
    }
  };

  var cur = null, box = null, picking = false, data = [[], []], openResp = -1;
  var paint = function () {
    if (!box || !cur) return;
    var forms = ST ? ST.forms() : [], reqs = data[0], resps = data[1], f = first(cur.name) || "them";
    var waiting = reqs.filter(function (r) { return !r.signed_at; });
    box.innerHTML = '<div class="ch-sec-h"><h3>Forms</h3><button type="button" class="ch-btn ghost sm sf-open">Send a form</button></div>' +
      (picking ? (forms.length
        ? '<div class="ch-card sf-pick"><label class="sf-l">Form<select class="sf-form">' + forms.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.title) + "</option>"; }).join("") + "</select></label>" +
          '<label class="sf-l">A note for ' + esc(f) + ' (optional, shown above the form)<textarea class="sf-note" rows="2" placeholder="e.g. Please have your doctor look over your products first."></textarea></label>' +
          '<div class="sf-act"><button type="button" class="ch-link sf-cancel">Cancel</button><button type="button" class="ch-btn sm sf-send">Send to ' + esc(f) + "</button></div>" +
          '<p class="sf-fine">They get an email with a private link to fill it in and sign on their phone. It shows here when it’s signed.</p></div>'
        : '<div class="ch-card"><p>You don’t have any forms yet. Make one in Settings → Forms (the Pregnancy &amp; Breastfeeding Release is ready-made there).</p></div>') : "") +
      (waiting.length ? '<ul class="sf-list">' + waiting.map(function (r) {
        return '<li class="sf-wait"><b>' + esc(r.form_title) + '</b><span>Sent ' + esc(day(r.created_at)) + " · waiting for " + esc(f) + "</span>" +
          '<button type="button" class="ch-link sf-copy" data-token="' + esc(r.token || "") + '">Copy link</button></li>';
      }).join("") + "</ul>" : "") +
      (resps.length ? '<ul class="sf-list">' + resps.map(function (r, i) {
        return '<li class="sf-done"><b>' + esc(r.form_title) + '</b><span>Signed ' + esc(day(r.signed_at)) + (r.signed_name ? " by " + esc(r.signed_name) : "") + "</span>" +
          '<button type="button" class="ch-link sf-view" data-i="' + i + '">' + (openResp === i ? "Hide" : "View") + "</button>" +
          (openResp === i ? '<dl class="sf-ans">' + (r.questions || []).map(function (q) { var a = (r.answers || {})[q.id]; return "<dt>" + esc(q.label) + "</dt><dd>" + esc(a === true ? "Agreed" : a === false ? "No" : Array.isArray(a) ? a.join(", ") : a || "—") + "</dd>"; }).join("") +
            (r.signature_png ? '<dt>Signature</dt><dd><img src="' + esc(r.signature_png) + '" alt="Signature of ' + esc(r.signed_name || "") + '" class="sf-sig"></dd>' : "") + "</dl>" : "") + "</li>";
      }).join("") + "</ul>" : (!waiting.length && !picking ? '<p class="ch-none">No forms yet. Forms they sign when booking show here too.</p>' : ""));
  };
  var refresh = function () { if (!cur) return; api.list(cur).then(function (d) { data = d; paint(); }, function () { paint(); }); };
  var startPick = function () { picking = true; paint(); if (box) { box.scrollIntoView({ behavior: "smooth", block: "start" }); setTimeout(function () { var s = box.querySelector(".sf-form"); if (s) s.focus(); }, 300); } };

  document.addEventListener("lumevina:chart-opened", function (e) {
    var d = e.detail || {};
    cur = { email: d.email, name: d.name }; picking = false; openResp = -1; data = [[], []];
    box = document.querySelector("#client-chart #ch-forms") || document.querySelector("#ch-forms");
    if (!box) return;
    if (!box._wired) {
      box._wired = true;
      box.addEventListener("click", function (ev) {
        var b = ev.target.closest("button"); if (!b) return;
        if (b.classList.contains("sf-open")) return startPick();
        if (b.classList.contains("sf-cancel")) { picking = false; return paint(); }
        if (b.classList.contains("sf-view")) { var i = +b.getAttribute("data-i"); openResp = openResp === i ? -1 : i; return paint(); }
        if (b.classList.contains("sf-copy")) {
          var link = (location.origin + location.pathname.replace(/dashboard[^/]*$/, "")) + "#form=" + b.getAttribute("data-token");
          (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { toast("Link copied. Text it to them if the email went astray."); }, function () { window.prompt("Copy this link", link); });
          return;
        }
        if (b.classList.contains("sf-send")) {
          var formId = box.querySelector(".sf-form").value, note = box.querySelector(".sf-note").value.trim();
          b.disabled = true; b.textContent = "Sending…";
          api.send(cur, formId, note).then(function (r) {
            picking = false;
            toast(LIVE ? (r.emailed ? "Sent. " + (first(cur.name) || "They") + " will get an email with the link." : "Saved, but the email didn’t go out. Use Copy link to text it.") : "Sent (preview: no email). Use Copy link to open it as the client.");
            refresh();
          }, function () { b.disabled = false; b.textContent = "Send"; toast("Couldn’t send just now."); });
        }
      });
    }
    paint(); refresh();
  });
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest(".ch-sendform")) startPick(); });
  document.addEventListener("lumevina:forms-changed", refresh);
})();
