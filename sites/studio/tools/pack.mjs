#!/usr/bin/env node
/* The showcase for a private link.

   One artifact holds at most 512 files, and dist/ has more. This copies dist/ to dist-link/ with fewer files and the
   same pages:
   - the licences that lie beside the fonts become one file, licences.txt
   - what only matters once a site is installed or stands at its own address stays out: manifests, service workers, the
     icons of tabs and home screens, and the .jpg copies for browsers that can not read .webp
   - the scripts of the demo are joined: what a first screen needs is core/first.js, the rest is core/rest.js
   - a site's own scripts that stand next to each other in a page become one file, in the same order

     node sites/studio/tools/pack.mjs [from] [to]        after build.sh */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const from = process.argv[2] || join(here, "../dist"), to = process.argv[3] || join(here, "../dist-link");
const MOST = 512;

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? walk(join(dir, one.name)) : [join(dir, one.name)]));
const read = (file) => readFileSync(file, "utf8");
const drop = (file) => rmSync(file, { force: true });

if (!existsSync(join(from, "index.html"))) { console.error("Nothing to pack in " + from + ". Run build.sh first."); process.exit(1); }
rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });
cpSync(from, to, { recursive: true });

// Licences: every text once, with the places it was found.
const texts = new Map();
for (const file of walk(to).filter((f) => /\.txt$/.test(f)).sort()) {
  const text = read(file).replace(/\r\n/g, "\n").trim(), where = relative(to, file);
  texts.set(text, (texts.get(text) || []).concat(where));
  drop(file);
}
writeFileSync(join(to, "licences.txt"), [...texts].map(([text, where]) => where.join("\n") + "\n\n" + text).join("\n\n" + "=".repeat(72) + "\n\n") + "\n");

// What only an installed or a published site needs. An icon that a page or its shop.js shows somewhere else stays.
const work = join(to, "work");
for (const file of walk(work).filter((f) => /\.html$/.test(f))) {
  const page = read(file);
  const less = page.replace(/[ \t]*<link\b[^>]*\brel="(?:manifest|icon|apple-touch-icon|mask-icon|shortcut icon)"[^>]*>[ \t]*\n?/g, "").replace(/<title>/, '<link rel="icon" href="data:,">\n<title>');
  if (less !== page) writeFileSync(file, less);
}
const isInstall = (name) => /\.webmanifest$/.test(name) || name === "sw.js";
for (const site of readdirSync(work).map((name) => join(work, name)).filter((dir) => statSync(dir).isDirectory())) {
  const files = walk(site);
  files.filter((f) => isInstall(basename(f)) || /\.jpg$/.test(f)).forEach(drop);
  for (const file of files.filter((f) => /\.(js|html)$/.test(f) && existsSync(f))) {                 // and nobody asks for the service worker
    const script = read(file), less = script.replace(/(["'])serviceWorker\1 in (?:window\.)?navigator/g, "false");
    if (less !== script) writeFileSync(file, less);
  }
  const words = files.filter((f) => /\.(html|js|css)$/.test(f) && existsSync(f)).map(read).join("\n");
  files.filter((f) => /^icon(-\d+)?\.(png|svg)$/.test(basename(f)) && !words.includes(basename(f))).forEach(drop);
}

// The demo's scripts, joined in the order in which core.js runs them.
const core = join(work, "core"), main = join(core, "core.js");
let code = read(main);
for (const [list, name] of [["FIRST_FILES", "first.js"], ["REST_FILES", "rest.js"]]) {
  const whole = new RegExp("const " + list + " = \\[\\n([\\s\\S]*?)\\n  \\];").exec(code);
  if (!whole) { console.error("core.js has no list " + list + " as this script knows it."); process.exit(1); }
  const rows = [...whole[1].matchAll(/\["([\w.-]+)", (function \(\) \{.*?\})\]/g)];
  writeFileSync(join(core, name), rows.map((row) => read(join(core, row[1]))).join("\n;\n"));
  rows.forEach((row) => drop(join(core, row[1])));
  code = code.replace(whole[0], () => "const " + list + ' = [["' + name + '", ' + rows[rows.length - 1][2] + "]];");
}
writeFileSync(main, code);

// A site's own scripts that stand next to each other. One that is still asked for by itself somewhere stays as well.
for (const site of readdirSync(work).map((name) => join(work, name)).filter((dir) => statSync(dir).isDirectory() && dir !== core)) {
  const pages = readdirSync(site).filter((name) => /\.html$/.test(name)), joined = new Map(), used = new Set();
  for (const name of pages) {
    const page = read(join(site, name));
    const less = page.replace(/(?:<script defer src="[\w-]+\.js"><\/script>\s*){2,}/g, (run) => {
      const files = [...run.matchAll(/src="([\w-]+\.js)"/g)].map((one) => one[1]);
      if (files.some((file) => !existsSync(join(site, file)) || /currentScript/.test(read(join(site, file))))) return run;
      const key = files.join("+");
      if (!joined.has(key)) joined.set(key, "all-" + (joined.size + 1) + ".js");
      files.forEach((file) => used.add(file));
      return '<script defer src="' + joined.get(key) + '"></script>' + /\s*$/.exec(run)[0];
    });
    if (less !== page) writeFileSync(join(site, name), less);
  }
  joined.forEach((file, key) => writeFileSync(join(site, file), key.split("+").map((one) => read(join(site, one))).join("\n;\n")));
  const words = walk(site).filter((f) => /\.(html|js|css)$/.test(f) && !used.has(basename(f)) && !/^all-\d+\.js$/.test(basename(f))).map(read).join("\n") + [...joined.keys()].flatMap((key) => key.split("+")).map((one) => read(join(site, one))).join("\n");
  used.forEach((file) => { if (!new RegExp("[\"'](\\./)?" + file.replace(/\./g, "\\.") + "[\"']").test(words)) drop(join(site, file)); });
}

const all = walk(to), size = all.reduce((sum, f) => sum + statSync(f).size, 0);
console.log("Packed " + all.length + " files (" + walk(from).length + " before), " + (size / 1048576).toFixed(1) + " MB, in " + relative(process.cwd(), to));
if (all.length > MOST) { console.error("One link holds at most " + MOST + " files. This is " + (all.length - MOST) + " too many."); process.exit(1); }
