/* The part of package.sh that reads and writes files. Run package.sh, not this.

     node package.mjs site <site> <out> <yes|no: public> <live file or nothing>
     node package.mjs server <site> <out>

   Exits with 1 and a list of sentences when the folder would not work by itself. */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import "../engine.js";

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [mode, site, out, isPublic, liveFile] = process.argv.slice(2);
const problems = [];
const problem = (text) => problems.push(text);

function finish() {
  if (!problems.length) return;
  for (const one of problems) console.error("  FAIL  " + one);
  process.exit(1);
}

function shopIn(file) {
  const box = {};
  box.window = box;
  box.self = box;
  box.globalThis = box;
  vm.runInNewContext(fs.readFileSync(file, "utf8"), box, { timeout: 2000, filename: file });
  if (!box.SHOP) throw new Error("shop.js does not set window.SHOP");
  return JSON.parse(JSON.stringify(box.SHOP));
}

function filesIn(folder) {
  const found = [];
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    // It would point at a file on this computer, or put one online that nobody looked at.
    if (entry.isSymbolicLink()) problem(path.relative(out, full) + " is a link to another file. Put the file itself there.");
    else if (entry.isDirectory()) found.push(...filesIn(full));
    else found.push(full);
  }
  return found;
}

const inSite = (file) => !file.startsWith(path.join(out, "core") + path.sep);
const nameOf = (file) => path.relative(out, file);

/* ---------- the website ---------- */

/* The core was next to the site and is now inside it, so every path to it is one step shorter.
   core/example sits in the core itself and says "../core.js" where a site says "../core/core.js". */
