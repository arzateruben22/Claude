#!/usr/bin/env node
// Lumevina Skin School: motion figures. Private working copy.
//
// A motion figure is one self-contained SVG in docs/skin-school/figures/motion/<name>.svg: a line drawing whose CSS
// animations are paused and scrubbed by one custom property, --t (0 to 1). The rules for drawing one are in
// docs/skin-school/figures/motion/README.md. This file turns such an SVG into the page markup, checks it against
// the rules, and builds the test page.
//
//   node scripts/skin-school-motion.mjs --check [name ...]     check every figure (or the named ones) against the rules
//   node scripts/skin-school-motion.mjs --harness              write docs/skin-school/figures/motion/_harness.html
//   node scripts/skin-school-motion.mjs --test [name ...] [--shots <dir>]
//                                                              check, then open the test page in Chromium at 320, 390
//                                                              and 1440 px and report (needs Playwright; about a
//                                                              minute a figure; it serves the folder to itself on a
//                                                              free port and writes nothing but the screenshots)
//
// FOR THE SITE BUILDER (scripts/build-skin-school.mjs), which imports this file and runs none of the commands:
//   import { motionFigure, motionFigureFile, MOTION_STYLES, MOTION_SCRIPTS } from "./skin-school-motion.mjs";
//   motionFigure(svgText, root, opts)   the <figure> markup. A pure function: same text in, same text out, no file read.
//   motionFigureFile(name, root, opts)  the same, reading docs/skin-school/figures/motion/<name>.svg; null if not drawn
//   MOTION_STYLES, MOTION_SCRIPTS       site paths for frame({ styles, scripts }) on a page that holds a motion figure
// Importing this file has no side effects.

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "..");
export const MOTION_DIR = path.join(ROOT, "docs", "skin-school", "figures", "motion");
export const MOTION_STYLES = ["css/skin-school-motion.css"];
export const MOTION_SCRIPTS = ["js/skin-school-motion.js"];

/* The rules a figure is checked against (README.md, "The rules"). */
export const RULES = {
  width: 720,                 // every viewBox is "0 0 720 H"
  minText: 27,                // units: 11.2 px on a 320 px phone (one unit is 0.416 px there)
  maxBytes: 40 * 1024,
  seconds: [4, 8],
  stages: [2, 5],
  labelChars: 18,
  palette: ["#FBFAF7", "#F2EFE9", "#171717", "#403D39", "#6B625A", "#D8D4CD", "#245A6B", "#E3ECED"],
  strokes: [1.5, 2, 2.5],
};

