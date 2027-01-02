#!/usr/bin/env node
// Studio checks. Opens real pages in Chromium and runs the list in sites/CLAUDE.md
// ("Checks before showing anything") the same way for every site.
//
//   node sites/tools/qa.js sites/fade-district/ [sites/other/page.html ...]
//        --out <dir>     where report.json and the screenshots go (default: ./qa-out/<name>)
//        --quick         390 and 1440 px only, plus the other modes
//        --all           screenshot every screen of long pages (default: the first 12)
//        --allow <host>  an outside host a page is allowed to call (repeatable)
//        --at <HH:MM>    the hour a demo is opened at (?demoTime=, core/API.md section 10), so that pictures
//                        taken at night show the shop open: --at 11:20. Without it the real time counts
//        QA_JOBS=2       how many pages to open at once (default 6)
//        QA_STILL=1      without WebGL: what a visitor without it sees, and much faster where the computer has no
//                        graphics chip. Run a page with a drawing once with it, and once without it and --quick
//
// Exit code 1 when any check fails. CHECK lines are not failures: they need a person
// (or an agent) to look at the named screenshot and decide.
//
// As a library, for flows the command line cannot reach (open sheets, payment steps):
//   const qa = require("../tools/qa.js");
//   const s = await qa.start();                               // serves the repo, starts Chromium
//   const page = await qa.page(s, { width: 390, height: 844 });
//   await page.goto(s.base + "/sites/fade-district/");
//   const m = await qa.inspect(page);                         // layout, tap targets, contrast, ...
//   await qa.sheet(page, "/abs/path/name");                   // scroll and screenshot every screen
//   await s.close();
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const REPO = path.resolve(__dirname, "..", "..");
const TYPES = {
  html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8", json: "application/json", webmanifest: "application/manifest+json",
  svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
  avif: "image/avif", gif: "image/gif", ico: "image/x-icon", woff2: "font/woff2", woff: "font/woff",
  ttf: "font/ttf", otf: "font/otf", mp4: "video/mp4", webm: "video/webm", txt: "text/plain; charset=utf-8",
  xml: "application/xml", map: "application/json", wasm: "application/wasm", ics: "text/calendar",
};
const SIZES = [[360, 740], [390, 844], [768, 1024], [1024, 768], [1440, 900]];
const JOBS = Math.max(1, parseInt(process.env.QA_JOBS || "6", 10));      // pages open at the same time

/* Run the jobs, at most JOBS at once. Findings keep the order of the list. */
async function inParallel(jobs) {
  const results = new Array(jobs.length);
  let next = 0;
  const worker = async () => { while (next < jobs.length) { const i = next++; results[i] = await jobs[i](); } };
  await Promise.all(Array.from({ length: Math.min(JOBS, jobs.length) }, worker));
  return results;
}

// ---------------------------------------------------------------- server

function serve(root) {
  root = root || REPO;
  const server = http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch (e) { res.writeHead(400); return res.end(); }
    let file = path.join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    fs.stat(file, (err, st) => {
      if (!err && st.isDirectory()) {
        if (!p.endsWith("/")) { res.writeHead(301, { Location: p + "/" }); return res.end(); }
        file = path.join(file, "index.html");
      }
      fs.readFile(file, (e2, buf) => {
        if (e2) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
        const ext = path.extname(file).slice(1).toLowerCase();
        res.writeHead(200, { "Content-Type": TYPES[ext] || "application/octet-stream", "Cache-Control": "no-store" });
        res.end(buf);
      });
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => {
    resolve({ server, base: "http://127.0.0.1:" + server.address().port });
  }));
}

async function start(opts) {
  opts = opts || {};
  const { chromium } = require("playwright");
  const { server, base } = await serve(opts.root);
  const browser = await chromium.launch(process.env.QA_STILL ? { args: ["--disable-3d-apis"] } : {});
  return { browser, base, server, allow: new Set(opts.allow || []), close: async () => { await browser.close(); server.close(); } };
}

