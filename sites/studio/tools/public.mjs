/* Run by build.sh --public: node public.mjs <dist>
   For a copy that anybody with the address can open. A site with `stands` is off on the private link and on here, in the place of a real shop's.
   Takes every site that is off, waits for its owner's OK
   (status "preview") or is shown on request out of work.js, so that not even its name goes along. fill.mjs then drops the folders. */
import fs from "node:fs";
import path from "node:path";
const file = path.join(path.resolve(process.argv[2]), "work.js");
let text = fs.readFileSync(file, "utf8");
globalThis.window = globalThis;
(0, eval)(text);
const gone = globalThis.STUDIO.styles.filter((s) => (s.off && !s.stands) || !["client", "sample"].includes(s.status)).map((s) => s.id);
for (const id of gone) {
  const from = text.indexOf(`    { id: "${id}", style:`), end = /\] \},?(?=\n)/g;
  end.lastIndex = from;
  const hit = from >= 0 && end.exec(text);
  if (!hit) { console.error("public.mjs: can not find the entry of " + id); process.exit(1); }
  text = text.slice(0, from) + text.slice(end.lastIndex).replace(/^\n+/, "");
}
text = text.replaceAll(" off: true, stands: true,", "");
text = text.replace(/\n\s*moved: \{[^}]*\},/, "\n  moved: {},").replace(/\/\*[\s\S]*?\*\//g, "");
fs.writeFileSync(file, text);
delete globalThis.STUDIO;
(0, eval)(text);
const left = globalThis.STUDIO.styles;
if (left.some((s) => gone.includes(s.id)) || left.some((s) => s.off)) { console.error("public.mjs: a site is still listed"); process.exit(1); }
