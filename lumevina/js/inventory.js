/* Lumevina — the shelf: stock and prices for every product
 *
 * The products themselves come from js/catalog.js (Evelyn's product
 * guide). This file keeps what changes day to day: how many are on the
 * shelf, a price she edits, and which flagged drafts she has confirmed.
 *
 * Both ways a product sells take from the SAME count, so the shelf is
 * always right:
 *   • Online     the cart's checkout confirms → decrement here (js/cart.js)
 *   • In person  she taps Sell in the dashboard → decrement there
 *
 * Drop shipping (Evelyn, Nov 30 2026): her physical count never stops an
 * online sale for a product her supplier ships for her. A brand or a single
 * product can have drop shipping on or off (the dashboard's Inventory); a
 * product on drop shipping with nothing on the shelf still sells, shipped
 * straight from the supplier, with no "out of stock" shown. Clients never
 * see a count: low and zero are for Evelyn only (alerts, below).
 *
 *   avail(p, qty)  "shelf" (enough here: pickup or ship from the spa),
 *                  "drop" (not enough here, the supplier ships it), or
 *                  "none" (not here and no drop shipping: Request it)
 *   onShelf(p, qty), dropship(p), setDropshipBrand(brand, on), setDropship(id, on | null)
 *   alerts()       low and sold-out moments, newest first (her dashboard)
 *
 * DEMO: saved in this browser (lumevina_inventory), shared with the
 * dashboard when both are opened on the same device.
 * LIVE (js/site-config.js → shop.supabase and shop.key filled in): the
 * count lives in Supabase's products table, the one count every device
 * reads. A paid online order takes stock off in the Stripe webhook; Sell
 * in the dashboard takes it off through server/functions/shelf. This file
 * reads the live counts on load, when the page comes back into view, and
 * every minute, and lays them over the catalog. The dashboard's changes (a
 * recount, a price, Sell for an in-person sale) go to the server through
 * functions/studio with her studio key, so every device shows one count.
 */
