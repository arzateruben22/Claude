/* Lumevina — dashboard: Website text (Dec 2 2026)
 * Lists every block of words she can change (js/site-text.js finds them in the real home page), with her current
 * wording, and saves her changes for the website (functions/studio → site_text_set).
 */
(function () {
  "use strict";
  var T = window.LumevinaSiteText, card = document.getElementById("site-text-card");
  if (!T || !card || !window.fetch || !window.DOMParser) return;
  var list = card.querySelector(".stx-list"), msg = card.querySelector(".stx-msg"), filter = card.querySelector(".stx-filter");
  var el = function (tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  var texts = T.read();
  var originals = {};

  var paint = function (blocks) {
    list.textContent = "";
    var q = (filter.value || "").toLowerCase();
    blocks.forEach(function (b) {
      if (q && b.label.toLowerCase().indexOf(q) === -1) return;
      var row = el("div", "stx-row"), lab = el("label", "stx-label", b.label);
      var box = el(b.kind === "rich" ? "textarea" : "input", "stx-input");
      if (b.kind === "rich") box.rows = Math.min(10, Math.max(3, Math.ceil((texts[b.key] || originals[b.key]).length / 70)));
      else box.type = "text";
      box.value = Object.prototype.hasOwnProperty.call(texts, b.key) ? texts[b.key] : originals[b.key];
      var bar = el("div", "stx-bar"), save = el("button", "bk-export", "Save"), back = el("button", "crm-plan-btn", "Original wording");
      save.type = back.type = "button";
      back.hidden = !Object.prototype.hasOwnProperty.call(texts, b.key);
      save.addEventListener("click", function () {
        var v = box.value.trim();
        if (!v || v === originals[b.key]) delete texts[b.key]; else texts[b.key] = v;
        msg.textContent = "Saving…";
        T.save(texts).then(function (ok) { msg.textContent = ok ? (T.live ? "Saved. The website shows it now." : "Saved on this device (demo).") : "Didn't save. Check the connection and try again."; back.hidden = !Object.prototype.hasOwnProperty.call(texts, b.key); });
      });
      back.addEventListener("click", function () {
        delete texts[b.key]; box.value = originals[b.key];
        T.save(texts).then(function (ok) { msg.textContent = ok ? "The original wording is back." : "Didn't save. Check the connection and try again."; back.hidden = true; });
      });
      bar.append(save, back);
      row.append(lab, box, bar);
      list.appendChild(row);
    });
  };

  fetch("index.html", { cache: "no-store" }).then(function (r) { return r.text(); }).then(function (html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var blocks = T.blocks(doc);
    blocks.forEach(function (b) { originals[b.key] = T.toText(b); });
    paint(blocks);
    filter.addEventListener("input", function () { paint(blocks); });
  }, function () { msg.textContent = "Couldn't load the website's text. Refresh to try again."; });
})();