// One page in its own context. Outside hosts are blocked and recorded on page.qa.
async function page(s, o) {
  o = o || {};
  const ctx = await s.browser.newContext({
    viewport: { width: o.width || 390, height: o.height || 844 },
    deviceScaleFactor: o.scale || 1,
    isMobile: (o.width || 390) < 700, hasTouch: (o.width || 390) < 1000,
    javaScriptEnabled: o.js !== false,
    reducedMotion: o.reducedMotion ? "reduce" : "no-preference",
    serviceWorkers: "block",
    timezoneId: o.tz || "America/Los_Angeles", locale: "en-US",
  });
  const log = { errors: [], failed: [], outside: new Set() };
  await ctx.route("**/*", (route) => {
    const u = route.request().url();
    if (/^(data|blob|about):/.test(u)) return route.continue();
    const h = new URL(u).hostname;
    if (h === "127.0.0.1" || h === "localhost" || s.allow.has(h)) return route.continue();
    log.outside.add(h);
    return route.abort();
  });
  if (o.fontScale && o.fontScale !== 1) {
    // The 200% test: the reader's own text size, doubled.
    await ctx.addInitScript((pct) => {
      const set = () => { if (document.documentElement) document.documentElement.style.setProperty("font-size", pct + "%", "important"); };
      set(); document.addEventListener("readystatechange", set);
    }, Math.round(o.fontScale * 100));
  }
  const p = await ctx.newPage();
  p.on("pageerror", (e) => log.errors.push("page error: " + String(e && e.message || e).slice(0, 300)));
  p.on("console", (m) => { if (m.type() === "error") log.errors.push("console: " + m.text().slice(0, 300)); });
  p.on("requestfailed", (r) => { const u = r.url(); if (u.startsWith(s.base)) log.failed.push(u.replace(s.base, "") + " (" + ((r.failure() || {}).errorText || "failed") + ")"); });
  p.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(s.base)) log.failed.push(r.url().replace(s.base, "") + " (" + r.status() + ")"); });
  p.qa = log;
  p.qaClose = () => ctx.close();
  return p;
}

async function settle(p) {
  try { await p.waitForLoadState("networkidle", { timeout: 8000 }); } catch (e) { /* long polls are fine */ }
  try { await p.evaluate(() => document.fonts && document.fonts.ready); } catch (e) { /* JS off */ }
  await p.waitForTimeout(350);
}

async function scrollThrough(p) {
  const h = p.viewportSize().height;
  let y = 0;
  for (let i = 0; i < 80; i++) {
    const total = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0));
    if (y >= total - h) break;
    y += Math.round(h * 0.8);
    await p.evaluate((to) => window.scrollTo(0, to), y);
    await p.waitForTimeout(70);
  }
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(250);
}

// ---------------------------------------------------------------- in-page measurements

