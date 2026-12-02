// node render.mjs <outdir> <f0> <f1> [shard nshards] [--frames a,b,c]  -> PNG frames of the rework (index.html), skips existing
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const root = path.resolve(import.meta.dirname, "../../../../../..");
const a = process.argv.slice(2); const out = a[0]; const f0 = +a[1], f1 = +a[2], shard = +(a[3] || 0), nsh = +(a[4] || 1);
const only = a.includes("--frames") ? a[a.indexOf("--frames") + 1].split(",").map(Number) : null;
const TY = { ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".ttf": "font/ttf", ".png": "image/png" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": TY[path.extname(f)] || "application/octet-stream" }); r.end(b); } }); });
await new Promise((ok) => srv.listen(0, ok)); const port = srv.address().port;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.setDefaultTimeout(0);
page.on("pageerror", (e) => console.error("PAGE ERROR", e.message)); page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") console.error("console:", m.text().slice(0, 300)); });
await page.goto(`http://localhost:${port}/films/channels/whatif/elevator/scripts/rework/${process.env.PAGE || "index.html"}`);
await page.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 300000 });
fs.mkdirSync(out, { recursive: true }); const t0 = Date.now(); let n = 0;
const list = only || Array.from({ length: f1 - f0 }, (_, i) => f0 + i);
for (let i = shard; i < list.length; i += nsh) { const fr = list[i]; const f = path.join(out, `f${String(fr).padStart(5, "0")}.png`); if (fs.existsSync(f)) continue;
  const r = await page.evaluate((x) => window.seek(x), fr); await page.screenshot({ path: f + ".tmp.png" }); fs.renameSync(f + ".tmp.png", f); n++;
  if (n % 20 === 0 || only) console.log(`frame ${fr} K=${r.K} avg ${((Date.now() - t0) / n / 1000).toFixed(2)} s`); }
await browser.close(); srv.close(); console.log(`done ${n} frames ${((Date.now() - t0) / 1000).toFixed(0)} s`);
