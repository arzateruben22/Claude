/* What the paint reflects, on black, taken from the page's own program in panel.js. The page lays these over the visitor's color.
     node tools/gloss.mjs            img/gloss.webp   the whole car, left half with swirls, right half corrected
                                     img/plain.webp   swirls, water spots, corrected, one scratch: for a browser without WebGL2
                                     img/looks.webp   the five close-ups beside "What do you see in the sun?"
     node tools/gloss.mjs stages <out folder>    four pictures for finish.py: the long panel of tools/stages.py after each stage
   Run it after hood.webp and paint.webp changed, or the program did. Needs Playwright. */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const HERE = fileURLToPath(new URL("..", import.meta.url));
const fragment = readFileSync(HERE + "panel.js", "utf8").match(/const FRAGMENT = `([\s\S]*?)`;/)[1];
const data = (name) => "data:image/webp;base64," + readFileSync(HERE + "img/" + name).toString("base64");

const SWIRLS = [1, 0.25, 0.7, 0], SPOTS = [1, 0.15, 0.75, 1], CLEAN = [0.05, 0, 1, 0], SCRATCH = [1, 0.1, 0.8, 3];
const whole = (left, right) => ({ uLeft: left, uRight: right, uLamp: [0.5, 0.5], uZoom: 1, uAim: [0.5, 0.5], masked: true });
const close = (state, aim, lamp, zoom) => ({ uLeft: state, uRight: state, uLamp: lamp, uZoom: zoom, uAim: aim, uSun: 1 });
// Close up there is only paint: no tape, no gap, nothing else of the car.
const JOBS = [
  { file: "gloss.webp", w: 2160, h: 900, q: 0.82, tiles: [whole(SWIRLS, CLEAN)] },
  { file: "plain.webp", w: 1440, h: 600, q: 0.78, tiles: [whole(SWIRLS, SWIRLS), whole(SPOTS, SPOTS), whole(CLEAN, CLEAN), whole(SCRATCH, SCRATCH)] },
  { file: "looks.webp", w: 540, h: 360, q: 0.84, tiles: [
    close([1, 0.18, 0.8, 0], [0.5, 0.60], [0.50, 0.46], 3.3), close([1, 0.1, 0.8, 1], [0.487, 0.62], [0.55, 0.40], 4), close([0.3, 0.95, 0.3, 2], [0.5, 0.60], [0.50, 0.46], 3.3),
    close([1, 0.02, 0.9, 3], [0.46, 0.58], [0.62, 0.36], 4.4), close([0.12, 0, 1.1, 0], [0.5, 0.60], [0.50, 0.46], 3.3)] }
];

/* The long panel is a plainer shape, seen by another camera. The numbers are top(), EYE and AIM of tools/stages.py. */
const flat = () => {
  const cut = (text, from, to, put) => { const a = text.indexOf(from), b = text.indexOf(to, a); if (a < 0 || b < 0) throw new Error("not found: " + from); return text.slice(0, a) + put + text.slice(b); };
  let f = fragment; f = cut(f, "const vec3 EYE=", "const vec3 LAMP=", "const vec3 EYE=vec3(0.,-2.2,2.55), AIM=vec3(0.,0.,.80); const float TALL=.49, AWAY=2.81114, ACROSS=3.26, CEIL=3.35;\n");
  f = cut(f, "float body(vec2 p){", "float halfWide(", "float body(vec2 p){ return .80-.045*p.x*p.x-.22*p.y*p.y; }\n"); f = cut(f, "float halfWide(", "float corner(", "float halfWide(float t){ return 9.; }\n");
  return cut(f, "float lid(vec2 p)", "\n", "float lid(vec2 p){ return 1.; }");
};
const STAGES = { swirls: [[1, 0.25, 0.75, 0], [0.165, 0.27]], compound: [[0.1, 0.78, 0.62, 2], [0.305, 0.25]], polish: [[0.04, 0, 1, 0], [0.685, 0.27]], coat: [[0, 0, 1.3, 0], [0.86, 0.27]] };
if (process.argv[2] === "stages") JOBS.splice(0, JOBS.length, ...Object.entries(STAGES).map(([name, [state, lamp]]) => ({ file: `stages-${name}.webp`, w: 2480, h: 761, q: 1, raw: true, long: true, tiles: [{ uLeft: state, uRight: state, uLamp: lamp, uZoom: 1, uAim: [0.5, 0.5] }] })));

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 2500, height: 940 } });
page.on("console", (m) => { if (m.type() === "error" || /CoreKit/.test(m.text())) console.log(m.text()); });
await page.setContent("<body style='margin:0;background:#000'>");
await page.addScriptTag({ path: HERE + "../core/kit/gl.js" });
for (const job of JOBS.filter((one) => !process.argv[2] || one.file.startsWith(process.argv[2]))) {
  const url = await page.evaluate(async ({ job, fragment, pic, mask }) => {
    const load = (src) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.src = src; });
    const fill = (color) => { const one = Object.assign(document.createElement("canvas"), { width: 4, height: 4 }).getContext("2d"); one.fillStyle = color; one.fillRect(0, 0, 4, 4); return one.canvas; };
    const near = !job.tiles[0].masked, [a, b] = near ? [fill("rgb(188,188,188)"), fill("#fff")] : [await load(pic), await load(mask)], c = document.createElement("canvas");
    c.style.cssText = `display:block;width:${job.w}px;height:${job.h}px`; document.body.replaceChildren(c);
    const s = window.CoreKit.gl(c, { fragment, mips: true, pictures: { uPic: a, uMask: b }, values: { uBase: [0, 0, 0], uNext: [0, 0, 0], uFlake: 0, uFlakeNext: 0, uVis: 1, uVisNext: 1, uWipe: 0, uSun: 0 } });
    const out = document.createElement("canvas"); out.width = job.w; out.height = job.h * job.tiles.length; const ink = out.getContext("2d");
    for (const [i, tile] of job.tiles.entries()) {
      const { masked, ...values } = tile; s.set(values); const one = s.copy(job.w, job.h), on = one.getContext("2d");
      if (masked) { on.globalCompositeOperation = "destination-in"; on.drawImage(b, 0, 0, job.w, job.h); on.globalCompositeOperation = "destination-over"; on.fillStyle = "#000"; on.fillRect(0, 0, job.w, job.h); }
      ink.drawImage(one, 0, i * job.h);
    }
    // The browser lays these over the color as plain screen values, which makes a faint veil too strong. This takes it back.
    const all = ink.getImageData(0, 0, out.width, out.height), v = all.data; for (let i = 0; i < v.length; i += 1) if (!job.raw && i % 4 < 3) { const x = v[i] / 255; v[i] = Math.round(255 * Math.min(1, 1.15 * x * x / (x + 0.15))); }
    ink.putImageData(all, 0, 0); s.destroy(); return out.toDataURL("image/webp", job.q);
  }, { job, fragment: job.long ? flat() : fragment, pic: data("hood.webp"), mask: data("paint.webp") });
  const bytes = Buffer.from(url.split(",")[1], "base64"); writeFileSync((job.raw ? process.argv[3] + "/" : HERE + "img/") + job.file, bytes); console.log(job.file, job.w + "x" + job.h * job.tiles.length, bytes.length);
}
await browser.close();