function measure() {
  const vw = document.documentElement.clientWidth;
  const out = { vw, title: document.title, lang: document.documentElement.lang || null };
  const short = (el) => {
    if (!el || !el.tagName) return "";
    let s = el.tagName.toLowerCase();
    if (el.id) s += "#" + el.id;
    const c = (el.getAttribute("class") || "").trim().split(/\s+/).filter(Boolean).slice(0, 2).join(".");
    if (c) s += "." + c;
    return s;
  };
  const label = (el) => (el.getAttribute("aria-label") || el.innerText || el.value || el.getAttribute("title") || el.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 40);
  const shown = (el) => {
    for (let a = el; a && a.nodeType === 1; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse" || parseFloat(cs.opacity) === 0) return false;
      if (a.hasAttribute("inert") || a.hasAttribute("hidden")) return false;
      if (a.tagName === "DIALOG" && !a.open) return false;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    if (r.right <= 0 || r.left >= vw) return false;           // parked off-canvas
    for (let a = el, n = 0; a && a.nodeType === 1 && n < 4; a = a.parentElement, n++) {   // screen-reader-only text
      const cs = getComputedStyle(a);
      if (cs.position !== "absolute" && cs.position !== "fixed") continue;
      const ar = a.getBoundingClientRect();
      if (/^rect\(0|^rect\(1px/.test(cs.clip) || /inset\((50|100)%/.test(cs.clipPath) || (ar.width <= 2 && ar.height <= 2)) return false;
    }
    // fully clipped away by a closed container
    let x1 = r.left, x2 = r.right, y1 = r.top, y2 = r.bottom;
    for (let a = el.parentElement; a; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX !== "visible" || cs.overflowY !== "visible") {
        const ar = a.getBoundingClientRect();
        if (cs.overflowX !== "visible") { x1 = Math.max(x1, ar.left); x2 = Math.min(x2, ar.right); }
        if (cs.overflowY !== "visible") { y1 = Math.max(y1, ar.top); y2 = Math.min(y2, ar.bottom); }
        if (x2 - x1 < 1 || y2 - y1 < 1) return false;
      }
    }
    return true;
  };

  // 1. sideways scrolling
  const de = document.documentElement;
  out.sideways = Math.max(de.scrollWidth, document.body ? document.body.scrollWidth : 0) - de.clientWidth;
  out.wide = [];
  if (out.sideways > 1) {
    const seen = [];
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const right = r.right + window.scrollX;
      if (right > vw + 1) seen.push({ el: short(el), right: Math.round(right), text: label(el).slice(0, 30) });
    }
    seen.sort((a, b) => b.right - a.right);
    out.wide = seen.slice(0, 8);
  }

  // 2. text: cut off, overlapping, too small, low contrast
  const parse = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const behind = (el) => {               // a shape of the element's own, drawn behind its words with ::before or ::after
    for (const which of ["::before", "::after"]) {
      const ps = getComputedStyle(el, which);
      if (/^(none|normal)$/.test(ps.content) || ps.display === "none" || ps.position !== "absolute" || !(parseInt(ps.zIndex, 10) < 0) || /inset\([^)]*100%/.test(ps.clipPath)) continue;
      const c = parse(ps.backgroundColor);
      if (c && c.a > 0) return c;
    }
    return null;
  };
  const backdrop = (el) => {             // the solid colour behind el, or null when a picture or gradient is involved
    const layers = [];
    for (let a = el; a && a.nodeType === 1; a = a.parentElement) {
      const cs = getComputedStyle(a), b = behind(a);
      if (b) { layers.push(b); if (b.a >= 1) break; }
      if (cs.backgroundImage && cs.backgroundImage !== "none") return null;
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; }
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base);
    return base;
  };
  const pinned = (el) => { for (let a = el; a && a.nodeType === 1; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === "fixed" || p === "sticky") return true; } return false; };

  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node, guard = 0;
  while ((node = walker.nextNode()) && guard < 6000) {
    if (!node.nodeValue || !node.nodeValue.trim()) continue;
    const el = node.parentElement;
    if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(el.tagName)) continue;
    if (el.closest("[aria-hidden='true'], [data-qa='skip']")) continue;
    if (!shown(el)) continue;
    guard++;
    const range = document.createRange(); range.selectNodeContents(node);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width > 3 && r.height > 3);
    if (!rects.length) continue;
    texts.push({ el, node, rects, text: node.nodeValue.trim().replace(/\s+/g, " ") });
  }

  out.cut = []; out.small = []; out.contrast = []; out.contrastUnknown = 0;
  const cutSeen = new Set(), smallSeen = new Set(), conSeen = new Set();
  for (const t of texts) {
    const cs = getComputedStyle(t.el);
    const size = parseFloat(cs.fontSize);
    // cut off: partly outside a clipping ancestor, or wider than its own clipped box
    for (const r of t.rects) {
      let hit = null, rolls = false;               // rolls: it stands in a row that scrolls sideways, so the rest can be reached
      for (let a = t.el; a && a.nodeType === 1 && !hit; a = a.parentElement) {
        const as = getComputedStyle(a);
        const ar = a.getBoundingClientRect();
        const clipX = as.overflowX === "hidden" || as.overflowX === "clip";
        const clipY = as.overflowY === "hidden" || as.overflowY === "clip";
        if (clipX && !rolls && r.left < ar.right - 1 && r.right > ar.right + 1.5) hit = a;
        if (clipX && !rolls && r.right > ar.left + 1 && r.left < ar.left - 1.5) hit = a;
        if (clipY && r.top < ar.bottom - 1 && r.bottom > ar.bottom + 3) hit = a;
        if (/auto|scroll/.test(as.overflowX) && a !== document.documentElement && a !== document.body && a.scrollWidth > a.clientWidth + 1) rolls = true;
      }
      if (!hit && !rolls && r.right > vw + 1.5 && r.left < vw && out.sideways <= 1) hit = document.documentElement;
      if (hit && !cutSeen.has(t.el)) { cutSeen.add(t.el); if (out.cut.length < 14) out.cut.push({ el: short(t.el), by: short(hit), text: t.text.slice(0, 40), y: Math.round(r.top + window.scrollY) }); }
    }
    if (size < 11.5 && !smallSeen.has(t.el)) { smallSeen.add(t.el); if (out.small.length < 14) out.small.push({ el: short(t.el), px: Math.round(size * 10) / 10, text: t.text.slice(0, 30) }); }
    // contrast
    if (!conSeen.has(t.el)) {
      conSeen.add(t.el);
      const fg = parse(cs.color), bg = backdrop(t.el);
      if (!fg || !bg) out.contrastUnknown++;
      else {
        let alpha = fg.a;
        for (let a = t.el; a && a.nodeType === 1; a = a.parentElement) alpha *= parseFloat(getComputedStyle(a).opacity);
        const mixed = over({ r: fg.r, g: fg.g, b: fg.b, a: alpha }, bg);
        const l1 = lum(mixed), l2 = lum(bg);
        const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        const big = size >= 24 || (size >= 18.66 && parseInt(cs.fontWeight, 10) >= 700);
        if (ratio < (big ? 3 : 4.5) - 0.05) out.contrast.push({ el: short(t.el), ratio: Math.round(ratio * 100) / 100, px: Math.round(size), text: t.text.slice(0, 30) });
      }
    }
  }
  // words broken in the middle: "Skin Fad/e", or one letter to a line at large text sizes
  out.broke = []; out.brokeCount = 0;
  let wordsLeft = 5000;
  for (const t of texts) {
    if (t.rects.length < 2 || wordsLeft <= 0) continue;
    const re = /[\p{L}\p{N}$][\p{L}\p{N}$.,'’]+/gu;             // a hyphen, slash or soft hyphen is a fair place to break
    let w;
    while ((w = re.exec(t.node.nodeValue)) && wordsLeft-- > 0) {
      const range = document.createRange();
      range.setStart(t.node, w.index); range.setEnd(t.node, w.index + w[0].length);
      const lines = [];
      for (const r of range.getClientRects()) if (r.width > 0.5 && !lines.some((y) => Math.abs(y - r.top) < r.height * 0.5)) lines.push(r.top);
      if (lines.length > 1) { out.brokeCount++; if (out.broke.length < 10) out.broke.push({ el: short(t.el), word: w[0].slice(0, 24), lines: lines.length }); }
    }
  }
  out.contrastCount = out.contrast.length;
  out.contrast = out.contrast.sort((a, b) => a.ratio - b.ratio).slice(0, 14);
  out.smallCount = smallSeen.size; out.cutCount = cutSeen.size;

  // overlapping text (prices printed on top of names, and so on)
  out.overlap = [];
  const boxes = [];
  for (const t of texts) { if (pinned(t.el)) continue; for (const r of t.rects) boxes.push({ t, r }); }
  boxes.sort((a, b) => a.r.top - b.r.top);
  const pairSeen = new Set();
  for (let i = 0; i < boxes.length && out.overlap.length < 12; i++) {
    const a = boxes[i];
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (b.r.top >= a.r.bottom) break;
      if (a.t === b.t || a.t.el === b.t.el || a.t.el.contains(b.t.el) || b.t.el.contains(a.t.el)) continue;
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (w <= 2 || h <= 2) continue;
      const smaller = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
      if (w * h < smaller * 0.25) continue;
      const key = short(a.t.el) + "|" + short(b.t.el) + "|" + a.t.text.slice(0, 12);
      if (pairSeen.has(key)) continue;
      pairSeen.add(key);
      out.overlap.push({ a: short(a.t.el) + " “" + a.t.text.slice(0, 24) + "”", b: short(b.t.el) + " “" + b.t.text.slice(0, 24) + "”", y: Math.round(a.r.top + window.scrollY) });
      if (out.overlap.length >= 12) break;
    }
  }

  // 3. tap targets
  out.taps = []; out.inlineLinks = 0; out.tapTotal = 0;
  const controls = document.querySelectorAll("a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link], [role=switch], [role=checkbox], [role=radio], [tabindex]:not([tabindex='-1'])");
  for (const el of controls) {
    if (el.disabled || el.closest("[data-qa='skip']")) continue;
    if (!shown(el)) continue;
    let r = el.getBoundingClientRect();
    if (el.tagName === "INPUT" && /^(checkbox|radio)$/.test(el.type)) {
      const lab = el.closest("label") || (el.id && document.querySelector("label[for='" + CSS.escape(el.id) + "']"));
      if (lab) { const lr = lab.getBoundingClientRect(); r = { width: Math.max(r.width, lr.width), height: Math.max(r.height, lr.height), top: lr.top }; }
    }
    if (el.tagName === "A" && getComputedStyle(el).display === "inline") {
      let block = el.parentElement;
      while (block && getComputedStyle(block).display === "inline") block = block.parentElement;
      const rest = block ? (block.innerText || "").length - (el.innerText || "").length : 0;
      if (rest >= 25) { out.inlineLinks++; continue; }        // a link inside a sentence
    }
    out.tapTotal++;
    if (r.width < 43.5 || r.height < 43.5) out.taps.push({ el: short(el), w: Math.round(r.width), h: Math.round(r.height), text: label(el), y: Math.round(r.top + window.scrollY) });
  }
  out.tapCount = out.taps.length;
  out.taps = out.taps.slice(0, 20);

  // 4. pictures that did not load, links to nowhere, card fields
  out.broken = Array.from(document.images).filter((i) => i.complete && i.naturalWidth === 0 && (i.currentSrc || i.src)).map((i) => (i.getAttribute("src") || "").slice(0, 80)).slice(0, 10);
  out.dead = Array.from(document.querySelectorAll("a[href^='#']")).filter((a) => { const id = a.getAttribute("href").slice(1); return id && !document.getElementById(decodeURIComponent(id)) && !document.getElementsByName(id).length; }).map((a) => a.getAttribute("href") + " “" + label(a).slice(0, 24) + "”").slice(0, 10);
  out.cardFields = Array.from(document.querySelectorAll("input")).filter((i) => /^cc-/.test(i.autocomplete || "") || /card.?number|cvc|cvv|security.?code/i.test((i.name || "") + " " + (i.placeholder || "") + " " + (i.getAttribute("aria-label") || ""))).length;

  // 5. head
  const robots = (document.querySelector("meta[name='robots']") || {}).content || "";
  out.robots = robots;
  out.viewportMeta = !!document.querySelector("meta[name='viewport']");
  out.h1 = document.querySelectorAll("h1").length;
  out.words = ((document.body.innerText || "").match(/\S+/g) || []).length;
  out.height = Math.max(de.scrollHeight, document.body.scrollHeight);
  return out;
}

