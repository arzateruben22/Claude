// The Studio's Home Screen icon: the brand drawing in dark line on warm cream, so Evelyn's app is never
// mistaken for the client site's black icon (img/icon-512.png is the source drawing, white line on black).
//
//   PLAYWRIGHT_DIR=<a directory whose node_modules has playwright> node scripts/build-studio-icons.mjs     (from lumevina/)
//
// Writes img/studio-icon-180.png (the iPhone Home Screen), studio-icon-192.png and studio-icon-512.png (Android and the
// manifest), studio-icon-maskable-512.png (Android draws it inside a circle or squircle, so the drawing sits well inside
// the edge) and studio-icon-1024.png (for pictures of the app). studio.webmanifest and the apple-touch-icon in
// dashboard.html and checkout.html point at them.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(path.join(process.env.PLAYWRIGHT_DIR || root, "x.js"))("playwright");
const CREAM = "#F3EEE4";
const art = "data:image/png;base64," + fs.readFileSync(path.join(root, "img/icon-512.png")).toString("base64");

// [file, pixels, how big the 512px drawing is drawn, relative to the icon]
const ICONS = [
  ["studio-icon-180.png", 180, 1.18],
  ["studio-icon-192.png", 192, 1.18],
  ["studio-icon-512.png", 512, 1.18],
  ["studio-icon-maskable-512.png", 512, 0.92],
  ["studio-icon-1024.png", 1024, 1.18]
];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
for (const [file, px, k] of ICONS) {
  const page = await browser.newPage({ viewport: { width: px, height: px }, deviceScaleFactor: 1 });
  const w = Math.round(px * k), off = Math.round((px - w) / 2);
  // the drawing is white on black: invert it to black on white, then multiply it onto the cream so the white drops out
  await page.setContent(`<!doctype html><html><body style="margin:0;width:${px}px;height:${px}px;background:${CREAM};overflow:hidden">` +
    `<img src="${art}" style="position:absolute;left:${off}px;top:${off}px;width:${w}px;height:${w}px;filter:invert(1);mix-blend-mode:multiply;image-rendering:auto"></body></html>`);
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(root, "img", file), clip: { x: 0, y: 0, width: px, height: px } });
  await page.close();
  console.log("img/" + file, px + "px");
}
await browser.close();
