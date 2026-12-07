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
    send: function (c, ids, note) {
      if (LIVE) return call({ action: "form_request", email: c.email, name: c.name, form_ids: ids, note: note });
      var batch = hex(), now = new Date().toISOString();
      var rows = ids.map(function (id) { var f = ST.form(id); return { token: hex(), batch: batch, email: c.email, name: c.name, form_id: id, form_title: f ? f.title : id, note: note, created_at: now, signed_at: null, declined_at: null }; });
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
  var LABEL = { signed: "Signed", waiting: "Sent, waiting", resign: "Needs signing again", declined: "Declined", none: "Not signed yet" };
  var stateLine = function (s) {
    return s.state === "signed" ? "Signed " + day(s.signed.signed_at) + (s.signed.signed_name ? " by " + s.signed.signed_name : "")
      : s.state === "waiting" ? "Sent " + day(s.open.created_at) + ", not signed yet"
      : s.state === "resign" ? "Signed version " + (s.signed.form_version || 1) + " on " + day(s.signed.signed_at) + "; you've changed it since"
      : s.state === "declined" ? "Said no thanks " + day(s.declined.declined_at)
      : "Never signed";
  };

  /* ── the checklist ── */
  var picker = function (box, c, services, onDone) {
    box.innerHTML = '<p class="ch-none">Loading their forms…</p>';
    api.list(c).then(function (data) {
      var st = standing(data), live = ST.forms().filter(ST.isLive);
      var needed = {}; (services || []).forEach(function (sid) { ST.formsFor(sid).forEach(function (f) { needed[f.id] = 1; }); });
      if (!live.length) { box.innerHTML = '<p class="ch-none">No live forms yet. In Settings → Forms, Preview and Approve the ones you want to use.</p>'; return; }
      var f1 = first(c.name) || "them";
      box.innerHTML = '<ul class="sf-pick-list">' + live.map(function (f) {
        var s = st[f.id], on = needed[f.id] && (s.state === "none" || s.state === "resign") && !f.declinable;
        return '<li class="is-' + s.state + '"><label><input type="checkbox" value="' + esc(f.id) + '"' + (on ? " checked" : "") + '><span><b>' + esc(f.title) + "</b>" +
          (needed[f.id] ? '<em class="sf-tag">For this visit</em>' : "") + (f.declinable ? '<em class="sf-tag is-opt">Optional</em>' : "") +
          '<small>' + esc(stateLine(s)) + "</small></span></label>" +
          '<button type="button" class="ch-link sf-prev" data-prev="' + esc(f.id) + '">Preview</button></li>';
      }).join("") + "</ul>" +
        '<label class="sf-l">A note for ' + esc(f1) + ' (optional, shown above the first form)<textarea class="sf-note" rows="2" placeholder="e.g. Please have these done before Thursday."></textarea></label>' +
        '<div class="sf-act">' + (onDone ? '<button type="button" class="ch-link sf-cancel">Cancel</button>' : "") + '<button type="button" class="ch-btn sm sf-send">Send selected forms</button></div>' +
        '<p class="sf-fine">One email, one private link: they fill in and sign each on their phone. Signed forms show in their chart.</p>';
      box.onclick = function (e) {
        var b = e.target.closest("button"); if (!b) return;
        if (b.hasAttribute("data-prev")) { var pf = ST.form(b.getAttribute("data-prev")); if (pf && window.LumevinaFormPreview) window.LumevinaFormPreview(pf); return; }
        if (b.classList.contains("sf-cancel")) { if (onDone) onDone(false); return; }
        if (b.classList.contains("sf-send")) {
          var ids = Array.prototype.map.call(box.querySelectorAll(".sf-pick-list input:checked"), function (x) { return x.value; });
          if (!ids.length) { toast("Tick at least one form."); return; }
          var note = box.querySelector(".sf-note").value.trim();
          b.disabled = true; b.textContent = "Sending…";
          api.send(c, ids, note).then(function (r) {
            toast(LIVE ? (r.emailed ? "Sent " + ids.length + (ids.length === 1 ? " form" : " forms") + ". " + (first(c.name) || "They") + " will get an email with the link." : "Saved, but the email didn't go out. Use Copy link in their chart to text it.") : "Sent (preview: no email). Copy link in their chart opens it as the client.");
            if (onDone) onDone(true);
            document.dispatchEvent(new CustomEvent("lumevina:forms-changed"));
          }, function () { b.disabled = false; b.textContent = "Send selected forms"; toast("Couldn't send just now."); });
        }
      };
    }, function () { box.innerHTML = '<p class="ch-none">Couldn’t load their forms just now.</p>'; });
  };

  /* the appointment's Forms button: the checklist in a sheet, with that visit's services */
  var sheet = function (c, services, when) {
    var back = document.createElement("div"), sh = document.createElement("div");
    back.className = "fp-back"; sh.className = "fp-box sf-sheet"; sh.setAttribute("role", "dialog"); sh.setAttribute("aria-modal", "true"); sh.tabIndex = -1;
    sh.innerHTML = '<button type="button" class="fp-x" aria-label="Close">×</button><p class="fp-kick">Forms for this visit' + (when ? " · " + esc(day(when + "T12:00:00")) : "") + '</p><h2 class="fp-title">' + esc(c.name || c.email) + '</h2><div class="sf-body"></div>';
    var close = function () { back.remove(); sh.remove(); };
    back.addEventListener("click", close); sh.querySelector(".fp-x").addEventListener("click", close);
    document.body.append(back, sh); sh.focus();
    picker(sh.querySelector(".sf-body"), c, services, function () { close(); });
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".ap-forms"); if (!b) return;
    sheet({ email: String(b.getAttribute("data-email") || "").toLowerCase(), name: b.getAttribute("data-name") || "" }, String(b.getAttribute("data-services") || "").split(",").filter(Boolean), b.getAttribute("data-date"));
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
        return '<li class="sf-done"><b>' + esc(r.form_title) + (old ? ' <em class="sf-tag is-old">older version</em>' : "") + '</b><span>Signed ' + esc(day(r.signed_at)) + (r.signed_name ? " by " + esc(r.signed_name) : "") + " · version " + esc(r.form_version || 1) + "</span>" +
          '<button type="button" class="ch-link sf-view" data-i="' + i + '">' + (openResp === i ? "Hide" : "View") + "</button>" +
          (openResp === i ? '<dl class="sf-ans">' + (r.questions || []).map(function (q) { var a = (r.answers || {})[q.id]; return "<dt>" + esc(q.label) + "</dt><dd>" + esc(a === true ? "Agreed" : a === false ? "No" : Array.isArray(a) ? a.join(", ") : a || "—") + "</dd>"; }).join("") +
            (r.signature_png ? '<dt>Signature</dt><dd><img src="' + esc(r.signature_png) + '" alt="Signature of ' + esc(r.signed_name || "") + '" class="sf-sig"></dd>' : "") + "</dl>" : "") + "</li>";
      }).join("") + "</ul>" : '<p class="ch-none">Nothing signed yet. Forms they sign when booking show here too.</p>');
    if (picking) picker(box.querySelector(".sf-pick"), cur, [], function () { picking = false; refresh(); });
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
