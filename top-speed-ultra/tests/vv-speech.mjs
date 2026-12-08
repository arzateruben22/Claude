// The speech bubbles at Vega & Vinnie's (owner, 2026-12-08: "make it where any text said pops up for everyone to see"):
// mid-conversation on a phone, your line over your head and the guest's reply over theirs. Shoots portrait 393 x 852 in
// third and first person, and landscape 852 x 393 in third, each just after a Talk (the bubbles' clocks held while the
// slow test browser takes the shot), into tests/out/vv-speech/, with speech.json (each shot's bubbles, from
// window.__onfoot.speech()).
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts && node tests/vv-speech.mjs
import { chromium } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html'), OUT = path.join(ROOT, 'tests', 'out', 'vv-speech');
mkdirSync(OUT, { recursive: true });
const EXE = ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p));
const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const H = (page, js) => page.evaluate(js);
const frames = async (page, n = 3) => { const f0 = await H(page, 'window.__onfoot.frames'); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 2400000, polling: 300 }); };
const out = [];
for (const [tag, vw, vh, views] of [['portrait', 393, 852, ['third', 'first']], ['landscape', 852, 393, ['third']]]) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(2400000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(PAGE).href + '?quality=high&day=Sat&hour=21&hint=0');
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 2400000, polling: 500 });
  for (const v of views) {
    await H(page, "window.__onfoot.pose('door')"); await H(page, `window.__onfoot.view(${JSON.stringify(v)})`); await frames(page, 6);
    const t = await H(page, 'window.__onfoot.talkHeads()');
    const id = t.shown[0]?.id;
    if (id === undefined) { console.log(`${tag} ${v}: nobody to talk to`); continue; }
    await H(page, 'window.__onfoot.speechHold(true)');
    const r = await H(page, `window.__onfoot.interact(${id}, 'talk', { outcome: 'accept' })`);
    // in third person the Talk leaves you facing them with the camera at your back, their head behind yours: turn 22 (portrait) or 40
    // degrees off them so both heads (and both bubbles) are in view
    if (v === 'third') { const p = await H(page, 'window.__onfoot.pos()'); await H(page, `window.__onfoot.look(${(p.yaw * 180) / Math.PI + (vw < vh ? 22 : 40)}, -6)`); }
    await frames(page, 8);
    const sp = await H(page, 'window.__onfoot.speech()');
    const f = `${tag}-${v}-talk.png`;
    await page.screenshot({ path: path.join(OUT, f) });
    out.push({ file: f, view: v, size: [vw, vh], caption: r.caption, speech: sp, errors: errors.slice() });
    console.log(f, sp.shown.map((b) => `${b.name}: "${b.text}" @${b.x},${b.y} ${b.w}x${b.h}${b.below ? ' (below)' : ''}`).join(' | '));
    // the exchange ends and the bubbles run out before the next view
    await H(page, 'window.__onfoot.speechHold(false)');
    await H(page, 'window.__onfoot.reply(0)').catch(() => null); await H(page, 'window.__onfoot.reply(0)').catch(() => null); await H(page, 'window.__onfoot.reply(0)').catch(() => null);
    await page.waitForTimeout(5500); await frames(page, 2);
  }
  await ctx.close();
}
writeFileSync(path.join(OUT, 'speech.json'), JSON.stringify(out, null, 1));
await browser.close();
