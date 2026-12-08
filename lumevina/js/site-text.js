/* Lumevina — Evelyn's website text (Dec 2 2026)
 *
 * The blocks of words she can change from Studio (Settings → Website text): the line under the home page's
 * heading, the About section's heading and three paragraphs, and every FAQs & Policies question and answer
 * that's plain words (an answer with its own buttons or live parts, like the hours, stays as built).
 *
 * Her wording is the site_settings row "site_text": { key: text }. Text is written simply:
 *   a blank line starts a new paragraph · a line starting "- " is a bullet · **bold** · [words](link)
 *
 * The website applies hers on load; the dashboard (js/studio-site-text.js) reads the real page to list the
 * blocks and their current words, and saves through functions/studio → site_text_set.
 */
(function () {
  "use strict";
  var SHOP = (window.LUMEVINA_CONFIG && window.LUMEVINA_CONFIG.shop) || {};
  var LIVE = /^https:\/\//.test(SHOP.supabase || "") && !!SHOP.key;
  var base = LIVE ? SHOP.supabase.replace(/\/$/, "") : "";
  var KEY = "lumevina_site_text";

  var slug = function (t) { return String(t).toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40); };
  var SIMPLE = /^(P|UL|OL|LI|STRONG|B|EM|I|A|BR)$/;
  var simple = function (el) {
    var ok = true;
    el.querySelectorAll("*").forEach(function (n) { if (!SIMPLE.test(n.tagName) || n.className && /only-|faq-hours/.test(n.className)) ok = false; });
    return ok;
  };

  /* the blocks she can edit, found in a page (the live one, or index.html read by the dashboard) */
  var blocks = function (doc) {
    var out = [];
    var add = function (key, label, el, kind) { if (el) out.push({ key: key, label: label, el: el, kind: kind }); };
    add("hero.sub", "Home page: the line under the heading", doc.querySelector(".hero-sub"), "rich");
    var about = doc.querySelector("#about");
    if (about) {
      add("about.title", "About: heading", about.querySelector("h2"), "plain");
      about.querySelectorAll(".spa-slide").forEach(function (s, i) {
        var label = s.querySelector(".spa-slide-label"), p = s.querySelector("p:not(.spa-slide-label)");
        add("about." + (i + 1) + ".label", "About: " + (label ? label.textContent : "slide " + (i + 1)) + " (title)", label, "plain");
        add("about." + (i + 1), "About: " + (label ? label.textContent : "slide " + (i + 1)), p, "rich");
      });
    }
    doc.querySelectorAll("#faq details.policy, .fp-list details.policy").forEach(function (d) {
      var sum = d.querySelector("summary"), body = d.querySelector(".policy-body");
      if (!sum) return;
      var q = (sum.firstChild && sum.firstChild.nodeType === 3 ? sum.firstChild.textContent : sum.textContent).trim();
      var k = "faq." + slug(d.getAttribute("data-text-key") || q);
      d.setAttribute("data-text-key", d.getAttribute("data-text-key") || q);
      add(k + ".q", "FAQ: " + q + " (question)", sum, "summary");
      if (body && simple(body)) add(k + ".a", "FAQ: " + q + " (answer)", body, "rich");
    });
    return out;
  };

  /* the page's words → her simple text */
  var inline = function (n) {
    var s = "";
    n.childNodes.forEach(function (c) {
      if (c.nodeType === 3) s += c.textContent.replace(/\s+/g, " ");
      else if (/^(STRONG|B)$/.test(c.tagName)) s += "**" + inline(c).trim() + "**";
      else if (c.tagName === "A") s += "[" + inline(c).trim() + "](" + c.getAttribute("href") + ")";
      else if (c.tagName === "BR") s += "\n";
      else s += inline(c);
    });
    return s;
  };
  var toText = function (b) {
    if (b.kind === "summary") return (b.el.firstChild && b.el.firstChild.nodeType === 3 ? b.el.firstChild.textContent : b.el.textContent).trim();
    if (b.kind === "plain") return b.el.textContent.replace(/\s+/g, " ").trim();
    var parts = [];
    var kids = b.el.querySelector("p, ul, ol") ? b.el.children : [b.el];
    [].forEach.call(kids, function (c) {
      if (/^(UL|OL)$/.test(c.tagName)) parts.push([].map.call(c.querySelectorAll("li"), function (li) { return "- " + inline(li).trim(); }).join("\n"));
      else parts.push(inline(c).replace(/ *\n */g, "\n").trim());
    });
    return parts.filter(Boolean).join("\n\n");
  };

  /* her simple text → the page (safe: only text, bold, links and lists) */
  var esc = function (t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); };
  var safeHref = function (h) { return /^(https?:\/\/|#|mailto:|tel:)/i.test(h) ? h : "#"; };
  var inl = function (t) {
    return esc(t)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_m, w, h) { var u = safeHref(h.replace(/&amp;/g, "&")); return '<a class="inline-link" href="' + esc(u) + '"' + (/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : "") + ">" + w + "</a>"; })
      .replace(/\n/g, "<br>");
  };
  var render = function (b, text) {
    if (b.kind === "summary") { if (b.el.firstChild && b.el.firstChild.nodeType === 3) b.el.firstChild.textContent = text + "\n"; return; }
    if (b.kind === "plain") { b.el.textContent = text; return; }
    var paras = String(text).trim().split(/\n\s*\n/);
    if (b.el.tagName === "P") { b.el.innerHTML = paras.map(inl).join("<br><br>"); return; }
    b.el.innerHTML = paras.map(function (p) {
      var lines = p.split("\n");
      if (lines.every(function (l) { return /^\s*- /.test(l); })) return "<ul>" + lines.map(function (l) { return "<li>" + inl(l.replace(/^\s*- /, "")) + "</li>"; }).join("") + "</ul>";
      return "<p>" + inl(p) + "</p>";
    }).join("");
  };

  var read = function () { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  var apply = function (texts) {
    texts = texts || read();
    blocks(document).forEach(function (b) {
      if (!Object.prototype.hasOwnProperty.call(texts, b.key)) return;
      if (b.original == null) b.original = b.el.innerHTML;
      render(b, texts[b.key]);
    });
  };

  /* saved through js/synced.js (Dec 8 2026): one save at a time, newest last, a change not yet on the server is never
     replaced, and the dashboard's editor always starts from the newest copy (it used to save a stale snapshot) */
  var onSite = !(document.body && document.body.hasAttribute("data-no-site-text"));
  var sync = window.LumevinaSync ? window.LumevinaSync({
    key: KEY, row: "site_text", read: read,
    body: function (t) { return { action: "site_text_set", value: t }; },
    onLoad: function (v) {
      try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode */ }
      if (onSite) apply(v);
      document.dispatchEvent(new CustomEvent("lumevina:site-text"));
    }
  }) : null;
  window.LumevinaSiteText = { blocks: blocks, toText: toText, render: render, read: read, live: LIVE,
    /* one block's wording (null = back to the original), merged into the newest copy, then saved */
    set: function (key, text) {
      var t = read();
      if (text == null || text === "") delete t[key]; else t[key] = text;
      try { localStorage.setItem(KEY, JSON.stringify(t)); } catch (e) { /* private mode */ }
      if (!sync) return Promise.resolve(true);
      return sync.saved().then(function (st) { return st === "saved"; });
    },
    save: function (texts) {
      try { localStorage.setItem(KEY, JSON.stringify(texts)); } catch (e) { /* private mode */ }
      if (!sync) return Promise.resolve(true);
      return sync.saved().then(function (st) { return st === "saved"; });
    }
  };

  /* the website: hers on load (the dashboard reads the newest copy for its editor) */
  if (onSite) apply();
  if (sync) sync.load();
})();
