/* Run by studio/build.sh: node sample.mjs <a copy of md-cleaning> <out>
   The same site as a made-up shop, "Last Rinse", for the copy that anybody can open: no name, number, price, photo or logo of
   the real business may go along. It stops the build when it finds one, or when a text it changes is not there any more. */
import fs from "node:fs";
import path from "node:path";
const [from, out] = process.argv.slice(2), here = import.meta.dirname;
fs.cpSync(from, out, { recursive: true });
for (const f of ["img/md-logo-white.png", "img/mclaren-960.webp", "img/mclaren-1600.webp"]) fs.rmSync(path.join(out, f));
for (const n of [180, 192, 512]) fs.copyFileSync(path.join(here, `sample/icon-${n}.png`), path.join(out, `img/icon-${n}.png`));

const edit = (name, pairs) => {
  const file = path.join(out, name);
  let text = fs.readFileSync(file, "utf8");
  for (const [a, b] of pairs) {
    if (a instanceof RegExp ? !text.match(a) : !text.includes(a)) throw new Error(`sample.mjs: ${name} no longer has ${a}`);
    text = a instanceof RegExp ? text.replace(a, b) : text.replaceAll(a, b);
  }
  fs.writeFileSync(file, text);
};
const strip = [/<p class="strip" data-preview>.*?<\/p>/g, '<p class="strip">Demo site: sample shop, prices and hours</p>'];
const foot = [/<p data-preview>Preview site\. Not listed in search\. /g, "<p>Demo site. Not listed in search. "];
const names = [["MD Cleaning Solutions", "Last Rinse Mobile Detail"], ["+19169454843", "+17145550187"], ["(916) 945-4843", "(714) 555-0187"]];
const logo = [/\s*<img src="img\/md-logo-white\.png"[^>]*>/g, ""];

edit("shop.js", [
  [/^\/\*[\s\S]*?\*\/\n/, "/* Last Rinse Mobile Detail: a made-up shop. Every fact is a sample. Money is in cents. */\n"],
  [/^\s*\/\/.*\n/gm, ""], [/ +\/\/ .*$/gm, ""],
  ['id: "md-cleaning"', 'id: "last-rinse"'], ...names,
  ["demo: false, preview: true", "demo: true, preview: false"],
  ["  hours: null,\n  policy: null,\n", ""], [/  sample: \{\n([\s\S]*?)\n  \},\n/, (all, inner) => inner.replace(/^  /gm, "") + ",\n"],
  ["priceCents: 5000,", "priceCents: 6000,"], ["priceCents: 15000,", "priceCents: 16000,"], ["priceCents: 20000,", "priceCents: 22000,"], ["priceCents: 30000,", "priceCents: 32000,"],
  ["Armor All interior", "Interior wipe-down"], ["Armor All inside", "wiped down inside"], [/instagram: "[^"]*"/, "instagram: null"]
]);
edit("index.html", [
  [/^<!-- Private preview.*-->\n/m, ""], strip, foot, logo, ...names,
  [/\s*<section class="part more"[\s\S]*?<\/section>/, ""], [/ <a data-ig [\s\S]*?<\/a>/g, ""],
  ["<footer class=\"foot\">\n  <div>", "<footer class=\"foot\">\n  <div>\n    <p>Monday to Saturday, <time datetime=\"09:00\">9:00 AM</time> to <time datetime=\"17:00\">5:00 PM</time></p>"],
  ["$50</", "$60</"], ["$150</", "$160</"], ["$200</", "$220</"], ["$300</", "$320</"], ["from $50", "from $60"],
  ["Armor All interior", "Interior wipe-down"], ["Armor All inside", "wiped down inside"]
]);
edit("account.html", [strip, foot, logo, ...names, ["Text MD", "Text us"]]);
edit("owner.html", [["(preview)", "(demo)"], ["Preview for MD Cleaning Solutions. Not public yet. ", "Demo site. "], ...names]);
edit("owner.webmanifest", [["MD Cleaning Solutions", "Last Rinse Mobile Detail"], ["MD owner", "Last Rinse owner"]]);
edit("app.js", [["Hi MD, ", "Hi, "], ["Text MD a question", "Text us a question"], ["To send it to MD yourself:", "In a live site it goes straight to the shop. As a text it would be:"],
  ['"md-"', '"last-rinse-"'], [/  try \{ localStorage\.removeItem\("md\.me"\).*\n/, ""], [", ig = site.instagram", ""], [/    \$\$\("\[data-ig\]"\).*\n/, ""],
  ["Preview. This is not sent to the shop. Nothing is booked or charged.", "Demo. Nothing is sent, booked or charged."]]);
edit("style.css", [["MD Cleaning Solutions.", "Last Rinse."], [".foot{grid-template-columns:88px 1fr;gap:1.5rem}", ".foot{grid-template-columns:1fr}"],
  [/$/, "\n/* a made-up shop has no logo: its name stands alone */\n.brand span{max-width:none;font:italic 850 1.25rem/.95 var(--wide);font-stretch:130%;text-transform:uppercase;letter-spacing:-.02em}\n.brand i{display:block;font-size:.72em;color:var(--ice)}\n.foot{grid-template-columns:1fr;padding-inline:var(--side)}\n"]]);
for (const f of ["index.html", "account.html"]) edit(f, [["<span>Last Rinse Mobile Detail</span>", "<span>Last Rinse <i>Mobile Detail</i></span>"]]);

const left = fs.readdirSync(out, { recursive: true }).map(String).filter((f) => /\.(html|js|css|webmanifest)$/.test(f))
  .filter((f) => /\bMD\b|md-cleaning|md-logo|MD_|9454843|945-4843|mclaren|Armor All/i.test(fs.readFileSync(path.join(out, f), "utf8")));
if (left.length) throw new Error("sample.mjs: the real shop is still named in " + left.join(", "));
