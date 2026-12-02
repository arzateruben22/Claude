// node render.mjs jobs.json [shard nshards]  -> transparent PNGs of the elevator Mono (page.html). Skips existing files.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const root = path.resolve(import.meta.dirname, "../../../../../.."); const jobs = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const shard = +(process.argv[3] || 0), nsh = +(process.argv[4] || 1);
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": f.endsWith(".js") || f.endsWith(".mjs") ? "text/javascript" : f.endsWith(".html") ? "text/html" : "application/octet-stream" }); r.end(b); } }); });
await new Promise((ok) => srv.listen(0, ok)); const port = srv.address().port;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on("pageerror", (e) => console.error("PAGE ERROR", e.message)); page.on("console", (m) => { if (m.type() === "error") console.error("console:", m.text()); });
await page.goto(`http://localhost:${port}/films/channels/whatif/elevator/scripts/mono/page.html`); await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
let n = 0; const t0 = Date.now();
for (let i = shard; i < jobs.length; i += nsh) { const j = jobs[i]; if (fs.existsSync(j.out)) continue;
  await page.setViewportSize({ width: j.w, height: j.h }); await page.evaluate((o) => window.draw(o), j);
  fs.mkdirSync(path.dirname(j.out), { recursive: true }); await page.locator("#c").screenshot({ path: j.out + ".tmp.png", omitBackground: true }); fs.renameSync(j.out + ".tmp.png", j.out); n++;
  if (n % 100 === 0) console.log(`mono shard ${shard}: ${n} frames ${((Date.now() - t0) / n / 1000).toFixed(2)} s/frame`); }
await browser.close(); srv.close(); console.log(`mono shard ${shard} done: ${n} frames`);
