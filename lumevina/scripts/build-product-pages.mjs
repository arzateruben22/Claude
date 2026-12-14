// Lumevina — a page of its own for every product on the shelf, for Google and for sharing (Dec 9 2026).
//
//   node scripts/build-product-pages.mjs --site https://lumevina.com      (from lumevina/)
//   → shop/<brand>-<product>/index.html   one per live product   (lumevina.com/shop/face-reality-11-l-mandelic-serum/)
//   → shop/index.html                      every product, by brand, each linking to its page
//   → sitemap.xml                          the home page, the shop, every product page
//
// Each page is the home page's own frame — its <head>, header, menu, footer, cart, checkout and the same scripts,
// copied from index.html as it is when this runs — with only <main> swapped for the product. So the look, the cart,
// checkout and Apple Pay are the very same code as on the home page, never a second copy to drift. <base href="/">
// keeps every relative path (css/, js/, img/, the catalog's photos) and the menu's #links pointing at the home page.
//
// What a search engine reads is written into the HTML here (name, brand, photo, Evelyn's description, when to use
// it, who it's for, ingredients, price, Product + BreadcrumbList structured data). js/product-page.js then makes the
// price, availability and the button live from the same stock the shop uses (js/inventory.js), so the page and the
// shop never disagree. Run again whenever the catalog or index.html changes; nothing else reads these files.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const site = (args[args.indexOf("--site") + 1] || "").replace(/\/$/, "");
if (!/^https:\/\//.test(site)) { console.error("usage: node scripts/build-product-pages.mjs --site https://<her domain>"); process.exit(1); }

globalThis.window = {};
await import(path.join(root, "js/catalog.js"));
await import(path.join(root, "js/product-details.js"));
const CAT = globalThis.window.LUMEVINA_CATALOG;
const { ARTICLES, AUTHOR } = await import("./journal-articles.mjs");
const DETAILS = globalThis.window.LUMEVINA_PRODUCT_DETAILS || {};

const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const slugify = (s) => String(s).toLowerCase().replace(/&/g, " and ").replace(/%/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const money = (n) => "$" + (Math.round(n * 100) % 100 ? Number(n).toFixed(2) : String(Math.round(n)));
const jsonLd = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`;
const BRAND_KEY = { "Face Reality": "fr", "GlyMed Plus": "gm", "Mixi Skincare": "mx", "Circadia": "ci", "Factor Five": "ff", "KRX": "krx", "Dermathod": "dm", "SIV": "siv" };
const strength = (name) => { const m = /^(\d+(?:\.\d+)?%)\s+(.+)$/.exec(name); return m ? { big: m[1], rest: m[2] } : null; };

// the products a client can buy: not hidden, not a draft, not the online consult (a service, booked from Services)
const live = CAT.products.filter((p) => !p.hidden && !p.draft && p.kind !== "consult" && p.price > 0);
// the name as people say it: "Dermathod Med Shield", never "Dermathod Dermathod Med Shield"
const full = (p) => (p.name.toLowerCase().startsWith(p.brand.toLowerCase()) ? p.name : `${p.brand} ${p.name}`);
const slugOf = (p) => slugify(full(p));
const seen = new Map();
for (const p of live) {
  const s = slugOf(p);
  if (seen.has(s)) { console.error(`two products would share /shop/${s}/: ${seen.get(s)} and ${p.id}`); process.exit(1); }
  seen.set(s, p.id);
}

// ── the home page's frame ──
const home = fs.readFileSync(path.join(root, "index.html"), "utf8");
const mainAt = home.indexOf("\n  <main>"), mainEnd = home.indexOf("</main>");
const headEnd = home.indexOf("</head>");
if (mainAt < 0 || mainEnd < 0 || headEnd < 0) { console.error("index.html: <main> or </head> not found"); process.exit(1); }
// off the home page the logo goes home (on the home page it glides back to the top: js/main.js)
const before = home.slice(0, mainAt).replace('<a class="nav-brand" href="#top">', '<a class="nav-brand" href="./" aria-label="Lumevina Aesthetics Spa, home">'),
  after = home.slice(mainEnd + "</main>".length);
if (!before.includes('class="nav-brand" href="./"')) { console.error("index.html: the nav logo link is missing"); process.exit(1); }

// <head>: the page's own title, description, share card and canonical address; everything else stays the home page's
const frameHead = (o) => {
  let h = before;
  const swap = (re, to, what) => { if (!re.test(h)) { console.error(`index.html: ${what} not found`); process.exit(1); } h = h.replace(re, to); };
  swap(/<meta charset="UTF-8">/, `<meta charset="UTF-8">\n  <base href="/">`, "charset");
  swap(/<title>[^<]*<\/title>/, `<title>${esc(o.title)}</title>`, "title");
  swap(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(o.description)}">`, "description");
  swap(/<meta property="og:type" content="[^"]*">/, `<meta property="og:type" content="${o.ogType || "website"}">`, "og:type");
  swap(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(o.title)}">`, "og:title");
  swap(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(o.description)}">`, "og:description");
  swap(/<meta property="og:image" content="[^"]*">/, `<meta property="og:image" content="${esc(o.image)}">`, "og:image");
  h = h.replace(/\n\s*<meta property="og:image:width" content="[^"]*">\n\s*<meta property="og:image:height" content="[^"]*">/, "");
  // a skin guide loads its own stylesheet (css/journal.css) and its reading face early; every other page is as it was
  const sheet = o.journal
    ? `  <link rel="preload" href="fonts/newsreader-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>\n  <link rel="stylesheet" href="css/journal.css?v=20261211mag1">\n`
    : `  <link rel="stylesheet" href="css/product-page.css?v=20261214arc">\n`;
  const extra = `  <link rel="canonical" href="${esc(o.url)}">\n  <meta property="og:url" content="${esc(o.url)}">\n` +
    sheet + (o.ld || []).map((x) => "  " + jsonLd(x) + "\n").join("");
  return h.replace("</head>", extra + "</head>");
};
const frameTail = (pageScript) => after.replace("</body>", `  <script src="js/product-page.js?v=20261209share"></script>\n${pageScript || ""}</body>`);

