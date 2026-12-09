/* Lumevina — the client app's tab bar (Dec 9 2026)
 * In the iPhone app (Capacitor) and the Home Screen web app, clients get five icons along the bottom, like any app:
 * Home, Book, Shop, My Profile and Chat, instead of scrolling one long page to find things. Book, My Profile and Chat
 * open the same sheets the website uses; Home and Shop close whatever is open and glide to their place. The tab for
 * what's on screen is lit. On the regular website nothing changes (add ?app=1 to see it in a browser).
 * Studio (dashboard.html) has its own tab bar and never loads this.
 */
(function () {
  "use strict";
  var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
  var forced = /[?&]app=1\b/.test(location.search);
  if (!(window.Capacitor || standalone || forced)) return;
  var root = document.documentElement;
  root.classList.add("has-tabs");

  var ICON = {
    home: '<path d="M3 11l9-8 9 8"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
    book: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4M12 12.5v5M9.5 15h5"/>',
    shop: '<path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    me: '<circle cx="12" cy="9" r="3.5"/><path d="M5 20c0-3.3 3.1-5.5 7-5.5s7 2.2 7 5.5"/>',
    chat: '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/><path d="M9 12h.01M12 12h.01M15 12h.01"/>'
  };
  var TABS = [
    { id: "home", label: "Home" }, { id: "book", label: "Book" }, { id: "shop", label: "Shop" },
    { id: "me", label: "My Profile" }, { id: "chat", label: "Chat" }
  ];
  var bar = document.createElement("nav");
  bar.className = "app-bar";
  bar.setAttribute("aria-label", "App");
  bar.innerHTML = TABS.map(function (t) {
    return '<button type="button" class="app-bar-tab" data-tab="' + t.id + '"><span class="app-bar-ico"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' +
      ICON[t.id] + "</svg>" + (t.id === "shop" ? '<span class="app-bar-badge" hidden></span>' : "") + "</span><span>" + t.label + "</span></button>";
  }).join("");
  document.body.appendChild(bar);

  var calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var shown = function (sel) { var e = document.querySelector(sel); return !!e && e.getAttribute("aria-hidden") === "false" && getComputedStyle(e).display !== "none"; };
  var sheet = function () {
    if (root.classList.contains("ask-open")) return "chat";
    if (shown(".booking-modal")) return "book";
    if (shown(".account-modal")) return "me";
    return "";
  };
  var closeSheets = function () {
    var b = { book: ".booking-close", me: ".account-close", chat: ".ask-x" }[sheet()];
    if (b) { var x = document.querySelector(b); if (x) x.click(); }
    /* the cart, too: any tab takes you out of it */
    var cart = document.querySelector(".cart-drawer.open .cart-close"); if (cart) cart.click();
  };
  var open = {
    book: function () { if (window.LumevinaBooking && window.LumevinaBooking.open) window.LumevinaBooking.open(); },
    me: function () { if (window.LumevinaAccount && window.LumevinaAccount.open) window.LumevinaAccount.open(); },
    chat: function () { if (window.LumevinaAsk && window.LumevinaAsk.open) window.LumevinaAsk.open(""); }
  };
  var glide = function (y) { window.scrollTo({ top: Math.max(0, y), behavior: calm ? "auto" : "smooth" }); };

  /* which tab is lit: an open sheet, else the shop while it's on screen, else Home */
  var light = function () {
    var on = sheet();
    if (!on) {
      var shop = document.getElementById("shop"), r = shop && shop.getBoundingClientRect();
      on = r && r.top < innerHeight * 0.45 && r.bottom > innerHeight * 0.45 ? "shop" : "home";
    }
    [].forEach.call(bar.querySelectorAll(".app-bar-tab"), function (b) {
      if (b.getAttribute("data-tab") === on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    /* what's in the bag, on the Shop icon */
    var n = document.querySelector(".nav-cart-count"), badge = bar.querySelector(".app-bar-badge"), c = n ? parseInt(n.textContent, 10) || 0 : 0;
    badge.hidden = !c; badge.textContent = c > 9 ? "9+" : String(c);
  };

  bar.addEventListener("click", function (e) {
    var b = e.target.closest(".app-bar-tab");
    if (!b) return;
    var t = b.getAttribute("data-tab");
    if (t === sheet()) return;
    /* a sheet closing hands the page its scroll back a moment later; glide once it has */
    var was = sheet() || document.querySelector(".cart-drawer.open");
    var after = function (f) { if (was) setTimeout(f, 380); else f(); };
    if (t === "home") { closeSheets(); after(function () { glide(0); }); }
    else if (t === "shop") {
      closeSheets();
      /* just below the site's header, so "Shop all products" isn't tucked under it (the header is shorter once scrolled) */
      var s = document.getElementById("shop"), nav = document.querySelector(".nav"), h = nav ? Math.min(nav.getBoundingClientRect().height, 64) : 0;
      after(function () { if (s) glide(s.getBoundingClientRect().top + window.scrollY - h - 8); });
    }
    else if (open[t]) { closeSheets(); open[t](); }
    setTimeout(light, 60); setTimeout(light, 500);
  });

  /* The app leaves out the page's Contact section (the Chat tab is that), so a link to it opens Chat instead of
     scrolling to nothing. Links another script already handles are left alone. */
  var ROUTE = { "#contact": "chat" };
  document.addEventListener("click", function (e) {
    if (e.defaultPrevented || e.button) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    var t = a && ROUTE[a.getAttribute("href")];
    if (!t) return;
    e.preventDefault();
    if (t !== sheet()) { closeSheets(); open[t](); }
    setTimeout(light, 60); setTimeout(light, 500);
  });

  var raf = 0;
  window.addEventListener("scroll", function () { if (!raf) raf = requestAnimationFrame(function () { raf = 0; light(); }); }, { passive: true });
  /* sheets opening and closing, and the cart count changing */
  if (window.MutationObserver) {
    var mo = new MutationObserver(light);
    mo.observe(root, { attributes: true, attributeFilter: ["class"] });
    [".booking-modal", ".account-modal", ".nav-cart-count"].forEach(function (s) {
      var e = document.querySelector(s); if (e) mo.observe(e, { attributes: true, childList: true, characterData: true, subtree: s === ".nav-cart-count" });
    });
  }
  light();
})();
