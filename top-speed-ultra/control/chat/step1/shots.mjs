// Proximity chat step 1: proof screenshots. Two tabs of the same build side by side in one browser (the test link is a
// BroadcastChannel between them): tab A sees tab B's car ahead with its name tag and a speech bubble; tab B has the
// Nearby list open. Desktop 1440 x 900 and phone 390 x 844, Retro Low (a new player's default), owner mode and
// "Proximity chat (test)" on.
//
//   node control/chat/step1/shots.mjs [path/to/top-speed-ultra.html]     (from top-speed-ultra/; default dist/)
// Writes desktop-1440x900.png and phone-390x844.png (each the two tabs side by side) next to this script.

import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
import { writeFileSync } from 'node:fs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const require = createRequire(ROOT + '/');
const { chromium } = require('playwright');
const GAME = path.resolve(process.argv[2] ?? path.join(ROOT, 'dist/top-speed-ultra.html'));
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const SAVE = { v: 7, owner: true, chat: true, time: 'day', weather: 'clear' };

async function pair(name, opts) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('tsu.settings', JSON.stringify(s)); } }, SAVE);
  const tab = async () => {
    const p = await ctx.newPage(); p.setDefaultTimeout(300000);
    p.on('pageerror', (e) => console.log(name, 'page error:', String(e)));
    await p.goto(pathToFileURL(GAME).href);
    await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
    await p.getByRole('button', { name: 'Start run', exact: true }).click();
    await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar') && !!window.__tsuChat?.state, null, { timeout: 300000, polling: 500 });
    return p;
  };
  const A = await tab(), B = await tab();
  // A in lane 1 at its start; B 26 m ahead in the next lane to the left, both stopped
  const s0 = await A.evaluate(() => window.__game.phys.s);
  const put = (p, ds, lane) => p.evaluate(([s, lane]) => { const g = window.__game, m = g.path; g.placeCar(m, s, Math.min(lane, m.lanes - 1), 0); }, [s0 + ds, lane]);
  await put(A, 0, 1); await put(B, 26, 0);
  await A.evaluate(() => window.__tsuChat.setHandle('Mateo27'));
  await B.evaluate(() => window.__tsuChat.setHandle('Jas42'));
  const idB = await B.evaluate(() => window.__tsuChat.state().id);
  await A.waitForFunction((id) => window.__tsuChat.state().near.some((n) => n.id === id), idB, { polling: 250 });
  // B types the way a player does (T, the line, Enter); A answers
  await B.keyboard.press('KeyT');
  await B.waitForFunction(() => !!document.activeElement?.closest?.('.pc-box'));
  await B.keyboard.type('Meet at the Jamboree exit?');
  await B.keyboard.press('Enter');
  await A.waitForFunction(() => window.__tsuChat.state().log.some((l) => !l.mine), null, { polling: 250 });
  await A.waitForTimeout(800);
  await A.evaluate(() => window.__tsuChat.send('On your left, see you there'));
  await B.waitForFunction(() => window.__tsuChat.state().log.some((l) => !l.mine), null, { polling: 250 });
  await B.locator('.pc-btn.people').click();
  // a few rendered frames for the tags (SwiftShader draws a frame in about half a second here)
  for (const p of [A, B]) { const f0 = await p.evaluate(() => window.__game.frames); await p.waitForFunction((t) => window.__game.frames >= t, f0 + 4); }
  const shots = [await A.screenshot(), await B.screenshot()];
  const st = await A.evaluate(() => { const s = window.__tsuChat.state(); return { near: s.near, drawn: s.drawn, tags: s.tags, bubbles: s.bubbles }; });
  console.log(name, JSON.stringify(st));
  await ctx.close();
  return shots;
}

async function sideBySide(file, [a, b], w, h, label, dpr = 1) {
  const ctx = await browser.newContext({ viewport: { width: w * 2 + 24, height: h + 40 }, deviceScaleFactor: dpr });
  const p = await ctx.newPage();
  const img = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
  await p.setContent(`<body style="margin:0;background:#0b0f16;color:#cfd8e6;font:13px system-ui">
    <div style="display:flex;gap:24px;padding:0">${[a, b].map((x, i) => `<figure style="margin:0"><img src="${img(x)}" style="display:block;width:${w}px;height:${h}px"><figcaption style="padding:6px 4px;height:28px">${i ? 'Tab B: Nearby open' : 'Tab A: B ahead, tag and bubble'} · ${label}</figcaption></figure>`).join('')}</div></body>`);
  await p.waitForTimeout(300);
  writeFileSync(path.join(HERE, file), await p.screenshot());
  await ctx.close();
}

const desk = await pair('desktop', { viewport: { width: 1440, height: 900 } });
await sideBySide('desktop-1440x900.png', desk, 1440, 900, 'desktop 1440 x 900');
const phone = await pair('phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await sideBySide('phone-390x844.png', phone, 390, 844, 'phone 390 x 844', 2);
await browser.close();
console.log('wrote', path.join(HERE, 'desktop-1440x900.png'), path.join(HERE, 'phone-390x844.png'));
