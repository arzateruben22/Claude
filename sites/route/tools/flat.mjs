/* Writes the lines of the flat map into index.html, for visitors without JavaScript.
   Run it after a change to the points at the top of coast.js, with the sites folder served:
     node tools/flat.mjs http://127.0.0.1:8000/route/index.html
   It opens the page on a phone with WebGL off, takes the script's own drawing of the closed week, and copies it. */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const page = process.argv[2] || "http://127.0.0.1:8000/route/index.html", file = new URL("../index.html", import.meta.url);
const browser = await chromium.launch(), tab = await browser.newPage({ viewport: { width: 390, height: 844 } });
await tab.addInitScript(() => { const old = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind) { return /webgl/.test(kind) ? null : old.apply(this, arguments); }; });
await tab.goto(page, { waitUntil: "load" });
await tab.waitForTimeout(900);
await tab.evaluate(() => {                                  // as it stands without JavaScript: no ZIP field, no dates
  document.documentElement.classList.remove("js");
  document.querySelectorAll(".next").forEach((one) => { one.textContent = ""; });
  document.querySelectorAll(".today").forEach((one) => one.remove());
});
await tab.waitForTimeout(900);
const now = await tab.evaluate(() => {
  const map = document.getElementById("map"), line = (id) => document.getElementById(id).getAttribute("d");
  return { view: map.getAttribute("viewBox"), shore: map.querySelector(".l4.c1").getAttribute("d"), land: line("land"), edge: line("edge"), road: line("road"),
    lots: [...document.querySelectorAll(".stop:not(.stop--sat) .lot")].map((one) => one.getAttribute("style").replace(/;$/, "").replace(": ", ":")) };
});
await browser.close();
let text = readFileSync(file, "utf8"), lot = 0;
const put = (where, what) => { if (!where.test(text)) throw new Error("index.html has no " + where); where.lastIndex = 0; text = text.replace(where, (all, start) => start + what); };
put(/(id="map"[^>]*viewBox=")[^"]+/g, now.view);
put(/(<path class="[ls]\d c1" d=")[^"]+/g, now.shore);
put(/(id="land" class="land" d=")[^"]+/g, now.land);
put(/(id="edge" class="road-edge" d=")[^"]+/g, now.edge);
put(/(id="road" class="road" d=")[^"]+/g, now.road);
text = text.replace(/(<i class="lot" style=")[^"]+/g, (all, start) => lot < now.lots.length ? start + now.lots[lot++] : all);
writeFileSync(file, text);
console.log("index.html has the current lines, drawn for " + now.view);
