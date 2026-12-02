// node render_film.mjs <outdir> <f0> <f1> [--chunk 450] [--step 1] [--q "scale=0.8333&kmax=12"] [--vf scale=...]
// Renders frames [f0, f1) of film.html in chunks of N frames, each streamed straight into ffmpeg -> <outdir>/c<f0>.mp4
// (no PNGs on disk, no big buffers). Existing complete chunks are skipped, so a crashed run resumes where it stopped.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { spawn, spawnSync } from "node:child_process";
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const root = path.resolve(import.meta.dirname, "../../../../../..");
const a = process.argv.slice(2); const opt = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
const out = a[0], F0 = +a[1], F1 = +a[2], CH = +opt("--chunk", 450), SH = +opt("--shard", 0), NSH = +opt("--nshards", 1), STEP = +opt("--step", 1), QS = opt("--q", "scale=0.8333&kmax=12"), VF = opt("--vf", null);
const TY = { ".js": "text/javascript", ".mjs": "text/javascript", ".html": "text/html", ".ttf": "font/ttf", ".png": "image/png" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": TY[path.extname(f)] || "application/octet-stream" }); r.end(b); } }); });
await new Promise((ok) => srv.listen(0, ok)); const port = srv.address().port;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } }); page.setDefaultTimeout(0);
page.on("pageerror", (e) => console.error("PAGE ERROR", e.message));
await page.goto(`http://localhost:${port}/films/channels/whatif/elevator/scripts/rework/film.html?${QS}`);
await page.waitForFunction(() => document.documentElement.dataset.ready === "1", null, { timeout: 600000 });
fs.mkdirSync(out, { recursive: true });
for (let c0 = F0, ci = 0; c0 < F1; c0 += CH, ci++) {
  if (ci % NSH !== SH) continue;
  const c1 = Math.min(F1, c0 + CH), f = path.join(out, `c${String(c0).padStart(6, "0")}.mp4`);
  if (fs.existsSync(f)) { console.log("skip", f); continue; }
  const tmp = f + ".part.mp4"; const t0 = Date.now();
  const args = ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(30 / STEP), "-i", "-"];
  if (VF) args.push("-vf", VF);
  args.push("-c:v", "libx264", "-preset", "medium", "-crf", "14", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", tmp);
  const ff = spawn("ffmpeg", args, { stdio: ["pipe", "inherit", "inherit"] });
  let Ks = 0, n = 0;
  for (let fr = c0; fr < c1; fr += STEP) {
    const r = await page.evaluate((x) => window.seek(x), fr); Ks += r.K; n++;
    const buf = await page.screenshot({ type: "png" });
    if (!ff.stdin.write(buf)) await new Promise((ok) => ff.stdin.once("drain", ok));
  }
  ff.stdin.end(); await new Promise((ok) => ff.on("close", ok)); fs.renameSync(tmp, f);
  console.log(`chunk ${c0}-${c1}: ${n} frames, mean K ${(Ks / n).toFixed(1)}, ${((Date.now() - t0) / n / 1000).toFixed(2)} s/frame`);
}
await browser.close(); srv.close(); console.log("done");
