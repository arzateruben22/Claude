/* Run by build.sh: node fill.mjs <dist> [--no-pictures]
   Writes what work.js says into index.html and viewer.html between <!--[name]--> and <!--[/name]-->.
   Prints one line for everything that is offered and not there. */
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const out = path.resolve(process.argv[2]);
const withPictures = !process.argv.includes("--no-pictures");
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require(path.join(out, "work.js"));
require(path.join(out, "links.js"));
const { STUDIO, STUDIO_LINKS: links } = globalThis;

const problems = [];
const has = (file) => fs.existsSync(path.join(out, file));
const esc = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ---------------------------------------------------------------- what is offered is there

const ids = new Set();
for (const style of links.styles) {
  if (ids.has(style.id)) problems.push(`two styles have the id ${style.id}`);
  ids.add(style.id);
  if (!STUDIO.trades.some((t) => t.id === style.trade)) problems.push(`${style.id}: no such trade: ${style.trade}`);
  for (const [kind, href, line] of style.pages) {
    if (!has(href)) problems.push(`offered in work.js, not there: ${href}`);
    if ((line || "").length > 34) problems.push(`${style.id}, ${kind}: "${line}" is too long for the bar`);
  }
  if (style.try.length > 34) problems.push(`${style.id}: "${style.try}" is too long for the bar`);
}
if (STUDIO.email && !STUDIO.email.includes("@")) problems.push(`email in work.js is not an address: ${STUDIO.email}`);

const wanted = new Set(["both.json", "both-site-390.webp", "both-owner-390.webp", "both-owner-834.webp"]);
for (const style of links.styles) for (const size of ["390", "768", "1024", "1440", "strip", "slice"]) wanted.add(`${style.id}-${size}.webp`);
if (withPictures) for (const file of wanted) if (!has("shots/" + file)) problems.push(`no picture: shots/${file} (run tools/shoot.mjs)`);
for (const file of fs.readdirSync(path.join(out, "shots"))) {
  if (!wanted.has(file) && !/^behind-\d+-(390|834)\.webp$/.test(file)) fs.rmSync(path.join(out, "shots", file));
}

// A site that is off is not in the folder either. The two studies read their photos from upscale-site.
const used = new Set(["core", ...links.styles.flatMap((s) => s.pages.map((p) => p[1].split("/")[1]))]);
if (used.has("upscale-templates")) used.add("upscale-site");
for (const folder of fs.readdirSync(path.join(out, "work"))) if (!used.has(folder)) fs.rmSync(path.join(out, "work", folder), { recursive: true });

// ---------------------------------------------------------------- the pages, readable without scripts

const both = has("shots/both.json") ? JSON.parse(fs.readFileSync(path.join(out, "shots/both.json"), "utf8")) : { time: "", site: 0, owner: 0, phone: 0 };

/* A phrase is a link when its screen has been photographed. A screen that is not in the console yet stays a word. */
let n = 0;
const sentence = STUDIO.behind.map((piece) => {
  if (typeof piece === "string") return esc(piece);
  n += 1;
  const style = links.find(piece.id);
  const isFirst = n === 1;
  const isReady = style && links.pageOf(style, "owner") && (isFirst || (has(`shots/behind-${n}-390.webp`) && has(`shots/behind-${n}-834.webp`)));
  if (!isReady) return esc(piece.say);
  return `<a href="${esc(links.open(style, "owner", piece.screen))}" data-n="${n}" data-id="${style.id}" data-screen="${esc(piece.screen)}"${isFirst ? ' aria-current="true"' : ""}>${esc(piece.say)}</a>`;
}).join("");

const wall = links.of(links.trades[0].id).map((s, i) => {
  const href = s.pages.length ? links.open(s, "site") : "#start";
  return `<a class="pane${i ? "" : " is-open"}" style="--i:${i};--past:${i ? 1 : 0};--strip:${s.strip};--mid:${s.mid};--slice:${s.slice};--ground:${s.ground}" href="${esc(href)}" aria-label="${esc(s.style + ": " + s.asks)}">` +
    `<span class="shot"><picture><source media="(min-width:64rem)" srcset="shots/${s.id}-1024.webp"><source media="(min-width:37.5rem)" srcset="shots/${s.id}-768.webp">` +
    `<img src="shots/${s.id}-390.webp" width="390" height="844" alt=""></picture></span><span class="foot"><span class="style">${esc(s.style)}</span><span class="open"><span><span class="asks">${esc(s.asks)}</span><span class="note">${esc(s.note)}</span></span></span></span></a>`;
}).join("\n");

const every = links.trades.map((t) => `<h3 id="${t.id}">${esc(t.word[0].toUpperCase() + t.word.slice(1))}</h3>\n<ul>\n` + links.of(t.id).map((s) =>
  `<li>${s.pages.length ? `<a href="${esc(links.open(s, "site"))}">${esc(s.asks)}</a>` : esc(s.asks)} <span>${esc(s.note)}</span></li>`).join("\n") + "\n</ul>").join("\n");

const open = links.of(links.trades[0].id).find((s) => s.pages.length);
const named = links.trades.map((t) => t.word).join(", ").replace(/, ([^,]+)$/, " and $1");
const isBoth = !!links.find(STUDIO.behind.find((piece) => piece.id).id);
const fills = {
  name: esc(STUDIO.name),
  wall, sentence, every,
  trades: links.trades.map((t, i) => `<span><a href="#${t.id}"${i ? "" : ' aria-current="true"'}>${esc(t.word)}</a>${i < links.trades.length - 1 ? "," : ""}</span>`).join(" "),
  count: links.count(),
  asks: esc(open.asks), note: esc(open.note),
  openit: `<a class="go" href="${esc(links.open(open, "site"))}">Open it</a>`,
  took: both.time ? `Marcus took the ${esc(both.time)}, and there he is in the shop’s day.` : "",
  write: STUDIO.email ? `Write to us with your shop’s name: <a href="mailto:${esc(STUDIO.email)}">${esc(STUDIO.email)}</a>` : "Write to us with your shop’s name."
};
for (const page of ["index.html", "viewer.html"]) {
  const file = path.join(out, page);
  let html = fs.readFileSync(file, "utf8");
  html = html.replace(/<!--\[(\w+)\]-->[\s\S]*?<!--\[\/\1\]-->/g, (all, key) => {
    if (!(key in fills)) { problems.push(`${page}: nothing to write for [${key}]`); return all; }
    return fills[key];
  });
  html = html.replace(/(<title>Working websites for )[^<]*/, (all, start) => start + esc(named));
  if (!isBoth) html = html.replace(/<section class="both"[\s\S]*?<\/section>\s*/, ""); // its first picture is that site's
  html = html.replace(/data-rows="[^"]*"/, `data-rows="${both.site},${both.owner},${both.phone}"`);
  fs.writeFileSync(file, html);
}
if (problems.length) console.log(problems.map((p) => "  " + p).join("\n"));
