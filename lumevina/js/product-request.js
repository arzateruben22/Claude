/* Lumevina — Request a product: the short form behind "Can't find a product I recommended? Request a product"
 *
 * Opened from the line under the shop's search, from a search that matches nothing (with what they typed), and from a
 * sold-out product's "Request this product" (with that product). Evelyn's note sits at the top, then the product, the
 * brand if they know it, shipping or pickup, and anything else; a client who isn't signed in also gives a name and an
 * email. It is sent the way a question from the chat is (js/ask.js: LumevinaAsk.submit), so it lands in her Questions
 * and her reply goes back by email; the server also adds it to her Product requests tally (functions/ask →
 * product_requests; Studio → Product requests). Nothing is ordered or charged.
 *
 * LumevinaProductRequest.open({ product, brand, source })   or any element with [data-request-product].
 * The pop-up's frame is the service sheet's (css/styles.css .svc-*), like Request a Time; the fields are the site's .field.
 */
(function () {
  "use strict";

  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  /* her words, as she wrote them for the inside of the form (Dec 8 2026) */
  var NOTE = "Tell me which product you’re looking for. I’ll confirm availability and pricing by email and help arrange shipping or pickup at the spa. Your requests help me decide what to keep on the shelf. Thank you for supporting my small business.";
  var PREFER = { ship: "Ship it to me", pickup: "Pick up at the spa", either: "Either is fine" };
  var shortDay = function (iso) { return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }); };
  var brands = function () {
    var C = window.LUMEVINA_CATALOG;
    return C && C.brands ? C.brands.filter(function (b) { return b && b !== "Lumevina"; }) : [];
  };

  /* ── the sheet ── */
  var overlay = document.createElement("div");
  overlay.className = "svc-overlay";
  overlay.hidden = true;
  var sheet = document.createElement("div");
  sheet.className = "svc-sheet rq-sheet pr-sheet";
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "true");
  sheet.setAttribute("aria-labelledby", "pr-title");
  sheet.tabIndex = -1;
  sheet.hidden = true;
  sheet.innerHTML =
    '<button class="svc-x" type="button" aria-label="Close">×</button>' +
    '<div class="svc-scroll">' +
      '<p class="svc-k">Shop</p>' +
      '<h3 class="svc-title" id="pr-title">Request a product</h3>' +
      '<form class="rq-form" id="pr-form" novalidate>' +
        '<p class="rq-lede pr-note"></p>' +
        '<div class="field"><label for="pr-product">Product</label><input id="pr-product" name="product" type="text" maxlength="160" autocomplete="off" placeholder="e.g. the gel cleanser from my last facial" required></div>' +
        '<div class="field"><label for="pr-brand">Brand <span class="pr-opt">(if you know it)</span></label><input id="pr-brand" name="brand" type="text" maxlength="80" autocomplete="off" list="pr-brands"><datalist id="pr-brands"></datalist></div>' +
        '<fieldset class="pr-prefer"><legend>How would you like to get it?</legend>' +
          Object.keys(PREFER).map(function (k) {
            return '<label class="pr-choice"><input type="radio" name="prefer" value="' + k + '"' + (k === "either" ? " checked" : "") + '><span>' + PREFER[k] + "</span></label>";
          }).join("") +
        "</fieldset>" +
        '<div class="field"><label for="pr-note">Anything else? <span class="pr-opt">(optional)</span></label><textarea id="pr-note" name="note" rows="3" maxlength="1000" placeholder="Size, how many, or when you need it by"></textarea></div>' +
        '<div class="rq-who pr-who" hidden>' +
          '<div class="field"><label for="pr-name">Your name</label><input id="pr-name" name="name" type="text" autocomplete="name" autocapitalize="words"></div>' +
          '<div class="field"><label for="pr-email">Your email</label><input id="pr-email" name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false"></div>' +
        "</div>" +
        '<p class="form-status rq-status pr-status" role="status" aria-live="polite"></p>' +
      "</form>" +
      '<div class="rq-done pr-done" hidden>' +
        '<ul class="rq-summary pr-summary" role="list"></ul>' +
        '<p class="rq-done-line pr-done-line"></p>' +
      "</div>" +
    "</div>" +
    '<div class="svc-foot">' +
      '<button class="btn btn-solid pr-send" type="submit" form="pr-form">Send request</button>' +
      '<button class="btn btn-solid pr-close" type="button" hidden>Done</button>' +
      '<button class="svc-keep pr-cancel" type="button">Cancel</button>' +
    "</div>";
  document.body.appendChild(overlay);
  document.body.appendChild(sheet);
  var $ = function (sel) { return sheet.querySelector(sel); };
  var form = $("#pr-form"), productEl = $("#pr-product"), brandEl = $("#pr-brand"), noteEl = $("#pr-note");
  var who = $(".pr-who"), nameEl = $("#pr-name"), emailEl = $("#pr-email"), status = $(".pr-status");
  var sendBtn = $(".pr-send"), doneBtn = $(".pr-close"), cancelBtn = $(".pr-cancel");
  var FIELDS = [productEl, brandEl, noteEl, nameEl, emailEl];
  $(".pr-note").textContent = NOTE;

  var signedIn = function () { return window.LumevinaAccount && window.LumevinaAccount.current ? window.LumevinaAccount.current() : null; };
  var fail = function (msg, field) {
    status.textContent = msg;
    status.classList.add("is-error");
    FIELDS.forEach(function (f) { f.removeAttribute("aria-invalid"); });
    if (field) { field.setAttribute("aria-invalid", "true"); field.focus(); }
  };
  var clear = function () {
    status.textContent = "";
    status.classList.remove("is-error");
    FIELDS.forEach(function (f) { f.removeAttribute("aria-invalid"); });
  };

  var source = "link", lastFocus = null, busy = false;
  var open = function (opts) {
    opts = opts || {};
    lastFocus = document.activeElement;
    source = opts.source || "link";
    var dl = $("#pr-brands");
    if (!dl.children.length) brands().forEach(function (b) { var o = document.createElement("option"); o.value = b; dl.appendChild(o); });
    $("#pr-title").textContent = "Request a product";
    form.hidden = false;
    $(".pr-done").hidden = true;
    sendBtn.hidden = false; sendBtn.disabled = false; sendBtn.textContent = "Send request";
    doneBtn.hidden = true; cancelBtn.hidden = false;
    clear();
    /* what they typed before stays if they only closed it; a product handed in (a search, a sold-out card) wins */
    if (opts.product) productEl.value = String(opts.product).slice(0, 160);
    if (opts.product || opts.brand) brandEl.value = opts.brand ? String(opts.brand).slice(0, 80) : "";
    var acct = signedIn();
    who.hidden = !!acct;
    if (acct) { nameEl.value = acct.name || ""; emailEl.value = acct.email || ""; }

    overlay.hidden = false;
    sheet.hidden = false;
    $(".svc-scroll").scrollTop = 0;
    document.documentElement.classList.add("svc-open");
    requestAnimationFrame(function () { sheet.classList.add("show"); overlay.classList.add("show"); });
    setTimeout(function () { (productEl.value ? (acct ? noteEl : nameEl.value ? noteEl : nameEl) : productEl).focus({ preventScroll: true }); }, calm ? 0 : 320);
  };
  var close = function () {
    if (sheet.hidden) return;
    sheet.classList.remove("show");
    overlay.classList.remove("show");
    document.documentElement.classList.remove("svc-open");
    setTimeout(function () { sheet.hidden = true; overlay.hidden = true; }, calm ? 0 : 280);
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  };

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    if (busy) return;
    clear();
    var product = productEl.value.trim(), brand = brandEl.value.trim(), note = noteEl.value.trim();
    var preferEl = form.querySelector('input[name="prefer"]:checked'), prefer = preferEl ? preferEl.value : "either";
    if (product.length < 2) return fail("Tell me which product you’re looking for.", productEl);
    var acct = signedIn();
    var name = acct ? (acct.name || "") : nameEl.value.trim();
    var email = acct ? acct.email : emailEl.value.trim();
    if (!acct && name.length < 2) { who.hidden = false; return fail("Add your name so I know who is asking.", nameEl); }
    if (!acct && !EMAIL.test(email)) { who.hidden = false; return fail("Add the email I can reply to.", emailEl); }
    var A = window.LumevinaAsk;
    if (!A || !A.submit) return fail("This didn’t send. Please try again in a moment.");

    var label = (brand ? brand + " " : "") + product;
    var text = "Product request\nProduct: " + product + (brand ? "\nBrand: " + brand : "") + "\nGetting it: " + PREFER[prefer] + (note ? "\nNote: " + note : "");
    busy = true; sendBtn.disabled = true; sendBtn.textContent = "Sending…"; sheet.setAttribute("aria-busy", "true");
    A.submit({
      text: text, kind: "request", why: "Product request: " + label.slice(0, 160), name: name, email: email,
      product: { product: product, brand: brand, prefer: prefer, note: note, source: source },
      draft: "Hi " + (name.split(" ")[0] || "there") + ", thank you for asking about " + label + ". I’ll check availability and pricing and get back to you by email."
    }).then(function (r) {
      busy = false; sheet.removeAttribute("aria-busy");
      if (r && r.ok) return done({ product: product, brand: brand, prefer: PREFER[prefer], dueAt: r.dueAt });
      sendBtn.disabled = false; sendBtn.textContent = "Send request";
      if (r && r.needsContact) { who.hidden = false; return fail("Add your name and email so I can reply.", nameEl); }
      fail("It didn’t send. Check your connection and tap Send request again.");
    });
  });

  var done = function (r) {
    $("#pr-title").textContent = "Request sent";
    form.hidden = true;
    var list = $(".pr-summary");
    list.textContent = "";
    [["Product", r.product], ["Brand", r.brand], ["Getting it", r.prefer]].forEach(function (row) {
      if (!row[1]) return;
      var li = document.createElement("li");
      var b = document.createElement("strong"); b.textContent = row[0] + ": ";
      li.appendChild(b); li.appendChild(document.createTextNode(row[1]));
      list.appendChild(li);
    });
    $(".pr-done-line").textContent = "Thank you! I’ll email you about availability and pricing" + (r.dueAt ? " by " + shortDay(r.dueAt) : "") + ".";
    $(".pr-done").hidden = false;
    sendBtn.hidden = true; cancelBtn.hidden = true; doneBtn.hidden = false;
    /* a fresh start next time */
    productEl.value = ""; brandEl.value = ""; noteEl.value = "";
    var either = form.querySelector('input[name="prefer"][value="either"]'); if (either) either.checked = true;
    $(".svc-scroll").scrollTop = 0;
    doneBtn.focus({ preventScroll: true });
  };

  $(".svc-x").addEventListener("click", close);
  overlay.addEventListener("click", close);
  cancelBtn.addEventListener("click", close);
  doneBtn.addEventListener("click", close);
  FIELDS.forEach(function (f) { f.addEventListener("input", function () { if (status.classList.contains("is-error")) clear(); }); });
  document.addEventListener("keydown", function (e) {
    if (sheet.hidden) return;
    if (e.key === "Escape") { close(); return; }
    if (e.key === "Tab") {                              /* keep focus inside the sheet */
      var f = Array.prototype.filter.call(sheet.querySelectorAll("button, a[href], input, select, textarea"), function (x) { return !x.disabled && !x.hidden && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], lastEl = f[f.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === sheet)) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    }
  });

  /* any "Request a product" link on the page */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-request-product]");
    if (!b) return;
    e.preventDefault();
    open({ product: b.getAttribute("data-request-name") || "", brand: b.getAttribute("data-request-brand") || "", source: b.getAttribute("data-request-source") || "link" });
  });

  window.LumevinaProductRequest = { open: open, close: close };
})();
