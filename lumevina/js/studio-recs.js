/* Lumevina Studio — Recommended products, in a client's chart (Dec 19 2026, Evelyn)
 *
 * She picks products from her shelf for this client and, if she likes, writes them a note. They show in the client's
 * profile under "Recommended for You", each with Add to cart (js/recommended.js), so someone who held off at the
 * appointment can buy them later with one tap. Saving an empty list (and no note) takes the section away.
 *
 * LIVE   functions/client-plans → recs_get, recs_save (kept with their skin plan: client_plans.plan.recs)
 * DEMO   this browser (lumevina_recs), which the profile reads in the demo too
 */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var first = function (n) { return String(n || "").trim().split(" ")[0]; };
  var price = function (n) { n = Number(n || 0); return "$" + (n % 1 ? n.toFixed(2) : String(n)); };
  var day = function (iso) { return iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : ""; };
  var call = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/client-plans", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() }, body: JSON.stringify(body)
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var lget = function () { try { return JSON.parse(localStorage.getItem("lumevina_recs")) || {}; } catch (e) { return {}; } };
  var api = {
    get: function (email) { return LIVE ? call({ action: "recs_get", email: email }).then(function (j) { return j.recs; }) : Promise.resolve(lget()[email] || null); },
    save: function (c, ids, note) {
      if (LIVE) return call({ action: "recs_save", email: c.email, name: c.name, ids: ids, note: note }).then(function (j) { return j.recs; });
      var all = lget(), r = ids.length || note ? { ids: ids, note: note, at: new Date().toISOString() } : null;
      if (r) all[c.email] = r; else delete all[c.email];
      try { localStorage.setItem("lumevina_recs", JSON.stringify(all)); } catch (e) { /* private mode */ }
      return Promise.resolve(r);
    }
  };
  var toast = function (msg) {
    var t = document.querySelector(".ch-toast.rc-toast");
    if (!t) { t = document.createElement("div"); t.className = "ch-toast rc-toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("on"); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove("on"); }, 3400);
  };

  var cur = null, box = null, picked = [], note = "", savedAt = "", query = "", dirty = false;
  var INV = function () { return window.LumevinaInventory; };
  var shelf = function () { var I = INV(); return I && I.all ? I.all().filter(function (p) { return p && !p.hidden && !p.draft && p.kind !== "consult"; }) : []; };
  var prod = function (id) { var I = INV(); return I && I.get ? I.get(id) : null; };
  var label = function (p) { return ((p.brand ? p.brand + " " : "") + p.name).trim(); };

  var paint = function () {
    if (!box || !cur) return;
    var f1 = first(cur.name) || "them", q = query.trim().toLowerCase();
    var hits = q ? shelf().filter(function (p) { return picked.indexOf(p.id) === -1 && label(p).toLowerCase().indexOf(q) !== -1; }).slice(0, 8) : [];
    box.innerHTML = '<div class="ch-sec-h"><h3>Recommended products</h3><span class="ch-lock">Shows in ' + esc(f1) + '’s profile</span></div>' +
      '<div class="ch-card rc-card">' +
      (picked.length ? '<ul class="rc-list" role="list">' + picked.map(function (id, i) {
        var p = prod(id);
        return '<li><span><b>' + esc(p ? label(p) : id) + "</b>" + (p ? "<small>" + price(p.price) + "</small>" : "<small>No longer on your shelf</small>") + '</span><button type="button" class="ch-link rc-x" data-i="' + i + '" aria-label="Remove ' + esc(p ? label(p) : id) + '">Remove</button></li>';
      }).join("") + "</ul>" : '<p class="ch-none">Nothing recommended yet. Add products from your shelf below.</p>') +
      '<label class="rc-l">Add a product<input type="search" class="rc-q" placeholder="Search your shelf, e.g. serum" value="' + esc(query) + '" autocomplete="off"></label>' +
      (q ? (hits.length ? '<ul class="rc-hits" role="list">' + hits.map(function (p) { return '<li><button type="button" class="rc-add" data-id="' + esc(p.id) + '"><span>' + esc(label(p)) + "</span><small>" + price(p.price) + "</small><em>Add</em></button></li>"; }).join("") + "</ul>"
        : '<p class="ch-none">No product on your shelf matches “' + esc(query) + "”.</p>") : "") +
      '<label class="rc-l">A note for ' + esc(f1) + ' (optional)<textarea class="rc-note" rows="3" placeholder="e.g. Start the serum at night, every other day, for the first two weeks.">' + esc(note) + "</textarea></label>" +
      '<div class="rc-act"><button type="button" class="ch-btn sm rc-save"' + (dirty ? "" : " disabled") + ">" + (dirty ? "Save recommendations" : "Saved") + "</button>" +
      '<span class="rc-when">' + (savedAt ? "Last updated " + esc(day(savedAt)) : "") + "</span></div>" +
      '<p class="sf-fine">' + esc(f1) + " sees these in their profile under “Recommended for You”, each with Add to cart.</p></div>";
  };

  var load = function () {
    picked = []; note = ""; savedAt = ""; query = ""; dirty = false;
    box.innerHTML = '<div class="ch-sec-h"><h3>Recommended products</h3></div><p class="ch-none">Loading…</p>';
    var mine = cur;
    api.get(cur.email).then(function (r) {
      if (mine !== cur) return;
      picked = r && r.ids ? r.ids.slice() : []; note = (r && r.note) || ""; savedAt = (r && r.at) || ""; paint();
    }, function () { if (mine === cur) box.innerHTML = '<div class="ch-sec-h"><h3>Recommended products</h3></div><p class="ch-none">Couldn’t load their recommendations just now.</p>'; });
  };

  var wire = function () {
    if (box._rcWired) return; box._rcWired = true;
    box.addEventListener("input", function (e) {
      if (e.target.classList.contains("rc-q")) { query = e.target.value; var pos = e.target.selectionStart; paint(); var q2 = box.querySelector(".rc-q"); q2.focus(); try { q2.setSelectionRange(pos, pos); } catch (x) { /* search inputs */ } }
      if (e.target.classList.contains("rc-note")) { note = e.target.value; if (!dirty) { dirty = true; var sb = box.querySelector(".rc-save"); sb.disabled = false; sb.textContent = "Save recommendations"; } }
    });
    box.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.classList.contains("rc-add")) { if (picked.length >= 12) { toast("Up to 12 products."); return; } picked.push(b.getAttribute("data-id")); query = ""; dirty = true; paint(); var q3 = box.querySelector(".rc-q"); if (q3) q3.focus(); return; }
      if (b.classList.contains("rc-x")) { picked.splice(+b.getAttribute("data-i"), 1); dirty = true; paint(); return; }
      if (b.classList.contains("rc-save")) {
        b.disabled = true; b.textContent = "Saving…";
        api.save(cur, picked.slice(), note.trim()).then(function (r) {
          dirty = false; savedAt = r ? r.at : ""; if (!r) { picked = []; note = ""; }
          paint(); toast(r ? "Saved. " + (first(cur.name) || "They") + " sees them in their profile." : "Cleared. Nothing shows in their profile now.");
        }, function () { b.disabled = false; b.textContent = "Couldn’t save. Try again"; });
      }
    });
  };

  document.addEventListener("lumevina:chart-opened", function (e) {
    var d = e.detail || {};
    box = document.querySelector("#client-chart #ch-recs") || document.querySelector("#ch-recs");
    if (!box || !d.email) return;
    cur = { email: String(d.email).toLowerCase(), name: d.name || "" };
    wire(); load();
  });
  window.LumevinaRecs = { get: api.get };
})();