async function inspect(p) { return p.evaluate(measure); }

// Scroll the page screen by screen and save sheets of screens side by side.
async function sheet(p, basePath, o) {
  o = o || {};
  const vp = p.viewportSize();
  const perSheet = Math.max(1, Math.floor(1560 / vp.width));
  const total = await p.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0));
  const count = Math.min(Math.max(1, Math.ceil(total / vp.height)), o.max || 12);
  const shots = [];
  for (let i = 0; i < count; i++) {
    await p.evaluate((y) => window.scrollTo(0, y), i * vp.height);
    await p.waitForTimeout(130);
    shots.push((await p.screenshot({ type: "jpeg", quality: 88 })).toString("base64"));
  }
  await p.evaluate(() => window.scrollTo(0, 0));
  const files = [];
  const ctx = await p.context().browser().newContext({ viewport: { width: perSheet * (vp.width + 8) + 8, height: vp.height + 16 } });
  const s = await ctx.newPage();
  for (let i = 0; i < shots.length; i += perSheet) {
    const part = shots.slice(i, i + perSheet);
    await s.setViewportSize({ width: part.length * (vp.width + 8) + 8, height: vp.height + 16 });
    await s.setContent("<body style='margin:0;padding:8px;background:#777;display:flex;gap:8px'>" + part.map((b) => "<img style='display:block' width='" + vp.width + "' height='" + vp.height + "' src='data:image/jpeg;base64," + b + "'>").join("") + "</body>");
    const file = basePath + "-" + String(i / perSheet + 1).padStart(2, "0") + ".jpg";
    await s.screenshot({ path: file, type: "jpeg", quality: 88 });
    files.push(file);
  }
  await ctx.close();
  return { files, screens: count, of: Math.ceil(total / vp.height) };
}

