/* Marchbank: the four wallpapers, from style.css to pictures the model can hang on a wall.  node tiles.cjs <folder> */
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
(async () => {
  const out = path.resolve(process.argv[2]), css = fs.readFileSync(path.join(__dirname, "..", "style.css"), "utf8"); fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const name of ["leaf", "trellis", "ripple", "ticking"]) {
    const uri = new RegExp("--" + name + ": url\\(\"(data:image/svg[^\"]+)\"\\)").exec(css)[1], svg = decodeURIComponent(uri.replace(/^data:image\/svg\+xml,/, ""));
    const [w, h] = [/width='(\d+)'/.exec(svg)[1], /height='(\d+)'/.exec(svg)[1]].map(Number), k = Math.ceil(960 / Math.max(w, h));
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: k });
    await page.setContent("<style>body{margin:0}svg{display:block}</style>" + svg); await page.screenshot({ path: path.join(out, name + ".png") }); console.log(name, w + "x" + h, "at", k); await page.close();
  }
  await browser.close();
})();
