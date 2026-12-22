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
 * An order with both shelf and supplier items shows in both lists. Each shipped
 * order is laid out as its packages (Dec 22 2026): one box for what leaves her
 * shelf, one for each supplier, each with its own Add tracking; the client is
 * emailed each package on its own (server: _shared/packages.ts). Edit order
 * changes who ships each product, the address, or mail and pickup. Done and cancelled orders fold away at the bottom.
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
  var KIND = { pickup: "In-spa pickup", spa: "Ship from the spa", drop: "Drop ship", digital: "Gift / online" };
  var STATUS = { "new": "New", signed: "Signed & tipped", ready: "Ready for pickup", picked_up: "Picked up", packed: "Packed", ordered: "Ordered from supplier",
    shipped: "Shipped", delivered: "Delivered", edited: "Edited", pickup_changed: "Pickup time changed", cancelled: "Cancelled", sent: "Sent by email" };
  var DONE = { picked_up: 1, delivered: 1, cancelled: 1, sent: 1 };
  /* finished: delivered, picked up, cancelled, or refunded in full */
  var isDone = function (o) { return !!DONE[o.status] || !!o.fullyRefunded; };

  /* ── the orders, in one shape for both modes ── */
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var studio = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  /* Lumevina's First-Ever Holiday Sale (Dec 18–21): create-checkout saves base_cents (the regular price) and holiday_pct on each skincare line it discounted */
  var holidayOf = function (items) {
    var pct = 0, off = 0;
    (items || []).forEach(function (i) { if (i && i.holiday_pct) { pct = Math.max(pct, Number(i.holiday_pct) || 0); off += ((Number(i.base_cents) || 0) - (Number(i.price_cents) || 0)) * (Number(i.qty) || 0); } });
    return pct > 0 && off > 0 ? { pct: pct, off: off / 100 } : null;
  };
  var fromLive = function (o) { return packed(shape(o)); };
  /* sent or ordered before each package was tracked on its own: read as one package (same as the server's linesOf) */
  var packed = function (o) {
    if (o.delivery !== "ship" || o.items.some(function (i) { return i.ship || i.step; })) return o;
    var st = o.status, at = (o.history.filter(function (h) { return h.status === "shipped"; }).pop() || {}).at || o.at;
    o.items.forEach(function (i) {
      if (i.fulfill !== "spa" && i.fulfill !== "drop") return;
      if (st === "shipped" || st === "delivered") i.ship = { p: "1", tracking: o.tracking, carrier: o.carrier, at: at };
      else if ((st === "ordered" && i.fulfill === "drop") || (st === "packed" && i.fulfill === "spa")) i.step = st;
    });
    return o;
  };
  var shape = function (o) {
    var digital = o.delivery === "none";   /* gift certificates, an online consult: nothing to pack (shown so they can be refunded) */
    var refunded = (o.status_history || []).reduce(function (s, h) { return s + (h && h.status === "refunded" ? Number(h.cents) || 0 : 0); }, 0);
    return { id: o.ref || o.id, key: o.id, at: o.paid_at || o.created_at, name: o.name || "", email: o.email, delivery: o.delivery,
      items: (o.items || []).filter(function (i) { return !i.kind; }).map(function (i) { return { id: i.id, name: i.name, qty: i.qty, ship: i.ship || null, step: i.step || "", fulfill: digital ? "none" : i.fulfill || (o.delivery === "pickup" ? "pickup" : "spa") }; }),
      holiday: holidayOf(o.items),
      gifts: (o.gifts || []).map(function (g) { return (g.label || "Gift certificate") + " " + money((Number(g.amount_cents) || 0) / 100) + (g.recipient_name ? " for " + g.recipient_name : ""); }),
      card: !!o.stripe_payment_intent, refunded: refunded / 100, fullyRefunded: o.status === "refunded",
      fulfillment: digital ? "digital" : o.fulfillment || (o.delivery === "pickup" ? "pickup" : "spa"),
      status: digital ? (o.fulfill_status === "cancelled" ? "cancelled" : "sent") : o.fulfill_status || "new",
      tracking: o.tracking || "", carrier: o.carrier || "", address: o.address, total: (o.total_cents || 0) / 100, history: o.status_history || [],
      pickupDay: o.pickup_day || "", pickupWindow: o.pickup_window || "" };
  };
  var demoRead = function () { try { return JSON.parse(localStorage.getItem("lumevina_orders")) || []; } catch (e) { return []; } };
  var load = function (said) {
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
    if (!studioKey()) { listEl.textContent = ""; listEl.appendChild(el("li", "or-none", "Sign in to Studio to see website orders.")); return; }
    studio({ action: "orders", limit: 100 }).then(function (j) { if (openForm && document.contains(openForm)) return; orders = (j.orders || []).map(fromLive); paint(); if (typeof said === "string") { msg.textContent = said; back(); } },
      function () { listEl.textContent = ""; listEl.appendChild(el("li", "or-none", "Couldn't load orders. Check the connection.")); });
  };

  /* after a change: back to the top of that order, where it says what happened */
  var back = function () {
    var li = told && listEl.querySelector('[data-order="' + told.key + '"]');
    if (li) li.scrollIntoView({ block: "start" });
    else card.scrollIntoView({ block: "start" });
  };
  var kindsOf = function (o) {
    if (o.fulfillment === "digital") return ["digital"];
    var k = []; o.items.forEach(function (i) { if (i.fulfill && i.fulfill !== "none" && k.indexOf(i.fulfill) === -1) k.push(i.fulfill); });
    return k.length ? k : [o.fulfillment === "mixed" ? "drop" : o.fulfillment];
  };
  /* the next steps from where it is now */
  var nextSteps = function (o) {
    var k = kindsOf(o), s = o.status;
    if (isDone(o)) return [];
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

  /* Refund: everything that's left by default, or type a smaller amount; a second tap sends it through Stripe
     (functions/studio → order_refund). The client is emailed; a full refund also stops the order if it hasn't gone
     out, voids its unused gift certificates and takes its points back. */
  var REFUND_WHY = { amount: "That's more than is left to refund.", already_refunded: "This order is already refunded in full.",
    no_card: "This one wasn't paid by card through Stripe, so there's nothing to send back here.", not_paid: "This order isn't paid yet.",
    stripe: "Couldn't reach Stripe. Try again in a minute.", charge_already_refunded: "Stripe says it's already refunded." };
  var refundBtn = function (o, li) {
    var wrap = el("div", "or-refund");
    var open = el("button", "crm-plan-btn or-refund-open", "Refund"); open.type = "button";
    wrap.appendChild(open);
    open.addEventListener("click", function () {
      if (wrap.querySelector("form")) return;
      var left = Math.max(0, Math.round((o.total - o.refunded) * 100) / 100);
      var f = el("form", "or-ship");
      var amt = el("input"); amt.type = "text"; amt.inputMode = "decimal"; amt.value = left.toFixed(2);
      amt.setAttribute("aria-label", "Amount to refund for " + o.id);
      var go = el("button", "bk-export", "Refund $" + left.toFixed(2)); go.type = "submit";
      var no = el("button", "crm-plan-btn", "Not now"); no.type = "button";
      var note = el("p", "or-hist", "Full amount: the order is refunded and stopped, its points come back off, and any unused gift certificate from it stops working. Type less for part. " + (o.name || o.email) + " gets an email.");
      var amount = function () { var n = Number(String(amt.value).replace(/[$,\s]/g, "")); return isFinite(n) ? Math.round(n * 100) : NaN; };
      amt.addEventListener("input", function () { go.dataset.arm = ""; var c = amount(); go.textContent = c > 0 ? "Refund $" + (c / 100).toFixed(2) : "Refund"; });
      no.addEventListener("click", function () { f.remove(); note.remove(); open.hidden = false; });
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var c = amount();
        if (!(c > 0)) { msg.textContent = "Type how much to refund."; amt.focus(); return; }
        if (c > Math.round(left * 100)) { msg.textContent = "That's more than the $" + left.toFixed(2) + " left on this order."; amt.focus(); return; }
        if (go.dataset.arm !== "1") { go.dataset.arm = "1"; go.textContent = "Tap again to refund $" + (c / 100).toFixed(2); return; }
        go.disabled = true; amt.disabled = true; msg.textContent = "Refunding…";
        studio({ action: "order_refund", id: o.key, cents: c }).then(function (j) {
          var bits = ["Refunded " + money(j.refunded_cents / 100) + (j.full ? " (the whole order)" : "") + "."];
          if (j.emailed) bits.push((o.name || o.email) + " was emailed.");
          if (j.voided && j.voided.length) bits.push("Gift certificate " + j.voided.join(", ") + " no longer works.");
          if (j.used && j.used.length) bits.push("Gift certificate " + j.used.join(", ") + " was already used, so it still works for what's left on it.");
          if (j.points) bits.push(j.points + " points taken back.");
          msg.textContent = bits.join(" ");
          load();
        }, function (e) {
          go.disabled = false; amt.disabled = false; go.dataset.arm = "";
          msg.textContent = (e && (REFUND_WHY[e.reason] || e.message)) || "The refund didn't go through. Nothing was sent; try again.";
          go.textContent = "Refund $" + ((amount() || 0) / 100).toFixed(2);
        });
      });
      f.append(amt, go, no);
      open.hidden = true;
      wrap.append(f, note);
      amt.focus();
    });
    return wrap;
  };

  /* ── A shipped order, package by package ── */
  var mails = function (i) { return i.fulfill === "spa" || i.fulfill === "drop"; };
  var byPackage = function (o) { return LIVE && o.delivery === "ship" && o.items.some(mails); };
  var keyOf = function (i) { return i.fulfill + ":" + i.id; };
  var firstName = function (o) { return String(o.name || "").split(" ")[0] || "the client"; };
  var brandOf = function (i) { var p = INV && INV.get(i.id); return (p && p.brand) || "Supplier"; };
  var groupsOf = function (o) {
    var sent = [], left = [], at = {};
    o.items.filter(mails).forEach(function (i) {
      var k = i.ship ? "s:" + i.ship.p : i.fulfill === "spa" ? "spa" : "drop:" + brandOf(i);
      if (!at[k]) {
        at[k] = { key: k, ship: i.ship, kind: i.fulfill, who: i.fulfill === "spa" ? "From your shelf" : brandOf(i) === "Supplier" ? "Supplier ships it" : brandOf(i) + " ships it", items: [] };
        (i.ship ? sent : left).push(at[k]);
      }
      at[k].items.push(i);
      if (i.ship && i.fulfill !== at[k].kind) at[k].kind = "both";
    });
    left.sort(function (a, b) { return (a.kind === "spa" ? 0 : 1) - (b.kind === "spa" ? 0 : 1); });
    return { sent: sent, left: left };
  };
  /* which carrier a number is from: UPS starts 1Z, FedEx is 12 or 15 digits, the post office's are longer */
  var carrierOf = function (t) { t = String(t || "").replace(/\s+/g, ""); return /^1Z/i.test(t) ? "UPS" : /^(\d{12}|\d{15})$/.test(t) ? "FedEx" : "USPS"; };
  var trackUrl = function (t, c) {
    t = encodeURIComponent(t);
    return c === "UPS" ? "https://www.ups.com/track?tracknum=" + t : c === "FedEx" ? "https://www.fedex.com/fedextrack/?trknbr=" + t : c === "Other" ? "" : "https://tools.usps.com/go/TrackConfirmAction?tLabels=" + t;
  };
  var told = null;                     /* what just happened, said on the order itself (the card's own line can be off her screen) */
  var busy = false, openForm = null;   /* a form she's typing in: the two-minute refresh waits for it */
  var OFTEN = { tracking: "Add the tracking number first.", nothing: "That was already done. The list is up to date now.", closed: "This order is cancelled or refunded, so it can't be changed.",
    already_sent: "Part of this order already went out. Undo that package first.", not_shipped: "This order isn't being shipped.", quantity: "That's more than they ordered.",
    "unknown action": "Studio's server needs its update before this works." };
  var FIELD = { street: "street address", city: "city", state: "2-letter state", zip: "ZIP code" };
  var act = function (body, said) {
    if (busy) return; busy = true;
    msg.textContent = "Saving…";
    studio(body).then(function (j) { busy = false; openForm = null; told = { key: body.id, text: said(j) }; load(told.text); document.dispatchEvent(new CustomEvent("lumevina:orders-changed", { detail: "orders" })); }, function (e) {
      busy = false;
      var why = e && (e.reason === "address" ? "Check the " + (FIELD[e.field] || "address") + "." : OFTEN[e.reason] || OFTEN[e.error]);
      say(why || "Didn't save. Check the connection and try again.");
      if (e && (e.reason === "nothing" || e.reason === "closed")) { openForm = null; told = { key: body.id, text: why }; load(why); }
    });
  };
  var say = function (t) { msg.textContent = t; if (openForm) { var n = openForm.querySelector(".or-say"); if (n) n.textContent = t; } };
  var btn = function (cls, text, fn) { var b = el("button", cls, text); b.type = "button"; if (fn) b.addEventListener("click", fn); return b; };
  var field = function (text, input) { var l = el("label", "or-field"); l.appendChild(el("span", "", text)); l.appendChild(input); return l; };
  var show = function (host, form) {
    if (openForm && openForm._close) openForm._close();
    openForm = form; host.appendChild(form);
    form._close = function () { form.remove(); if (form._back) form._back(); if (openForm === form) openForm = null; };
  };
  /* the tracking form: for a package going out, or a wrong number being fixed */
  var trackForm = function (o, g, fix) {
    var f = el("form", "or-form"), picks = [], touched = false;
    if (!fix && g.items.length > 1) {
      var fs = el("fieldset", "or-picks"); fs.appendChild(el("legend", "", "What's in this package?"));
      g.items.forEach(function (i) {
        var l = el("label", "or-pick"), c = el("input"); c.type = "checkbox"; c.checked = true; c.value = keyOf(i);
        l.append(c, el("span", "", i.qty + " × " + i.name)); picks.push(c); fs.appendChild(l);
      });
      f.appendChild(fs);
    }
    var num = el("input"); num.type = "text"; num.autocomplete = "off"; num.spellcheck = false; num.setAttribute("autocapitalize", "characters"); num.placeholder = "Paste it here";
    var car = el("select"); ["USPS", "UPS", "FedEx", "Other"].forEach(function (c) { var op = el("option", "", c); op.value = c; car.appendChild(op); });
    if (fix) { num.value = g.ship.tracking; car.value = g.ship.carrier || "Other"; touched = true; }
    num.addEventListener("input", function () { if (!touched || fix) car.value = carrierOf(num.value); });
    car.addEventListener("change", function () { touched = true; });
    var row2 = el("div", "or-two"); row2.append(field("Tracking number", num), field("Carrier", car)); f.appendChild(row2);
    var tell = null;
    if (fix) { var l = el("label", "or-pick"); tell = el("input"); tell.type = "checkbox"; tell.checked = true; l.append(tell, el("span", "", "Email " + firstName(o) + " the new number")); f.appendChild(l); }
    var go = el("button", "bk-export", fix ? "Save number" : "Send tracking to " + firstName(o)); go.type = "submit";
    var acts = el("div", "or-acts"); acts.append(go, btn("crm-plan-btn", "Cancel", function () { f._close(); msg.textContent = ""; })); f.appendChild(acts);
    f.appendChild(el("p", "or-say")).setAttribute("role", "status");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var t = num.value.replace(/\s+/g, "");
      if (!t) { say("Add the tracking number first."); num.focus(); return; }
      if (fix) { act({ action: "order_package_fix", id: o.key, p: g.ship.p, tracking: t, carrier: car.value, tell: tell.checked }, function (j) { return "Tracking number saved." + (j.emailed ? " " + firstName(o) + " was emailed the new one." : tell.checked ? " The email didn't go out, so let " + firstName(o) + " know." : ""); }); return; }
      var keys = picks.length ? picks.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }) : g.items.map(keyOf);
      if (!keys.length) { say("Pick at least one product for this package."); return; }
      act({ action: "order_package", id: o.key, lines: keys, tracking: t, carrier: car.value }, function (j) {
        return (j.emailed ? firstName(o) + " was emailed the tracking for this package." : "Saved, but the email didn't go out. Send " + firstName(o) + " the number yourself.") + (j.part ? " The rest of the order is still waiting." : " That's the whole order.");
      });
    });
    return f;
  };
  var packagesEl = function (o) {
    var g = groupsOf(o), all = g.sent.concat(g.left), wrap = el("div", "or-packs");
    var top = el("div", "or-top");
    top.appendChild(el("p", "or-count", all.length === 1 ? (g.left.length ? "1 package" : "Package sent") : g.left.length ? g.sent.length + " of " + all.length + " packages sent" : "All " + all.length + " packages sent"));
    if (canEdit(o)) top.appendChild(editBtn(o));
    wrap.appendChild(top);
    g.left.concat(g.sent).forEach(function (x) {
      var b = el("section", "or-pack" + (x.ship ? " is-sent" : "")), h = el("div", "or-pack-h");
      h.appendChild(el("strong", "", x.kind === "both" ? "Your shelf and supplier" : x.who));
      var step = x.items.every(function (i) { return i.step; }) ? x.items[0].step : "";
      h.appendChild(el("span", "or-pack-s", x.ship ? "✓ Sent" : step === "ordered" ? "Ordered, waiting for tracking" : step === "packed" ? "Packed" : x.kind === "spa" ? "To pack" : "To order"));
      b.appendChild(h);
      var ul = el("ul", "or-items"); x.items.forEach(function (i) { ul.appendChild(el("li", "", i.qty + " × " + i.name)); }); b.appendChild(ul);
      var acts = el("div", "or-acts");
      if (x.ship) {
        if (x.ship.tracking) {
          var tr = el("p", "or-track", (x.ship.carrier && x.ship.carrier !== "Other" ? x.ship.carrier + " " : "") + x.ship.tracking), url = trackUrl(x.ship.tracking, x.ship.carrier);
          if (url) { var a = el("a", "", "Track"); a.href = url; a.target = "_blank"; a.rel = "noopener"; tr.append(" ", a); }
          b.appendChild(tr);
        }
        if (!o.fullyRefunded && o.status !== "cancelled") {
          acts.appendChild(btn("or-link", "Fix tracking", function () { acts.hidden = true; var f = trackForm(o, x, true); f._back = function () { acts.hidden = false; }; show(b, f); }));
          if (o.status !== "delivered") {
            var un = btn("or-link", "Not sent yet", function () {
              if (un.dataset.arm !== "1") { un.dataset.arm = "1"; un.textContent = "Tap again to undo"; return; }
              act({ action: "order_package_undo", id: o.key, p: x.ship.p }, function () { return "Undone: that package is waiting again. " + firstName(o) + " wasn't emailed about the change."; });
            });
            acts.appendChild(un);
          }
          b.appendChild(acts);
        }
      } else if (!o.fullyRefunded && o.status !== "cancelled") {
        var main = btn("bk-export", "Add tracking", function () { acts.hidden = true; var f = trackForm(o, x); ul.hidden = x.items.length > 1; f._back = function () { acts.hidden = false; ul.hidden = false; }; show(b, f); if (x.items.length === 1) f.querySelector("input[type=text]").focus(); });
        acts.appendChild(main);
        if (!step) acts.appendChild(btn("crm-plan-btn", x.kind === "spa" ? "Mark packed" : "Mark ordered", function () {
          act({ action: "order_mark", id: o.key, lines: x.items.map(keyOf), step: x.kind === "spa" ? "packed" : "ordered" }, function () { return x.kind === "spa" ? "Marked packed." : "Marked ordered. Add the tracking when " + brandOf(x.items[0]) + " sends it."; });
        }));
        b.appendChild(acts);
      }
      wrap.appendChild(b);
    });
    return wrap;
  };

  /* ── Edit order ── */
  var BACK = { delivered: "Not delivered yet", picked_up: "Not picked up yet", ready: "Not ready yet", cancelled: "Bring it back (uncancel)" };
  var canEdit = function (o) { return LIVE && !o.fullyRefunded && (o.delivery === "ship" || o.delivery === "pickup") && o.items.length > 0; };
  /* opens right where the button is, in place of the packages, so she never has to scroll to find it */
  var editBtn = function (o) {
    var b = btn("crm-plan-btn or-edit-open", "Edit order", function () {
      var li = b.closest(".or-order"), top = b.closest(".or-top"), f = editForm(o);
      show(li, f);
      if (top) { top.parentNode.parentNode.insertBefore(f, top.parentNode); top.parentNode.hidden = true; } else b.hidden = true;
      f._back = function () { if (top) top.parentNode.hidden = false; b.hidden = false; };
      f.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    return b;
  };
  var editForm = function (o) {
    var f = el("form", "or-form or-edit"), left = o.items.filter(function (i) { return mails(i) && !i.ship; }), sent = o.items.some(function (i) { return i.ship; });
    var stopped = o.status === "cancelled", done = isDone(o);
    f.appendChild(el("h4", "", "Edit order"));
    var way = o.delivery, body = el("div", "or-edit-b"), who = el("div", "or-edit-s"), addr = el("div", "or-edit-s"), inputs = {}, shelf = {};
    var choice = function (name, opts, value, fn) {
      var w = el("div", "or-seg"); w.setAttribute("role", "group"); w.setAttribute("aria-label", name);
      opts.forEach(function (op) {
        var b = btn("", op[1], function () { value = op[0]; [].forEach.call(w.children, function (c) { c.setAttribute("aria-pressed", String(c === b)); }); fn(value); });
        b.setAttribute("aria-pressed", String(op[0] === value)); w.appendChild(b);
      });
      return w;
    };
    if (!done && !sent) {
      var d = el("div", "or-edit-s"); d.appendChild(el("p", "or-edit-t", "How does it get to " + firstName(o) + "?"));
      d.appendChild(choice("Ship or pickup", [["ship", "Ship it"], ["pickup", "Pickup"]], way, function (v) { way = v; paintWay(); })); f.appendChild(d);
    }
    /* who ships each product: one tap; more than one of it can be split */
    var ids = [], tot = {}, mine = {}, nm = {};
    left.forEach(function (i) { if (!tot[i.id]) { ids.push(i.id); tot[i.id] = 0; mine[i.id] = 0; nm[i.id] = i.name; } tot[i.id] += i.qty; if (i.fulfill === "spa") mine[i.id] += i.qty; });
    if (ids.length) {
      who.appendChild(el("p", "or-edit-t", "Who ships each product?"));
      ids.forEach(function (id) {
        var r = el("div", "or-who"), p = INV && INV.get(id), t = el("div", "or-who-n"), n = tot[id];
        t.appendChild(el("span", "", (n > 1 ? n + " × " : "") + nm[id]));
        if (p && p.stock != null) t.appendChild(el("small", "", p.stock + " on your shelf"));
        r.appendChild(t);
        if (n === 1) r.appendChild(choice("Who ships " + nm[id], [[1, "My shelf"], [0, "Supplier"]], mine[id], function (v) { shelf[id] = v; }));
        else {
          var s = el("select"); s.setAttribute("aria-label", "How many of " + nm[id] + " come from your shelf");
          for (var k = n; k >= 0; k--) { var op = el("option", "", k === n ? "All " + n + " from my shelf" : k === 0 ? "Supplier ships all " + n : k + " my shelf, " + (n - k) + " supplier"); op.value = k; s.appendChild(op); }
          s.value = mine[id]; s.addEventListener("change", function () { shelf[id] = Number(s.value); }); r.appendChild(s);
        }
        who.appendChild(r);
      });
      who.appendChild(el("p", "or-hist", "Your shelf count updates by itself."));
      body.appendChild(who);
    }
    if (!done || way === "pickup") {
      addr.appendChild(el("p", "or-edit-t", "Ship to"));
      var a = o.address || {}, grid = el("div", "or-grid");
      [["name", "Name", a.name || o.name], ["street", "Street", a.street], ["apt", "Apt or unit", a.apt], ["city", "City", a.city], ["state", "State", a.state], ["zip", "ZIP", a.zip]].forEach(function (x) {
        var n = el("input"); n.type = "text"; n.value = x[2] || ""; n.autocomplete = "off"; if (x[0] === "zip") n.inputMode = "numeric"; if (x[0] === "state") n.maxLength = 2;
        inputs[x[0]] = n; var l = field(x[1], n); l.classList.add("is-" + x[0]); grid.appendChild(l);
      });
      addr.appendChild(grid); body.appendChild(addr);
    }
    var note = el("p", "or-hist", ""); body.appendChild(note);
    var paintWay = function () {
      who.hidden = way !== "ship"; addr.hidden = way !== "ship" || (done || (o.delivery === "ship" && !left.length));
      note.textContent = way === o.delivery ? "" : way === "ship" ? "Everything in it ships from your shelf. Shipping isn't charged again." : "Everything in it comes from your shelf. If they paid for shipping, send that part back with Refund.";
    };
    paintWay();
    f.appendChild(body);
    var acts = el("div", "or-acts"), can = !done && (left.length || o.delivery === "pickup");
    if (can) { var go = el("button", "bk-export", "Save changes"); go.type = "submit"; acts.appendChild(go); }
    if (!can && !BACK[o.status]) f.appendChild(el("p", "or-hist", "Everything in this order has gone out. Use Fix tracking or Not sent yet on a package to change it."));
    if (BACK[o.status]) acts.appendChild(btn("crm-plan-btn", BACK[o.status], function () { act({ action: "order_back", id: o.key }, function () { return "Moved back a step. " + firstName(o) + " wasn't emailed."; }); }));
    acts.appendChild(btn("crm-plan-btn", "Close", function () { f._close(); msg.textContent = ""; }));
    f.appendChild(acts);
    f.appendChild(el("p", "or-hist", "To give money back, use Refund. Prices on a paid order don't change here. " + firstName(o) + " isn't emailed about edits."));
    f.appendChild(el("p", "or-say")).setAttribute("role", "status");
    f.addEventListener("submit", function (e) {
      e.preventDefault(); if (!can) return;
      var b = { action: "order_edit", id: o.key, delivery: way };
      if (way === "ship") { b.shelf = shelf; b.address = {}; Object.keys(inputs).forEach(function (k) { b.address[k] = inputs[k].value; }); }
      act(b, function (j) {
        if (INV && INV.refresh) INV.refresh();
        return (j.changed && j.changed.length ? "Order updated." : "Nothing changed.") + (j.short && j.short.length ? " Your count says you don't have enough " + j.short.join(", ") + ", so check the shelf." : "");
      });
    });
    return f;
  };

  var row = function (o) {
    var li = el("li", "or-order"), kinds = kindsOf(o), packs = byPackage(o);
    var part = packs && o.items.some(function (i) { return i.ship; }) && o.items.some(function (i) { return mails(i) && !i.ship; });
    var head = el("div", "or-head");
    var t = el("div", "or-title");
    t.appendChild(el("strong", "", o.id + " · " + (o.name || o.email || "A client")));
    t.appendChild(el("span", "", when(o.at) + " · " + money(o.total)));
    head.appendChild(t);
    var pills = el("div", "or-pills");
    kinds.forEach(function (k) { pills.appendChild(el("span", "or-kind is-" + k, KIND[k] || k)); });
    if (o.fullyRefunded) pills.appendChild(el("span", "or-status is-refunded", "Refunded"));
    else {
      pills.appendChild(el("span", "or-status is-" + o.status, part && o.status !== "cancelled" ? "Part sent" : STATUS[o.status] || o.status));
      if (o.refunded > 0) pills.appendChild(el("span", "or-status is-refunded", "Refunded " + money(o.refunded)));
    }
    if (o.holiday) pills.appendChild(el("span", "or-kind is-holiday", "Holiday sale " + o.holiday.pct + "% off · saved " + money(o.holiday.off)));
    head.appendChild(pills);
    li.appendChild(head);
    if (told && told.key === o.key) { var tl = el("p", "or-told", told.text); tl.setAttribute("role", "status"); li.appendChild(tl); }
    li.setAttribute("data-order", o.key);

    var items = el("ul", "or-items");
    o.items.filter(function (i) { return i.fulfill !== "none" && !(packs && mails(i)); }).forEach(function (i) {
      var p = INV && INV.get(i.id);
      var line = el("li", "", i.qty + " × " + i.name);
      line.appendChild(el("span", "or-line-k is-" + i.fulfill, i.fulfill === "drop" ? "Supplier" + (p && p.brand ? ": " + p.brand : "") : i.fulfill === "pickup" ? "Pickup" : "From your shelf"));
      items.appendChild(line);
    });
    (o.gifts || []).forEach(function (g) { items.appendChild(el("li", "", g)); });
    if (items.children.length) li.appendChild(items);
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
    if (packs) li.appendChild(packagesEl(o));
    else if (o.tracking) {
      var tr = el("p", "or-track", "Tracking: " + (o.carrier ? o.carrier + " " : "") + o.tracking + " ");
      if (SH && SH.trackUrl) { var ta = el("a", "", "Track"); ta.href = SH.trackUrl(o.tracking); ta.target = "_blank"; ta.rel = "noopener"; tr.appendChild(ta); }
      li.appendChild(tr);
    }

    var acts = el("div", "or-acts"), steps = packs ? (o.status === "shipped" ? ["delivered"] : []) : nextSteps(o);
    if (canEdit(o) && !packs) acts.appendChild(editBtn(o));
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
    /* paid some other way (no card through Stripe): cancelling is all there is here */
    if (!o.card && !o.fullyRefunded && (o.status === "new" || o.status === "ready" || o.status === "packed" || o.status === "ordered")) {
      var cx = el("button", "crm-plan-btn or-cancel", "Cancel"); cx.type = "button";
      cx.addEventListener("click", function () { if (cx.dataset.arm !== "1") { cx.dataset.arm = "1"; cx.textContent = "Tap again to cancel"; return; } update(o, "cancelled"); });
      acts.appendChild(cx);
    }
    if (LIVE && o.card && !o.fullyRefunded) acts.appendChild(refundBtn(o, li));
    if (acts.children.length) li.appendChild(acts);
    /* what to order from each supplier */
    if (!packs && kinds.indexOf("drop") !== -1 && o.status === "new") {
      var byBrand = {};
      o.items.filter(function (i) { return i.fulfill === "drop"; }).forEach(function (i) {
        var p = INV && INV.get(i.id), b = (p && p.brand) || "Supplier";
        (byBrand[b] = byBrand[b] || []).push(i.qty + " × " + (p ? p.name : i.name));
      });
      li.appendChild(el("p", "or-supplier", "To order: " + Object.keys(byBrand).map(function (b) { return b + " (" + byBrand[b].join(", ") + ")"; }).join("; ") + ". Have it sent to the address above."));
    }
    if (o.history && o.history.length > 1) {
      var past = o.history.map(function (h) { return (h.status === "refunded" ? "Refunded " + money((Number(h.cents) || 0) / 100) + (h.by === "stripe" ? " (in Stripe)" : "") : h.part && h.status === "shipped" ? "Part shipped" : (STATUS[h.status] || h.status) + (h.what ? " (" + h.what + ")" : "")) + " " + when(h.at); }).join(" → ");
      if (packs) { var dt = el("details", "or-hist"); dt.appendChild(el("summary", "", "History")); dt.appendChild(el("p", "", past)); li.appendChild(dt); }
      else li.appendChild(el("p", "or-hist", past));
    }
    return li;
  };

  var TABS = [["open", "Needs you"], ["pickup", "In-spa pickup"], ["spa", "Ship from the spa"], ["drop", "Drop ship"], ["done", "Done"]];
  var paint = function () {
    tabsEl.textContent = "";
    var count = function (k) {
      return orders.filter(function (o) { return k === "open" ? !isDone(o) : k === "done" ? isDone(o) : !isDone(o) && kindsOf(o).indexOf(k) !== -1; }).length;
    };
    TABS.forEach(function (t) {
      var b = el("button", "or-tab", t[1] + " · " + count(t[0])); b.type = "button";
      b.setAttribute("aria-pressed", String(tab === t[0]));
      b.addEventListener("click", function () { tab = t[0]; paint(); });
      tabsEl.appendChild(b);
    });
    listEl.textContent = "";
    var show = orders.filter(function (o) {
      return tab === "open" ? !isDone(o) : tab === "done" ? isDone(o) : !isDone(o) && kindsOf(o).indexOf(tab) !== -1;
    });
    if (!show.length) { listEl.appendChild(el("li", "or-none", tab === "done" ? "Nothing finished yet." : "Nothing waiting here. New website orders show up as they're paid.")); return; }
    show.forEach(function (o) { listEl.appendChild(row(o)); });
  };

  load();
  window.addEventListener("storage", function (e) { if (e.key === "lumevina_orders") load(); });
  document.addEventListener("lumevina:studio-key", function () { load(); });
  /* Shipping (dashboard.html) marked one shipped: show it here too, right away; and the other way round */
  document.addEventListener("lumevina:orders-changed", function (e) { if (e.detail !== "orders" && !openForm && !busy) load(); });
  if (LIVE) setInterval(function () { if (!document.hidden && !openForm && !busy) load(); }, 120000);
})();
