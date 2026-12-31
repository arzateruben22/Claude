// A swipe in the Garage always ends on a car (owner, 2026-12-29: "when sliding between cars, it kind of gets stuck right there").   node tests/garage-swipe.mjs <page>
// The browser's own snap is switched off here, which is what an iPhone does when it drops it: whatever is left has to finish the slide.
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'], b = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const p = await (await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true })).newPage(); p.setDefaultTimeout(60000); let bad = 0, n = 0; const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
const ok = (c, t, d = '') => { n++; if (!c) bad++; console.log(`${c ? 'PASS' : 'FAIL'}  ${t}: ${d}`); };
await p.goto(pathToFileURL(path.resolve(process.argv[2])).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300 });
await p.locator('[data-tab="garage"]:visible').first().click(); await p.waitForSelector('.car-track'); await p.waitForTimeout(1200);
const at = () => p.evaluate(() => { const t = document.querySelector('.car-track'), m = t.scrollLeft + t.clientWidth / 2, c = [...t.children], d = c.map((e) => Math.abs(e.offsetLeft + e.offsetWidth / 2 - m)), i = d.indexOf(Math.min(...d)); return { i, off: Math.round(d[i]), on: c.findIndex((e) => e.classList.contains('centred')), tab: [...document.querySelectorAll('.gx-rail button')].findIndex((e) => e.classList.contains('on')), n: c.length }; });
const good = (r, i) => r.i === i && r.off <= 2 && r.on === i && r.tab === i, N = (await at()).n;
await p.addStyleTag({ content: '#gx#gx#gx .car-track { scroll-snap-type: none !important; }' });
for (let i = 0; i < N - 1; i++) for (const part of [0.42, 0.6]) {
  await p.evaluate(([i, part]) => { const t = document.querySelector('.car-track'), e = t.children[i], f = t.children[i + 1], c = (q) => q.offsetLeft + q.offsetWidth / 2 - t.clientWidth / 2; t.scrollTo({ left: c(e) + (c(f) - c(e)) * part, behavior: 'instant' }); }, [i, part]);
  // (a software renderer builds the next car's stage for a second or two, and the slide waits for it: the time is printed)
  const t0 = Date.now(), to = part < 0.5 ? i : i + 1; let r = await at(); while (!good(r, to) && Date.now() - t0 < 6000) { await p.waitForTimeout(60); r = await at(); }
  ok(good(r, to), `left ${part * 100}% of the way from car ${i + 1} to ${i + 2}`, `${JSON.stringify(r)} after ${Date.now() - t0} ms`); await p.waitForTimeout(700);
}
// a finger that holds the row between two cars is left alone, and lets go onto one
await p.evaluate(() => { const t = document.querySelector('.car-track'), k = t.children[2], c = (q) => q.offsetLeft + q.offsetWidth / 2 - t.clientWidth / 2, T = new Touch({ identifier: 1, target: k, clientX: 200, clientY: 400 }); t.scrollTo({ left: c(k), behavior: 'instant' }); window.__up = () => k.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [T] })); k.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [T], changedTouches: [T] })); t.scrollTo({ left: c(k) + 130, behavior: 'instant' }); });
await p.waitForTimeout(900); let r = await at(); ok(r.off > 100, 'held by a finger it stays under it', JSON.stringify(r)); await p.evaluate(() => window.__up()); await p.waitForTimeout(1300); r = await at(); ok(good(r, r.i), 'let go, it lands on a car', JSON.stringify(r));
await p.locator('.gx-rail button').nth(N - 1).click(); await p.waitForTimeout(1900); r = await at(); ok(good(r, N - 1), 'a tap on the last small car goes there', JSON.stringify(r));
await p.locator('.gx-rail button').nth(1).click(); await p.waitForTimeout(150); await p.evaluate(() => { const t = document.querySelector('.car-track'); t.scrollTo({ left: t.scrollLeft, behavior: 'instant' }); }); await p.waitForTimeout(2300); r = await at(); ok(good(r, 1), 'a tap whose slide is cut off still gets there', JSON.stringify(r));
// (owner, 2026-12-30, on the phone: a card at rest 26 px left of the middle) the row moved after it had come to rest, with no scroll event to say so
{ await p.evaluate(() => { addEventListener('scroll', window.__mute = (e) => e.stopImmediatePropagation(), true); }); await p.locator('.gx-rail button').nth(0).click(); await p.waitForTimeout(860);
  await p.evaluate(() => { const t = document.querySelector('.car-track'); t.scrollLeft += 26; }); await p.waitForTimeout(100); const was = await at(); let r = was; const t0 = Date.now(); while (!good(r, 0) && Date.now() - t0 < 6000) { await p.waitForTimeout(60); r = await at(); }
  ok(was.off > 20 && good(r, 0), 'nudged 26 px after it came to rest, silently: back in the middle', `${JSON.stringify(was)} -> ${JSON.stringify(r)}`); await p.evaluate(() => removeEventListener('scroll', window.__mute, true)); }
ok(!errs.length, 'no page errors', errs[0] ?? ''); console.log(`${n - bad}/${n} passed`); await b.close(); process.exit(bad ? 1 : 0);