// ---------------------------------------------------------------- shop.js facts for the JavaScript-off check

function readShop(file) {
  try {
    const w = {};
    w.window = w; w.self = w; w.globalThis = w;
    vm.createContext(w);
    vm.runInContext(fs.readFileSync(file, "utf8"), w, { timeout: 2000 });
    // Older sites write "const SHOP = ...", which is not a property of window.
    const named = vm.runInContext("typeof SHOP === 'object' ? SHOP : null", w);
    if (named) return named;
    for (const k of Object.keys(w)) {
      const v = w[k];
      if (v && typeof v === "object" && (Array.isArray(v.services) || Array.isArray(v.items) || Array.isArray(v.packages))) return v;
    }
  } catch (e) { return { error: String(e.message || e) }; }
  return null;
}
/* "$12", "$12.00", or the bare number standing on its own: "12", "12.00", "3.25". */
function hasPrice(text, price) {
  const number = price.slice(1).replace(".", "\\.");
  return new RegExp("(^|[^\\d.,])\\$?" + number + "(\\.00)?(?![\\d]|[.,]\\d)").test(text);
}

function shopFacts(shop) {
  const facts = [];
  const money = (c) => { const d = c / 100; return "$" + (Number.isInteger(d) ? String(d) : d.toFixed(2)); };
  for (const key of ["services", "items", "packages"]) {
    const list = Array.isArray(shop[key]) ? shop[key] : Object.values(shop[key] || {});
    for (const x of list) {
      if (!x || x.hidden || !x.name) continue;
      let price = null;
      if (typeof x.priceCents === "number") price = money(x.priceCents);
      else if (typeof x.price === "number") price = "$" + x.price;
      facts.push({ name: String(x.name), price });
    }
  }
  return facts;
}

