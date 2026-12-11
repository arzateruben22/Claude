// Writes Evelyn's menu (js/services.js) into the places that list services:
//   index.html                          the featured cards, the gift
//                                       certificate, and the full menu (between the
//                                       MENU:START / MENU:END markers)
//   server/functions/_shared/catalog.ts the server's prices, times and deposits
//
//   node scripts/build-services.mjs      (from lumevina/)
//
// Change a price, a time or a deposit in js/services.js, run this, done.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
globalThis.window = globalThis;
await import(path.join(root, "js/services.js"));
const S = globalThis.LUMEVINA_SERVICES;

const esc = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const money = (n) => "$" + n.toLocaleString("en-US");
const priceLabel = (s) => (s.from ? "from " : "") + money(s.price);
const meta = (s) => [s.min ? s.min + " min" : "", s.deposit ? (s.price > 0 && s.deposit >= s.price ? "paid in full" : money(s.deposit) + " deposit") : ""].filter(Boolean).join(" · ");

/* a description whose link phrases (js/services.js `links`) become booking links: the first mention of the phrase opens that
   service's booking (js/service-sheet.js handles [data-book-service]) */
const rich = (text, links) => {
  let out = esc(text);
  for (const l of links || []) {
    const t = esc(l.text), i = out.indexOf(t);
    if (i !== -1) out = out.slice(0, i) + `<a class="inline-link wax-link" href="#book" data-book-service="${l.book}">${t}</a>` + out.slice(i + t.length);
  }
  return out;
};

/* the description as the menu shows it: its text, which a phone clamps to two lines (the pop-up has all of it), and, when a link
   phrase is in it, the sentence that holds the link on its own, so the link is never clamped away */
const descHtml = (text, links, lead) => {
  const t = String(text);
  const hit = (links || []).map((l) => t.indexOf(l.text)).find((i) => i !== -1);
  /* `lead` opening sentences are never clamped on a phone (Glow Premium: what it is and that Evelyn chooses the enhancements) */
  if (hit === undefined && lead) {
    const parts = t.split(/(?<=[.!?])\s+/), first = parts.slice(0, lead).join(" "), rest = parts.slice(lead).join(" ");
    return `<span class="wax-desc"><span class="wax-desc-lead">${esc(first)}</span>${rest ? ` <span class="wax-desc-main">${esc(rest)}</span>` : ""}</span>`;
  }
  if (hit === undefined) return `<span class="wax-desc"><span class="wax-desc-main">${esc(t)}</span></span>`;
  const before = t.slice(0, hit), cut = Math.max(before.lastIndexOf(". "), before.lastIndexOf("! "), before.lastIndexOf("? "));
  const main = cut === -1 ? "" : t.slice(0, cut + 1), tail = cut === -1 ? t : t.slice(cut + 2);
  return `<span class="wax-desc">${main ? `<span class="wax-desc-main">${esc(main)}</span> ` : ""}<span class="wax-desc-link">${rich(tail, links)}</span></span>`;
};

// ── one row of the full menu ──
const row = (s) => {
  const note = s.note ? `<span class="wax-note">${esc(s.note)}</span>` : "";
  const desc = s.desc ? descHtml(s.desc, s.links) : "";
  const m = meta(s) ? `<span class="wax-meta">${esc(meta(s))}</span>` : "";
  /* an "ask" row is a service Evelyn confirms herself: the Virtual Consultation opens the chat, the after-hours
     appointment opens the short Request a Time form (js/request-time.js) */
  const btn = s.ask && s.request
    ? `<button class="wax-book wax-ask wax-request" type="button" data-request-time="${s.id}" data-name="${esc(s.name)}" aria-label="${esc(s.askLabel || "Request a Time")}: ${esc(s.name)}"><span class="wax-book-label">${esc(s.askLabel || "Request a Time")}</span></button>`
    : s.ask
    ? `<button class="wax-book wax-ask" type="button" data-ask-service="${s.id}" data-name="${esc(s.name)}" aria-label="Message Evelyn about ${esc(s.name)}"><span class="wax-book-label">${esc(s.askLabel || "Ask")}</span></button>`
    : `<button class="wax-add add-to-cart" type="button" data-id="${s.id}" data-name="${esc(s.name)}" data-price="${s.price}" data-dur="${s.block}" data-deposit="${s.deposit}"${s.from ? ' data-from="1"' : ""}${s.addon ? ' data-addon="1"' : ""} aria-label="Add ${esc(s.name)} to cart">+</button>`;
  /* a package session that's already paid for says so, not "$0" (js/service-settings.js does the same once her settings load) */
  const price = s.addon && s.id === "after-hours-facial" ? "+" + money(s.price) : s.parent && !(s.price > 0) ? "Already paid" : priceLabel(s);
  const label = s.line || s.short ? `<strong class="wax-opt">${esc(s.line || s.short)}</strong>` : `<strong>${esc(s.name)}</strong>`;
  /* a phone's one line of facts (the price, the time, any deposit), in place of the price at the right and the time under the name */
  const facts = `<span class="wax-facts"><b>${esc(price)}</b>${[s.min ? s.min + " min" : "", s.deposit ? (s.price > 0 && s.deposit >= s.price ? "paid in full" : money(s.deposit) + " deposit") : ""].filter(Boolean).map((x) => " · " + esc(x)).join("")}</span>`;
  return `                <li class="wax-row${s.stack ? " wax-row--stack" : ""}" data-service="${s.id}"><span class="wax-item" role="button" tabindex="0" aria-label="${esc(s.name)}: full details">${label}${note}${desc}${m}</span><span class="dots"></span><span class="wax-price">${price}</span>${facts}${btn}</li>`;
};
/* a service with options: its own line (name, description, deposit), then a
   bookable line per option, each at its own price and time */
