/* Lumevina — the shop
 *
 * The front of the website: Evelyn's professional skincare, from her
 * product guide (js/catalog.js) with the shelf's live stock
 * (js/inventory.js).
 *
 *   Hero shelf   what's on the shelf right now, one tap to add
 *   The shop     search, brand and category, "in stock now", and every
 *                product's price and availability at a glance
 *
 * Clients never see a count or "out of stock" (Evelyn, Nov 30 2026). A product
 * is "In stock" when it's on her shelf (pickup or shipping), "Ships to you"
 * when the shelf is empty but its supplier drop ships it (js/inventory.js →
 * avail), and only a product with neither gets "Request this product", which
 * fills in the Contact form so Evelyn can order it in.
 *
 * Product cards are labels, not photos, until Evelyn's photos arrive:
 * the brand, the name, and a strength like "11%" set large, which is how
 * clients tell the mandelic serums apart.
 */
(function () {
  "use strict";

  var INV = window.LumevinaInventory;
  if (!INV) return;

  var BRAND_KEY = { "Face Reality": "fr", "GlyMed Plus": "gm", "Mixi Skincare": "mx", "Circadia": "ci", "Factor Five": "ff", "KRX": "krx", "Dermathod": "dm", "SIV": "siv" };
  var STATUS_ORDER = { "in": 0, "drop": 1, "out": 2 };
  /* what a client sees: on the shelf, shipped by the supplier, or not available online */
  var cs = function (p) { var a = INV.avail ? INV.avail(p) : (INV.status(p) === "in" || INV.status(p) === "low" ? "shelf" : "none"); return a === "shelf" ? "in" : a === "drop" ? "drop" : "out"; };

  var money = function (n) { return "$" + (Math.round(n * 100) % 100 ? Number(n).toFixed(2) : String(Math.round(n))); };
  var el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  var stockText = function (p) {
    var s = cs(p);
    return s === "in" ? "In stock" : s === "drop" ? "Ships to you" : "Ask me";
  };

  /* "11% Mandelic Serum" → { big: "11%", rest: "Mandelic Serum" } */
  var strength = function (name) {
    var m = /^(\d+(?:\.\d+)?%)\s+(.+)$/.exec(name);
    return m ? { big: m[1], rest: m[2] } : null;
  };

  /* Questions about a product go to the chat (js/ask.js), which answers or passes them to Evelyn.
     send = true asks it right away; false opens the chat with the start of a question in the box
     for the client to finish. Without the chat on the page, the Contact section is the way in. */
  var toChat = function (text, send) {
    var A = window.LumevinaAsk;
    if (A) { if (send || !A.draft) A.ask(text); else A.draft(text); return; }
    var c = document.getElementById("contact");
    if (c) c.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    else location.hash = "#contact";
  };
  /* a sold-out product: ask Evelyn to order it in */
  /* a sold-out product's "Request this product": the request form with it filled in (js/product-request.js), so it
     counts in her Product requests tally; the chat only if that form isn't on the page */
  var request = function (p) {
    var PR = window.LumevinaProductRequest;
    if (PR) return PR.open({ product: p.name, brand: p.brand || "", source: p.price ? "sold_out" : "search" });
    toChat(p.price
      ? "Can you ask Evelyn to order in the " + p.name + " (" + p.brand + ", " + money(p.price) + ")? Please let me know when it's in."
      : "Can you ask Evelyn if she carries " + p.name + "?", true);
  };

  var buyButton = function (p, compact) {
    var s = cs(p);
    var CS = window.LumevinaConsult;
    /* an active Evelyn checks first: "Needs a quick consult" until she approves this client's email */
    if (p.consult && CS && !CS.approved(p.id) && s !== "out") {
      var w = CS.waiting(p.id);
      var g = el("button", "btn btn-ghost sh-consult" + (w ? " is-waiting" : ""));
      g.type = "button";
      g.textContent = w ? "I’m reviewing" : compact ? "Consult first" : "Needs a quick consult";
      g.setAttribute("aria-label", (w ? "I’m reviewing " : "Ask me about ") + p.name);
      g.addEventListener("click", function () { CS.open(p); });
      return g;
    }
    var b = el("button", "btn " + (s !== "out" ? "btn-solid add-to-cart" : "btn-ghost sh-request"));
    b.type = "button";
    if (s !== "out") {
      b.textContent = compact ? "Add" : "Add to cart";
      b.dataset.id = "retail-" + p.id;
      b.dataset.name = p.brand + " " + p.name;
      b.dataset.price = String(p.price);
      b.setAttribute("aria-label", "Add " + p.name + " to cart, " + money(p.price));
    } else {
      b.textContent = "Request this product";
      b.setAttribute("aria-label", "Request " + p.name);
      b.addEventListener("click", function () { request(p); });
    }
    return b;
  };

  /* the product's picture: its photo, or its label until a photo arrives */
  var picture = function (p, cls) {
    var box = el("span", cls + (p.photo ? " has-photo" : ""));
    if (p.photo) {
      var img = el("img");
      img.src = p.photo; img.alt = ""; img.loading = "lazy"; img.decoding = "async";
      img.width = 1000; img.height = 1000;
      box.appendChild(img);
    }
    box.appendChild(el("span", "sh-brand", p.brand));
    var st = strength(p.name);
    if (st) box.appendChild(el("span", "sh-big", st.big));
    box.appendChild(el("span", "sh-label-name", st ? st.rest : p.name));
    return box;
  };

  /* may be HSA/FSA eligible (catalog.js, hsa): a small outline pill. "May be" everywhere; the plan decides. */
  var HSA_LINE = "May be eligible for HSA/FSA reimbursement. Your plan decides; keep your receipt.";
  var hsaBadge = function () {
    var b = el("span", "hsa-badge", "HSA/FSA eligible*");
    b.title = HSA_LINE;
    return b;
  };

  /* one product. Tapping its picture opens the detail view. */
  var card = function (p, compact) {
    var s = cs(p);
    var c = el("article", "sh-card sh-" + (BRAND_KEY[p.brand] || "x") + (s === "out" ? " is-out" : "") +
      (compact ? " sh-card--compact" : "") + (p.photo ? " sh-card--photo" : ""));
    var open = el("button", "sh-open");
    open.type = "button";
    open.setAttribute("aria-label", "See " + p.name + " details");
    open.appendChild(picture(p, "sh-label"));
    open.addEventListener("click", function () { showDetail(p, open); });
    c.appendChild(open);

    var body = el("div", "sh-body");
    body.appendChild(el(compact ? "h3" : "h4", "sh-name", p.name));
    body.appendChild(el("p", "sh-meta", p.size ? p.size : p.brand + " · " + p.cat));
    if (p.hsa) body.appendChild(hsaBadge());
    var foot = el("div", "sh-foot");
    foot.appendChild(el("span", "sh-price", money(p.price)));
    foot.appendChild(el("span", "sh-stock is-" + s, stockText(p)));
    body.appendChild(foot);
    body.appendChild(buyButton(p, compact));
    c.appendChild(body);
    return c;
  };

  /* ── the detail view: a sheet from the bottom on phones, a panel on desktop ── */
  var sheet = null, lastOpener = null;
  var buildSheet = function () {
    sheet = el("dialog", "pd");
    sheet.setAttribute("aria-labelledby", "pd-name");
    sheet.innerHTML =
      '<div class="pd-inner">' +
        '<button class="pd-close" type="button" aria-label="Close">&times;</button>' +
        '<div class="pd-pic"></div>' +
        '<div class="pd-info">' +
          '<p class="pd-brand"></p>' +
          '<h2 class="pd-name" id="pd-name"></h2>' +
          '<p class="pd-size"></p>' +
          '<p class="pd-hsa" hidden><span class="hsa-badge">HSA/FSA eligible*</span> <span class="pd-hsa-t"></span></p>' +
          '<p class="pd-about"></p>' +
          '<div class="pd-facts"></div>' +
          '<div class="pd-buy"><span class="pd-price"></span><span class="pd-stock"></span></div>' +
          '<div class="pd-action"></div>' +
          '<div class="pd-more"></div>' +
          '<ul class="pd-notes" role="list">' +
            '<li class="pd-consult" hidden>I check this one with you first: a two-minute note about your skin, and I unlock it for you, usually within a day.</li>' +
            '<li class="pd-lesson" hidden>From Skin School: <a class="inline-link pd-lesson-link" href="skin-school/"></a></li>' +
            '<li>Not sure it suits your skin? <button class="linklike pd-ask" type="button">Ask me</button></li>' +
            '<li class="pd-page" hidden><a class="inline-link pd-page-link" href="">See the full product page</a></li>' +
            '<li><button class="linklike pd-share" type="button">Share this product</button></li>' +
          '</ul>' +
        '</div>' +
      '</div>';
    document.body.appendChild(sheet);
    sheet.querySelector(".pd-close").addEventListener("click", function () { sheet.close(); });
    /* a tap on the dimmed backdrop closes it */
    sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.close(); });
    sheet.addEventListener("close", function () {
      document.documentElement.classList.remove("pd-open");
      productInAddress(null);
      /* back to the product it came from, unless something else took focus (the cart, opened by Add to cart) */
      var a = document.activeElement;
      if (lastOpener && document.contains(lastOpener) && (!a || a === document.body || sheet.contains(a))) lastOpener.focus();
    });
    /* adding to the cart opens the cart: the sheet steps aside */
    sheet.addEventListener("click", function (e) {
      if (e.target.closest && e.target.closest(".add-to-cart")) sheet.close();
    }, true);
  };
  /* When to use it (AM / PM) and who it's for: only what Evelyn
     answered in her Playbook (js/product-details.js), plus a label's ingredient
     list when one is in the catalog. Nothing shows for a product she hasn't done. */
  var SUN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>';
  var MOON = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
  var paintDetails = function (p) {
    var D = (window.LUMEVINA_PRODUCT_DETAILS || {})[p.id] || {};
    var facts = sheet.querySelector(".pd-facts"), more = sheet.querySelector(".pd-more");
    facts.textContent = ""; more.textContent = "";
    var block = function (parent, title) {
      var b = el("div", "pd-block"); b.appendChild(el("p", "pd-block-k", title)); parent.appendChild(b); return b;
    };
    if (D.when) {
      var b = block(facts, "When to use it");
      var am = /morning|\bam\b/i.test(D.when), pm = /night|evening|bedtime|\bpm\b/i.test(D.when);
      if (am || pm) {
        var row = el("div", "pd-ampm");
        [[am, SUN, "AM"], [pm, MOON, "PM"]].forEach(function (x) {
          if (!x[0]) return;
          var i = el("span", "pd-ap"); i.innerHTML = x[1]; i.appendChild(el("span", "", x[2])); row.appendChild(i);
        });
        b.appendChild(row);
      }
      b.appendChild(el("p", "pd-block-t", D.when));
    }
    if (D.skin || D.note || D.who) {
      var w = block(facts, "Skin types + concerns");
      if (D.skin && D.skin.length) {
        var chips = el("div", "pd-skin");
        D.skin.forEach(function (t) { chips.appendChild(el("span", "pd-skin-chip", t)); });
        w.appendChild(chips);
      }
      if (D.note) {
        /* her notes start "Pro Tip:" — the label in bold, the tip in her words */
        var nt = el("p", "pd-block-t pd-note"), m = /^(pro tip(?:\s*\u{1F90D})?):?\s*/iu.exec(D.note);
        if (m) { nt.appendChild(el("strong", "", /\u{1F90D}/u.test(m[1]) ? "Pro tip \u{1F90D} " : "Pro tip: ")); nt.appendChild(document.createTextNode(D.note.slice(m[0].length))); }
        else nt.textContent = D.note;
        w.appendChild(nt);
      }
      if (D.who) w.appendChild(el("p", "pd-block-t", D.who));
    }
    /* the description: a paragraph and its points, open to start with (like a shop's product page) */
    if (D.desc) {
      var dd = el("details", "pd-acc pd-desc"); dd.open = true;
      dd.appendChild(el("summary", "", "Description"));
      if (D.lead) dd.appendChild(el("p", "pd-block-t pd-lead", D.lead));
      dd.appendChild(el("p", "pd-block-t", D.desc));
      if (D.points && D.points.length) {
        var ul = el("ul", "pd-points");
        D.points.forEach(function (t) { ul.appendChild(el("li", "", t)); });
        dd.appendChild(ul);
      }
      if (D.disclaimer) dd.appendChild(el("p", "pd-block-t pd-disclaimer", D.disclaimer));
      facts.appendChild(dd);
    }
    var aboutEl = sheet.querySelector(".pd-about");
    if (aboutEl && D.desc) aboutEl.hidden = true;
    [["Ingredients", p.ingredients]].forEach(function (x) {
      if (!x[1]) return;
      var d = el("details", "pd-acc"); d.appendChild(el("summary", "", x[0])); d.appendChild(el("p", "pd-block-t", x[1])); more.appendChild(d);
    });
  };

  /* while a product is open, the address bar holds its link (?product=<id>, which opens it on arrival), so copying
     the address shares the product; closing puts the address back. Other parts of the address stay as they are. */
  var productInAddress = function (id) {
    try {
      var u = new URL(location.href);
      if (id) u.searchParams.set("product", id); else u.searchParams.delete("product");
      if (u.href !== location.href) history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    } catch (e) { /* an old browser: the address stays */ }
  };
  /* the product's own link: its page (shop/<product>/), or the home page opening it */
  var productLink = function (p) {
    var PP = window.LUMEVINA_PRODUCT_PAGES, path = PP && PP[p.id];
    return location.origin + "/" + (path ? path : "?product=" + encodeURIComponent(p.id));
  };
  /* Share: the phone's own share menu (Instagram, Messages, Copy), or the link copied */
  var share = function (btn, p) {
    var url = productLink(p), title = p.brand + " " + p.name;
    var say = function (t) { var o = btn.getAttribute("data-label") || btn.textContent; btn.setAttribute("data-label", o); btn.textContent = t; setTimeout(function () { btn.textContent = o; }, 2400); };
    var ask = function () { try { window.prompt("Copy this link:", url); } catch (e) { say(url); } };
    var copy = function () {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(function () { say("Link copied"); }, ask);
      else ask();
    };
    if (navigator.share) navigator.share({ title: title, url: url }).catch(function (e) { if (!e || e.name !== "AbortError") copy(); });
    else copy();
  };

  var showDetail = function (p, opener) {
    if (!sheet) buildSheet();
    lastOpener = opener || null;
    var s = cs(p);
    var pic = sheet.querySelector(".pd-pic");
    pic.textContent = "";
    var big = picture(p, "sh-label pd-label sh-" + (BRAND_KEY[p.brand] || "x"));
    var bigImg = big.querySelector("img");
    if (bigImg) { bigImg.loading = "eager"; bigImg.alt = p.name + " by " + p.brand; }
    pic.appendChild(big);
    /* more than one photo of the product: small pictures along the bottom, tap one to see it large */
    var more = p.photo && p.photos && p.photos.length ? [p.photo].concat(p.photos) : null;
    if (more && bigImg) {
      var strip = el("span", "pd-thumbs"), cur = 0;
      var show = function (i) {
        cur = (i + more.length) % more.length;
        bigImg.src = more[cur]; big.classList.toggle("pd-alt", cur > 0);   /* the brand tag would sit on the text of an infographic */
        [].forEach.call(strip.children, function (x, k) { x.setAttribute("aria-pressed", String(k === cur)); });
      };
      more.forEach(function (src, i) {
        var tb = el("button", "pd-thumb"); tb.type = "button";
        tb.setAttribute("aria-label", "Photo " + (i + 1) + " of " + more.length); tb.setAttribute("aria-pressed", String(i === 0));
        var ti = el("img"); ti.src = src; ti.alt = ""; ti.width = 56; ti.height = 56; tb.appendChild(ti);
        tb.addEventListener("click", function () { show(i); });
        strip.appendChild(tb);
      });
      /* swipe the big photo left or right (a mostly sideways drag), or use the arrow keys */
      big.classList.add("pd-swipe");
      var x0 = null, y0 = 0;
      big.addEventListener("pointerdown", function (e) { x0 = e.clientX; y0 = e.clientY; });
      big.addEventListener("pointercancel", function () { x0 = null; });
      big.addEventListener("pointerup", function (e) {
        if (x0 === null) return;
        var dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) show(cur + (dx < 0 ? 1 : -1));
      });
      big.tabIndex = 0;
      big.setAttribute("aria-label", "Product photos, " + more.length + " (swipe or use the arrow keys)");
      big.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight") { show(cur + 1); e.preventDefault(); }
        if (e.key === "ArrowLeft") { show(cur - 1); e.preventDefault(); }
      });
      pic.appendChild(strip);
    }
    sheet.querySelector(".pd-brand").textContent = p.brand + " · " + p.cat;
    sheet.querySelector(".pd-name").textContent = p.name;
    var size = sheet.querySelector(".pd-size");
    size.textContent = p.size || "";
    size.hidden = !p.size;
    var about = sheet.querySelector(".pd-about");
    about.textContent = p.about || "";
    about.hidden = !p.about;
    paintDetails(p);
    sheet.querySelector(".pd-price").textContent = money(p.price);
    var hsa = sheet.querySelector(".pd-hsa");
    hsa.hidden = !p.hsa;
    sheet.querySelector(".pd-hsa-t").textContent = p.hsa ? HSA_LINE : "";
    var st = sheet.querySelector(".pd-stock");
    st.textContent = stockText(p);
    st.className = "pd-stock sh-stock is-" + s;
    /* how it gets to them: both ways when it's on her shelf, shipping only when the supplier sends it */
    var how = sheet.querySelector(".pd-how");
    if (!how) { how = el("p", "pd-how"); sheet.querySelector(".pd-buy").insertAdjacentElement("afterend", how); }
    how.textContent = s === "in" ? "Pick it up free at the studio in Woodland Hills, CA, or have it shipped. Shipping is calculated at checkout."
      : s === "drop" ? "Shipped directly by the brand. Shipping is calculated at checkout." : "";
    how.hidden = s === "out";
    var act = sheet.querySelector(".pd-action");
    act.textContent = "";
    var pc = sheet.querySelector(".pd-consult");
    if (pc) pc.hidden = !(p.consult && window.LumevinaConsult && !window.LumevinaConsult.approved(p.id));
    var b = buyButton(p, false);
    if (b.classList.contains("sh-request")) b.addEventListener("click", function () { sheet.close(); });
    act.appendChild(b);
    /* the lesson behind it (js/shop-lessons.js), only while Skin School is switched on */
    var pl = sheet.querySelector(".pd-lesson"), LS = window.LumevinaLessons, lesson = LS && LS.on() ? LS.for(p) : null;
    if (pl) { pl.hidden = !lesson; if (lesson) { var a = pl.querySelector(".pd-lesson-link"); a.textContent = lesson.title; a.href = lesson.href; } }
    /* its own page (shop/<product>/, js/product-pages.js), to read it all or share it */
    var pg = sheet.querySelector(".pd-page"), PP = window.LUMEVINA_PRODUCT_PAGES, ppath = PP && PP[p.id];
    if (pg) { pg.hidden = !ppath; if (ppath) pg.querySelector(".pd-page-link").href = ppath; }
    sheet.querySelector(".pd-share").onclick = function () { share(this, p); };
    productInAddress(p.id);
    sheet.querySelector(".pd-ask").onclick = function () {
      sheet.close();
      toChat("Is the " + p.name + " (" + p.brand + ") right for my skin? ", false);
    };
    document.documentElement.classList.add("pd-open");
    if (sheet.showModal) sheet.showModal(); else sheet.setAttribute("open", "");
    sheet.querySelector(".pd-close").focus();
  };

  /* the cart and checkout show each product's photo (js/cart.js) */
  window.LumevinaShop = {
    photo: function (cartId) { var p = INV.get(cartId); return p && p.photo ? p.photo : null; },
    show: function (id) { var p = INV.get(id); if (p) showDetail(p); }
  };

  /* the shelf: every live product that is a product (the online consult is a service: its card sits in the shelf, after the first group) */
  var shelf = function () { return INV.live().filter(function (p) { return p.kind !== "consult"; }); };

  var sorted = function (list) {
    var bi = function (b) { var i = INV.brands.indexOf(b); return i === -1 ? 99 : i; };
    return list.slice().sort(function (a, b) {
      return (STATUS_ORDER[cs(a)] - STATUS_ORDER[cs(b)]) ||
        (bi(a.brand) - bi(b.brand)) || a.name.localeCompare(b.name);
    });
  };

  /* ── hero: on the shelf now ── */
  var rail = document.querySelector(".hero-shelf-list");
  var paintRail = function () {
    if (!rail) return;
    rail.textContent = "";
    var now = sorted(shelf()).filter(function (p) { var s = cs(p); return s === "in"; }).slice(0, 8);
    now.forEach(function (p) { var li = el("li"); li.appendChild(card(p, true)); rail.appendChild(li); });
    var wrap = rail.closest(".hero-shelf");
    if (wrap) wrap.hidden = !now.length;
  };

  /* ── the shop, in sections like a routine: cleanse, tone, treat,
     moisturize, protect. Type buttons jump to a section; brand, search
     and "in stock now" narrow every section at once. ── */
  var grid = document.getElementById("retail-grid");
  var shop = document.getElementById("shop");
  var q = document.getElementById("sh-q");
  var brandsEl = shop && shop.querySelector(".sh-brands");
  var catsEl = shop && shop.querySelector(".sh-cats");
  var inStock = document.getElementById("sh-instock");
  var hsaOnly = document.getElementById("sh-hsa");
  var countEls = shop ? shop.querySelectorAll(".sh-count") : [];
  var state = { brand: "", q: "", inStock: false, hsa: false };
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var secId = function (c) { return "shop-" + c.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""); };

  var chip = function (label, value, key, count) {
    var b = el("button", "sh-chip");
    b.type = "button";
    b.dataset.key = key;
    b.dataset.value = value;
    b.appendChild(document.createTextNode(label));
    if (count != null) b.appendChild(el("span", "sh-chip-n", String(count)));
    return b;
  };

  /* brands: one segmented control; a black thumb slides to the one chosen */
  var thumb = null;
  var buildChips = function () {
    if (!brandsEl) return;
    var list = shelf();
    brandsEl.textContent = "";
    thumb = el("span", "sh-seg-thumb");
    thumb.setAttribute("aria-hidden", "true");
    brandsEl.appendChild(thumb);
    var tab = function (label, value, n) {
      var b = el("button", "sh-brand-tab");
      b.type = "button";
      b.dataset.key = "brand";
      b.dataset.value = value;
      b.appendChild(document.createTextNode(label));
      b.appendChild(el("span", "sh-brand-n", String(n)));
      return b;
    };
    brandsEl.appendChild(tab("All brands", "", list.length));
    INV.brands.forEach(function (b) {
      var n = list.filter(function (p) { return p.brand === b; }).length;
      if (n) brandsEl.appendChild(tab(b, b, n));
    });
  };
  var paintChips = function () {
    if (!brandsEl) return;
    var on = null;
    brandsEl.querySelectorAll(".sh-brand-tab").forEach(function (b) {
      var is = state.brand === b.dataset.value;
      b.setAttribute("aria-pressed", String(is));
      if (is) on = b;
    });
    slide(thumb, on, brandsEl);
  };
  /* move an indicator (the brand thumb, the type underline) under a button,
     and keep that button in view inside its row without moving the page */
  var slide = function (bar, on, row) {
    if (!bar || !on) return;
    bar.style.width = on.offsetWidth + "px";
    bar.style.transform = "translateX(" + on.offsetLeft + "px)";
    bar.classList.add("is-set");
    if (row.scrollWidth > row.clientWidth + 1) {
      var left = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
      row.scrollTo({ left: Math.max(0, left), behavior: calm.matches ? "auto" : "smooth" });
    }
  };

  /* ── types of product: text tabs with a sliding underline, in routine
     order (cleanse → protect, then the extras). The section on screen is
     underlined as the shop scrolls by. ── */
  var EXTRAS = ["Masks", "Supplements", "More"];
  var activeCat = null, bar = null;
  var paintCats = function (groups) {
    if (!catsEl) return;
    catsEl.textContent = "";
    bar = el("span", "sh-tabs-bar");
    bar.setAttribute("aria-hidden", "true");
    var sep = false;
    groups.forEach(function (g) {
      if (!sep && EXTRAS.indexOf(g.cat) !== -1 && catsEl.children.length) {
        var line = el("span", "sh-tabs-sep");
        line.setAttribute("aria-hidden", "true");
        catsEl.appendChild(line);
        sep = true;
      }
      var b = el("button", "sh-tab");
      b.type = "button";
      b.dataset.key = "jump";
      b.dataset.value = g.cat;
      b.setAttribute("aria-controls", secId(g.cat));
      b.appendChild(document.createTextNode(g.cat === "More" ? "More" : g.cat));
      var n = el("span", "sh-tab-n", String(g.items.length));
      n.setAttribute("aria-label", g.items.length + (g.items.length === 1 ? " product" : " products"));
      b.appendChild(n);
      catsEl.appendChild(b);
    });
    catsEl.appendChild(bar);
    if (!groups.some(function (g) { return g.cat === activeCat; })) activeCat = groups.length ? groups[0].cat : null;
    paintActive(false);
    watchSections();
  };
  /* the open tab follows the section on screen */
  var paintActive = function (scrollBar) {
    if (!catsEl) return;
    var on = null;
    catsEl.querySelectorAll(".sh-tab").forEach(function (b) {
      var is = b.dataset.value === activeCat;
      b.classList.toggle("is-active", is);
      b.setAttribute("aria-current", is ? "true" : "false");
      if (is) on = b;
    });
    if (scrollBar === false) { if (bar && on) { bar.style.width = on.offsetWidth + "px"; bar.style.transform = "translateX(" + on.offsetLeft + "px)"; bar.classList.add("is-set"); } }
    else slide(bar, on, catsEl);
  };
  var spy = null, jumping = 0;
  var watchSections = function () {
    if (!window.IntersectionObserver || !grid) return;
    if (spy) spy.disconnect();
    spy = new IntersectionObserver(function (entries) {
      if (Date.now() < jumping) return;
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var cat = en.target.getAttribute("data-cat");
        if (cat && cat !== activeCat) { activeCat = cat; paintActive(); }
      });
    }, { rootMargin: "-35% 0px -60% 0px" });
    grid.querySelectorAll(".sh-sec").forEach(function (sec) { spy.observe(sec); });
  };

  /* ── search in everyday words: "sunscreen" finds the SPFs, "pimple" the
     acne care, "wrinkles" the retinoids and peptides. Each group pairs the
     words clients type with words on her products (name, type, label). ── */
  var WORDS = [
    { say: ["sunscreen", "sun screen", "sunblock", "sun block", "sun", "spf", "uv", "uva", "uvb", "sunburn", "sun protection"], find: ["spf", "sunscreen", "sun care"], cat: "Sun care" },
    { say: ["cleanser", "cleanse", "cleansing", "face wash", "facewash", "wash", "soap", "makeup remover", "remover"], find: ["cleanser", "wash", "cleansing"], cat: "Cleansers" },
    { say: ["moisturizer", "moisturiser", "moisturize", "moisturizing", "lotion", "cream", "hydrate", "hydrating", "hydration", "dry", "dryness", "dehydrated"], find: ["moistur", "cream", "hydra", "balm"], cat: "Moisturizers" },
    { say: ["toner", "tonic", "mist", "spray", "essence"], find: ["toner", "mist", "essence"], cat: "Toners & mists" },
    { say: ["serum", "ampoule", "booster"], find: ["serum", "essence"], cat: "Serums" },
    { say: ["acne", "pimple", "breakout", "zit", "blemish", "whitehead", "blackhead", "clogged", "spot treatment", "clear skin"], find: ["acne", "breakout", "spot", "sulfur", "benzoyl", "mandelic", "patch", "clear"], cat: "Acne & spot care" },
    { say: ["patch", "pimple patch", "sticker", "hydrocolloid"], find: ["patch"] },
    { say: ["eye", "under eye", "undereye", "dark circles", "puffy", "puffiness", "eye bags", "crows feet"], find: ["eye"], cat: "Eye care" },
    { say: ["anti aging", "anti-aging", "antiaging", "aging", "wrinkle", "fine lines", "lines", "firm", "firming", "lift", "lifting", "sagging", "collagen", "mature"], find: ["retin", "peptide", "firming", "nad", "renews", "stem cells"] },
    { say: ["retinol", "retinal", "retinoid", "retin a", "vitamin a"], find: ["retin"] },
    { say: ["dark spots", "dark spot", "hyperpigmentation", "pigmentation", "discoloration", "brighten", "brightening", "glow", "dull", "uneven", "even tone"], find: ["bright", "discoloration", "glowtone", "vitamin c", "mandelic"] },
    { say: ["exfoliate", "exfoliant", "exfoliating", "exfoliation", "peel", "aha", "acid", "scrub", "texture", "resurface"], find: ["mandelic", "glycolic", "exfoliat", "acid"] },
    { say: ["vitamin c", "vit c", "vitc", "ascorbic"], find: ["vitamin c"] },
    { say: ["sensitive", "redness", "red", "calm", "calming", "soothe", "soothing", "irritated", "irritation", "barrier", "gentle"], find: ["calm", "sooth", "barrier", "recovery", "gentle"] },
    { say: ["oily", "oil control", "shine", "shiny", "matte", "mattifying", "greasy"], find: ["balances oil", "matte"] },
    { say: ["mask", "masque", "sheet mask"], find: ["mask"], cat: "Masks" },
    { say: ["supplement", "vitamin", "vitamins", "pill", "pills", "omega", "softgel", "capsule"], find: ["supplement", "softgel", "omega"], cat: "Supplements" },
    { say: ["travel", "travel size", "mini", "small", "trial"], find: ["travel"] },
    { say: ["body", "back", "chest", "bacne"], find: ["body"] }
  ];
  var norm = function (t) { return String(t || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9%+.\s-]/g, " ").replace(/\s+/g, " ").trim(); };
  var hayOf = function (p) {
    if (p._hay) return p._hay;
    /* "Acne-safe" on a label isn't an acne product; the 2 fl oz sizes are the travel sizes */
    var about = (p.about || "").replace(/acne-safe/gi, "");
    return (p._hay = norm(p.name + " " + (p.inv || "") + " " + p.brand + " " + p.cat + " " + about + " " + (p.size || "") +
      (/travel|\(2 fl oz\)/i.test(p.name) ? " travel" : "")));
  };
  /* the query as terms: known phrases kept whole ("dark spots"), then words */
  var PHRASES = [];
  WORDS.forEach(function (g) { g.say.forEach(function (w) { if (w.indexOf(" ") !== -1) PHRASES.push(w); }); });
  PHRASES.sort(function (a, b) { return b.length - a.length; });
  var termsOf = function (raw) {
    var t = " " + norm(raw) + " ", out = [];
    PHRASES.forEach(function (ph) {
      if (t.indexOf(" " + ph + " ") !== -1) { out.push(ph); t = t.replace(" " + ph + " ", " "); }
    });
    return out.concat(t.trim() ? t.trim().split(" ") : []);
  };
  /* what a term can match: itself, plus the product words of any group it
     belongs to, also while it's still being typed ("sunsc") or plural */
  var cats = function (term) { return groupsOf(term).map(function (g) { return g.cat; }).filter(Boolean); };
  var groupsOf = function (term) {
    /* the word as typed, and its singular: "wrinkles" → "wrinkle", "patches" → "patch" */
    var forms = [term];
    if (term.length > 3 && term.indexOf(" ") === -1) {
      if (/s$/.test(term)) forms.push(term.slice(0, -1));
      if (/es$/.test(term)) forms.push(term.slice(0, -2));
    }
    return WORDS.filter(function (g) {
      return g.say.some(function (w) {
        if (forms.indexOf(w) !== -1) return true;
        /* still typing: "sunsc" → "sunscreen" */
        if (term.length >= 3 && w.indexOf(term) === 0) return true;
        /* a longer form of one word: "moisturizers", "exfoliating" */
        return term.indexOf(" ") === -1 && w.indexOf(" ") === -1 && w.length >= 4 &&
          forms.some(function (f) { return f.indexOf(w) === 0 && f.length - w.length <= 3; });
      });
    });
  };
  var alts = function (term) {
    var out = [term];
    groupsOf(term).forEach(function (g) { out = out.concat(g.find); });
    if (/s$/.test(term) && term.length > 3) out.push(term.slice(0, -1));
    return out;
  };
  /* how well a product answers the search: 0 = not at all. Every term has to
     match something; a match in the name counts most. */
  var score = function (p, query) {
    var terms = termsOf(query);
    if (!terms.length) return 1;
    var hay = hayOf(p), name = norm(p.name), total = 0;
    for (var i = 0; i < terms.length; i++) {
      var a = alts(terms[i]), best = 0;
      /* the type of product the word means ("sunscreen" → Sun care) comes first */
      if (cats(terms[i]).indexOf(p.cat) !== -1) best = 5;
      for (var j = 0; j < a.length; j++) {
        if (name.indexOf(a[j]) !== -1) best = Math.max(best, j === 0 ? 4 : 3);
        else if (hay.indexOf(a[j]) !== -1) best = Math.max(best, j === 0 ? 2 : 1);
      }
      if (!best) return 0;
      total += best;
    }
    return total;
  };

  var matches = function (p) {
    if (state.brand && p.brand !== state.brand) return false;
    if (state.inStock && cs(p) !== "in") return false;
    if (state.hsa && !p.hsa) return false;
    if (state.q) return score(p, state.q) > 0;
    return true;
  };

  var consult = document.getElementById("sh-consult");   /* the skin consultation card: paintGrid moves it into the shelf */
  var paintGrid = function () {
    if (!grid) return;
    var list = sorted(shelf().filter(matches));
    var groups = INV.categories.map(function (c) {
      return { cat: c, items: list.filter(function (p) { return p.cat === c; }) };
    }).filter(function (g) { return g.items.length; });
    grid.textContent = "";
    groups.forEach(function (g, gi) {
      var sec = el("section", "sh-sec");
      sec.id = secId(g.cat);
      sec.setAttribute("data-cat", g.cat);
      sec.setAttribute("aria-labelledby", sec.id + "-h");
      var head = el("div", "sh-sec-head");
      var h = el("h3", "sh-sec-title", g.cat === "More" ? "More from the shelf" : g.cat);
      h.id = sec.id + "-h";
      head.appendChild(h);
      var inHere = g.items.filter(function (p) { var s = cs(p); return s === "in"; }).length;
      head.appendChild(el("span", "sh-sec-n", g.items.length + (g.items.length === 1 ? " product" : " products") +
        (inHere ? " · " + inHere + " in stock" : "")));
      sec.appendChild(head);
      var row = el("ul", "sh-row");
      row.setAttribute("role", "list");
      g.items.forEach(function (p) { var li = el("li"); li.appendChild(card(p)); row.appendChild(li); });
      sec.appendChild(row);
      grid.appendChild(sec);
      /* the skin consultation card comes after the first group, so the products are what you meet first */
      if (gi === 0 && consult) grid.appendChild(consult);
    });
    if (!list.length) {
      /* nothing matched: the same line as under the search, with what they typed already in the form */
      var none = el("p", "sh-none");
      none.appendChild(document.createTextNode("Nothing matches that yet. Can\u2019t find a product I recommended? "));
      var ask = el("button", "linklike");
      ask.type = "button";
      ask.appendChild(el("strong", null, "Request a product"));
      ask.addEventListener("click", function () {
        request({ name: state.q || "", brand: "", price: 0 });
      });
      none.appendChild(ask);
      grid.appendChild(none);
    }
    if (consult && consult.parentNode !== grid) grid.appendChild(consult);   /* nothing matched: it still has a home */
    paintCats(groups);
    var inNow = list.filter(function (p) { var s = cs(p); return s === "in"; }).length;
    var line = list.length + (list.length === 1 ? " product" : " products") + " · " + inNow + " on the shelf now";
    for (var ci = 0; ci < countEls.length; ci++) countEls[ci].textContent = line;
  };

  var jump = function (cat) {
    var target = document.getElementById(secId(cat));
    if (!target) return;
    activeCat = cat;
    jumping = Date.now() + 900;
    paintActive();
    target.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "start" });
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  };

  if (shop) {
    shop.addEventListener("click", function (e) {
      var b = e.target.closest(".sh-brand-tab, .sh-tab");
      if (!b || !shop.contains(b)) return;
      if (b.dataset.key === "jump") { jump(b.dataset.value); return; }
      if (b.dataset.key !== "brand") return;
      state.brand = b.dataset.value;
      paintChips();
      paintGrid();
    });
  }
  if (q) {
    var t = null;
    /* ── suggestions that pop up under the search bar as you type: the
       closest products (photo, name, price), tap one to open it; Enter
       shows them all in the shop below ── */
    var box = q.closest(".sh-search");
    var pop = el("div", "sh-suggest");
    pop.id = "sh-suggest";
    pop.setAttribute("role", "listbox");
    pop.setAttribute("aria-label", "Suggestions");
    pop.hidden = true;
    box.appendChild(pop);
    q.setAttribute("role", "combobox");
    q.setAttribute("aria-autocomplete", "list");
    q.setAttribute("aria-controls", "sh-suggest");
    q.setAttribute("aria-expanded", "false");
    var picks = [], active = -1;
    var closePop = function () { pop.hidden = true; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); active = -1; };
    var showAll = function () {
      closePop();
      state.q = q.value.trim(); paintGrid();
      var target = document.getElementById("retail-grid");
      if (target) target.scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" });
    };
    var mark = function (i) {
      active = i;
      pop.querySelectorAll(".sh-sg-item").forEach(function (o, n) { o.setAttribute("aria-selected", String(n === i)); });
      if (i >= 0) q.setAttribute("aria-activedescendant", "sh-sg-" + i); else q.removeAttribute("aria-activedescendant");
    };
    var paintPop = function () {
      var query = q.value.trim();
      if (norm(query).length < 2) { closePop(); return; }
      var ranked = shelf().map(function (p) { return { p: p, s: score(p, query) }; })
        .filter(function (x) { return x.s > 0; })
        .sort(function (a, b) { return (b.s - a.s) || (STATUS_ORDER[cs(a.p)] - STATUS_ORDER[cs(b.p)]) || a.p.name.localeCompare(b.p.name); });
      picks = ranked.slice(0, 6).map(function (x) { return x.p; });
      pop.textContent = "";
      var head = el("p", "sh-sg-head", ranked.length
        ? ranked.length + (ranked.length === 1 ? " product" : " products") + " for “" + query + "”"
        : "Nothing on the shelf for “" + query + "” yet.");
      pop.appendChild(head);
      picks.forEach(function (p, i) {
        var o = el("button", "sh-sg-item");
        o.type = "button"; o.id = "sh-sg-" + i; o.tabIndex = -1;
        o.setAttribute("role", "option"); o.setAttribute("aria-selected", "false");
        var th = el("span", "sh-sg-thumb");
        if (p.photo) { var im = el("img"); im.src = p.photo; im.alt = ""; im.width = 44; im.height = 44; th.appendChild(im); }
        o.appendChild(th);
        var tx = el("span", "sh-sg-text");
        tx.appendChild(el("span", "sh-sg-name", p.name));
        tx.appendChild(el("span", "sh-sg-meta", p.brand + " · " + p.cat));
        o.appendChild(tx);
        var right = el("span", "sh-sg-right");
        right.appendChild(el("span", "sh-sg-price", money(p.price)));
        right.appendChild(el("span", "sh-sg-stock sh-stock is-" + cs(p), stockText(p)));
        o.appendChild(right);
        o.addEventListener("mousedown", function (e) { e.preventDefault(); });
        o.addEventListener("click", function () { closePop(); showDetail(p, q); });
        pop.appendChild(o);
      });
      var foot = el("button", "sh-sg-all", ranked.length > picks.length ? "See all " + ranked.length + " in the shop" : ranked.length ? "Show them in the shop" : "Ask me for it");
      foot.type = "button"; foot.tabIndex = -1;
      foot.addEventListener("mousedown", function (e) { e.preventDefault(); });
      foot.addEventListener("click", function () {
        if (ranked.length) showAll(); else { closePop(); request({ name: query, brand: "", price: 0 }); }
      });
      pop.appendChild(foot);
      pop.hidden = false;
      q.setAttribute("aria-expanded", "true");
      mark(-1);
      fitPop();
    };
    /* phones: the list fits between the search bar and the keyboard (the visual viewport), so every
       result is reachable by scrolling the list itself; the list never hands its scroll on to the page
       (css: overscroll-behavior), because dragging the page closes the keyboard in some apps */
    var vv = window.visualViewport;
    var fitPop = function () {
      if (pop.hidden) return;
      if (!vv) { pop.style.maxHeight = ""; return; }
      var room = vv.offsetTop + vv.height - box.getBoundingClientRect().bottom - 8 - 12;
      pop.style.maxHeight = Math.round(Math.max(150, Math.min(room, 416))) + "px";
    };
    if (vv) { vv.addEventListener("resize", fitPop); vv.addEventListener("scroll", fitPop); }
    window.addEventListener("scroll", function () { if (!pop.hidden) fitPop(); }, { passive: true });
    /* and when the keyboard opens on a phone, the search bar moves up under the header, so the
       results get the room between it and the keyboard */
    var lifted = false;
    var liftSearch = function () {
      if (lifted || document.activeElement !== q || !vv || window.innerWidth > 760) return;
      if (vv.height > window.innerHeight * 0.85) return;          /* the keyboard isn't up */
      lifted = true;
      var head = document.querySelector(".nav"), top = (head ? head.getBoundingClientRect().bottom : 0) + 10;
      var dy = box.getBoundingClientRect().top - vv.offsetTop - top;
      if (Math.abs(dy) > 24) window.scrollBy({ top: dy, behavior: calm.matches ? "auto" : "smooth" });
      setTimeout(fitPop, 350);
    };
    if (vv) vv.addEventListener("resize", liftSearch);
    q.addEventListener("input", function () {
      clearTimeout(t);
      paintPop();
      t = setTimeout(function () { state.q = q.value.trim(); paintGrid(); }, 160);
    });
    q.addEventListener("focus", function () { lifted = false; if (q.value.trim()) paintPop(); setTimeout(liftSearch, 400); });
    q.addEventListener("blur", function () { setTimeout(closePop, 120); });
    q.addEventListener("keydown", function (e) {
      if (pop.hidden) { if (e.key === "Enter") { e.preventDefault(); showAll(); } return; }
      if (e.key === "ArrowDown") { e.preventDefault(); mark(Math.min(picks.length - 1, active + 1)); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mark(Math.max(-1, active - 1)); }
      else if (e.key === "Escape") { closePop(); }
      else if (e.key === "Enter") {
        e.preventDefault();
        if (active >= 0 && picks[active]) { var pk = picks[active]; closePop(); showDetail(pk, q); } else showAll();
      }
    });
  }
  if (inStock) inStock.addEventListener("change", function () { state.inStock = inStock.checked; paintGrid(); });
  /* HSA/FSA eligible only: the switch, and the note's button that turns it on and brings the shelf into view */
  var setHsa = function (on) {
    state.hsa = !!on;
    if (hsaOnly) hsaOnly.checked = state.hsa;
    paintGrid();
  };
  if (hsaOnly) hsaOnly.addEventListener("change", function () { setHsa(hsaOnly.checked); });
  document.querySelectorAll("[data-shop-hsa]").forEach(function (b) {
    b.addEventListener("click", function () {
      setHsa(true);
      var to = grid || shop;
      if (to) to.scrollIntoView({ behavior: calm.matches ? "auto" : "smooth", block: "start" });
    });
  });
  if (/[?&]hsa=1\b/.test(location.search)) setHsa(true);
  /* the type bar gets its linen band only once it sticks under the header.
     On phones it tucks away while you scroll down through the products and
     comes back as soon as you scroll up (or tap a type and land on it). */
  var nav = shop && shop.querySelector(".sh-nav");
  if (nav) {
    var stuckTick = false, lastY = window.scrollY, run = 0;
    var phone = window.matchMedia("(max-width: 760px)");
    var checkStuck = function () {
      stuckTick = false;
      var top = parseFloat(document.documentElement.style.getPropertyValue("--nav-bottom")) || 74;   /* no style read: main.js keeps it */
      var stuck = nav.getBoundingClientRect().top <= top + 1 && shop.getBoundingClientRect().bottom > top + 60;
      if (stuck !== nav.classList.contains("is-stuck")) nav.classList.toggle("is-stuck", stuck);
      /* tuck after a real stretch of scrolling down, bring back after a stretch up: a fast flick used to flip it every frame */
      var y = window.scrollY, dy = y - lastY;
      lastY = y;
      run = (dy > 0) === (run > 0) ? run + dy : dy;
      var tucked = nav.classList.contains("is-tucked");
      if (!stuck || !phone.matches || Date.now() < jumping || nav.contains(document.activeElement)) { if (tucked) nav.classList.remove("is-tucked"); }
      else if (run > 60 && !tucked) nav.classList.add("is-tucked");
      else if (run < -48 && tucked) nav.classList.remove("is-tucked");
    };
    window.addEventListener("scroll", function () { if (!stuckTick) { stuckTick = true; requestAnimationFrame(checkStuck); } }, { passive: true });
    checkStuck();
  }
  /* the indicators follow their buttons when the width or the font changes */
  var reslide = function () { paintChips(); paintActive(false); };
  var rt = null;
  window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(reslide, 120); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reslide);

  /* links elsewhere on the page: <a href="#shop" data-shop-brand="Face Reality">
     or data-shop-cat="Sun care" */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-shop-brand], [data-shop-cat]");
    if (!a) return;
    state.brand = a.getAttribute("data-shop-brand") || "";
    paintChips();
    paintGrid();
    var cat = a.getAttribute("data-shop-cat");
    if (cat) { e.preventDefault(); setTimeout(function () { jump(cat); }, 0); }
  });

  var paintAll = function () { buildChips(); paintChips(); paintGrid(); paintRail(); };
  INV.onChange(paintAll);
  /* Evelyn approved an active for this client: its button turns into Add to cart */
  document.addEventListener("lumevina:consult-changed", function () { paintGrid(); paintRail(); });
  /* the consultation card in the shelf ($75): its button opens Consultations in Services & Pricing (js/sectors.js) */
  if (shop) shop.classList.add("is-live");
  paintAll();

  /* a product's own link (?product=<id>, the one the Google and Instagram
     feeds use: scripts/build-feed.mjs) opens its detail view on arrival */
  var wanted = (function () { try { return new URLSearchParams(location.search).get("product") || ""; } catch (e) { return ""; } })();
  if (wanted) {
    var target = INV.get(wanted);
    if (target && !target.hidden && !target.draft) setTimeout(function () { showDetail(target, null); }, 400);
  }
})();