function movePaths(files) {
  const isExample = path.dirname(site) === CORE;
  for (const file of files.filter((one) => /\.(html|css|js|mjs|json|webmanifest)$/.test(one))) {
    const before = fs.readFileSync(file, "utf8");
    const after = isExample ? before.replace(/(["'])\.\.\/(?=[a-z-]+\.js|console\/)/g, "$1core/") : before.replace(/((?:\.\.\/)*)\.\.\/core\//g, "$1core/");
    if (after !== before) fs.writeFileSync(file, after);
  }
}

const withoutComments = (html) => html.replace(/<!--[\s\S]*?-->/g, " ");

/* Every address a page or a style sheet loads or links to. */
function addressesIn(file, text) {
  const found = [];
  if (file.endsWith(".html")) {
    const html = withoutComments(text);
    for (const m of html.matchAll(/\s(?:src|href|poster|action|data-src|data-href)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) found.push(m[1] ?? m[2]);
    for (const m of html.matchAll(/\s(?:srcset|data-srcset|imagesrcset)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
      for (const one of (m[1] ?? m[2]).split(",")) found.push(one.trim().split(/\s+/)[0]);
    }
  }
  if (/\.(html|css)$/.test(file)) for (const m of text.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"')\s]+))\s*\)/gi)) found.push(m[1] ?? m[2] ?? m[3]);
  if (file.endsWith(".css")) for (const m of text.matchAll(/@import\s+(?:"([^"]*)"|'([^']*)')/gi)) found.push(m[1] ?? m[2]);
  return found.map((one) => one.replace(/&amp;/g, "&").trim()).filter(Boolean);
}

/* Leaves the folder, or asks for something that is not in it. */
function checkAddress(file, address) {
  if (/^(#|\?|https:|mailto:|tel:|sms:|data:|blob:|about:blank)/i.test(address)) return;
  const where = nameOf(file) + " asks for " + address;
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(address)) return problem(where + ": only https, tel, mailto and sms leave the site");
  if (address.startsWith("/")) return problem(where + ": a path from the top of the address breaks when the site is in a folder");
  const target = path.resolve(path.dirname(file), decodeURIComponent(address.split(/[?#]/)[0]));
  if (target !== out && !target.startsWith(out + path.sep)) return problem(where + ", which is outside the folder");
  const isThere = fs.existsSync(target) && (fs.statSync(target).isFile() || fs.existsSync(path.join(target, "index.html")));
  if (!isThere) problem(where + ", which is not there");
}

/* A script builds its addresses while it runs, and they count from the page. So "../" in a text is only
   fine as far as the script itself is deep: none at all for a page at the top. */
function checkScript(file, text) {
  const code = text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|\s)\/\/[^\n]*/g, "$1");
  for (const m of code.matchAll(/["'`]((?:\.\.\/)+)[^"'`\s]*/g)) {
    if (m[1].length / 3 > nameOf(file).split(path.sep).length - 1) problem(nameOf(file) + " asks for " + m[0].slice(1) + ", which is outside the folder");
  }
}

function checkFolder(files) {
  for (const file of files.filter((one) => /\.(html|css)$/.test(one))) for (const address of addressesIn(file, fs.readFileSync(file, "utf8"))) checkAddress(file, address);
  for (const file of files.filter((one) => /\.m?js$/.test(one) && inSite(one))) checkScript(file, fs.readFileSync(file, "utf8"));
}

/* API.md section 3: the core comes after shop.js and engine.js, and a site with the core has a page for its owner. */
function checkPages(pages) {
  const usesCore = [];
  for (const file of pages) {
    const order = Array.from(withoutComments(fs.readFileSync(file, "utf8")).matchAll(/<script\b[^>]*\ssrc=["']([^"']+)["']/gi), (m) => m[1].split(/[?#]/)[0]);
    const at = (end) => order.findIndex((one) => one.endsWith(end));
    if (at("core/core.js") === -1) continue;
    usesCore.push(file);
    for (const [before, after] of [["shop.js", "core/engine.js"], ["core/engine.js", "core/core.js"]]) {
      if (at(before) === -1 || at(before) > at(after)) problem(nameOf(file) + " has to load " + before + " before " + after);
    }
  }
  if (!usesCore.length) return;
  const owner = path.join(out, "owner.html");
  if (!usesCore.includes(owner)) return problem("there is no owner.html with the core in it, so the owner could not sign in");
  const scripts = [owner].concat(filesIn(out).filter((file) => /\.js$/.test(file) && inSite(file)));
  if (!scripts.some((file) => fs.readFileSync(file, "utf8").includes("console/console.js"))) problem("owner.html does not load core/console/console.js");
}

/* The live settings are laid on at the end of the copy of shop.js. The one in the repository never has them. */
function connect(shop) {
  const file = path.join(out, "shop.js");
  if (shop.live) problem("shop.js in the repository has live settings in it. Take them out and give them with --live.");
  if (!liveFile) return shop;
  if (shop.demo === true) problem("a demo can not be live");
  let live = null;
  try {
    live = JSON.parse(fs.readFileSync(liveFile, "utf8"));
  } catch (err) {
    problem("the live file is not JSON");
    return shop;
  }
  const names = Object.keys(live || {});
  if (names.some((name) => !["api", "stripeKey"].includes(name))) problem("the live file may hold api and stripeKey only. It has: " + names.join(", "));
  if (!/^https:\/\/[^\s"'<>]+$/.test(live.api || "")) problem("live.api must be an https address");
  if (!/^pk_(test|live)_[A-Za-z0-9]+$/.test(live.stripeKey || "")) problem("live.stripeKey must be Stripe's publishable key: it starts with pk_. A key that starts with sk_ never goes in here.");
  if (problems.length) return shop;
  const settings = { api: live.api, stripeKey: live.stripeKey };
  fs.appendFileSync(file, "\n/* Added by package.sh: where the server is. Both values are public. */\nwindow.SHOP.live = " + JSON.stringify(settings) + ";\n");
  return Object.assign({}, shop, { live: settings });
}

/* Pages that belong to one person: the owner's, and the ones an emailed link opens. */
function privatePages(shop) {
  const links = Object.values(shop.links || {}).filter(Boolean).map((one) => String(one).split(/[?#]/)[0]);
  return new Set(["owner.html"].concat(links.filter((one) => one !== "index.html")));
}

function openToSearch(pages, shop) {
  if (shop.preview === true) return problem("this is a preview, with facts the shop has not confirmed. It keeps noindex.");
  if (shop.demo === true) console.error("  NOTE  this is a demo of a made-up business. Search engines will list it.");
  const stay = privatePages(shop);
  for (const file of pages) {
    if (stay.has(nameOf(file).split(path.sep).join("/"))) continue;
    const html = fs.readFileSync(file, "utf8");
    fs.writeFileSync(file, html.replace(/[ \t]*<meta\s+[^>]*name=["']robots["'][^>]*>[ \t]*\n?/gi, ""));
  }
}

function packageSite() {
  const files = filesIn(out).filter((file) => inSite(file));
  movePaths(files);
  const pages = files.filter((file) => file.endsWith(".html"));
  let shop = shopIn(path.join(out, "shop.js"));
  shop = connect(shop);
  if (shop.live) {
    if ((shop.codes || []).length) problem("shop.js has discount codes in it, and every visitor can read that file. Take them out and add them in the console.");
    if (shop.demoPin) console.error("  NOTE  demoPin in shop.js does nothing on a live site. You can take it out.");
    if (shop.preview === true) console.error("  NOTE  shop.js still says preview: true. The site says so too.");
  }
  try {
    globalThis.CoreEngine.normalize(shop);
  } catch (err) {
    problem(err.message);
  }
  if (isPublic === "yes") openToSearch(pages, shop);
  checkPages(pages);
  checkFolder(filesIn(out));
  // Whatever went wrong before this line, a page never goes online without the tag by accident.
  if (isPublic !== "yes") for (const file of pages) if (!/<meta\s+[^>]*name=["']robots["'][^>]*noindex/i.test(fs.readFileSync(file, "utf8"))) problem(nameOf(file) + " has no noindex");
}

/* ---------- the server ---------- */

/* http.mjs names every file the server needs. Nothing else goes along: no demo storage, no sample people. */
function serverFiles() {
  const text = fs.readFileSync(path.join(CORE, "server", "http.mjs"), "utf8");
  return Array.from(text.matchAll(/^import (?:[^"]*from )?"(\.{1,2}\/[^"]+)";$/gm), (m) => path.join("server", m[1])).concat(["server/http.mjs"]);
}

function packageServer() {
  const shop = shopIn(path.join(site, "shop.js"));
  if (shop.demo === true) problem("this is a demo. A demo runs on the device and has no server.");
  try {
    globalThis.CoreEngine.normalize(shop);
  } catch (err) {
    problem(err.message);
  }
  finish();
  const functions = path.join(out, "supabase", "functions");
  const shared = path.join(functions, "_shared");
  for (const name of serverFiles()) fs.copyFileSync(path.join(CORE, name), path.join(shared, "core", name));
  for (const name of ["api", "stripe-webhook", "cron"]) {
    fs.mkdirSync(path.join(functions, name));
    fs.copyFileSync(path.join(CORE, "server", "functions", name, "index.mjs"), path.join(functions, name, "index.mjs"));
  }
  fs.copyFileSync(path.join(CORE, "server", "functions", "_shared", "window.mjs"), path.join(shared, "window.mjs"));
  const start = fs.readFileSync(path.join(CORE, "server", "functions", "_shared", "start.mjs"), "utf8");
  fs.writeFileSync(path.join(shared, "start.mjs"), start.replace("from \"../../http.mjs\"", "from \"./core/server/http.mjs\""));
  fs.copyFileSync(path.join(site, "shop.js"), path.join(shared, "shop.js"));
  fs.copyFileSync(path.join(CORE, "server", "functions", "config.toml"), path.join(out, "supabase", "config.toml"));
}

if (mode === "server") packageServer();
else packageSite();
finish();