// the Journal's guides that talk about a product (its page links to them)
const guidesFor = (p) => ARTICLES.filter((a) => a.products.includes(p.id));

// ── one product ──
const picture = (p, eager) => {
  const st = strength(p.name);
  return `<span class="sh-label pd-label sh-${BRAND_KEY[p.brand] || "x"}${p.photo ? " has-photo" : ""}">` +
    (p.photo ? `<img src="${esc(p.photo)}" alt="${esc(p.name)} by ${esc(p.brand)}" width="1000" height="1000"${eager ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"'} decoding="async">` : "") +
    `<span class="sh-brand">${esc(p.brand)}</span>` + (st ? `<span class="sh-big">${esc(st.big)}</span>` : "") +
    `<span class="sh-label-name">${esc(st ? st.rest : p.name)}</span></span>`;
};
const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
const facts = (p) => {
  const D = DETAILS[p.id] || {};
  let out = "";
  if (D.when) {
    const am = /morning|\bam\b/i.test(D.when), pm = /night|evening|bedtime|\bpm\b/i.test(D.when);
    out += `<div class="pd-block"><p class="pd-block-k">When to use it</p>` +
      (am || pm ? `<div class="pd-ampm">${am ? `<span class="pd-ap">${SUN}<span>AM</span></span>` : ""}${pm ? `<span class="pd-ap">${MOON}<span>PM</span></span>` : ""}</div>` : "") +
      `<p class="pd-block-t">${esc(D.when)}</p></div>`;
  }
  if (D.skin || D.note || D.who) {
    out += `<div class="pd-block"><p class="pd-block-k">Skin types + concerns</p>`;
    if (D.skin && D.skin.length) out += `<div class="pd-skin">${D.skin.map((t) => `<span class="pd-skin-chip">${esc(t)}</span>`).join("")}</div>`;
    if (D.note) {
      const m = /^(pro tip(?:\s*\u{1F90D})?):?\s*/iu.exec(D.note);
      out += m ? `<p class="pd-block-t pd-note"><strong>${/\u{1F90D}/u.test(m[1]) ? "Pro tip \u{1F90D} " : "Pro tip: "}</strong>${esc(D.note.slice(m[0].length))}</p>` : `<p class="pd-block-t pd-note">${esc(D.note)}</p>`;
    }
    if (D.who) out += `<p class="pd-block-t">${esc(D.who)}</p>`;
    out += `</div>`;
  }
  if (D.desc) {
    out += `<details class="pd-acc pd-desc" open><summary>Description</summary>` +
      (D.lead ? `<p class="pd-block-t pd-lead">${esc(D.lead)}</p>` : "") + `<p class="pd-block-t">${esc(D.desc)}</p>` +
      (D.points && D.points.length ? `<ul class="pd-points">${D.points.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "") +
      (D.disclaimer ? `<p class="pd-block-t pd-disclaimer">${esc(D.disclaimer)}</p>` : "") + `</details>`;
  }
  return out;
};
const describe = (p) => {
  const D = DETAILS[p.id] || {};
  const base = D.lead || D.desc || p.about || "";
  const s = `${full(p)}${p.size ? ` (${p.size})` : ""}: ${base}`.replace(/\s+/g, " ").trim();
  const tail = " Shop it from Evelyn's shelf at Lumevina Aesthetics Spa, Woodland Hills: free pickup or shipped.";
  return (s.length > 150 ? s.slice(0, 147).replace(/\s+\S*$/, "") + "…" : s) + (s.length < 100 ? tail : "");
};
// on her shelf now, shipped by the brand, or not available online (the same three states the shop shows)
const availability = (p) => (p.stock > 0 ? "in" : p.dropship || p.drop ? "drop" : "out");
const STOCK_TEXT = { in: "In stock", drop: "Ships to you", out: "Ask me" };
const HOW = { in: "Pick it up free at the studio in Woodland Hills, CA, or have it shipped. Shipping is calculated at checkout.", drop: "Shipped directly by the brand. Shipping is calculated at checkout.", out: "" };

const productPage = (p) => {
  const slug = slugOf(p), url = `${site}/shop/${slug}/`, D = DETAILS[p.id] || {};
  const s = availability(p), image = p.photo ? `${site}/${p.photo}` : `${site}/img/share.jpg`;
  const title = `${full(p)}${p.size ? ` · ${p.size}` : ""} | Lumevina Aesthetics Spa`;
  const description = describe(p);
  const ld = [
    { "@context": "https://schema.org", "@type": "Product", name: full(p), brand: { "@type": "Brand", name: p.brand },
      sku: p.id, category: p.cat, image: [image], description: (D.desc || p.about || description).slice(0, 5000), url,
      offers: { "@type": "Offer", url, priceCurrency: "USD", price: Number(p.price).toFixed(2), itemCondition: "https://schema.org/NewCondition",
        availability: s === "out" ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
        seller: { "@type": "Organization", name: "Lumevina Aesthetics Spa" } } },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${site}/` },
      { "@type": "ListItem", position: 2, name: "Shop", item: `${site}/shop/` },
      { "@type": "ListItem", position: 3, name: full(p), item: url }] },
  ];
  const more = live.filter((x) => x.brand === p.brand && x.id !== p.id).slice(0, 4);
  const main = `
  <main class="pp-main">
    <nav class="pp-crumbs" aria-label="Breadcrumb"><a href="./">Home</a><span aria-hidden="true">/</span><a href="shop/">Shop</a><span aria-hidden="true">/</span><span aria-current="page">${esc(p.brand)}</span></nav>
    <article class="pp" data-product="${esc(p.id)}" itemscope>
      <div class="pd-inner">
        <div class="pd-pic">${picture(p, true)}</div>
        <div class="pd-info">
          <p class="pd-brand">${esc(p.brand)} · ${esc(p.cat)}</p>
          <h1 class="pd-name">${esc(p.name)}</h1>
          ${p.size ? `<p class="pd-size">${esc(p.size)}</p>` : ""}
          ${p.about && !D.desc ? `<p class="pd-about">${esc(p.about)}</p>` : ""}
          <div class="pd-facts">${facts(p)}</div>
          <div class="pd-cta"><div class="pd-buy"><span class="pd-price">${money(p.price)}</span><span class="pd-stock sh-stock is-${s}">${STOCK_TEXT[s]}</span></div>
          <div class="pd-action">${s === "out"
            ? `<a class="btn btn-ghost" href="./?product=${esc(p.id)}#shop">Request this product</a>`
            : `<button class="btn btn-solid add-to-cart" type="button" data-id="retail-${esc(p.id)}" data-name="${esc(p.brand + " " + p.name)}" data-price="${esc(String(p.price))}" aria-label="Add ${esc(p.name)} to cart, ${money(p.price)}">Add to cart</button>`}</div></div>
          <p class="pd-how"${HOW[s] ? "" : " hidden"}>${esc(HOW[s])}</p>
          <div class="pd-more">${p.ingredients ? `<details class="pd-acc"><summary>Ingredients</summary><p class="pd-block-t">${esc(p.ingredients)}</p></details>` : ""}</div>
          <ul class="pd-notes" role="list">
            <li class="pd-consult" hidden>I check this one with you first: a two-minute note about your skin, and I unlock it for you, usually within a day.</li>
            ${guidesFor(p).map((a) => `<li class="pp-guide">Read my guide: <a class="inline-link" href="journal/${a.slug}/">${esc(a.short)}</a></li>`).join("")}
            <li>Not sure it suits your skin? <a class="inline-link" href="./#contact">Ask me</a> or <a class="inline-link" href="./#services">book a visit</a>.</li>
            <li><button class="linklike pp-share" type="button">Share this product</button></li>
          </ul>
        </div>
      </div>
    </article>
    ${more.length ? `<section class="pp-more" aria-labelledby="pp-more-h">
      <h2 class="pp-more-h" id="pp-more-h">More from ${esc(p.brand)}</h2>
      <ul class="pp-grid" role="list">${more.map((x) => `<li><a class="pp-card" href="shop/${slugOf(x)}/">${picture(x, false)}<span class="pp-card-name">${esc(x.name)}</span><span class="pp-card-price">${money(x.price)}</span></a></li>`).join("")}</ul>
      <p class="pp-all"><a class="btn btn-ghost" href="shop/">See the whole shelf</a></p>
    </section>` : ""}
  </main>`;
  return frameHead({ title, description, image, url, ogType: "product", ld }) + main + frameTail();
};

