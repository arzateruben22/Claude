/* Lumevina — checkout on lumevina.com (Dec 7 2026)
 *
 * Paying (skincare, a booking's deposit, a membership) opens Stripe's own payment form inside a Lumevina panel on
 * this site, so the address bar stays on lumevina.com, the way Shopify stores keep checkout on their own address.
 * Stripe still runs the form (card details never touch this site), and Apple Pay, Google Pay and Link show at the
 * top when they are switched on in Stripe. When it's paid, Stripe sends the page to the same "thank you" address
 * the old Stripe page used, so everything after that (the webhook, the emails, the confirmation) is unchanged.
 *
 * It switches itself on only when js/site-config.js has shop.stripeKey (the publishable key, pk_live_…: public).
 * Without it, inside a frame, or if Stripe's script can't load, each flow goes to Stripe's page as before.
 *
 *   LumevinaPay.on()                        true when the checkout can open here
 *   LumevinaPay.open(clientSecret, { title, onClose })   opens the panel; onClose runs if they close it unpaid
 */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var KEY = /^pk_(live|test)_[A-Za-z0-9]+$/.test(SHOP.stripeKey || "") ? SHOP.stripeKey : "";
  var framed = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();
  var loading = null;
  var loadStripe = function () {
    if (window.Stripe) return Promise.resolve(window.Stripe);
    if (loading) return loading;
    loading = new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = "https://js.stripe.com/v3/";   /* Stripe requires its script from its own address */
      s.async = true;
      s.onload = function () { window.Stripe ? ok(window.Stripe) : fail(new Error("stripe")); };
      s.onerror = function () { loading = null; fail(new Error("stripe")); };
      document.head.appendChild(s);
    });
    return loading;
  };
  /* warm it up early so the form opens fast */
  if (KEY && !framed) {
    var warm = function () {
      var I = window.LumevinaInline, first = I && I.warm ? I.warm() : Promise.resolve();
      first.then(function () { loadStripe().catch(function () {}); });
    };
    if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 4000 }); else setTimeout(warm, 2500);
  }

  var el = function (tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  var panel = null, current = null;

  /* Inside Instagram, Facebook, TikTok and similar apps, links open in the app's own browser, and Apple turns
     Apple Pay off there (Google Pay too on Android). Cards still work. This note shows only in those apps, so
     a client who wants Apple Pay knows to open the page in Safari or Chrome (Dec 9 2026). */
  var inApp = (function () {
    var ua = navigator.userAgent || "";
    var apps = [[/Instagram/, "Instagram"], [/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"], [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
      [/Snapchat/, "Snapchat"], [/Pinterest/, "Pinterest"], [/LinkedInApp/, "LinkedIn"], [/Twitter/, "X"], [/Threads/, "Threads"]];
    for (var i = 0; i < apps.length; i++) if (apps[i][0].test(ua)) return apps[i][1];
    return null;
  })();
  /* does Apple Pay actually work on this page? (some apps' browsers allow it; Instagram's and Facebook's don't) */
  var applePayHere = function () { try { return !!(window.ApplePaySession && window.ApplePaySession.canMakePayments()); } catch (e) { return false; } };
  var cleanUrl = function () { return location.href.replace(/([?&])order=[^&#]*&?/, "$1").replace(/[?&](#|$)/, "$1"); };
  /* not shown since Dec 9 2026: Apple Pay works inside Instagram's browser after all. Kept for the in-app check. */
  var walletNote = function (opts) {
    opts = opts || {};
    if (!inApp) return null;
    var apple = /iPhone|iPad|iPod/.test(navigator.userAgent || "");
    if (apple && applePayHere()) return null;   /* it works right here: nothing to say */
    var wallet = apple ? "Apple Pay" : "Google Pay", browser = apple ? "Safari" : "Chrome";
    var box = el("div", "pe-inapp");
    box.setAttribute("role", "note");
    box.appendChild(el("b", "", "Pay with " + wallet));
    box.appendChild(el("p", "", inApp + " blocks " + wallet + ". One tap opens this page in " + browser + (opts.cart ? ", with your cart," : "") + " where it works. Or pay by card right here."));
    /* straight out to Safari / Chrome: x-safari-https:// on iPhone (iOS 17+), an intent for Chrome on Android */
    var go = el("button", "pe-inapp-go", "Open in " + browser + " for " + wallet); go.type = "button";
    var help = el("p", "pe-inapp-help", "If " + browser + " didn’t open: tap ••• at the top of the screen and choose “Open in browser”.");
    help.hidden = true;
    go.addEventListener("click", function () {
      var url = cleanUrl();
      location.href = apple ? "x-safari-" + url
        : "intent://" + url.replace(/^https?:\/\//, "") + "#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=" + encodeURIComponent(url) + ";end";
      setTimeout(function () { if (!document.hidden) help.hidden = false; }, 1500);
    });
    var copy = el("button", "pe-inapp-copy", "Copy link"); copy.type = "button";
    copy.addEventListener("click", function () {
      var url = cleanUrl();
      var done = function () { copy.textContent = "Copied. Paste it into " + browser; };
      try { navigator.clipboard.writeText(url).then(done, function () { window.prompt("Copy this link:", url); }); }
      catch (e) { window.prompt("Copy this link:", url); }
    });
    var row = el("div", "pe-inapp-row"); row.appendChild(go); row.appendChild(copy);
    box.appendChild(row); box.appendChild(help);
    return box;
  };

  var close = function (paid) {
    if (!panel) return;
    var c = current; current = null;
    try { if (c && c.checkout) c.checkout.destroy(); } catch (e) { /* already gone */ }
    panel.remove(); panel = null;
    document.documentElement.classList.remove("pe-open");
    if (!paid && c && typeof c.onClose === "function") c.onClose();
  };

  /* a slow phone can take a while; past this, give up so the caller sends them to Stripe's own page */
  var LIMIT = 20000;
  var within = function (p) { return Promise.race([p, new Promise(function (ok, fail) { setTimeout(function () { fail(new Error("timeout")); }, LIMIT); })]); };

  var open = function (secret, opts) {
    opts = opts || {};
    if (!KEY || framed || !secret) return Promise.reject(new Error("off"));
    /* the panel (with "Loading secure checkout…") shows at once, before Stripe's script is in, so a second tap
       can't start a second payment while a slow phone loads (Dec 9 2026) */
    close(true);
    var shell = el("div", "pe"); shell.setAttribute("role", "dialog"); shell.setAttribute("aria-modal", "true"); shell.setAttribute("aria-label", "Secure checkout");
    var shellSheet = el("div", "pe-sheet"), shellBox = el("div", "pe-box");
    shellBox.appendChild(el("p", "pe-wait", "Loading secure checkout…"));
    shellSheet.appendChild(shellBox); shell.appendChild(shellSheet);
    document.body.appendChild(shell); document.documentElement.classList.add("pe-open");
    panel = shell; current = { onClose: opts.onClose, loading: true };
    return within(loadStripe()).then(function (Stripe) {
      if (panel !== shell) return;   /* closed meanwhile */
      shell.remove(); panel = null;
      panel = el("div", "pe");
      panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true"); panel.setAttribute("aria-label", "Secure checkout");
      var sheet = el("div", "pe-sheet");
      var head = el("div", "pe-head");
      var t = el("div", "pe-title");
      t.appendChild(el("b", "", opts.title || "Checkout"));
      t.appendChild(el("span", "pe-secure", "Secure payment by Stripe"));
      var x = el("button", "pe-close", "×"); x.type = "button"; x.setAttribute("aria-label", "Close checkout");
      x.addEventListener("click", function () { close(false); });
      head.appendChild(t); head.appendChild(x);
      var box = el("div", "pe-box"); box.id = "pe-box";
      var wait = el("p", "pe-wait", "Loading secure checkout…");
      box.appendChild(wait);
      sheet.appendChild(head); sheet.appendChild(box); panel.appendChild(sheet);
      document.body.appendChild(panel);
      document.documentElement.classList.add("pe-open");
      document.addEventListener("keydown", function esc(e) { if (e.key === "Escape" && panel) { document.removeEventListener("keydown", esc); close(false); } });
      current = { onClose: opts.onClose };
      var stripe = Stripe(KEY);
      return within(stripe.initEmbeddedCheckout({ fetchClientSecret: function () { return Promise.resolve(secret); } })).then(function (checkout) {
        if (!current) { checkout.destroy(); return; }
        current.checkout = checkout;
        wait.remove();
        checkout.mount("#pe-box");   /* when it's paid, Stripe sends the page to the return address itself */
        x.focus();
      });
    }).catch(function (err) { close(true); throw err; });
  };

  window.LumevinaPay = { on: function () { return !!KEY && !framed; }, open: open, walletNote: walletNote, inApp: inApp, close: function () { close(false); } };
})();
