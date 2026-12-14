#!/usr/bin/env node
// Lumevina Skin School, rebuilt: the builder. Private working copy: it writes files under skin-school/ and nothing else.
//
//   node scripts/build-skin-school.mjs            build skin-school/** (stops if the checker finds an error)
//   node scripts/build-skin-school.mjs --index    internal folder links end in index.html (a packaged private preview)
//   node scripts/build-skin-school.mjs --protect  real access: paid lessons go to server/functions/course/lessons.ts, not the site
//   node scripts/build-skin-school.mjs --dev      also build docs/skin-school/lessons/_fixture.mjs to skin-school/lesson/_fixture/
//   node scripts/build-skin-school.mjs --keep-going   a lesson with checker errors gets the placeholder page instead of
//                                                     stopping the build (for work in progress; never for a review copy)
//
// Reads   docs/skin-school/course.mjs, docs/skin-school/lessons/<id>.mjs, docs/skin-school/figures/<name>.svg,
//         docs/skin-school/sample-shelf.mjs (if present), docs/school/curriculum.js (only to keep each lesson's original
//         title and text for the review panel and the before-and-after log).
// Writes  skin-school/lesson/<id>/index.html for all 40 ids: the finished page when the lesson file exists and passes,
//         otherwise an honest placeholder; and the five pages around them: skin-school/ (entry), skin-school/course/,
//         skin-school/shelf/, skin-school/routine/, skin-school/finish/ (see "the pages around the lessons" below).
//         Never index.html, sitemap.xml, school.html, shop/ or journal/.
//
// The pages are the skin guides' design (css/journal.css, the .jr-* classes) extended by css/skin-school.css (.sk-*),
// in the school's own light frame: no <base> tag, every address relative through a per-page `root` prefix, one
// script (js/skin-school.js), noindex.
//
// FOR THE NEXT PAGES (entry, course home, Shelf Edit, routine, finish): this file exports what they need.
//   frame({ title, description, root, body, pageData, pageClass, level, gated, scripts, styles })   the whole document
//   renderBlocks(blocks, ctx)     body blocks as HTML; each interactive block's data is added to ctx.pageData.blocks
//   makeCtx({ root, index, lessonId, sources })   the ctx those two share
//   lessonHref(id, ctx), siteHref(path, ctx), esc, curl, tx, inline, plainText, longDate
// and build() looks for scripts/skin-school-pages.mjs. If that file exists, its default export is called with
// { frame, renderBlocks, makeCtx, …, course, lessons, sampleShelf, opts } and returns [{ path: "skin-school/course/", html }];
// build() writes each one (only under skin-school/). So one command still builds everything.

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { pathToFileURL } from "node:url";
import { ROOT, SRC, FIGURE_DIR, LESSON_DIR, checkAll, report, lessonOrder, loadOriginal, proseWords, blockSequence, plain } from "./check-skin-school.mjs";
import { motionFigureFile, MOTION_STYLES, MOTION_SCRIPTS } from "./skin-school-motion.mjs";

export const OUT = path.join(ROOT, "skin-school");
const read = (f) => fs.readFileSync(f, "utf8");
const exists = (f) => fs.existsSync(f);

