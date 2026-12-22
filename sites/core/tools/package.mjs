/* The part of package.sh that reads and writes files. Run package.sh, not this.

     node package.mjs site <site> <out> <yes|no: public> <live file or nothing>
     node package.mjs server <site> <out>
     node package.mjs ready <site>          only looks: could this shop go live?
     node package.mjs own <site>            the site's own files and folders, for one that has other things beside it

   Exits with 1 and a list of sentences when the folder would not work by itself. */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "../engine.js";
import { readShop, whatIsEmpty, whatIsOpen } from "./seed-sql.mjs";

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [mode, site, out, isPublic, liveFile] = process.argv.slice(2);
const problems = [];
const problem = (text) => problems.push(text);

function finish() {
  if (!problems.length) return;
  for (const one of problems) console.error("  FAIL  " + one);
  process.exit(1);
}

/* shop.js, or a sentence instead of a page of code when it does not run. */
function shopIn(folder) {
  try {
    return readShop(folder);
  } catch (err) {
    problem("shop.js: " + err.message);
    return finish();
  }
}

function filesIn(folder) {
  const found = [];
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) found.push(...filesIn(full));
    else found.push(full);
  }
  return found;
}

const inSite = (file) => !file.startsWith(path.join(out, "core") + path.sep);
const nameOf = (file) => path.relative(out, file);

/* ---------- the website ---------- */

/* The core was next to the site and is now inside it, so every path to it is one step shorter.
   core/example sits in the core itself and says "../core.js" where a site says "../core/core.js".
   A site at the top of the repository has the core further down and says "sites/core/core.js". */
const CORE_BELOW = CORE.startsWith(site + path.sep) ? path.relative(site, CORE).split(path.sep).join("/") + "/" : null;

function moved(text) {
  if (CORE_BELOW) return text.replace(new RegExp("([\"'`(=])(?:\\./)?" + CORE_BELOW.replace(/[^\w/]/g, "\\$&"), "g"), "$1core/");
  if (path.dirname(site) === CORE) return text.replace(/(["'])\.\.\/(?=[a-z-]+\.js|console\/)/g, "$1core/");
  return text.replace(/((?:\.\.\/)*)\.\.\/core\//g, "$1core/");
}

function movePaths(files) {
  for (const file of files.filter((one) => /\.(html|css|js|mjs|json|webmanifest)$/.test(one))) {
    const before = fs.readFileSync(file, "utf8");
    const after = moved(before);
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

/* A page may use such a word on purpose, so a person has to look. */
function noteLeftWords(pages) {
  for (const file of pages) {
    const text = withoutComments(fs.readFileSync(file, "utf8")).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ");
    const found = /\b(demo|preview)\b/i.exec(text);
    if (found) console.error("  NOTE  " + path.basename(file) + " still says \"" + text.slice(Math.max(0, found.index - 30), found.index + 30).replace(/\s+/g, " ").trim() + "\".");
  }
}

/* A real shop before it takes real bookings. The website, the server and "--check" ask the same. */
function checkReady(shop) {
  if (shop.demo === true) return problem("this is a demo. A demo runs on the device, has no server and can not be live.");
  const open = whatIsOpen(shop);
  if (open) return problem(open);
  if (shop.sample) problem("shop.js still has stand-ins in sample. Take sample out.");
  if ((shop.codes || []).length) problem("shop.js has discount codes in it, and every visitor can read that file. Take them out and add them in the console.");
  // Some shops really have no address to show, so a person has to look.
  const empty = whatIsEmpty(shop).filter((name) => name !== "privacyUrl");
  if (empty.length) console.error("  NOTE  Still empty in shop.js: " + empty.join(", ") + "." + (empty.includes("hours") ? " Without hours nobody can pick a time." : ""));
  if (shop.demoPin) console.error("  NOTE  demoPin in shop.js does nothing on a live site. You can take it out.");
  try {
    // With settings laid on, the engine also asks for what only a live shop needs.
    globalThis.CoreEngine.normalize(Object.assign({}, shop, { live: shop.live || { api: "https://example.com/api", stripeKey: "pk_test_x" } }));
  } catch (err) {
    problem(err.message);
  }
}

/* The live settings are laid on at the end of the copy of shop.js. The one in the repository never has them. */
function connect(shop) {
  const file = path.join(out, "shop.js");
  if (shop.live) problem("shop.js in the repository has live settings in it. Take them out and give them with --live.");
  if (!liveFile) {
    if (shop.demo !== true && shop.preview !== true) problem("this is a real shop, so its website needs --live <file>. Without it the pages show an error.");
    return shop;
  }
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
  if (whatIsOpen(shop)) return problem("Search engines may not list this yet. " + whatIsOpen(shop));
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
  let shop = shopIn(out);
  shop = connect(shop);
  if (liveFile) {
    checkReady(shop);
    noteLeftWords(pages);
  }
  else if (shop.demo !== true && whatIsOpen(shop)) console.error("  NOTE  Only for showing. " + whatIsOpen(shop));
  if (!problems.length) {
    try {
      globalThis.CoreEngine.normalize(shop);
    } catch (err) {
      problem(err.message);
    }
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
  checkReady(shopIn(site));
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

/* ---------- a site with other things beside it ---------- */

/* The site at the top of the repository shares its folder with everything else in there, and none of that
   may go online. So: its pages, and whatever they and the files they name ask for. A folder that is named goes
   along whole, because a script puts the names of its pictures together while it runs. */
function ownFiles() {
  const top = fs.readdirSync(site).filter((name) => !name.startsWith("."));
  const found = new Set(["shop.js", "sw.js"].filter((name) => top.includes(name)).concat(top.filter((name) => name.endsWith(".html"))));
  const coreTop = CORE_BELOW ? CORE_BELOW.split("/")[0] : null;
  const isFile = (name) => fs.statSync(path.join(site, name)).isFile();
  for (const name of found) { // grows while it is walked
    for (const file of isFile(name) ? [path.join(site, name)] : filesIn(path.join(site, name))) {
      if (!/\.(html|css|js|mjs|json|webmanifest)$/.test(file)) continue;
      const text = fs.readFileSync(file, "utf8");
      const named = addressesIn(file, text).concat(/\.(html|css)$/.test(file) ? [] : Array.from(text.matchAll(/["'`](?:\.\/)?([\w-][\w.-]*(?:\/[\w./-]*)?)/g), (m) => m[1]));
      for (const one of named) {
        const [first, ...rest] = one.replace(/^(\.\.?\/)+/, "").split(/[?#]/)[0].split("/");
        // A plain word in a script is not a folder. "img/" is.
        if (top.includes(first) && first !== coreTop && (rest.length || isFile(first))) found.add(first);
      }
    }
  }
  return Array.from(found);
}

if (mode === "server") packageServer();
else if (mode === "ready") {
  checkReady(shopIn(site));
  // While it is a preview the pages are right to say so.
  if (!problems.length) noteLeftWords(fs.readdirSync(site).filter((name) => name.endsWith(".html")).map((name) => path.join(site, name)));
}
else if (mode === "own") console.log(ownFiles().join("\n"));
else packageSite();
finish();