const parentRow = (s) => {
  const note = s.note ? `<span class="wax-note">${esc(s.note)}</span>` : "";
  const desc = s.desc ? descHtml(s.desc, s.links, s.lead) : "";
  /* why this price is what it is (the first-visit facial is $20 more than the returning one) */
  const why = s.priceWhy ? `<span class="wax-why">${esc(s.priceWhy)}</span>` : "";
  return `                <li class="wax-row wax-row--parent" data-service="${s.id}"><span class="wax-item" role="button" tabindex="0" aria-label="${esc(s.name)}: full details"><strong>${esc(s.name)}</strong>${note}${desc}${why}</span></li>`;
};
/* each bookable line shows its own price, time and deposit, so what's due up front is beside what's being booked */
const optionRow = (o) => row({ ...o, desc: "", note: "" }).replace('class="wax-row"', 'class="wax-row wax-row--option"');
const rows = (items) => items.flatMap((s) => s.options ? [parentRow(s), ...s.options.map(optionRow)] : [row(s)]);
const group = (title, items, dup) => `            <div class="wax-group">
              <h4 class="wax-group-title${dup ? " wax-group-title--dup" : ""}">${esc(title)}</h4>
              <ul class="wax-list" role="list">
${rows(items).join("\n")}
              </ul>
            </div>`;

const count = (g) => (g.subs ? g.subs.flatMap((x) => x.items) : g.items).filter((s) => !s.addon || g.key === "waxing");
/* GIFTS names bookable ids; a parent with options shows its "from" price */
const TONES = ["ink", "sand", "linen", "stone", "ink", "sand"];   // the deck's four tones, in order along the grid
const CHEV = `<svg class="sector-chev" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M2 5l5 5 5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const sectorBtn = (g, i) => {
  const low = Math.min(...count(g).map((s) => s.price));
  /* a card like the deck's: three edges of the cards behind it, the name, and the corner cut away for the price and the open button
     (a phone shows it as a row: the name, "from $", an arrow; no count of what's inside) */
  return `            <button class="sector-btn" data-tone="${TONES[i % TONES.length]}" type="button" data-sector="${g.key}" aria-expanded="false">
              <span class="sl sl3" aria-hidden="true"></span><span class="sl sl2" aria-hidden="true"></span><span class="sl sl1" aria-hidden="true"></span>
              <span class="sector-face">
                <span class="sector-name">${esc(g.group)}</span>
              </span>
              <span class="sector-notch">
                <span class="sector-price">from ${money(low)}</span>
                <span class="sector-open"><span class="t-open">Open</span><span class="t-close">Close</span> ${CHEV}</span>
              </span>
            </button>`;
};
/* Dec 8 2026 (Evelyn): after-hours is offered for every kind of service, so its row closes every section, not only Facials */
const AFTER = () => S.menu.flatMap((g) => g.items || []).find((s) => s.id === "after-hours-facial");
const withAfter = (g, items) => g.key === "facials" || !AFTER() ? items : [...items, AFTER()];
const panel = (g) => g.subs
  ? `            <!-- waxing keeps its own subsectors -->
            <div class="sector-panel" data-sector="${g.key}" hidden>
            <div class="wax-groups">
${[...g.subs.map((sg) => group(sg.group, sg.items)), ...(AFTER() ? [group("After Hours", [AFTER()])] : [])].join("\n\n")}
            </div>
            </div>`
  : `            <div class="sector-panel" data-sector="${g.key}" hidden>