/* ── text ── */
export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Typographer's quotes for what is set in type. Tags are left alone (their attributes keep straight quotes). */
export function curl(s) {
  const str = String(s ?? "");
  let out = "", prev = "", inTag = false;
  for (const ch of str) {
    if (inTag) { out += ch; if (ch === ">") inTag = false; continue; }
    if (ch === "<" && /^<\/?[a-z]/i.test(str.slice(out.length))) { inTag = true; out += ch; continue; }
    const open = prev === "" || /[\s(\[{“‘\u2014\u2013/-]/.test(prev);
    if (ch === '"') { out += open ? "“" : "”"; prev = ch; continue; }
    if (ch === "'") { out += open ? "‘" : "’"; prev = ch; continue; }
    out += ch; prev = ch;
  }
  return out;
}
/** Plain text, set in type and escaped. */
export const tx = (s) => esc(curl(s));
export const plainText = plain;
export const longDate = (d) => new Date(d + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/* ── addresses: everything relative, through the page's root prefix ── */
/** A site path with no leading slash ("", "shop/", "skin-school/course/#lessons", "privacy.html") from this page. */
export function siteHref(p, ctx) {
  const m = /^([^#?]*)([#?].*)?$/.exec(String(p ?? ""));
  let file = m[1]; const tail = m[2] || "";
  if (ctx.index && (file === "" || file.endsWith("/"))) file += "index.html";
  return (ctx.root + file || "./") + tail;
}
export const lessonHref = (id, ctx) => siteHref(`skin-school/lesson/${id}/`, ctx);

/** A text field: only <em>, <strong> and <a href> survive; quotes are set; [1] becomes a link to source 1. */
export function inline(text, ctx = { root: "", index: false }) {
  const parts = curl(text).split(/(<\/?(?:em|strong)>|<a href="[^"<>]*">|<\/a>)/);
  return parts.map((part, i) => {
    if (i % 2) {
      const a = /^<a href="([^"]*)">$/.exec(part);
      if (!a) return part;
      const h = a[1];
      if (/^https?:\/\//.test(h)) return `<a href="${esc(h)}" rel="noopener">`;
      if (/^(#|mailto:)/.test(h)) return `<a href="${esc(h)}">`;
      return `<a href="${esc(siteHref(h, ctx))}">`;
    }
    // a source number sits after the sentence's punctuation, as in the guides ("UV, too.¹ Sun protection…"), never
    // before it with a gap ("most first ¹ . Then"); a run of numbers is set "1, 3, 4" with each comma inside its link
    return esc(part).replace(/(?:\s*\[\d+\])+([.,;:]?)/g, (run, punct) => {
      const ns = [...run.matchAll(/\[(\d+)\]/g)].map((m) => m[1]);
      return `${punct}<sup class="jr-cite">${ns.map((n, k) => `<a href="#src-${n}" data-sk-cite>${n}${k < ns.length - 1 ? "," : ""}</a>`).join("")}</sup>`;
    });
  }).join("");
}

export function makeCtx({ root = "../../../", index = false, lessonId = null, sources = [], copy = null, formats = null, ask = null } = {}) {
  // ask: the lesson's own questions for a professional; placed: the ones a body block { type: "ask" } has set in the body
  return { root, index, lessonId, sources, copy, formats, ask, placed: new Set(), figures: 0, warnings: [], pageData: { blocks: {} } };
}

/* ── the frame: head, the school's own light header, main, footer ── */
const stampCache = new Map();
function stamp(rel) {
  if (!stampCache.has(rel)) {
    const d = new Date(), day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const f = path.join(ROOT, rel);
    stampCache.set(rel, exists(f) ? `${day}-${crypto.createHash("sha1").update(fs.readFileSync(f)).digest("hex").slice(0, 5)}` : day);
  }
  return stampCache.get(rel);
}
const safeJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/-->/g, "--\\u003e").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

// The one inline script: before anything paints, say that scripts run (so the no-script fallbacks hide) and whether this
// browser may read a lesson outside the free set. Access is simulated in the browser; nothing here is protected.
// "Scripts run" is a promise this script cannot keep on its own: js/skin-school.js may never arrive (a content blocker,
// a dropped connection, a stale address). So the promise is taken back in two places: the script tag's onerror (NOJS
// below), and here once the document is parsed, if the engine has not defined window.SkinSchool by then (deferred
// scripts run before DOMContentLoaded, so by that point it either ran or it will not). Without sk-js every page is
// the readable no-script page again.
const EARLY = `(function(d){var c=d.documentElement.classList,L=d.documentElement.getAttribute("data-sk-level");c.add("sk-js");d.addEventListener("DOMContentLoaded",function(){if(!window.SkinSchool)c.remove("sk-js")});try{var q=location.search,r=/[?&]review=1/.test(q)||(!/[?&]review=0/.test(q)&&sessionStorage.getItem("sk_review")==="1"),s=JSON.parse(localStorage.getItem("lumevina_school")||"{}")||{},t=s.tier;if(r||(t&&(t!=="basics"||L==="1")))c.add("sk-open")}catch(e){}})(document)`;
const NOJS = `document.documentElement.classList.remove('sk-js')`;

let COURSE = null, READY = null;   // set by build(); frame() needs the shared copy and the course's shape
// --protect (Dec 14 2026): real access. Paid lessons leave the static files: their text and exercise data go to
// server/functions/course/lessons.ts, which functions/course hands only to a signed-in, enrolled student. Pages load
// the site's config and its in-site Stripe checkout (js/site-config.js, js/pay-embed.js) to sign in and to enroll.
let PROTECT = false, PAID = {};
const EARLY_PAID = `(function(d){var c=d.documentElement.classList;c.add("sk-js");d.addEventListener("DOMContentLoaded",function(){if(!window.SkinSchool)c.remove("sk-js")})})(document)`;
/** Tell the builder which course it is building and (optionally) which lesson ids have a finished page. */
export function setCourse(course, ready = null) { COURSE = course; READY = ready; }

/** The course facts every page's script needs: the order, the free set, the optional lessons, where level 1 ends,
 *  and which lessons are finished. */
export function courseData(course = COURSE) {
  const order = lessonOrder(course);
  return {
    order,
    free: course.free,
    optional: course.levels.flatMap((l) => l.modules.filter((m) => m.optional || course.optionalModules.includes(m.n)).flatMap((m) => m.lessons)),
    level1: course.levels[0].modules.flatMap((m) => m.lessons).length,
    ready: READY || order,   // lessons with a finished page: "Continue" never lands on a placeholder
  };
}

/**
 * The whole HTML document.
 *   title, description   plain text
 *   root                 the prefix back to the site root from this page: "../" for /skin-school/, "../../" for
 *                        /skin-school/course/, "../../../" for a lesson
 *   body                 what goes inside <main class="jr-main sk-main" id="main">
 *   pageData             an object for js/skin-school.js: written to <script type="application/json" id="sk-data">.
 *                        frame() adds root, index, course (order, free, optional, level1) and the shared copy.
 *   pageClass            extra class(es) on <body>, e.g. "sk-page-lesson"
 *   level, gated         for a lesson outside the free set: its level number and gated: true (the simulated lock)
 *   scripts, styles      more site paths to load after the engine's own (e.g. ["js/skin-school-shelf.js"])
 *   index                true when building with --index
 *   shell                { top, side } for a lesson: the course player's slim bar (in place of the school's header) and
 *                        the curriculum (a sidebar on a laptop, a drawer on a phone, a plain list without a script)
 */
export function frame({ title, description = "", root, body, pageData = {}, pageClass = "", level = null, gated = false, scripts = [], styles = [], index = false, shell = null }) {
  if (!COURSE) throw new Error("frame(): call setCourse(course) first (build() does it)");
  const c = COURSE.copy.frame, ctx = { root, index };
  const at = (p) => esc(siteHref(p, ctx));
  const file = (p) => `${esc(root + p)}?v=${stamp(p)}`;
  const data = { root, index, course: { ...courseData(), paid: PROTECT }, copy: { lesson: COURSE.copy.lesson, gate: COURSE.copy.gate, device: COURSE.copy.device, ...(PROTECT ? { pay: COURSE.copy.pay } : {}) }, ...pageData };
  if (usesTools(pageData)) data.tools = toolsData(ctx);   // the Shelf Edit's words and the sample shelf
  return `<!DOCTYPE html>
<html lang="en" class="sk-doc${gated ? " sk-gated" : ""}"${level ? ` data-sk-level="${level}"` : ""}>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <link rel="icon" type="image/png" sizes="32x32" href="${esc(root)}img/favicon-32.png">
  <link rel="icon" type="image/png" sizes="180x180" href="${esc(root)}img/favicon.png">
  <link rel="apple-touch-icon" href="${esc(root)}img/apple-touch-icon.png">
  <meta name="theme-color" content="#FBFAF7">
  <link rel="preload" href="${esc(root)}fonts/cormorant-garamond-latin-500-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${esc(root)}fonts/jost-latin-300-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${esc(root)}fonts/jost-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="${esc(root)}fonts/newsreader-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="${file("css/styles.css")}">
  <link rel="stylesheet" href="${file("css/journal.css")}">
  <link rel="stylesheet" href="${file("css/skin-school.css")}">${styles.map((s) => `\n  <link rel="stylesheet" href="${file(s)}">`).join("")}
  <script>${PROTECT ? EARLY_PAID : EARLY}</script>${PROTECT ? `
  <script src="${file("js/site-config.js")}" defer></script>
  <script src="${file("js/pay-embed.js")}" defer></script>` : ""}
  <script src="${file("js/skin-school.js")}" defer onerror="${NOJS}"></script>${scripts.map((s) => `\n  <script src="${file(s)}" defer></script>`).join("")}
</head>
<body class="sk-frame${shell ? " sk-player" : ""}${pageClass ? " " + esc(pageClass) : ""}">
  <a class="sk-skip" href="#main">${tx(c.skip)}</a>${shell ? `
${shell.top}
${shell.side}` : `
  <header class="sk-top">
    <div class="sk-top-in">
      <a class="nav-brand sk-brand" href="${at("")}" aria-label="${esc(c.home)}"><span class="nav-word">Lum<em class="nav-ev">ev</em>ina</span><span class="nav-brand-sub">Aesthetics Spa</span></a>
      <a class="sk-school" href="${at("skin-school/")}">${tx(c.school)}</a>
      <nav class="sk-nav" aria-label="${esc(c.school)}">
        <a href="${at("skin-school/course/")}" data-sk-continue>${tx(c.continue)}</a>
        <a href="${at("skin-school/course/#lessons")}" data-sk-nav="lessons">${tx(c.lessons)}</a>
        <a href="${at("skin-school/routine/")}" data-sk-nav="routine">${tx(c.routine)}</a>
      </nav>
    </div>
  </header>`}
  <main class="jr-main sk-main" id="main" tabindex="-1">
${body}
  </main>
  <footer class="sk-foot">
    <div class="sk-foot-in">
      <div class="sk-device" data-sk-device hidden></div>
      <p class="sk-foot-saved">${tx(c.footSaved)}</p>
      <nav class="sk-foot-nav" aria-label="Lumevina">
        <a href="${at("")}">${tx(c.footLinks.home)}</a>
        <a href="${at("shop/")}">${tx(c.footLinks.shop)}</a>
        <a href="${at("journal/")}">${tx(c.footLinks.guides)}</a>
        <a href="${at("privacy.html")}">${tx(c.footLinks.privacy)}</a>
      </nav>
      <p class="sk-foot-note">${tx(c.education)}</p>
      <p class="sk-foot-note sk-foot-private">${tx(c.preview)}</p>
    </div>
  </footer>
  <script type="application/json" id="sk-data">${safeJson(data)}</script>
</body>
</html>
`;
}

/* ── figures, photographs ── */
function webpSize(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WEBP") return null;
    const kind = b.toString("ascii", 12, 16);
    if (kind === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (kind === "VP8L") { const n = b.readUInt32LE(21); return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
    if (kind === "VP8X") return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  } catch (e) { /* fall through */ }
  return null;
}
function figureSvg(name) {
  const f = path.join(FIGURE_DIR, `${name}.svg`);
  if (!/^[a-z0-9-]+$/.test(String(name)) || !exists(f)) return null;
  let svg = read(f).replace(/<\?xml[^>]*\?>/g, "").replace(/<!DOCTYPE[^>]*>/gi, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  svg = svg.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son[a-z]+="[^"]*"/gi, "");
  return /^<svg[\s>]/.test(svg) ? svg.replace(/^<svg\b/, '<svg aria-hidden="true" focusable="false"') : null;
}

/* ── the measures: drawn once here (so they read without a script), brought to life by js/skin-school.js ── */
const MEASURE = {
  "two-finger": { k: "Measure", h: "Two finger-lengths" },
  pea: { k: "Measure", h: "A pea, at its true size" },
  rice: { k: "Measure", h: "A grain of rice, at its true size" },
  light: { k: "Demonstration", h: "One card, three lights" },
};
// a hand seen from the palm side: index and middle finger drawn in full, the ring finger and the palm only hinted.
// The bead runs from the base crease to just short of the tip.
const FINGERS = { index: { x: 96, tip: 70, base: 262, w: 50 }, middle: { x: 157, tip: 36, base: 262, w: 52 } };
function twoFingerSvg() {
  const outline = (f) => { const wb = f.w / 2, wt = f.w / 2 - 4, yt = f.tip + wt;
    return `M${f.x - wb} ${f.base} C${f.x - wb} ${f.base - 70} ${f.x - wt} ${yt + 70} ${f.x - wt} ${yt} A${wt} ${wt} 0 0 1 ${f.x + wt} ${yt} C${f.x + wt} ${yt + 70} ${f.x + wb} ${f.base - 70} ${f.x + wb} ${f.base}`; };
  const creases = (f) => [0.34, 0.66].map((t) => { const y = Math.round(f.tip + (f.base - f.tip) * t), w = f.w * 0.3;
    return `<path class="sk-m-faint" d="M${f.x - w} ${y} q${w} 5 ${2 * w} 0" /><path class="sk-m-faint" d="M${f.x - w + 3} ${y + 6} q${w - 3} 4 ${2 * (w - 3)} 0" />`; }).join("") +
    `<path class="sk-m-faint" d="M${f.x - f.w * 0.36} ${f.base - 4} q${f.w * 0.36} 6 ${f.w * 0.72} 0" />`;
  const I = FINGERS.index, M = FINGERS.middle, ring = { x: 217, tip: 66, base: 262, w: 48 };
  const bead = (f, cls) => { const d = `M${f.x} ${f.base - 16} V${f.tip + 22}`; return `<path class="sk-bead-edge ${cls}" pathLength="100" d="${d}" /><path class="sk-bead ${cls}" pathLength="100" d="${d}" />`; };
  return `<svg class="sk-m-art sk-m-fingers" viewBox="0 0 292 330" width="292" height="330" role="img" aria-label="A hand seen from the palm side. A line of sunscreen runs along the index finger and another along the middle finger, each from the base of the finger to its tip.">
  <g class="sk-m-ink">
    <path class="sk-m-skin" d="${outline(I)} Z" /><path class="sk-m-skin" d="${outline(M)} Z" /><path class="sk-m-skin" d="${outline(ring)} Z" />
    <path class="sk-m-skin" d="M${I.x - I.w / 2} ${I.base - 1} C${I.x - I.w / 2 - 2} ${I.base + 22} ${I.x - I.w / 2 - 16} ${I.base + 40} ${I.x - I.w / 2 - 22} 330 H${ring.x + ring.w / 2} V${ring.base - 1} Z" />
    <path d="${outline(I)}" /><path d="${outline(M)}" />
    <path class="sk-m-faint" d="${outline(ring)}" />
    <path d="M${I.x + I.w / 2} ${I.base} q${(M.x - M.w / 2 - I.x - I.w / 2) / 2} 7 ${M.x - M.w / 2 - I.x - I.w / 2} 0" /><path class="sk-m-faint" d="M${M.x + M.w / 2} ${M.base} q${(ring.x - ring.w / 2 - M.x - M.w / 2) / 2} 7 ${ring.x - ring.w / 2 - M.x - M.w / 2} 0" />
    <path d="M${I.x - I.w / 2} ${I.base} C${I.x - I.w / 2 - 2} ${I.base + 22} ${I.x - I.w / 2 - 16} ${I.base + 40} ${I.x - I.w / 2 - 22} 330" /><path class="sk-m-faint" d="M${ring.x + ring.w / 2} ${ring.base} V330" />
    ${creases(I)}${creases(M)}
  </g>
  <g class="sk-m-beads">${bead(I, "sk-bead-1")}${bead(M, "sk-bead-2")}</g>
  <g class="sk-m-labels"><text x="${I.x}" y="300" text-anchor="middle">index</text><text x="${M.x}" y="300" text-anchor="middle">middle</text></g>
</svg>`;
}
// one neutral card: a white, a mid grey and a beige patch. Multiply each by the colour of the light.
const CARD = { table: [233, 228, 220], card: [248, 246, 241], a: [236, 233, 226], b: [158, 154, 148], c: [214, 186, 160], ink: [40, 38, 36] };
const LIGHTS = [
  { id: "warm", name: "A warm bulb", mul: [1, 0.86, 0.66], line: "Under a warm bulb everything leans yellow and orange, the grey patch too." },
  { id: "cool", name: "A cool bulb", mul: [0.8, 0.9, 1], line: "Under a cool bulb the same patches lean blue, and the beige looks flatter." },
  { id: "window", name: "By a window", mul: [1, 1, 1], line: "By a window, in daylight, the patches sit closest to how the card was printed." },
];
const litColors = (mul) => Object.fromEntries(Object.entries(CARD).map(([k, rgb]) => [k, "#" + rgb.map((v, i) => Math.round(Math.min(255, v * mul[i])).toString(16).padStart(2, "0")).join("")]));
const cardSvg = (col, x = 0) => `<g transform="translate(${x} 0)"><rect width="150" height="150" fill="${col.table}"/><rect x="21" y="27" width="108" height="96" fill="${col.card}"/><rect x="31" y="37" width="26" height="54" fill="${col.a}"/><rect x="62" y="37" width="26" height="54" fill="${col.b}"/><rect x="93" y="37" width="26" height="54" fill="${col.c}"/><rect x="31" y="101" width="88" height="3" fill="${col.ink}"/><rect x="31" y="109" width="52" height="3" fill="${col.ink}"/></g>`;
const lightData = () => LIGHTS.map((l) => ({ id: l.id, name: l.name, line: l.line, col: litColors(l.mul) }));
function lightSvg() {
  return `<svg class="sk-m-art sk-m-light" viewBox="0 0 474 150" role="img" aria-label="The same swatch card three times: under a warm bulb it looks orange, under a cool bulb blue, by a window neutral.">${LIGHTS.map((l, i) => cardSvg(litColors(l.mul), i * 162)).join("")}</svg>`;
}
function measureStatic(kind) {
  if (kind === "two-finger") return `${twoFingerSvg()}
<p class="sk-m-say" data-sk-out>One line of sunscreen along your index finger and one along your middle finger, from the base to the tip. That is about two finger-lengths, a starting amount for the face and neck. Adjust until everything is covered.</p>`;
  if (kind === "pea") return `<div class="sk-m-true" data-sk-stage><svg class="sk-m-art" width="15mm" height="15mm" viewBox="0 0 15 15" role="img" aria-label="A filled circle 8 millimetres across."><circle cx="7.5" cy="7.5" r="4" class="sk-m-dot"/></svg></div>
<p class="sk-m-say" data-sk-out>A garden pea is roughly 7 to 9 millimetres across. This mark is drawn 8 millimetres wide, though a screen may show it larger or smaller. Hold a real pea, or a bank card, against it to check.</p>`;
  if (kind === "rice") return `<div class="sk-m-true" data-sk-stage><svg class="sk-m-art" width="15mm" height="8mm" viewBox="0 0 15 8" role="img" aria-label="A grain shape about 6 millimetres long."><ellipse cx="7.5" cy="4" rx="3.175" ry="1.1" class="sk-m-dot"/></svg></div>
<p class="sk-m-say" data-sk-out>A quarter of an inch is about 6 millimetres, the length of a grain of rice. This mark is drawn that long, though a screen may show it larger or smaller. Hold a grain of rice, or a bank card, against it to check.</p>`;
  return `${lightSvg()}
<p class="sk-m-say" data-sk-out>The same card under a warm bulb, under a cool bulb and by a window. The card did not change. Only the light did, which is how two photographs of the same skin can look different.</p>`;
}

/* ── the body blocks ── */
const KICKER = { case: "Case", sort: "Sort", order: "Put in order", check: "Check yourself", try: "Try it", label: "Label", shelf: "The Shelf Edit", ref: "Reference card", mistake: "A common mistake", steps: "Step by step" };
// a steady scramble for an order block: the same every build, never the answer itself
function scramble(n, seed) {
  const idx = [...Array(n).keys()];
  let h = 2166136261; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  const rnd = () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return (h >>> 0) / 4294967296; };
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  if (idx.every((v, i) => v === i) && n > 1) idx.push(idx.shift());
  return idx;
}

/**
 * Body blocks as HTML: readable as it stands (no script needed), and upgraded in the browser.
 * Every interactive block's data (already set in type) is added to ctx.pageData.blocks[blockId].
 */
export function renderBlocks(blocks, ctx) {
  const t = (s) => inline(s, ctx);
  const L = (ctx.copy || COURSE?.copy?.lesson || {});
  const optList = (opts) => `<ul class="sk-answers" role="list">${opts.map((o) => `<li><details class="sk-answer"><summary><span>${t(o.x)}</span></summary><p>${t(o.fb)}</p></details></li>`).join("")}</ul>`;
  // A block is headed by its own title ("Before you read the back", "Move the three objects"). The name of the
  // component ("Case", "Label", "Sort") is never printed above it: that names the machinery, not the content. Only a
  // block with no title falls back to a plain label, and two kickers stay because they are content: "A common
  // mistake" and "The Shelf Edit".
  // A check with no title prints no label at all: its first question opens the panel (the section is still named
  // "Check yourself" for a screen reader).
  const head = (type, b, hid) => (b.title ? `<h3 class="sk-work-h" id="${hid}">${t(b.title)}</h3>` : type === "check" ? "" : `<p class="sk-work-k">${esc(KICKER[type])}</p>`);
  const fiction = (b) => (b.fiction ? `\n<p class="sk-fiction">${t(b.fiction)}</p>` : b.verified ? `\n<p class="sk-fiction">Checked against: ${t(b.verified)}</p>` : "");
  const work = (type, b, inner, vm, extra = "") => {
    const id = b.id, hid = `sk-${id}-h`;
    ctx.pageData.blocks[id] = { t: type, title: b.title ? plain(curl(b.title)) : "", ...vm };
    return `<section class="sk-work sk-${type}" data-sk="${type}" data-id="${esc(id)}"${extra} ${b.title ? `aria-labelledby="${hid}"` : `aria-label="${esc(KICKER[type])}"`}>
${head(type, b, hid)}${fiction(b)}
<div class="sk-live" data-sk-live>
${inner}
</div>
</section>`;
  };

  // an ingredient list or a Drug Facts panel. `mark` names one ingredient: its line is set in the accent, and its
  // place in the list is counted so a pair of labels can say "ninth of fifteen" and "third of fifteen" on a phone,
  // where the two lists cannot sit side by side. askOut: the question is drawn under the pair, not in this panel.
  const ORD = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
  const labelNames = (b) => plain(b.lines.map((l) => l.x).join(" ")).replace(/^[A-Za-z ]{2,24}:\s*/, "").split(",").map((s) => s.trim().replace(/\.$/, "")).filter(Boolean);
  const labelBlock = (b, { askOut = false } = {}) => {
    const mark = b.mark ? String(b.mark).toLowerCase() : "", names = labelNames(b), at = mark ? names.findIndex((n) => n.toLowerCase() === mark) : -1;
    const lead = (x, k) => (k === 0 && b.kind === "inci" ? x.replace(/^([A-Z][A-Za-z ]{2,24}:)/, '<span class="sk-label-lead">$1</span>') : x);
    const lines = b.lines.map((l, k) => ({ x: lead(t(l.x), k), note: l.note ? t(l.note) : "", mark: !!mark && plain(l.x).toLowerCase().startsWith(mark) }));
    const ask = b.ask ? { q: t(b.ask.q), opts: b.ask.opts.map((o) => ({ x: t(o.x), fb: t(o.fb) })) } : null;
    const cls = (l) => { const c = [l.note ? "has-note" : "", l.mark ? "is-mark" : ""].filter(Boolean).join(" "); return c ? ` class="${c}"` : ""; };
    const panel = `<div class="sk-label-panel" data-kind="${esc(b.kind)}">${b.kind === "drugfacts" ? `<p class="sk-label-df">Drug Facts</p>` : ""}
<ul class="sk-label-lines" role="list">${lines.map((l) => `<li${cls(l)}><span class="sk-label-x">${l.x}</span>${l.note ? `<span class="sk-label-note">${l.note}</span>` : ""}</li>`).join("")}</ul></div>`;
    const askStatic = ask ? `<div class="sk-ask"><p class="sk-q">${ask.q}</p>${optList(b.ask.opts)}</div>` : "";
    const html = work("label", b, panel + (ask && !askOut ? `\n${askStatic}` : ""), { kind: b.kind, lines, ask, askOut: askOut && !!ask }, ` data-kind="${esc(b.kind)}"`);
    return { html, askStatic, rank: at >= 0 ? { name: names[at], n: at + 1, of: names.length } : null };
  };

  return (blocks || []).map((b, i, arr) => {
    switch (b.type) {
      case "p": return `<p>${t(b.x)}</p>`;
      case "h": return `<h2>${t(b.x)}</h2>`;
      case "quote": {
        // Signed in the lesson's own voice when `from` is a whole phrase ("From my client notes"). An older `from`,
        // written to follow her name ("on what she asks first"), still reads "Evelyn, on what she asks first".
        const by = !b.from ? L.quoteBy : /^[A-Z]/.test(b.from) ? b.from : `Evelyn, ${b.from}`;
        // an excerpt set large still ends like a sentence (the checker keeps the words themselves verbatim)
        const x = /[.?]["”’']?\s*$/.test(plain(b.x)) ? b.x : `${String(b.x).trim()}.`;
        return `<blockquote class="jr-pull sk-pull"><p>${t(x)}</p><footer class="sk-pull-by">${tx(by)}</footer></blockquote>`;
      }
      case "fig": {
        // printOnly: the still of a drawing the lesson shows moving at its top (on screen the still would be a
        // duplicate; on paper it stands where it always stood, as figure 1, the number the moving one carries)
        const n = b.printOnly ? 1 : ++ctx.figures, svg = figureSvg(b.name);
        if (!svg) ctx.warnings.push(`figure "${b.name}" is not drawn yet`);
        return `<figure class="jr-fig sk-fig${svg ? "" : " sk-fig--wait"}${b.printOnly ? " sk-fig--print" : ""}" id="fig-${n}${b.printOnly ? "-print" : ""}">
${svg ? `<div class="sk-fig-art" role="img" aria-label="${esc(b.alt)}">${svg}</div>` : `<div class="sk-fig-wait"><p>${tx(L.figureWait || "Figure to come")}</p></div>`}
<figcaption><span class="sk-fig-n">Fig. ${n}</span> ${t(b.cap)}</figcaption>
</figure>`;
      }
      case "photo": {
        const size = webpSize(path.join(ROOT, b.src)) || { w: 1200, h: 1600 };
        return `<figure class="jr-fig sk-photo"><img src="${esc(ctx.root + b.src)}" alt="${esc(b.alt)}" width="${size.w}" height="${size.h}" loading="lazy">${b.cap ? `<figcaption>${t(b.cap)}</figcaption>` : ""}</figure>`;
      }
      case "steps": return `<section class="sk-steps">
${b.title ? `<h3 class="sk-work-h">${t(b.title)}</h3>` : `<p class="sk-work-k">${KICKER.steps}</p>`}
<ol class="sk-steps-list">${b.items.map((s) => `<li>${s.h ? `<strong class="sk-step-h">${t(s.h)}</strong> ` : ""}<span>${t(s.x)}</span></li>`).join("")}</ol>${b.note ? `\n<p class="sk-note">${t(b.note)}</p>` : ""}
</section>`;
      case "table": {
        // A column of figures is set as figures: aligned on the decimal point, in rows no taller than they need to be,
        // in a table only as wide as its content. A row written { note: "…" } is a ruled line across the table with a
        // small label: the place where an order stops meaning what it meant above it.
        const rows = b.rows.filter((r) => Array.isArray(r)), isNum = (c) => /^\d+(?:\.\d+)?$/.test(String(c).trim());
        const numCol = b.head.map((_, j) => rows.length > 1 && rows.every((r) => isNum(r[j])));
        const frac = b.head.map((_, j) => (numCol[j] ? Math.max(...rows.map((r) => (String(r[j]).trim().split(".")[1] || "").length)) : 0));
        const cell = (c, j) => {
          if (!numCol[j]) return `<td>${t(c)}</td>`;
          const [whole, part = ""] = String(c).trim().split(".");
          return `<td class="sk-num"><span class="sk-num-i">${esc(whole)}</span><span class="sk-num-f"${frac[j] ? ` style="width:${frac[j] + 0.5}ch"` : ""}>${part ? `.${esc(part)}` : ""}</span></td>`;
        };
        return `<div class="sk-table${numCol.some(Boolean) ? " sk-table--figures" : ""}">${b.cap ? `<p class="sk-cap" id="sk-tab-${(ctx.tables = (ctx.tables || 0) + 1)}">${t(b.cap)}</p>` : ""}
<div class="jr-table-wrap" tabindex="0" role="region" aria-label="${esc(plain(b.cap || "Table"))}"><table class="jr-table">
<thead><tr>${b.head.map((c, j) => `<th scope="col"${numCol[j] ? ' class="sk-num"' : ""}>${t(c)}</th>`).join("")}</tr></thead>
<tbody>${b.rows.map((r) => (Array.isArray(r) ? `<tr>${r.map(cell).join("")}</tr>` : `<tr class="sk-table-note"><td colspan="${b.head.length}">${t(r.note)}</td></tr>`)).join("\n")}</tbody>
</table></div></div>`;
      }
      case "callout": {
        // an { type: "ask" } block straight after a callout of its own kind is set inside it: one box, not two
        const next = arr[i + 1], who = b.kind === "doctor" ? "clinician" : b.kind === "ask" ? "evelyn" : "";
        const join = who && next && next.type === "ask" && next.who === who && ctx.ask?.[who] ? ctx.ask[who] : "";
        if (join) ctx.placed.add(who);
        return `<aside class="jr-callout${b.kind === "limit" ? " sk-limit" : ""}" data-kind="${esc(b.kind)}"><p class="jr-callout-k">${t(b.h)}</p>${b.x ? `\n<p>${t(b.x)}</p>` : ""}${b.items?.length ? `\n<ul>${b.items.map((c) => `<li>${t(c)}</li>`).join("")}</ul>` : ""}${join ? `\n<p class="jr-callout-k sk-callout-k2">${tx(who === "clinician" ? L.askClinician : L.askEvelyn)}</p>\n<p>${t(join)}</p>` : ""}</aside>`;
      }
      // The lesson's own question for a professional (`ask.evelyn`, `ask.clinician`), set where it arises in the
      // lesson. Without this block the question is printed at the foot of the lesson, after "What to keep".
      case "ask": {
        const text = ctx.ask?.[b.who];
        if (!text) return null;
        const prev = arr[i - 1];
        if (prev && prev.type === "callout" && ctx.placed.has(b.who) && ((b.who === "clinician" && prev.kind === "doctor") || (b.who === "evelyn" && prev.kind === "ask"))) return null;   // set inside the callout before it
        ctx.placed.add(b.who);
        return `<aside class="jr-callout" data-kind="${b.who === "clinician" ? "doctor" : "ask"}"><p class="jr-callout-k">${tx(b.who === "clinician" ? L.askClinician : L.askEvelyn)}</p><p>${t(text)}</p></aside>`;
      }
      case "ref": return `<section class="sk-ref" data-sk-ref>
<h3 class="sk-work-h">${t(b.title)}</h3>
<dl class="sk-rows">${b.rows.map((r) => `<div><dt>${t(r.k)}</dt><dd>${t(r.v)}</dd></div>`).join("")}</dl>${b.note ? `\n<p class="sk-note">${t(b.note)}</p>` : ""}
</section>`;
      case "mistake": return `<section class="sk-mistake">
<p class="sk-work-k">${KICKER.mistake}</p>
<p class="sk-mistake-what">${t(b.what)}</p>
<dl class="sk-rows"><div><dt>Why it happens</dt><dd>${t(b.why)}</dd></div><div><dt>The correction</dt><dd>${t(b.fix)}</dd></div></dl>
</section>`;
      case "label": {
        // Two labels in a row are one spread: side by side from a small laptop up (css: .sk-pair), with the second
        // one's question under both, and on a phone a two-line strip that gives the marked ingredient's place in each.
        const isLabel = (x) => x && x.type === "label", prev = arr[i - 1], next = arr[i + 1];
        if (isLabel(prev) && !isLabel(arr[i - 2]) && !isLabel(next)) return null;   // drawn with the label before it
        if (!(isLabel(next) && !isLabel(prev) && !isLabel(arr[i + 2]))) return labelBlock(b).html;
        const A = labelBlock(b), B = labelBlock(next, { askOut: true });
        const short = (x) => tx(plain(x.title).replace(/:\s.*$/, ""));
        const said = (r) => `${tx(r.name)} is ${ORD[r.n] || `number ${r.n}`} of ${words(r.of)}`;
        const strip = A.rank && B.rank && A.rank.name.toLowerCase() === B.rank.name.toLowerCase()
          ? `\n<dl class="sk-rank"><div><dt>${short(b)}</dt><dd>${said(A.rank)}</dd></div><div><dt>${short(next)}</dt><dd>${said(B.rank)}</dd></div></dl>` : "";
        return `<div class="sk-pair">
${A.html}
${B.html}${B.askStatic || strip ? `
<div class="sk-pair-ask" data-ask-for="${esc(next.id)}">${strip}
<div data-ask-live>${B.askStatic}</div>
</div>` : ""}
</div>`;
      }
      case "case": {
        const steps = b.steps.map((s) => ({ say: s.say ? t(s.say) : "", ask: t(s.ask), opts: s.opts.map((o) => ({ x: t(o.x), fb: t(o.fb) })), then: s.then ? t(s.then) : "" }));
        const inner = `<p class="sk-scene">${t(b.scene)}</p>
${b.steps.map((s, i) => `<div class="sk-step">${b.steps.length > 1 ? `<p class="sk-step-n">${i + 1} of ${b.steps.length}</p>` : ""}${s.say ? `<p class="sk-say">${t(s.say)}</p>` : ""}<p class="sk-q">${t(s.ask)}</p>${optList(s.opts)}${s.then ? `<p class="sk-then">${t(s.then)}</p>` : ""}</div>`).join("\n")}${b.save?.prompt ? `
<p class="sk-saveprompt">${t(b.save.prompt)}</p>` : ""}`;
        return work("case", b, inner, { scene: t(b.scene), steps, save: b.save?.prompt ? { prompt: t(b.save.prompt), label: plain(b.save.prompt) } : null });
      }
      case "sort": {
        const bins = b.bins.map((n) => ({ id: n.id, name: t(n.name), label: plain(n.name), hint: n.hint ? t(n.hint) : "" }));
        // `art`: one of the workbook's three line drawings ("jar", "jar-lid", "tube"), set beside the item it stands for
        const items = b.items.map((it) => ({ x: t(it.x), label: plain(it.x), art: OBJ_ART[it.art] || "", ok: it.ok, fb: Object.fromEntries(Object.entries(it.fb || {}).map(([k, v]) => [k, t(v)])) }));
        const inner = `${b.intro ? `<p class="sk-intro">${t(b.intro)}</p>` : ""}
<dl class="sk-rows sk-bins">${bins.map((n) => `<div><dt>${n.name}</dt><dd>${n.hint}</dd></div>`).join("")}</dl>
<ul class="sk-sort-items" role="list">${items.map((it) => `<li${it.art ? ' class="has-art"' : ""}>${it.art}<p>${it.x}</p><details class="sk-answer"><summary><span>How each choice reads</span></summary><dl class="sk-rows">${bins.filter((n) => it.fb[n.id]).map((n) => `<div><dt>${n.name}</dt><dd>${it.fb[n.id]}</dd></div>`).join("")}</dl></details></li>`).join("")}</ul>`;
        return work("sort", b, inner, { intro: b.intro ? t(b.intro) : "", bins, items });
      }
      case "order": {
        const items = b.items.map((it) => ({ x: t(it.x), label: plain(it.x), why: t(it.why) }));
        const start = scramble(items.length, `${ctx.lessonId}:${b.id}`);
        const inner = `${b.intro ? `<p class="sk-intro">${t(b.intro)}</p>` : ""}
<ul class="sk-order-start" role="list">${start.map((i) => `<li>${items[i].x}</li>`).join("")}</ul>
<details class="sk-answer sk-order-key"><summary><span>Compare with one sensible order</span></summary>
<ol class="sk-order-list">${items.map((it) => `<li><strong>${it.x}</strong> <span class="sk-why">${it.why}</span></li>`).join("")}</ol>
<p class="sk-note">${t(b.note)}</p></details>`;
        return work("order", b, inner, { intro: b.intro ? t(b.intro) : "", items, note: t(b.note), start });
      }
      case "check": {
        const items = b.items.map((q) => ({ ask: t(q.ask), opts: q.opts.map((o) => ({ x: t(o.x), ok: !!o.ok, fb: t(o.fb) })) }));
        const inner = b.items.map((q) => `<div class="sk-step"><p class="sk-q">${t(q.ask)}</p>${optList(q.opts)}</div>`).join("\n");
        return work("check", b, inner, { items });
      }
      case "try": {
        const fields = b.fields.map((f) => ({ id: f.id, label: t(f.label), kind: f.kind, opts: (f.opts || []).map((o) => ({ x: t(o), v: plain(o) })) }));
        const fid = (f) => `sk-${b.id}-${f.id}`;
        const inner = `${b.x ? `<p class="sk-intro">${t(b.x)}</p>\n` : ""}<div class="sk-form">${b.fields.map((f) => f.kind === "choice"
          ? `<fieldset class="sk-field sk-field--choice"><legend>${t(f.label)}</legend>${f.opts.map((o, k) => `<label class="sk-opt"><input type="radio" name="${fid(f)}" value="${esc(plain(o))}"><span>${t(o)}</span></label>`).join("")}</fieldset>`
          : `<div class="sk-field"><label for="${fid(f)}">${t(f.label)}</label>${f.kind === "area" ? `<textarea id="${fid(f)}" rows="3"></textarea>` : `<input id="${fid(f)}" type="text" autocomplete="off">`}</div>`).join("\n")}</div>
<p class="sk-finish"><span class="sk-finish-k">You are done when</span> ${t(b.done)}</p>
<p class="sk-status sk-nojs">Without JavaScript this page cannot save what you write. Print it, or write it down.</p>`;   // .sk-nojs: also shown when the engine is blocked, not only when scripts are off
        return work("try", b, inner, { x: b.x ? t(b.x) : "", fields, done: t(b.done) });
      }
      case "measure": {
        const m = MEASURE[b.kind], id = `measure-${b.kind}`;
        ctx.pageData.blocks[id] = { t: "measure", kind: b.kind, ...(b.kind === "light" ? { lights: lightData() } : {}), ...(b.kind === "two-finger" ? { fingers: FINGERS } : {}) };
        return `<section class="sk-work sk-measure" data-sk="measure" data-id="${id}" data-kind="${esc(b.kind)}" aria-labelledby="sk-${id}-h">
<h3 class="sk-work-h" id="sk-${id}-h">${m.h}</h3>
<div class="sk-live sk-m" data-sk-live>
${measureStatic(b.kind)}
</div>
</section>`;
      }
      case "shelf": {
        const id = `shelf-${b.stage}`;
        ctx.pageData.blocks[id] = { t: "shelf", title: KICKER.shelf, stage: b.stage, prompt: t(b.prompt), href: siteHref("skin-school/shelf/", ctx) };
        return `<section class="sk-work sk-shelfmount" data-sk="shelf" data-id="${id}" data-stage="${esc(b.stage)}" aria-label="${KICKER.shelf}">
<p class="sk-work-k">${KICKER.shelf}</p>
<p class="sk-intro">${t(b.prompt)}</p>
<div class="sk-live" data-sk-live>
<p class="sk-shelf-go"><a class="sk-btn" href="${esc(siteHref("skin-school/shelf/", ctx))}">Open the Shelf Edit</a></p>
</div>
</section>`;
      }
      default: return `<!-- unknown block ${esc(b.type)} -->`;
    }
  }).filter((x) => x != null).join("\n");
}

/* ── the lesson page ── */
const headParts = (title) => { const m = /^(.{2,40}?):\s+(\S.*)$/.exec(title); return m ? [m[1], m[2]] : [title, ""]; };
const headSize = (title) => { const n = headParts(title)[0].length; return n <= 14 ? "s" : n <= 24 ? "m" : n <= 44 ? "l" : "xl"; };
const headSpans = (title) => { const [hook, rest] = headParts(title);
  return `<span class="jr-h-main">${tx(hook)}${rest ? '<span class="jr-vh">:</span>' : ""}</span>${rest ? ` <span class="jr-h-sub">${tx(rest)}</span>` : ""}`; };

function place(course, id) {
  for (const level of course.levels) for (const mod of level.modules) if (mod.lessons.includes(id)) return { level, mod };
  return { level: null, mod: null };
}
function crumbs(course, id, ctx, kicker) {
  const { level, mod } = place(course, id);
  const sep = '<span aria-hidden="true">/</span>';
  return `<nav class="jr-crumbs" aria-label="Breadcrumb"><a href="${esc(siteHref("skin-school/", ctx))}">${tx(course.name)}</a>${sep}` +
    (level ? `<a href="${esc(siteHref(`skin-school/course/#level-${level.id}`, ctx))}">${tx(level.name)}</a>${sep}<a href="${esc(siteHref(`skin-school/course/#module-${mod.n}`, ctx))}">${tx(mod.name)}</a>${sep}` : "") +
    `<span class="jr-kicker" aria-current="page">${kicker}</span></nav>`;
}
/** The links at the foot of a lesson. "Next" never leads into a lesson that is still a placeholder: it is the next
 *  FINISHED lesson in order (an optional chapter only from inside the optional chapters), and when none is left it is
 *  the student's own routine, which is where the work goes after the last lesson that is ready. "Previous" keeps the
 *  course's order and says so when that lesson is not written yet. */
function neighbours(course, id, titleOf, ctx) {
  const order = lessonOrder(course), at = order.indexOf(id), isReady = (x) => !READY || READY.includes(x);
  const optional = new Set(course.levels.flatMap((l) => l.modules).filter((m) => m.optional || course.optionalModules.includes(m.n)).flatMap((m) => m.lessons));
  const one = (i) => (i >= 0 && i < order.length ? { id: order[i], title: titleOf(order[i]), href: lessonHref(order[i], ctx), wait: !isReady(order[i]) } : null);
  if (at < 0) return { prev: null, next: null };
  let next = null;
  for (let i = at + 1; i < order.length && !next; i++) if (isReady(order[i]) && (optional.has(id) || !optional.has(order[i]))) next = { ...one(i), skipped: i > at + 1 };
  if (!next && READY) { const T = course.copy.home?.tools?.routine; next = { id: null, tool: "routine", title: T ? T.h : "My routine", href: siteHref("skin-school/routine/", ctx), wait: false }; }
  return { prev: one(at - 1), next };
}
function prevNext(course, nb, ctx) {
  const L = course.copy.lesson;
  const row = (n, k, cls) => (n ? `<li class="${cls}"><a href="${esc(n.href)}"${n.tool ? "" : cls === "sk-pn-next" ? ' rel="next"' : ' rel="prev"'}><span class="sk-pn-k">${tx(k)}${n.wait ? `<span class="sk-pn-wait">${tx(L.waiting || "Not written yet")}</span>` : ""}</span> <span class="sk-pn-t">${tx(n.title)}</span></a></li>` : "");
  return `<nav class="sk-pn" aria-label="Lessons">
        <ul role="list">${row(nb.next, nb.next?.skipped ? (L.nextReady || L.next) : L.next, "sk-pn-next")}${row(nb.prev, L.previous, "sk-pn-prev")}<li class="sk-pn-all"><a href="${esc(siteHref("skin-school/course/#lessons", ctx))}"><span class="sk-pn-k">${tx(L.backToLessons)}</span></a></li></ul>
      </nav>`;
}

/* ══ the course player: the slim bar, the curriculum beside the lesson (a drawer on a phone), the hero panel ══
 * Everything here is public: lesson numbers, titles, minutes and the motion drawings. Nothing of a paid lesson's text
 * (its dek, body, captions or questions) goes into the bar, the curriculum or the hero of a protected build. */
let META = {};   // set by build(): id -> { t: title, m: minutes, f: format name, ready }
const PLAYER = {
  exit: "Exit", exitLabel: "Exit to your course", lessons: "Lessons", close: "Close", sideH: "The course",
  freeTag: "Free", optionalTag: "Optional", min: "min",
};
// a lesson's motion figure, shown at the top of the lesson (docs/skin-school/figures/motion/). When the body already
// sets the still version of the same drawing, the still is left out of the body: the student sees it once, moving.
const HERO = {
  "1-1": "skin-layers", "1-3": "barrier-wall", "2-3": "drug-facts", "3-1": "label-anatomy", "3-2": "layering-order", "6-1": "layering-order",
  "4-2": "week-readback", "6-3": "week-readback", "8-1": "breakout-forms", "10-1": "sun-day", "8-3": "timeline-90", "11-3": "who-answers",
  "12-3": "who-answers", "13-1": "hair-length",
};
// a lesson's clip: a short silent explainer rendered from code (docs/skin-school/clips/, render.mjs writes the files to
// img/skin-school/clips/ and lists them, with every caption, in clips.json). It waits for a tap: preload="none", no
// autoplay, nothing fetched but the poster until the student presses play. Without scripts it is a plain <video controls>.
// The transcript is the clip's captions in order; in a protected build a paid lesson's transcript travels with its paid
// text (it restates the lesson), while the poster and the clip's title stay public like the lesson's own title.
const CLIP_DIR = "img/skin-school/clips/";
const CLIPS = (() => { try { return JSON.parse(read(path.join(ROOT, "docs", "skin-school", "clips", "clips.json"))); } catch { return {}; } })();
const CLIP = {
  watch: "Watch", diagram: "Explore the diagram", tabs: "Watch the clip or explore the diagram", play: "Play the clip",
  note: "Illustration: a simplified picture made for this course, not anyone's skin. No sound; every line is on screen and in the transcript.",
  transcript: "Transcript", printH: "The clip at the top of this lesson, in words", noVideo: "This browser can't play the clip. The transcript has every line.",
};
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
/** The clip for a lesson, if one was rendered and its three files are there. */
function clipFor(id, ctx) {
  const c = CLIPS[id];
  if (!c) return null;
  const missing = ["mp4", "webm", "jpg"].filter((x) => !exists(path.join(ROOT, CLIP_DIR + id + "." + x)));
  if (missing.length) { ctx.warnings.push(`clip ${id}: missing ${missing.join(", ")} in ${CLIP_DIR}`); return null; }
  return c;
}
/** The transcript: the clip's kicker and title, then every caption with the second it appears. `print` is the copy that
 *  only paper shows (the hero, with the player in it, is left off a printout). */
function clipTranscript(id, c, { print = false } = {}) {
  const list = `<p class="sk-clip-tx-k">${tx(c.kicker)}</p>
              <p class="sk-clip-tx-t">${tx(c.title)}</p>
              <ol class="sk-clip-tx-list" role="list">${c.shots.map((s) => `<li><span class="sk-clip-tx-at">${mmss(s.at)}</span> <span>${tx(s.cap)}</span></li>`).join("")}</ol>`;
  return print
    ? `<section class="sk-clip-print" aria-labelledby="sk-clip-print-h-${esc(id)}"><h2 class="sk-clip-print-h" id="sk-clip-print-h-${esc(id)}">${tx(CLIP.printH)}</h2>
              ${list}</section>`
    : `<details class="sk-clip-tx" id="sk-clip-tx-${esc(id)}"><summary><span>${tx(CLIP.transcript)}</span><span class="sk-clip-tx-d">${mmss(c.dur)}</span></summary>
            <div class="sk-clip-tx-in">
              ${list}
            </div>
          </details>`;
}
/** The player: the poster with one large play button over it; the video loads only on that tap. */
function clipPlayer(id, c, ctx, txHtml) {
  const src = (x) => `${esc(ctx.root + CLIP_DIR + id + "." + x)}?v=${stamp(CLIP_DIR + id + "." + x)}`;
  return `<figure class="sk-clip" data-sk-clip>
            <div class="sk-clip-frame">
              <video controls preload="none" playsinline width="${c.w}" height="${c.h}" poster="${src("jpg")}" aria-label="${esc(curl(`${c.title} An illustrated clip, ${mmss(c.dur)}, no sound.`))}" data-sk-clip-video>
                <source src="${src("webm")}" type="video/webm">
                <source src="${src("mp4")}" type="video/mp4">
                <p>${tx(CLIP.noVideo)}</p>
              </video>
              <button class="sk-clip-play" type="button" data-sk-clip-play hidden><span class="sk-clip-play-in"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="11"/><path d="M10 8.2v7.6l6-3.8z"/></svg><span>${tx(CLIP.play)}</span><span class="sk-clip-play-d">${mmss(c.dur)}</span></span></button>
            </div>
            <figcaption class="sk-clip-note">${tx(CLIP.note)}</figcaption>
          </figure>
          ${txHtml}`;
}
const isOptionalMod = (course, m) => !!(m && (m.optional || course.optionalModules.includes(m.n)));
/** Where a lesson stands: its number, its module and level, and its place among the lessons that count (or among the
 *  optional ones). */
function position(course, id) {
  const { level, mod } = place(course, id), order = lessonOrder(course);
  const opt = course.levels.flatMap((l) => l.modules).filter((m) => isOptionalMod(course, m)).flatMap((m) => m.lessons);
  const optional = opt.includes(id), list = optional ? opt : order.filter((x) => !opt.includes(x));
  return { level, mod, optional, n: list.indexOf(id) + 1, of: list.length, no: lessonNo(id) };
}
const ICON = `<svg class="sk-side-i" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle class="sk-i-ring" cx="10" cy="10" r="7.25"/><path class="sk-i-check" d="M6.6 10.3l2.3 2.3 4.6-4.8"/><g class="sk-i-lock"><rect x="5.75" y="9" width="8.5" height="6.5" rx="1"/><path d="M7.6 9V7.3a2.4 2.4 0 0 1 4.8 0V9"/></g></svg>`;
const RING = (cls = "") => `<svg class="sk-ring-svg${cls}" viewBox="0 0 36 36" aria-hidden="true" focusable="false"><circle class="sk-ring-bg" cx="18" cy="18" r="15.5"/><circle class="sk-ring-fg" cx="18" cy="18" r="15.5" pathLength="100" stroke-dasharray="0 100" transform="rotate(-90 18 18)" data-sk-ring-arc/></svg>`;
/** The bar across the top of a lesson: Exit, the course's name, Lessons (a phone and a tablet), the progress ring. */
function playerTop(course, ctx) {
  const at = (p) => esc(siteHref(p, ctx));
  return `  <header class="sk-pbar">
    <div class="sk-pbar-in">
      <a class="sk-exit" href="${at("skin-school/course/")}" aria-label="${esc(PLAYER.exitLabel)}"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M10 3.5L5.5 8l4.5 4.5"/></svg><span>${tx(PLAYER.exit)}</span></a>
      <a class="sk-pbar-name" href="${at("skin-school/")}">${tx(course.name)}</a>
      <a class="sk-pbar-lessons" href="#sk-lessons" data-sk-side-open aria-controls="sk-lessons">${tx(PLAYER.lessons)}</a>
      <a class="sk-ring" href="${at("skin-school/course/")}" data-sk-ring hidden>${RING()}<span class="sk-ring-n" data-sk-ring-n></span></a>
    </div>
  </header>`;
}
/** The whole curriculum, levels > modules > lessons, the current one marked. The script adds done, locked and free. */
function playerSide(course, id, ctx) {
  const row = (x) => { const m = META[x] || { t: course.titles[x] || x, m: null, ready: false };
    return `<li><a class="sk-side-row" href="${esc(lessonHref(x, ctx))}" data-sk-side-row="${esc(x)}"${course.free.includes(x) ? " data-free" : ""}${m.ready ? "" : " data-wait"}${x === id ? ' aria-current="page"' : ""}>${ICON}<span class="sk-side-n">${lessonNo(x)}</span><span class="sk-side-t">${tx(m.t)}</span><span class="sk-side-m">${m.ready && m.m ? `${m.m} ${PLAYER.min}` : ""}</span><span class="sk-vh" data-sk-side-state></span></a></li>`; };
  const levels = course.levels.map((l) => `<section class="sk-side-lv" aria-labelledby="sk-side-${esc(l.id)}">
          <h2 class="sk-side-lh" id="sk-side-${esc(l.id)}"><span>${tx(l.tag)} · ${tx(l.name)}</span><span class="sk-side-lc" data-sk-side-count="${esc(l.id)}"></span></h2>
          ${l.modules.map((m) => `<h3 class="sk-side-mh"><span>${tx(m.name)}</span>${isOptionalMod(course, m) ? `<span class="sk-side-opt">${tx(PLAYER.optionalTag)}</span>` : ""}</h3>
          <ol class="sk-side-list" role="list">${m.lessons.map(row).join("")}</ol>`).join("\n          ")}
        </section>`).join("\n        ");
  return `  <div class="sk-side" id="sk-lessons" data-sk-side>
    <div class="sk-side-head">
      <p class="sk-side-h">${tx(PLAYER.sideH)}</p>
      <button type="button" class="sk-side-close" data-sk-side-close hidden><span>${tx(PLAYER.close)}</span><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M4 4l8 8M12 4l-8 8"/></svg></button>
    </div>
    <nav class="sk-side-nav" aria-label="${esc(PLAYER.lessons)}">
        ${levels}
    </nav>
    <nav class="sk-side-tools" aria-labelledby="sk-side-tools-h">
      <h2 class="sk-side-mh" id="sk-side-tools-h">${tx(course.copy.home.toolsH)}</h2>
      <ul class="sk-side-list" role="list">${[["shelf", "skin-school/shelf/"], ["routine", "skin-school/routine/"], ["finish", "skin-school/finish/"]].map(([k, to]) => `<li><a class="sk-side-tool" href="${esc(siteHref(to, ctx))}">${tx(course.copy.home.tools[k].h)}</a></li>`).join("")}</ul>
    </nav>
  </div>`;
}
const playerShell = (course, id, ctx) => ({ top: playerTop(course, ctx), side: playerSide(course, id, ctx) });
/** "Lesson 3.1 · Labels and the shelf · Level 1" over "Lesson 7 of 33 · 10 min · Case · Free". */
function lessonContext(course, id, ctx, { minutes = null, format = "", free = false } = {}) {
  const P = position(course, id);
  if (!P.mod) return "";
  const pos = P.optional ? `Optional lesson ${P.n} of ${P.of}` : `Lesson ${P.n} of ${P.of}`;
  const bits = [pos, minutes ? `${minutes} ${PLAYER.min}` : "", format, free ? "Free lesson" : ""].filter(Boolean);
  return `<p class="sk-ctx"><span class="sk-ctx-no">Lesson ${P.no}</span><span aria-hidden="true"> · </span><a href="${esc(siteHref(`skin-school/course/#module-${P.mod.n}`, ctx))}">${tx(P.mod.name)}</a><span aria-hidden="true"> · </span><span>${tx(P.level.tag)}</span></p>
          <p class="sk-pos">${bits.map((b) => tx(b)).join('<span aria-hidden="true"> · </span>')}</p>`;
}
/** The panel at the top of a lesson: its motion figure, or a title card (number, module, level, title, minutes and,
 *  quietly, the lesson's first drawing). The card repeats what the header says, so a screen reader skips it.
 *  In a protected build a paid lesson's drawings are part of what is paid for: its page shows the title card (with no
 *  drawing), and the motion figure travels inside the paid text (paidHero); js/skin-school.js puts it in the card's
 *  place once the server has handed the lesson over. */
function heroPanel(course, lesson, ctx, { sealed }) {
  const name = HERO[lesson.id];
  let motion = null, drop = null;
  if (name) {
    const same = (lesson.body || []).find((b) => b.type === "fig" && b.name === name);
    // it is figure 1 when it stands for the lesson's own still; a drawing the lesson did not have carries no number,
    // so the figures in the body keep theirs
    try { motion = motionFigureFile(name, ctx.root, same ? { n: 1, id: "fig-1", capHtml: inline(same.cap, ctx), alt: same.alt } : { id: "fig-hero" }); }
    catch (e) { ctx.warnings.push(`motion figure "${name}": ${e.message}`); }
    if (motion && same) { ctx.figures = 1; drop = same; }
  }
  const P = position(course, lesson.id), first = !sealed && (lesson.body || []).find((b) => b.type === "fig"), art = first ? figureSvg(first.name) : null;
  const m = META[lesson.id] || {};
  const card = `<div class="sk-hero sk-hero--card${art ? " has-art" : ""}" aria-hidden="true"${sealed && motion ? " data-sk-hero-slot" : ""}>
            <div class="sk-tc">
              <p class="sk-tc-k">${tx(P.level ? `${P.level.tag} · ${P.level.name}` : course.name)}</p>
              <p class="sk-tc-n">${P.no}</p>
              <div class="sk-tc-x">
                <p class="sk-tc-mod">${tx(P.mod ? P.mod.name : "")}</p>
                <p class="sk-tc-t">${tx(lesson.title)}</p>
                <p class="sk-tc-m">${lesson.minutes} ${PLAYER.min}${m.f ? ` · ${tx(m.f)}` : ""}</p>
              </div>${art ? `
              <div class="sk-tc-art">${art}</div>` : ""}
            </div>
          </div>`;
  // the moving figure stays off paper: a printed lesson is the same as before, with its still figures where they were
  const fig = (attr) => `<div class="sk-hero sk-hero--motion"${attr}>\n${motion}\n</div>`;
  const plainHero = !motion ? { html: card, motion: false, drop: null, paidHero: "" }
    : sealed ? { html: card, motion: true, drop, paidHero: fig(" data-sk-hero-paid") } : { html: fig(""), motion: true, drop, paidHero: "" };
  const clip = clipFor(lesson.id, ctx);
  if (!clip) return { ...plainHero, clip: false, clipPaid: "" };
  // the clip: first in the panel. With a motion figure too, the two are tabs (Watch / Explore the diagram) once the
  // script runs; without scripts they stand one under the other. The transcript sits under the player, except in a
  // sealed lesson, where it waits in the paid text and js/skin-school.js moves it into place.
  const id = lesson.id, printTx = clipTranscript(id, clip, { print: true });
  const player = clipPlayer(id, clip, ctx, sealed ? `<div data-sk-clip-tx-slot></div>` : clipTranscript(id, clip));
  const clipPaid = sealed ? `<div data-sk-clip-tx-paid>${clipTranscript(id, clip)}</div>
      ${printTx}` : printTx;
  const second = motion ? plainHero.html : "";
  const html = `<div class="sk-hero sk-hero--media" data-sk-media>${second ? `
          <div class="sk-media-tabs" data-sk-media-tabs hidden aria-label="${esc(CLIP.tabs)}">
            <button type="button" class="sk-media-tab" id="sk-mt-clip" aria-controls="sk-mp-clip" data-sk-media-tab>${tx(CLIP.watch)} <span class="sk-media-tab-d">${mmss(clip.dur)}</span></button>
            <button type="button" class="sk-media-tab" id="sk-mt-fig" aria-controls="sk-mp-fig" data-sk-media-tab>${tx(CLIP.diagram)}</button>
          </div>` : ""}
          <div class="sk-media-panel" id="sk-mp-clip" data-sk-media-panel>
          ${player}
          </div>${second ? `
          <div class="sk-media-panel" id="sk-mp-fig" data-sk-media-panel>
          ${second}
          </div>` : ""}
        </div>`;
  return { html, motion: plainHero.motion, drop: plainHero.drop, paidHero: plainHero.paidHero, clip: true, clipPaid };
}

export function lessonPage(lesson, { course, titleOf, index = false, original = null, check = null, fixture = false }) {
  const root = "../../../", L = course.copy.lesson;
  const ctx = makeCtx({ root, index, lessonId: lesson.id, sources: lesson.sources || [], copy: L, formats: course.formats, ask: lesson.ask || null });
  const t = (s) => inline(s, ctx);
  const { level, mod } = place(course, lesson.id);
  const free = fixture || course.free.includes(lesson.id);
  const optional = !!mod && (mod.optional || course.optionalModules.includes(mod.n));
  const nb = neighbours(course, lesson.id, titleOf, ctx);
  const kicker = tx(course.formats[lesson.format] || lesson.format);
  const sealed = PROTECT && !free && !fixture;
  const hero = heroPanel(course, lesson, ctx, { sealed });
  const body = renderBlocks(hero.drop ? lesson.body.map((b) => (b === hero.drop ? { ...b, printOnly: true } : b)) : lesson.body, ctx);
  const checked = (lesson.claims || []).map((c) => c.checked).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "")).sort().pop();
  const draft = checked ? L.draft.replace("{date}", longDate(checked)) : L.draftUndated;
  // The byline, as the skin guides set it: who teaches this, what she is, where, the date of the draft, the minutes.
  // A lesson is a page somebody wrote; without this block the only place her name appeared was the sources note.
  const byline = `<div class="jr-by sk-by">
            <p class="jr-by-who">${tx(L.byLead || "Taught by")} ${tx(course.teacher)}</p>
            <p class="jr-by-role">${tx(course.teacherRole)}</p>
            <p class="jr-by-when">${checked ? `<time datetime="${esc(checked)}">${tx((L.byDraft || "Draft of {date}").replace("{date}", longDate(checked)))}</time>` : tx(L.byDraftUndated || "Draft")}<span aria-hidden="true"> · </span>${lesson.minutes} min</p>
          </div>`;
  const sources = (lesson.sources || []).length
    ? `<ol class="sk-src-list">${lesson.sources.map((s) => `<li id="src-${s.n}"><a href="${esc(s.url)}" rel="noopener">${tx(s.title)}</a>, <span class="jr-src-pub">${tx(s.publisher)}</span></li>`).join("")}</ol>`
    : `<p>${tx(L.noSources)}</p>`;
  // a question the body has already set where it arises ({ type: "ask" }) is not repeated at the foot
  const askE = lesson.ask?.evelyn && !ctx.placed.has("evelyn"), askC = lesson.ask?.clinician && !ctx.placed.has("clinician");
  const ask = askE || askC ? `
      <div class="sk-asks sk-lockable">${askE ? `
        <aside class="jr-callout" data-kind="ask"><p class="jr-callout-k">${tx(L.askEvelyn)}</p><p>${t(lesson.ask.evelyn)}</p></aside>` : ""}${askC ? `
        <aside class="jr-callout" data-kind="doctor"><p class="jr-callout-k">${tx(L.askClinician)}</p><p>${t(lesson.ask.clinician)}</p></aside>` : ""}
      </div>` : "";
  // The lock is cosmetic: the whole lesson is in this file. A guest's browser hides .sk-lockable and shows this
  // prompt until localStorage has a tier ("Unlock the private preview (no payment)"). Nothing is protected.
  const G = course.copy.gate;
  const gate = free ? "" : `
      <section class="sk-gate" aria-labelledby="sk-gate-h">
        <p class="sk-work-k">${tx(G.kicker)}</p>
        <h2 class="sk-gate-h" id="sk-gate-h">${tx(G.head)}</h2>
        <p>${tx(PROTECT ? (course.copy.pay?.gateBody || G.body) : G.body)}</p>
        ${PROTECT ? `<div data-sk-paygate></div>` : `<p><button class="sk-btn sk-btn--solid" type="button" data-sk-unlock>${tx(G.button)}</button></p>`}
${(() => { const open = course.free.filter((id) => !READY || READY.includes(id)); return open.length ? `
        <p class="sk-gate-free">${tx(open.length === 1 ? (G.freeOne || G.free) : G.free)}: ${open.map((id) => `<a href="${esc(lessonHref(id, ctx))}">${tx(titleOf(id))}</a>`).join(", ")}.</p>` : ""; })()}
      </section>`;

  const paidPart = `${hero.paidHero ? `
      ${hero.paidHero}` : ""}${hero.clipPaid ? `
      ${hero.clipPaid}` : ""}
      <p class="jr-lede sk-lockable">${t(lesson.lede)}</p>
      <div class="jr-body sk-body sk-lockable">
${body}
      </div>
      <section class="jr-short sk-keep sk-lockable" aria-labelledby="sk-keep-h">
        <h2 class="jr-short-h" id="sk-keep-h">${tx(L.keep)}</h2>
        <ul class="jr-short-list" role="list">${lesson.takeaway.map((x) => `<li>${t(x)}</li>`).join("")}</ul>
      </section>${ask}`;
  const sourcesPart = `
      <details class="sk-src sk-lockable" id="sources">
        <summary><span>${tx(L.sources)}</span></summary>
        <div class="sk-src-in">
          ${sources}
          <p class="sk-draft">${tx(draft)}</p>
        </div>
      </details>`;
  if (sealed) PAID[lesson.id] = { html: paidPart, sources: sourcesPart, blocks: ctx.pageData.blocks };
  const main = `    <article class="jr sk-lesson" data-sk-lesson="${esc(lesson.id)}">
      <div class="jr-open">
        <header class="jr-head">
          ${fixture ? `<nav class="jr-crumbs" aria-label="Breadcrumb"><a href="${esc(siteHref("skin-school/", ctx))}">${tx(course.name)}</a><span aria-hidden="true">/</span><span>Fixture</span><span aria-hidden="true">/</span><span class="jr-kicker" aria-current="page">${kicker}</span></nav>` : lessonContext(course, lesson.id, ctx, { minutes: lesson.minutes, format: course.formats[lesson.format] || lesson.format, free })}
          <h1 class="jr-h" data-len="${headSize(lesson.title)}">${headSpans(lesson.title)}</h1>
          <p class="jr-dek">${t(lesson.dek)}</p>
          ${hero.html}
          <p class="sk-skill"><span class="sk-skill-k">${tx(L.skill)}</span> <span class="sk-skill-x">${t(lesson.skill.replace(/^([A-Z])(?=[a-z])/, (m) => m.toLowerCase()))}</span></p>${optional ? `
          <p class="sk-optional">${tx(L.optional)}</p>` : ""}
          ${byline}
        </header>
      </div>
      <div class="sk-strip" data-sk-strip hidden></div>${gate}${sealed ? `
      <div class="sk-paid" data-sk-paid></div>` : paidPart}
      <div class="sk-end">
        <div class="sk-done sk-lockable" data-sk-done hidden></div>
        ${prevNext(course, nb, ctx)}
      </div>${sealed ? `
      <div class="sk-paid" data-sk-paid-sources></div>` : sourcesPart}
    </article>
    <div class="sk-review" data-sk-review hidden></div>
    <div class="sk-bar" data-sk-bar hidden></div>`;

  const pageData = {
    page: "lesson",
    lesson: { id: lesson.id, title: curl(lesson.title), free, optional, fixture, level: level ? level.n : null, no: lessonNo(lesson.id), minutes: lesson.minutes,
      module: mod ? { n: mod.n, name: curl(mod.name), lessons: mod.lessons } : null,
      next: nb.next && { id: nb.next.id, title: curl(nb.next.title), href: nb.next.href, minutes: nb.next.id && META[nb.next.id] ? META[nb.next.id].m : null } },
    blocks: sealed ? {} : ctx.pageData.blocks,
    // for a reviewer (?review=1): never shown to a student, and never in a protected build
    review: PROTECT ? null : {
      claims: lesson.claims || [], approve: lesson.approve || [], shoot: lesson.shoot || [], changed: lesson.changed || "",
      words: proseWords(lesson), sequence: blockSequence(lesson), original, check, buildWarnings: ctx.warnings,
    },
  };
  return frame({
    title: `${lesson.title} | ${course.name} | Lumevina`, description: plain(lesson.dek), root, index, body: main, pageData,
    pageClass: "sk-page-lesson", level: level ? level.n : null, gated: !free,
    shell: fixture ? null : playerShell(course, lesson.id, ctx),
    styles: hero.motion ? MOTION_STYLES : [], scripts: [...(hero.motion ? MOTION_SCRIPTS : []), ...(hero.clip ? ["js/skin-school-clips.js"] : [])],
  });
}

export function placeholderPage(id, { course, titleOf, ready, index = false, original = null, problem = null }) {
  const root = "../../../", ctx = makeCtx({ root, index, lessonId: id }), P = course.copy.placeholder;
  const { level, mod } = place(course, id);
  const nb = neighbours(course, id, titleOf, ctx);
  const title = titleOf(id);
  const main = `    <article class="jr sk-lesson sk-lesson--wait" data-sk-lesson="${esc(id)}" data-sk-placeholder>
      <div class="jr-open">
        <header class="jr-head">
          ${crumbs(course, id, ctx, tx(P.kicker))}
          <h1 class="jr-h" data-len="${headSize(title)}">${headSpans(title)}</h1>
        </header>
      </div>
      <div class="jr-body sk-body">
        <h2>${tx(P.head)}</h2>
        <p>${tx(P.body)}</p>${ready.length ? `
        <section class="sk-ready">
          <p class="sk-work-k">${tx(P.meanwhile)}</p>
          <ul class="sk-ready-list" role="list">${ready.map((r) => `<li><a href="${esc(lessonHref(r, ctx))}">${tx(titleOf(r))}</a></li>`).join("")}</ul>
        </section>` : ""}
      </div>
      <div class="sk-end">
        ${prevNext(course, { prev: nb.prev, next: ready.length ? null : nb.next }, ctx) /* the list above already names the lessons that are ready */}
      </div>
    </article>
    <div class="sk-review" data-sk-review hidden></div>`;
  const pageData = { page: "placeholder", lesson: { id, title: curl(title), placeholder: true, level: level ? level.n : null, module: mod ? mod.n : null, next: nb.next && { id: nb.next.id, title: curl(nb.next.title), href: nb.next.href } }, blocks: {},
    review: { placeholder: true, original, problem } };
  return frame({ title: `${title} | ${course.name} | Lumevina`, description: P.head, root, index, body: main, pageData, pageClass: "sk-page-lesson sk-page-wait", shell: playerShell(course, id, ctx) });
}

/* ══ the pages around the lessons: the entry page, the course home, the Shelf Edit, My routine, the finish ══
 *
 * ACCESS IS COSMETIC. Everything these pages and the lesson pages "lock" is decided in the browser from
 * localStorage (tier: "preview", set by the button "Unlock the private preview (no payment)"). Every lesson's full
 * text is in its static HTML file and anyone can read it by viewing the source, turning JavaScript off, or setting the
 * value by hand. Guests are SHOWN the entry page, the Shelf Edit, My routine and the free lessons; other lessons show
 * their opener and an enroll prompt. None of that protects anything until there is server-side access (accounts, a
 * course_access record written at checkout, lesson bodies served only to a signed-in buyer). Never describe it as
 * paid access.
 */
let SAMPLE = null;
/** The fictional sample shelf (docs/skin-school/sample-shelf.mjs), or null when the file is missing. */
export function setSample(sample) { SAMPLE = sample && Array.isArray(sample.items) ? sample : null; }

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
/** A count in words (0 to 99), the way the pages say numbers; larger ones stay as figures. */
export const words = (n) => (n < 20 ? ONES[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : "") : String(n));
const Words = (n) => { const w = words(n); return w[0].toUpperCase() + w.slice(1); };
const plural = (n, one, many) => (n === 1 ? one : many || one + "s");
const lessonNo = (id) => id.replace("-", ".");
const two = (n) => String(n).padStart(2, "0");

/** What the Shelf Edit, My routine and the finish need in the browser: the sample shelf and the shared words,
 *  already set in type. Added to a page's data by frame() when the page (or a lesson's shelf block) uses them. */
let CARRY = null;   // set by build(): course.mjs `carry.routine`, once the lesson and block it names are known to exist
function toolsData(ctx) {
  const C = COURSE.copy, S = C.shelfEdit, R = C.routine, t = (s) => inline(s, ctx);
  const sample = SAMPLE && {
    fiction: curl(SAMPLE.fiction || ""), person: SAMPLE.person ? { name: curl(SAMPLE.person.name), line: curl(SAMPLE.person.line) } : null,
    items: SAMPLE.items.map((it) => ({ id: it.id, name: curl(it.name), kind: it.kind, when: it.when, own: it.own, rx: !!it.rx, note: curl(it.note || "") })),
    worked: Object.fromEntries((SAMPLE.worked?.decisions || []).map((d) => [d.id, { decision: d.decision, why: curl(d.why || ""), question: curl(d.question || ""), who: d.who || "" }])),
  };
  return {
    sample,
    carry: CARRY,
    href: { entry: siteHref("skin-school/", ctx), course: siteHref("skin-school/course/", ctx), shelf: siteHref("skin-school/shelf/", ctx), routine: siteHref("skin-school/routine/", ctx), finish: siteHref("skin-school/finish/", ctx) },
    words: S.words.map((w) => ({ id: w.id, k: t(w.k), x: t(w.x) })),
    sections: Object.fromEntries(Object.entries(S.sections).map(([k, v]) => [k, { h: t(v.h), q: t(v.q), a: t(v.a), b: t(v.b) }])),
    spendK: t(S.spendK), spendQ: t(S.spendQ), shelfFoot: t(S.foot), rxGuard: t(S.rxGuard), turnH: t(S.turnH), turnX: t(S.turnX),
    card: { h: t(R.cardH), x: t(R.cardX), morning: t(R.morning), evening: t(R.evening), questionH: t(R.questionH), weekH: t(R.weekH), weekQ: t(R.weekQ), monthH: t(R.monthH), monthQ: t(R.monthQ), foot: t(R.foot), orderNote: t(R.orderNote), rxNote: t(R.rxNote) },
  };
}
const usesTools = (pageData) => ["entry", "course", "shelf", "routine", "finish"].includes(pageData.page) || Object.values(pageData.blocks || {}).some((b) => b && b.t === "shelf");

/* ── paper: the sorting sheet and the routine card, as the owner's workbook sets them (in the site's own type) ── */
const paperTop = (what) => `<p class="sk-paper-top"><span class="sk-paper-brand">Lum<em>ev</em>ina</span><span class="sk-paper-school">Skin School</span><span class="sk-paper-what">${what}</span></p>`;
const OBJ_ART = {
  jar: `<svg class="sk-obj-art" viewBox="0 0 120 96" aria-hidden="true" focusable="false"><path d="M27 30h66v7H27z"/><path d="M24 37h72v43a8 8 0 0 1-8 8H32a8 8 0 0 1-8-8z"/><path class="sk-obj-faint" d="M24 60h72" stroke-dasharray="3 4"/><path d="M48 68h24M44 75h32"/></svg>`,
  "jar-lid": `<svg class="sk-obj-art" viewBox="0 0 120 96" aria-hidden="true" focusable="false"><path d="M33 8h54a3 3 0 0 1 3 3v17H30V11a3 3 0 0 1 3-3z"/><path class="sk-obj-faint" d="M30 15h60"/><path d="M32 28h56v52a8 8 0 0 1-8 8H40a8 8 0 0 1-8-8z"/><path d="M48 52h24M44 59h32M48 66h24"/></svg>`,
  tube: `<svg class="sk-obj-art" viewBox="0 0 120 96" aria-hidden="true" focusable="false"><path d="M41 6h38l-6 62H47z"/><path class="sk-obj-faint" d="M42 12h36"/><path class="sk-obj-faint" d="M52 34h5M61 34h9M53 41h10M67 41h3M54 48h4M62 48h6" /><path d="M48 68h24v20H48z"/><path class="sk-obj-faint" d="M54 70v16M60 70v16M66 70v16"/></svg>`,
};
/** The owner's worked example: three objects, one way to sort them, and the fact that changes the answer. */
function workedExample(ctx, hl = 2) {
  const W = COURSE.copy.shelfEdit.worked, t = (s) => inline(s, ctx), H = `h${hl}`;
  return `<div class="sk-we-in">
<p class="sk-we-intro">${t(W.intro)}</p>
<ul class="sk-objs" role="list">${W.objects.map((o) => `<li><span class="sk-k">${t(o.k)}</span>${OBJ_ART[o.art] || ""}<span class="sk-obj-x">${t(o.x)}</span></li>`).join("")}</ul>
<p class="sk-k sk-we-k">${t(W.sortK)}</p>
<dl class="sk-sorted">${W.rows.map((r) => `<div><dt>${t(r.k)}</dt><dd>${t(r.x)}</dd></div>`).join("")}</dl>
<${H} class="sk-we-if">${t(W.whatIfH)}</${H}>
<p class="sk-we-ifx">${t(W.whatIfX)}</p>
<p class="sk-paper-foot">${t(W.foot)}</p>
</div>`;
}
/** The sorting sheet ("Your turn"). rows: { stays: [[a, b]…], goes: […], waits: […] }; missing rows print as blank lines. */
function sheetHtml(ctx, rows = {}, hl = 2) {
  const S = COURSE.copy.shelfEdit, t = (s) => inline(s, ctx), H = `h${hl + 1}`;
  const sec = (key) => { const v = S.sections[key], have = rows[key] || [], blank = Math.max(0, 2 - have.length);
    return `<div class="sk-sheet-sec" data-sec="${key}"><div class="sk-sheet-head"><${H}>${t(v.h)}</${H}><p>${t(v.q)}</p></div>
<table class="sk-sheet-t"><thead><tr><th scope="col">${t(v.a)}</th><th scope="col">${t(v.b)}</th></tr></thead><tbody>${have.map((r) => `<tr><td>${tx(r[0])}</td><td>${tx(r[1])}</td></tr>`).join("")}${"<tr><td></td><td></td></tr>".repeat(blank)}</tbody></table></div>`; };
  return `${paperTop(tx(S.crumb))}
<h${hl} class="sk-paper-h">${t(S.turnH)}</h${hl}>
<p class="sk-paper-intro">${t(S.turnX)}</p>
${sec("stays")}
${sec("goes")}
${sec("waits")}
<div class="sk-spend"><p class="sk-k">${t(S.spendK)}</p><p class="sk-spend-q">${t(S.spendQ)}</p></div>
<p class="sk-paper-foot">${t(S.foot)}</p>`;
}
/** The routine card ("By the mirror"). card: { am: [text…], pm: […], note, question, who, shopping: [{ name, on, why }], date } */
function cardHtml(ctx, card = {}, hl = 2) {
  const R = COURSE.copy.routine, t = (s) => inline(s, ctx), H = `h${hl + 1}`;
  // both columns get the same number of ruled lines, so the two lists share one set of rows (css: subgrid) and line
  // 05 of the morning sits level with line 05 of the evening even when a long name wraps
  const n = Math.max(5, (card.am || []).length, (card.pm || []).length);
  const col = (name, steps = []) => `<div class="sk-card-col"><${H}>${t(name)}</${H}><ol class="sk-card-steps" role="list">${Array.from({ length: n }, (_, i) => `<li><span class="sk-card-n">${two(i + 1)}</span><span class="sk-card-x">${steps[i] ? tx(steps[i]) : ""}</span></li>`).join("")}</ol></div>`;
  const shop = card.shopping;
  return `${paperTop("Routine card")}
<div class="sk-card-headrow"><h${hl} class="sk-paper-h">${t(R.cardH)}</h${hl}><p class="sk-card-date"><span class="sk-k">Date</span><span class="sk-card-fill">${card.date ? tx(card.date) : ""}</span></p></div>
<p class="sk-paper-intro">${t(R.cardX)}</p>
<div class="sk-card-cols" style="--sk-card-rows:${n}">${col(R.morning, card.am)}${col(R.evening, card.pm)}</div>${card.note ? `
<p class="sk-card-note"><span class="sk-k">Directions I copied</span> ${tx(card.note)}</p>` : ""}
<div class="sk-card-q"><${H} class="sk-card-qh">${t(R.questionH)}</${H}><p class="sk-card-fill">${card.question ? tx(card.question) : ""}</p>${card.who ? `<p class="sk-card-who"><span class="sk-k">Who can answer it</span> ${tx(card.who)}</p>` : ""}</div>${shop ? `
<div class="sk-card-shop"><${H} class="sk-card-qh">My shopping list</${H}>${shop.length ? `<ul role="list">${shop.map((s) => `<li${s.on ? "" : ' class="is-off"'}><span class="sk-card-shop-n">${s.on ? tx(s.name) : `<s>${tx(s.name)}</s>`}</span>${s.why ? `<span class="sk-card-shop-w">${tx(s.why)}</span>` : ""}</li>`).join("")}</ul>` : `<p class="sk-card-fill"></p>`}</div>` : ""}
<div class="sk-card-after"><${H}>${t(R.weekH)}</${H}><p class="sk-card-afterq">${t(R.weekQ)}</p><p class="sk-card-fill"></p></div>
<div class="sk-card-after"><${H}>${t(R.monthH)}</${H}><p class="sk-card-afterq">${t(R.monthQ)}</p><p class="sk-card-fill"></p></div>
<p class="sk-paper-foot">${t(R.foot)}</p>`;
}
/** The sample shelf's worked routine as a card (the entry page's filled-in example). */
function sampleCard() {
  if (!SAMPLE?.worked?.routine) return null;
  const name = Object.fromEntries(SAMPLE.items.map((it) => [it.id, it.name.replace(/,\s.*$/, "")]));
  const w = SAMPLE.worked;
  return { am: w.routine.am.map((id) => name[id] || id), pm: w.routine.pm.map((id) => name[id] || id), note: w.routine.note || "",
    question: w.question?.text || "", who: w.question?.who || "", shopping: (w.shopping || []).map((s) => ({ name: s.name, on: !!s.on, why: s.why || "" })) };
}

/* ── shared furniture ── */
const secHead = (k, h, id, x) => `<p class="sk-k sk-sec-k">${k}</p>
        <h2 class="sk-sec-h" id="${id}">${h}</h2>${x ? `
        <p class="sk-sec-x">${x}</p>` : ""}`;
const pageCrumbs = (ctx, here, via = []) => { const sep = '<span aria-hidden="true">/</span>';
  return `<nav class="jr-crumbs" aria-label="Breadcrumb"><a href="${esc(siteHref("skin-school/", ctx))}">${tx(COURSE.name)}</a>${sep}${via.map((v) => `<a href="${esc(siteHref(v.to, ctx))}">${tx(v.x)}</a>${sep}`).join("")}<span class="jr-kicker" aria-current="page">${tx(here)}</span></nav>`; };
const lessonMeta = (api) => Object.fromEntries(api.order.map((id) => { const L = api.good(id) ? api.lessons[id] : null;
  return [id, { t: curl(api.titleOf(id)), f: L ? COURSE.formats[L.format] || L.format : "", m: L ? L.minutes : null, ready: !!L }]; }));
const metaLine = (m) => (m.ready ? `${tx(m.f)}<span aria-hidden="true"> · </span>${m.m} min` : "");

/* ── /skin-school/ : the entry page, before enrollment ── */
function curriculumFacts(api) {
  const c = COURSE, order = api.order, opt = courseData(c).optional;
  const ready = order.filter(api.good), mins = ready.reduce((n, id) => n + (api.lessons[id].minutes || 0), 0);
  const mods = c.levels.flatMap((l) => l.modules), optMods = mods.filter((m) => m.optional || c.optionalModules.includes(m.n));
  const formats = [...new Set(ready.map((id) => (c.formats[api.lessons[id].format] || api.lessons[id].format).toLowerCase()))];
  return { lessons: order.length, levels: c.levels.length, modules: mods.length, optModules: optMods.length, optLessons: opt.length, core: order.length - opt.length,
    ready: ready.length, readyCore: ready.filter((id) => !opt.includes(id)).length, waiting: order.length - ready.length, mins, formats, readyIds: ready };
}
function entryPage(api) {
  const root = "../", c = COURSE, E = c.copy.entry, ctx = makeCtx({ root, index: api.opts.index, lessonId: "3-1", copy: c.copy.lesson, formats: c.formats });
  const t = (s) => inline(s, ctx), at = (p) => esc(siteHref(p, ctx));
  const meta = lessonMeta(api), F = curriculumFacts(api);
  const photo = E.photo, size = webpSize(path.join(ROOT, photo.src)) || { w: 1200, h: 1600 };

  // the three ways in: each is a plain link to its first stop; the script remembers which one was taken (v2.path)
  const stop = (s) => (s === "shelf" ? "skin-school/shelf/" : s === "course" ? "skin-school/course/" : `skin-school/lesson/${s}/`);
  const ways = Object.entries(c.paths).map(([id, p]) => `<li><a href="${at(stop(p.to[0]))}" data-sk-path="${esc(id)}"><span class="sk-toc-t">${tx(p.label)}</span><span class="sk-toc-x">${t(E.ways[id] || "")}</span></a></li>`).join("");

  // one complete free teaching moment: the first case of lesson 3-1, playable here and saved as that lesson's work
  const src = api.good("3-1") ? api.lessons["3-1"] : null, first = src && (src.body || []).find((b) => b.type === "case");
  let caseHtml = `<p class="sk-note">${t(E.caseMissing)}</p>`;
  if (first) caseHtml = renderBlocks([first], ctx).replace(`data-id="${esc(first.id)}"`, `data-id="${esc(first.id)}" data-lesson="3-1"`) +
    `\n<p class="sk-after"><a class="sk-arrow" href="${esc(lessonHref("3-1", ctx))}"><span class="sk-k">${t(E.caseNext)}</span> <span class="sk-arrow-t">${tx(src.title)}</span> <span class="sk-arrow-m">${metaLine(meta["3-1"])}, free</span></a></p>`;

  const card = sampleCard();
  const example = `<div class="sk-example-cols">
          <div class="sk-paper sk-paper--we">${paperTop(tx(c.copy.shelfEdit.worked.k))}<h3 class="sk-paper-h">${t(c.copy.shelfEdit.title)}</h3>${workedExample(ctx, 4)}</div>${card ? `
          <div class="sk-paper sk-card">${cardHtml(ctx, card, 3)}</div>` : ""}
        </div>${SAMPLE?.fiction ? `
        <p class="sk-fiction sk-example-fic">${t(SAMPLE.fiction)}</p>` : ""}`;

  // the curriculum, computed from the data so the counts are never copy
  const optNote = (m) => (m.optional || c.optionalModules.includes(m.n));
  const contents = c.levels.map((l) => `<li class="sk-cur-level"><p class="sk-k">${tx(l.tag)}</p><h3 class="sk-cur-h">${tx(l.name)}</h3><p class="sk-cur-x">${t(l.blurb)}</p>
            <ul class="sk-cur-mods" role="list">${l.modules.map((m) => { const r = m.lessons.filter(api.good).length;
    return `<li><span class="sk-cur-m">${tx(m.name)}</span><span class="sk-cur-n">${Words(m.lessons.length)} ${plural(m.lessons.length, "lesson")}${r && F.waiting ? `, ${words(r)} ready` : ""}${optNote(m) ? `. ${tx(E.contentsOptional)}` : ""}</span></li>`; }).join("")}</ul></li>`).join("\n          ");
  const counted = `${Words(F.lessons)} lessons in ${words(F.modules)} chapters, across ${words(F.levels)} levels. ${Words(F.core)} count toward finishing; the other ${words(F.optLessons)} sit in ${words(F.optModules)} optional chapters.`;
  const honest = F.waiting === 0
    ? `All ${words(F.lessons)} are written. Together they take about ${F.mins} minutes of reading and doing.`
    : `${Words(F.ready)} ${plural(F.ready, "lesson is", "lessons are")} written and open today, about ${F.mins} minutes of reading and doing. The other ${words(F.waiting)} ${plural(F.waiting, "is", "are")} not written yet, and ${plural(F.waiting, "its page says", "their pages say")} so.`;

  // the offer, rendered from course.mjs (offer.student: the student copy in docs/skin-school/review/OFFER.md).
  // While it is a proposal the block opens with "Proposed, not yet confirmed" and no enroll button is printed.
  // The later test price (offer.standard) is internal and is never printed. A line that may appear only once it is
  // confirmed (the class date and local time) is replaced by its `unset` sentence.
  const O = c.offer, P = O.pilot || {}, S = O.student || {}, proposal = O.status !== "confirmed" || !O.confirmed;
  const money = (n) => `$${n}`;
  const Fr = c.friday || {}, classSet = Fr.status === "confirmed" && Fr.confirmed && Fr.date;
  const consult = O.privateHelp ? `<a href="${at(O.privateHelp.listing || "")}">${tx(O.privateHelp.name)}</a>` : "";
  const offerText = (x) => tx(x).replace("{consult}", consult);
  const offerRow = (r) => `<div><dt>${tx(r.k)}</dt><dd>${r.price ? `<p class="sk-offer-price"><span class="sk-price">${money(P.price)}</span> <span class="sk-price-x">${tx(S.priceNote || "")}</span></p>` : ""}<p>${offerText(r.x)}</p>${r.id === "class" ? (classSet
    ? `<p>${tx(`${Fr.date}, ${Fr.timePacific} Pacific.`)}</p>` : r.unset ? `<p class="sk-offer-unset">${tx(r.unset)}</p>` : "") : ""}</dd></div>`;
  const offer = `${S.intro ? `<p class="sk-sec-p sk-offer-intro">${tx(S.intro)}</p>` : ""}
        <dl class="sk-rows sk-rows--wide sk-offer-rows">
          ${(S.rows || []).map(offerRow).join("\n          ")}
        </dl>`;

  const body = `    <article class="jr sk-page sk-entry" data-sk-entry>
      <div class="jr-open jr-open--photo">
        <header class="jr-head">
          <nav class="jr-crumbs" aria-label="Breadcrumb"><a href="${at("")}">Lumevina</a><span aria-hidden="true">/</span><span class="jr-kicker" aria-current="page">${tx(E.crumb)}</span></nav>
          <h1 class="jr-h" data-len="${headSize(E.title)}">${headSpans(E.title)}</h1>
          <p class="jr-dek">${t(E.dek)}</p>
          <div class="sk-go" data-sk-primary>
            <p><a class="sk-btn sk-btn--solid sk-btn--big" href="#case" data-sk-primary-a>${tx(E.primary)}</a></p>
            <p class="sk-go-note" data-sk-primary-note>${tx(E.primaryNote)}</p>
          </div>
          <div class="jr-by"><p class="jr-by-who">${tx(E.byLead)} ${tx(c.teacher)}</p><p class="jr-by-when">${tx(c.teacherRole)}</p></div>
        </header>
        <figure class="jr-lead sk-entry-photo"><img src="${esc(root + photo.src)}" alt="${esc(photo.alt)}" width="${size.w}" height="${size.h}" fetchpriority="high"><figcaption>${tx(photo.cap)}</figcaption></figure>
      </div>

      <section class="sk-sec sk-ways" aria-labelledby="sk-ways-h">
        ${secHead(tx(E.waysK), tx(E.waysH), "sk-ways-h", t(E.waysX))}
        <ul class="sk-toc sk-toc--ways" role="list">${ways}</ul>
      </section>

      <section class="sk-sec sk-entry-case" id="case" aria-labelledby="sk-case-h" tabindex="-1">
        ${secHead(tx(E.caseK), tx(E.caseH), "sk-case-h", t(E.caseX))}
        <div class="sk-body">
${caseHtml}
        </div>
      </section>

      <section class="sk-sec sk-example" aria-labelledby="sk-example-h">
        ${secHead(tx(E.exampleK), tx(E.exampleH), "sk-example-h", t(E.exampleX))}
        ${example}
      </section>

      <section class="sk-sec" aria-labelledby="sk-leave-h">
        ${secHead(tx(E.leaveK), tx(E.leaveH), "sk-leave-h")}
        <ol class="sk-leave" role="list">${E.leave.map((r, i) => `<li><span class="sk-leave-n">${i + 1}</span><div><h3>${t(r.h)}</h3><p>${t(r.x)}</p></div></li>`).join("")}</ol>
        <p class="sk-leave-line">${t(E.leaveLine)}</p>
      </section>

      <section class="sk-sec" aria-labelledby="sk-suits-h">
        ${secHead(tx(E.suitsK), tx(E.suitsH), "sk-suits-h")}
        <ul class="sk-ticks" role="list">${E.suits.map((x) => `<li>${t(x)}</li>`).join("")}</ul>
        <h3 class="sk-sub-h">${tx(E.notH)}</h3>
        <dl class="sk-rows sk-nots">${E.nots.map((r) => `<div><dt>${t(r.h)}</dt><dd>${t(r.x)}</dd></div>`).join("")}</dl>
      </section>

      <section class="sk-sec" id="curriculum" aria-labelledby="sk-cur-h">
        ${secHead(tx(E.contentsK), tx(E.contentsH), "sk-cur-h")}
        <p class="sk-cur-count">${tx(counted)}</p>
        <p class="sk-cur-count">${tx(honest)}</p>
        <ol class="sk-cur" role="list">
          ${contents}
        </ol>
        <p class="sk-after"><a class="sk-arrow" href="${at("skin-school/course/#lessons")}"><span class="sk-k">${tx(E.contentsLink)}</span></a></p>
      </section>

      <section class="sk-sec" aria-labelledby="sk-taught-h">
        ${secHead(tx(E.taughtK), tx(E.taughtH), "sk-taught-h")}
        ${E.taught.map((x) => `<p class="sk-sec-p">${t(x)}</p>`).join("\n        ")}
      </section>

      <section class="sk-sec sk-offer" id="offer" aria-labelledby="sk-offer-h">
        ${secHead(tx(E.offerK), tx(E.offerH), "sk-offer-h")}${proposal ? `
        <p class="sk-proposed"><strong>${tx(E.offerProposed)}</strong> ${tx(E.offerProposedX)}</p>` : ""}
        ${offer}${proposal ? "" : `
        <p class="sk-offer-enroll"><span class="sk-k">${tx(S.button || "")}</span></p>`}
${PROTECT ? `        <div class="sk-unlock" data-sk-paygate data-sk-paygate-offer></div>` : `        <div class="sk-unlock" data-sk-unlockbox>
          <p><button class="sk-btn" type="button" data-sk-unlock>${tx(c.copy.gate.button)}</button></p>
          <p class="sk-go-note">${tx(E.unlockNote)}</p>
        </div>`}
      </section>

      <section class="sk-sec sk-sell" aria-labelledby="sk-sell-h">
        ${secHead(tx(E.sellK), tx(E.sellH), "sk-sell-h")}
        <p class="sk-sec-p">${t(E.sellX)}</p>
      </section>

      <section class="jr-faq sk-faq" aria-labelledby="sk-faq-h">
        <h2 class="jr-sec-h" id="sk-faq-h">${tx(E.faqH)}</h2>
        ${E.faq.map((f) => `<details class="jr-q"><summary><span>${t(f.q)}</span></summary><p>${t(f.a)}</p></details>`).join("\n        ")}
      </section>
    </article>`;
  const pageData = { page: "entry", blocks: ctx.pageData.blocks, lessons: meta,
    entry: { primary: curl(E.primary), primaryNote: curl(E.primaryNote), returning: curl(E.returning), returningNote: curl(E.returningNote), unlocked: curl(E.unlocked), unlockedGo: curl(E.unlockedGo),
      paths: Object.fromEntries(Object.entries(c.paths).map(([id, p]) => [id, p.to])) } };
  return frame({ title: `${c.name}: a skincare course built on what you already own | Lumevina`, description: plain(E.dek), root, index: api.opts.index, body, pageData, pageClass: "sk-page-entry" });
}

/* ── /skin-school/course/ : the course home ── */
function coursePage(api) {
  const root = "../../", c = COURSE, Hc = c.copy.home, ctx = makeCtx({ root, index: api.opts.index });
  const t = (s) => inline(s, ctx), at = (p) => esc(siteHref(p, ctx));
  const meta = lessonMeta(api), F = curriculumFacts(api), opt = courseData(c).optional;
  const firstReady = api.order.find((id) => api.good(id) && !opt.includes(id)) || api.order[0];
  // A chapter with no lesson written says so once, under its name; its rows carry no state of their own (data-quiet),
  // so the page does not print the same two words on every row. A chapter with some lessons written marks the others.
  const quiet = new Set(c.levels.flatMap((l) => l.modules).filter((m) => !m.lessons.some((id) => meta[id].ready)).flatMap((m) => m.lessons));
  const state0 = (id) => (!meta[id].ready ? (quiet.has(id) ? "" : Hc.states.wait) : c.free.includes(id) ? Hc.states.free : "");
  const rowOf = (id) => `<li><a href="${esc(lessonHref(id, ctx))}" data-sk-row="${esc(id)}"${meta[id].ready ? "" : ' data-wait=""'}${quiet.has(id) ? ' data-quiet=""' : ""}><span class="sk-toc-n">${lessonNo(id)}</span><span class="sk-toc-t">${tx(meta[id].t)}</span><span class="sk-toc-m">${metaLine(meta[id])}</span><span class="sk-toc-s" data-sk-state>${tx(state0(id))}</span></a></li>`;
  // each level is a card that opens onto its modules and lessons (a <details>: it works without a script; the script
  // opens the level the student is in, and the one an address like #module-3 points into)
  const levels = c.levels.map((l) => {
    const ids = l.modules.flatMap((m) => m.lessons), core = ids.filter((id) => !opt.includes(id)), extra = ids.length - core.length;
    const mins = core.reduce((n, id) => n + (meta[id].m || 0), 0);
    return `<details class="sk-lv" id="level-${esc(l.id)}" data-sk-lv="${esc(l.id)}">
          <summary class="sk-lv-sum">
            <span class="sk-lv-n" aria-hidden="true">${l.n}</span>
            <span class="sk-lv-txt"><span class="sk-k sk-lv-k">${tx(l.tag)}</span><h3 class="sk-lv-h">${tx(l.name)}</h3><span class="sk-lv-meta">${core.length} lessons<span aria-hidden="true"> · </span>${mins} min${extra ? `<span aria-hidden="true"> · </span>${extra} optional` : ""}</span></span>
            <span class="sk-lv-prog"><span class="sk-lv-bar" aria-hidden="true"><span data-sk-lv-bar></span></span><span class="sk-lv-pn" data-sk-lv-n></span></span>
            <span class="sk-lv-tog" aria-hidden="true"></span>
          </summary>
          <div class="sk-lv-body">
          <p class="sk-level-x">${t(l.blurb)}</p>
          ${l.modules.map((m) => { const o = m.optional || c.optionalModules.includes(m.n);
    return `<div class="sk-mod" id="module-${m.n}">
            <h4 class="sk-mod-h"><span class="sk-mod-n">${m.n}</span> ${tx(m.name)}</h4>${o ? `
            <p class="sk-mod-opt">${tx(Hc.optional)}</p>` : ""}${m.lessons.some((id) => meta[id].ready) ? "" : `
            <p class="sk-mod-wait">${tx(Hc.chapterWait || Hc.states.wait)}</p>`}
            <ol class="sk-toc" role="list">${m.lessons.map(rowOf).join("")}</ol>
          </div>`; }).join("\n          ")}
          </div>
        </details>`; }).join("\n        ");
  const tool = (key, to) => `<li><a href="${at(to)}"><span class="sk-toc-t">${tx(Hc.tools[key].h)}</span><span class="sk-toc-x">${t(Hc.tools[key].x)}</span><span class="sk-toc-s" data-sk-tool="${key}"></span></a></li>`;

  // the Friday class: rendered only from course.mjs. While it is a proposal a student sees nothing at all; the
  // proposal travels in the page's review data and js/skin-school.js shows it only in review mode.
  const Fr = c.friday || {}, confirmed = Fr.status === "confirmed" && Fr.confirmed && Fr.date;
  const friday = confirmed ? `
      <section class="sk-sec sk-friday" aria-labelledby="sk-friday-h">
        ${secHead(tx(Hc.fridayK), tx(`${Fr.date}`), "sk-friday-h", tx(`${Fr.timePacific} Pacific. ${Fr.minutes} minutes.${Fr.capacity ? ` Up to ${Fr.capacity} students.` : ""}`))}
        <ol class="sk-agenda" role="list">${(Fr.agenda || []).map((a) => `<li><span class="sk-agenda-m">${a.minutes} min</span><span>${tx(a.what)}</span></li>`).join("")}</ol>
        <ul class="sk-ticks" role="list">${(Fr.rules || []).map((x) => `<li>${tx(x)}</li>`).join("")}</ul>
      </section>` : `
      <section class="sk-sec sk-friday" data-sk-friday hidden></section>`;

  const body = `    <article class="jr sk-page sk-home" data-sk-home>
      <div class="jr-open">
        <header class="jr-head">
          ${pageCrumbs(ctx, Hc.crumb)}
          <h1 class="jr-h" data-len="s">${tx(Hc.crumb)}</h1>
        </header>
      </div>
      <section class="sk-dash" aria-label="Where you are">
        <div class="sk-dash-ring sk-needs-js" data-sk-dash-ring>
          ${RING(" sk-ring-svg--dash")}
          <p class="sk-dash-n"><span data-sk-dash-n>0</span><span class="sk-dash-of"> of ${F.core}</span></p>
          <p class="sk-dash-k">lessons done</p>
        </div>
        <div class="sk-dash-main">
          <p class="sk-where" data-sk-where>${tx(`${Words(F.lessons)} lessons in ${words(F.levels)} levels. ${Words(F.ready)} ${plural(F.ready, "is", "are")} ready today.`)}</p>
          <p class="sk-progress-x" data-sk-progress-x>${tx(`${Words(F.core)} lessons count toward finishing. The optional chapters do not.`)}</p>
          <a class="sk-continue" href="${esc(lessonHref(firstReady, ctx))}" data-sk-continue-row><span class="sk-continue-in"><span class="sk-k" data-k>${tx(Hc.startK)}</span><span class="sk-continue-t" data-t>${tx(meta[firstReady].t)}</span><span class="sk-continue-m" data-m>${metaLine(meta[firstReady])}</span></span><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg></a>
        </div>
      </section>
      <aside class="sk-guest" data-sk-guest hidden>
        <p class="sk-k">${tx(Hc.guestK)}</p>
        <p>${t(Hc.guestX)}</p>
        ${PROTECT ? `<div data-sk-paygate></div>` : `<p><button class="sk-btn" type="button" data-sk-unlock>${tx(c.copy.gate.button)}</button></p>`}
      </aside>

      <!-- the student's own work comes before the forty rows of lessons: three links, always in reach -->
      <section class="sk-sec sk-tools" id="your-work" aria-labelledby="sk-tools-h">
        <h2 class="sk-sec-h" id="sk-tools-h">${tx(Hc.toolsH)}</h2>
        <ul class="sk-toc sk-toc--tools" role="list">${tool("shelf", "skin-school/shelf/")}${tool("routine", "skin-school/routine/")}${tool("finish", "skin-school/finish/")}</ul>
      </section>

      <section class="sk-sec sk-lessons" id="lessons" aria-labelledby="sk-lessons-h">
        <h2 class="sk-sec-h" id="sk-lessons-h">${tx(Hc.lessonsH)}</h2>
        <div class="sk-lvs">
        ${levels}
        </div>
      </section>${friday}

      <section class="sk-sec sk-other" aria-labelledby="sk-other-h">
        <h2 class="sk-sub-h" id="sk-other-h">${tx(Hc.otherH)}</h2>
        <p class="sk-sec-p">${t(Hc.otherX)}</p>
        <p class="sk-nojs">This control needs JavaScript, which is not running in this browser.</p>
        <p><button class="sk-btn" type="button" data-sk-fresh>${tx(Hc.otherButton)}</button></p>
        <p class="sk-status" role="status" data-sk-fresh-status></p>
      </section>
    </article>`;
  const pageData = { page: "course", blocks: {}, lessons: meta,
    home: { core: F.core, states: Hc.states, notStarted: curl(Hc.notStarted), continueK: curl(Hc.continueK), startK: curl(Hc.startK), allDone: curl(Hc.allDone),
      levels: c.levels.map((l) => ({ id: l.id, name: curl(l.name), tag: curl(l.tag), modules: l.modules.map((m) => ({ n: m.n, name: curl(m.name), lessons: m.lessons })) })) },
    // for a reviewer (?review=1) only
    review: confirmed ? null : { friday: { note: curl(Hc.fridayProposal), k: curl(Hc.fridayK), minutes: Fr.minutes, agenda: Fr.agenda || [], rules: Fr.rules || [], date: Fr.date, timePacific: Fr.timePacific, capacity: Fr.capacity, when: curl(Fr.when || ""), recap: curl(Fr.recap || "") } } };
  return frame({ title: `Your course | ${c.name} | Lumevina`, description: plain(Hc.dek), root, index: api.opts.index, body, pageData, pageClass: "sk-page-course" });
}

/* ── /skin-school/shelf/ : the Shelf Edit ── */
function shelfPage(api) {
  const root = "../../", c = COURSE, S = c.copy.shelfEdit, ctx = makeCtx({ root, index: api.opts.index });
  const t = (s) => inline(s, ctx);
  const body = `    <article class="jr sk-page sk-shelfpage">
      <div class="jr-open sk-screen">
        <header class="jr-head">
          ${pageCrumbs(ctx, S.crumb)}
          <h1 class="jr-h sk-h-accent" data-len="s">${t(S.title)}</h1>
          <p class="jr-dek">${t(S.dek)}</p>
          <p class="sk-jump"><a class="sk-link" href="#sk-turn-h">${t(S.jump)}</a></p>
        </header>
      </div>
      <details class="sk-we sk-screen" open data-sk-we>
        <summary><span class="sk-k">${t(S.worked.k)}</span></summary>
        ${workedExample(ctx, 2)}
      </details>
      <section class="sk-tool" aria-labelledby="sk-turn-h">
        <div class="sk-screen">
          <h2 class="sk-turn-h sk-h-accent" id="sk-turn-h">${t(S.turnH)}</h2>
          <p class="sk-turn-x">${t(S.turnX)}</p>
          <p class="sk-nojs sk-note">${t(S.noScript)}</p>
          <div class="sk-shelf" data-sk-shelftool></div>
        </div>
        <div class="sk-paper sk-sheet" data-sk-sheet>
${sheetHtml(ctx, {}, 3)}
        </div>
      </section>
    </article>`;
  // the second stop of "Help me simplify my routine" (course.mjs paths.simplify), offered once the shelf is sorted
  const nextId = (c.paths.simplify?.to || []).find((x) => api.order.includes(x));
  const pathNext = nextId ? { id: nextId, title: curl(api.titleOf(nextId)), href: lessonHref(nextId, ctx) } : null;
  return frame({ title: `The Shelf Edit | ${c.name} | Lumevina`, description: plain(S.dek), root, index: api.opts.index, body, pageData: { page: "shelf", blocks: {}, pathNext }, pageClass: "sk-page-shelf sk-page-paper" });
}

/* ── /skin-school/routine/ : My routine ── */
function routinePage(api) {
  const root = "../../", c = COURSE, R = c.copy.routine, ctx = makeCtx({ root, index: api.opts.index });
  const t = (s) => inline(s, ctx);
  const body = `    <article class="jr sk-page sk-routinepage">
      <div class="jr-open sk-screen">
        <header class="jr-head">
          ${pageCrumbs(ctx, R.crumb)}
          <h1 class="jr-h" data-len="${headSize(R.title)}">${headSpans(R.title)}</h1>
          <p class="jr-dek">${t(R.dek)}</p>
        </header>
      </div>
      <!-- The card is the thing the student makes, so it is on the page, at the top, as the sheet of paper it prints
           as. The builder under it (beside it on a wide screen) is how it is changed. Print shows the card alone. -->
      <section class="sk-tool sk-rt" aria-label="${esc(R.crumb)}">
        <p class="sk-nojs sk-note sk-screen sk-rt-nojs">${t(R.noScript)}</p>
        <div class="sk-paper sk-card sk-rt-card" data-sk-card>
${cardHtml(ctx, { shopping: [] }, 2)}
        </div>
        <div class="sk-screen sk-rt-edit">
          <div class="sk-routine" data-sk-routine></div>
        </div>
      </section>
    </article>`;
  return frame({ title: `My routine | ${c.name} | Lumevina`, description: plain(R.dek), root, index: api.opts.index, body, pageData: { page: "routine", blocks: {} }, pageClass: "sk-page-routine sk-page-paper" });
}

/* ── /skin-school/finish/ : the finish ── */
function finishPage(api) {
  const root = "../../", c = COURSE, Fc = c.copy.finish, ctx = makeCtx({ root, index: api.opts.index, lessonId: "finish", copy: c.copy.lesson, formats: c.formats });
  const t = (s) => inline(s, ctx), meta = lessonMeta(api), F = curriculumFacts(api), opt = courseData(c).optional;
  const sc = c.finish?.scenario;
  const scenario = sc ? renderBlocks([sc], ctx).replace(`data-id="${esc(sc.id)}"`, `data-id="${esc(sc.id)}" data-lesson="finish"`) : "";
  const ck = c.finish?.checkins || {};
  // a section that only the script can fill is not shown without it (the scenario and the check-in questions still are)
  const sec = (key, h, x, inner = "", after = "") => `<section class="sk-sec sk-fin${inner ? "" : " sk-needs-js"}" data-sk-fin="${key}" aria-labelledby="sk-fin-${key}-h">
        <h2 class="sk-sec-h" id="sk-fin-${key}-h">${tx(h)}</h2>${x ? `
        <p class="sk-sec-x">${t(x)}</p>` : ""}
        <div data-sk-live>${inner}</div>${after}
      </section>`;
  const checkStatic = `<dl class="sk-rows">${Object.values(ck).map((k) => `<div><dt>${tx(k.h)}</dt><dd>${tx(k.q)}</dd></div>`).join("")}</dl>`;
  const body = `    <article class="jr sk-page sk-finishpage" data-sk-finish>
      <div class="jr-open sk-screen">
        <header class="jr-head">
          ${pageCrumbs(ctx, Fc.crumb, [{ to: "skin-school/course/", x: c.copy.frame.lessons }])}
          <h1 class="jr-h" data-len="${headSize(Fc.title)}">${headSpans(Fc.title)}</h1>
          <p class="jr-dek">${t(Fc.dek)}</p>
        </header>
      </div>
      <div class="sk-screen">
      <p class="sk-nojs sk-note sk-fin-nojs">${t(Fc.noScript)}</p>
      ${sec("open", Fc.openH, "")}
      ${sec("drafts", Fc.draftsH, "")}
      <section class="sk-sec sk-fin" aria-labelledby="sk-fin-scenario-h">
        <h2 class="sk-sec-h" id="sk-fin-scenario-h">${tx(Fc.scenarioH)}</h2>
        <p class="sk-sec-x">${t(Fc.scenarioX)}</p>
        <div class="sk-body">
${scenario}
        </div>
      </section>
      ${sec("explain", Fc.explainH, Fc.explainX)}
      ${sec("routine", Fc.routineH, "")}
      ${sec("question", Fc.questionH, "", "", Fc.questionHelp && c.offer?.privateHelp ? `
        <p class="sk-note sk-fin-help">${tx(Fc.questionHelp).replace("{consult}", `<a href="${esc(siteHref(c.offer.privateHelp.listing || "", ctx))}">${tx(c.offer.privateHelp.name)}</a>`)}</p>` : "")}
      ${sec("checkins", Fc.checkH, Fc.checkX, checkStatic)}
      ${sec("record", Fc.recordH, Fc.recordX)}
      </div>
      <div class="sk-paper sk-record" data-sk-record hidden></div>
    </article>`;
  const pageData = { page: "finish", blocks: ctx.pageData.blocks, lessons: meta,
    finish: { core: F.core, ready: F.readyCore, optional: opt, checkins: Object.fromEntries(Object.entries(ck).map(([k, v]) => [k, { days: v.days, h: curl(v.h), q: curl(v.q), pilot: "" }]))   /* the owner's two survey questions (checkins.*.pilot) are for the pilot survey, not the student's card: contract section 10 */,
      record: { title: curl(Fc.recordTitle), line: curl(Fc.recordLine), foot: curl(Fc.recordFoot), teacher: curl(c.teacher), role: curl(c.teacherRole) },
      levels: c.levels.map((l) => ({ name: curl(l.name), tag: curl(l.tag), modules: l.modules.map((m) => ({ n: m.n, name: curl(m.name), optional: !!(m.optional || c.optionalModules.includes(m.n)), lessons: m.lessons })) })) } };
  return frame({ title: `The finish | ${c.name} | Lumevina`, description: plain(Fc.dek), root, index: api.opts.index, body, pageData, pageClass: "sk-page-finish" });
}

/** The five pages around the lessons. api: { lessons, good, titleOf, order, opts } from build(). */
export function schoolPages(api) {
  return [
    { path: "skin-school/", html: entryPage(api) },
    { path: "skin-school/course/", html: coursePage(api) },
    { path: "skin-school/shelf/", html: shelfPage(api) },
    { path: "skin-school/routine/", html: routinePage(api) },
    { path: "skin-school/finish/", html: finishPage(api) },
  ];
}

/* ── build ── */
function writeUnderOut(rel, html) {
  const file = path.resolve(ROOT, rel.endsWith("/") ? rel + "index.html" : rel);
  if (!(file + path.sep).startsWith(OUT + path.sep)) throw new Error(`refusing to write outside skin-school/: ${rel}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  return file;
}

export async function build({ index = false, dev = false, keepGoing = false, protect = false, log = console.log } = {}) {
  PROTECT = !!protect; PAID = {};
  const res = await checkAll({ dev });
  const course = res.courseData;
  setCourse(course);
  const { errors } = report(res, log);
  if (res.course.errors.length) { log("\nStopped: course.mjs has errors. Nothing was written."); return { ok: false, written: [] }; }
  if (errors && !keepGoing) { log("\nStopped: fix the errors above (or pass --keep-going to give those lessons the placeholder page). Nothing was written."); return { ok: false, written: [] }; }

  const order = res.order, lessons = res.lessons;
  let sampleShelf = null;
  try { if (exists(path.join(SRC, "sample-shelf.mjs"))) sampleShelf = (await import(pathToFileURL(path.join(SRC, "sample-shelf.mjs")).href)).default; } catch (e) { log(`  sample-shelf.mjs could not be loaded: ${e.message}`); }
  setSample(sampleShelf || course.sampleShelfFallback || null);
  const good = (id) => lessons[id] && typeof lessons[id] === "object" && !(res.results[id]?.errors.length);
  const titleOf = (id) => (good(id) ? lessons[id].title : course.titles[id] || id);
  const orig = loadOriginal(), origById = {};
  if (orig) for (const l of orig.levels) for (const m of l.modules) for (const x of m.lessons) origById[x.id] = { title: x.t, sum: x.sum, learn: x.learn, try: x.try, q: x.q, minutes: x.min, module: m.name, level: l.name };
  const ready = order.filter(good);
  setCourse(course, ready);
  META = Object.fromEntries(order.map((id) => [id, { t: curl(titleOf(id)), m: good(id) ? lessons[id].minutes : null, f: good(id) ? course.formats[lessons[id].format] || lessons[id].format : "", ready: good(id) }]));
  // My routine shows what the student typed in the routine lesson's first-draft exercise (course.mjs `carry.routine`).
  // The lesson and the block are checked here, so a renamed field is reported instead of silently showing nothing.
  CARRY = null;
  const cr = course.carry?.routine;
  if (cr && good(cr.lesson)) {
    const blk = (lessons[cr.lesson].body || []).find((b) => b.type === "try" && b.id === cr.block), ids = new Set((blk?.fields || []).map((f) => f.id));
    if (blk && ["am", "pm", "question"].every((k) => ids.has(cr[k]))) CARRY = { lesson: cr.lesson, block: cr.block, am: cr.am, pm: cr.pm, question: cr.question, title: curl(lessons[cr.lesson].title) };
    else log(`  course.mjs carry.routine: lesson ${cr.lesson} has no "try" block "${cr.block}" with fields ${cr.am}, ${cr.pm}, ${cr.question}. My routine will not show the first draft.`);
  }
  const written = [];

  for (const id of order) {
    const html = good(id)
      ? lessonPage(lessons[id], { course, titleOf, index, original: origById[id] || null, check: res.results[id] })
      : placeholderPage(id, { course, titleOf, ready, index, original: origById[id] || null, problem: res.results[id]?.errors.length ? res.results[id] : null });
    written.push(writeUnderOut(`skin-school/lesson/${id}/`, html));
  }
  const fixtureDir = path.join(OUT, "lesson", "_fixture");
  const withFixture = dev && !!lessons._fixture && good("_fixture");
  if (withFixture) written.push(writeUnderOut("skin-school/lesson/_fixture/", lessonPage(lessons._fixture, { course, titleOf, index, check: res.results._fixture, fixture: true })));
  else if (exists(fixtureDir)) fs.rmSync(fixtureDir, { recursive: true, force: true });   // the fixture is never part of a normal build

  // the pages around the lessons: entry, course home, Shelf Edit, My routine, the finish
  const around = schoolPages({ lessons, good, titleOf, order, ready, opts: { index, dev } });
  for (const p of around) written.push(writeUnderOut(p.path, p.html));

  // more pages, if someone adds scripts/skin-school-pages.mjs (same shape: [{ path, html }])
  const pagesFile = path.join(ROOT, "scripts", "skin-school-pages.mjs");
  if (exists(pagesFile)) {
    const mod = await import(pathToFileURL(pagesFile).href);
    const api = { frame, renderBlocks, makeCtx, inline, tx, esc, curl, plainText, longDate, siteHref, lessonHref, courseData, course, lessons, good, titleOf, order, ready, sampleShelf, original: origById, results: res.results, opts: { index, dev } };
    const pages = (await mod.default(api)) || [];
    for (const p of pages) written.push(writeUnderOut(p.path, p.html));
  }

  // the paid lessons' text, for functions/course (written every build, so a normal build empties it again)
  const bundle = path.join(ROOT, "server", "functions", "course", "lessons.ts");
  if (exists(path.dirname(bundle))) {
    fs.writeFileSync(bundle, `// Generated by scripts/build-skin-school.mjs${PROTECT ? " --protect" : ""}. Do not edit: rebuild.\n// Paid lessons only. Served by functions/course to signed-in students whose enrollment is paid and in date.\n// deno-lint-ignore-file\nexport const LESSONS: Record<string, { html: string; sources: string; blocks: Record<string, unknown> }> = ${JSON.stringify(PAID)};\n`);
    if (PROTECT) log(`  Protected: ${Object.keys(PAID).length} paid lessons left out of the public files and written to server/functions/course/lessons.ts.`);
  }
  log(`\nWrote ${written.length} page${written.length === 1 ? "" : "s"} under skin-school/: ${ready.length} finished lesson${ready.length === 1 ? "" : "s"} (${ready.join(", ") || "none"}), ${order.length - ready.length} placeholder${order.length - ready.length === 1 ? "" : "s"}${withFixture ? ", the fixture" : ""}, and ${around.length} pages around them (entry, course home, Shelf Edit, My routine, the finish).${index ? " Folder links end in index.html." : ""}`);
  return { ok: true, written, ready };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2);
  const out = await build({ index: a.includes("--index"), dev: a.includes("--dev"), keepGoing: a.includes("--keep-going"), protect: a.includes("--protect") });
  process.exit(out.ok ? 0 : 1);
}