// ---------------------------------------------------------------- one page, every mode

async function checkPage(s, rel, opts) {
  const url = s.base + "/" + rel.replace(/^\/+/, "") + (opts.at ? (rel.includes("?") ? "&" : "?") + "demoTime=" + encodeURIComponent(opts.at) : "");
  const name = rel.replace(/^\/+|\/+$/g, "").replace(/\.html$/, "").replace(/[^a-z0-9]+/gi, "-") || "root";
  const out = opts.out;
  fs.mkdirSync(out, { recursive: true });
  const rep = { page: rel, url, fails: [], checks: [], runs: {} };
  /* Each mode collects its own findings, so modes can run side by side and still report in order. */
  const mode = (run) => async () => {
    const found = { fails: [], checks: [] };
    await run((m) => found.fails.push(m), (m) => found.checks.push(m));
    return found;
  };
  const sizes = opts.quick ? SIZES.filter((x) => x[0] === 390 || x[0] === 1440) : SIZES;

  const runs = sizes.map(([w, h]) => ({ key: String(w), w, h })).concat([{ key: "360-text200", w: 360, h: 740, fontScale: 2 }]);
  const jobs = runs.map((r) => mode(async (fail, check) => {
    const p = await page(s, { width: r.w, height: r.h, fontScale: r.fontScale });
    let m = null;
    try {
      const resp = await p.goto(url, { waitUntil: "load", timeout: 45000 });
      if (!resp || resp.status() >= 400) fail(r.key + ": the page did not load (" + (resp ? resp.status() : "no response") + ")");
      await settle(p); await scrollThrough(p);
      m = await inspect(p);
      const sh = await sheet(p, path.join(out, name + "-" + r.key), { max: opts.all ? 60 : (r.w >= 1024 ? 6 : r.w >= 768 ? 8 : 12) });
      m.sheets = sh.files.map((f) => path.basename(f)); m.screens = sh.of;
    } catch (e) { fail(r.key + ": " + String(e.message || e).split("\n")[0]); }
    if (m) {
      rep.runs[r.key] = m;
      const at = " at " + r.key + " px" + (r.fontScale ? " with text at 200%" : "");
      if (m.sideways > 1) fail("Scrolls sideways by " + m.sideways + " px" + at + ". Widest: " + m.wide.slice(0, 3).map((x) => x.el + " (to " + x.right + ")").join(", "));
      if (m.cutCount) fail(m.cutCount + " piece(s) of text cut off" + at + ": " + m.cut.slice(0, 4).map((x) => "“" + x.text + "” in " + x.el + " by " + x.by).join("; "));
      if (m.brokeCount) fail(m.brokeCount + " word(s) broken in the middle" + at + ": " + m.broke.slice(0, 5).map((x) => "“" + x.word + "” over " + x.lines + " lines in " + x.el).join("; "));
      if (m.overlap.length) check(m.overlap.length + " possible text overlap(s)" + at + " (look at " + m.sheets[0] + "): " + m.overlap.slice(0, 3).map((x) => x.a + " over " + x.b + " near y " + x.y).join("; "));
      if (m.tapCount && !r.fontScale) fail(m.tapCount + " of " + m.tapTotal + " tap target(s) under 44 px" + at + ": " + m.taps.slice(0, 6).map((x) => "“" + x.text + "” " + x.w + "x" + x.h + " (" + x.el + ")").join("; "));
      if (m.broken.length) fail("Picture(s) did not load" + at + ": " + m.broken.join(", "));
      if (!r.fontScale && (r.w === 390 || r.w === 1440)) {
        if (m.contrastCount) fail(m.contrastCount + " piece(s) of text below the contrast minimum" + at + ": " + m.contrast.slice(0, 5).map((x) => "“" + x.text + "” " + x.ratio + ":1 at " + x.px + " px (" + x.el + ")").join("; "));
        if (m.smallCount) check(m.smallCount + " piece(s) of text under 11.5 px" + at + ": " + m.small.slice(0, 5).map((x) => "“" + x.text + "” " + x.px + " px").join("; "));
      }
      if (r.w === 390 && !r.fontScale) {
        if (!/noindex/i.test(m.robots) || !/nofollow/i.test(m.robots)) fail("The robots line must say noindex, nofollow. Found: " + (m.robots || "none"));
        if (!m.viewportMeta) fail("No viewport meta tag");
        if (!m.lang) fail("The html tag has no lang");
        if (m.h1 !== 1) check("The page has " + m.h1 + " h1 headings (one is usual)");
        if (m.cardFields) fail("The page draws its own card field(s). The payment step must come from the core.");
        if (m.dead.length) fail("Links to a place that is not on the page: " + m.dead.join(", "));
        if (m.inlineLinks) check(m.inlineLinks + " link(s) inside sentences were not held to 44 px. Make sure none is the only way to do something.");
      }
    }
    if (p.qa.errors.length) fail("Errors in the console at " + r.key + ": " + Array.from(new Set(p.qa.errors)).slice(0, 4).join(" | "));
    if (p.qa.failed.length) fail("Files that did not load at " + r.key + ": " + Array.from(new Set(p.qa.failed)).slice(0, 6).join(", "));
    if (p.qa.outside.size) fail("The page called outside hosts at " + r.key + ": " + Array.from(p.qa.outside).join(", "));
    await p.qaClose();
  }));

  // JavaScript off
  jobs.push(mode(async (fail, check) => {
    const p = await page(s, { width: 390, height: 844, js: false });
    try {
      await p.goto(url, { waitUntil: "load", timeout: 45000 });
      await settle(p);
      const text = (await p.evaluate(() => document.body.innerText || "")).replace(/\s+/g, " ");
      const words = (text.match(/\S+/g) || []).length;
      const sh = await sheet(p, path.join(out, name + "-nojs"), { max: 8 });
      const dead = await p.evaluate(() => Array.from(document.querySelectorAll("a[href^='#']")).filter((a) => { const id = a.getAttribute("href").slice(1); return id && !document.getElementById(decodeURIComponent(id)); }).map((a) => a.getAttribute("href")).slice(0, 8));
      rep.runs.nojs = { words, sheets: sh.files.map((f) => path.basename(f)), dead };
      // A page behind a private link or a sign-in can not show anything without a script. It has to say so, and how to
      // reach the shop; the price list belongs to the front page.
      const behindLink = /\/(account|owner|gift|pass|order)\.html$/i.test("/" + rel);
      if (words < (behindLink ? 8 : 60)) fail("With JavaScript off the page shows only " + words + " words");
      if (dead.length) fail("With JavaScript off these links go nowhere: " + Array.from(new Set(dead)).join(", "));
      const shopFile = opts.shop || path.join(REPO, rel.replace(/[^/]*\.html$/, ""), "shop.js");
      if (!behindLink && fs.existsSync(shopFile)) {
        const shop = readShop(shopFile);
        if (!shop || shop.error) check("Could not read " + path.relative(REPO, shopFile) + (shop && shop.error ? ": " + shop.error : ""));
        else {
          // pages set curved apostrophes, shop.js may keep the shop's own straight ones: the same name either way
          const same = (t) => t.toLowerCase().replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ");
          const low = same(text);
          const facts = shopFacts(shop);
          const noName = facts.filter((f) => !low.includes(same(f.name)));
          // "$1,100" and "$1100" are the same price, "Free" stands for $0, and a menu that says "prices in dollars"
          // or a table of prices may leave the sign out
          const plain = text.replace(/(\$\d{1,3}),(\d{3})/g, "$1$2");
          const noPrice = facts.filter((f) => f.price && !(f.price === "$0" && /\bfree\b/i.test(text)) && !hasPrice(plain, f.price));
          rep.runs.nojs.facts = facts.length;
          if (noName.length) fail("With JavaScript off, " + noName.length + " of " + facts.length + " names from shop.js are missing: " + noName.slice(0, 6).map((f) => f.name).join(", "));
          if (noPrice.length) fail("With JavaScript off, " + noPrice.length + " price(s) from shop.js are missing: " + noPrice.slice(0, 6).map((f) => f.name + " " + f.price).join(", "));
        }
      }
    } catch (e) { fail("JavaScript off: " + String(e.message || e).split("\n")[0]); }
    await p.qaClose();
  }));

  // Reduced motion: the page must hold still
  jobs.push(mode(async (fail) => {
    const p = await page(s, { width: 390, height: 844, reducedMotion: true });
    try {
      await p.goto(url, { waitUntil: "load", timeout: 45000 });
      await settle(p); await scrollThrough(p);
      await p.waitForTimeout(600);
      // a drawing that arrives late changes the picture once and then rests; what never rests is the fault
      let a = await p.screenshot(); await p.waitForTimeout(900); let b = await p.screenshot();
      for (let i = 0; i < 3 && !a.equals(b); i++) { a = b; await p.waitForTimeout(900 * (i + 1)); b = await p.screenshot(); }
      const moving = await p.evaluate(() => document.getAnimations().filter((x) => x.playState === "running" && x.effect && (x.effect.getComputedTiming().duration > 20)).map((x) => { const t = x.effect.target; return t ? (t.tagName.toLowerCase() + (t.id ? "#" + t.id : "") + (t.className && t.className.baseVal === undefined ? "." + String(t.className).split(" ")[0] : "")) : "?"; }).slice(0, 6));
      const video = await p.evaluate(() => Array.from(document.querySelectorAll("video")).filter((v) => !v.paused).length);
      rep.runs.reduced = { still: a.equals(b), moving, video };
      if (!a.equals(b) || moving.length) fail("Under reduced motion the first screen still moves" + (moving.length ? ": " + moving.join(", ") : ""));
      if (video) fail("Under reduced motion " + video + " video(s) keep playing");
      if (p.qa.errors.length) fail("Errors in the console under reduced motion: " + p.qa.errors.slice(0, 3).join(" | "));
    } catch (e) { fail("Reduced motion: " + String(e.message || e).split("\n")[0]); }
    await p.qaClose();
  }));

  for (const found of await inParallel(jobs)) { rep.fails.push(...found.fails); rep.checks.push(...found.checks); }
  fs.writeFileSync(path.join(out, name + "-report.json"), JSON.stringify(rep, null, 1));
  return rep;
}