${group(g.group, withAfter(g, g.items), true)}
            </div>`;

// ── the gift certificate: a facial, or any amount ──
/* The choices are her facials (each one a certificate for that treatment) and
   one Custom button for any amount ($25 to $1,000). js/cart.js keeps the add
   button in step with the choice. Its own section, after About on the page. */
const facialGifts = (S.menu.find((g) => g.key === "facials").items || [])
  .filter((x) => !x.addon && !x.ask)
  .map((x) => { const o = x.options ? x.options[0] : x; return { id: o.id, name: o.name, price: o.price }; });
/* what each choice is called on the certificate card, and the line under it (Evelyn, Dec 3 2026) */
const GIFT_CARD = {
  "new-client-consultation": { name: "First Visit Facial", note: "Consultation + custom facial for first-time clients." },
  "lumevina-custom-facial": { name: "Lumevina Custom Facial", note: "For returning clients." },
  "glow-premium-facial": { name: "Glow Premium Facial", note: "Includes up to three enhancements chosen for their skin." },
};
facialGifts.forEach((f) => { const c = GIFT_CARD[f.id]; if (c) { f.name = c.name; f.note = c.note; } });
const GIFT_FIRST = facialGifts[0];
const giftHtml = `        <!-- GIFT:START (generated by scripts/build-services.mjs; the choices are her facials in js/services.js) -->
        <div class="gift-zone" id="gift-zone">
          <article class="gift-cert" data-reveal>
            <div class="gift-cert-art" role="img" aria-label="Lumevina Aesthetics Spa"></div>
            <div class="gift-cert-body">
              <p class="gift-cert-k">E-Gift Certificate</p>
              <h3 class="gift-cert-title">The gift of glow</h3>
              <p class="gift-cert-desc">Choose a facial or give any amount toward a treatment. Your gift certificate is delivered by email.</p>
              <div class="gift-amounts" role="group" aria-label="What to give">
${facialGifts.map((f, i) => `                <button class="gift-amt gift-svc" type="button" data-svc="${f.id}" data-name="${f.name}" data-amount="${f.price}" aria-pressed="${i === 0}"><span class="gift-amt-name">${f.name} &middot; $${f.price}</span>${f.note ? `<span class="gift-amt-note">${f.note}</span>` : ""}</button>`).join("\n")}
                <button class="gift-amt gift-amt-custom" type="button" data-amount="custom" aria-pressed="false" aria-controls="gift-custom"><span class="gift-amt-name">Choose an amount</span></button>
              </div>
              <div class="gift-custom" id="gift-custom" hidden>
                <label class="gift-custom-label" for="gift-custom-amt">Your amount</label>
                <span class="gift-custom-field"><span aria-hidden="true">$</span><input id="gift-custom-amt" type="number" inputmode="numeric" min="25" max="1000" step="1" placeholder="75"></span>
                <span class="gift-custom-hint" id="gift-custom-hint">$25 to $1,000</span>
              </div>
              <button class="btn gift-cert-add add-to-cart gift-add" type="button"
                data-id="gift-${GIFT_FIRST.id}" data-name="Gift Card · ${GIFT_FIRST.name}" data-price="${GIFT_FIRST.price}">Add to cart &middot; $${GIFT_FIRST.price}</button>
              <p class="gift-cert-fine">A facial gift covers the selected treatment. You can also use its value toward another treatment and pay any difference. Any unused balance stays on your certificate.</p>
              <button class="linklike gift-check-toggle" type="button" aria-expanded="false" aria-controls="gift-check">Check gift balance</button>
              <form class="gift-check" id="gift-check" hidden>
                <label class="gift-custom-label" for="gift-check-code">Certificate code</label>
                <span class="gift-check-row"><input id="gift-check-code" type="text" placeholder="LUM-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="gift-check-go" type="submit">Check</button></span>
                <p class="gift-check-result" role="status" aria-live="polite"></p>
              </form>
            </div>
          </article>
        </div>
        <!-- GIFT:END -->
`;

const menuHtml = `        <!-- MENU:START (generated by scripts/build-services.mjs from js/services.js; edit those, not this) -->
        <!-- ─── The Full Menu (complete catalog) ─── -->
        <div class="wax-menu" id="svc-menu">
          <div class="wax-head" data-reveal>
            <h3 class="wax-title">Services &amp; Pricing</h3>
          </div>

          <!-- big sectors pop in on scroll; tap to unfold the subsector menu -->
          <div class="sector-grid">
${S.menu.map(sectorBtn).join("\n")}
          </div>

          <div class="sector-panels">
${S.menu.map(panel).join("\n\n")}
          </div>
        </div>
        <!-- MENU:END -->
