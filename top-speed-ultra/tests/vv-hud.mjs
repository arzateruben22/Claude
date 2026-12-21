// The on-foot HUD at Vega & Vinnie's as a player sees it on a phone (owner, 2026-12-08: "Provide me the hud menu as a
// character when I'm at Vega and vinnies and tell me what icon means"). Shoots, on an iPhone-sized page:
//   1 arriving in the lot (your car behind you), 2 inside by the door on a Saturday night (the chat bubbles over the
//   heads of the people near you), 3 a guest's sheet (tap a person or their bubble), 4 their profile, 5 your needs and
//   mood, 5b Tonight's sheet, 6 the pause sheet, 7 People here; sideways: 2 and 3 again.
// (owner, 2026-12-08: the seamless HUD; owner-refs/images/vv-hud-2026-12-08/hud-reference-seamless.png)
// Writes tests/out/vv-hud/<n>-<name>.png and hud.json: every HUD button's label and box, and each menu's items.
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts && node tests/vv-hud.mjs
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// --third: every shot in third person (your character on screen; the owner, 2026-12-08 ~1:15 PM: "as the character")
const THIRD = process.argv.includes('--third');
const PAGE = path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html'), OUT = path.join(ROOT, 'tests', 'out', THIRD ? 'vv-hud-3rd' : 'vv-hud');
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const H = (page, js) => page.evaluate(js);
const frames = async (page, n = 3) => { const f0 = await H(page, 'window.__onfoot.frames'); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 2400000, polling: 300 }); };
const out = { shots: [], hud: null, menus: {} };
const labels = (page) => H(page, `[...document.querySelectorAll('#hud button, #hud [role=button], #hud .panel, #radial button')].filter((e) => { const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; }).map((e) => { const b = e.getBoundingClientRect(); return { id: e.id || e.dataset.key || e.className, label: e.getAttribute('aria-label'), text: e.textContent.trim().replace(/\\s+/g, ' ').slice(0, 80), box: [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)] }; })`);

for (const [tag, vw, vh] of [['portrait', 393, 852], ['landscape', 852, 393]]) {
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(2400000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(PAGE).href + '?quality=high&day=Sat&hour=21&hint=1');
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 2400000, polling: 500 });
  await frames(page, 4);
  // a pose puts the camera back in first person: tap the view button until it offers the next mode (third person on)
  const third = async () => { for (let k = 0; THIRD && k < 3 && /Tap for third|Switch to third/i.test(await page.getAttribute('#viewBtn', 'aria-label') ?? ''); k++) { await page.click('#viewBtn'); await frames(page, 8); } };
  await third();
  const shot = async (n, name, note) => { const f = `${tag}-${n}-${name}.png`; await page.screenshot({ path: path.join(OUT, f) }); out.shots.push({ file: f, note, hud: await labels(page) }); console.log(f); };
  if (tag === 'portrait') await shot(1, 'arrive-lot', 'arriving in the lot, Saturday 9 PM');
  await H(page, "window.__onfoot.pose('door')"); await frames(page, 6); await third();
  await H(page, 'window.__onfoot.hint(false)'); await frames(page, 4);
  out.talk = { ...(out.talk ?? {}), [tag]: await H(page, 'window.__onfoot.talkHeads()') };
  await shot(2, 'inside-door', `inside by the front door, Saturday 9 PM: ${out.talk[tag].shown.length} chat bubbles over heads`);
  if (tag === 'landscape') {
    const t = out.talk[tag].shown[0];
    if (t) { await page.click('#talk button.on'); await frames(page, 2); await shot(3, 'person-menu', `a tap on the chat bubble over ${t.label.replace('Talk to ', '')}`); await H(page, 'window.__onfoot.closeRadial()'); }
  }
  if (tag === 'portrait') {
    // a guest near you, their menu (what a tap on a person opens)
    const list = (await H(page, 'window.__onfoot.people()')).list ?? [];
    const me = await H(page, 'window.__onfoot.pos()');
    const near = list.filter((p) => p.mode === 'live' && p.kind === 'guest' && p.draw !== 'hidden').map((p) => ({ ...p, d: Math.hypot(p.u - me.u, p.v - me.v) })).sort((a, b) => a.d - b.d);
    const who = near[0] ?? list.find((p) => p.mode === 'live' && p.kind === 'guest');
    if (who) {
      // a tap on the chat bubble over the nearest person's head (as a player would), else the hook
      const bubble = out.talk?.portrait?.shown?.[0];
      let m = null;
      if (bubble) { await page.tap('#talk button.on'); await frames(page, 2); m = { items: await H(page, "[...document.querySelectorAll('#radial .prow')].map((b) => b.textContent)") }; who.name = bubble.label.replace('Talk to ', ''); }
      else { m = await H(page, `window.__onfoot.personMenu(${who.id})`); await frames(page, 2); }
      out.menus.person = { who: who.name, items: m?.items };
      await shot(3, 'person-menu', `a tap on ${who.name}: what you can do with them`);
      // "i": their card (friendship and what you know)
      if (await page.$('#radial .info')) { await page.click('#radial .info'); await frames(page, 2); await shot(4, 'person-card', `${who.name}'s card`); await H(page, "document.querySelector('.sheet.on [data-close], .sheet[open] [data-close]')?.click()"); }
      await H(page, 'window.__onfoot.closeRadial()');
    }
    await H(page, 'window.__onfoot.openNeeds()'); await frames(page, 2); await shot(5, 'needs', 'your needs and mood (on Tab; the Mood pill came off the screen 2026-12-16)');
    await H(page, "document.querySelectorAll('[data-close]').forEach((b) => { if (b.offsetParent) b.click(); })"); await frames(page, 1);
    await page.click('#tonight'); await frames(page, 2); await shot('5b', 'tonight', 'Tonight: the hours, the crowd, the screens, People here, tonight\'s three');
    await H(page, "document.querySelectorAll('[data-close]').forEach((b) => { if (b.offsetParent) b.click(); })"); await frames(page, 1);
    await page.click('#menu'); await frames(page, 2); await shot(6, 'pause', 'the pause sheet (the || button)');
    if (await page.$('#peopleBtn')) { await page.click('#peopleBtn'); await frames(page, 2); await shot(7, 'people-here', 'People here (from the pause sheet)'); }
  }
  out.errors = [...(out.errors ?? []), ...errors];
  await ctx.close();
}
writeFileSync(path.join(OUT, 'hud.json'), JSON.stringify(out, null, 1));
await browser.close();
console.log(out.errors?.length ? 'errors: ' + out.errors.join(' | ') : 'no page errors');
