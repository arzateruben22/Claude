/* Lumevina — the payment box inside the site's own checkout form (Dec 7 2026)
 *
 * Skincare checkout, the way Shopify stores do it: the customer types their name, email and address once in
 * Lumevina's form, Stripe's payment box (card, Apple Pay, Google Pay, Klarna, Afterpay, Affirm) appears right under
 * "Payment" in the same form, and one "Pay $X" button pays. Stripe still runs the box (card details never touch this
 * site). It uses Stripe's Checkout Sessions in "elements" mode (server: create-checkout with { elements: true }),
 * so prices, shipping, rewards, the webhook and the emails are all the same as before.
 *
 * The page's Stripe.js and the session are pinned to the same Stripe version (2026-11-18.endive, see
 * create-checkout's INLINE_STRIPE_VERSION). If anything here can't load, js/cart.js falls back to the panel
 * (js/pay-embed.js) and then to Stripe's own page.
 *
 *   LumevinaInline.on()                                    true when the box can be used here
 *   LumevinaInline.mount(clientSecret, container, opts)    → Promise of a handle:
 *       handle.total()            the amount to show on the button ("$54.00")
 *       handle.pay({ email, name, address })   address = { street, apt, city, state, zip } or null (pickup)
 *                                 → Promise; resolves only on an error ({ message }); on success Stripe takes the page
 *                                   to the "thank you" address
 *       handle.destroy()
 *   opts.onChange(handle)          the total or shipping choices changed
 */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var KEY = /^pk_(live|test)_[A-Za-z0-9]+$/.test(SHOP.stripeKey || "") ? SHOP.stripeKey : "";
  var SRC = "https://js.stripe.com/endive/stripe.js";
  var framed = (function () { try { return window.self !== window.top; } catch (e) { return true; } })();

  /* its own copy of Stripe.js (js/pay-embed.js may load the plain v3 one for bookings and memberships) */
  var StripeEndive = null, loading = null;
  var load = function () {
    if (StripeEndive) return Promise.resolve(StripeEndive);
    if (loading) return loading;
    loading = new Promise(function (ok, fail) {
      var before = window.Stripe;
      try { window.Stripe = undefined; } catch (e) { /* read-only */ }
      var s = document.createElement("script");
      s.src = SRC; s.async = true;
      s.onload = function () {
        StripeEndive = window.Stripe;
        /* hand window.Stripe back as it was (even if that's nothing), so js/pay-embed.js loads its own plain v3 copy */
        try { window.Stripe = before; } catch (e) { /* read-only */ }
        StripeEndive && StripeEndive !== before ? ok(StripeEndive) : (loading = null, fail(new Error("stripe")));
      };
      s.onerror = function () { if (before) window.Stripe = before; loading = null; fail(new Error("stripe")); };
      document.head.appendChild(s);
    });
    return loading;
  };

  /* the box in Lumevina's look: porcelain fields, ink text, soft corners, Jost */
  var css = function (name, fallback) { try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback; } catch (e) { return fallback; } };
  var appearance = function () {
    return {
      theme: "flat",
      variables: {
        colorPrimary: css("--ink", "#171717"),
        colorText: css("--ink", "#171717"),
        colorTextSecondary: "#6b625b",
        colorBackground: "#ffffff",
        colorDanger: "#9b3d3d",
        fontFamily: "Jost, system-ui, sans-serif",
        fontSizeBase: "16px",
        borderRadius: "14px",
        spacingUnit: "4px"
      },
      rules: {
        ".Input": { border: "1px solid rgba(64, 61, 57,0.18)", boxShadow: "none", padding: "14px 14px" },
        ".Input:focus": { border: "1px solid " + css("--ink", "#171717"), boxShadow: "none" },
        ".Label": { fontWeight: "500", color: css("--ink", "#171717") },
        ".Tab": { border: "1px solid rgba(64, 61, 57,0.18)", boxShadow: "none" },
        ".Tab--selected": { border: "1px solid " + css("--ink", "#171717"), boxShadow: "none" },
        ".AccordionItem": { border: "1px solid rgba(64, 61, 57,0.18)", boxShadow: "none" }
      }
    };
  };
  /* Jost from this site, so the box matches the page */
  var fonts = function () {
    return [["400", "400"], ["500", "500"]].map(function (w) {
      return { family: "Jost", src: "url(" + location.origin + "/fonts/jost-latin-" + w[1] + "-normal.woff2)", weight: w[0], style: "normal" };
    });
  };

  var ECE_OPTS = {
    buttonHeight: 52,
    buttonType: { applePay: "plain", googlePay: "plain" },
    buttonTheme: { applePay: "black", googlePay: "black" },
    paymentMethods: { applePay: "always", googlePay: "auto", link: "never", paypal: "never", amazonPay: "never", klarna: "never" },
    layout: { maxColumns: 2, maxRows: 1, overflow: "auto" }
  };
  var shipTo = function (actions, who) {
    if (!who || !who.address) return Promise.resolve(null);
    var a = who.address;
    return Promise.resolve(actions.updateShippingAddress({ name: who.name, address: { line1: a.street, line2: a.apt || "", city: a.city, state: a.state, postal_code: a.zip, country: "US" } }))
      .then(function (r) { return r && r.type === "error" ? (r.error || { message: "Check your address and try again." }) : null; });
  };
  var confirmExpress = function (actions, ev, opts) {
    var go;
    try { go = actions.confirm({ expressCheckoutConfirmEvent: ev }); } catch (e) { if (opts.onExpressError) opts.onExpressError(e); return; }
    Promise.resolve(go).then(function (r) {
      if (r && r.type === "error" && opts.onExpressError) opts.onExpressError(r.error || {});
    }, function (e) { if (opts.onExpressError) opts.onExpressError(e); });
  };

  /* Just the Apple Pay / Google Pay buttons, on the checkout's first screen, before "Continue to payment" (Dec 9 2026).
     Resolves once Stripe says a wallet is there to show; rejects when there's none, so the caller hides the space. */
  var mountExpress = function (secret, container, opts) {
    opts = opts || {};
    if (!KEY || framed || !secret || !container) return Promise.reject(new Error("off"));
    return load().then(function (Stripe) {
      if (window.__payDbg) window.__payDbg("applepay on this phone: " + (window.ApplePaySession ? (function () { try { return ApplePaySession.canMakePayments(); } catch (e) { return "err " + e.message; } })() : "no ApplePaySession"));
      var checkout = Stripe(KEY).initCheckoutElementsSdk({ clientSecret: secret, elementsOptions: { appearance: appearance(), fonts: fonts() } });
      if (typeof checkout.createExpressCheckoutElement !== "function") throw new Error("no express");
      return checkout.loadActions().then(function (res) {
        if (!res || res.type !== "success") throw new Error((res && res.error && res.error.message) || "load");
        if (window.__payDbg) window.__payDbg("stripe loaded, w=" + container.getBoundingClientRect().width);
        var actions = res.actions;
        return shipTo(actions, opts.who).then(function (bad) {
          if (bad) throw new Error(bad.message || "address");
          container.textContent = "";
          var ece = checkout.createExpressCheckoutElement(ECE_OPTS);
          var handle = { destroy: function () { try { ece.destroy(); } catch (e) { /* gone */ } container.textContent = ""; } };
          ece.on("confirm", function (ev) { confirmExpress(actions, ev, opts); });
          return new Promise(function (ok, fail) {
            var done = false;
            ece.on("ready", function (ev) {
              if (window.__payDbg) window.__payDbg("stripe ready: " + JSON.stringify(ev && ev.availablePaymentMethods));
              if (done) return; done = true;
              var m = (ev && ev.availablePaymentMethods) || {};
              if (m.applePay || m.googlePay) ok(handle); else { handle.destroy(); fail(new Error("no wallet")); }
            });
            ece.on("loaderror", function (ev) { if (window.__payDbg) window.__payDbg("stripe loaderror: " + (ev && ev.error && ev.error.message)); if (!done) { done = true; handle.destroy(); fail(new Error("loaderror")); } });
            setTimeout(function () { if (!done) { if (window.__payDbg) window.__payDbg("no answer from Stripe after 10s"); done = true; handle.destroy(); fail(new Error("timeout")); } }, 10000);
            if (window.__payDbg) window.__payDbg("mounting buttons, w=" + container.getBoundingClientRect().width);
            ece.mount(container);
          });
        });
      });
    });
  };

  var mount = function (secret, container, opts) {
    opts = opts || {};
    if (!KEY || framed || !secret || !container) return Promise.reject(new Error("off"));
    return load().then(function (Stripe) {
      var stripe = Stripe(KEY);
      var checkout = stripe.initCheckoutElementsSdk({ clientSecret: secret, elementsOptions: { appearance: appearance(), fonts: fonts() } });
      return checkout.loadActions().then(function (res) {
        if (!res || res.type !== "success") throw new Error((res && res.error && res.error.message) || "load");
        var actions = res.actions;
        container.textContent = "";
        /* Apple Pay and Google Pay as big buttons on top ("Express checkout"), the way most shops show them, rather than
           a row inside the list with Stripe's "Another step will appear…" line (Dec 9 2026). If those buttons can't
           load, the wallets go back into the list below so nobody loses Apple Pay. */
        /* collapsed, not display:none, while Stripe loads: it sizes the buttons to the width they get, and a hidden
           box has none (then it reports no wallet and Apple Pay never shows) */
        var exp = document.createElement("div"); exp.className = "co-express co-wait";
        exp.innerHTML = '<p class="co-express-h">Express checkout</p><div class="co-express-btns"></div><p class="co-express-or"><span>or pay another way</span></p>';
        container.appendChild(exp);
        var pe = document.createElement("div"); pe.className = "co-pe";
        container.appendChild(pe);
        var peOpts = { layout: { type: "accordion", defaultCollapsed: false, radios: "always", spacedAccordionItems: true } };
        var ece = null, element = null;
        try { if (typeof checkout.createExpressCheckoutElement === "function") ece = checkout.createExpressCheckoutElement(ECE_OPTS); } catch (e) { ece = null; }
        /* the list below is made once the big buttons answer: wallets out of the list only when the big Apple Pay /
           Google Pay button really showed. No answer in 6 seconds (Safari, Dec 9 2026): Apple Pay stays in the list. */
        var bigWallet = new Promise(function (ok) {
          if (!ece) return ok(false);
          var t = setTimeout(function () { if (window.__payDbg) window.__payDbg("payment box: big button no answer, Apple Pay in the list"); exp.classList.remove("co-wait"); exp.hidden = true; ok(false); }, 6000);
          ece.on("ready", function (ev) {
            if (window.__payDbg) window.__payDbg("payment box: stripe ready " + JSON.stringify(ev && ev.availablePaymentMethods));
            var m = (ev && ev.availablePaymentMethods) || {};
            clearTimeout(t);
            exp.classList.remove("co-wait");
            exp.hidden = !(m.applePay || m.googlePay);
            ok(!exp.hidden);
          });
          ece.on("loaderror", function () { clearTimeout(t); exp.classList.remove("co-wait"); exp.hidden = true; ok(false); });
          ece.on("confirm", function (ev) { confirmExpress(actions, ev, opts); });
          ece.mount(exp.querySelector(".co-express-btns"));
        });
        var session = actions.getSession();
        var handle = {
          session: function () { return session; },
          total: function () { return session && session.total && session.total.total ? session.total.total.amount : ""; },
          shippingOptions: function () { return (session && session.shippingOptions) || []; },
          shippingOption: function () { return session && session.shippingOption ? session.shippingOption.id : ""; },
          chooseShipping: function (id) { return actions.updateShippingOption(id).then(function (r) { if (r.type === "success") session = r.session; return r; }); },
          /* the name, email and address go to Stripe as soon as the box opens, so that "Pay" can start Apple Pay
             in the same tap (Safari only opens the Apple Pay sheet straight from a tap, with nothing awaited first) */
          prepare: function (who) {
            var steps = [];
            /* the email is already on the session (the server sets it), and Stripe refuses it twice */
            if (who.address) {
              var a = who.address;
              steps.push(actions.updateShippingAddress({ name: who.name, address: { line1: a.street, line2: a.apt || "", city: a.city, state: a.state, postal_code: a.zip, country: "US" } }));
            }
            return Promise.all(steps).then(function (rs) {
              var bad = null;
              rs.forEach(function (r) { if (r && r.type === "error" && !bad) bad = r.error || { message: "Check your address and try again." }; if (r && r.session) session = r.session; });
              return bad;
            });
          },
          pay: function (who) {
            if (!handle.ready) return Promise.resolve({ message: "The payment box is still loading. Try again in a moment.", notReady: true });
            handle.total();   /* Stripe asks that the current total is read before paying */
            var go;
            try { go = actions.confirm(); } catch (e) { return Promise.resolve({ message: (e && e.message) || "That payment didn't go through." }); }
            return Promise.resolve(go).then(function (c) {
              /* success: Stripe is taking the page to the thank-you address */
              return c && c.type === "error" ? (c.error || { message: "That payment didn't go through." }) : new Promise(function () {});
            }, function (e) { return { message: (e && e.message) || "That payment didn't go through." }; });
          },
          destroy: function () { try { if (element) element.destroy(); } catch (e) { /* gone */ } try { if (ece) ece.destroy(); } catch (e) { /* gone */ } container.textContent = ""; }
        };
        checkout.on("change", function (s) { session = s; if (opts.onChange) opts.onChange(handle); });
        /* Pay only works once Stripe says the box is ready (else confirm() throws "Please ensure that the Payment
           Element is mounted…"). If it errors or hasn't loaded in 20 seconds, give up so js/cart.js falls back to the
           panel or Stripe's own page, rather than showing a Pay button that can't pay. (Dec 9 2026: it used to carry on
           after 6 seconds regardless, and a slow phone hit that error.) */
        return bigWallet.then(function (big) {
          if (big) peOpts.wallets = { applePay: "never", googlePay: "never" };
          else if (ece) { try { ece.destroy(); } catch (e) { /* gone */ } ece = null; }
          element = checkout.createPaymentElement(peOpts);
          element.mount(pe);
          return new Promise(function (ok, fail) {
          var done = false;
          var ready = function () { if (!done) { done = true; handle.ready = true; ok(handle); } };
          var give = function (why) { if (!done) { done = true; try { element.destroy(); } catch (e) { /* gone */ } fail(new Error(why)); } };
          element.on("ready", ready);
          element.on("loaderror", function (ev) { give((ev && ev.error && ev.error.message) || "loaderror"); });
          setTimeout(function () { give("timeout"); }, 20000);
          });
        });
      });
    });
  };

  var on = function () { return !!KEY && !framed && SHOP.inlinePay === true; };
  /* Stripe's code (about 1.2 MB) downloaded ahead, so the Apple Pay button doesn't wait for it at checkout (Dec 10 2026) */
  var warm = function () { return on() ? load().catch(function () { return null; }) : Promise.resolve(null); };
  window.LumevinaInline = { on: on, mount: mount, mountExpress: mountExpress, warm: warm };
  if (on()) {
    if ("requestIdleCallback" in window) requestIdleCallback(warm, { timeout: 3000 }); else setTimeout(warm, 2000);
  }
})();