/* ── text ── */
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const unesc = (s) => String(s ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&(?:apos|#39|#x27);/g, "'").replace(/&amp;/g, "&");
/** Typographer's quotes, the way the site builder sets text. */
function curl(s) {
  let out = "", prev = "";
  for (const ch of String(s ?? "")) {
    const open = prev === "" || /[\s(\[{“‘/-]/.test(prev);
    out += ch === '"' ? (open ? "“" : "”") : ch === "'" ? (open ? "‘" : "’") : ch;
    prev = ch;
  }
  return out;
}
const tx = (s) => esc(curl(s));
const plain = (s) => unesc(String(s ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const full = (s) => { const t = String(s ?? "").trim(); return /[.?]$/.test(t) ? t : t + "."; };

/* ── reading a figure file ── */
/**
 * Take a motion SVG apart. Pure: text in, an object out. Throws an Error that says what is missing.
 *   name    from the root class skm-<name>
 *   data    the stage data from <metadata class="skm-data">, tidied (numbers clamped, stages in order)
 *   title, desc   the words of <title> and <desc>
 *   svg     the drawing ready to set inline: no comments, scripts or handlers, its <style> packed, <title> and <desc>
 *           taken out (the page says them on the frame around the drawing, so no tooltip follows the pointer)
 */
export function readMotionSvg(svgText) {
  let svg = String(svgText ?? "").replace(/^﻿/, "").replace(/<\?xml[^>]*\?>/g, "").replace(/<!DOCTYPE[^>]*>/gi, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  svg = svg.replace(/<script[\s\S]*?<\/script>/gi, "").replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "");
  const open = /^<svg\b[^>]*>/.exec(svg);
  if (!open) throw new Error("the file does not start with <svg>");
  const cls = (/\sclass="([^"]*)"/.exec(open[0]) || [])[1] || "";
  const name = (/(?:^|\s)skm-([a-z0-9]+(?:-[a-z0-9]+)*)(?:\s|$)/.exec(cls) || [])[1];
  if (!/(?:^|\s)skm(?:\s|$)/.test(cls) || !name) throw new Error('the root needs class="skm skm-<name>"');
  const meta = /<metadata\b[^>]*\bclass="skm-data"[^>]*>([\s\S]*?)<\/metadata>/.exec(svg);
  if (!meta) throw new Error('no <metadata class="skm-data">');
  let raw;
  try { raw = JSON.parse(unesc(meta[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, ""))); } catch (e) { throw new Error("the stage data is not JSON: " + e.message); }
  const title = plain((/<title\b[^>]*>([\s\S]*?)<\/title>/.exec(svg) || [])[1]);
  const desc = plain((/<desc\b[^>]*>([\s\S]*?)<\/desc>/.exec(svg) || [])[1]);
  const num = (v, lo, hi, d) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const stages = (Array.isArray(raw.stages) ? raw.stages : [])
    .filter((s) => s && typeof s.label === "string" && typeof s.say === "string")
    .map((s) => ({ t: num(s.t, 0, 1, 0), label: s.label.trim().replace(/\.$/, ""), say: full(s.say) }))
    .sort((a, b) => a.t - b.t);
  if (stages.length < 2) throw new Error("the stage data needs at least two stages, each with t, label and say");
  const data = {
    name, title: String(raw.title || title || name), seconds: num(raw.seconds, 2, 12, 6), poster: num(raw.poster, 0, 1, 1),
    drive: raw.drive === "scroll" ? "scroll" : "scrub", stages, note: String(raw.note || "").trim(),
  };
  if (raw.autoplay === false) data.autoplay = false;
  // the inline copy: pack the stylesheet, drop the words the page says elsewhere, write the tidied data back
  let inline = svg
    .replace(/<style\b([^>]*)>([\s\S]*?)<\/style>/g, (m, a, css) => `<style${a}>${css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").replace(/\s*([{};,>])\s*/g, "$1").replace(/;}/g, "}").trim()}</style>`)
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>\s*/, "").replace(/<desc\b[^>]*>[\s\S]*?<\/desc>\s*/, "")
    .replace(/<metadata\b[^>]*\bclass="skm-data"[^>]*>[\s\S]*?<\/metadata>/, () => `<metadata class="skm-data">${esc(JSON.stringify(curlData(data)))}</metadata>`);
  inline = inline.replace(/^<svg\b([^>]*)>/, (m, attrs) => `<svg aria-hidden="true" focusable="false"${attrs.replace(/\s(?:role|aria-labelledby|aria-label|aria-describedby)="[^"]*"/g, "")}>`);
  return { name, data, title, desc, svg: inline };
}
function curlData(d) {
  return { ...d, title: curl(d.title), note: curl(d.note), stages: d.stages.map((s) => ({ t: s.t, label: curl(s.label), say: curl(s.say) })) };
}

/* ── the page markup ── */
/**
 * The figure as it stands in a page. A pure function of the SVG text and a root prefix.
 *   svgText   the contents of docs/skin-school/figures/motion/<name>.svg
 *   root      the page's prefix back to the site root ("../../../" for a lesson). The markup holds no addresses, so
 *             the figure reads the same from any page; root is accepted so every renderer is called the same way,
 *             and motionAssets(root) uses it.
 *   opts      { n }        a figure number: the caption opens "Fig. n", as the still figures do
 *             { cap }      a caption for this lesson, as plain text, set before the figure's own note
 *             { capHtml }  the same, already set in type by the builder's own t() (so cites and links work); wins over cap
 *             { alt }      words for a screen reader, in place of the file's own <title> and <desc>
 *             { id }       an id for the <figure>
 * The figure's own note (Illustration, Not to scale, Fictional) is always in the caption: a lesson cannot drop it.
 * Without JavaScript this markup is the whole figure: the poster frame, the stages as a numbered list, the caption.
 */
export function motionFigure(svgText, root = "", opts = {}) {
  const f = readMotionSvg(svgText), d = f.data;
  const alt = opts.alt ? String(opts.alt) : [f.title, f.desc].filter(Boolean).map(full).join(" ");
  const cap = [opts.capHtml ? String(opts.capHtml).trim() : opts.cap ? tx(full(opts.cap)) : "", d.note ? tx(full(d.note)) : ""].filter(Boolean).join(" ");
  return `<figure class="sk-fig sk-motion" data-motion="${esc(f.name)}"${opts.id ? ` id="${esc(opts.id)}"` : ""}>
<div class="sk-motion-stage" role="img" aria-label="${tx(alt)}">${f.svg}</div>
<ol class="sk-motion-steps">${d.stages.map((s) => `<li><b>${tx(s.label)}.</b> ${tx(s.say)}</li>`).join("")}</ol>
<figcaption>${opts.n ? `<span class="sk-fig-n">Fig. ${esc(opts.n)}</span> ` : ""}${cap}</figcaption>
</figure>`;
}
/** The same, for a figure in the folder by name. Null when the name is not a file there (the caller says so). */
export function motionFigureFile(name, root = "", opts = {}) {
  const f = path.join(MOTION_DIR, `${name}.svg`);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(name)) || !fs.existsSync(f)) return null;
  return motionFigure(fs.readFileSync(f, "utf8"), root, opts);
}
/** What a page with a motion figure loads, as addresses from that page and as ready tags. */
export function motionAssets(root = "") {
  const styles = MOTION_STYLES.map((p) => root + p), scripts = MOTION_SCRIPTS.map((p) => root + p);
  return { styles, scripts, tags: [...styles.map((h) => `<link rel="stylesheet" href="${esc(h)}">`), ...scripts.map((s) => `<script src="${esc(s)}" defer></script>`)].join("\n") };
}
export const motionNames = () => (fs.existsSync(MOTION_DIR) ? fs.readdirSync(MOTION_DIR).filter((f) => /^[a-z0-9]+(?:-[a-z0-9]+)*\.svg$/.test(f)).map((f) => f.slice(0, -4)).sort() : []);

/* ── the checker: the rules in README.md, as far as a script can read them ── */
/** { errors: [...], warnings: [...] } for one figure file. fileName is "<name>.svg". */
export function checkMotionSvg(svgText, fileName = "") {
  const errors = [], warnings = [], E = (m) => errors.push(m), W = (m) => warnings.push(m);
  const src = String(svgText ?? ""), want = fileName.replace(/\.svg$/, "");
  const bytes = Buffer.byteLength(src, "utf8");
  if (bytes > RULES.maxBytes) E(`the file is ${(bytes / 1024).toFixed(1)} KB; keep it under ${RULES.maxBytes / 1024} KB`);
  for (const x of xmlProblems(src)) E(x);
  let f;
  try { f = readMotionSvg(src); } catch (e) { E(e.message); return { errors, warnings }; }
  const name = f.name, d = f.data, noComments = src.replace(/<!--[\s\S]*?-->/g, "");
  if (want && name !== want) E(`the root class says skm-${name} but the file is ${fileName}`);
  // the root
  const open = /<svg\b[^>]*>/.exec(noComments)[0];
  const vb = /\sviewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(open);
  if (!vb) E('the root needs viewBox="0 0 720 H"'); else if (+vb[1] !== RULES.width) E(`the viewBox is ${vb[1]} wide; every figure is ${RULES.width}`);
  if (/\s(?:width|height)="/.test(open)) E("no width or height on the root: the page scales the drawing");
  if (!/\sxmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(open)) E('the root needs xmlns="http://www.w3.org/2000/svg"');
  if (!new RegExp(`<title id="skm-${name}-title">`).test(noComments) || !new RegExp(`<desc id="skm-${name}-desc">`).test(noComments)) E(`<title id="skm-${name}-title"> and <desc id="skm-${name}-desc"> are both needed`);
  if (!new RegExp(`aria-labelledby="skm-${name}-title skm-${name}-desc"`).test(open) || !/\srole="img"/.test(open)) E(`the root needs role="img" aria-labelledby="skm-${name}-title skm-${name}-desc"`);
  if (f.desc.split(/\s+/).length < 25) W("the <desc> is short: it should tell the whole process in words");
  // nothing from outside, nothing that runs
  if (/<script\b/i.test(noComments)) E("no <script>");
  if (/<(?:animate|animateTransform|animateMotion|set)\b/i.test(noComments)) E("no SMIL (<animate>, <set>, <animateTransform>, <animateMotion>): animation is CSS only");
  if (/<(?:image|foreignObject|iframe|a)\b/i.test(noComments)) E("no <image>, <foreignObject> or links");
  if (/(?:href|src)\s*=\s*"(?!#)[^"]*"/i.test(noComments.replace(/\sxmlns(?::[a-z]+)?="[^"]*"/g, ""))) E("no outside references: href may only point at an id in this file");
  if (/url\(\s*["']?(?!#)/i.test(noComments) || /@import/i.test(noComments)) E("no url() to anything outside the file, no @import");
  if (/\son[a-z]+\s*=/i.test(open) || /\son(?:click|load|mouse\w+|pointer\w+|touch\w+|key\w+|focus|blur)\s*=/i.test(noComments)) E("no event handlers");
  if (/<(?:linearGradient|radialGradient|filter|pattern|mask)\b/i.test(noComments)) E("no gradients, filters, patterns or masks");
  // ids
  for (const m of noComments.matchAll(/\sid="([^"]*)"/g)) if (!m[1].startsWith(`skm-${name}-`)) E(`id "${m[1]}" must start with skm-${name}-`);
  // the stylesheet
  const styles = [...noComments.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]);
  if (styles.length !== 1) E("exactly one <style> block");
  const css = (styles[0] || "").replace(/\/\*[\s\S]*?\*\//g, "");
  if (/\sstyle="[^"]*(?:animation|transition)/i.test(noComments)) E("animation belongs in the <style> block, not in a style attribute");
  const kf = [...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
  for (const k of kf) if (!k.startsWith(`skm-${name}-`)) E(`@keyframes ${k} must be named skm-${name}-…`);
  const used = new Set([...css.matchAll(/animation(?:-name)?\s*:\s*([\w-]+)/g)].map((m) => m[1]));
  for (const k of kf) if (!used.has(k)) W(`@keyframes ${k} is never used`);
  for (const sel of ruleSelectors(css)) if (!sel.startsWith(`.skm-${name}`)) E(`selector "${sel}" must start with .skm-${name}`);
  if (/@media/i.test(css)) W("@media inside a figure: the page stylesheet already handles print and reduced motion");
  if (/\btransition\s*:/i.test(css)) E("no transitions: every change is a keyframe animation scrubbed by --t");
  if (/\binfinite\b/i.test(css) || /animation-iteration-count/i.test(css)) E("nothing loops: no infinite, no iteration count");
  if (/\brunning\b/i.test(css)) E("every animation stays paused; the page moves it by setting --t");
  if (kf.length && !/\bpaused\b/.test(css)) E("animations must be paused (animation: <name> 1s linear both paused)");
  const ts = [...css.matchAll(/var\(\s*--t\s*(?:,\s*([^)]+?)\s*)?\)/g)];
  if (kf.length && !ts.length) E("no animation-delay: calc(var(--t, <poster>) * -1s) found");
  for (const m of ts) {
    if (m[1] === undefined) E("var(--t) needs the poster as its fallback: var(--t, " + d.poster + ")");
    else if (Math.abs(parseFloat(m[1]) - d.poster) > 1e-9) E(`var(--t, ${m[1]}) does not match "poster": ${d.poster} in the stage data`);
  }
  if (kf.length && !/animation-delay\s*:\s*calc\(\s*var\(\s*--t[^)]*\)\s*\*\s*-1s\s*\)/.test(css)) E("animation-delay must be calc(var(--t, <poster>) * -1s)");
  for (const m of css.matchAll(/animation\s*:\s*([^;}]+)/g)) if (!/\b1s\b/.test(m[1]) || !/\blinear\b/.test(m[1]) || !/\bboth\b/.test(m[1]) || !/\bpaused\b/.test(m[1])) E(`"animation: ${m[1].trim()}" must read <name> 1s linear both paused`);
  // the stage data
  const rawMeta = JSON.parse(unesc(/<metadata\b[^>]*>([\s\S]*?)<\/metadata>/.exec(noComments)[1]));
  if (rawMeta.name !== name) E(`"name" in the stage data is ${JSON.stringify(rawMeta.name)}; it must be "${name}"`);
  if (typeof rawMeta.title !== "string" || !rawMeta.title.trim()) E('the stage data needs a "title"');
  if (typeof rawMeta.seconds !== "number" || rawMeta.seconds < RULES.seconds[0] || rawMeta.seconds > RULES.seconds[1]) E(`"seconds" must be a number from ${RULES.seconds[0]} to ${RULES.seconds[1]}`);
  if (typeof rawMeta.poster !== "number" || rawMeta.poster < 0 || rawMeta.poster > 1) E('"poster" must be a number from 0 to 1');
  if (rawMeta.drive !== undefined && rawMeta.drive !== "scrub" && rawMeta.drive !== "scroll") E('"drive" is "scrub" or "scroll"');
  const st = Array.isArray(rawMeta.stages) ? rawMeta.stages : [];
  if (st.length < RULES.stages[0] || st.length > RULES.stages[1]) E(`${st.length} stages: use ${RULES.stages[0]} to ${RULES.stages[1]}`);
  st.forEach((s, i) => {
    const at = `stage ${i + 1}`;
    if (typeof s.t !== "number" || s.t < 0 || s.t > 1) E(`${at}: "t" must be a number from 0 to 1`);
    if (i && typeof s.t === "number" && s.t <= st[i - 1].t) E(`${at}: "t" must be larger than the stage before it`);
    if (typeof s.label !== "string" || !s.label.trim()) E(`${at}: needs a "label"`);
    else { if (s.label.trim().split(/\s+/).length > 3) E(`${at}: the label "${s.label}" is more than three words`); if (s.label.length > RULES.labelChars) W(`${at}: the label "${s.label}" is over ${RULES.labelChars} characters and will wrap on a phone`); if (/[.]$/.test(s.label.trim())) E(`${at}: no full stop on a label`); }
    if (typeof s.say !== "string" || !s.say.trim()) E(`${at}: needs a "say" sentence`);
    else { if (!/[.]$/.test(s.say.trim())) E(`${at}: "say" ends with a full stop`); if (/[.?]\s+\S/.test(s.say.trim())) W(`${at}: "say" looks like more than one sentence`); if (s.say.length > 170) W(`${at}: "say" is ${s.say.length} characters; under 170 keeps it to three lines on a phone`); }
  });
  if (st.length && typeof st[0].t === "number" && st[0].t !== 0) W("the first stage is not at t 0: the student sees frames before it with no sentence of their own");
  if (st.length && typeof st[st.length - 1].t === "number" && st[st.length - 1].t !== 1) W("the last stage is not at t 1");
  if (typeof rawMeta.poster === "number" && st.length && !st.some((s) => Math.abs(s.t - rawMeta.poster) < 1e-9)) W(`the poster (${rawMeta.poster}) is not one of the stages: a stage frame is drawn to be read as a still`);
  if (typeof rawMeta.note !== "string" || !rawMeta.note.trim()) E('the stage data needs a "note" (the caption line)');
  else if (!/\b(?:Illustration|Fictional)\b/.test(rawMeta.note)) E('the note must say "Illustration" (and "Not to scale" where it applies) or "Fictional"');
  // lettering
  const rootSize = +((/\sfont-size="([\d.]+)"/.exec(open) || [])[1] || 0);
  if (!/\sfont-family="Jost, system-ui, sans-serif"/.test(open)) E('the root needs font-family="Jost, system-ui, sans-serif"');
  if (rootSize < RULES.minText) E(`the root font-size is ${rootSize || "missing"}; lettering is never under ${RULES.minText} units`);
  for (const m of noComments.matchAll(/<(?:text|tspan)\b[^>]*\sfont-size="([\d.]+)"/g)) if (+m[1] < RULES.minText) E(`lettering at ${m[1]} units; never under ${RULES.minText} (11.2 px on a 320 px phone)`);
  for (const m of css.matchAll(/font-size\s*:\s*([\d.]+)/g)) if (+m[1] < RULES.minText) E(`font-size ${m[1]} in the <style>; never under ${RULES.minText}`);
  // colours and line weights
  const pal = new Set(RULES.palette.map((c) => c.toUpperCase()));
  for (const m of noComments.replace(/<metadata[\s\S]*?<\/metadata>/, "").matchAll(/#[0-9a-fA-F]{3,8}\b/g)) if (!pal.has(m[0].toUpperCase())) E(`colour ${m[0]} is not one of the eight`);
  if (/\b(?:rgb|hsl)a?\(/i.test(noComments)) E("colours are the eight literal hex values, no rgb() or hsl()");
  const sw = new Set();
  for (const m of noComments.matchAll(/stroke-width(?:="|\s*:\s*)([\d.]+)/g)) sw.add(+m[1]);
  // widths written inside @keyframes are a line changing as it is scrubbed, not a drawn weight
  const drawn = new Set([...noComments.replace(/@keyframes[\s\S]*?\}\s*\}/g, "").matchAll(/stroke-width(?:="|\s*:\s*)([\d.]+)/g)].map((m) => +m[1]));
  for (const w of drawn) if (!RULES.strokes.includes(w) && w < 6 && w > 0) W(`stroke-width ${w}: drawn lines are ${RULES.strokes.join(", ")}`);
  // the words: on the drawing, in <title> and <desc>, and in the stage data
  const words = [
    ...[...noComments.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((m) => ["lettering", plain(m[1])]),
    ["title", f.title], ["desc", f.desc], ["data title", String(rawMeta.title || "")], ["note", String(rawMeta.note || "")],
    ...st.flatMap((s, i) => [[`stage ${i + 1} label`, String(s.label || "")], [`stage ${i + 1} say`, String(s.say || "")]]),
  ];
  for (const [where, w] of words) {
    if (/[—–]/.test(w) || /\s-\s/.test(w)) E(`${where}: no dash as punctuation ("${w}")`);
    if (/!/.test(w)) E(`${where}: no exclamation mark ("${w}")`);
    if (/\bnormal(?:ly)?\b/i.test(w)) E(`${where}: never "normal" ("${w}")`);
    if (/\b(?:guarantee[sd]?|cures?|will (?:clear|fix|heal|repair|erase)|results in \d|in \d+ (?:days|weeks))\b/i.test(w)) E(`${where}: reads as a promise or a clock ("${w}")`);
    if (/\b(?:colour|moisturis|fibre|centre|grey|millimetre|litre|analyse|organis|recognis)/i.test(w)) W(`${where}: US spelling ("${w}")`);
  }
  if (new Set(sw).size === 0 && !/stroke=/.test(noComments)) W("no strokes found: is this a line drawing?");
  return { errors, warnings, name, data: d, bytes };
}
/** Is the file well-formed XML, as far as a short reader can tell? A browser opening the file by itself needs it to be. */
function xmlProblems(src) {
  const out = [], stack = [], blank = (m) => m.replace(/[^\n]/g, " ");
  const s = String(src).replace(/<!--[\s\S]*?-->/g, (m) => (/--/.test(m.slice(4, -3)) ? (out.push('"--" inside a comment'), blank(m)) : blank(m))).replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, blank).replace(/<\?[\s\S]*?\?>/g, blank);
  const line = (i) => s.slice(0, i).split("\n").length;
  const re = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|<|&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g;
  for (let m; (m = re.exec(s)); ) {
    if (m[0] === "<") out.push(`line ${line(m.index)}: a "<" that is not a tag (write &lt;, and never inside the stylesheet, comments included)`);
    else if (m[0] === "&") out.push(`line ${line(m.index)}: a bare "&" (write &amp;)`);
    else if (m[1]) { const top = stack.pop(); if (top !== m[2]) out.push(`line ${line(m.index)}: </${m[2]}> closes <${top || "nothing"}>`); }
    else if (!m[4]) stack.push(m[2]);
    if (out.length > 5) break;
  }
  if (stack.length && out.length <= 5) out.push(`<${stack.pop()}> is never closed`);
  return out;
}
/** Every selector in a stylesheet, outside @keyframes (whose "selectors" are percentages). */
function ruleSelectors(css) {
  const out = [], bare = css.replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
  for (const m of bare.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
    const head = m[1].trim();
    if (!head || head.startsWith("@")) continue;
    for (const sel of head.split(",")) if (sel.trim()) out.push(sel.trim());
  }
  return out;
}

/* ── the test page ── */
const FILLER = [
  "This page is for the people drawing and checking the motion figures. It teaches nothing. Every figure in the folder appears below once, set by the same function the site builder will call, inside the wrappers of a lesson page.",
  "A paragraph of the lesson stands above each figure and another below it, so the spacing around the figure can be judged, and so the page is long enough to scroll each figure into view.",
];
/** The whole test page as text: every figure in the folder, or the ones named. */
export function harnessHtml(names = motionNames()) {
  const root = "../../../../", a = motionAssets(root);
  const figs = names.map((n, i) => {
    let html, err = "";
    try { html = motionFigureFile(n, root, { n: i + 1 }); } catch (e) { err = e.message; }
    return `<h2 id="${esc(n)}">${esc(n)}</h2>
<p>${esc(FILLER[1])}</p>
${html || `<p><strong>${esc(n)}.svg could not be set:</strong> ${esc(err || "no such file")}</p>`}
<p>The paragraph after the figure. Its distance from the caption is the lesson page’s own.</p>`;
  }).join("\n");
  return `<!DOCTYPE html>
<html lang="en" class="sk-doc">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Motion figures: test page | Skin School</title>
  <link rel="stylesheet" href="${root}css/styles.css">
  <link rel="stylesheet" href="${root}css/journal.css">
  <link rel="stylesheet" href="${root}css/skin-school.css">
  ${a.styles.map((h) => `<link rel="stylesheet" href="${esc(h)}">`).join("\n  ")}
  <script>document.documentElement.classList.add("sk-js", "sk-open")</script>
  ${a.scripts.map((s) => `<script src="${esc(s)}" defer></script>`).join("\n  ")}
</head>
<body class="sk-frame sk-page-lesson">
  <a class="sk-skip" href="#main">Skip to the page</a>
  <header class="sk-top">
    <div class="sk-top-in">
      <a class="nav-brand sk-brand" href="${root}" aria-label="Lumevina Aesthetics Spa, home"><span class="nav-word">Lum<em class="nav-ev">ev</em>ina</span><span class="nav-brand-sub">Aesthetics Spa</span></a>
      <a class="sk-school" href="${root}skin-school/">Skin School</a>
    </div>
  </header>
  <main class="jr-main sk-main" id="main" tabindex="-1">
    <article class="jr sk-lesson" data-sk-lesson="_motion">
      <div class="jr-open">
        <header class="jr-head">
          <nav class="jr-crumbs" aria-label="Breadcrumb"><a href="${root}skin-school/">Skin School</a><span aria-hidden="true">/</span><span class="jr-kicker" aria-current="page">Test page</span></nav>
          <h1 class="jr-h" data-len="l"><span class="jr-h-main">Motion figures</span></h1>
          <p class="jr-dek">Not part of the course. ${names.length} figure${names.length === 1 ? "" : "s"} from docs/skin-school/figures/motion/.</p>
        </header>
      </div>
      <p class="jr-lede sk-lockable">${esc(FILLER[0])}</p>
      <div class="jr-body sk-body sk-lockable">
${figs}
      </div>
    </article>
  </main>
</body>
</html>
`;
}
export function writeHarness(names) {
  const out = path.join(MOTION_DIR, "_harness.html");
  fs.writeFileSync(out, harnessHtml(names));
  return out;
}

/* ── the check, as a command ── */
function runCheck(names) {
  let bad = 0;
  for (const n of names) {
    const file = path.join(MOTION_DIR, `${n}.svg`);
    if (!fs.existsSync(file)) { console.log(`${n}: no such figure`); bad++; continue; }
    const r = checkMotionSvg(fs.readFileSync(file, "utf8"), `${n}.svg`);
    console.log(`${n}: ${r.errors.length ? r.errors.length + " to fix" : "passes"}${r.warnings.length ? ", " + r.warnings.length + " to look at" : ""}${r.bytes ? `, ${(r.bytes / 1024).toFixed(1)} KB` : ""}`);
    for (const e of r.errors) console.log(`  fix   ${e}`);
    for (const w of r.warnings) console.log(`  look  ${w}`);
    if (r.errors.length) bad++;
  }
  return bad;
}

/* ── the browser test: the test page in Chromium, at a phone, a larger phone and a laptop ── */
const SIZES = [[320, 700], [390, 844], [1440, 900]];
const FRAMES = [0, 0.25, 0.5, 0.75, 1];
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".json": "application/json" };
/** Serve the site folder on a free port of this machine only. Returns { url, close }.
 *  The test page is made afresh for the named figures and never read from disk, so two people can test at once. */
function serve(names) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, ""), file = path.join(ROOT, rel);
      if (rel === "docs/skin-school/figures/motion/_harness.html") { res.writeHead(200, { "content-type": TYPES[".html"], "cache-control": "no-store" }); res.end(harnessHtml(names)); return; }
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end("not found"); return; }
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ url: `http://127.0.0.1:${srv.address().port}/`, close: () => new Promise((r) => srv.close(r)) }));
  });
}
async function runTest(names, shots) {
  let chromium;
  try { ({ chromium } = createRequire(import.meta.url)("playwright")); } catch (e) { console.log("Playwright is not installed here, so the browser test cannot run. --check and --harness need nothing."); return 1; }
  if (shots) fs.mkdirSync(shots, { recursive: true });
  const site = await serve(names), page = site.url + "docs/skin-school/figures/motion/_harness.html";
  const browser = await chromium.launch();
  let failed = 0, passed = 0;
  const ok = (cond, what, detail = "") => { if (cond) passed++; else { failed++; console.log(`  FAIL  ${what}${detail ? ": " + detail : ""}`); } };
  const open = async (w, h, extra = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, ...extra });
    const p = await ctx.newPage(), errs = [];
    p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    p.on("pageerror", (e) => errs.push(String(e)));
    await p.goto(page);
    if (extra.javaScriptEnabled !== false) await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(250);
    return { ctx, p, errs };
  };
  const sel = (n) => `.sk-motion[data-motion="${n}"]`;
  const shot = (p, n, tag) => (shots ? p.locator(sel(n)).screenshot({ path: path.join(shots, `${n}-${tag}.png`) }) : null);
  try {
    for (const [w, h] of SIZES) {
      console.log(`${w} x ${h}`);
      // ── with the script, motion allowed
      let { ctx, p, errs } = await open(w, h);
      for (const n of names) {
        const meta = readMotionSvg(fs.readFileSync(path.join(MOTION_DIR, `${n}.svg`), "utf8")).data, N = meta.stages.length;
        const at = `${n} at ${w}`;
        ok(await p.locator(`${sel(n)}.sk-motion--live`).count() === 1, `${at}: the script upgraded the figure`);
        // by itself: waits on the first frame, plays once when half in view, rests on the poster, does not start again
        if (meta.drive === "scrub" && meta.autoplay !== false) {
          const before = await p.evaluate((s) => document.querySelector(s).__skMotion.t(), sel(n));
          ok(before === 0, `${at}: waits on the first frame before it is seen`, `t ${before}`);
          await p.evaluate((s) => document.querySelector(s + " .sk-motion-stage").scrollIntoView({ block: "center" }), sel(n));
          await p.waitForTimeout(500 + meta.seconds * 500);
          const mid = await p.evaluate((s) => { const c = document.querySelector(s).__skMotion; return [c.t(), c.playing()]; }, sel(n));
          ok(mid[1] && mid[0] > 0.2 && mid[0] < 0.8, `${at}: is playing by itself half way through its ${meta.seconds} seconds`, `t ${mid[0]}, playing ${mid[1]}`);
          await p.waitForTimeout(meta.seconds * 500 + 2200);
          const end = await p.evaluate((s) => { const c = document.querySelector(s).__skMotion; return [c.t(), c.playing()]; }, sel(n));
          ok(!end[1] && Math.abs(end[0] - meta.poster) < 0.002, `${at}: came to rest on the poster`, `t ${end[0]}, playing ${end[1]}`);
          await p.evaluate(() => { window.scrollTo(0, 0); }); await p.waitForTimeout(300);
          await p.evaluate((s) => document.querySelector(s + " .sk-motion-stage").scrollIntoView({ block: "center" }), sel(n)); await p.waitForTimeout(1400);
          const again = await p.evaluate((s) => { const c = document.querySelector(s).__skMotion; return [c.t(), c.playing()]; }, sel(n));
          ok(!again[1] && Math.abs(again[0] - meta.poster) < 0.002, `${at}: does not play a second time when it comes back into view`, `t ${again[0]}`);
          const live = await p.locator(`${sel(n)} .sk-motion-say`).getAttribute("aria-live");
          ok(live === "off", `${at}: playing by itself announced nothing`, `aria-live ${live}`);
        }
        await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: "start" }), sel(n));
        // the five frames, the lettering, the controls
        for (const t of FRAMES) {
          await p.evaluate(([s, t]) => document.querySelector(s).__skMotion.seek(t), [sel(n), t]); await p.waitForTimeout(80);
          await shot(p, n, `${w}-t${String(t).replace(".", "")}`);
          const words = await p.evaluate((s) => {
            const svg = document.querySelector(s + " svg"), box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal, k = box.width / vb.width, out = [];
            for (const el of svg.querySelectorAll("text")) {
              let o = 1; for (let e = el; e && e !== svg.parentNode; e = e.parentNode) o *= parseFloat(getComputedStyle(e).opacity);
              const r = el.getBoundingClientRect();
              out.push({ x: el.textContent.trim(), px: parseFloat(getComputedStyle(el).fontSize) * k, o, l: r.left - box.left, t: r.top - box.top, r: r.right - box.left, b: r.bottom - box.top, W: box.width, H: box.height });
            }
            return out;
          }, sel(n));
          const seen = words.filter((x) => x.o > 0.5);
          for (const x of seen) {
            ok(x.px >= 10.95, `${at}, t ${t}: "${x.x}" is ${x.px.toFixed(1)} px, under 11`);
            ok(x.l >= -0.5 && x.t >= -0.5 && x.r <= x.W + 0.5 && x.b <= x.H + 0.5, `${at}, t ${t}: "${x.x}" runs outside the drawing`);
          }
          for (let i = 0; i < seen.length; i++) for (let j = i + 1; j < seen.length; j++) {
            const a = seen[i], b = seen[j];
            ok(!(a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1), `${at}, t ${t}: "${a.x}" and "${b.x}" overlap`);
          }
        }
        // nothing jumps: step through 200 frames and compare each moving part with the frame before
        if (w === 1440) {
          const jumps = await p.evaluate((s) => {
            const f = document.querySelector(s), svg = f.querySelector("svg"), W = svg.getBoundingClientRect().width, parts = [...svg.querySelectorAll(".skm-a")], out = [];
            const read = () => parts.map((e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height, +cs.opacity]; });
            f.__skMotion.seek(0); let prev = read();
            for (let i = 1; i <= 200; i++) {
              f.__skMotion.seek(i / 200); const now = read();
              now.forEach((v, k) => { const q = prev[k], move = Math.max(Math.abs(v[0] - q[0]), Math.abs(v[1] - q[1]), Math.abs(v[2] - q[2]) / 2, Math.abs(v[3] - q[3]) / 2) / W;
                if ((move > 0.04 && (v[4] > 0.05 || q[4] > 0.05)) || Math.abs(v[4] - q[4]) > 0.5) out.push(`${parts[k].getAttribute("class")} between t ${(i - 1) / 200} and ${i / 200}`); });
              prev = now;
            }
            return out;
          }, sel(n));
          ok(jumps.length === 0, `${n}: no part jumps between one frame and the next`, jumps.slice(0, 4).join("; "));
        }
        const ctl = await p.evaluate((s) => [...document.querySelectorAll(s + " .sk-motion-ui button, " + s + " .sk-motion-ui input")].map((e) => { const r = e.getBoundingClientRect(); return { k: e.className, w: r.width, h: r.height, name: e.getAttribute("aria-label") || e.textContent.trim() }; }), sel(n));
        ok(ctl.length === N + 2, `${at}: a play button, a slider and ${N} stage buttons`, `${ctl.length} controls`);
        for (const c of ctl) ok(c.h >= 43.5 && c.w >= 43.5 && c.name, `${at}: control "${c.name}" is ${c.w.toFixed(0)} x ${c.h.toFixed(0)} px; 44 is the least`);
        // stage buttons: glide there, mark the stage, show its sentence
        for (let i = 0; i < N; i++) {
          await p.locator(`${sel(n)} .sk-motion-go`).nth(i).click(); await p.waitForTimeout(1700);
          const s = await p.evaluate((s) => { const f = document.querySelector(s); return { t: f.__skMotion.t(), cur: [...f.querySelectorAll(".sk-motion-go")].findIndex((b) => b.getAttribute("aria-current")), say: f.querySelector(".sk-motion-say").textContent, live: f.querySelector(".sk-motion-say").getAttribute("aria-live"), vt: f.querySelector(".sk-motion-scrub").getAttribute("aria-valuetext") }; }, sel(n));
          ok(Math.abs(s.t - meta.stages[i].t) < 0.002 && s.cur === i && s.say.length > 10 && s.live === "polite" && new RegExp(`^Stage ${i + 1} of ${N}: `).test(s.vt), `${at}: stage button ${i + 1}`, JSON.stringify(s));
        }
        // keyboard only: Tab reaches play, then the slider, then each stage; arrows, Home, End, Page keys move the slider; Space plays
        await p.evaluate((s) => { const f = document.querySelector(s); f.__skMotion.seek(0); f.querySelector(".sk-motion-play").focus(); }, sel(n));
        const order = ["sk-motion-play"];
        for (let i = 0; i < N + 1; i++) { await p.keyboard.press("Tab"); order.push(await p.evaluate(() => document.activeElement.className)); }
        ok(order.join(" ") === ["sk-motion-play", "sk-motion-scrub", ...Array(N).fill("sk-motion-go")].join(" "), `${at}: Tab order is play, slider, stages`, order.join(" "));
        const ring = await p.evaluate(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle + " " + cs.outlineWidth; });
        ok(/solid 2px/.test(ring), `${at}: a focus ring shows on a control reached by keyboard`, ring);
        await p.locator(`${sel(n)} .sk-motion-scrub`).focus();
        const key = async (k, times = 1) => { for (let i = 0; i < times; i++) await p.keyboard.press(k); await p.waitForTimeout(60); return p.evaluate((s) => document.querySelector(s).__skMotion.t(), sel(n)); };
        ok(Math.abs(await key("ArrowRight", 5) - 0.1) < 0.001, `${at}: five presses of Right Arrow move the slider a tenth of the way`);
        ok(Math.abs(await key("ArrowLeft", 2) - 0.06) < 0.001, `${at}: Left Arrow moves it back`);
        ok(await key("End") === 1, `${at}: End goes to the last frame`);
        ok(await key("Home") === 0, `${at}: Home goes to the first frame`);
        ok(Math.abs(await key("PageUp") - meta.stages[1].t) < 0.001, `${at}: Page Up goes to the next stage`);
        ok(Math.abs(await key("PageDown") - meta.stages[0].t) < 0.001, `${at}: Page Down goes to the stage before`);
        await p.locator(`${sel(n)} .sk-motion-play`).focus(); await p.keyboard.press("Space"); await p.waitForTimeout(700);
        const pl = await p.evaluate((s) => { const f = document.querySelector(s); return [f.__skMotion.playing(), f.__skMotion.t(), f.querySelector(".sk-motion-play").textContent]; }, sel(n));
        ok(pl[0] && pl[1] > 0.02 && pl[2] === "Pause", `${at}: Space on the play button plays, and the button reads Pause`, JSON.stringify(pl));
        await p.keyboard.press("Enter"); await p.waitForTimeout(150);
        const pa = await p.evaluate((s) => { const f = document.querySelector(s); return [f.__skMotion.playing(), f.__skMotion.t()]; }, sel(n));
        await p.waitForTimeout(300);
        ok(!pa[0] && pa[1] === await p.evaluate((s) => document.querySelector(s).__skMotion.t(), sel(n)), `${at}: Enter pauses it and it stays where it stopped`);
        // dragging on the drawing does nothing
        const box = await p.locator(`${sel(n)} .sk-motion-stage`).boundingBox(), t0 = await p.evaluate((s) => document.querySelector(s).__skMotion.t(), sel(n));
        await p.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5); await p.mouse.down(); await p.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.5, { steps: 6 }); await p.mouse.up();
        ok(t0 === await p.evaluate((s) => document.querySelector(s).__skMotion.t(), sel(n)), `${at}: dragging across the drawing moves nothing`);
        // dragging the slider does
        const sb = await p.locator(`${sel(n)} .sk-motion-scrub`).boundingBox();
        await p.mouse.move(sb.x + sb.width * 0.5, sb.y + sb.height / 2); await p.mouse.down(); await p.mouse.move(sb.x + sb.width * 0.9, sb.y + sb.height / 2, { steps: 5 }); await p.mouse.up();
        const dragged = await p.evaluate((s) => document.querySelector(s).__skMotion.t(), sel(n));
        ok(dragged > 0.8 && dragged < 1, `${at}: dragging the slider moves the drawing`, `t ${dragged}`);
      }
      ok(await p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `${w}: no sideways scroll`);
      ok(errs.length === 0, `${w}: no console errors`, errs.slice(0, 2).join(" | "));
      await ctx.close();

      // ── "reduce motion" set
      ({ ctx, p, errs } = await open(w, h, { reducedMotion: "reduce" }));
      for (const n of names) {
        const meta = readMotionSvg(fs.readFileSync(path.join(MOTION_DIR, `${n}.svg`), "utf8")).data, at = `${n} at ${w}, reduced motion`;
        await p.evaluate((s) => document.querySelector(s + " .sk-motion-stage").scrollIntoView({ block: "center" }), sel(n)); await p.waitForTimeout(1500);
        const r = await p.evaluate((s) => { const f = document.querySelector(s); return [f.__skMotion.t(), f.__skMotion.playing(), getComputedStyle(f).getPropertyValue("--t").trim()]; }, sel(n));
        ok(!r[1] && Math.abs(r[0] - meta.poster) < 0.002 && r[2] === "", `${at}: stays on the poster, nothing plays`, JSON.stringify(r));
        await shot(p, n, `${w}-reduced`);
        await p.locator(`${sel(n)} .sk-motion-go`).first().click(); await p.waitForTimeout(60);
        const j = await p.evaluate((s) => { const f = document.querySelector(s); return [f.__skMotion.t(), getComputedStyle(f).getPropertyValue("--t").trim()]; }, sel(n));
        ok(Math.abs(j[0] - meta.stages[0].t) < 0.002 && Math.abs(parseFloat(j[1]) - meta.stages[0].t) < 0.002, `${at}: a stage button jumps there at once`, JSON.stringify(j));
        await p.locator(`${sel(n)} .sk-motion-scrub`).focus(); await p.keyboard.press("End"); await p.waitForTimeout(60);
        ok(await p.evaluate((s) => document.querySelector(s).__skMotion.t(), sel(n)) === 1, `${at}: the slider still works`);
      }
      ok(errs.length === 0, `${w}, reduced motion: no console errors`, errs.slice(0, 2).join(" | "));
      await ctx.close();

      // ── no script: the poster, the stages in words, the caption
      ({ ctx, p, errs } = await open(w, h, { javaScriptEnabled: false }));
      for (const n of names) {
        const meta = readMotionSvg(fs.readFileSync(path.join(MOTION_DIR, `${n}.svg`), "utf8")).data, at = `${n} at ${w}, no script`;
        ok(await p.locator(`${sel(n)} .sk-motion-ui`).count() === 0 && await p.locator(`${sel(n)} .sk-motion-steps > li`).count() === meta.stages.length, `${at}: no controls, and every stage in the list`);
        ok(await p.locator(`${sel(n)} .sk-motion-steps`).isVisible() && await p.locator(`${sel(n)} figcaption`).isVisible() && await p.locator(`${sel(n)} svg`).isVisible(), `${at}: the drawing, the list and the caption all show`);
        await shot(p, n, `${w}-noscript`);
      }
      ok(await p.locator("html").evaluate((e) => e.scrollWidth <= e.clientWidth).catch(() => true), `${w}, no script: no sideways scroll`);
      await ctx.close();
    }
    // ── the file by itself: well-formed, and on its poster with nothing to set --t
    { const ctx = await browser.newContext({ viewport: { width: 720, height: 800 } }), p = await ctx.newPage();
      for (const n of names) {
        const meta = readMotionSvg(fs.readFileSync(path.join(MOTION_DIR, `${n}.svg`), "utf8")).data;
        await p.goto(site.url + `docs/skin-school/figures/motion/${n}.svg`); await p.waitForTimeout(200);
        const r = await p.evaluate(() => { const e = document.querySelector(".skm-a"); return [document.documentElement.localName, !!document.querySelector("parsererror"), e ? getComputedStyle(e).animationDelay : "", e ? getComputedStyle(e).animationPlayState : ""]; });
        ok(r[0] === "svg" && !r[1], `${n}.svg opened by itself: well-formed`, JSON.stringify(r));
        ok(!r[2] || (Math.abs(parseFloat(r[2]) + meta.poster) < 1e-6 && /^paused/.test(r[3])), `${n}.svg opened by itself: paused on its poster`, JSON.stringify(r));
        if (shots) await p.screenshot({ path: path.join(shots, `${n}-alone.png`) });
      }
      await ctx.close(); }
    // ── print: the poster whatever the student left on screen, the list, no controls
    const { ctx, p } = await open(1440, 900);
    for (const n of names) {
      await p.evaluate((s) => document.querySelector(s).__skMotion.seek(0.3), sel(n));
      await p.emulateMedia({ media: "print" }); await p.waitForTimeout(150);
      const r = await p.evaluate((s) => { const f = document.querySelector(s); return [getComputedStyle(f).getPropertyValue("--t").trim(), getComputedStyle(f.querySelector(".sk-motion-ui")).display, getComputedStyle(f.querySelector(".sk-motion-steps")).display]; }, sel(n));
      ok(r[0] === "" && r[1] === "none" && r[2] !== "none", `${n}, print: the poster, the list, no controls`, JSON.stringify(r));
      await shot(p, n, "print");
      await p.emulateMedia({ media: "screen" });
    }
    if (shots) { await p.emulateMedia({ media: "print" }); await p.pdf({ path: path.join(shots, "_harness.pdf"), format: "Letter", printBackground: false }); }
    await ctx.close();
  } finally {
    await browser.close(); await site.close();
  }
  console.log(`${passed} checks passed, ${failed} failed${shots ? `. Screenshots and the PDF are in ${shots}: look at them` : ". Add --shots <dir> to keep screenshots to look at"}.`);
  return failed;
}

/* ── the commands ── */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2), at = args.indexOf("--shots"), shots = at >= 0 && args[at + 1] ? path.resolve(args[at + 1]) : null;
  const named = args.filter((a, i) => !a.startsWith("--") && !(at >= 0 && i === at + 1)), names = named.length ? named : motionNames();
  const missing = names.filter((n) => !fs.existsSync(path.join(MOTION_DIR, `${n}.svg`)));
  if (missing.length) { console.log(`no such figure: ${missing.join(", ")}`); process.exitCode = 1; }
  else if (args.includes("--check")) process.exitCode = runCheck(names) ? 1 : 0;
  else if (args.includes("--harness")) console.log(`wrote ${path.relative(ROOT, writeHarness())} (${motionNames().length} figure${motionNames().length === 1 ? "" : "s"})`);
  else if (args.includes("--test")) { const bad = runCheck(names); process.exitCode = (await runTest(names, shots)) || bad ? 1 : 0; }
  else console.log("usage: node scripts/skin-school-motion.mjs --check | --harness | --test [name ...] [--shots <dir>]");
}
