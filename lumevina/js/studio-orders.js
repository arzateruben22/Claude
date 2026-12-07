/* Lumevina — dashboard: Online orders (Shelf & shipping)
 *
 * Every website order, sorted by what it needs from Evelyn:
 *
 *   In-spa pickup      waiting at the front: Ready for pickup (the client is
 *                      emailed), then Picked up
 *   Ship from the spa  from her shelf: Packed, then Shipped with the tracking
 *                      number (the client is emailed it), then Delivered
 *   Drop ship          her supplier ships it: Ordered from the supplier (the
 *                      brands and amounts to order are listed), then Shipped
 *                      with the supplier's tracking, then Delivered
 *
 * An order with both shelf and supplier items shows in both lists, each line
 * marked. Done and cancelled orders fold away at the bottom.
 *
 * DEMO: this browser's orders (localStorage "lumevina_orders", written by the
 * cart at checkout); an update is saved there, and Ask Lumevina reads it.
 * LIVE: functions/studio → orders (the list) and order_update (a status and
 * tracking, which also emails the client).
 */
(function () {
  "use strict";

  var card = document.getElementById("orders-card");
  if (!card) return;
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = !!(SHOP.supabase && SHOP.key);
  var INV = window.LumevinaInventory, SH = window.LumevinaShip;
  var listEl = card.querySelector(".or-list"), tabsEl = card.querySelector(".or-tabs"), msg = card.querySelector(".or-msg");
  var tab = "open", orders = [];

  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var money = function (n) { n = Number(n) || 0; return "$" + (n % 1 ? n.toFixed(2) : n); };
  var when = function (t) { return t ? new Date(t).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""; };
  var KIND = { pickup: "In-spa pickup", spa: "Ship from the spa", drop: "Drop ship" };
  var STATUS = { "new": "New", ready: "Ready for pickup", picked_up: "Picked up", packed: "Packed", ordered: "Ordered from supplier",
    shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled" };
  var DONE = { picked_up: 1, delivered: 1, cancelled: 1 };

  /* ── the orders, in one shape for both modes ── */
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var studio = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var fromLive = function (o) {
    return { id: o.ref || o.id, key: o.id, at: o.paid_at || o.created_at, name: o.name || "", email: o.email, delivery: o.delivery,
      items: (o.items || []).filter(function (i) { return !i.kind; }).map(function (i) { return { id: i.id, name: i.name, qty: i.qty, fulfill: i.fulfill || (o.delivery === "pickup" ? "pickup" : "spa") }; }),
      fulfillment: o.fulfillment || (o.delivery === "pickup" ? "pickup" : "spa"), status: o.fulfill_status || "new",
      tracking: o.tracking || "", carrier: o.carrier || "", address: o.address, total: (o.total_cents || 0) / 100, history: o.status_history || [],
      pickupDay: o.pickup_day || "", pickupWindow: o.pickup_window || "" };
  };
  var demoRead = function () { try { return JSON.parse(localStorage.getItem("lumevina_orders")) || []; } catch (e) { return []; } };
  var load = function () {
    if (!LIVE) {
      orders = demoRead().filter(function (o) { return o.items && o.items.some(function (i) { return i.fulfill && i.fulfill !== "none"; }) || o.delivery === "ship" || o.delivery === "pickup"; })
        .map(function (o) {
          o.items = (o.items || []).map(function (i) { if (!i.fulfill) i.fulfill = o.delivery === "pickup" ? "pickup" : "spa"; return i; });
          o.fulfillment = o.fulfillment || (o.delivery === "pickup" ? "pickup" : "spa"); o.status = o.status || "new"; o.history = o.history || [];
          return o;
        });
      paint();
      return;
    }
    if (!studioKey()) { listEl.textContent = ""; listEl.appendChild(el("li", "or-none", "Add your studio key (Lumevina Studio, in Settings) to see website orders.")); return; }
    studio({ action: "orders", limit: 100 }).then(function (j) { orders = (j.orders || []).filter(function (o) { return o.delivery !== "none"; }).map(fromLive); paint(); },
      function () { listEl.textContent = ""; listEl.appendChild(el("li", "or-none", "Couldn't load orders. Check the connection.")); });
  };

  var kindsOf = function (o) {
    var k = []; o.items.forEach(function (i) { if (i.fulfill && i.fulfill !== "none" && k.indexOf(i.fulfill) === -1) k.push(i.fulfill); });
    return k.length ? k : [o.fulfillment === "mixed" ? "drop" : o.fulfillment];
  };
  /* the next steps from where it is now */
  var nextSteps = function (o) {
    var k = kindsOf(o), s = o.status;
    if (DONE[s]) return [];
    if (k.length === 1 && k[0] === "pickup") return s === "new" ? ["ready"] : s === "ready" ? ["picked_up"] : [];
    var drop = k.indexOf("drop") !== -1;
    if (s === "new") return drop ? ["ordered"] : ["packed", "shipped"];
    if (s === "ordered" || s === "packed") return ["shipped"];
    if (s === "shipped") return ["delivered"];
    return [];
  };

  var update = function (o, status, extra) {
    extra = extra || {};
    var stamp = { status: status, at: new Date().toISOString() };
    if (extra.tracking) { stamp.tracking = extra.tracking; stamp.carrier = extra.carrier; }
    if (!LIVE) {
      var all = demoRead(), rec = all.filter(function (x) { return x.id === o.id; })[0];
      if (!rec) return;
      rec.status = status; rec.history = (rec.history || []).concat(stamp);
      if (extra.tracking) { rec.tracking = extra.tracking; rec.carrier = extra.carrier; }
      try { localStorage.setItem("lumevina_orders", JSON.stringify(all)); } catch (e) { /* private mode */ }
      /* her packing list (Shipping, below) follows when it ships from the spa */
      if (status === "shipped" && SH && SH.list) {
        var shp = SH.list().filter(function (r) { return r.order === o.id && r.status !== "shipped"; })[0];
        if (shp) SH.markShipped(shp.id, { tracking: extra.tracking || "" });
      }
      msg.textContent = (status === "ready" ? "Marked ready. " : status === "shipped" ? "Marked shipped. " : "Updated. ") +
        (status === "ready" || status === "shipped" || status === "delivered" ? "Live, " + (o.name || o.email) + " gets an email with this update." : "");
      load();
      return;
    }
    msg.textContent = "Saving…";
    studio({ action: "order_update", id: o.key, status: status, tracking: extra.tracking || undefined, carrier: extra.carrier || undefined })
      .then(function (j) { msg.textContent = "Updated." + (j.emailed ? " " + (o.name || o.email) + " was emailed." : ""); load(); },
        function (e) { msg.textContent = e && e.reason === "tracking" ? "Add the tracking number first." : "Didn't save. Check the connection and try again."; });
  };

  var row = function (o) {
    var li = el("li", "or-order"), kinds = kindsOf(o);
    var head = el("div", "or-head");
    var t = el("div", "or-title");
    t.appendChild(el("strong", "", o.id + " · " + (o.name || o.email || "A client")));
    t.appendChild(el("span", "", when(o.at) + " · " + money(o.total)));
    head.appendChild(t);
    var pills = el("div", "or-pills");
    kinds.forEach(function (k) { pills.appendChild(el("span", "or-kind is-" + k, KIND[k] || k)); });
    pills.appendChild(el("span", "or-status is-" + o.status, STATUS[o.status] || o.status));
    head.appendChild(pills);
    li.appendChild(head);

    var items = el("ul", "or-items");
    o.items.filter(function (i) { return i.fulfill !== "none"; }).forEach(function (i) {
      var p = INV && INV.get(i.id);
      var line = el("li", "", i.qty + " × " + i.name);
      line.appendChild(el("span", "or-line-k is-" + i.fulfill, i.fulfill === "drop" ? "Supplier" + (p && p.brand ? ": " + p.brand : "") : i.fulfill === "pickup" ? "Pickup" : "From your shelf"));
      items.appendChild(line);
    });
    li.appendChild(items);
    /* the pickup time the client chose (or changed to): it's at the building's front desk by then */
    if (o.delivery === "pickup" && o.pickupDay) {
      var pw = { am: { 6: "Morning 9:30 AM–11:30 AM", x: "Morning 8:30 AM–12:30 PM" }, pm: { 6: "Midday 11:30 AM–1:30 PM", 5: "Afternoon 12:30 PM–4:30 PM", x: "Afternoon 12:30 PM–6:30 PM" } };
      var pd = new Date(o.pickupDay + "T12:00:00"), dw = pd.getDay(), tbl = pw[o.pickupWindow] || pw.am;
      li.appendChild(el("p", "or-pickup", "Pickup: " + pd.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " · " + (tbl[dw] || tbl.x) + " · leave it at the front desk before then"));
    }
    if (o.address && o.delivery === "ship") {
      var a = o.address;
      li.appendChild(el("p", "or-addr", "Ship to: " + [a.name || o.name, a.street + (a.apt ? " " + a.apt : ""), a.city + ", " + a.state + " " + a.zip].filter(Boolean).join(" · ")));
    }
    if (o.tracking) {
      var tr = el("p", "or-track", "Tracking: " + (o.carrier ? o.carrier + " " : "") + o.tracking + " ");
      if (SH && SH.trackUrl) { var ta = el("a", "", "Track"); ta.href = SH.trackUrl(o.tracking); ta.target = "_blank"; ta.rel = "noopener"; tr.appendChild(ta); }
      li.appendChild(tr);
    }

    var acts = el("div", "or-acts"), steps = nextSteps(o);
    steps.forEach(function (st) {
      if (st === "shipped") {
        var f = el("form", "or-ship");
        var car = el("select"); ["USPS", "UPS", "FedEx", "Other"].forEach(function (c) { var op = el("option", "", c); op.value = c; car.appendChild(op); });
        car.setAttribute("aria-label", "Carrier");
        var num = el("input"); num.type = "text"; num.placeholder = "Tracking number"; num.setAttribute("aria-label", "Tracking number for " + o.id);
        var go = el("button", "bk-export", "Mark shipped"); go.type = "submit";
        f.append(car, num, go);
        f.addEventListener("submit", function (e) { e.preventDefault(); var n = num.value.trim(); if (!n) { msg.textContent = "Add the tracking number first."; num.focus(); return; } update(o, "shipped", { tracking: n, carrier: car.value }); });
        acts.appendChild(f);
        return;
      }
      var b = el("button", st === steps[0] ? "bk-export" : "crm-plan-btn", st === "ready" ? "Ready for pickup" : st === "picked_up" ? "Picked up" : st === "packed" ? "Packed" : st === "ordered" ? "Ordered from supplier" : st === "delivered" ? "Delivered" : STATUS[st]);
      b.type = "button"; b.addEventListener("click", function () { update(o, st); });
      acts.appendChild(b);
    });
    if (o.status === "new" || o.status === "ready" || o.status === "packed" || o.status === "ordered") {
      var cx = el("button", "crm-plan-btn or-cancel", "Cancel"); cx.type = "button";
      cx.addEventListener("click", function () { if (cx.dataset.arm !== "1") { cx.dataset.arm = "1"; cx.textContent = "Tap again (refund it in Stripe)"; return; } update(o, "cancelled"); });
      acts.appendChild(cx);
    }
    if (acts.children.length) li.appendChild(acts);
    /* what to order from each supplier */
    if (kinds.indexOf("drop") !== -1 && o.status === "new") {
      var byBrand = {};
      o.items.filter(function (i) { return i.fulfill === "drop"; }).forEach(function (i) {
        var p = INV && INV.get(i.id), b = (p && p.brand) || "Supplier";
        (byBrand[b] = byBrand[b] || []).push(i.qty + " × " + (p ? p.name : i.name));
      });
      li.appendChild(el("p", "or-supplier", "To order: " + Object.keys(byBrand).map(function (b) { return b + " (" + byBrand[b].join(", ") + ")"; }).join("; ") + ". Have it sent to the address above."));
    }
    if (o.history && o.history.length > 1) {
      li.appendChild(el("p", "or-hist", o.history.map(function (h) { return (STATUS[h.status] || h.status) + " " + when(h.at); }).join(" → ")));
    }
    return li;
  };

  var TABS = [["open", "Needs you"], ["pickup", "In-spa pickup"], ["spa", "Ship from the spa"], ["drop", "Drop ship"], ["done", "Done"]];
  var paint = function () {
    tabsEl.textContent = "";
    var count = function (k) {
      return orders.filter(function (o) { return k === "open" ? !DONE[o.status] : k === "done" ? !!DONE[o.status] : !DONE[o.status] && kindsOf(o).indexOf(k) !== -1; }).length;
    };
    TABS.forEach(function (t) {
      var b = el("button", "or-tab", t[1] + " · " + count(t[0])); b.type = "button";
      b.setAttribute("aria-pressed", String(tab === t[0]));
      b.addEventListener("click", function () { tab = t[0]; paint(); });
      tabsEl.appendChild(b);
    });
    listEl.textContent = "";
    var show = orders.filter(function (o) {
      return tab === "open" ? !DONE[o.status] : tab === "done" ? !!DONE[o.status] : !DONE[o.status] && kindsOf(o).indexOf(tab) !== -1;
    });
    if (!show.length) { listEl.appendChild(el("li", "or-none", tab === "done" ? "Nothing finished yet." : "Nothing waiting here. New website orders show up as they're paid.")); return; }
    show.forEach(function (o) { listEl.appendChild(row(o)); });
  };

  load();
  window.addEventListener("storage", function (e) { if (e.key === "lumevina_orders") load(); });
  document.addEventListener("lumevina:studio-key", load);
  if (LIVE) setInterval(function () { if (!document.hidden) load(); }, 120000);
})();
