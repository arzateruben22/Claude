// Builds the whole site as ONE self-contained page: every style, script,
// image, photo and font inside it, nothing else to fetch.
//
//   node scripts/build-single-file.mjs        (from lumevina/)
//   → dist/lumevina.html
//   node scripts/build-single-file.mjs dashboard.html dist/dashboard.html   (any other page the same way)
//
// This is how v1 was shared, and why it opened instantly anywhere (the
// Claude preview, a text, an email): one file instead of a hundred
// requests, so the Lumevina logo animation plays the moment it opens.
// Publish the preview from this file (the page itself; no other files).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const MIME = { png: "image/png", webp: "image/webp", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", svg: "image/svg+xml", woff2: "font/woff2" };
const cache = new Map();
const missing = new Set();
const dataUri = (ref) => {
  const rel = ref.replace(/^(\.\.\/)+/, "").replace(/^\.\//, "");
  if (!cache.has(rel)) {
    const file = path.join(root, rel);
    if (!fs.existsSync(file)) { missing.add(rel); return null; }
    const ext = rel.split(".").pop().toLowerCase();
    cache.set(rel, `data:${MIME[ext]};base64,${fs.readFileSync(file).toString("base64")}`);
  }
  return cache.get(rel);
};
// a path to one of the site's images or fonts, in HTML, CSS or a script
// only real references, in quotes or url(…), never a file name mentioned in a comment
const ASSET = /(?<=["']|url\()(?:\.\.\/)?(?:img|fonts)\/[A-Za-z0-9_\-/.]+\.(?:png|webp|jpe?g|gif|svg|woff2)/g;
const inlineAssets = (text) => text.replace(ASSET, (m) => dataUri(m) || m);
// a script's text can't contain "</script" inside an inline <script>
const safeScript = (js) => js.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");

const page = process.argv[2] || "index.html", outRel = process.argv[3] || "dist/lumevina.html";
let html = read(page);
// things a single file doesn't need: font preloads (the fonts are inside) and the app manifest
html = html.replace(/\s*<link rel="preload"[^>]*>/g, "").replace(/\s*<link rel="manifest"[^>]*>/g, "");
// one copy of each picture in a single file: the phone-sized alternatives (srcset) would only double its size
html = html.replace(/\s(?:srcset|sizes)="[^"]*"/g, "");
// images in the page itself (the logo, service photos, favicons…)
html = inlineAssets(html);
// the stylesheet, with its fonts and images inside
html = html.replace(/<link rel="stylesheet" href="(css\/[^"?]+)(?:\?[^"]*)?">/g, (_, href) => `<style>\n${inlineAssets(read(href))}\n</style>`);
// what Ask Lumevina knows (knowledge/eval/bundle.json, from knowledge/scripts/build-bundle.mjs),
// so in the preview Claude answers from it on the viewer's own account (js/ask.js); the live
// site's chat asks the server instead
const bundlePath = path.join(root, "knowledge/eval/bundle.json");
let bundle = "";
if (fs.existsSync(bundlePath)) {
  const b = JSON.parse(fs.readFileSync(bundlePath, "utf8"));
  const keep = { builtAt: b.builtAt, prompt: b.prompt, facts: b.facts, factsV3: b.factsV3, knowledge: b.knowledge, knowledgeEmpty: b.knowledgeEmpty, general: b.general,
    hardLines: b.hardLines, voice: b.voice, shelf: b.shelf.map(({ id, name, brand, type, size, price, about }) => ({ id, name, brand, type, size, price, about })) };
  bundle = `<script>/* knowledge/eval/bundle.json */\nwindow.LUMEVINA_ASK_BUNDLE = ${JSON.stringify(keep).replace(/</g, "\\u003c")};\n</script>\n  `;
}
// every script, in the same order
let scripts = 0;
html = html.replace(/<script src="((?:js)\/[^"?]+)(?:\?[^"]*)?"><\/script>/g, (_, src) => {
  scripts++;
  return (src === "js/ask.js" ? bundle : "") + `<script>/* ${src} */\n${safeScript(inlineAssets(read(src)))}\n</script>`;
});

fs.mkdirSync(path.join(root, "dist"), { recursive: true });
fs.mkdirSync(path.dirname(path.join(root, outRel)), { recursive: true });
fs.writeFileSync(path.join(root, outRel), html);
const left = (html.match(/(?:src|href)="(?:css|js|img|fonts)\//g) || []).length;
console.log(`${outRel}: ${(Buffer.byteLength(html) / 1048576).toFixed(2)} MB, ${scripts} scripts and ${cache.size} images/fonts inside` +
  (bundle ? ", the chat's knowledge" : "; no knowledge/eval/bundle.json, so the preview chat uses keywords only (run knowledge/scripts/build-bundle.mjs)") +
  (missing.size ? `; not found: ${[...missing].join(", ")}` : "") + (left ? `; ${left} file links left` : "; nothing left to fetch"));