(function () {
  "use strict";

  var KEY = "lumevina_inventory";
  var CAT = window.LUMEVINA_CATALOG || { products: [], brands: [], categories: [] };
  var LOW = 3;
  /* shop.countStock: false = the shelf isn't being counted yet: a product with
     no count reads as in stock and sells without limit (the counts in the guide
     came from screenshots and aren't used); type a count in the dashboard's
     Inventory and that product is counted from then on. */
  var notCounting = function () { var c = window.LUMEVINA_CONFIG; return !!(c && c.shop && c.shop.countStock === false); };

  var num = function (n) { return Number(n || 0); };
  /* The catalog's counts are Evelyn's latest count (CAT.asOf). A count this browser saved stands over the
     catalog's only if it was changed after that moment (a sale, or a count she typed in the dashboard); older saved
     counts are the previous recount and give way, so a new recount reaches every browser that opens the shop. */
  var countedAfter = function () { var t = Date.parse(CAT.countedAt || (CAT.asOf ? CAT.asOf + "T23:59:59" : "")); return isNaN(t) ? 0 : t; };
  var read = function () {
    try { var s = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(s) ? s : []; }
    catch (e) { return []; }
  };

  /* the catalog, with this shelf's saved stock, prices and confirmations
     laid over it. Saved rows from the old three-product shelf (no brand)
     are dropped: the guide replaced that list. */
  var inv = [];
  var build = function () {
    var saved = {};
    read().forEach(function (r) { if (r && r.id && r.brand) saved[r.id] = r; });
    inv = CAT.products.map(function (c) {
      var s = saved[c.id] || {};
      var p = {};
      Object.keys(c).forEach(function (k) { p[k] = c[k]; });
      if (notCounting() && !c.counted) p.stock = null;   // the guide's counts came from screenshots: not trusted yet (a count Evelyn gave herself stands)
      if (s.stock !== undefined && s.stockAt && Date.parse(s.stockAt) > countedAfter()) { p.stock = s.stock; p.stockAt = s.stockAt; }
      if (s.price != null && s.priceSet) { p.price = s.price; p.priceSet = true; }
      if (s.costSet || s.cost != null) p.cost = s.cost == null ? null : s.cost;   /* a cost she cleared stays cleared */
      if (s.lowAt != null) p.lowAt = s.lowAt;
      if (s.confirmed) { p.confirmed = true; p.draft = false; if (s.name) p.name = s.name; }
      if (s.hidden) p.hidden = true;
      return p;
    });
    /* products Evelyn added herself in the dashboard */
    Object.keys(saved).forEach(function (id) {
      var s = saved[id];
      if (!s.custom || inv.some(function (p) { return p.id === id; })) return;
      inv.push({ id: id, brand: s.brand, name: s.name, price: num(s.price), priceSet: true, stock: s.stock,
        cost: s.cost, lowAt: s.lowAt == null ? undefined : s.lowAt, cat: s.cat || "More", custom: true, hidden: !!s.hidden });
    });
    lay();
  };
  /* the live counts from the server, over whatever this browser saved */
  var LIVE = {};
  var PRIV = {};   /* live: what only she sees (cost, low-stock point), from functions/studio with her studio key */
  var lay = function () {
    inv.forEach(function (p) {
      var q = PRIV[p.id];
      if (q) { p.cost = q.cost; p.costSet = true; if (q.lowAt != null) p.lowAt = q.lowAt; }
      var l = LIVE[p.id];
      if (!l) return;
      p.stock = l.stock;
      if (l.price != null) p.price = l.price;
      p.hidden = !!l.hidden;
    });
  };
  var persist = function () {
    try {
      localStorage.setItem(KEY, JSON.stringify(inv.map(function (p) {
        return { id: p.id, brand: p.brand, name: p.name, price: p.price, priceSet: !!p.priceSet,
          stock: p.stock, stockAt: p.stockAt || null, cost: p.cost == null ? null : p.cost, costSet: !!p.costSet, lowAt: p.lowAt == null ? null : p.lowAt,
          cat: p.cat, draft: !!p.draft, confirmed: !!p.confirmed,
          hidden: !!p.hidden, custom: !!p.custom, note: p.note || "" };
      })));
    } catch (e) { /* private mode */ }
    listeners.forEach(function (fn) { fn(); });
  };
  var listeners = [];
  build();
  /* the dashboard in another tab changed the shelf */
  window.addEventListener("storage", function (e) {
    if (e.key === KEY) { build(); listeners.forEach(function (fn) { fn(); }); }
  });

  /* ── drop shipping: per brand, and per product over its brand ──
     The brands that drop ship for her (Evelyn, Nov 30 2026): Face Reality,
     GlyMed Plus and Kin Aesthetics. DEMO: this browser (lumevina_fulfillment);
     LIVE: site_settings "fulfillment", saved with her studio key
     (functions/studio → fulfillment_set), checked again by create-checkout. */
  var FKEY = "lumevina_fulfillment";
  var DROP_BRANDS = { "Face Reality": true, "GlyMed Plus": true, "Kin Aesthetics": true, "Factor Five": true, "KRX": true, "Dermathod": true, "SIV": true, "Circadia": false, "Mixi Skincare": false };
  var fread = function () {
    var f = null;
    try { f = JSON.parse(localStorage.getItem(FKEY)); } catch (e) { /* private mode */ }
    f = f && typeof f === "object" ? f : {};
    var brands = {}; Object.keys(DROP_BRANDS).forEach(function (b) { brands[b] = DROP_BRANDS[b]; });
    Object.keys(f.brands || {}).forEach(function (b) { brands[b] = !!f.brands[b]; });
    return { brands: brands, products: f.products && typeof f.products === "object" ? f.products : {} };
  };
  /* saved through js/synced.js: one save at a time, newest last, and a change not yet on the server is never replaced */
  var fsync = window.LumevinaSync ? window.LumevinaSync({
    key: FKEY, row: "fulfillment",
    read: function () { var f = fread(); return { brands: f.brands, products: f.products }; },
    body: function (f) { return { action: "fulfillment_set", value: f }; },
    onLoad: function (v) { try { localStorage.setItem(FKEY, JSON.stringify(v)); } catch (e) { /* private mode */ } listeners.forEach(function (fn) { fn(); }); }
  }) : null;
  var fwrite = function (f) {
    try { localStorage.setItem(FKEY, JSON.stringify({ brands: f.brands, products: f.products, at: new Date().toISOString() })); } catch (e) { /* private mode */ }
    listeners.forEach(function (fn) { fn(); });
    if (!fsync) return remote({ action: "fulfillment_set", value: { brands: f.brands, products: f.products } });
    return fsync.saved().then(function (st) { if (st !== "saved") throw { reason: st === "no_key" ? "studio_key" : "failed" }; return st; });
  };
  var dropship = function (p) {
    if (!p || p.kind === "consult") return false;
    var f = fread();
    if (Object.prototype.hasOwnProperty.call(f.products, p.id)) return !!f.products[p.id];
    return !!f.brands[p.brand];
  };
  /* what's physically here for this many */
  var onShelf = function (p, qty) {
    if (!p) return false;
    if (p.kind === "consult") return true;
    if (p.stock == null) return notCounting();
    return num(p.stock) >= Math.max(1, num(qty || 1));
  };
  var avail = function (p, qty) {
    return onShelf(p, qty) ? "shelf" : dropship(p) ? "drop" : "none";
  };

  /* ── low and sold out: for Evelyn only (the dashboard reads these; live,
     the Stripe webhook sends her a notification instead) ── */
  var AKEY = "lumevina_stock_alerts";
  var alerts = function () { try { return JSON.parse(localStorage.getItem(AKEY)) || []; } catch (e) { return []; } };
  /* the count a product counts as low at: its own, or 3 */
  var lowOf = function (p) { return p && p.lowAt != null ? num(p.lowAt) : LOW; };
  var alertIf = function (p, before) {
    if (!p || p.stock == null || before == null) return;
    var now = num(p.stock), low = lowOf(p);
    if (now > low || (num(before) <= low && now !== 0) || (num(before) === 0)) return;   // only when it crosses into low, or reaches zero
    var list = alerts();
    list.unshift({ id: p.id, name: p.name, brand: p.brand, stock: now, drop: dropship(p), at: new Date().toISOString() });
    try { localStorage.setItem(AKEY, JSON.stringify(list.slice(0, 60))); } catch (e) { /* private mode */ }
  };

  var get = function (id) {
    id = String(id).replace(/^retail-/, "");
    return inv.filter(function (p) { return p.id === id; })[0] || null;
  };
  /* what clients see: confirmed, not hidden */
  var live = function () { return inv.filter(function (p) { return !p.draft && !p.hidden; }); };

  /* "in" (plenty), "low" (3 or fewer), "out", or "ask" (count unknown) */
  var status = function (p) {
    if (p.kind === "consult") return "in";
    if (p.stock == null) return notCounting() ? "in" : "ask";
    if (num(p.stock) <= 0) return "out";
    return num(p.stock) <= lowOf(p) ? "low" : "in";
  };

  /* live: a change from the dashboard goes to the server (functions/studio,
     with her studio key); the reply becomes this device's live count */
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var remote = function (body) {
    if (!isLive) return Promise.resolve(null);
    var key = studioKey();
    if (!key) return Promise.reject({ reason: "studio_key" });
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": key },
      body: JSON.stringify(body)
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw j; return j; });
    }).then(function (row) {
      if (row && row.id) {
        var was = LIVE[row.id] || {};
        LIVE[row.id] = { stock: row.stock, price: row.price_cents == null ? was.price : row.price_cents / 100,
          hidden: row.hidden == null ? was.hidden : row.hidden };
        if (row.cost_cents !== undefined || row.low_at !== undefined) {
          var w = PRIV[row.id] || {};
          PRIV[row.id] = { cost: row.cost_cents === undefined ? w.cost : row.cost_cents == null ? null : row.cost_cents / 100, lowAt: row.low_at === undefined ? w.lowAt : row.low_at };
        }
        lay();
        listeners.forEach(function (fn) { fn(); });
      }
      return row;
    });
  };

  var decrement = function (id, qty) {
    var p = get(id);
    if (!p || p.stock == null) return;
    var before = p.stock;
    p.stock = Math.max(0, num(p.stock) - num(qty || 1)); p.stockAt = new Date().toISOString();
    alertIf(p, before);
    persist();
  };
  /* an in-person sale (the dashboard's Sell) */
  var sell = function (id, qty) { decrement(id, qty); var p = get(id); return p ? remote({ action: "sell", id: p.id, qty: num(qty || 1) }) : Promise.resolve(null); };
  var setStock = function (id, n) {
    var p = get(id); if (!p) return Promise.resolve(null);
    p.stock = n === null ? null : Math.max(0, Math.round(num(n))); p.stockAt = new Date().toISOString(); persist();
    return remote({ action: "shelf_set", id: p.id, stock: p.stock });
  };
  var setPrice = function (id, n) {
    var p = get(id); if (!p) return Promise.resolve(null);
    p.price = Math.max(0, Math.round(num(n) * 100) / 100); p.priceSet = true; persist();
    return remote({ action: "shelf_set", id: p.id, price: p.price });
  };
  /* a flagged draft, checked by Evelyn: optionally with its corrected name */
  var confirm = function (id, name) {
    var p = get(id);
    if (!p) return;
    p.draft = false; p.confirmed = true;
    if (name && name.trim()) p.name = name.trim();
    persist();
  };
  var setHidden = function (id, on) {
    var p = get(id); if (!p) return Promise.resolve(null);
    p.hidden = !!on; persist();
    return remote({ action: "shelf_set", id: p.id, hidden: p.hidden });
  };
  /* her own cost for a product (private; blank clears it), and the count she wants a low-stock alert at */
  var setCost = function (id, n) {
    var p = get(id); if (!p) return Promise.resolve(null);
    p.cost = n === "" || n == null ? null : Math.max(0, Math.round(num(n) * 100) / 100); p.costSet = true; persist();
    return remote({ action: "shelf_set", id: p.id, cost: p.cost });
  };
  var setLowAt = function (id, n) {
    var p = get(id); if (!p) return Promise.resolve(null);
    p.lowAt = n === "" || n == null ? null : Math.max(0, Math.min(999, Math.round(num(n)))); persist();
    return remote({ action: "shelf_set", id: p.id, low_at: p.lowAt == null ? LOW : p.lowAt });
  };
  /* live: her costs and low-stock points from the server (the public shelf never carries them) */
  var pullPrivate = function () {
    if (!isLive || !window.fetch || !studioKey()) return Promise.resolve(null);
    return remote({ action: "shelf_private" }).then(function (j) {
      if (!j || !Array.isArray(j.rows)) return j;
      PRIV = {};
      j.rows.forEach(function (r) { PRIV[r.id] = { cost: r.cost_cents == null ? null : r.cost_cents / 100, lowAt: r.low_at }; });
      lay();
      listeners.forEach(function (fn) { fn(); });
      return j;
    }, function () { return null; });
  };
  /* a product she brings in that isn't in the guide yet */
  var add = function (o) {
    var id = String(o.name || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!id) return null;
    if (get(id)) id += "-" + Date.now().toString(36).slice(-3);
    var p = { id: id, brand: o.brand || "Lumevina", name: String(o.name).trim(), price: num(o.price), priceSet: true,
      stock: o.stock === "" || o.stock == null ? null : Math.max(0, Math.round(num(o.stock))), cost: num(o.cost),
      cat: o.cat || "More", custom: true };
    inv.push(p);
    persist();
    remote({ action: "shelf_add", id: p.id, name: p.name, brand: p.brand, category: p.cat, price: p.price, stock: p.stock, cost: p.cost || null })
      .catch(function () { /* the dashboard says so */ });
    return p;
  };

  /* ── live: one shared count on the server ── */
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var isLive = !!(SHOP.supabase && SHOP.key);
  var pull = function () {
    if (!isLive || !window.fetch) return;
    fetch(SHOP.supabase.replace(/\/$/, "") + "/rest/v1/shelf?select=id,stock,price_cents,hidden",
      { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (rows) {
        LIVE = {};
        rows.forEach(function (r) { LIVE[r.id] = { stock: r.stock, price: r.price_cents == null ? null : r.price_cents / 100, hidden: r.hidden }; });
        lay();
        listeners.forEach(function (fn) { fn(); });
      })
      .catch(function () { /* offline or not set up yet: the catalog's counts stand */ });
  };
  if (isLive && fsync) fsync.load();
  window.addEventListener("storage", function (e) { if (e.key === FKEY || e.key === AKEY) listeners.forEach(function (fn) { fn(); }); });
  if (isLive) {
    pull();
    document.addEventListener("visibilitychange", function () { if (!document.hidden) pull(); });
    setInterval(function () { if (!document.hidden) pull(); }, 60000);
  }

  /* kept for older callers: the shop draws itself (js/shop.js) */
  var render = function () { listeners.forEach(function (fn) { fn(); }); };

  window.LumevinaInventory = {
    LOW: LOW,
    brands: CAT.brands, categories: CAT.categories, asOf: CAT.asOf,
    all: function () { return inv; },
    live: live, get: get, status: status,
    avail: avail, onShelf: onShelf, dropship: dropship, dropBrands: function () { return fread().brands; },
    dropOverride: function (id) { var f = fread(); return Object.prototype.hasOwnProperty.call(f.products, id) ? !!f.products[id] : null; },
    setDropshipBrand: function (brand, on) { var f = fread(); f.brands[brand] = !!on; return fwrite(f); },
    setDropship: function (id, on) { var f = fread(); if (on == null) delete f.products[id]; else f.products[id] = !!on; return fwrite(f); },
    alerts: alerts, clearAlerts: function () { try { localStorage.removeItem(AKEY); } catch (e) { /* private mode */ } listeners.forEach(function (fn) { fn(); }); },
    decrement: decrement, sell: sell, setStock: setStock, setPrice: setPrice,
    confirm: confirm, setHidden: setHidden, setCost: setCost, setLowAt: setLowAt, lowOf: lowOf, refreshPrivate: pullPrivate, add: add,
    isLive: isLive, refresh: pull,
    render: render,
    onChange: function (fn) { listeners.push(fn); }
  };
})();
