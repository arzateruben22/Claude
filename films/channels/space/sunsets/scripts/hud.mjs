// node hud.mjs <hudjobs.json>   jobs = {css, sprites: [{out, html}]}: each sprite is #el rendered on a transparent page
// (theme.json fonts + styling); composite.py places the PNGs. Skips sprites that already exist.
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url"; import { createRequire } from "node:module"; import { spawnSync } from "node:child_process";
const [jobsPath] = process.argv.slice(2);
const J = JSON.parse(fs.readFileSync(jobsPath, "utf8"));
const pwDir = process.env.PLAYWRIGHT_DIR || path.dirname(spawnSync("npm", ["root", "-g"], { encoding: "utf8" }).stdout.trim());
const { chromium } = createRequire(path.join(pwDir, "x.js"))("playwright");
const todo = J.sprites.filter((s) => !fs.existsSync(s.out));
if (!todo.length) { console.log("hud: nothing to do"); process.exit(0); }
const b = await chromium.launch({ args: ["--allow-file-access-from-files"] });
const pg = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
pg.on("pageerror", (e) => console.error(e.message));
await pg.setContent(`<!doctype html><meta charset="utf-8"><style>${J.css}</style><body></body>`);
await pg.evaluate(() => document.fonts.ready);
for (const s of todo) {
  fs.mkdirSync(path.dirname(s.out), { recursive: true });
  await pg.evaluate((h) => { document.body.innerHTML = h; }, s.html);
  await pg.evaluate(() => document.fonts.ready);
  await pg.locator("#el").screenshot({ path: s.out, omitBackground: true });
}
await b.close(); console.log("hud sprites:", todo.length);