`;

// ── splice into index.html ──
const file = path.join(root, "index.html");
let html = fs.readFileSync(file, "utf8");
const a = html.indexOf("        <!-- MENU:START");
const z = html.indexOf("        <!-- MENU:END -->");
let start, end;
if (a !== -1 && z !== -1) {
  start = a; end = z + "        <!-- MENU:END -->\n".length;
  while (html[end] === "\n") end++;   // the blank line(s) after the marker: the splice below puts back exactly one, so a re-run changes nothing
}
else {
  // first run: the hand-written menu, from the featured cards to the note under it
  start = html.indexOf('        <div class="shop-grid">');
  end = html.indexOf('        <p class="shop-note" data-reveal>');
  if (start === -1 || end === -1 || end < start) throw new Error("couldn't find the menu in index.html");
}
html = html.slice(0, start) + menuHtml + "\n" + html.slice(end);
{
  const ga = html.indexOf("        <!-- GIFT:START"), gz = html.indexOf("        <!-- GIFT:END -->");
  if (ga === -1 || gz === -1) throw new Error("couldn't find the GIFT:START/GIFT:END markers in index.html");
  /* giftHtml carries its own GIFT:END line, so skip the one already in the page (and any copies earlier runs left behind) */
  const GEND = "        <!-- GIFT:END -->\n";
  let after = gz + GEND.length;
  while (html.startsWith(GEND, after)) after += GEND.length;
  html = html.slice(0, ga) + giftHtml + html.slice(after);
}
fs.writeFileSync(file, html);

// ── the server's catalog ──
const RETIRED = {
  "couples-facial": ["Couples Facial", 32500, 60],
  "back-facial-half": ["Back Facial - Half", 14000, 60], "back-facial-full": ["Back Facial - Full", 18500, 60],
  "light-chemical-peel": ["Light Chemical Peel", 22500, 60], "medium-chemical-peel": ["Medium Chemical Peel", 23500, 60],
  "biorepeel-1": ["BioRePeel - 1 Facial Treatment", 27000, 60], "biorepeel-3": ["BioRePeel - 3 Facial Treatments", 67000, 60],
  "first-time-brazilian": ["First Time Brazilian", 8000, 30], "extended-bikini-line": ["Extended Bikini Line", 5500, 30],
  "half-leg-wax": ["Half Leg Wax", 5500, 30], "full-leg-wax": ["Full Leg Wax", 11000, 60], "nose-wax": ["Nose Wax", 900, 30],
  "sideburn-wax": ["Sideburn Wax", 2200, 30], "hairline-wax": ["Hairline Wax", 4300, 30], "full-face-wax": ["Full Face Wax", 3800, 30],
  "full-face-wax-cooling-mask": ["Full Face Wax + Cooling Mask", 5500, 60],
  "procell-package": ["ProCell Package · 4 treatments (first 10 clients, $1,100)", 110000, 60],
  "procell-acne-scars-2": ["Custom ProCell for Acne Scars · Option 2", 55000, 90],   // taken off Dec 1 2026
  // the Ageless Grace Facial and its two options, off the menu Dec 1 2026 (the tightening mask became a Glow Premium enhancement)
  "ageless-grace-facial": ["Ageless Grace Facial", 24000, 90],
  "ageless-grace-dermaplaning": ["Ageless Grace Facial + Dermaplaning", 28000, 90],
  "ageless-grace-peel": ["Ageless Grace Facial + Dermaplaning + Custom Chemical Peel", 31000, 120],
};
const lines = S.all.map((s) => `  "${s.id}": { name: ${JSON.stringify(s.name)}, price_cents: ${s.price * 100}, dur_min: ${s.block}, deposit_cents: ${s.deposit * 100}, offered: ${!s.ask} },`)
  .concat(Object.entries(RETIRED).map(([id, [name, c, d]]) => `  "${id}": { name: ${JSON.stringify(name)}, price_cents: ${c}, dur_min: ${d}, deposit_cents: 0, offered: false },`));
const ts = `// Lumevina — server-side service catalog
// GENERATED by scripts/build-services.mjs from js/services.js (her GlossGenius
// menu, ${S.asOf}). Don't edit: change js/services.js and run the script.
//
// price_cents  the price ("from" prices are the lowest option)
// dur_min      her real minutes for it (Dec 11 2026: no longer rounded up to half hours)
// deposit_cents  due when booking online (her GlossGenius deposit); 0 = none
// offered      false = not bookable online (retired, or "message Evelyn first");
//              kept so older bookings still show their names

export const CATALOG: Record<string, { name: string; price_cents: number; dur_min: number; deposit_cents: number; offered: boolean }> = {
${lines.join("\n")}
};

// the facials (a friend's referral code is $15 off a first full-price facial)
export const FACIALS: string[] = ${JSON.stringify(S.all.filter((x) => x.sector === "facials" && !x.addon && !x.ask).map((x) => x.id))};
`;
fs.writeFileSync(path.join(root, "server/functions/_shared/catalog.ts"), ts);
console.log(`menu: ${S.all.length} services in ${S.menu.length} groups → index.html, catalog.ts`);

// the headings and their options' own descriptions, for the server's assistant
await import(path.join(root, "scripts/build-menu-groups.mjs"));
