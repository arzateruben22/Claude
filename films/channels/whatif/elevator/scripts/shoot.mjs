// node shoot.mjs <frames.json> <outdir> <W> <H> [shard] [nshards]
// Renders every entry {name, ...uniforms} of frames.json with view.html into <outdir>/<name>.png (skips files that exist).
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL, fileURLToPath } from "node:url"; import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const here = path.dirname(fileURLToPath(import.meta.url));
const [fj, out, W = "1280", H = "720", shard = "0", nsh = "1"] = process.argv.slice(2);
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const landPng = process.env.LAND || path.join(here, "../../longform/earth-spin/art/earth/land-mask-4096.png");
const landURL = "data:image/png;base64," + fs.readFileSync(landPng).toString("base64");
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const pg = await b.newPage({ viewport: { width: +W, height: +H } }); pg.on("pageerror", e => console.error(e.message)); pg.on("console", m => console.error(m.text()));
await pg.goto(pathToFileURL(path.join(here, "view.html")).href); fs.mkdirSync(out, { recursive: true });
await pg.evaluate(([w, h, u]) => window.init(w, h, u), [+W, +H, landURL]);
let frames = JSON.parse(fs.readFileSync(fj, "utf8"));
if (process.env.REV) frames = frames.reverse();  // a second process can work from the other end (both skip existing files)
let n = 0; const t0 = Date.now();
for (let i = +shard; i < frames.length; i += +nsh) { const { name, ...P } = frames[i]; const f = path.join(out, `${name}.png`);
  if (fs.existsSync(f)) continue;
  await pg.evaluate(P => window.draw(P), P); await pg.screenshot({ path: f + ".tmp.png" }); fs.renameSync(f + ".tmp.png", f); n++;
  if (n % 50 === 0) console.log(`shard ${shard}: ${n} frames, ${((Date.now() - t0) / n / 1000).toFixed(2)} s/frame`); }
console.log(`shard ${shard} done: ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await b.close();
