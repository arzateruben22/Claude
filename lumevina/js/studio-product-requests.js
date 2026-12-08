/* Lumevina Studio — Product requests: what clients ask Evelyn to carry or restock
 *
 * Every "Request a product" from the shop (the line under the search, a search that matched nothing, a sold-out
 * product's Request button; js/product-request.js) is saved by functions/ask as one of her Questions, where she replies
 * by email, and as a row in product_requests. This card is the tally: the same product asked for more than once is one
 * entry, most asked first, with who asked, how they'd like it (ship or pickup) and anything they added. She marks each
 * request Replied, Ordered in, Stocked or Not carrying; "Open" shows what still needs her.
 *
 * LIVE: functions/studio → product_requests (the list) and product_request_set (one request's status).
 */
(function () {
  "use strict";

  var card = document.getElementById("product-requests");
  if (!card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = !!(SHOP.supabase && SHOP.key);
  var listEl = card.querySelector(".pq-list"), tabsEl = card.querySelector(".pq-tabs"), msg = card.querySelector(".pq-msg"), sumEl = card.querySelector(".pq-sum");
  var tab = "open", rows = [];
  var STATUS = { "new": "New", replied: "Replied", ordered: "Ordered in", stocked: "Stocked", declined: "Not carrying" };
  var CLOSED = { stocked: 1, declined: 1 };
  var PREFER = { ship: "Ship it", pickup: "Pickup at the spa", either: "Ship or pickup" };

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var day = function (t) { return t ? new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""; };
  var say = function (t) { msg.textContent = t || ""; };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var studio = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  };

  /* the same product however it was typed: "Glymed Plus  Serum Plus!" and "glymed plus serum plus" are one entry */
  var norm = function (s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); };
  /* a brand typed into the product ("face reality hydrabalance gel") is dropped, whether or not they filled in Brand:
     every brand in the shop, plus any a client wrote */
  var known = [];
  var keyOf = function (r) {
    var p = norm(r.product);
    for (var i = 0; i < known.length; i++) if (p.indexOf(known[i] + " ") === 0) { p = p.slice(known[i].length + 1); break; }
    return p;
  };
  var groups = function () {
    var C = window.LUMEVINA_CATALOG, seen = {};
    ((C && C.brands) || []).concat(rows.map(function (r) { return r.brand; })).forEach(function (b) { b = norm(b); if (b) seen[b] = 1; });
    known = Object.keys(seen).sort(function (a, b) { return b.length - a.length; });
    var by = {};
    rows.forEach(function (r) {
      var k = keyOf(r);
      if (!by[k]) by[k] = { key: k, items: [], brands: {} };
      by[k].items.push(r);
      if (r.brand) by[k].brands[r.brand] = (by[k].brands[r.brand] || 0) + 1;
    });
    return Object.keys(by).map(function (k) {
      var g = by[k];
      g.items.sort(function (a, b) { return a.created_at < b.created_at ? 1 : -1; });
      g.brand = Object.keys(g.brands).sort(function (a, b) { return g.brands[b] - g.brands[a]; })[0] || "";
      g.name = g.items[0].product;
      g.people = Object.keys(g.items.reduce(function (m, r) { m[String(r.email).toLowerCase()] = 1; return m; }, {})).length;
      g.last = g.items[0].created_at;
      g.open = g.items.filter(function (r) { return !CLOSED[r.status]; }).length;
      return g;
    }).sort(function (a, b) { return (b.people - a.people) || (a.last < b.last ? 1 : -1); });
  };

  var setStatus = function (ids, status) {
    say("Saving…");
    return Promise.all(ids.map(function (id) { return studio({ action: "product_request_set", id: id, status: status }); }))
      .then(function () {
        rows.forEach(function (r) { if (ids.indexOf(r.id) !== -1) r.status = status; });
        say("Saved."); paint();
      }, function () { say("That didn’t save. Check your connection and try again."); });
  };

  var statusSelect = function (value, label, onPick) {
    var s = el("select");
    s.setAttribute("aria-label", label);
    Object.keys(STATUS).forEach(function (k) { var o = el("option", null, STATUS[k]); o.value = k; s.appendChild(o); });
    if (value) s.value = value; else { var ph = el("option", null, "Mark all as…"); ph.value = ""; ph.disabled = true; s.insertBefore(ph, s.firstChild); s.value = ""; }
    s.addEventListener("change", function () { if (s.value) onPick(s.value); });
    return s;
  };

  var paintTabs = function (all) {
    tabsEl.textContent = "";
    [["open", "Open", all.filter(function (g) { return g.open; }).length], ["all", "All", all.length]].forEach(function (t) {
      var b = el("button", "or-tab", t[1] + " · " + t[2]);
      b.type = "button";
      b.setAttribute("aria-pressed", tab === t[0] ? "true" : "false");
      b.addEventListener("click", function () { tab = t[0]; paint(); });
      tabsEl.appendChild(b);
    });
  };

  var paint = function () {
    var all = groups();
    paintTabs(all);
    var since = Date.now() - 90 * 864e5;
    var recent = rows.filter(function (r) { return new Date(r.created_at).getTime() >= since; });
    var top = all.filter(function (g) { return g.people > 1; }).slice(0, 3).map(function (g) { return (g.brand ? g.brand + " " : "") + g.name + " (" + g.people + ")"; });
    sumEl.textContent = rows.length
      ? recent.length + (recent.length === 1 ? " request" : " requests") + " in the last 90 days" + (top.length ? " · Asked for most: " + top.join(", ") : "")
      : "";
    listEl.textContent = "";
    var shown = all.filter(function (g) { return tab === "all" || g.open; });
    if (!shown.length) {
      listEl.appendChild(el("li", "or-none", rows.length ? "Nothing open: every request is marked Stocked or Not carrying." : "No requests yet. When a client uses Request a product in the shop, it shows here and in your Questions."));
      return;
    }
    shown.forEach(function (g) {
      var li = el("li", "or-order pq-group");
      var head = el("div", "or-head");
      var title = el("div", "or-title");
      title.appendChild(el("strong", null, (g.brand ? g.brand + " · " : "") + g.name));
      title.appendChild(el("span", null, g.items.length + (g.items.length === 1 ? " request" : " requests") +
        (g.people !== g.items.length ? " from " + g.people + (g.people === 1 ? " client" : " clients") : "") + " · last " + day(g.last)));
      head.appendChild(title);
      var pills = el("div", "or-pills");
      if (g.people > 1) pills.appendChild(el("span", "or-status is-new", "Asked " + g.people + "×"));
      if (g.open) pills.appendChild(el("span", "or-kind", g.open + " open"));
      head.appendChild(pills);
      li.appendChild(head);

      var ul = el("ul", "pq-people");
      g.items.forEach(function (r) {
        var p = el("li", "pq-person");
        var line = el("p", "pq-line");
        line.appendChild(el("strong", null, r.name || "A client"));
        line.appendChild(document.createTextNode(" · "));
        var a = el("a", null, r.email);
        a.href = "mailto:" + encodeURIComponent(r.email) + "?subject=" + encodeURIComponent("Your product request: " + (r.brand ? r.brand + " " : "") + r.product);
        line.appendChild(a);
        line.appendChild(document.createTextNode(" · " + (PREFER[r.prefer] || PREFER.either) + " · " + day(r.created_at) + (r.source === "sold_out" ? " · was sold out" : "")));
        p.appendChild(line);
        if (r.product !== g.name || (r.brand && r.brand !== g.brand)) p.appendChild(el("p", "pq-asked", "Asked as: " + (r.brand ? r.brand + " " : "") + r.product));
        if (r.note) p.appendChild(el("p", "pq-note", "“" + r.note + "”"));
        var acts = el("div", "or-acts");
        acts.appendChild(statusSelect(r.status, "Status of " + (r.name || "this") + "'s request", function (v) { setStatus([r.id], v); }));
        if (r.question_id) { var q = el("a", "pq-reply", "Reply in Questions"); q.href = "#/tool/questions"; acts.appendChild(q); }
        p.appendChild(acts);
        ul.appendChild(p);
      });
      li.appendChild(ul);
      if (g.items.length > 1) {
        var gacts = el("div", "or-acts pq-all");
        gacts.appendChild(statusSelect("", "Mark every request for " + g.name, function (v) { setStatus(g.items.map(function (r) { return r.id; }), v); }));
        li.appendChild(gacts);
      }
      listEl.appendChild(li);
    });
  };

  var load = function () {
    if (!LIVE) { rows = []; paint(); say("Requests show here once the website is live."); return; }
    if (!studioKey()) { rows = []; paint(); return; }
    say("Loading…");
    studio({ action: "product_requests" }).then(function (j) { rows = j.requests || []; say(""); paint(); },
      function () { say("Product requests didn’t load. Check your connection and reopen this screen."); });
  };
  load();
  /* reopening the screen, or coming back to the app, picks up new requests */
  window.addEventListener("hashchange", function () { if (/product-requests|tool\/requests/.test(location.hash)) load(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && card.offsetParent) load(); });
  window.LumevinaProductRequests = { reload: load };
})();
