// Words a player can read (2026-12-27): no screen talks like a note from the builders ("isn't built yet", "this build", "backend",
// "TODO", the owner's accounts, how a thing is made in code), and the Founders' Road card tells whoever has the car so and asks for
// no more miles. The first part reads every sentence in the source; the second opens the game. About a minute.
//   node tests/plain-words.mjs [game.html]
import ts from 'typescript';
import { chromium } from 'playwright';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let bad = 0; const check = async (name, fn) => { try { console.log(`ok   ${name}: ${await fn()}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${String(e?.message ?? e).slice(0, 1500)}`); } };
const BUILDER = /\b(isn't|aren't|not|never) built\b|\bthis (store )?build\b|\bbackend\b|\bhosted\b|\bTODO\b|\bthe owner('s)?\b|\bin code\b|\bprocedural\b|\bWebGL est|\bMSAA\b|\bambient occlusion\b|\bstorefront\b|\bsandbox (purchase|device)|\bS\d[a-z]\)|\bdrive's HUD\b|\bcel-shaded\b|\bAdMob\b/i;
// (not a player's screen: the owner's own switches, the device report, the cast's notes, the map tools and texts the server or a
// test wallet gives only to a tester)
const SKIP = [/^src\/ui\/(DeviceTest|PerfOverlay|feedback)\.tsx?$/, /^src\/game\/(DriveSoak|fullModel)\.ts$/, /^src\/onfoot\/(cast|test-[a-z]+|vite\.[a-z.]*config)\.ts$/, /^src\/onfoot\/vite/];
// a sentence that may say it: [file, a part of the sentence, why]
const MAY = [
  ['src/ui/Settings.tsx', 'test build', 'the owner\'s Testing page'], ['src/ui/CastPicker.tsx', 'Test build only', 'the labelled TEST switch'], ['src/ui/garage/CarCards.tsx', 'Test build only', 'the labelled TEST switch'],
  ['src/ultra/cloud.ts', 'cloud sandbox', 'a tester\'s wallet'], ['src/store/iap.ts', 'sandbox', 'a tester\'s App Store account'],
  ['src/onfoot/lot57/look.ts', 'ambient occlusion (GTAO)', 'a drawing step\'s own name, never shown'],
];
const files = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) && !/\.d\.ts$/.test(e.name) ? [`${d}/${e.name}`] : []));
export function sentences(file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS), out = [];
  const visit = (n) => {
    const t = ts.isJsxText(n) || ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? n.text : ts.isTemplateExpression(n) ? n.head.text + n.templateSpans.map((s) => ' … ' + s.literal.text).join('') : '';
    // (a shader, a style or a path is no sentence; what goes to the console or is only thrown at the builders neither)
    if (/[a-z’'] [a-z]/i.test(t) && (t.match(/[A-Za-z’']{2,}/g) ?? []).length >= 3 && !/void main|gl_|#include|\bvec[234]\b|\{[a-z-]+:/.test(t)) {
      let dev = false; for (let q = n.parent, i = 0; q && i < 6; q = q.parent, i++) if (ts.isImportDeclaration(q) || (ts.isCallExpression(q) && /^console\b/.test(q.expression.getText()))) dev = true;
      if (!dev) out.push([sf.getLineAndCharacterOfPosition(n.getStart()).line + 1, t.replace(/\s+/g, ' ').trim()]);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf); return out;
}
await check('no sentence in the game talks like a note from the builders', () => {
  let n = 0; const hits = [];
  for (const f of files('src')) if (!SKIP.some((r) => r.test(f))) for (const [line, t] of sentences(f, readFileSync(f, 'utf8'))) { n++; if (BUILDER.test(t) && !MAY.some(([g, part]) => g === f && t.includes(part))) hits.push(`${f}:${line} "${t.slice(0, 140)}"`); }
  if (n < 1500) throw Error(`only ${n} sentences read`);
  if (hits.length) throw Error(`${hits.length}: ${hits.join(' | ')}`);
  return `${n} sentences read`;
});

const at = process.argv[2] ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html', args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const card = async (owner, earned, bought = false) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript((owner) => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', owner })); }, owner);
  const p = await ctx.newPage(); p.setDefaultTimeout(60000);
  await p.goto(pathToFileURL(path.resolve(at)).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('[data-pg="hypercar"]'), null, { timeout: 300000, polling: 200 });
  if (earned) await p.evaluate(() => { const g = window.__game.progress; g.s.miles = 400; g.s.hyper.chase = 240; g.s.hyper.earnedAt = Date.now(); });
  if (bought) await p.evaluate(() => { Object.defineProperty(window.__game, 'hypercarFrom', { configurable: true, get: () => 'bought' }); });
  await p.waitForTimeout(1500);
  const r = await p.evaluate(() => { const e = document.querySelector('[data-pg="hypercar"]'); return { text: e.innerText.replace(/\s+/g, ' '), chip: e.querySelector('.pg-chip')?.textContent ?? '', meters: e.querySelectorAll('.pg-meter').length, rings: [...document.querySelectorAll('.mp-slot .nx-rings')].filter((x) => x.getClientRects().length).length, label: e.getAttribute('aria-label') }; });
  await ctx.close(); return r;
};
await check('Founders\' Road: whoever has the OC Hypercar is told so, with no meters and no miles; everyone else still sees both goals', async () => {
  const said = [];
  for (const [name, owner, earned, chip, words, bought] of [['Founder Edition', true, false, 'Yours', /The Founder Edition is in your garage/], ['bought', false, false, 'Yours', /in your garage, yours for good/, true], ['earned', false, true, 'Unlocked', /yours for good/]]) {
    const r = await card(owner, earned, bought); if (r.chip !== chip || !words.test(r.text) || r.meters || r.rings || /\bmi\b|miles|Heat 5/i.test(r.text)) throw Error(`${name}: ${JSON.stringify(r)}`); said.push(`${name}: "${r.text}"`);
  }
  const r = await card(false, false); if (r.chip || r.meters !== 2 || !/400/.test(r.text)) throw Error(`nobody's yet: ${JSON.stringify(r)}`);
  return `${said.join('; ')}; not yours: "${r.text}"`;
});
await browser.close();
console.log(bad ? `${bad} of 2 checks failed` : 'all 2 checks passed'); process.exit(bad ? 1 : 0);
