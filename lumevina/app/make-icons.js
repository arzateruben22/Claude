// Run: node app/make-icons.js (needs Playwright with Chromium), then `npm run assets` in app/ for every iOS size.
// App icon + splash from Evelyn's own logo (img/logo-full.svg), in the website's palette. Writes SVG sources and PNGs.
const { chromium } = require("playwright"); const fs = require("fs");
const path = require("path");
const RES = path.join(__dirname, "resources") + "/";
const raw = fs.readFileSync(path.join(__dirname, "..", "img", "logo-full.svg"), "utf8");
const inner = raw.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/<title>[\s\S]*?<\/title>/, "");
const art = (color, k) => inner.replace(/stroke="#000"/g, `stroke="${color}"`).replace(/fill="#000"/g, `fill="${color}"`)
  .replace(/stroke-width="([\d.]+)"/g, (m, w) => `stroke-width="${(parseFloat(w) * k).toFixed(1)}"`);
// the logo's own box is 2620 × 1880 (viewBox 20 8 2620 1880); place it centred at `width` px wide in a size × size square
const make = (size, width, bg, ink, k, note) => {
  const h = width * 1880 / 2620, x = (size - width) / 2, y = (size - h) / 2, s = width / 2620;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <!-- ${note} -->
  <rect width="${size}" height="${size}" fill="${bg}"/>
  <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(5)}) translate(-20 -8)">${art(ink, k)}</g>
</svg>`;
};
const LINEN = "#F6F4EF", INK = "#171717";
const files = {
  "icon.svg": make(1024, 900, LINEN, INK, 2.6, "Lumevina app icon (Dec 9 2026): Evelyn's own logo, ink on the website's linen; lines thickened to read at home-screen size"),
  "icon-dark.svg": make(1024, 900, INK, LINEN, 2.6, "Lumevina app icon, dark mode: linen lines on ink"),
  "splash.svg": make(2732, 1500, LINEN, INK, 1.6, "Lumevina launch screen (Dec 9 2026): the logo centred on linen, as on the website"),
  "splash-dark.svg": make(2732, 1500, INK, LINEN, 1.6, "Lumevina launch screen, dark mode"),
};
(async () => {
  const b = await chromium.launch();
  for (const [name, svg] of Object.entries(files)) {
    fs.writeFileSync(RES + name, svg);
    const size = name.startsWith("icon") ? 1024 : 2732;
    const p = await (await b.newContext({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })).newPage();
    await p.setContent(`<html><body style="margin:0">${svg}</body></html>`);
    await p.screenshot({ path: RES + name.replace(".svg", ".png"), clip: { x: 0, y: 0, width: size, height: size } });
    console.log("wrote", name, "and", name.replace(".svg", ".png"));
  }
  // a home-screen-size preview (60 px, the size it shows on an iPhone) to check it still reads
  const p = await (await b.newContext({ viewport: { width: 420, height: 140 }, deviceScaleFactor: 3 })).newPage();
  const img = (f) => "data:image/png;base64," + fs.readFileSync(RES + f).toString("base64");
  await p.setContent(`<body style="margin:0;background:#d9d4cc;display:flex;gap:24px;align-items:center;padding:20px;font:12px -apple-system">
    <img src="${img("icon.png")}" width="60" height="60" style="border-radius:14px"> <img src="${img("icon-dark.png")}" width="60" height="60" style="border-radius:14px">
    <img src="${img("icon.png")}" width="120" height="120" style="border-radius:27px"></body>`);
  await p.screenshot({ path: path.join(__dirname, "icon-preview.png") });
  await b.close();
})();
