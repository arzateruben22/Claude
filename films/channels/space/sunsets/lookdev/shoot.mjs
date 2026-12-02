// node shoot.mjs <sky.html> <worlds.json> <outdir> [W H]
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url"; import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const [html, wj, out, W = "1280", H = "720"] = process.argv.slice(2);
const pwDir = path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const b = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const pg = await b.newPage({ viewport: { width: +W, height: +H } }); pg.on("pageerror", e => console.error(e.message)); pg.on("console", m => console.error(m.text()));
await pg.goto(pathToFileURL(path.resolve(html)).href); fs.mkdirSync(out, { recursive: true });
const worlds = JSON.parse(fs.readFileSync(wj, "utf8"));
for (const [k, p] of Object.entries(worlds)) { const P = { fov: 0.35, figure: 1, venus: 0, body: [0,0,0,0], bodyCol:[0,0,0], sunAz: 0.25, ...p };
  const t = Date.now(); await pg.evaluate(([P, w, h]) => window.draw(P, w, h), [P, +W, +H]); await pg.screenshot({ path: path.join(out, `${k}.png`) }); console.log(k, Date.now() - t, "ms"); }
await b.close();