async function main() {
  const args = process.argv.slice(2);
  const pages = []; const opts = { allow: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--out") opts.out = path.resolve(args[++i]);
    else if (a === "--shop") opts.shop = path.resolve(args[++i]);
    else if (a === "--allow") opts.allow.push(args[++i]);
    else if (a === "--at") opts.at = args[++i];
    else if (a === "--quick") opts.quick = true;
    else if (a === "--all") opts.all = true;
    else pages.push(a);
  }
  if (!pages.length) { console.error("usage: node sites/tools/qa.js sites/<folder>/ [more pages] [--out dir] [--quick] [--all] [--allow host] [--at 11:20]"); process.exit(2); }
  if (opts.at !== undefined && !/^(\d{4}-\d{2}-\d{2}T)?([01]?\d|2[0-3]):[0-5]\d$/.test(opts.at || "")) { console.error("--at takes an hour like 11:20, or a day and an hour like 2027-01-05T11:20"); process.exit(2); }
  if (!opts.out) opts.out = path.resolve("qa-out", pages[0].replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9]+/gi, "-") || "root");
  const s = await start({ allow: opts.allow });
  let bad = 0;
  for (const rel of pages) {
    const rep = await checkPage(s, rel, opts);
    console.log("\n" + rel);
    for (const f of rep.fails) console.log("  FAIL  " + f);
    for (const c of rep.checks) console.log("  CHECK " + c);
    if (!rep.fails.length) console.log("  PASS  six widths, tap targets, contrast, console, JavaScript off, reduced motion");
    bad += rep.fails.length;
  }
  console.log("\nScreenshots and reports: " + opts.out + "\nLook at the screenshots. A pass here does not mean the page looks right.");
  await s.close();
  process.exit(bad ? 1 : 0);
}

module.exports = { REPO, SIZES, serve, start, page, settle, scrollThrough, inspect, sheet, checkPage, readShop, shopFacts };
if (require.main === module) main().catch((e) => { console.error(e); process.exit(2); });