// ── the shop's own page: every product, by brand ──
// the shop's opener: Evelyn's products on a slow arc that leans back into the page (css/product-page.css .pp-arc,
// js/shop-arc.js). Every card is a link to its product; with no script, or reduced motion, the arc simply stands still.
const arc = () => {
  // brands taken in turn, so neighbours on the arc are never the same family of tubes
  const groups = [...new Set(live.map((p) => p.brand))].map((b) => live.filter((p) => p.photo && p.brand === b)), cards = [];
  for (let i = 0; cards.length < 22 && groups.some((g) => g[i]); i++) groups.forEach((g) => { if (g[i] && cards.length < 22) cards.push(g[i]); });
  if (cards.length < 10) return "";
  return `<div class="pp-arc" aria-label="A few things from the shelf" role="region"><div class="pp-arc-ring" style="--n:${cards.length}">${cards.map((p, i) =>
    `<a class="pp-arc-card" href="shop/${slugOf(p)}/" style="--i:${i}"><img src="${esc(p.photo)}" alt="${esc(full(p))}" width="1000" height="1000" loading="${i < 8 ? "eager" : "lazy"}" decoding="async" draggable="false"></a>`).join("")}</div></div>`;
};
const shopPage = () => {
  const url = `${site}/shop/`, brands = [...new Set(live.map((p) => p.brand))];
  const title = "Shop professional skincare | Lumevina Aesthetics Spa, Woodland Hills";
  const description = `Evelyn's shelf: ${brands.join(", ")}. Free pickup in Woodland Hills or shipped to you.`;
  const ld = [{ "@context": "https://schema.org", "@type": "ItemList", itemListElement: live.map((p, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/shop/${slugOf(p)}/`, name: full(p) })) }];
  const main = `
  <main class="pp-main">
    <nav class="pp-crumbs" aria-label="Breadcrumb"><a href="./">Home</a><span aria-hidden="true">/</span><span aria-current="page">Shop</span></nav>
    ${arc()}
    <header class="pp-shop-head"><h1 class="pp-shop-h">Shop the shelf</h1><p class="pp-shop-sub">The professional skincare I use in my treatment room. Free pickup in Woodland Hills, or shipped to you.</p>
      <p><a class="btn btn-solid" href="./#shop">Shop with search and filters</a></p></header>
    ${brands.map((b) => `<section class="pp-more" aria-labelledby="pp-b-${slugify(b)}"><h2 class="pp-more-h" id="pp-b-${slugify(b)}">${esc(b)}</h2>
      <ul class="pp-grid" role="list">${live.filter((p) => p.brand === b).map((x) => `<li><a class="pp-card" href="shop/${slugOf(x)}/">${picture(x, false)}<span class="pp-card-name">${esc(x.name)}</span><span class="pp-card-price">${money(x.price)}</span></a></li>`).join("")}</ul></section>`).join("\n    ")}
  </main>`;
  return frameHead({ title, description, image: `${site}/img/share.jpg`, url, ld }) + main + frameTail();
};

// ── the Journal: guides that answer what people search, each leading to its products (scripts/journal-articles.mjs) ──
const byId = (id) => live.find((p) => p.id === id);
const longDate = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const stripTags = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const words = (a) => stripTags(a.lede + " " + a.body + " " + a.faq.flat().join(" ")).split(" ").length;
const minutes = (a) => Math.max(1, Math.round(words(a) / 220));
// what is set in type gets typographer's quotes (the data, the <title> and the structured data keep plain ones):
// Isn't → Isn’t, "clean" → “clean”. tx() is for plain text, txHtml() for the body's text between its tags.
const curl = (s) => String(s ?? "").replace(/(^|[\s(\[{])"/g, "$1“").replace(/"/g, "”").replace(/([\s(\[{])'/g, "$1‘").replace(/'/g, "’");
const tx = (s) => esc(curl(s));
const txHtml = (h) => h.replace(/>([^<]+)</g, (_, t) => ">" + curl(t) + "<");
const host = site.replace(/^https:\/\//, "");
// "Squeaky Clean Isn't Clean: Why Your Face Feels Tight After Washing": the hook is set large and the plain half
// under it, still one heading (the colon stays in the text for screen readers and for copying). No colon, one line.
const headParts = (a) => { const h = a.headline || a.title, m = /^(.{2,40}?):\s+(\S.*)$/.exec(h); return m ? [m[1], m[2]] : [h, ""]; };
const headSize = (a) => { const n = headParts(a)[0].length; return n <= 14 ? "s" : n <= 28 ? "m" : "l"; };
const headSpans = (a, c) => { const [hook, rest] = headParts(a);
  return `<span class="${c}-main">${tx(hook)}${rest ? `<span class="jr-vh">:</span>` : ""}</span>${rest ? ` <span class="${c}-sub">${tx(rest)}</span>` : ""}`; };
// a photo: the same crop at three widths (Unsplash sizes it by the address), so a phone never downloads the laptop's
// file; width and height are written in, so nothing jumps while it loads; credited the way the photo's licence asks
// (no decoding="async": Chrome then paints the frame before the photo, and a full-page capture or a print catches it blank)
const photoSet = (ph) => {
  const w0 = ph.w || 1600, h0 = ph.h || 1067;
  if (!/^https:\/\/images\.unsplash\.com\//.test(ph.src) || !/[?&]w=\d+/.test(ph.src)) return "";
  const at = (w) => ph.src.replace(/([?&])w=\d+/, `$1w=${w}`).replace(/([?&])h=\d+/, `$1h=${Math.round((w * h0) / w0)}`);
  return [800, 1200, 1600].filter((w) => w < w0).map((w) => `${at(w)} ${w}w`).concat(`${ph.src} ${w0}w`).join(", ");
};
const credit = (ph) => `Photo: <a href="${esc(ph.byUrl)}" rel="noopener">${esc(ph.by)}</a> on <a href="${esc(ph.url)}" rel="noopener">Unsplash</a>`;
const photo = (ph, cls, sizes, lead) => { const set = photoSet(ph);
  return `<figure class="${cls}"><img src="${esc(ph.src)}"${set ? ` srcset="${esc(set)}" sizes="${sizes}"` : ""} alt="${esc(ph.alt)}" width="${ph.w || 1600}" height="${ph.h || 1067}"` +
    `${lead ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"'}><figcaption>${credit(ph)}</figcaption></figure>`; };
// new guides open on photos[0] under the header; the older ones still place it themselves with <!--photo:0-->
const leadPhoto = (a) => (/<!--photo:0-->/.test(a.body) ? null : (a.photos || [])[0] || null);
// "On my shelf": the products a guide talks about, as a quiet note in the story (the cart listens for .add-to-cart)
const shelfItem = (p) => `<li class="jr-shelf-item">
          ${p.photo ? `<a class="jr-shelf-pic" href="shop/${slugOf(p)}/" tabindex="-1" aria-hidden="true"><img src="${esc(p.photo)}" alt="" width="1000" height="1000" loading="lazy"></a>` : ""}
          <div class="jr-shelf-info"><p class="jr-shelf-brand">${esc(p.brand)}</p>
            <p class="jr-shelf-name"><a href="shop/${slugOf(p)}/">${esc(p.name)}</a></p>
            ${p.size ? `<p class="jr-shelf-size">${esc(p.size)}</p>` : ""}</div>
          <p class="jr-shelf-act">${availability(p) === "out" ? "" : `<button class="jr-shelf-add add-to-cart" type="button" data-id="retail-${esc(p.id)}" data-name="${esc(p.brand + " " + p.name)}" data-price="${esc(String(p.price))}" aria-label="Add ${esc(p.name)} to cart">Add to cart</button>`}
            <a class="jr-shelf-more" href="shop/${slugOf(p)}/" aria-label="${esc(p.name)}: details and ingredients">Details</a></p>
        </li>`;
const shelf = (a) => { const on = a.products.map(byId).filter(Boolean);
  return on.length ? `<aside class="jr-shelf" aria-labelledby="jr-shelf-h">
        <p class="jr-shelf-h" id="jr-shelf-h">On my shelf</p>
        <ul class="jr-shelf-list" role="list">${on.map(shelfItem).join("\n        ")}</ul>
      </aside>` : ""; };
const byline = (a) => `<div class="jr-by">
          <p class="jr-by-who">By <a href="./#about">${esc(AUTHOR.name)}</a></p>
          <p class="jr-by-role">${esc(AUTHOR.title)}, ${esc(AUTHOR.where)}</p>
          <p class="jr-by-when"><time datetime="${a.updated || a.published}">${a.updated ? "Updated " + longDate(a.updated) : longDate(a.published)}</time><span aria-hidden="true"> · </span>${minutes(a)} min read</p>
        </div>`;
// the body: its photo slots filled, and the shelf where the guide marks it (an older guide has no mark: after the body)
const bodyHtml = (a) => {
  const lead = leadPhoto(a);
  let h = txHtml(a.body).replace(/<!--photo:(\d)-->/g, (_, i) => { const ph = (a.photos || [])[+i];
    return !ph || (lead && +i === 0) ? "" : photo(ph, "jr-fig", "(min-width: 60em) 50rem, 100vw", false); });
  return /<!--products-->/.test(h) ? h.replace("<!--products-->", shelf(a)).replace(/<!--products-->/g, "") : h + shelf(a);
};
const articlePage = (a) => {
  const url = `${site}/journal/${a.slug}/`, main = byId(a.products[0]);
  const shot = main && main.photo ? `${site}/${main.photo}` : `${site}/img/share.jpg`;
  const first = (a.photos || [])[0], lead = leadPhoto(a), image = first ? first.src : shot;
  const others = ARTICLES.filter((x) => x.slug !== a.slug);
  const ld = [
    { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.description, image: first ? [first.src, shot] : [shot],
      datePublished: a.published, dateModified: a.updated || a.published, mainEntityOfPage: url, articleSection: a.kicker, wordCount: words(a), inLanguage: "en-US",
      author: { "@type": "Person", name: AUTHOR.name, jobTitle: AUTHOR.title, url: `${site}/#about`, worksFor: { "@type": "Organization", name: "Lumevina Aesthetics Spa" } },
      publisher: { "@type": "Organization", name: "Lumevina Aesthetics Spa", logo: { "@type": "ImageObject", url: `${site}/img/logo-full.png` } } },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: a.faq.map(([q, ans]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: ans } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${site}/` },
      { "@type": "ListItem", position: 2, name: "Skin guides", item: `${site}/journal/` },
      { "@type": "ListItem", position: 3, name: a.short, item: url }] },
  ];
  const dek = a.dek ? `<p class="jr-dek">${tx(a.dek)}</p>` : a.hook ? `<p class="jr-dek jr-dek--hook">${tx(a.hook)}</p>` : "";
  const takeaways = (a.takeaways || []).filter(Boolean), sources = (a.sources || []).filter((s) => s && s.title);
  const body = `
  <main class="jr-main">
    <article class="jr">
      <div class="jr-open${lead ? " jr-open--photo" : ""}">
        <header class="jr-head">
          <nav class="jr-crumbs" aria-label="Breadcrumb"><a href="./">Home</a><span aria-hidden="true">/</span><a href="journal/">Skin guides</a><span aria-hidden="true">/</span><span class="jr-kicker" aria-current="page">${esc(a.kicker)}</span></nav>
          <h1 class="jr-h" data-len="${headSize(a)}">${headSpans(a, "jr-h")}</h1>
          ${dek}
          ${byline(a)}
        </header>
        ${lead ? photo(lead, "jr-lead", "(min-width: 60em) 50rem, 120vw", true) : ""}
      </div>
      ${a.lede ? `<p class="jr-lede">${tx(a.lede)}</p>` : ""}
      ${takeaways.length ? `<section class="jr-short" aria-labelledby="jr-short-h">
        <p class="jr-short-q">${tx(a.short || a.title)}</p>
        <h2 class="jr-short-h" id="jr-short-h">The short answer</h2>
        <ul class="jr-short-list" role="list">${takeaways.map((t) => `<li>${tx(t)}</li>`).join("")}</ul>
        <p class="jr-short-by"><span>${esc(AUTHOR.name)}, licensed esthetician</span> <span>${esc(host)}</span></p>
      </section>` : ""}
      <div class="jr-body">${bodyHtml(a)}</div>
      ${a.faq.length ? `<section class="jr-faq" aria-labelledby="jr-faq-h"><h2 class="jr-sec-h" id="jr-faq-h">Questions</h2>
        ${a.faq.map(([q, ans], i) => `<details class="jr-q"${i ? "" : " open"}><summary><span>${tx(q)}</span></summary><p>${tx(ans)}</p></details>`).join("\n        ")}
      </section>` : ""}
      ${sources.length ? `<section class="jr-src" aria-labelledby="jr-src-h"><h2 class="jr-src-h" id="jr-src-h">Sources</h2>
        <ol>${sources.map((s, i) => `<li id="src-${i + 1}">${s.url ? `<a href="${esc(s.url)}" rel="noopener">${tx(s.title)}</a>` : tx(s.title)}${s.publisher ? `, <span class="jr-src-pub">${tx(s.publisher)}</span>` : ""}</li>`).join("")}</ol>
      </section>` : ""}
      <footer class="jr-end">
        <p class="jr-end-k">About the author</p>
        <p class="jr-end-bio"><strong>${esc(AUTHOR.name)}</strong> is a licensed esthetician and acne specialist, and the founder of Lumevina Aesthetics Spa in Woodland Hills. She builds home routines for acne-prone skin around what she sees in her clients’ skin at every visit.</p>
        <p class="jr-end-cta"><a class="btn btn-solid" href="./#services">Book a visit</a> <a class="btn btn-ghost" href="./#contact">Ask Evelyn a question</a></p>
        <p class="jr-note">This guide is general skincare information, not medical advice. For painful, scarring or sudden breakouts, see a dermatologist.</p>
      </footer>
    </article>
    <nav class="jr-more" aria-labelledby="jr-more-h">
      <h2 class="jr-more-h" id="jr-more-h">More skin guides</h2>
      <ul class="jr-more-list" role="list">${others.map((x) => `<li><a href="journal/${x.slug}/"><span class="jr-more-k">${esc(x.kicker)}</span> <span class="jr-more-t">${headSpans(x, "jr-more")}</span></a></li>`).join("")}</ul>
      <p class="jr-more-all"><a href="journal/">All skin guides <span aria-hidden="true">&rarr;</span></a></p>
    </nav>
  </main>`;
  return frameHead({ title: `${a.title} | Lumevina`, description: a.description, image, url, ogType: "article", ld, journal: true }) + body + frameTail();
};
const journalPage = () => {
  const url = `${site}/journal/`;
  const ld = [{ "@context": "https://schema.org", "@type": "ItemList", itemListElement: ARTICLES.map((a, i) => ({ "@type": "ListItem", position: i + 1, url: `${site}/journal/${a.slug}/`, name: a.title })) }];
  // each guide by its opening photo; the whole card opens the guide, and the photo credit under it keeps its own links
  const card = (a, i) => { const ph = (a.photos || [])[0];
    return `<li class="jr-ix-item${i ? "" : " jr-ix-item--first"}"><article class="jr-ix-card">
        ${ph ? photo(ph, "jr-ix-fig", i ? "(min-width: 60em) 17rem, (min-width: 44em) 50vw, 100vw" : "(min-width: 60em) 40rem, 100vw", !i) : ""}
        <div class="jr-ix-text"><p class="jr-ix-k"><span class="jr-kicker">${esc(a.kicker)}</span><span aria-hidden="true"> · </span>${minutes(a)} min read</p>
          <h2 class="jr-ix-t"><a href="journal/${a.slug}/">${headSpans(a, "jr-ix")}</a></h2>
          <p class="jr-ix-d">${tx(a.dek || a.description)}</p></div>
      </article></li>`; };
  const body = `
  <main class="jr-main jr-main--index">
    <div class="jr-ix-wrap">
      <header class="jr-ix-head">
        <nav class="jr-crumbs" aria-label="Breadcrumb"><a href="./">Home</a><span aria-hidden="true">/</span><span class="jr-kicker" aria-current="page">Skin guides</span></nav>
        <h1 class="jr-ix-h">Skin guides</h1>
        <p class="jr-ix-dek">Straight answers about caring for acne-prone skin at home, from ${esc(AUTHOR.name)}, licensed esthetician and acne specialist in Woodland Hills.</p>
      </header>
      <ul class="jr-ix" role="list">${ARTICLES.map(card).join("\n        ")}</ul>
      <aside class="jr-ix-note" aria-label="A note from ${esc(AUTHOR.name.split(" ")[0])}">
        <p class="jr-ix-intro">Healthy skin isn’t about a perfect routine. It’s about knowing what each step does, sticking with it, and asking when something doesn’t feel right. These are the questions my clients ask me most, answered the way I answer them in the treatment room.</p>
        <p class="jr-ix-sig">${esc(AUTHOR.name)}</p>
      </aside>
    </div>
  </main>`;
  return frameHead({ title: "Skin guides for acne-prone skin | Lumevina Aesthetics Spa, Woodland Hills", description: `Straight answers about acne-prone skin at home, from ${AUTHOR.name}, licensed esthetician in Woodland Hills: face wash, mandelic acid, toner, pimple patches and sunscreen.`, image: `${site}/img/share.jpg`, url, ld, journal: true }) + body + frameTail();
};
// ── the home page's "Skin guides" strip, between the shop and the services: rewritten between its markers each run ──
const homeGuides = () => `<!-- guides:start -->
    <section class="section section-guides" id="guides" aria-labelledby="hg-h">
      <div class="section-inner">
        <div class="hg-head" data-reveal>
          <p class="hg-k">From the treatment room</p>
          <h2 class="display" id="hg-h">Skin <em>guides</em></h2>
          <p class="hg-sub">Straight answers for acne-prone skin, from ${esc(AUTHOR.name.split(" ")[0])}.</p>
        </div>
        <ul class="hg-list" role="list">${ARTICLES.map((a, i) => { const p = byId(a.products[0]); return `
          <li><a class="hg-card" href="journal/${a.slug}/">${p ? picture(p, false) : ""}<span class="hg-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><span class="hg-card-k">${esc(a.kicker)}</span><span class="hg-card-t">${esc(a.headline || a.title)}</span><span class="hg-card-go">Read the guide <span aria-hidden="true">&rarr;</span></span></a></li>`; }).join("")}
        </ul>
        <p class="hg-all"><a class="hg-all-a" href="journal/">All skin guides <span aria-hidden="true">&rarr;</span></a></p>
      </div>
    </section>
    <!-- guides:end -->`;
{
  const hp = path.join(root, "index.html"), cur = fs.readFileSync(hp, "utf8");
  const re = /<!-- guides:start -->[\s\S]*?<!-- guides:end -->/;
  if (!re.test(cur)) { console.error("index.html: the <!-- guides:start --> marker is missing"); process.exit(1); }
  // the same arc of products opens the home page's shop section, between its markers
  const reArc = /<!-- arc:start -->[\s\S]*?<!-- arc:end -->/;
  if (!reArc.test(cur)) { console.error("index.html: the <!-- arc:start --> marker is missing"); process.exit(1); }
  const next = cur.replace(re, homeGuides()).replace(reArc, `<!-- arc:start -->${arc()}<!-- arc:end -->`);
  if (next !== cur) fs.writeFileSync(hp, next);
}

for (const a of ARTICLES) for (const id of a.products) if (!byId(id)) { console.error(`journal: ${a.slug} names ${id}, which isn't on the shelf`); process.exit(1); }

// ── write: the old shop/ folder goes first, so a renamed or removed product leaves no stale page behind ──
const out = path.join(root, "shop");
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "index.html"), shopPage());
for (const p of live) {
  fs.mkdirSync(path.join(out, slugOf(p)), { recursive: true });
  fs.writeFileSync(path.join(out, slugOf(p), "index.html"), productPage(p));
}
const today = new Date().toISOString().slice(0, 10);
const jout = path.join(root, "journal");
fs.rmSync(jout, { recursive: true, force: true });
fs.mkdirSync(jout, { recursive: true });
fs.writeFileSync(path.join(jout, "index.html"), journalPage());
for (const a of ARTICLES) {
  fs.mkdirSync(path.join(jout, a.slug), { recursive: true });
  fs.writeFileSync(path.join(jout, a.slug, "index.html"), articlePage(a));
}
const urls = [`${site}/`, `${site}/shop/`, ...live.map((p) => `${site}/shop/${slugOf(p)}/`), `${site}/journal/`, ...ARTICLES.map((a) => `${site}/journal/${a.slug}/`)];
fs.writeFileSync(path.join(root, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((u) => `  <url><loc>${esc(u)}</loc><lastmod>${today}</lastmod></url>`).join("\n") + `\n</urlset>\n`);
// the id → page map js/product-page.js and the shop read (old ?product= links can offer the page)
fs.writeFileSync(path.join(root, "js/product-pages.js"), `/* generated by scripts/build-product-pages.mjs: each product's own page */\nwindow.LUMEVINA_PRODUCT_PAGES = ${JSON.stringify(Object.fromEntries(live.map((p) => [p.id, `shop/${slugOf(p)}/`])))};\n`);
console.log(`${live.length} product pages, the shop page, ${ARTICLES.length} skin guides and sitemap.xml (${urls.length} addresses)`);
