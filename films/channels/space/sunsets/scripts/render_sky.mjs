// node render_sky.mjs <jobs.json>   jobs = {W, H, frames: [{out, P}]}; skips frames whose PNG already exists (resumable)
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url"; import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const [jobsPath] = process.argv.slice(2);
const J = JSON.parse(fs.readFileSync(jobsPath, "utf8"));
const here = path.dirname(new URL(import.meta.url).pathname);
const pwDir = process.env.PLAYWRIGHT_DIR || path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const todo = J.frames.filter((f) => !fs.existsSync(f.out));
if (!todo.length) { console.log("sky: nothing to do"); process.exit(0); }
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const pg = await b.newPage({ viewport: { width: J.W, height: J.H } });
pg.on("pageerror", (e) => console.error(e.message)); pg.on("console", (m) => console.error(m.text()));
await pg.goto(pathToFileURL(path.join(here, "sky.html")).href);
await pg.evaluate(([w, h]) => window.init(w, h), [J.W, J.H]);
const t0 = Date.now(); let n = 0;
for (const f of todo) {
  fs.mkdirSync(path.dirname(f.out), { recursive: true });
  await pg.evaluate((P) => window.draw(P), f.P);
  const tmp = f.out + ".tmp.png"; await pg.screenshot({ path: tmp }); fs.renameSync(tmp, f.out);
  if (++n % 50 === 0) console.log(`sky ${n}/${todo.length} ${((Date.now() - t0) / n).toFixed(0)} ms/frame`);
}
await b.close(); console.log(`sky done ${n} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
