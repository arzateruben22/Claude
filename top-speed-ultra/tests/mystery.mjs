// The OC Hypercar is a mystery at launch, and the Chad Pack is sold to adults only (owner, 2026-12-29; src/game/mystery.ts).
//   npm run build:ios, then: node tests/mystery.mjs [page]
// In the app as a new player has it: "???" and Locked, black, on every page that shows cars; no page names the car, its price or
// a way to get it; miles and a long Heat 5 chase are counted and saved and open nothing. A 17-year-old is not sold the Chad Pack.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.resolve(process.argv[2] ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
let bad = 0;
const check = async (name, fn) => { try { const r = await fn(); console.log(`PASS ${name}${r ? `: ${r}` : ''}`); } catch (e) { bad++; console.log(`FAIL ${name}: ${e.message}`); } };
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true }); page.setDefaultTimeout(30000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(() => { localStorage.setItem('tsu.settings', localStorage.getItem('tsu.settings') ?? JSON.stringify({ quality: 'low', adaptive: false })); });
const start = async () => { await page.goto(pathToFileURL(file).href); await page.waitForFunction(() => window.__game?.net && document.querySelector('.mp-cars') && !document.querySelector('.overlay.loading-screen'), null, { polling: 300, timeout: 90000 }); };
await start();
const NAMED = /hyper ?car|founders.? road|founder edition|coming soon|4:00 heat 5|400 (active )?mi/i;
const said = () => page.evaluate(() => [...document.querySelectorAll('.app *')].flatMap((e) => [e.getAttribute('aria-label'), e.getAttribute('alt'), e.childElementCount ? null : e.textContent]).concat(document.getElementById('root').textContent).filter(Boolean).join('\n'));
const clean = async (where) => { const m = NAMED.exec((await said()).replace(/<[^>]*>/g, '')); assert.ok(!m, `${where} says "${m?.[0]}"`); };
const tab = (t) => page.locator(`.nx-t [data-tab="${t}"]`).click();
await check('the front page: "???", Locked, a black shape; nothing names the car', async () => {
  const c = page.locator('.mp-car[data-car="oc-hyper"]'); assert.match(await c.innerText(), /\?\?\?\s*Locked/); assert.equal(await c.locator('.myst img').count(), 1); await clean('the front page');
});
await check('its garage card: no number, no price, no Buy, no Drive', async () => {
  await page.locator('.mp-car[data-car="oc-hyper"]').click(); await page.waitForSelector('.gx-card.centred[data-car="oc-hyper"]'); await page.waitForTimeout(1200);
  const card = page.locator('.gx-card[data-car="oc-hyper"]'), t = await card.innerText(); assert.match(t, /\?\?\?/); assert.doesNotMatch(t.replace('0–60', ''), /\$|\d/); assert.equal(await card.getByRole('button', { name: /buy|drive|store/i }).count(), 0); await clean('the garage');
});
await check('a drag through Goals, Driver and the Store names nothing either', async () => {
  await tab('driver'); await page.waitForTimeout(500); await clean('Driver'); await page.locator('[data-row="goals"]').click(); await page.waitForSelector('[data-pg="strip"]'); await clean('Goals');
  await tab('more'); await page.waitForTimeout(400); await clean('More'); await page.getByRole('button', { name: 'Store', exact: true }).click(); await page.waitForSelector('.store-panel'); await clean('the Store');
});
await check('a 17-year-old is not sold the Chad Pack; the other two stay on sale to them', async () => {
  await page.locator('.store-chad .store-act button').click(); await page.locator('.store-sheet select').selectOption('1'); await page.locator('.store-sheet input[placeholder="YYYY"]').fill(String(new Date().getFullYear() - 17)); await page.locator('.store-sheet').getByRole('button', { name: 'Continue' }).click();
  await page.waitForFunction(() => /18 and over/.test(document.querySelector('.store-sheet .store-note')?.textContent ?? '')); assert.equal(await page.locator('#store-iap-buy').count(), 0);
  await page.locator('.store-sheet [data-sheet-close]').first().click(); assert.match(await page.locator('.store-chad .store-act').innerText(), /18 and over/i); assert.equal(await page.locator('[data-sku="founders-package"] .store-act button.primary').count(), 1);
});
await check('401 miles and a 4:10 Heat 5 chase: counted and saved, the car stays shut and nothing is announced', async () => {
  const r = await page.evaluate(() => { const g = window.__game, p = g.progress; p.s.miles = 401; p.chase(250, 5); p.save(); return { chase: p.s.hyper.chase, earned: p.hypercarEarned(), has: g.profile.p.vehicles.includes('oc-hyper') }; });
  assert.deepEqual(r, { chase: 250, earned: false, has: false }); await start();
  assert.deepEqual(await page.evaluate(() => { const g = window.__game, s = g.progress.s; return [Math.floor(s.miles), s.hyper.chase, g.profile.p.vehicles.includes('oc-hyper')]; }), [401, 250, false]); await clean('the front page, after');
});
await check('no page errors', () => assert.deepEqual(errors, []));
await browser.close(); process.exit(bad ? 1 : 0);
