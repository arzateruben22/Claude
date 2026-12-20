/* Lumevina Studio — Bookkeeping & profit, from the server (Dec 19 2026; Dec 20: income, imports, taxes, payouts)
 *
 * Reads functions/studio → books { from, to } (server/functions/_shared/books.ts): money in as Analytics counts it, plus
 * shipping and the money she logs that didn't come through the site (GlossGenius, cash, Venmo…); Stripe's own card fees and
 * refunds; each product's cost from Inventory; postage from Shipping; her costs in the IRS Schedule C categories (one-off or
 * every month, with a receipt photo); drives at the IRS mileage rate; a tax summary with sales tax by quarter and what to set
 * aside; Stripe payouts to tick off against the bank; gift certificates still owed; and what her shelf cost her.
 *
 * Entries are saved on the server (expense_add / expense_delete / expense_stop / expense_receipt / books_settings) so every
 * device sees them. A bank or card statement, or a GlossGenius / Square / Venmo export, can be imported from a CSV: read in
 * this browser, checked row by row, then sent. Expenses this browser saved before the server kept them are sent up once.
 * "Download tax CSV" gives every line, in and out, with its Schedule C line.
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
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }, function () { if (!r.ok) throw {}; return {}; }); });
  };
  var m2 = function (c) { var v = (c || 0) / 100; return (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var m0 = function (c) { var v = Math.round((c || 0) / 100); return (v < 0 ? "−$" : "$") + Math.abs(v).toLocaleString("en-US"); };
  var neg2 = function (c) { return "−" + m2(c).replace("−", ""); };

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
  /* the IRS business mileage rate (¢ a mile) for a date; the server uses the same table */
  var irsRate = function (d) { return d < "2025-01-01" ? 67 : d < "2026-01-01" ? 70 : d < "2026-07-01" ? 72.5 : 76; };

  /* the categories: the server sends them with the books; these match until it does */
  var CATS = [["Advertising", "8"], ["Car & mileage", "9"], ["Contract labor", "11"], ["Equipment", "13"], ["Insurance", "15"], ["Legal & professional", "17"],
    ["Office expense", "18"], ["Rent", "20b"], ["Repairs & maintenance", "21"], ["Supplies", "22"], ["Licenses & taxes", "23"], ["Travel", "24a"], ["Meals", "24b"],
    ["Utilities & phone", "25"], ["Education & training", "27a"], ["Software & subscriptions", "27a"], ["Bank & card fees", "27a"], ["Other", "27a"],
    ["Retail stock (for resale)", "Part III"]].map(function (c) { return { name: c[0], line: c[1] }; });
  var SRC = ["GlossGenius", "Cash", "Venmo", "Zelle", "Square", "Check", "Other income"];
  var catOptions = function (sel, skipMiles) {
    return CATS.filter(function (c) { return !(skipMiles && c.name === "Car & mileage"); }).map(function (c) {
      return "<option value=\"" + esc(c.name) + "\"" + (c.name === sel ? " selected" : "") + ">" + esc(c.name) + (c.line === "Part III" ? " (not counted until sold)" : " · line " + c.line) + "</option>";
    }).join("");
  };
  var srcOptions = function (sel) { return SRC.map(function (s) { return "<option" + (s === sel ? " selected" : "") + ">" + esc(s) + "</option>"; }).join(""); };

  /* ── the card's new parts (the older expense form stays for the preview) ── */
  var datesEl = $("bk-dates");
  datesEl.hidden = false;
  datesEl.innerHTML = PRESETS.map(function (p) { return '<button type="button" class="bk-chip" data-p="' + p.id + '">' + p.name + "</button>"; }).join("") + '<span class="bk-range"></span>';
  var oldToggle = $("bk-exp-toggle"), oldForm = $("bk-exp-form");
  if (oldToggle) oldToggle.hidden = true;
  if (oldForm) oldForm.hidden = true;
  var acts = card.querySelector(".bk-actions");
  [["expense", "+ Expense"], ["income", "+ Income"], ["drive", "+ Drive"], ["import", "Import CSV"]].reverse().forEach(function (b) {
    var el = document.createElement("button");
    el.type = "button"; el.className = "bk-export bk-export--ghost"; el.setAttribute("data-panel", b[0]); el.textContent = b[1];
    acts.insertBefore(el, acts.firstChild);
  });
  var panels = document.createElement("div");
  panels.className = "bk-panels"; panels.id = "bk-panels";
  datesEl.parentNode.insertBefore(panels, datesEl);
  var after = function (ref, id, cls) { var el = document.createElement("div"); el.id = id; el.className = cls; ref.parentNode.insertBefore(el, ref.nextSibling); return el; };
  var taxEl = after($("bk-split"), "bk-tax", "bk-sec");
  var bankEl = after(taxEl, "bk-bank", "bk-sec");
  var moreEl = after(bankEl, "bk-more", "bk-sec");

  /* ── tabs: one part of the books at a time, so nothing is a long scroll on a phone ── */
  var TABS = [
    { id: "overview", name: "Overview", els: function () { return [$("bk-split"), moreEl, $("bk-foot")]; } },
    { id: "taxes", name: "Taxes", els: function () { return [taxEl]; } },
    { id: "bank", name: "Bank", els: function () { return [bankEl]; } },
    { id: "entries", name: "Entries", els: function () { return [$("bk-exps")]; } },
    { id: "months", name: "Months", els: function () { return [card.querySelector(".bk-table-wrap")]; } }
  ];
  var tab = "overview";
  try { var st0 = localStorage.getItem("lumevina_books_tab"); if (TABS.some(function (t) { return t.id === st0; })) tab = st0; } catch (e) { /* ignore */ }
  var tabsEl = document.createElement("div");
  tabsEl.className = "bk-tabs"; tabsEl.setAttribute("role", "tablist"); tabsEl.setAttribute("aria-label", "Parts of your books");
  $("bk-split").parentNode.insertBefore(tabsEl, $("bk-split"));
  var drawTabs = function (counts) {
    tabsEl.innerHTML = TABS.map(function (t) {
      var c = counts && counts[t.id];
      return '<button type="button" role="tab" class="bk-tab" data-tab="' + t.id + '" aria-selected="' + (t.id === tab) + '">' + esc(t.name) +
        (c ? ' <span class="bk-tab-n' + (c.bad ? " is-bad" : "") + '">' + esc(c.n) + "</span>" : "") + "</button>";
    }).join("");
    TABS.forEach(function (t) { t.els().forEach(function (el) { if (el) el.classList.toggle("bk-off", t.id !== tab); }); });
    var on = tabsEl.querySelector('[aria-selected="true"]');
    if (on && tabsEl.scrollWidth > tabsEl.clientWidth) tabsEl.scrollLeft = on.offsetLeft - (tabsEl.clientWidth - on.offsetWidth) / 2;
  };
  var tabCounts = null;
  tabsEl.addEventListener("click", function (e) {
    var b = e.target.closest("[data-tab]"); if (!b) return;
    tab = b.getAttribute("data-tab");
    try { localStorage.setItem("lumevina_books_tab", tab); } catch (er) { /* ignore */ }
    drawTabs(tabCounts);
    var top = tabsEl.getBoundingClientRect().top;
    if (top < 0) tabsEl.scrollIntoView({ block: "start", behavior: "smooth" });
  });
  /* a tab can be opened from a note: data-go="taxes" */
  card.addEventListener("click", function (e) {
    var g = e.target.closest("[data-go]"); if (!g) return;
    e.preventDefault(); var b = tabsEl.querySelector('[data-tab="' + g.getAttribute("data-go") + '"]'); if (b) b.click();
  });
  drawTabs(null);
  var filter = "all";
  $("bk-foot").innerHTML = "Card fees and refunds come from Stripe; cash and payments taken outside Stripe have none. Log a wholesale order for the shelf as " +
    "<strong>Retail stock (for resale)</strong>: it isn’t counted when you buy it, because each product’s cost (from Inventory) counts when it sells. Product you " +
    "use in treatments is <strong>Supplies</strong>. Sales tax is owed to the state, so it isn’t in Money in; tips aren’t either, but they are taxable income for you, " +
    "so the tax summary adds them. Skin School classes and Founding Five kits aren’t recorded on the server, so they aren’t here. The tax numbers are a guide for " +
    "you and your accountant, not a filed return.";

  var say = function (t) { var m = $("bk-msg"); m.hidden = !t; m.textContent = t || ""; };
  var data = null, asked = "", open = "";

  /* ── the forms ── */
  var receiptInput = '<label class="bk-file">Receipt (optional)<input type="file" name="receipt" accept="image/*,application/pdf"></label>';
  var PANELS = {
    expense: '<form class="bk-form" data-kind="expense"><h3>Log a cost</h3>' +
      '<label>Date<input type="date" name="date" required></label>' +
      '<label class="bk-wide">What<input type="text" name="what" maxlength="160" placeholder="e.g. Le Mieux backbar order" required></label>' +
      '<label>Category<select name="category">' + catOptions("Supplies", true) + "</select></label>" +
      '<label>Amount $<input type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" required></label>' +
      '<label class="bk-check"><input type="checkbox" name="repeat"> Every month (rent, software, insurance)</label>' + receiptInput +
      '<p class="bk-hint" data-hint></p><div class="bk-form-go"><button type="submit" class="bk-export">Add cost</button><button type="button" class="bk-export bk-export--ghost" data-close>Cancel</button></div></form>',
    income: '<form class="bk-form" data-kind="income"><h3>Money in that didn’t come through the website</h3>' +
      '<label>Date<input type="date" name="date" required></label>' +
      '<label class="bk-wide">What<input type="text" name="what" maxlength="160" placeholder="e.g. GlossGenius payout, Dec 1–7" required></label>' +
      '<label>Paid by<select name="category">' + srcOptions("GlossGenius") + "</select></label>" +
      '<label>Amount $<input type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" required></label>' +
      '<p class="bk-hint">Only money the website doesn’t already know about: visits paid in GlossGenius, cash or Venmo you didn’t mark paid in Studio. ' +
      'Don’t add Stripe payouts, they’re already counted.</p>' +
      '<div class="bk-form-go"><button type="submit" class="bk-export">Add income</button><button type="button" class="bk-export bk-export--ghost" data-close>Cancel</button></div></form>',
    drive: '<form class="bk-form" data-kind="drive"><h3>Log a business drive</h3>' +
      '<label>Date<input type="date" name="date" required></label>' +
      '<label class="bk-wide">Where and why<input type="text" name="what" maxlength="160" placeholder="e.g. CosmoProf Van Nuys, backbar restock" required></label>' +
      '<label>Miles<input type="number" name="miles" min="0.1" max="5000" step="0.1" inputmode="decimal" required></label>' +
      '<label>¢ a mile<input type="number" name="rate" min="1" max="200" step="0.1" inputmode="decimal"></label>' +
      '<p class="bk-hint" data-hint></p>' +
      '<div class="bk-form-go"><button type="submit" class="bk-export">Add drive</button><button type="button" class="bk-export bk-export--ghost" data-close>Cancel</button></div></form>',
    import: '<div class="bk-form bk-imp" data-kind="import"><h3>Import a CSV</h3>' +
      '<label>What is it?<select name="mode"><option value="out">A bank or card statement (costs)</option><option value="in">Money in from GlossGenius, Square, Venmo…</option></select></label>' +
      '<label class="bk-imp-src" hidden>Paid by<select name="src">' + srcOptions("GlossGenius") + "</select></label>" +
      '<label class="bk-wide">The file<input type="file" name="file" accept=".csv,text/csv"></label>' +
      '<p class="bk-hint">Download it from your bank, card or GlossGenius as a CSV, then choose it here. Nothing is saved until you press Add. ' +
      'From a statement only costs are taken: deposits (your Stripe payouts) are already counted.</p>' +
      '<div class="bk-imp-out"></div>' +
      '<div class="bk-form-go"><button type="button" class="bk-export" data-import disabled>Add</button><button type="button" class="bk-export bk-export--ghost" data-close>Cancel</button></div></div>'
  };
  var showPanel = function (k) {
    open = open === k ? "" : k;
    [].forEach.call(acts.querySelectorAll("[data-panel]"), function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-panel") === open)); });
    panels.innerHTML = open ? PANELS[open] : "";
    if (!open) return;
    var f = panels.firstChild, d = f.querySelector("[name=date]");
    if (d) d.value = today();
    if (open === "drive") { f.querySelector("[name=rate]").value = irsRate(today()); driveHint(f); }
    if (open === "expense") catHint(f);
    var first = f.querySelector("input[type=text], input[type=file]"); if (first) first.focus();
  };
  var driveHint = function (f) {
    var mi = Number(f.querySelector("[name=miles]").value), r = Number(f.querySelector("[name=rate]").value);
    f.querySelector("[data-hint]").textContent = "IRS rate for that date: " + irsRate(f.querySelector("[name=date]").value || today()) + "¢ a mile." +
      (mi > 0 && r > 0 ? " This drive: " + m2(Math.round(mi * r)) + "." : "") + " Use it instead of gas receipts, not as well as.";
  };
  var catHint = function (f) {
    var c = f.querySelector("[name=category]").value, h = f.querySelector("[data-hint]");
    var note = { "Retail stock (for resale)": "Not counted now: each product’s cost from Inventory counts when it sells, so it isn’t counted twice.",
      "Supplies": "Product used in treatments, gloves, towels, sheets.", "Equipment": "Large items may be depreciated over years: ask your accountant.",
      "Meals": "Usually only 50% is deductible.", "Bank & card fees": "Fees outside Stripe. Stripe’s fees are already counted for you." }[c];
    h.textContent = note || "";
  };
  panels.addEventListener("input", function (e) {
    var f = e.target.closest("form"); if (!f) return;
    if (f.getAttribute("data-kind") === "drive") {
      if (e.target.name === "date") f.querySelector("[name=rate]").value = irsRate(e.target.value || today());
      driveHint(f);
    }
    if (f.getAttribute("data-kind") === "expense" && e.target.name === "category") catHint(f);
  });
  panels.addEventListener("change", function (e) {
    var f = e.target.closest("form"); if (f && f.getAttribute("data-kind") === "expense" && e.target.name === "category") catHint(f);
    var imp = e.target.closest(".bk-imp"); if (!imp) return;
    if (e.target.name === "mode") { imp.querySelector(".bk-imp-src").hidden = e.target.value !== "in"; if (rawRows) drawImport(imp); }
    if (e.target.name === "file" && e.target.files[0]) readCsv(imp, e.target.files[0]);
    if (e.target.name === "costsign" && rawRows) drawImport(imp);
    if (e.target.closest(".bk-imp-out")) countImport(imp);
  });
  panels.addEventListener("click", function (e) {
    if (e.target.closest("[data-close]")) { showPanel(open); return; }
    var go = e.target.closest("[data-import]"); if (go) sendImport(go.closest(".bk-imp"), go);
    var all = e.target.closest("[data-all]");
    if (all) { var on = all.getAttribute("data-all") === "1"; [].forEach.call(panels.querySelectorAll(".bk-imp-out input[type=checkbox]"), function (c) { c.checked = on; }); countImport(all.closest(".bk-imp")); }
  });
  acts.addEventListener("click", function (e) { var b = e.target.closest("[data-panel]"); if (b) showPanel(b.getAttribute("data-panel")); });

  /* ── a receipt: a photo is shrunk to a sharp JPEG first (phones take 5–12 MB pictures); a PDF goes as it is ── */
  var readReceipt = function (file) {
    return new Promise(function (ok, no) {
      if (!file) return ok(null);
      var fr = new FileReader();
      if (file.type === "application/pdf") {
        if (file.size > 6e6) return no({ reason: "too_big" });
        fr.onload = function () { ok({ data: String(fr.result), type: "application/pdf" }); };
        fr.onerror = function () { no({ reason: "bad_file" }); };
        return fr.readAsDataURL(file);
      }
      if (!/^image\//.test(file.type)) return no({ reason: "bad_type" });
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement("canvas");
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          var g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          ok({ data: c.toDataURL("image/jpeg", 0.82), type: "image/jpeg" });
        };
        img.onerror = function () { no({ reason: "bad_file" }); };
        img.src = String(fr.result);
      };
      fr.onerror = function () { no({ reason: "bad_file" }); };
      fr.readAsDataURL(file);
    });
  };
  var sendReceipt = function (id, file) {
    return readReceipt(file).then(function (r) { return r ? studio({ action: "expense_receipt", id: id, data: r.data, type: r.type }) : null; });
  };

  panels.addEventListener("submit", function (e) {
    e.preventDefault();
    var f = e.target, kind = f.getAttribute("data-kind"), v = function (n) { var el = f.querySelector("[name=" + n + "]"); return el ? el.value : ""; };
    var x = { date: v("date") || today(), what: v("what").trim() };
    if (!x.what) return;
    if (kind === "drive") { x.miles = Number(v("miles")); x.rate = Number(v("rate")) || irsRate(x.date); if (!(x.miles > 0)) return; }
    else {
      x.amount_cents = Math.round(Number(v("amount")) * 100); x.category = v("category");
      if (!(x.amount_cents > 0)) return;
      if (kind === "income") x.kind = "in";
      if (kind === "expense" && f.querySelector("[name=repeat]").checked) x.repeat = "monthly";
    }
    var file = f.querySelector("[name=receipt]") && f.querySelector("[name=receipt]").files[0];
    var btn = f.querySelector("button[type=submit]"); btn.disabled = true;
    studio({ action: "expense_add", expense: x }).then(function (j) {
      var id = j.ids && j.ids[0];
      if (!id) { say(j.added === 0 ? "That one is already saved." : ""); return; }
      return file ? sendReceipt(id, file).catch(function () { say("Saved, but the receipt didn’t upload. Add it again from the list below."); }) : null;
    }).then(function () { showPanel(open); load(); }, function () { btn.disabled = false; say("That wasn’t saved. Check your connection and try again."); });
  });

  /* ── CSV import ── */
  var rawRows = null;
  var parseCsv = function (text) {
    text = text.replace(/^\uFEFF/, "");
    var first = text.split(/\r?\n/, 1)[0], dl = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ";" : (first.indexOf("\t") >= 0 && first.indexOf(",") < 0 ? "\t" : ",");
    var rows = [], row = [], cell = "", q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; continue; }
      if (ch === '"') q = true;
      else if (ch === dl) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return c.trim(); }); });
  };
  var MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  var pad = function (n) { return String(n).padStart(2, "0"); };
  var parseDate = function (s) {
    s = String(s || "").trim(); var m;
    if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) return m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
    if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) { var y = +m[3] < 100 ? 2000 + +m[3] : +m[3]; return y + "-" + pad(m[1]) + "-" + pad(m[2]); }
    if ((m = s.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4})/)) && MON[m[1].toLowerCase()]) return m[3] + "-" + pad(MON[m[1].toLowerCase()]) + "-" + pad(m[2]);
    if ((m = s.match(/^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})/)) && MON[m[2].toLowerCase()]) return m[3] + "-" + pad(MON[m[2].toLowerCase()]) + "-" + pad(m[1]);
    return "";
  };
  var parseMoney = function (s) {
    s = String(s || "").trim(); if (!s) return null;
    var negative = /^\(.*\)$/.test(s) || /^-/.test(s) || /-$/.test(s) || /\bDR\b/i.test(s);
    var n = Number(s.replace(/[^0-9.]/g, ""));
    if (!isFinite(n) || !/[0-9]/.test(s)) return null;
    return Math.round(n * 100) * (negative ? -1 : 1);
  };
  var GUESS = [
    [/\brent\b|lease|landlord|property management/i, "Rent"],
    [/google.{0,3}ads|facebook|\bmeta\b|instagram|yelp|groupon|vistaprint|canva|tiktok ads|mailchimp/i, "Advertising"],
    [/insur|hiscox|next insur|state farm|geico|allstate|progressive/i, "Insurance"],
    [/edison|\bsce\b|socal ?gas|ladwp|\bdwp\b|water|electric|at&t|verizon|t-mobile|spectrum|comcast|xfinity|internet|wireless/i, "Utilities & phone"],
    [/glossgenius|squarespace|\bwix\b|shopify|adobe|google ?(workspace|one|storage|\*gsuite)|apple\.com|icloud|dropbox|zoom|quickbooks|notion|supabase|cloudflare|resend|twilio|openai|anthropic|claude|github|vagaro|mindbody/i, "Software & subscriptions"],
    [/cosmoprof|sally beauty|dermstore|le ?mieux|skinceuticals|dermalogica|image skincare|eminence|amazon|amzn|target|costco|walmart|bed bath/i, "Supplies"],
    [/staples|office ?depot|usps|ups store|fedex|paper|printing/i, "Office expense"],
    [/board of barbering|barbering and cosmetology|license|permit|city of|county of|cdtfa|franchise tax/i, "Licenses & taxes"],
    [/course|academy|class|training|education|seminar|conference|certification/i, "Education & training"],
    [/uber|lyft|parking|airline|delta|united|southwest|american air|hotel|marriott|hilton|airbnb/i, "Travel"],
    [/restaurant|cafe|coffee|starbucks|doordash|grubhub|uber ?eats|postmates/i, "Meals"],
    [/attorney|law office|cpa|accountant|bookkeep|legalzoom/i, "Legal & professional"],
    [/repair|plumb|electrician|handyman|cleaning service|janitor/i, "Repairs & maintenance"],
    [/monthly fee|service fee|overdraft|wire fee|atm fee|square fee/i, "Bank & card fees"]
  ];
  var guessCat = function (t) { for (var i = 0; i < GUESS.length; i++) if (GUESS[i][0].test(t)) return GUESS[i][1]; return "Other"; };
  var SKIP = /stripe|transfer|xfer|payment thank|autopay|auto pay|credit card payment|card payment|online payment|zelle from|venmo cashout|deposit|refund/i;
  var readCsv = function (imp, file) {
    var out = imp.querySelector(".bk-imp-out");
    if (file.size > 5e6) { out.innerHTML = '<p class="bk-note">That file is over 5 MB. Download a shorter date range.</p>'; return; }
    var fr = new FileReader();
    fr.onload = function () {
      var rows = parseCsv(String(fr.result || "")), h = -1;
      for (var i = 0; i < Math.min(rows.length, 15); i++) if (rows[i].some(function (c) { return /date/i.test(c); })) { h = i; break; }
      if (h < 0) { rawRows = null; out.innerHTML = '<p class="bk-note">Couldn’t find a Date column in that file. Is it a CSV with a header row?</p>'; imp.querySelector("[data-import]").disabled = true; return; }
      var head = rows[h].map(function (c) { return c.trim().toLowerCase(); });
      var find = function (re, not) { for (var k = 0; k < head.length; k++) if (re.test(head[k]) && !(not && not.test(head[k]))) return k; return -1; };
      var pick = function (list) { for (var j = 0; j < list.length; j++) { var k = find(list[j]); if (k >= 0) return k; } return -1; };
      var col = {
        date: find(/^(transaction |trans\.? |posted |posting |payment |sale )?date$/) >= 0 ? find(/^(transaction |trans\.? |posted |posting |payment |sale )?date$/) : find(/date/),
        what: pick([/description/, /payee|merchant/, /memo/, /client|customer|name/, /service|item/, /details|note/]),
        amount: find(/^amount$/) >= 0 ? find(/^amount$/) : find(/amount|total|net|price|paid|gross/, /tax|tip|fee/),
        debit: find(/debit|withdrawal|money out|paid out|charge/),
        credit: find(/credit|deposit|money in|paid in/)
      };
      rawRows = rows.slice(h + 1).map(function (r) {
        var cents = null;
        if (col.debit >= 0 || col.credit >= 0) {
          var d = col.debit >= 0 ? parseMoney(r[col.debit]) : null, c = col.credit >= 0 ? parseMoney(r[col.credit]) : null;
          if (d) cents = -Math.abs(d); else if (c) cents = Math.abs(c); else if (col.amount >= 0) cents = parseMoney(r[col.amount]);
        } else if (col.amount >= 0) cents = parseMoney(r[col.amount]);
        var what = (col.what >= 0 ? r[col.what] : "").replace(/\s+/g, " ").trim();
        if (!what) what = r.filter(function (c, k) { return k !== col.date && k !== col.amount && !parseMoney(c); }).join(" ").replace(/\s+/g, " ").trim().slice(0, 160);
        return { date: parseDate(r[col.date]), what: what.slice(0, 160) || "(no description)", cents: cents };
      }).filter(function (r) { return r.date && r.cents; });
      if (!rawRows.length) { out.innerHTML = '<p class="bk-note">No rows with a date and an amount in that file.</p>'; imp.querySelector("[data-import]").disabled = true; return; }
      var negs = rawRows.filter(function (r) { return r.cents < 0; }).length;
      imp.setAttribute("data-costsign", negs >= rawRows.length / 2 || negs > 0 ? "neg" : "pos");
      drawImport(imp);
    };
    fr.readAsText(file);
  };
  var drawImport = function (imp) {
    var mode = imp.querySelector("[name=mode]").value, out = imp.querySelector(".bk-imp-out");
    var signSel = imp.querySelector("[name=costsign]"), sign = signSel ? signSel.value : imp.getAttribute("data-costsign") || "neg";
    var rows = rawRows.filter(function (r) { return mode === "in" ? r.cents > 0 : sign === "neg" ? r.cents < 0 : r.cents > 0; }).slice(0, 500);
    out.innerHTML = (mode === "out" ? '<label class="bk-imp-sign">Costs in this file are<select name="costsign"><option value="neg"' + (sign === "neg" ? " selected" : "") +
      '>negative amounts (most banks)</option><option value="pos"' + (sign === "pos" ? " selected" : "") + ">positive amounts (some cards, like Amex)</option></select></label>" : "") +
      (rows.length ? '<p class="bk-imp-count"></p><p class="bk-imp-all"><button type="button" class="bk-link" data-all="1">Tick all</button> · <button type="button" class="bk-link" data-all="0">Untick all</button></p>' +
      '<div class="bk-table-wrap bk-imp-wrap"><table class="bk-table bk-imp-table"><thead><tr><th></th><th>Date</th><th>What</th><th>Amount</th>' + (mode === "out" ? "<th>Category</th>" : "") + "</tr></thead><tbody>" +
      rows.map(function (r, i) {
        var skip = mode === "out" ? SKIP.test(r.what) : /stripe/i.test(r.what);
        return '<tr data-i="' + i + '"><td><input type="checkbox" aria-label="Add this row"' + (skip ? "" : " checked") + '></td><td>' + esc(nice(r.date)) + "</td><td>" + esc(r.what) +
          "</td><td>" + m2(Math.abs(r.cents)) + "</td>" + (mode === "out" ? '<td><select aria-label="Category">' + catOptions(guessCat(r.what)) + "</select></td>" : "") + "</tr>";
      }).join("") + "</tbody></table></div>" : '<p class="bk-note">No ' + (mode === "in" ? "money in" : "costs") + " in this file. " + (mode === "out" ? "Try the other setting above." : "") + "</p>");
    imp._rows = rows;
    countImport(imp);
  };
  var countImport = function (imp) {
    var n = imp.querySelectorAll(".bk-imp-out tbody input:checked").length, el = imp.querySelector(".bk-imp-count"), go = imp.querySelector("[data-import]");
    var total = 0;
    [].forEach.call(imp.querySelectorAll(".bk-imp-out tbody tr"), function (tr) { if (tr.querySelector("input").checked) total += Math.abs(imp._rows[+tr.getAttribute("data-i")].cents); });
    if (el) el.textContent = n + " of " + imp.querySelectorAll(".bk-imp-out tbody tr").length + " rows ticked · " + m2(total) + ". Anything already saved is skipped.";
    go.disabled = !n; go.textContent = n ? "Add " + n : "Add";
  };
  var sendImport = function (imp, btn) {
    var mode = imp.querySelector("[name=mode]").value, src = imp.querySelector("[name=src]").value, list = [];
    [].forEach.call(imp.querySelectorAll(".bk-imp-out tbody tr"), function (tr) {
      if (!tr.querySelector("input").checked) return;
      var r = imp._rows[+tr.getAttribute("data-i")], sel = tr.querySelector("select");
      list.push(mode === "in" ? { kind: "in", date: r.date, what: r.what, category: src, amount_cents: Math.abs(r.cents) }
        : { date: r.date, what: r.what, category: sel ? sel.value : "Other", amount_cents: Math.abs(r.cents) });
    });
    if (!list.length) return;
    btn.disabled = true; btn.textContent = "Adding…";
    var added = 0, chunks = [];
    for (var i = 0; i < list.length; i += 400) chunks.push(list.slice(i, i + 400));
    chunks.reduce(function (p, c) { return p.then(function () { return studio({ action: "expense_add", expenses: c }).then(function (j) { added += j.added || 0; }); }); }, Promise.resolve())
      .then(function () {
        rawRows = null; showPanel(open);
        say("Added " + added + (list.length - added ? " (" + (list.length - added) + " were already saved)" : "") + ".");
        load(true);
      }, function () { btn.disabled = false; countImport(imp); say("The import stopped partway (" + added + " added). Check your connection and press Add again: rows already saved are skipped."); });
  };

  /* ── draw ── */
  var line = function (name, sub, v, sign) {
    return '<li><span class="bk-ln">' + esc(name) + (sub ? "<small>" + esc(sub) + "</small>" : "") + '</span><span class="bk-lv">' + (v == null ? "—" : (sign || "") + m2(v)) + "</span></li>";
  };
  var qName = function (q) { return "Q" + q.slice(-1) + " " + q.slice(0, 4); };
  var paint = function () {
    var d = data, I = d.in, O = d.out;
    if (d.categories) CATS = d.categories;
    if (d.income_sources) SRC = d.income_sources;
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
    if (O.card_fees_from !== "stripe") notes.push("Stripe couldn’t be read just now, so card fees are <strong>estimated</strong> at 2.9% + 30¢ a card payment, and refunds and payouts aren’t shown.");
    if (d.missing_cost.length) notes.push("<strong>" + d.missing_cost.length + (d.missing_cost.length === 1 ? " product sold has" : " products sold have") + " no cost in Inventory</strong>, so profit is higher than it really is: " +
      d.missing_cost.slice(0, 8).map(function (x) { return esc(x.name) + " (" + x.qty + " sold)"; }).join(", ") + (d.missing_cost.length > 8 ? ", …" : "") +
      '. <a href="#/tool/inventory">Add costs in Inventory</a>.');
    if (!I.outside) notes.push("Money taken in GlossGenius, cash, Venmo or Zelle isn’t here until you add it: <strong>+ Income</strong>, or <strong>Import CSV</strong> with a GlossGenius export.");
    if (noExp) notes.push("No costs logged in these dates. Add rent, supplies and ads with <strong>+ Expense</strong>, or <strong>Import CSV</strong> with a bank or card statement, so profit is real.");
    if (d.payouts && d.payouts.problems) notes.push("<strong>" + d.payouts.problems + (d.payouts.problems === 1 ? " Stripe payout" : " Stripe payouts") + " didn’t reach your bank</strong> (failed or cancelled). <a href=\"#\" data-go=\"bank\">See Bank</a>, and check your bank details in Stripe.");
    $("bk-notes").innerHTML = notes.map(function (n) { return '<p class="bk-note">' + n + "</p>"; }).join("");

    var cats = Object.keys(O.expenses_by_cat), srcs = Object.keys(I.outside_by_src || {});
    $("bk-split").innerHTML =
      '<div class="bk-col"><h3>Coming in</h3><ul>' +
        line("Services", "visits and services sold at the studio", I.services) +
        line("Products", "online, at the studio and at visits, after discounts", I.products) +
        line("Membership dues", "every monthly charge", I.memberships) +
        line("Gift certificates", "bought (used ones aren’t counted again)", I.gifts) +
        line("Cancellation & no-show fees", "", I.fees) +
        line("Shipping charged", "on online orders", I.shipping) +
        (srcs.length ? srcs.map(function (s) { return line(s, "outside the website, logged by you", I.outside_by_src[s]); }).join("")
          : '<li class="bk-empty"><span class="bk-ln">Outside the website<small>GlossGenius, cash, Venmo: none logged</small></span><span class="bk-lv">—</span></li>') +
      '</ul><p class="bk-total"><span>Total in</span><span>' + m2(I.total) + "</span></p>" +
      '<p class="bk-aside">Not in Money in: tips ' + m2(d.aside.tips) + " (taxable, added in the tax summary) · sales tax collected " + m2(d.aside.sales_tax) + " (owed to the state)</p></div>" +
      '<div class="bk-col bk-col--out"><h3>Going out</h3><ul>' +
        line("Card fees", O.card_fees_from === "stripe" ? "from Stripe" : "estimated", O.card_fees, "−") +
        line("Products sold, at your cost", d.aside.products_sold + " sold · cost from Inventory", O.product_cost, "−") +
        line("Postage & packing", d.aside.packages + (d.aside.packages === 1 ? " package shipped" : " packages shipped"), O.postage, "−") +
        (cats.length ? cats.map(function (c) { return line(c, c === "Car & mileage" && O.miles ? O.miles + " miles" : "your costs", O.expenses_by_cat[c], "−"); }).join("")
          : '<li class="bk-empty"><span class="bk-ln">Your costs<small>none logged in these dates</small></span><span class="bk-lv">—</span></li>') +
      '</ul><p class="bk-total"><span>Total out</span><span>−' + m2(O.total).replace("−", "") + "</span></p>" +
      (O.card_fees_from === "stripe" ? '<p class="bk-aside">Refunds in these dates: ' + m2(O.refunds) + ". Not taken off again: refunded orders and refunded deposits are already left out of Money in.</p>" : "") +
      (d.aside.resale_cents ? '<p class="bk-aside">Retail stock bought in these dates: ' + m2(d.aside.resale_cents) + ". Not counted now: each product’s cost counts when it sells.</p>" : "") + "</div>";

    /* taxes */
    var T = d.tax;
    if (T) {
      var qRows = T.quarters.map(function (q) {
        var mark = q.open ? " (so far)" : q.part ? " (part)" : "";
        return "<tr><td>" + esc(qName(q.quarter)) + '<small class="bk-sm">' + esc(mark) + "</small></td><td>" + m2(q.sales_tax_cents) + "</td><td>" + esc(nice(q.sales_tax_due)) +
          "</td><td>" + m2(q.set_aside_cents) + "</td><td>" + esc(nice(q.estimated_tax_due)) + "</td></tr>";
      }).join("");
      taxEl.innerHTML = '' +
        '<div class="bk-tax-top"><div class="bk-tile bk-tile--flag"><div class="bk-tv">' + m0(T.set_aside_cents) + '</div><div class="bk-tl">Set aside for income tax</div></div>' +
        '<div class="bk-tile"><div class="bk-tv">' + m0(d.aside.sales_tax) + '</div><div class="bk-tl">Sales tax collected, owed to the state</div></div>' +
        '<form class="bk-rate" id="bk-rate"><label for="bk-rate-in">Share of profit to set aside</label><div class="bk-rate-row"><input id="bk-rate-in" type="number" name="rate" min="0" max="60" step="0.5" value="' + esc(T.rate) + '" inputmode="decimal"><span>%</span>' +
        '<button type="submit" class="bk-export bk-export--ghost">Save</button></div>' +
        '<p class="bk-hint">' + esc(T.rate) + "% of " + m0(T.net_cents) + " taxable profit (profit plus tips). 25–30% covers self-employment and income tax for many " +
        "sole owners; your accountant can give you your own number.</p></form></div>" +
        '<div class="bk-table-wrap"><table class="bk-table"><thead><tr><th>Quarter</th><th>Sales tax collected</th><th>State return due</th><th>Income tax to set aside</th><th>IRS estimated payment due</th></tr></thead><tbody>' +
        qRows + "</tbody></table></div>" +
        '<p class="bk-aside">Sales tax: the California return (CDTFA) for each quarter is due the last day of the next month, if you file quarterly. Estimated income tax: IRS Form 1040-ES; ' +
        "California’s are due on most of the same days. A due date on a weekend moves to the next weekday.</p>" +
        '<details class="bk-sched"><summary>Schedule C summary for these dates</summary><div class="bk-table-wrap"><table class="bk-table"><thead><tr><th>Line</th><th>What</th><th>Amount</th></tr></thead><tbody>' +
        "<tr><td>1</td><td>Gross receipts (includes " + m2(d.aside.tips) + " tips; not sales tax)</td><td>" + m2(T.gross_cents) + "</td></tr>" +
        "<tr><td>Part III</td><td>Cost of goods sold (products, at your cost)</td><td>" + neg2(T.cogs_cents) + "</td></tr>" +
        T.lines.map(function (l) { return "<tr><td>" + esc(l.line) + "</td><td>" + esc(l.name) + (l.note ? '<small class="bk-sm">' + esc(l.note) + "</small>" : "") + "</td><td>" + neg2(l.cents) + "</td></tr>"; }).join("") +
        '<tr class="bk-sched-net"><td>31</td><td>Net profit (estimate)</td><td>' + m2(T.net_cents) + "</td></tr></tbody></table></div>" +
        '<p class="bk-aside">A guide to hand your accountant, not a filed return. The Download tax CSV has every line with its Schedule C line.</p></details>';
    } else taxEl.innerHTML = "";

    /* payouts: what Stripe sent to the bank, ticked off as she finds each one */
    var P = d.payouts;
    if (!P) bankEl.innerHTML = '<h3 class="bk-sec-h">Payouts to your bank</h3><p class="bk-aside">Stripe couldn’t be read just now, so payouts aren’t shown. Try again in a minute.</p>';
    else {
      var seen = P.list.filter(function (p) { return p.checked; }).length;
      var stName = { paid: "Arrived", in_transit: "On its way", pending: "Pending", failed: "Failed", canceled: "Cancelled" };
      bankEl.innerHTML = '<h3 class="bk-sec-h">Payouts to your bank</h3>' +
        (P.list.length ? '<p class="bk-aside bk-pay-sum">' + P.list.length + (P.list.length === 1 ? " payout, " : " payouts, ") + m2(P.total_cents) + " in these dates · " + seen + " of " + P.list.length +
          " ticked as in your bank. Tick each one when you see it on your bank statement.</p>" +
          '<ul class="bk-pay">' + P.list.map(function (p) {
            var bad = p.status === "failed" || p.status === "canceled";
            return '<li class="' + (bad ? "is-bad" : "") + '"><label><input type="checkbox" data-po="' + esc(p.id) + '"' + (p.checked ? " checked" : "") + (bad ? " disabled" : "") + "> " +
              '<span class="bk-ln">' + esc(nice(p.arrival)) + "<small>" + esc(stName[p.status] || p.status) + (p.bank ? " · " + esc(p.bank) : "") + '</small></span></label><span class="bk-lv">' + m2(p.amount_cents) + "</span></li>";
          }).join("") + "</ul>"
          : '<p class="bk-aside">No Stripe payouts land in these dates.</p>');
    }

    /* also good to know: gift certificates owed, the shelf at cost */
    var G = d.gifts_owed, S = d.stock;
    moreEl.innerHTML = '<h3 class="bk-sec-h">Also good to know</h3><div class="bk-tiles bk-tiles--3">' +
      (G ? '<div class="bk-tile"><div class="bk-tv">' + m0(G.sold_cents) + '</div><div class="bk-tl">Gift certificates sold and not used yet (' + G.sold + "). Already counted as money in; still owed in visits.</div></div>" : "") +
      (G && G.bonus ? '<div class="bk-tile"><div class="bk-tv">' + m0(G.bonus_cents) + '</div><div class="bk-tl">Free bonus certificates not used yet (' + G.bonus + "). Will lower future visits.</div></div>" : "") +
      (S ? '<div class="bk-tile"><div class="bk-tv">' + m0(S.value_cents) + '</div><div class="bk-tl">Products on your shelf now, at your cost (' + S.units + " units)" +
        (S.no_cost.length ? ". " + S.no_cost.length + " in stock have no cost in Inventory." : "") + "</div></div>" : "") + "</div>" +
      '<p class="bk-aside">Gift certificates and stock are as of today, whatever dates are picked. Ask your accountant whether to count gift certificates when they’re sold or when they’re used.</p>';

    var c = function (n) { return n ? m0(n) : "—"; }, neg = function (n) { return n ? "−" + m0(n).replace("−", "") : "—"; };
    $("bk-table").innerHTML = "<thead><tr><th>Month</th><th>Services</th><th>Products</th><th>Dues</th><th>Gifts</th><th>Fees &amp; shipping</th><th>Outside the site</th>" +
      "<th>Card fees</th><th>Product cost &amp; postage</th><th>Expenses</th><th>Profit</th></tr></thead><tbody>" +
      d.months.map(function (m) {
        return "<tr><td>" + esc(monthName(m.month)) + "</td><td>" + c(m.services) + "</td><td>" + c(m.products) + "</td><td>" + c(m.memberships) + "</td><td>" + c(m.gifts) +
          "</td><td>" + c(m.fees_in + m.shipping) + "</td><td>" + c(m.outside) + "</td><td>" + neg(m.card_fees) + "</td><td>" + neg(m.product_cost + m.postage) + "</td><td>" + neg(m.expenses) +
          '</td><td class="bk-net' + (m.profit < 0 ? " is-neg" : "") + '">' + m0(m.profit) + "</td></tr>";
      }).join("") + "</tbody>";

    /* her entries */
    var ents = d.entries || d.expenses, rep = d.repeating || [];
    var row = function (e, monthlyList) {
      var inc = e.kind === "in";
      var sub = (monthlyList ? "Every month on the " + (+e.date.slice(8, 10)) + ", since " + nice(e.date) : nice(e.date)) + " · " + e.category +
        (inc ? " · income" : e.resale ? " · not counted until sold" : " · line " + e.line) + (e.miles ? " · " + e.miles + " mi × " + e.rate + "¢" : "") + (!monthlyList && e.repeat ? " · monthly" : "");
      return '<li><span class="bk-ln">' + esc(e.what) + "<small>" + esc(sub) + "</small></span>" +
        '<span class="bk-lv' + (inc ? " is-in" : "") + '">' + (inc ? "+" + m2(e.amount_cents) : neg2(e.amount_cents)) + "</span>" +
        '<span class="bk-ent-acts">' +
          (e.receipt_url ? '<a class="bk-exp-del bk-has" href="' + esc(e.receipt_url) + '" target="_blank" rel="noopener">Receipt ✓</a>'
            : '<label class="bk-exp-del bk-rcpt">+ Receipt<input type="file" accept="image/*,application/pdf" data-rcpt="' + esc(e.id) + '" hidden></label>') +
          (e.repeat && monthlyList ? '<button type="button" class="bk-exp-del" data-stop="' + esc(e.id) + '">Stop</button>' : "") +
          '<button type="button" class="bk-exp-del" data-del="' + esc(e.id) + '" data-rep="' + (e.repeat ? 1 : 0) + '" aria-label="Remove ' + esc(e.what) + '">Remove</button>' +
        "</span></li>";
    };
    var FIL = [["all", "All"], ["out", "Costs"], ["in", "Income"], ["drive", "Drives"], ["monthly", "Every month"]];
    var keep = function (e) { return filter === "all" || (filter === "out" && e.kind !== "in" && !e.miles) || (filter === "in" && e.kind === "in") || (filter === "drive" && e.miles); };
    var shown = ents.filter(keep);
    $("bk-exps").innerHTML = '<div class="bk-fil" role="group" aria-label="Show">' + FIL.map(function (f) {
        return '<button type="button" class="bk-chip" data-fil="' + f[0] + '" aria-pressed="' + (filter === f[0]) + '">' + f[1] + "</button>"; }).join("") + "</div>" +
      (filter === "monthly" ? (rep.length ? '<ul class="bk-exp-list">' + rep.map(function (e) { return row(e, true); }).join("") + "</ul>"
          : '<p class="bk-aside">Nothing repeats yet. Tick <strong>Every month</strong> when you add rent, software or insurance, and it’s added each month for you.</p>')
        : shown.length ? '<ul class="bk-exp-list">' + shown.map(function (e) { return row(e, false); }).join("") + "</ul>"
          : '<p class="bk-aside">Nothing here in these dates. Use <strong>+ Expense</strong>, <strong>+ Income</strong>, <strong>+ Drive</strong> or <strong>Import CSV</strong> at the top.</p>');
    tabCounts = { entries: { n: ents.length || "" }, bank: d.payouts && d.payouts.list.length ? { n: d.payouts.problems ? "!" : d.payouts.list.filter(function (p) { return !p.checked; }).length || "✓", bad: !!d.payouts.problems } : null };
    drawTabs(tabCounts);
  };

  var load = function (quiet) {
    if (!studioKey()) { say("Sign in to Studio (Account) to see your books."); return; }
    var r = range(), k = r.join("|");
    asked = k;
    if (!quiet) say("Loading your books…");
    studio({ action: "books", from: r[0], to: r[1] }).then(function (j) {
      if (asked !== k) return;
      data = j; if (!quiet) say(""); paint();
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
  $("bk-exps").addEventListener("click", function (e) {
    var fb = e.target.closest("[data-fil]");
    if (fb) { filter = fb.getAttribute("data-fil"); paint(); return; }
    var b = e.target.closest("[data-del]");
    if (b) {
      if (!window.confirm(b.getAttribute("data-rep") === "1" ? "Remove this, every month of it, past months too? To keep the months so far, press Stop instead." : "Remove this entry?")) return;
      b.disabled = true;
      studio({ action: "expense_delete", id: b.getAttribute("data-del") }).then(function () { load(true); }, function () { b.disabled = false; say("Couldn’t remove it just now. Try again."); });
      return;
    }
    var s = e.target.closest("[data-stop]");
    if (s) {
      if (!window.confirm("Stop this after today? The months so far stay in your books.")) return;
      s.disabled = true;
      studio({ action: "expense_stop", id: s.getAttribute("data-stop"), until: today() }).then(function () { load(true); }, function () { s.disabled = false; say("Couldn’t stop it just now. Try again."); });
    }
  });
  $("bk-exps").addEventListener("change", function (e) {
    var inp = e.target.closest("[data-rcpt]"); if (!inp || !inp.files[0]) return;
    say("Uploading the receipt…");
    sendReceipt(inp.getAttribute("data-rcpt"), inp.files[0]).then(function () { say("Receipt saved ✓"); load(true); },
      function (er) { say(er && er.reason === "too_big" ? "That file is too big (6 MB at most)." : er && er.reason === "bad_type" ? "Use a photo or a PDF." : "The receipt didn’t upload. Try again."); });
  });
  card.addEventListener("submit", function (e) {
    if (e.target.id !== "bk-rate") return;
    e.preventDefault();
    var v = Number(e.target.querySelector("[name=rate]").value);
    if (!(v >= 0 && v <= 60)) return;
    studio({ action: "books_settings", tax_rate: v }).then(function () { load(true); }, function () { say("Couldn’t save that just now. Try again."); });
  });
  bankEl.addEventListener("change", function (e) {
    var c = e.target.closest("[data-po]"); if (!c) return;
    studio({ action: "books_settings", payout: c.getAttribute("data-po"), checked: c.checked }).then(function () { load(true); },
      function () { c.checked = !c.checked; say("Couldn’t save that tick just now. Try again."); });
  });
  $("bk-csv").addEventListener("click", function () {
    if (!data) return;
    var btn = this, label = "Download tax CSV";
    var q = function (v) { v = String(v == null ? "" : v); if (/^[=+\-@]/.test(v)) v = "'" + v; return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var dol = function (c) { return ((c || 0) / 100).toFixed(2); };
    var rows = [["Date", "Type", "Who", "What", "Schedule C line", "Money in", "Money out", "Sales tax collected", "Tip"].join(",")].concat(data.lines.map(function (l) {
      return [l.date, l.type, l.who, l.what, l.line || "", dol(l.in_cents), dol(l.out_cents), dol(l.tax_cents), dol(l.tip_cents)].map(q).join(",");
    }));
    var name = "lumevina-books-" + data.from + "-to-" + data.to + ".csv", text = rows.join("\r\n") + "\r\n";
    var done = function (t) { btn.textContent = t; setTimeout(function () { btn.textContent = label; }, 3200); };
    if (window.LumevinaSave) window.LumevinaSave.file(name, text, "text/csv").then(function () { done("Saved ✓"); }, function () { done("Can’t save here"); });
  });

  document.addEventListener("lumevina:studio-key", function () { sendOld().then(function () { load(); }); });
  document.addEventListener("lumevina:books", function () { if (data) load(true); });
  sendOld().then(function () { load(); });
})();
