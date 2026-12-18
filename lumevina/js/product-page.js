/* Lumevina — a product's own page (shop/<product>/, built by scripts/build-product-pages.mjs).
 *
 * The page is written with the product's price and stock as they were when it was built, so Google reads them.
 * Here they turn live: the same stock, price and drop shipping the shop uses (js/inventory.js), the same
 * "consult first" check (js/consult.js), and the same Add to cart button the cart already listens for (js/cart.js).
 * Only these pages load this file.
 */
(function () {
  "use strict";

  /* <base href="/"> sends "#ev-mark" to the home page: point the icon sprite at this page instead */
  var here = location.pathname + location.search;
  var fixUse = function (root) {
    (root.querySelectorAll ? root.querySelectorAll("use") : []).forEach(function (u) {
      var h = u.getAttribute("href");
      if (h && h.charAt(0) === "#") u.setAttribute("href", here + h);
    });
  };
  fixUse(document);
  if (window.MutationObserver) {
    new MutationObserver(function (list) {
      list.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.tagName && n.tagName.toLowerCase() === "use") fixUse(n.parentNode); else fixUse(n); } }); });
    }).observe(document.body, { childList: true, subtree: true });
  }

  var page = document.querySelector(".pp[data-product]");
  var INV = window.LumevinaInventory;
  if (!page || !INV) return;
  var id = page.getAttribute("data-product");

  var money = function (n) { return "$" + (Math.round(n * 100) % 100 ? Number(n).toFixed(2) : String(Math.round(n))); };
  var cs = function (p) { var a = INV.avail(p); return a === "shelf" ? "in" : a === "drop" ? "drop" : "out"; };
  var TEXT = { "in": "In stock", "drop": "Ships to you", "out": "Ask me" };
  var HOW = {
    "in": "Pick it up free at the studio in Woodland Hills, CA, or have it shipped. Shipping is calculated at checkout.",
    "drop": "Shipped directly by the brand. Shipping is calculated at checkout.",
    "out": ""
  };

  var button = function (p, s) {
    var CS = window.LumevinaConsult, b;
    if (p.consult && CS && !CS.approved(p.id) && s !== "out") {
      var w = CS.waiting(p.id);
      b = document.createElement("button");
      b.type = "button";
      b.className = "btn btn-ghost sh-consult" + (w ? " is-waiting" : "");
      b.textContent = w ? "I’m reviewing" : "Needs a quick consult";
      b.setAttribute("aria-label", (w ? "I’m reviewing " : "Ask me about ") + p.name);
      b.addEventListener("click", function () { CS.open(p); });
      return b;
    }
    if (s === "out") {
      var PR = window.LumevinaProductRequest;
      b = document.createElement(PR ? "button" : "a");
      b.className = "btn btn-ghost sh-request";
      b.textContent = "Request this product";
      b.setAttribute("aria-label", "Request " + p.name);
      if (PR) { b.type = "button"; b.addEventListener("click", function () { PR.open({ product: p.name, brand: p.brand || "", source: "sold_out" }); }); }
      else b.href = "./?product=" + encodeURIComponent(p.id) + "#shop";
      return b;
    }
    b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-solid add-to-cart";
    b.textContent = "Add to cart";
    b.dataset.id = "retail-" + p.id;
    b.dataset.name = p.brand + " " + p.name;
    b.dataset.price = String(p.price);
    b.setAttribute("aria-label", "Add " + p.name + " to cart, " + money(p.price));
    return b;
  };

  var paint = function () {
    var p = INV.get(id);
    if (!p) return;   /* not in the catalog any more: the page as built stands */
    var s = cs(p);
    var price = page.querySelector(".pd-price");
    if (price) {
      price.textContent = money(p.price);
      /* the holiday sale (js/holiday.js): the live price, crossed out while it runs */
      price.setAttribute("data-hol-cents", String(Math.round(p.price * 100))); price.removeAttribute("data-hol-state");
      if (window.LumevinaHoliday) window.LumevinaHoliday.paintAll(page);
    }
    var st = page.querySelector(".pd-stock");
    if (st) { st.textContent = TEXT[s]; st.className = "pd-stock sh-stock is-" + s; }
    var how = page.querySelector(".pd-how");
    if (how) { how.textContent = HOW[s]; how.hidden = !HOW[s]; }
    var pc = page.querySelector(".pd-consult");
    if (pc) pc.hidden = !(p.consult && window.LumevinaConsult && !window.LumevinaConsult.approved(p.id));
    var act = page.querySelector(".pd-action");
    if (act) { act.textContent = ""; act.appendChild(button(p, s)); }
  };

  /* hidden or a draft now (Evelyn took it off the shelf): no buying here, the shop has the rest */
  var p0 = INV.get(id);
  if (p0 && (p0.hidden || p0.draft)) {
    var act0 = page.querySelector(".pd-action");
    if (act0) act0.innerHTML = '<a class="btn btn-ghost" href="./#shop">See the shop</a>';
    var st0 = page.querySelector(".pd-stock"); if (st0) st0.hidden = true;
    var how0 = page.querySelector(".pd-how"); if (how0) how0.hidden = true;
    return;
  }
  paint();
  INV.onChange(paint);
  /* Share: the phone's own share menu (Instagram, Messages, Copy), or this page's link copied */
  var sb = page.querySelector(".pp-share");
  if (sb) sb.addEventListener("click", function () {
    var url = location.origin + location.pathname, p = INV.get(id), title = p ? p.brand + " " + p.name : document.title;
    var say = function (t) { var o = sb.getAttribute("data-label") || sb.textContent; sb.setAttribute("data-label", o); sb.textContent = t; setTimeout(function () { sb.textContent = o; }, 2400); };
    var ask = function () { try { window.prompt("Copy this link:", url); } catch (e) { say(url); } };
    var copy = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { say("Link copied"); }, ask);
      else ask();
    };
    if (navigator.share) navigator.share({ title: title, url: url }).catch(function (e) { if (!e || e.name !== "AbortError") copy(); });
    else copy();
  });
  document.addEventListener("lumevina:consult-changed", paint);
})();
