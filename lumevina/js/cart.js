/* Lumevina Aesthetics Spa — cart & checkout
   The cart persists to localStorage.
   DEMO (js/site-config.js → shop empty): the checkout validates a test
   card locally and never sends anything anywhere.
   LIVE (shop filled in): the cart goes to the create-checkout function,
   which prices it on the server and opens Stripe's own payment page
   (card, Apple Pay / Google Pay, pay-over-time where switched on, sales
   tax). Stripe sends the buyer back with ?order=done; the Stripe webhook
   takes the stock off, issues gift certificates and emails the receipt. */

(function () {
  "use strict";

  var STORAGE_KEY = "lumevina_cart";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  /* the payment box right in this form (js/pay-inline.js): the full address is typed here, once */
  var INLINE = function () { return LIVE && !!(window.LumevinaInline && window.LumevinaInline.on()) && !checkoutForm.dataset.noInline; };

  /* cart: { [id]: { id, name, price, qty } } */
  var cart = {};

  /* ── Elements ── */
  var drawer = document.querySelector(".cart-drawer");
  var overlay = document.querySelector(".cart-overlay");
  var itemsList = drawer.querySelector(".cart-items");
  var emptyMsg = drawer.querySelector(".cart-empty");
  var subtotalEl = drawer.querySelector(".cart-subtotal-value");
  var checkoutBtn = drawer.querySelector(".cart-checkout");
  var countEls = document.querySelectorAll(".nav-cart-count");
  var navCart = document.querySelector(".nav-cart");
  var mobileCart = document.querySelector(".mobile-cart");

  var modal = document.querySelector(".checkout-modal");
  var modalOverlay = document.querySelector(".checkout-overlay");
  var formView = modal.querySelector(".checkout-form-view");
  var successView = modal.querySelector(".checkout-success");
  var linesList = modal.querySelector(".checkout-lines");
  var totalEl = modal.querySelector(".checkout-total-value");
  var checkoutForm = modal.querySelector(".checkout-form");
  var checkoutStatus = modal.querySelector(".checkout-status");
  var orderIdEl = modal.querySelector(".success-order-id");

  /* gift-delivery bits */
  var giftDetails = modal.querySelector(".gift-details");
  var giftToMe = modal.querySelector("#co-gift-tome");
  var giftRecipientFields = modal.querySelector(".gift-recipient-fields");
  var giftNameInput = modal.querySelector("#co-gift-name");
  var giftEmailInput = modal.querySelector("#co-gift-email");
  var giftCodesEl = modal.querySelector(".gift-codes");

  var isGiftId = function (id) { return id.indexOf("gift-") === 0; };
  /* "gift-any-75" is a dollar amount; "gift-glow-premium-facial" is that treatment */
  var serviceGiftId = function (id) { var raw = id.replace(/^gift-/, ""); return /^any(-|$)/.test(raw) ? "" : raw; };
  var cartHasGift = function () {
    return Object.keys(cart).some(isGiftId);
  };

  var money = function (n) {
    return "$" + n.toFixed(2);
  };

  /* ── Persistence ── */
  /* Inside Instagram, Facebook or TikTok the cart also rides in the page's address (?cart=…), so "Open in browser"
     brings it along to Safari or Chrome, where Apple Pay and Google Pay work (Dec 9 2026). Only what's in the cart:
     no names, emails or addresses. */
  var IN_APP = !!(window.LumevinaPay && window.LumevinaPay.inApp);
  var b64 = function (t) { return btoa(unescape(encodeURIComponent(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  var unb64 = function (t) { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; return decodeURIComponent(escape(atob(t))); };
  var carryCart = function () {
    if (!IN_APP || !window.history || !history.replaceState) return;
    try {
      var u = new URL(location.href), ids = Object.keys(cart);
      if (ids.length) u.searchParams.set("cart", b64(JSON.stringify(ids.map(function (id) { var it = cart[id]; return [id, it.name, it.price, it.qty]; }))));
      else u.searchParams.delete("cart");
      history.replaceState(history.state, "", u.toString());
    } catch (err) { /* old browser: the note's "start again" still holds */ }
  };
  var cameWith = false;
  var takeCarried = function () {
    try {
      var u = new URL(location.href), raw = u.searchParams.get("cart");
      if (!raw) return;
      if (!IN_APP) { u.searchParams.delete("cart"); history.replaceState(history.state, "", u.toString()); }
      var rows = JSON.parse(unb64(raw));
      if (!Array.isArray(rows)) return;
      var got = {};
      rows.slice(0, 40).forEach(function (r) {
        if (!Array.isArray(r)) return;
        var id = String(r[0] || ""), name = String(r[1] || "").slice(0, 140), price = Number(r[2]), qty = Math.floor(Number(r[3]));
        if (!/^(retail|gift)-[a-z0-9-]{1,80}$/i.test(id) || !name || !(price >= 0 && price <= 5000) || !(qty >= 1 && qty <= 20)) return;
        got[id] = { id: id, name: name, price: price, qty: qty };   /* the server prices every line again at checkout */
      });
      if (!Object.keys(got).length) return;
      Object.keys(cart).forEach(function (id) { delete cart[id]; });
      Object.keys(got).forEach(function (id) { cart[id] = got[id]; });
      cameWith = true;
    } catch (err) { /* a broken link: keep this browser's own cart */ }
  };
  var save = function () {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
    } catch (err) { /* private mode: cart just won't persist */ }
    carryCart();
    if (typeof preStart === "function" && drawer.classList.contains("open")) preStart();   /* a quantity changed in the open cart */
  };

  var load = function () {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      Object.keys(data).forEach(function (id) {
        var item = data[id];
        if (item && item.id && item.name &&
            isFinite(item.price) && item.qty > 0) {
          cart[id] = {
            id: String(item.id),
            name: String(item.name),
            price: Number(item.price),
            qty: Math.floor(Number(item.qty))
          };
        }
      });
    } catch (err) { /* corrupt storage: start fresh */ }
  };

  /* ── Derived values ── */
  var itemCount = function () {
    return Object.keys(cart).reduce(function (sum, id) {
      return sum + cart[id].qty;
    }, 0);
  };

  var subtotal = function () {
    return Object.keys(cart).reduce(function (sum, id) {
      return sum + cart[id].price * cart[id].qty;
    }, 0);
  };

  /* ── Lumevina's First-Ever Holiday Sale (Dec 18–21, California time; js/holiday.js) ──
     Skincare lines 20% off, or 25% off the WHOLE skincare order at $200+ (counted before discounts, tax and shipping; skincare only: not
     gift certificates, supplements, tools or the online consult). Automatic, shipping or pickup. A member gets it INSTEAD of their usual
     10% on skincare; no reward on top. The server (functions/create-checkout) prices the same way and has the last word. */
  var HOL = function () { return window.LumevinaHoliday || null; };
  var cents = function (d) { return Math.round(d * 100); };
  var isSkinId = function (id) {
    if (id.indexOf("retail-") !== 0 || id.indexOf("retail-svc-") === 0) return false;
    var H = HOL(), C = window.LUMEVINA_CATALOG, pid = id.replace("retail-", "");
    var p = C && C.products ? C.products.filter(function (x) { return x.id === pid; })[0] : null;
    return !!H && H.isSkincare(p ? p.cat : "", p ? p.kind : "");
  };
  var holidayBaseCents = function () {
    return Object.keys(cart).reduce(function (sum, id) { return isSkinId(id) ? sum + cents(cart[id].price) * cart[id].qty : sum; }, 0);
  };
  /* 0 outside the sale or with no skincare in the bag; otherwise 20, or 25 once the skincare reaches $200 */
  var holidayPct = function () {
    var H = HOL();
    if (!H || !H.skincareActive()) return 0;
    var b = holidayBaseCents();
    return b > 0 ? H.skincarePct(b) : 0;
  };
  var holidayUnit = function (item, pct) { return HOL().skincareSale(cents(item.price), pct) / 100; };
  var holidayOff = function () {
    var pct = holidayPct();
    if (!pct) return 0;
    return Object.keys(cart).reduce(function (sum, id) {
      return isSkinId(id) ? sum + (cents(cart[id].price) - cents(holidayUnit(cart[id], pct))) * cart[id].qty / 100 : sum;
    }, 0);
  };

  /* Glow Membership: 10% off skincare products (retail items only —
     never gift certificates). Looked up by the signed-in account, or by
     the receipt email typed at checkout. */
  var memberEmail = function () {
    var acct = window.LumevinaAccount && window.LumevinaAccount.current();
    var typed = document.getElementById("co-email");
    return (typed && typed.value.trim()) || (acct && acct.email) || "";
  };
  /* the member's skincare discount counts as the order's one discount (Evelyn, Nov 30) */
  var memberOff = function () { var r = shopReward(); return r && r.id === "member" ? memberOffRaw() : 0; };
  var memberOffRaw = function () {
    var LM = window.LumevinaMembership;
    var rate = LM ? LM.retailRate(memberEmail()) : 0;
    if (!rate) return 0;
    /* the sale replaces the 10%: one promotion or reward per order, so no member 10% anywhere on a sale order (free shipping stays) */
    if (holidayPct()) return 0;
    var retail = Object.keys(cart).reduce(function (sum, id) {
      return id.indexOf("retail-") === 0 ? sum + cart[id].price * cart[id].qty : sum;
    }, 0);
    return Math.round(retail * rate * 100) / 100;
  };
  /* Shipping for shelf products: live, the carrier's rate for their ZIP (Evelyn, Dec 2 2026; $6 when no rate can be had);
     in the demo, $6 an order (Evelyn, Nov 30 2026). Free for Glow members (v3).
     Pickup at a visit is always free. FREE_OVER = 0: no free-shipping line
     (Evelyn, Nov 11: free shipping only as a membership perk); a number
     brings one back (free from that subtotal, after any member discount).
     SHIP_COST is what a small box really costs (postage + packaging), for the books. */
  var SHIP_FEE = 6, FREE_OVER = 0, SHIP_COST = 9;
  var retailSubtotal = function () {
    return Object.keys(cart).reduce(function (sum, id) {
      return id.indexOf("retail-") === 0 ? sum + cart[id].price * cart[id].qty : sum;
    }, 0);
  };
  /* shelf products need shipping or pickup; the online consult (retail-svc-…) doesn't */
  var cartHasRetail = function () { return Object.keys(cart).some(function (id) { return id.indexOf("retail-") === 0 && id.indexOf("retail-svc-") !== 0; }); };
  var shipDetails = modal.querySelector(".ship-details");
  var shipAddress = modal.querySelector(".ship-address");
  var delivery = function () {
    var c = modal.querySelector('input[name="delivery"]:checked');
    return c && !(c.value === "pickup" && !pickupOk()) ? c.value : "ship";
  };
  var isMember = function () {
    var LM = window.LumevinaMembership;
    return !!(LM && LM.retailRate(memberEmail()));
  };
  var shipping = function () {
    if (!cartHasRetail() || delivery() !== "ship") return { fee: 0, why: delivery() === "pickup" ? "pickup" : "" };
    if (isMember()) return { fee: 0, why: "member" };
    if (FREE_OVER && retailSubtotal() - memberOff() >= FREE_OVER) return { fee: 0, why: "over" };
    if (LIVE) {
      /* live (Evelyn, Dec 2 2026): the carrier's rate for their ZIP (functions/shipping-quote), $6 if that can't be had */
      var q = liveQuote();
      return q ? { fee: q.cents / 100, why: "live", label: q.label } : { fee: 0, why: "zip" };
    }
    return { fee: SHIP_FEE, why: "" };
  };
  /* ── live shipping price: asked for as soon as a 5-digit ZIP is in ── */
  var zipInput = modal.querySelector("#co-zip");
  var quote = { key: "", asked: "", opt: null };
  var zipNow = function () { var m = /^\s*(\d{5})/.exec(zipInput ? zipInput.value : ""); return m ? m[1] : ""; };
  var quoteItems = function () { return retailIds().map(function (id) { return { id: id.replace("retail-", ""), qty: cart[id].qty }; }); };
  var quoteKey = function () { return zipNow() + "|" + JSON.stringify(quoteItems()); };
  var liveQuote = function () { return quote.opt && quote.key === quoteKey() ? quote.opt : null; };
  var fetchQuote = function () {
    var key = quoteKey(), z = zipNow();
    if (!LIVE || !z || !cartHasRetail() || key === quote.asked) return;
    quote.asked = key;
    var flat = { label: "Shipping", cents: SHIP_FEE * 100, days: null };
    var done = function (opt) {
      if (quoteKey() !== key) return;          /* they changed the ZIP or the cart meanwhile */
      quote.key = key; quote.opt = opt;
      renderMemberLine();
    };
    fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/shipping-quote", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key },
      body: JSON.stringify({ items: quoteItems(), zip: z })
    }).then(function (res) { return res.json(); }).then(function (j) {
      done(j && j.options && j.options[0] && j.options[0].cents >= 0 ? j.options[0] : flat);
    }, function () { quote.asked = ""; done(flat); });
  };
  if (zipInput) zipInput.addEventListener("input", function () { if (LIVE) { renderMemberLine(); fetchQuote(); } });
  /* ── Rewards on a skincare order: one per order (js/rewards.js) ──
     welcome    $10 off the first $75+ skincare order, once, with a profile
     birthday   in the birthday month: $10 off full-price skincare over $40
     (before tax and shipping; gift certificates and the online consult don't count) */
  var shopChoice = null;   /* null = pick for me; "none" = no reward this time */
  var skincareSubtotal = function () {
    return Object.keys(cart).reduce(function (sum, id) {
      return id.indexOf("retail-") === 0 && id.indexOf("retail-svc-") !== 0 ? sum + cart[id].price * cart[id].qty : sum;
    }, 0);
  };
  var shopRewardOptions = function () {
    var rw = window.LumevinaRewards, out = [], sk = skincareSubtotal();
    var mo = memberOffRaw();
    if (mo > 0) {
      var LMx = window.LumevinaMembership, rt = LMx ? LMx.retailRate(memberEmail()) : 0;
      out.push({ id: "member", label: "Member " + Math.round(rt * 100) + "% off skincare", off: mo });
    }
    if (holidayPct()) return out;   /* the holiday sale is the order's one promotion: no welcome or birthday reward on top */
    if (!rw || !rw.welcome) return out;
    if (rw.welcome.eligible(sk)) out.push({ id: "welcome", label: "Welcome reward: $" + rw.welcome.off + " off", off: rw.welcome.off });
    if (rw.birthday.available() && sk > rw.birthday.shopMin) out.push({ id: "birthday", label: "Birthday treat: $" + rw.birthday.shopOff + " off skincare", off: rw.birthday.shopOff });
    return out;
  };
  var shopReward = function () {
    var opts = shopRewardOptions();
    if (shopChoice === "none") return null;
    var hit = opts.filter(function (o) { return o.id === shopChoice; })[0] || opts[0];
    return hit || null;
  };
  var shopRewardOff = function () { var r = shopReward(); return r && r.id !== "member" ? Math.min(r.off, skincareSubtotal()) : 0; };
  var orderTotal = function () { return subtotal() - holidayOff() - memberOff() - shopRewardOff() + shipping().fee; };

  /* ── The shelf limit: a product can't go in the cart more times than
     Evelyn has it on the shelf (js/inventory.js), unless its supplier drop
     ships it: then the shelf never limits a sale (Evelyn, Nov 30 2026). ── */
  var INV = window.LumevinaInventory || null;
  var shelfMax = function (id) {
    if (!INV || id.indexOf("retail-") !== 0) return Infinity;
    var p = INV.get(id);
    if (p && INV.dropship && INV.dropship(p)) return Infinity;
    return p && p.stock != null ? Math.max(0, Number(p.stock) || 0) : Infinity;
  };
  /* how each shelf product reaches them: "shelf" (Evelyn has enough here: pickup
     or shipped from the spa) or "drop" (the supplier ships it straight to them) */
  var ownFulfill = function (id) {
    if (!INV || !INV.avail) return "shelf";
    var p = INV.get(id);
    return p && INV.avail(p, cart[id] ? cart[id].qty : 1) === "drop" ? "drop" : "shelf";
  };
  /* Evelyn, Dec 9 2026: when anything in the order has to come from the supplier, the whole order does (every product the
     supplier can send), not part from her shelf and part from the supplier. The same rule is on the server (create-checkout). */
  var fulfillOf = function (id) {
    if (ownFulfill(id) === "drop") return "drop";
    var p = INV && INV.get(id);
    if (!p || !INV.dropship || !INV.dropship(p)) return "shelf";
    return retailIds().some(function (x) { return ownFulfill(x) === "drop"; }) ? "drop" : "shelf";
  };
  var retailIds = function () { return Object.keys(cart).filter(function (id) { return id.indexOf("retail-") === 0 && id.indexOf("retail-svc-") !== 0; }); };
  /* free pickup only when every product is on her shelf */
  var pickupOk = function () { return retailIds().every(function (id) { return fulfillOf(id) === "shelf"; }); };
  var limitNote = {};        /* id → a line shown under that item */
  var noticeEl = document.createElement("p");
  noticeEl.className = "cart-notice";
  noticeEl.setAttribute("role", "status");
  noticeEl.hidden = true;
  itemsList.parentNode.insertBefore(noticeEl, itemsList);
  /* stock can drop while something waits in the cart (a sale in the
     dashboard, an order in another tab): bring the cart back in line */
  var paying = false;   /* while a paid order is being written: its own stock change mustn't empty the cart under it */
  var fitToShelf = function () {
    if (paying) return;
    var gone = [], changed = false;
    Object.keys(cart).forEach(function (id) {
      var max = shelfMax(id);
      if (cart[id].qty <= max) return;
      changed = true;
      if (max === 0) { gone.push(cart[id].name); delete cart[id]; delete limitNote[id]; return; }
      cart[id].qty = max;
      limitNote[id] = "Only " + max + " left now, so we updated your cart.";
    });
    if (gone.length) {
      noticeEl.textContent = gone.join(" and ") + (gone.length === 1 ? " just sold out and was" : " just sold out and were") +
        " taken out of your cart. Use \"Request this product\" in the shop and I’ll order it in.";
      noticeEl.hidden = false;
    }
    if (changed) save();
  };

  /* the holiday sale's bar above the subtotal: what they save, and how far from 25% off */
  var holBar = null;
  var holidayNext = function (pct) {
    var H = HOL();
    return pct >= H.skincare.bigPct ? H.skincare.bigPct + "% off unlocked on your skincare" : "Add " + money((H.skincare.bigAtCents - holidayBaseCents()) / 100) + " more skincare to unlock " + H.skincare.bigPct + "% off";
  };
  var renderHolidayBar = function () {
    var host = subtotalEl.closest ? subtotalEl.closest(".cart-subtotal") : null;
    if (!holBar && host && host.parentNode) {
      holBar = document.createElement("div"); holBar.className = "cart-holiday"; holBar.setAttribute("role", "status");
      host.parentNode.insertBefore(holBar, host);
    }
    if (!holBar) return;
    var pct = holidayPct(), gift = giftBonusState();
    holBar.hidden = !pct && !gift; holBar.textContent = "";
    if (!pct && !gift) return;
    var add = function (cls, t) { var p = document.createElement("p"); p.className = cls; p.textContent = t; holBar.appendChild(p); };
    add("cart-holiday-k", "Lumevina’s First-Ever Holiday Sale");
    if (pct) {
      add("cart-holiday-off", pct + "% off skincare · you save " + money(holidayOff()));
      add("cart-holiday-next", holidayNext(pct));
    }
    if (gift === "earns") add("cart-holiday-off", "This order earns your " + HOL().money(HOL().gift.bonusCents) + " holiday bonus, emailed to you separately after checkout.");
    if (gift === "blocked") add("cart-holiday-one", ONE_PROMO + " Check out your gift certificate separately to receive the " + HOL().money(HOL().gift.bonusCents) + " bonus.");
  };
  /* the gift certificate bonus (Dec 18–24): $200+ of certificates earns the buyer $25, but only on an order with no other promotion
     or reward (functions/create-checkout and orders.ts decide the same way). "earns", "blocked" (skincare sale, member 10% or a
     reward on the same order), or "" */
  var ONE_PROMO = "Only one promotion or reward may be applied per booking or order.";
  var giftBonusState = function () {
    var H = HOL();
    if (!H) return "";
    var gc = Object.keys(cart).reduce(function (sum, id) { return isGiftId(id) ? sum + cents(cart[id].price) * cart[id].qty : sum; }, 0);
    if (!H.giftBonusFor(gc)) return "";
    return holidayPct() || memberOff() > 0 || shopRewardOff() > 0 ? "blocked" : "earns";
  };

  /* ── Rendering ── */
  var render = function () {
    fitToShelf();
    var ids = Object.keys(cart);
    var count = itemCount();

    countEls.forEach(function (el) { el.textContent = String(count); });
    navCart.setAttribute("aria-label",
      "Open cart, " + count + (count === 1 ? " item" : " items"));

    emptyMsg.hidden = ids.length > 0;
    subtotalEl.textContent = money(subtotal() - holidayOff());
    renderHolidayBar();
    checkoutBtn.disabled = ids.length === 0;

    itemsList.textContent = "";
    var holPct = holidayPct();
    ids.forEach(function (id) {
      var item = cart[id];
      var li = document.createElement("li");
      li.className = "cart-item";

      var name = document.createElement("span");
      name.className = "cart-item-name";
      name.textContent = item.name;

      var unit = document.createElement("span");
      unit.className = "cart-item-unit";
      var onSale = !!holPct && isSkinId(id);
      unit.textContent = onSale ? money(holidayUnit(item, holPct)) + " each · " + holPct + "% off" : money(item.price) + " each";

      var line = document.createElement("span");
      line.className = "cart-item-line";
      if (onSale) {
        /* the regular price crossed out beside the sale price */
        var was = document.createElement("s"); was.className = "hol-was"; was.textContent = money(item.price * item.qty);
        var now = document.createElement("span"); now.className = "hol-now"; now.textContent = money(holidayUnit(item, holPct) * item.qty);
        line.appendChild(was); line.appendChild(document.createTextNode(" ")); line.appendChild(now);
      } else line.textContent = money(item.price * item.qty);

      var controls = document.createElement("div");
      controls.className = "cart-item-controls";

      var minus = document.createElement("button");
      minus.type = "button";
      minus.className = "qty-btn";
      minus.textContent = "−";
      minus.setAttribute("aria-label", "Decrease quantity of " + item.name);
      minus.addEventListener("click", function () { changeQty(id, -1); });

      var qty = document.createElement("span");
      qty.className = "cart-item-qty";
      qty.textContent = String(item.qty);
      qty.setAttribute("aria-label", item.qty + " in cart");

      var plus = document.createElement("button");
      plus.type = "button";
      plus.className = "qty-btn";
      plus.textContent = "+";
      plus.setAttribute("aria-label", "Increase quantity of " + item.name);
      plus.addEventListener("click", function () { changeQty(id, 1); });
      var max = shelfMax(id);
      if (item.qty >= max) {
        plus.disabled = true;
        plus.setAttribute("aria-label", "That's all on the shelf: " + max + " of " + item.name);
      }

      var remove = document.createElement("button");
      remove.type = "button";
      remove.className = "cart-item-remove";
      remove.textContent = "×";
      remove.setAttribute("aria-label", "Remove " + item.name + " from cart");
      remove.addEventListener("click", function () { removeItem(id); });

      controls.appendChild(minus);
      controls.appendChild(qty);
      controls.appendChild(plus);
      controls.appendChild(remove);

      /* a product's photo beside it (js/shop.js), so the cart reads at a glance */
      var photo = window.LumevinaShop && window.LumevinaShop.photo(id);
      if (photo) {
        var thumb = document.createElement("img");
        thumb.className = "cart-thumb";
        thumb.src = photo;
        thumb.alt = "";
        thumb.width = 56; thumb.height = 56;
        li.classList.add("has-thumb");
        li.appendChild(thumb);
      }
      li.appendChild(name);
      li.appendChild(line);
      li.appendChild(unit);
      li.appendChild(controls);
      if (limitNote[id]) {
        var note = document.createElement("p");
        note.className = "cart-item-note";
        note.textContent = limitNote[id];
        li.appendChild(note);
      }
      itemsList.appendChild(li);
    });
  };

  /* ── Mutations ── */
  var addItem = function (id, name, price) {
    var max = shelfMax(id);
    var have = cart[id] ? cart[id].qty : 0;
    if (have + 1 > max) {
      limitNote[id] = max === 1 ? "I have just 1 on the shelf, and it's in your cart."
        : "I have " + max + " on the shelf, and they're all in your cart.";
      render();
      return false;
    }
    if (cart[id]) {
      cart[id].qty += 1;
    } else {
      cart[id] = { id: id, name: name, price: price, qty: 1 };
    }
    noticeEl.hidden = true;
    save();
    render();
    return true;
  };

  var changeQty = function (id, delta) {
    if (!cart[id]) return;
    if (delta > 0 && cart[id].qty + delta > shelfMax(id)) {
      limitNote[id] = "That's all I have on the shelf.";
      render();
      return;
    }
    cart[id].qty += delta;
    if (delta < 0) delete limitNote[id];
    if (cart[id].qty <= 0) delete cart[id];
    save();
    render();
  };

  var removeItem = function (id) {
    delete cart[id];
    save();
    render();
  };

  var clearCart = function () {
    cart = {};
    save();
    render();
  };

  /* ── Drawer open/close ── */
  var lastFocus = null;

  var openDrawer = function () {
    lastFocus = document.activeElement;
    drawer.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    overlay.hidden = false;
    document.body.style.overflow = "hidden";
    drawer.focus();
    if (typeof preStart === "function") preStart();
  };

  var closeDrawer = function () {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    overlay.hidden = true;
    /* keep scroll locked if the mobile menu is still open underneath */
    var mm = document.getElementById("mobile-menu");
    document.body.style.overflow = (mm && !mm.hidden) ? "hidden" : "";
    if (lastFocus) lastFocus.focus();
  };

  var drawerOpen = function () {
    return drawer.classList.contains("open");
  };

  navCart.addEventListener("click", openDrawer);
  if (mobileCart) {
    mobileCart.addEventListener("click", function () {
      /* close the mobile menu first so the drawer isn't underneath it */
      var toggle = document.querySelector(".nav-toggle");
      if (toggle.getAttribute("aria-expanded") === "true") toggle.click();
      openDrawer();
    });
  }
  drawer.querySelector(".cart-close").addEventListener("click", closeDrawer);
  /* a second way out, at the bottom where a thumb is: inside an app's
     viewer the corner close button can sit under the app's own buttons */
  drawer.querySelector(".cart-keep").addEventListener("click", closeDrawer);
  overlay.addEventListener("click", closeDrawer);
  emptyMsg.querySelector("a").addEventListener("click", closeDrawer);

  /* ── Gift certificate: one of her facials, or a custom amount ── */
  var giftZone = document.getElementById("gift");
  var giftAddBtn = giftZone && giftZone.querySelector(".gift-add");
  if (giftAddBtn) {
    var amtBtns = Array.prototype.slice.call(giftZone.querySelectorAll(".gift-amt"));
    var customBox = giftZone.querySelector(".gift-custom");
    var customIn = giftZone.querySelector("#gift-custom-amt");
    var customHint = giftZone.querySelector(".gift-custom-hint");
    var GIFT_MIN = 25, GIFT_MAX = 1000;
    var whole = function (n) { return "$" + n.toLocaleString("en-US"); };
    var setGift = function (amount) {
      var ok = amount >= GIFT_MIN && amount <= GIFT_MAX && Math.round(amount) === amount;
      giftAddBtn.disabled = !ok;
      giftAddBtn.textContent = ok ? "Add to cart \u00b7 " + whole(amount) : "Choose an amount";
      if (!ok) return;
      giftAddBtn.dataset.id = "gift-any-" + amount;
      giftAddBtn.dataset.price = String(amount);
      giftAddBtn.dataset.name = "Gift Card · " + whole(amount) + " value";
    };
    var readCustom = function () {
      var raw = customIn.value.trim();
      var n = raw === "" ? NaN : Number(raw);
      var bad = raw !== "" && !(n >= GIFT_MIN && n <= GIFT_MAX && Math.round(n) === n);
      customHint.classList.toggle("is-error", bad);
      customHint.textContent = bad ? "Choose a whole amount from $25 to $1,000" : "$25 to $1,000";
      setGift(n);
    };
    giftZone.addEventListener("click", function (e) {
      var b = e.target.closest(".gift-amt");
      if (!b) return;
      amtBtns.forEach(function (x) { x.setAttribute("aria-pressed", String(x === b)); });
      var custom = b.dataset.amount === "custom";
      customBox.hidden = !custom;
      if (custom) { readCustom(); customIn.focus(); }
      else if (b.dataset.svc) {
        /* a facial: the certificate covers that treatment, at its price */
        giftAddBtn.disabled = false;
        giftAddBtn.textContent = "Add to cart \u00b7 " + whole(Number(b.dataset.amount));
        giftAddBtn.dataset.id = "gift-" + b.dataset.svc;
        giftAddBtn.dataset.price = b.dataset.amount;
        giftAddBtn.dataset.name = "Gift Card · " + b.dataset.name;
      } else setGift(Number(b.dataset.amount));
    });
    customIn.addEventListener("input", readCustom);
  }

  /* ── Check a gift balance (the recipient, any time) ── */
  var giftCheck = document.getElementById("gift-check");
  var giftCheckToggle = document.querySelector(".gift-check-toggle");
  if (giftCheck && giftCheckToggle && window.LumevinaGiftCards) {
    var gcIn = giftCheck.querySelector("input"), gcOut = giftCheck.querySelector(".gift-check-result");
    var dollars = function (n) { return "$" + Number(n || 0).toFixed(2); };
    giftCheckToggle.addEventListener("click", function () {
      var open = giftCheck.hidden;
      giftCheck.hidden = !open;
      giftCheckToggle.setAttribute("aria-expanded", String(open));
      if (open) gcIn.focus();
    });
    giftCheck.addEventListener("submit", function (e) {
      e.preventDefault();
      var code = gcIn.value.trim().toUpperCase();
      if (!/^LUM-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code)) { gcOut.textContent = "Codes look like LUM-XXXX-XXXX, from the certificate email."; return; }
      gcOut.textContent = "Checking…";
      window.LumevinaGiftCards.check(code).then(function (c) {
        if (!c) { gcOut.textContent = "We couldn't find that code. Check it against the certificate email."; return; }
        if (c.status === "void") { gcOut.textContent = "That certificate was cancelled. Please let me know in the chat."; return; }
        if (Number(c.balance) <= 0) { gcOut.textContent = c.code + " is used up (it was worth " + dollars(c.amount) + ")."; return; }
        gcOut.textContent = c.code + " has " + dollars(c.balance) + " left" +
          (Number(c.balance) < Number(c.amount) ? " of " + dollars(c.amount) : "") +
          ". Show it at your visit and I’ll take it off the bill; you pay only what's over.";
      }, function (err) { gcOut.textContent = err && err.reason === "slow_down" ? "That's a lot of tries in a row. Give it a few minutes and try again." : "We couldn't check right now. Please try again in a moment."; });
    });
  }

  if (INV && INV.onChange) INV.onChange(render);

  /* ── For Ask Lumevina (js/ask.js): its Add to bag buttons. A shelf product
     by its catalog id → { ok, name, reason: "unknown" | "unavailable" | "max" } ── */
  var bump = function () { navCart.classList.remove("bump"); void navCart.offsetWidth; navCart.classList.add("bump"); };
  window.LumevinaCart = {
    add: function (productId) {
      var p = INV ? INV.get(productId) : null;
      if (!p) return { ok: false, reason: "unknown" };
      var s = INV.status(p);
      var name = p.brand + " " + p.name;
      var sellable = INV.avail ? INV.avail(p) !== "none" : (s === "in" || s === "low");   /* on her shelf, or drop shipped */
      if (p.hidden || p.draft || !sellable) return { ok: false, name: name, reason: "unavailable" };
      if (p.consult && window.LumevinaConsult && !window.LumevinaConsult.approved(p.id)) return { ok: false, name: name, reason: "consult" };
      if (!addItem("retail-" + p.id, name, Number(p.price))) return { ok: false, name: name, reason: "max" };
      bump();
      return { ok: true, name: name };
    },
    has: function (productId) { return !!cart["retail-" + String(productId).replace(/^retail-/, "")]; },
    count: function () { return itemCount(); },
    open: openDrawer
  };

  /* ── Ready ahead: something in the cart wakes the payment server and fetches Stripe's code, so at checkout the
     Apple Pay button only waits for the payment itself. Nothing is started or charged (Dec 10 2026). ── */
  var warmedAt = 0;
  var warmCheckout = function () {
    if (!INLINE() || Date.now() - warmedAt < 120000) return;
    warmedAt = Date.now();
    if (window.LumevinaInline && window.LumevinaInline.warm) window.LumevinaInline.warm();
    try { fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/create-checkout", { method: "OPTIONS" }).catch(function () {}); } catch (e) { /* old browser */ }
  };
  if (Object.keys(cart).length) setTimeout(warmCheckout, 1500);

  /* ── Add-to-cart (delegated, so JS-rendered retail buttons work too) ── */
  document.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest(".add-to-cart");
    if (!btn || btn.disabled) return;
    addItem(btn.dataset.id, btn.dataset.name, Number(btn.dataset.price));
    warmCheckout();
    navCart.classList.remove("bump");
    /* restart the bump animation */
    void navCart.offsetWidth;
    navCart.classList.add("bump");
    openDrawer();
  });

  /* ── Checkout modal ── */
  var openCheckout = function () {
    if (checkoutBtn.disabled) return;
    closeDrawer();
    /* the email Evelyn approved an active for (js/consult.js): the one to buy with */
    var CS = window.LumevinaConsult;
    if (CS && CS.email() && checkoutForm.elements.email && !checkoutForm.elements.email.value.trim()) checkoutForm.elements.email.value = CS.email();

    linesList.textContent = "";
    Object.keys(cart).forEach(function (id) {
      var item = cart[id];
      var li = document.createElement("li");
      var label = document.createElement("span");
      label.className = "co-line-name";
      var coPhoto = window.LumevinaShop && window.LumevinaShop.photo(id);
      if (coPhoto) {
        var coThumb = document.createElement("img");
        coThumb.className = "co-thumb";
        coThumb.src = coPhoto;
        coThumb.alt = "";
        coThumb.width = 36; coThumb.height = 36;
        label.appendChild(coThumb);
      }
      label.appendChild(document.createTextNode(item.name + " × " + item.qty));
      var amount = document.createElement("span");
      amount.textContent = money(item.price * item.qty);
      li.appendChild(label);
      li.appendChild(amount);
      linesList.appendChild(li);
    });
    renderMemberLine();

    giftDetails.hidden = !cartHasGift();
    shipDetails.hidden = !cartHasRetail();
    if (shipDetails.hidden === false) { setupDelivery(); syncShip(); }
    /* Apple Pay / Google Pay at the top as soon as the checkout opens: right after the delivery choice above is
       settled (a client with a visit coming up gets pickup), so the payment starts once, with the right choice */
    setTimeout(function () { if (typeof earlyTry === "function") earlyTry(); }, 0);
    /* one "Payment" heading: the last section shown carries it */
    var gp = giftDetails.querySelector(".checkout-subhead--pay");
    if (gp) gp.hidden = cartHasRetail();

    if (LIVE) {
      /* Stripe's page takes the card and the shipping address */
      modal.querySelectorAll("[data-card]").forEach(function (el) { el.hidden = true; });
      /* Stripe's page takes the full address; here only the ZIP, for the shipping price.
         With the payment box in this form (INLINE), the whole address is typed here instead. */
      var inl = INLINE();
      ["#co-street", "#co-apt", "#co-city", "#co-state"].forEach(function (sel) {
        var f = modal.querySelector(sel); if (f && f.closest(".field")) f.closest(".field").hidden = !inl;
      });
      var zipLabel = modal.querySelector('label[for="co-zip"]');
      if (zipLabel) zipLabel.textContent = inl ? "ZIP" : "ZIP code, for the shipping price";
      shipAddress.classList.toggle("ship-address--zip", !inl);
      shipAddress.hidden = !cartHasRetail() || delivery() !== "ship" || (isMember() && !inl);
      resetInline();
      var saveRowLive = modal.querySelector(".co-save-addr");
      if (saveRowLive) saveRowLive.hidden = true;
      fetchQuote();
      modal.querySelector(".co-live-note").hidden = inl;
      modal.querySelectorAll(".checkout-demo-note").forEach(function (n) { n.hidden = true; });
      var nameLabel = modal.querySelector('label[for="co-name"]');
      if (nameLabel) nameLabel.textContent = "Your name";
      checkoutForm.elements.name.setAttribute("autocomplete", "name");
      modal.querySelector(".checkout-pay .btn-mb-inner").textContent = "Continue to payment";
    }

    formView.hidden = false;
    successView.hidden = true;
    checkoutStatus.textContent = "";
    modal.setAttribute("aria-hidden", "false");
    modalOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    modal.focus();
  };

  var addLine = function (cls, text, value) {
    var li = document.createElement("li");
    li.className = cls;
    var label = document.createElement("span");
    label.textContent = text;
    var amount = document.createElement("span");
    amount.textContent = value;
    li.appendChild(label);
    li.appendChild(amount);
    linesList.appendChild(li);
  };
  var renderMemberLine = function () {
    linesList.querySelectorAll(".co-member, .co-ship-line, .co-reward-line").forEach(function (el) { el.remove(); });
    var hp = holidayPct();
    if (hp) {
      addLine("co-member co-holiday", "Holiday sale: " + hp + "% off skincare", "−" + money(holidayOff()));
      addLine("co-member co-holiday-next", holidayNext(hp), "");
    }
    var off = memberOff();
    if (off > 0) {
      var LM = window.LumevinaMembership;
      var rate = LM ? LM.retailRate(memberEmail()) : 0;
      addLine("co-member", "Member " + Math.round(rate * 100) + "% off skincare", "−" + money(off));
    }
    var rwd = shopReward();
    if (rwd && rwd.id !== "member" && shopRewardOff() > 0) addLine("co-reward-line", rwd.label.replace(":", " —"), "−" + money(shopRewardOff()));
    var gb = giftBonusState();
    if (gb === "earns") addLine("co-member co-holiday-next", "Holiday bonus: " + HOL().money(HOL().gift.bonusCents) + " off a future full-price facial, emailed separately", "");
    if (gb === "blocked") addLine("co-member co-holiday-next", ONE_PROMO + " Check out your gift certificate separately to receive the " + HOL().money(HOL().gift.bonusCents) + " bonus.", "");
    paintShopRewards();
    if (cartHasRetail()) {
      var sh = shipping();
      addLine("co-ship-line", delivery() === "pickup" ? "Free pickup in Woodland Hills, CA" :
        sh.why === "member" ? "Direct shipping · free for members" : sh.why === "over" ? "Direct shipping · free over $" + FREE_OVER :
        sh.why === "zip" ? "Shipping · enter your ZIP for the price" : sh.why === "live" ? "Shipping · " + sh.label : "Direct shipping to your doorstep",
        sh.why === "zip" ? "—" : sh.fee ? money(sh.fee) : "Free");
      /* the note under "Ship it to me" says what this cart gets */
      var note = modal.querySelector(".ship-note");
      var member = isMember(), over = !!FREE_OVER && retailSubtotal() - off >= FREE_OVER;
      var base = "$" + SHIP_FEE + (FREE_OVER ? " · free on orders over $" + FREE_OVER : "");
      if (LIVE) base = "Carrier rate for your ZIP";
      note.textContent = member ? "Free: a member perk" : over ? "Free on orders over $" + FREE_OVER :
        (window.LumevinaMembership ? base + (FREE_OVER ? ", or free for members" : " · free for members") : base);
      note.classList.toggle("is-free", member || over);
    }
    totalEl.textContent = money(orderTotal());
  };
  /* the one-reward chooser, above the total */
  var coRewards = document.createElement("div");
  coRewards.className = "bk-rewards co-rewards";
  coRewards.hidden = true;
  linesList.parentNode.insertBefore(coRewards, linesList.nextSibling);
  var paintShopRewards = function () {
    coRewards.textContent = "";
    var opts = shopRewardOptions();
    if (!opts.length) { coRewards.hidden = true; return; }
    coRewards.hidden = false;
    var k = document.createElement("p");
    k.className = "bk-rewards-k";
    k.textContent = "One reward or promo per order";
    coRewards.appendChild(k);
    var cur = shopReward();
    opts.concat([{ id: "none", label: "No reward this time", off: 0 }]).forEach(function (o) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "bk-reward";
      b.setAttribute("aria-pressed", String(o.id === "none" ? !cur : !!cur && cur.id === o.id));
      b.textContent = o.label;
      b.addEventListener("click", function () { shopChoice = o.id; renderMemberLine(); });
      coRewards.appendChild(b);
    });
  };
  /* pickup times: the server's open windows (functions/pickup → slots), soonest first */
  var pickupSlotsAt = 0;
  var loadPickupSlots = function () {
    var sel = modal.querySelector("#co-pickup-slot");
    if (!sel || !LIVE || Date.now() - pickupSlotsAt < 5 * 60000) return;
    pickupSlotsAt = Date.now();
    fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/pickup", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key },
      body: JSON.stringify({ action: "slots" })
    }).then(function (r) { return r.json(); }).then(function (j) {
      var keep = sel.value;
      sel.textContent = "";
      (j.slots || []).forEach(function (sl, i) {
        var op = document.createElement("option");
        op.value = sl.day + "|" + sl.window;
        var d = new Date(sl.day + "T12:00:00");
        op.textContent = d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + " · " + sl.start + "–" + sl.end + (i === 0 ? " (soonest)" : "");
        sel.appendChild(op);
      });
      if (keep && sel.querySelector('option[value="' + keep + '"]')) sel.value = keep;
    }, function () { pickupSlotsAt = 0; sel.innerHTML = '<option value="">The soonest open time</option>'; });
  };
  var pickupChoice = function () {
    var sel = modal.querySelector("#co-pickup-slot"), v = sel ? sel.value.split("|") : [];
    return v.length === 2 ? { day: v[0], window: v[1] } : null;
  };
  var syncShip = function () {
    /* pickup is offered only when everything is on her shelf; otherwise it ships */
    var ok = pickupOk(), pick = modal.querySelector('input[name="delivery"][value="pickup"]');
    var shipR = modal.querySelector('input[name="delivery"][value="ship"]'), why = modal.querySelector(".pickup-off");
    if (pick) {
      pick.disabled = !ok;
      pick.closest("label").classList.toggle("is-off", !ok);
      if (!ok && pick.checked && shipR) shipR.checked = true;
    }
    if (why) {
      var drops = retailIds().filter(function (id) { return fulfillOf(id) === "drop"; }).map(function (id) { return cart[id].name; });
      why.hidden = ok;
      why.textContent = ok ? "" : "Not available for this order: " + drops.join(", ") + (drops.length === 1 ? " ships" : " ship") + " straight to you from the supplier.";
    }
    shipAddress.hidden = delivery() !== "ship" || (LIVE && isMember() && !INLINE());
    var pt = modal.querySelector(".co-pickup-time");
    if (pt) { pt.hidden = delivery() !== "pickup" || !LIVE; if (!pt.hidden) loadPickupSlots(); }
    if (payBox) { resetInline(); checkoutStatus.textContent = "Details changed. Tap Continue to payment to see your new total."; }   /* delivery changed: the price may change, so the payment box starts again */
    var saveRow = modal.querySelector(".co-save-addr");
    if (saveRow) saveRow.hidden = LIVE || delivery() !== "ship" || !(window.LumevinaAccount && window.LumevinaAccount.current && window.LumevinaAccount.current());
    renderMemberLine();
  };
  var deliveryPicked = false;
  modal.querySelectorAll('input[name="delivery"]').forEach(function (r) {
    r.addEventListener("change", function () { deliveryPicked = true; syncShip(); });
  });

  /* Already booked? Then picking it up at that visit is free for them and
     costs no postage, so it's the default (they can still choose shipping).
     A returning client's last address is filled in for them. */
  var setupDelivery = function () {
    var B = window.LumevinaBooking, next = B && B.next ? B.next() : null;
    var soon = next && next.getTime() - Date.now() < 45 * 864e5;
    var when = modal.querySelector(".pickup-when");
    if (when) when.textContent = soon ? " · your visit is " +
      next.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : "";
    if (soon && !deliveryPicked) {
      var pick = modal.querySelector('input[name="delivery"][value="pickup"]');
      if (pick) pick.checked = true;
    }
    var SH = window.LumevinaShip, acct = window.LumevinaAccount && window.LumevinaAccount.current();
    var who = memberEmail() || (acct && acct.email);
    if (SH) SH.fillAddress(modal, "co", (SH.savedAddress && SH.savedAddress(who)) || SH.lastAddress(who));
  };
  var coEmail = document.getElementById("co-email");
  /* a returning buyer who isn't signed in: their last shipping address
     fills in as soon as their email is in, if they haven't started typing one */
  var fillFromEmail = function () {
    var SH = window.LumevinaShip;
    var street = modal.querySelector("#co-street");
    if (!SH || !coEmail || !street || street.value.trim()) return;
    var email = coEmail.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    var a = SH.lastAddress(email);
    if (!a) return;
    ["street", "apt", "city", "state", "zip"].forEach(function (f) {
      var e = modal.querySelector("#co-" + f);
      if (e && a[f] != null) e.value = a[f];
    });
    var note = modal.querySelector(".co-addr-note");
    if (!note) {
      note = document.createElement("p");
      note.className = "co-addr-note";
      note.setAttribute("role", "status");
      street.closest(".field").parentNode.insertBefore(note, street.closest(".field"));
    }
    note.textContent = "Welcome back. We filled in the address you used last time. Change anything that's new.";
    if (typeof syncShip === "function") syncShip();
  };
  if (coEmail) {
    coEmail.addEventListener("change", fillFromEmail);
    coEmail.addEventListener("blur", fillFromEmail);
    coEmail.addEventListener("change", function () { renderMemberLine(); });
    coEmail.addEventListener("input", function () { renderMemberLine(); });
  }

  var closeCheckout = function () {
    modal.setAttribute("aria-hidden", "true");
    modalOverlay.hidden = true;
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  };

  var checkoutOpen = function () {
    return modal.getAttribute("aria-hidden") === "false";
  };

  /* "send it to me" hides the recipient fields (buyer gives it in person) */
  giftToMe.addEventListener("change", function () {
    giftRecipientFields.hidden = giftToMe.checked;
  });

  checkoutBtn.addEventListener("click", openCheckout);
  modal.querySelector(".checkout-close").addEventListener("click", closeCheckout);
  modal.querySelector(".checkout-done").addEventListener("click", closeCheckout);
  modalOverlay.addEventListener("click", closeCheckout);

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (checkoutOpen()) closeCheckout();
    else if (drawerOpen()) closeDrawer();
  });

  /* ── Card fields (shared engine: js/payments.js) ── */
  var pay = window.LumevinaPayments;
  var cardInput = checkoutForm.elements.card;
  var expiryInput = checkoutForm.elements.expiry;
  var cvcInput = checkoutForm.elements.cvc;
  pay.bindCardFields(cardInput, expiryInput, cvcInput);

  var validateCheckout = function () {
    var problems = [];
    var mark = function (input, bad) {
      input.classList.toggle("invalid", bad);
    };

    var name = checkoutForm.elements.name.value.trim();
    mark(checkoutForm.elements.name, !name);
    if (!name) problems.push("your name");

    var emailInput = checkoutForm.elements.email;
    var emailOk = emailInput.value.trim() && emailInput.checkValidity();
    mark(emailInput, !emailOk);
    if (!emailOk) problems.push("a valid email");

    if (!LIVE) {                      /* live: Stripe's page takes the card */
      var cardOk = pay.cardValid(cardInput.value);
      mark(cardInput, !cardOk);
      if (!cardOk) problems.push("a valid card number");

      var expOk = pay.expiryValid(expiryInput.value);
      mark(expiryInput, !expOk);
      if (!expOk) problems.push("a future expiry (MM/YY)");

      var cvcOk = pay.cvcValid(cvcInput.value);
      mark(cvcInput, !cvcOk);
      if (!cvcOk) problems.push("a 3–4 digit CVC");
    }

    /* shelf products being shipped need somewhere to go: street, city,
       state and ZIP each in their own field, the way a label needs them
       (live: Stripe's page collects the address) */
    if (!LIVE && cartHasRetail() && delivery() === "ship" && window.LumevinaShip) {
      var addr = window.LumevinaShip.readAddress(modal, "co");
      problems = problems.concat(addr.problems);
    }
    if (INLINE() && cartHasRetail() && delivery() === "ship" && window.LumevinaShip) {
      problems = problems.concat(window.LumevinaShip.readAddress(modal, "co").problems);
    } else if (LIVE && cartHasRetail() && delivery() === "ship" && !isMember() && zipInput) {
      mark(zipInput, !zipNow());
      if (!zipNow()) problems.push("your ZIP code (for the shipping price)");
    }

    /* a gift going to someone else needs a name + email to deliver to */
    if (cartHasGift() && !giftToMe.checked) {
      var gName = giftNameInput.value.trim();
      mark(giftNameInput, !gName);
      if (!gName) problems.push("the recipient's name");
      var gEmailOk = giftEmailInput.value.trim() && giftEmailInput.checkValidity();
      mark(giftEmailInput, !gEmailOk);
      if (!gEmailOk) problems.push("the recipient's email");
    }

    return problems;
  };

  /* Issue a certificate per gift unit in the cart and show the codes.
     (Live: this happens server-side after Stripe confirms, and the code
     is emailed to the recipient or the buyer — see js/giftcards.js.) */
  var issueGiftCards = function () {
    if (!window.LumevinaGiftCards || !cartHasGift()) { giftCodesEl.hidden = true; return; }
    var toMe = giftToMe.checked;
    var buyer = checkoutForm.elements.email.value.trim();
    var codes = [];
    Object.keys(cart).forEach(function (id) {
      if (!isGiftId(id)) return;
      var item = cart[id];
      /* "gift-any-*" is a dollar-value gift (account credit); everything else
         is a specific treatment. Only real treatments carry a serviceId, which
         is what makes the certificate a service (all-or-nothing) gift. */
      var raw = id.replace(/^gift-/, "");
      var serviceId = /^any(-|$)/.test(raw) ? null : raw;
      for (var i = 0; i < item.qty; i++) {
        var card = window.LumevinaGiftCards.create({
          amount: item.price,
          label: item.name.replace(/^Gift Card · /, ""),
          serviceId: serviceId,
          recipientName: toMe ? "" : giftNameInput.value.trim(),
          recipientEmail: toMe ? "" : giftEmailInput.value.trim(),
          message: (modal.querySelector("#co-gift-msg").value || "").trim(),
          deliverToBuyer: toMe,
          sendDate: modal.querySelector("#co-gift-date").value || null,
          boughtBy: buyer
        });
        codes.push(card);
      }
    });
    if (!codes.length) { giftCodesEl.hidden = true; return; }
    var safe = function (t) { return String(t).replace(/[&<>"]/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]; }); };
    var who = toMe ? "You'll receive"
      : (safe(giftNameInput.value.trim()) + " will receive");
    var many = codes.length > 1;
    var html = '<p class="gift-codes-lead">' + who + ' the certificate' + (many ? "s" : "") + ' by email. ' +
      'Keep the code' + (many ? "s" : "") + ' safe and show ' + (many ? "them" : "it") + ' at the visit: I take it off the bill. ' +
      'Anything left stays on the certificate for next time, and if the visit costs more, you pay only the difference.</p>';
    codes.forEach(function (c) {
      html += '<div class="gift-code-row"><span class="gift-code">' + safe(c.code) +
        '</span><span class="gift-code-for">' + safe(c.label) + " · " + money(c.amount) +
        "</span></div>";
    });
    giftCodesEl.innerHTML = html;
    giftCodesEl.hidden = false;
  };

  /* ── Live: the server prices the cart and opens Stripe's payment page ── */
  /* ── the payment box in this form (js/pay-inline.js) ── */
  var payBox = null, payWrap = null;
  var payLabel = function (t) { var b = checkoutForm.querySelector(".checkout-pay .btn-mb-inner"); if (b) b.textContent = t; };
  /* the details stay editable while the payment box is open: changing any of them (pickup instead of shipping,
     another address, the name) closes the box, and "Continue to payment" opens it again with the new total */
  var lockDetails = function () {};
  var detailsChanged = function (e) {
    if (!payBox || !e.target || (payWrap && payWrap.contains(e.target))) return;
    if (!e.target.closest(".gift-details, .ship-details") && e.target.id !== "co-name" && e.target.id !== "co-email") return;
    resetInline();
    checkoutStatus.textContent = "Details changed. Tap Continue to payment to see your new total.";
  };
  checkoutForm.addEventListener("input", detailsChanged);
  checkoutForm.addEventListener("change", detailsChanged);
  var resetInline = function () {
    if (payBox) { try { payBox.destroy(); } catch (e) { /* gone */ } }
    payBox = null;
    if (payWrap) payWrap.hidden = true;
    var ways = checkoutForm.querySelector(".co-pay"); if (ways) ways.hidden = false;
    lockDetails(false);
    if (LIVE) payLabel("Continue to payment");
    if (typeof earlySoon === "function") earlySoon();
  };
  var paintShipChoices = function () {
    var box = payWrap && payWrap.querySelector(".co-ship-choices");
    if (!box || !payBox) return;
    var opts = payBox.shippingOptions(), cur = payBox.shippingOption();
    box.hidden = opts.length < 2;
    box.textContent = "";
    if (opts.length < 2) return;
    var h = document.createElement("p"); h.className = "checkout-subhead"; h.textContent = "Shipping speed"; box.appendChild(h);
    opts.forEach(function (o) {
      var l = document.createElement("label"); l.className = "co-ship-choice";
      var r = document.createElement("input"); r.type = "radio"; r.name = "co-ship-opt"; r.value = o.id; r.checked = o.id === cur;
      r.addEventListener("change", function () { payBox.chooseShipping(o.id).then(function () { payLabel("Pay " + payBox.total()); }); });
      var t = document.createElement("span"); t.textContent = (o.displayName || "Shipping") + " · " + o.amount;
      l.appendChild(r); l.appendChild(t); box.appendChild(l);
    });
  };
  var openInline = function (secret) {
    var payBtn = checkoutForm.querySelector(".checkout-pay");
    if (!payWrap) {
      payWrap = document.createElement("div"); payWrap.className = "co-paybox";
      payWrap.innerHTML = '<div class="co-ship-choices" hidden></div><div class="co-pe-wrap"></div>' +
        '<button type="button" class="linklike co-edit">Edit my details</button>';
      payWrap.querySelector(".co-edit").addEventListener("click", function () { resetInline(); checkoutStatus.textContent = ""; });
      var ways = checkoutForm.querySelector(".co-pay");
      ways.parentNode.insertBefore(payWrap, ways);
    }
    payWrap.hidden = false;
    lockDetails(true);
    checkoutStatus.textContent = "Loading secure payment…";
    return window.LumevinaInline.mount(secret, payWrap.querySelector(".co-pe-wrap"), {
      onChange: function (h) { if (payBox === h) { payLabel("Pay " + h.total()); paintShipChoices(); } },
      onExpressError: function (e) { checkoutStatus.textContent = (e && e.message) || "That payment didn't go through. Try again, or pay by card below."; }
    }).then(function (h) {
      payBox = h;
      checkoutForm.querySelector(".co-pay").hidden = true;
      /* hand Stripe the details now, so the Pay tap can open Apple Pay straight away */
      return h.prepare(whoNow()).then(function (err) {
        checkoutStatus.textContent = err ? (err.message || "Check your address and try again.") : "";
        payLabel("Pay " + h.total());
        paintShipChoices();
        payBtn.disabled = false;
      });
    });
  };
  var whoNow = function () {
    var ship = cartHasRetail() && delivery() === "ship" && window.LumevinaShip;
    return { email: checkoutForm.elements.email.value.trim(), name: checkoutForm.elements.name.value.trim(),
      address: ship ? window.LumevinaShip.readAddress(modal, "co").address : null };
  };
  var payInline = function () {
    var payBtn = checkoutForm.querySelector(".checkout-pay");
    checkoutStatus.textContent = "";
    /* straight to Stripe in this tap (Apple Pay needs it): nothing awaited before confirm */
    var paying = payBox.pay(whoNow());
    payBtn.disabled = true;
    paying.then(function (err) {
      payBtn.disabled = false;
      /* the box itself isn't working (not mounted or not ready): pay through Stripe's panel or page instead */
      if (err && (err.notReady || /mounted|ready event|IntegrationError/i.test(err.message || ""))) {
        checkoutForm.dataset.noInline = "1"; resetInline(); payBtn.click(); return;
      }
      checkoutStatus.textContent = (err && err.message) || "That payment didn't go through. Check the details and try again.";
    }, function (e) {
      payBtn.disabled = false;
      checkoutStatus.textContent = (e && e.message) || "That payment didn't go through. Please try again.";
    });
  };

  /* what the server needs to start a payment (functions/create-checkout) */
  var checkoutBody = function (embed, inline) {
    var items = [], gifts = [];
    var toMe = giftToMe.checked;
    Object.keys(cart).forEach(function (id) {
      var item = cart[id];
      if (id.indexOf("retail-") === 0) items.push({ id: id.replace("retail-", ""), qty: item.qty });
      else if (isGiftId(id)) {
        for (var i = 0; i < item.qty; i++) gifts.push({
          amount: item.price, toBuyer: toMe, serviceId: serviceGiftId(id),
          recipientName: toMe ? "" : giftNameInput.value.trim(),
          recipientEmail: toMe ? "" : giftEmailInput.value.trim(),
          message: (modal.querySelector("#co-gift-msg").value || "").trim(),
          sendDate: modal.querySelector("#co-gift-date").value || ""
        });
      }
    });
    return {
        items: items, gifts: gifts, delivery: delivery(), reward: shopReward() ? shopReward().id : "",
        save_address: !!(modal.querySelector("#co-save-addr") && modal.querySelector("#co-save-addr").checked),
        zip: zipNow(),
        email: checkoutForm.elements.email.value.trim(), name: checkoutForm.elements.name.value.trim(),
        returnUrl: location.href.split(/[?#]/)[0], embedded: embed, elements: inline,
        pickup: delivery() === "pickup" ? pickupChoice() : null
      };
  };

  /* ── Apple Pay / Google Pay on the first screen: once the email (and the address, when shipping) is in,
     a payment is started quietly and the wallet button shows above "Ways to pay" ── */
  var early = { key: "", secret: "", handle: null, seq: 0, t: 0 };
  var earlyBox = null;
  /* lumevina.com/?paydebug=1 shows what the first-screen Apple Pay button is doing, on the phone itself */
  var DBG = /[?&]paydebug=1/.test(location.search);
  var dbg = function (t) {
    if (!DBG || !earlyBox) return;
    var d = earlyBox.querySelector(".co-dbg");
    if (!d) { d = document.createElement("p"); d.className = "co-dbg"; d.style.cssText = "font:12px monospace;color:#a33;margin:0;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%"; earlyBox.appendChild(d); }
    d.textContent += (d.textContent ? "\n" : "") + new Date().toTimeString().slice(0, 8) + " " + t;
  };
  window.__payDbg = function (t) { dbg(t); };
  if (DBG) {
    window.addEventListener("error", function (e) { dbg("page error: " + (e.message || e.type)); });
    window.addEventListener("unhandledrejection", function (e) { dbg("promise error: " + ((e.reason && e.reason.message) || e.reason)); });
  }
  var earlyKill = function () {
    early.seq++;
    if (early.handle) { try { early.handle.destroy(); } catch (e) { /* gone */ } }
    early.handle = null; early.secret = ""; early.key = "";
    if (earlyBox) { earlyBox.hidden = true; earlyBox.classList.remove("co-wait", "is-loading"); earlyBox.querySelector(".co-express-btns").textContent = ""; }
  };
  var earlyReady = function () {
    if (!INLINE() || payBox || (payWrap && !payWrap.hidden) || !window.LumevinaInline.mountExpress || !Object.keys(cart).length) return false;
    /* the wallet gives Stripe the email, name and shipping address: only a gift for someone else needs details first */
    if (cartHasGift() && !giftToMe.checked && (!giftNameInput.value.trim() || !giftEmailInput.value.trim() || !giftEmailInput.checkValidity())) return false;
    return true;
  };
  /* the first-screen payment: none of the typed details, so typing doesn't restart it (the server takes express: true without an email) */
  var earlyBody = function () {
    var b = checkoutBody(false, true);
    b.email = ""; b.name = ""; b.zip = ""; b.save_address = false; b.express = true;
    return b;
  };
  var earlyTry = function () {
    if (DBG && !earlyBox) { earlyBox = document.createElement("div"); earlyBox.className = "co-express co-early"; earlyBox.innerHTML = '<p class="co-express-h">Express checkout</p><div class="co-express-btns"></div><p class="co-express-or">or pay another way</p>'; var w0 = checkoutForm.querySelector(".co-pay"); w0.parentNode.insertBefore(earlyBox, w0); }
    if (DBG) dbg("check: inline=" + INLINE() + " box=" + !!payBox + " wallet-known-none=" + !!early.noWallet + " items=" + Object.keys(cart).length + " ua=" + navigator.userAgent.slice(-60));
    if (early.noWallet) return;          /* this phone/browser has no Apple Pay or Google Pay: don't keep starting payments */
    if (!earlyReady()) { if (early.key) earlyKill(); return; }
    var key = JSON.stringify(earlyBody());
    if (key === early.key) return;
    if (DBG && early.key) { var a = JSON.parse(early.key), b = JSON.parse(key); dbg("restart, changed: " + Object.keys(b).filter(function (k) { return JSON.stringify(a[k]) !== JSON.stringify(b[k]); }).map(function (k) { return k + " " + JSON.stringify(a[k]) + "→" + JSON.stringify(b[k]); }).join("; ")); }
    earlyKill();
    early.key = key;
    var seq = early.seq;
    if (!earlyBox) {
      earlyBox = document.createElement("div"); earlyBox.className = "co-express co-early";
      earlyBox.innerHTML = '<p class="co-express-h">Express checkout</p><div class="co-express-btns"></div><p class="co-express-or">or pay another way</p>';
      var ways = checkoutForm.querySelector(".co-pay");          /* right above "Ways to pay" */
      ways.parentNode.insertBefore(earlyBox, ways);
    }
    /* shown full size while Stripe loads: Stripe draws the buttons only into a visible box with width */
    earlyBox.hidden = false; dbg("starting payment…");
    if (window.LumevinaInline.warm) window.LumevinaInline.warm();
    /* on an iPhone, iPad or Mac with Apple Pay: a soft placeholder where the button lands, so nothing jumps */
    earlyBox.classList.toggle("is-loading", applePayHere());
    takeStart(key).then(function (j) {
      if (seq !== early.seq) return;
      if (!j || !j.inline || !j.client_secret) throw new Error("start");
      dbg("payment started, loading Stripe buttons…");
      early.secret = j.client_secret;
      return window.LumevinaInline.mountExpress(j.client_secret, earlyBox.querySelector(".co-express-btns"), {
        who: null,
        onExpressError: function (e) { checkoutStatus.textContent = (e && e.message) || "That payment didn't go through. Try again, or pay by card below."; }
      }).then(function (h) {
        if (seq !== early.seq || payBox) { try { h.destroy(); } catch (e) { /* gone */ } return; }
        early.handle = h; earlyBox.classList.remove("co-wait", "is-loading"); earlyBox.hidden = false; dbg("buttons ready");
      });
    }).catch(function (e) {
      if (seq !== early.seq) return;
      dbg("failed: " + (e && e.message));
      earlyBox.hidden = !DBG; earlyBox.classList.remove("co-wait", "is-loading");
      if (e && e.message === "no wallet") early.noWallet = true;
      else early.key = "";              /* a hiccup (network, busy): try again on the next change or the next open */
    });
  };
  var earlySoon = function () { clearTimeout(early.t); early.t = setTimeout(earlyTry, 900); };

  /* ── Started ahead (Dec 10 2026): on a phone or Mac with Apple Pay or Google Pay, the payment for the button is
     started while the cart is open, so tapping Checkout only has to draw it. Same request the checkout makes; if
     anything changed by then (another product, pickup), the checkout starts a fresh one and this one expires unused
     (an unpaid pending order and Stripe session, nobody charged). ── */
  var applePayHere = function () { try { return !!(window.ApplePaySession && window.ApplePaySession.canMakePayments()); } catch (e) { return false; } };
  var walletLikely = function () { return applePayHere() || (/Android/.test(navigator.userAgent) && "PaymentRequest" in window); };
  /* who's signed in: a member's discount and saved details come from it, so a payment started for someone else isn't reused */
  var authNow = function () { return (window.LumevinaAccount && window.LumevinaAccount.token && window.LumevinaAccount.token()) || SHOP.key; };
  var serverStart = function (key, auth) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/create-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + (auth || authNow()) },
      body: key
    }).then(function (res) {
      dbg("server " + res.status);
      return res.json().catch(function () { return null; }).then(function (j) { if (!res.ok) dbg("server said " + JSON.stringify(j)); return res.ok ? j : null; });
    });
  };
  var pre = { key: "", auth: "", at: 0, p: null, t: 0 };
  var takeStart = function (key) {
    var p = pre.p, fresh = p && pre.key === key && pre.auth === authNow() && Date.now() - pre.at < 600000;
    pre.p = null; pre.key = "";
    if (!fresh) return serverStart(key);
    dbg("using the payment started while the cart was open");
    return p.then(function (j) { return j || serverStart(key); });
  };
  var preStart = function () {
    clearTimeout(pre.t);
    pre.t = setTimeout(function () {
      if (!drawer.classList.contains("open") || early.noWallet || !walletLikely() || !earlyReady()) return;
      var key = JSON.stringify(earlyBody());
      if ((pre.p && pre.key === key && pre.auth === authNow()) || key === early.key) return;
      pre.key = key; pre.auth = authNow(); pre.at = Date.now();
      pre.p = serverStart(key, pre.auth).catch(function () { return null; });
    }, 800);
  };
  checkoutForm.addEventListener("input", earlySoon);
  checkoutForm.addEventListener("change", earlySoon);
  var liveCheckout = function () {
    var payBtn = checkoutForm.querySelector(".checkout-pay");
    if (payBox && INLINE()) { payInline(); return; }
    var inline = INLINE();
    earlyKill();
    payBtn.disabled = true;
    checkoutStatus.textContent = "Opening the secure payment page…";
    var url = SHOP.supabase.replace(/\/$/, "") + "/functions/v1/create-checkout";
    /* the payment box in this form (js/pay-inline.js); else the panel on lumevina.com (js/pay-embed.js); else Stripe's page */
    var embed = !inline && !!(window.LumevinaPay && window.LumevinaPay.on()) && !checkoutForm.dataset.noEmbed;
    fetch(url, {
      method: "POST",
      /* signed in: a member's shelf discount and free shipping are applied by the server too */
      headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + ((window.LumevinaAccount && window.LumevinaAccount.token && window.LumevinaAccount.token()) || SHOP.key) },
      body: JSON.stringify(checkoutBody(embed, inline))
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (j) { return { ok: res.ok, j: j }; });
    }).then(function (r) {
      if (r.ok && r.j.client_secret && r.j.inline) {
        openInline(r.j.client_secret).catch(function (e) {
          try { console.error("payment box:", e && (e.message || e)); } catch (x) { /* old browser */ }
          /* the box couldn't load here: the panel, or Stripe's page, instead */
          checkoutForm.dataset.noInline = "1"; resetInline(); payBtn.disabled = false; payBtn.click();
        });
        return;
      }
      if (r.ok && r.j.client_secret) {
        checkoutStatus.textContent = "";
        window.LumevinaPay.open(r.j.client_secret, {
          title: "Checkout",
          onClose: function () { payBtn.disabled = false; checkoutStatus.textContent = "Nothing was charged. Your cart is just as you left it."; }
        }).catch(function () {
          /* Stripe's script didn't load here: use Stripe's page instead */
          checkoutForm.dataset.noEmbed = "1"; payBtn.disabled = false; payBtn.click();
        });
        return;
      }
      if (r.ok && r.j.url) {
        checkoutStatus.textContent = "Taking you to Stripe…";
        /* Stripe's page can't open inside a frame (an app's viewer): give it its own tab there */
        var framed = true;
        try { framed = window.self !== window.top; } catch (err) { /* cross-origin frame */ }
        if (framed) {
          var w = window.open(r.j.url, "_blank", "noopener");
          if (!w) checkoutStatus.innerHTML = 'Tap to <a href="' + r.j.url.replace(/"/g, "&quot;") + '" target="_blank" rel="noopener">open the secure payment page</a>.';
          payBtn.disabled = false;
        } else location.assign(r.j.url);
        return;
      }
      payBtn.disabled = false;
      var j = r.j || {};
      checkoutStatus.textContent =
        j.reason === "pickup_unavailable" ? "Free pickup isn't available for this order (some of it ships from the supplier). Choose shipping and try again."
        : j.reason === "stock" ? (j.left ? "Only " + j.left + " of " + (j.name || "one item") + " left. Lower the amount in your cart and try again." : (j.name || "One item") + " just sold out. Take it out of your cart and try again.")
        : j.reason === "unavailable" ? "One item isn't available any more. Take it out of your cart and try again."
        : j.reason === "consult_needed" ? (j.name || "One item") + " needs a quick consult first." + (window.LumevinaConsult && window.LumevinaConsult.email() && window.LumevinaConsult.email() !== checkoutForm.elements.email.value.trim().toLowerCase() ? " Evelyn\u2019s yes is for " + window.LumevinaConsult.email() + ": use that email here." : " Tap \u201cNeeds a quick consult\u201d on it in the shop and Evelyn unlocks it for this email, usually within a day.")
        : j.reason === "slow_down" ? "That's a lot of tries in a row. Give it a few minutes and try again."
        : j.reason === "email" ? "Check your email address."
        : j.reason === "gift_email" ? "Check the recipient's email address."
        : j.reason === "payment_unavailable" ? "Payments aren't available right now. Please try again in a few minutes."
        /* anything else broke on our side (Dec 9 2026): not their connection, and Evelyn has been alerted */
        : "Something went wrong on my end, not your connection, and I've been alerted. Message me in the chat and I'll help you finish your order.";
    }, function () {
      payBtn.disabled = false;
      checkoutStatus.textContent = "Couldn't reach the payment page. Check your connection and try again.";
    });
  };

  /* the "running low?" email (functions/client-reminders): ?reorder=id,id puts
     those products back in the bag, the ones still on the shelf */
  var reorder = function () {
    var q = /[?&]reorder=([a-z0-9,-]+)/i.exec(location.search);
    if (!q) return;
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* old browser */ }
    var gated = [];
    var added = q[1].split(",").slice(0, 12).filter(function (id) {
      var r = window.LumevinaCart.add(id);
      if (!r.ok && r.reason === "consult") gated.push(id);
      return r.ok;
    });
    if (added.length) openDrawer();
    /* an active Evelyn hasn't cleared for this browser yet: ask her, from the same tap */
    var CS = window.LumevinaConsult, INV = window.LumevinaInventory;
    if (gated.length && CS && INV && INV.get(gated[0])) setTimeout(function () { CS.open(INV.get(gated[0])); }, added.length ? 900 : 200);
  };

  /* back from Stripe: ?order=done (paid) or ?order=cancelled */
  var returned = function () {
    var q = /[?&]order=(done|cancelled)/.exec(location.search);
    if (!q) return;
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) { /* old browser */ }
    if (q[1] === "cancelled") { if (Object.keys(cart).length) openDrawer(); return; }
    clearCart();
    modal.querySelector(".checkout-success .checkout-title").textContent = "Thank you!";
    modal.querySelector(".success-sub").textContent = "Your payment went through. The receipt is on its way to your email, and any gift certificates go out to their recipients.";
    modal.querySelector(".success-order").hidden = true;
    modal.querySelectorAll(".checkout-demo-note").forEach(function (n) { n.hidden = true; });
    formView.hidden = true;
    successView.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    modalOverlay.hidden = false;
    document.body.style.overflow = "hidden";
    modal.querySelector(".checkout-done").focus();
  };

  /* ── Submit → live checkout, or the demo's success ── */
  checkoutForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var problems = validateCheckout();
    if (problems.length) {
      checkoutStatus.textContent = "Please check: " + problems.join(", ") + ".";
      return;
    }
    if (LIVE) { liveCheckout(); return; }

    /* Processing runs through the shared engine — see the Stripe
       integration notes at the top of js/payments.js. */
    var payBtn = checkoutForm.querySelector(".checkout-pay");
    var total = orderTotal();
    payBtn.disabled = true;
    checkoutStatus.textContent = "Processing…";
    pay.process({ amount: total, description: "Lumevina Aesthetics Spa order" },
      function (err, result) {
        payBtn.disabled = false;
        if (err) {
          checkoutStatus.textContent = "Payment failed — please try again.";
          return;
        }
        checkoutStatus.textContent = "";
        orderIdEl.textContent = result.id;
        /* this browser's orders, so Ask Lumevina can say where one is (live: the orders table) */
        try {
          var mine = JSON.parse(localStorage.getItem("lumevina_orders")) || [];
          var dlv = cartHasRetail() ? delivery() : "none";
          var lines = Object.keys(cart).filter(function (id) { return id.indexOf("retail-") === 0; }).map(function (id) {
            var svc = id.indexOf("retail-svc-") === 0, f = svc ? "none" : dlv === "pickup" ? "pickup" : fulfillOf(id) === "drop" ? "drop" : "spa";
            return { id: id, name: cart[id].name, qty: cart[id].qty, price: cart[id].price, fulfill: f };
          });
          var kinds = lines.map(function (l) { return l.fulfill; }).filter(function (f, i, a) { return f !== "none" && a.indexOf(f) === i; });
          var addrNow = dlv === "ship" && window.LumevinaShip ? window.LumevinaShip.readAddress(modal, "co").address : null;
          mine.unshift({ id: result.id, at: new Date().toISOString(), email: checkoutForm.elements.email.value.trim().toLowerCase(),
            name: checkoutForm.elements.name.value.trim(), items: lines,
            gifts: Object.keys(cart).filter(isGiftId).length, delivery: dlv, total: total, shipping: shipping().fee,
            /* her Orders card (js/studio-orders.js): pickup, shipped from the spa, or drop shipped by the supplier */
            fulfillment: kinds.length > 1 ? "mixed" : kinds[0] || "none", status: "new", address: addrNow, history: [{ status: "new", at: new Date().toISOString() }] });
          /* signed in and asked to: this address is saved to their profile for next time */
          var saveBox = modal.querySelector("#co-save-addr");
          if (addrNow && saveBox && saveBox.checked && window.LumevinaShip && window.LumevinaShip.saveAddress) window.LumevinaShip.saveAddress(checkoutForm.elements.email.value.trim(), addrNow);
          localStorage.setItem("lumevina_orders", JSON.stringify(mine.slice(0, 30)));
        } catch (e) { /* private mode */ }

        /* Glow Rewards: 1 ✦ per $1 of full-price skincare (no points with a
           reward, none on gift certificates); a reward used here is spent */
        var rw = window.LumevinaRewards;
        var earnedEl = modal.querySelector(".rw-earned-cart");
        var holNow = holidayPct();   /* read before the bag is emptied */
        var used = holNow ? "holiday" : shopReward() && (shopRewardOff() > 0 || memberOff() > 0) ? shopReward().id : null;
        if (rw && used === "welcome") rw.welcome.use();
        if (rw && used === "birthday") rw.birthday.claim();
        if (rw && earnedEl) {
          var q = rw.award(Math.max(0, skincareSubtotal() - memberOff()), { fullPrice: !used }, "Lumevina Aesthetics Spa order");
          earnedEl.textContent = q.points
            ? "✦ +" + q.points + " Glow Points earned · balance " + rw.points() + " ✦"
            : used ? "✦ Your " + (used === "holiday" ? "holiday sale discount" : used === "welcome" ? "welcome reward" : used === "member" ? "member discount" : "birthday treat") + " was used on this order, so it earns no points."
            : "✦ Glow Points balance " + rw.points() + " ✦";
          earnedEl.hidden = false;
        }
        shopChoice = null;

        /* what this order was, read before the shelf count changes under it */
        paying = true;
        var hadRetail = cartHasRetail(), wasPickup = hadRetail && delivery() === "pickup",
          allDrop = hadRetail && retailIds().every(function (id) { return fulfillOf(id) === "drop"; });
        /* retail sold online → drop the shelf count + log the sale (live: the
           Stripe webhook does this server-side; same single source of truth) */
        if (window.LumevinaInventory) {
          var salesLog = [];
          try { salesLog = JSON.parse(localStorage.getItem("lumevina_retail_sales")) || []; }
          catch (e) { salesLog = []; }
          /* log what was actually paid (after any member discount) and the
             unit cost, so the books show real revenue and product cost */
          var LMr = window.LumevinaMembership;
          var rate = used === "member" && LMr ? LMr.retailRate(memberEmail()) : 0;
          Object.keys(cart).forEach(function (id) {
            if (id.indexOf("retail-") !== 0) return;
            var item = cart[id];
            var pid = id.replace("retail-", "");
            var stock = window.LumevinaInventory.get(pid);
            /* only what leaves her shelf comes off the count; the supplier ships the rest */
            if (fulfillOf(id) !== "drop") window.LumevinaInventory.decrement(pid, item.qty);
            salesLog.push({ id: pid, name: item.name, price: item.price, qty: item.qty,
              paid: holNow && isSkinId(id) ? holidayUnit(item, holNow) : Math.round(item.price * (1 - rate) * 100) / 100,
              cost: stock ? Number(stock.cost || 0) : 0,
              at: new Date().toISOString(), channel: "online", type: "sale" });
          });
          /* shipping: what the client paid (often nothing) and what postage
             costs us. The order goes on the dashboard's Shipping list
             (js/shipping.js), and its estimate is replaced by the real label
             price once it's marked shipped. */
          var shipNow = shipping();
          if (cartHasRetail() && delivery() === "ship") {
            var shipLabel = shipNow.why === "member" ? "Shipping · member, free" :
              shipNow.why === "over" ? "Shipping · free over $" + FREE_OVER : "Shipping";
            var SH = window.LumevinaShip;
            /* her packing list gets only what ships from the spa; the supplier sends the drop-shipped items */
            var fromSpa = Object.keys(cart).filter(function (id) { return id.indexOf("retail-") === 0 && fulfillOf(id) !== "drop"; });
            if (SH && fromSpa.length) {
              var shipRec = SH.add({ source: "shop", order: result.id, name: checkoutForm.elements.name.value.trim(),
                email: checkoutForm.elements.email.value.trim(), address: SH.readAddress(modal, "co").address,
                charged: shipNow.fee,
                items: fromSpa.map(function (id) { return { id: id, name: cart[id].name, qty: cart[id].qty }; }) });
              salesLog.push(SH.bookEntry(shipRec, shipNow.fee, shipLabel));
            } else {
              salesLog.push({ id: "shipping", name: shipLabel, price: shipNow.fee, qty: 1, paid: shipNow.fee,
                cost: SHIP_COST, at: new Date().toISOString(), channel: "online", type: "shipping", order: result.id });
            }
          }
          try { localStorage.setItem("lumevina_retail_sales", JSON.stringify(salesLog)); }
          catch (e) { /* private mode */ }
        }

        var subEl = modal.querySelector(".success-sub");
        if (subEl) subEl.textContent = cartHasGift()
          ? "Your gift of glow is on its way ✨"
          : wasPickup ? "Your order will be waiting for you at Lumevina Aesthetics Spa. We'll email you when it's ready for pickup ✨"
          : allDrop ? "It ships straight to your door from the supplier. We'll email you the tracking number as soon as it's on its way ✨"
          : hadRetail ? "I pack it within 1–2 business days. We'll email you the tracking number as soon as it ships ✨"
          : "Your order is on its way ✨";

        issueGiftCards();

        formView.hidden = true;
        successView.hidden = false;
        /* React Bits effects (js/react-bits.js): a burst of sparks, and the points count in */
        if (window.LumevinaFX) {
          window.LumevinaFX.burst(successView.querySelector(".success-glyph"));
          if (rw && earnedEl) window.LumevinaFX.countUp(earnedEl);
        }
        checkoutForm.reset();
        deliveryPicked = false;
        giftRecipientFields.hidden = false;
        shipAddress.hidden = false;
        clearCart();
        paying = false;
        modal.querySelector(".checkout-done").focus();
      });
  });

  /* ── Boot ── */
  load();
  takeCarried();
  if (cameWith) save();
  render();
  if (cameWith && !IN_APP) {
    noticeEl.textContent = "Your cart came with you. Check out below.";
    noticeEl.hidden = false;
    setTimeout(openDrawer, 400);
  }
  if (LIVE) returned();
  reorder();
})();
