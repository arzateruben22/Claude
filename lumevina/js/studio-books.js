/* Lumevina Studio — Bookkeeping & profit, from the server (Dec 19 2026)
 *
 * The card used to add up what this browser had saved (and a sample), so her phone and laptop disagreed. Live, it now reads
 * functions/studio → books { from, to } (server/functions/_shared/books.ts): money in as Analytics counts it, plus shipping;
 * Stripe's own card fees and refunds; each product's cost from Inventory; postage from Shipping; and her expenses, which are
 * saved on the server (expense_add / expense_delete) so every device sees them. Expenses this browser saved before are sent
 * up once. "Download tax CSV" gives every line, in and out.
 *
 * Without the server (a preview) the older browser-only version in dashboard.html still draws the card.
 */
(function () {
  "use strict";

  var card = document.getElementById("books-card");
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  if (!card || !LIVE) return;

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var studioKey = function () { try { return localStorage.getItem("lumevina_studio_key") || ""; } catch (e) { return ""; } };
  var studio = function (body) {
    return fetch(SHOP.supabase.replace(/\/$/, "") + "/functions/v1/studio", {
      method: "POST", headers: { "Content-Type": "application/json", apikey: SHOP.key, Authorization: "Bearer " + SHOP.key, "x-studio-key": studioKey() },
      body: JSON.stringify(body)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  };
  var m2 = function (c) { var v = (c || 0) / 100; return (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var m0 = function (c) { var v = Math.round((c || 0) / 100); return (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US"); };

  /* ── dates (California) ── */
  var LA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });
  var today = function () { return LA.format(new Date()); };
  var ms = function (d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); };
  var add = function (d, n) { return new Date(ms(d) + n * 864e5).toISOString().slice(0, 10); };
  var PRESETS = [
    { id: "month", name: "This month", range: function (t) { return [t.slice(0, 8) + "01", t]; } },
    { id: "last", name: "Last month", range: function (t) { var e = add(t.slice(0, 8) + "01", -1); return [e.slice(0, 8) + "01", e]; } },
    { id: "year", name: "This year", range: function (t) { return [t.slice(0, 4) + "-01-01", t]; } },
    { id: "lastyear", name: "Last year", range: function (t) { var y = +t.slice(0, 4) - 1; return [y + "-01-01", y + "-12-31"]; } }
  ];
  var preset = "month";
  try { var sv = localStorage.getItem("lumevina_books_range"); if (PRESETS.some(function (p) { return p.id === sv; })) preset = sv; } catch (e) { /* ignore */ }
  var range = function () { return PRESETS.filter(function (p) { return p.id === preset; })[0].range(today()); };
  var nice = function (d) { return new Date(ms(d)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }); };
  var monthName = function (k) { return new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }); };

  var datesEl = $("bk-dates");
  datesEl.hidden = false;
  datesEl.innerHTML = PRESETS.map(function (p) { return '<button type="button" class="bk-chip" data-p="' + p.id + '">' + p.name + "</button>"; }).join("") + '<span class="bk-range"></span>';
  $("bk-foot").innerHTML = "Card fees and refunds come from Stripe; cash and payments taken outside Stripe have none. Buying retail stock isn’t an expense " +
    "here: a product’s cost (from Inventory) counts when it sells, so nothing is counted twice. Log the product you use in treatments as <strong>Treatment " +
    "supplies</strong>. Tips are the client’s gift to you and sales tax is owed to the state, so neither is in Money in. Skin School classes and Founding Five " +
    "kits aren’t recorded on the server, so they aren’t here.";

  /* ── expenses: the form ── */
  var form = $("bk-exp-form"), sel = $("bk-exp-cat");
  var CATS = ["Treatment supplies", "Rent & utilities", "Marketing", "Equipment", "Software & fees", "Other"];
  sel.innerHTML = CATS.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("");
  $("bk-exp-date").value = today();
  $("bk-exp-toggle").addEventListener("click", function () { form.hidden = !form.hidden; if (!form.hidden) $("bk-exp-what").focus(); });

  var say = function (t) { var m = $("bk-msg"); m.hidden = !t; m.textContent = t || ""; };
  var data = null, asked = "";

  /* ── draw ── */
  var line = function (name, sub, v, sign) {
    return '<li><span class="bk-ln">' + esc(name) + (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><span class="bk-lv">' + (v == null ? "—" : (sign || "") + m2(v)) + "</span></li>";
  };
  var paint = function () {
    var d = data, I = d.in, O = d.out;
    [].forEach.call(datesEl.querySelectorAll(".bk-chip"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-p") === preset)); });
    datesEl.querySelector(".bk-range").textContent = nice(d.from) + " – " + nice(d.to);
    var noExp = !d.expenses.length;
    $("bk-tiles").innerHTML = [
      { l: "Money in", v: m0(I.total) },
      { l: "Costs", v: "−" + m0(O.total).replace("−", "") },
      { l: noExp ? "Profit before rent & supplies" : "Profit", v: m0(d.profit), flag: true },
      { l: noExp ? "Kept of every $1, before expenses" : "Kept of every $1", v: d.kept_per_dollar == null ? "—" : d.kept_per_dollar + "¢" }
    ].map(function (t) { return '<div class="bk-tile' + (t.flag ? " bk-tile--flag" : "") + '"><div class="bk-tv">' + esc(t.v) + '</div><div class="bk-tl">' + esc(t.l) + "</div></div>"; }).join("");

    var notes = [];
    if (O.card_fees_from !== "stripe") notes.push("Stripe couldn’t be read just now, so card fees are <strong>estimated</strong> at 2.9% + 30¢ a card payment, and refunds aren’t shown.");
    if (d.missing_cost.length) notes.push("<strong>" + d.missing_cost.length + (d.missing_cost.length === 1 ? " product sold has" : " products sold have") + " no cost in Inventory</strong>, so profit is higher than it really is: " +
      d.missing_cost.slice(0, 8).map(function (x) { return esc(x.name) + " (" + x.qty + " sold)"; }).join(", ") + (d.missing_cost.length > 8 ? ", …" : "") +
      '. <a href="#/tool/inventory">Add costs in Inventory</a>.');
    if (noExp) notes.push("No expenses logged in these dates. Add rent, supplies and ads with <strong>+ Log expense</strong> so profit is real.");
    $("bk-notes").innerHTML = notes.map(function (n) { return '<p class="bk-note">' + n + "</p>"; }).join("");

    var cats = Object.keys(O.expenses_by_cat);
    $("bk-split").innerHTML =
      '<div class="bk-col"><h3>Coming in</h3><ul>' +
        line("Services", "visits and services sold at the studio", I.services) +
        line("Products", "online, at the studio and at visits, after discounts", I.products) +
        line("Membership dues", "every monthly charge", I.memberships) +
        line("Gift certificates", "bought (used ones aren’t counted again)", I.gifts) +
        line("Cancellation & no-show fees", "", I.fees) +
        line("Shipping charged", "on online orders", I.shipping) +
      '</ul><p class="bk-total"><span>Total in</span><span>' + m2(I.total) + "</span></p>" +
      '<p class="bk-aside">Not in Money in: tips ' + m2(d.aside.tips) + " · sales tax collected " + m2(d.aside.sales_tax) + " (owed to the state)</p></div>" +
      '<div class="bk-col bk-col--out"><h3>Going out</h3><ul>' +
        line("Card fees", O.card_fees_from === "stripe" ? "from Stripe" : "estimated", O.card_fees, "−") +
        line("Products sold, at your cost", d.aside.products_sold + " sold · cost from Inventory", O.product_cost, "−") +
        line("Postage & packing", d.aside.packages + (d.aside.packages === 1 ? " package shipped" : " packages shipped"), O.postage, "−") +
        (cats.length ? cats.map(function (c) { return line(c, "your expenses", O.expenses_by_cat[c], "−"); }).join("")
          : '<li class="bk-empty"><span class="bk-ln">Your expenses<small>none logged in these dates</small></span><span class="bk-lv">—</span></li>') +
      '</ul><p class="bk-total"><span>Total out</span><span>−' + m2(O.total).replace("−", "") + "</span></p>" +
      (O.card_fees_from === "stripe" ? '<p class="bk-aside">Refunds in these dates: ' + m2(O.refunds) + ". Not taken off again: refunded orders and refunded deposits are already left out of Money in.</p>" : "") + "</div>";

    var c = function (n) { return n ? m0(n) : "—"; }, neg = function (n) { return n ? "−" + m0(n).replace("−", "") : "—"; };
    $("bk-table").innerHTML = "<thead><tr><th>Month</th><th>Services</th><th>Products</th><th>Dues</th><th>Gifts</th><th>Fees &amp; shipping</th>" +
      "<th>Card fees</th><th>Product cost &amp; postage</th><th>Expenses</th><th>Profit</th></tr></thead><tbody>" +
      d.months.map(function (m) {
        return "<tr><td>" + esc(monthName(m.month)) + "</td><td>" + c(m.services) + "</td><td>" + c(m.products) + "</td><td>" + c(m.memberships) + "</td><td>" + c(m.gifts) +
          "</td><td>" + c(m.fees_in + m.shipping) + "</td><td>" + neg(m.card_fees) + "</td><td>" + neg(m.product_cost + m.postage) + "</td><td>" + neg(m.expenses) +
          '</td><td class="bk-net' + (m.profit < 0 ? " is-neg" : "") + '">' + m0(m.profit) + "</td></tr>";
      }).join("") + "</tbody>";

    $("bk-exps").innerHTML = d.expenses.length ? '<h3 class="bk-exps-h">Expenses in these dates</h3><ul class="bk-exp-list">' + d.expenses.map(function (e) {
      return '<li><span class="bk-ln">' + esc(e.what) + "<small>" + esc(nice(e.date)) + " · " + esc(e.category) + '</small></span><span class="bk-lv">−' + m2(e.amount_cents).replace("−", "") +
        '</span><button type="button" class="bk-exp-del" data-id="' + esc(e.id) + '" aria-label="Remove ' + esc(e.what) + '">Remove</button></li>';
    }).join("") + "</ul>" : "";
  };

  var load = function () {
    if (!studioKey()) { say("Sign in to Studio (Account) to see your books."); return; }
    var r = range(), k = r.join("|");
    asked = k;
    say("Loading your books…");
    studio({ action: "books", from: r[0], to: r[1] }).then(function (j) {
      if (asked !== k) return;
      data = j; say(""); paint();
    }, function () { if (asked === k) say("Couldn’t load your books just now. Check your connection and try again."); });
  };

  /* expenses this browser saved before the server kept them: sent up once (the server skips any already there) */
  var sendOld = function () {
    var old; try { old = JSON.parse(localStorage.getItem("lumevina_expenses") || "[]"); } catch (e) { old = []; }
    if (!Array.isArray(old) || !old.length || !studioKey()) return Promise.resolve();
    var rows = old.map(function (x) { return { date: x.date, what: x.what, category: x.category, amount_cents: Math.round(Number(x.amount) * 100), at: x.at }; });
    return studio({ action: "expense_add", expenses: rows }).then(function () {
      try { localStorage.setItem("lumevina_expenses_sent", localStorage.getItem("lumevina_expenses")); localStorage.removeItem("lumevina_expenses"); } catch (e) { /* ignore */ }
    }, function () { /* try again next time */ });
  };

  datesEl.addEventListener("click", function (e) {
    var b = e.target.closest(".bk-chip"); if (!b) return;
    preset = b.getAttribute("data-p");
    try { localStorage.setItem("lumevina_books_range", preset); } catch (er) { /* ignore */ }
    load();
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var amt = Math.round(Number($("bk-exp-amt").value) * 100), what = $("bk-exp-what").value.trim();
    if (!(amt > 0) || !what) return;
    var btn = form.querySelector("button[type=submit]"); btn.disabled = true;
    studio({ action: "expense_add", expense: { date: $("bk-exp-date").value || today(), what: what, category: sel.value, amount_cents: amt } }).then(function () {
      form.reset(); form.hidden = true; $("bk-exp-date").value = today(); btn.disabled = false; load();
    }, function () { btn.disabled = false; say("That expense wasn’t saved. Check your connection and try again."); });
  });
  $("bk-exps").addEventListener("click", function (e) {
    var b = e.target.closest(".bk-exp-del"); if (!b) return;
    if (!window.confirm("Remove this expense?")) return;
    b.disabled = true;
    studio({ action: "expense_delete", id: b.getAttribute("data-id") }).then(load, function () { b.disabled = false; say("Couldn’t remove it just now. Try again."); });
  });
  $("bk-csv").addEventListener("click", function () {
    if (!data) return;
    var btn = this, label = "Download tax CSV";
    var q = function (v) { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var dol = function (c) { return ((c || 0) / 100).toFixed(2); };
    var rows = [["Date", "Type", "Who", "What", "Money in", "Money out", "Sales tax collected", "Tip"].join(",")].concat(data.lines.map(function (l) {
      return [l.date, l.type, l.who, l.what, dol(l.in_cents), dol(l.out_cents), dol(l.tax_cents), dol(l.tip_cents)].map(q).join(",");
    }));
    var name = "lumevina-books-" + data.from + "-to-" + data.to + ".csv", text = rows.join("\r\n") + "\r\n";
    var done = function (t) { btn.textContent = t; setTimeout(function () { btn.textContent = label; }, 3200); };
    if (window.LumevinaSave) window.LumevinaSave.file(name, text, "text/csv").then(function () { done("Saved ✓"); }, function () { done("Can’t save here"); });
  });

  document.addEventListener("lumevina:studio-key", function () { sendOld().then(load); });
  document.addEventListener("lumevina:books", function () { if (data) load(); });
  sendOld().then(load);
})();
