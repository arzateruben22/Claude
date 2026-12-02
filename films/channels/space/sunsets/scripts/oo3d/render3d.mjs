// node scripts/oo3d/render3d.mjs <cfg.json> <frames.jsonl>  -> raw RGB24 1920x1080 frames on stdout (one per line of frames.jsonl)
// Serves the page over a local HTTP server (ES modules), drives three.js in headless Chromium (SwiftShader).
import fs from "node:fs"; import path from "node:path"; import http from "node:http"; import readline from "node:readline";
import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const [cfgPath, framesPath] = process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname);
const scripts = path.dirname(here), repo = path.resolve(scripts, "../../../../..");
const cfg = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
const roots = { "/oo3d/": here, "/vendor/": path.join(repo, "kits/cinema/vendor"), "/tex/": cfg.texDir, "/plates/": cfg.texDir };
const types = { ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".png": "image/png", ".json": "application/json" };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split("?")[0]);
  let f = null;
  if (u === "/sky.html") f = path.join(scripts, "sky.html");
  else for (const [k, d] of Object.entries(roots)) if (u.startsWith(k)) f = path.join(d, u.slice(k.length));
  if (!f || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": types[path.extname(f)] || "application/octet-stream" });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const pwDir = process.env.PLAYWRIGHT_DIR || path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("pageerror", (e) => console.error("pageerror", e.message));
page.on("console", (m) => { const t = m.text(); if (!/GPU stall|GL Driver/.test(t)) console.error("console", t); });
await page.goto(`http://127.0.0.1:${port}/oo3d/index.html`);
await page.waitForFunction(() => window.READY === true, null, { timeout: 60000 });
await page.evaluate((c) => window.OO.init(c), cfg.page);
if (process.env.PROF) await page.evaluate(() => { globalThis.__prof = true; });
if (process.env.DBG_HIDE) await page.evaluate((h) => { window.DBG_HIDE = h.split(","); }, process.env.DBG_HIDE);
if (process.env.DBG_NOSHADOW) await page.evaluate(() => { window.DBG_NOSHADOW = true; });
const rl = readline.createInterface({ input: fs.createReadStream(framesPath), crlfDelay: Infinity });
const t0 = Date.now(); let n = 0;
for await (const line of rl) {
  if (!line.trim()) continue;
  const fsj = JSON.parse(line);
  const b64 = await page.evaluate((f) => { window.PROFILE = !!globalThis.__prof; let t = performance.now(); if (f.env) window.OO.updateEnv(f.center); if (window.PROFILE) { window.PROF.env = (window.PROF.env||0) + performance.now() - t; } window.OO.frame(f); t = performance.now(); const r = window.OO.read(); if (window.PROFILE) window.PROF.read = (window.PROF.read||0) + performance.now() - t; return r; }, fsj);
  const buf = Buffer.from(b64, "base64");
  if (!process.stdout.write(buf)) await new Promise((r) => process.stdout.once("drain", r));
  n++;
  if (n % 30 === 0) console.error(`render3d ${n} frames ${((Date.now() - t0) / n / 1000).toFixed(2)} s/frame`);
}
if (process.env.PROF) console.error("profile ms total", JSON.stringify(await page.evaluate(() => window.PROF)));
await browser.close(); server.close();
console.error(`render3d done ${n} frames`);
