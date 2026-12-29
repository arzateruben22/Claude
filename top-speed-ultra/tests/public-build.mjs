// The public launch build's promises (npm run build:public, then: node tests/public-build.mjs [dist/artifact.html]).
// Checks the page players get: owner mode can't be turned on (#owner, a saved switch, the Settings row), no TEST
// marks or switches, and the store sells nothing, says it is sold in the iPhone app, which isn't out yet (owner, 2026-12-28), and has no
// Buy, no card form and no test sign-in.
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const file = path.resolve(process.argv[2] ?? path.join(ROOT, 'dist', 'artifact.html'));
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
// a device that saved owner mode on (and the pack's TEST unlock) before: the public build must ignore both
await ctx.addInitScript(() => { if (!sessionStorage.getItem('pb')) { sessionStorage.setItem('pb', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', adaptive: false, owner: true, packTest: true })); } });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
const results = []; let failed = 0;
const check = async (name, fn) => { try { const r = await fn(); results.push(`PASS ${name}${r ? `: ${r}` : ''}`); } catch (e) { failed++; results.push(`FAIL ${name}: ${e.message}`); } };
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };
const html = await (await import('node:fs')).promises.readFile(file, 'utf8');
await check('the page carries no owner-test mark', () => { expect(!html.includes('data-build="owner-test"'), 'data-build="owner-test" is in the page'); });
await page.goto(pathToFileURL(file).href + '#owner');
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
await check('owner mode stays off (a saved switch and #owner ignored)', async () => {
  const r = await page.evaluate(() => ({ owner: window.__game.settings.owner, chip: !!document.querySelector('.chip') && /Owner mode/.test(document.body.innerText) }));
  expect(!r.owner && !r.chip, JSON.stringify(r));
});
await check('Settings has no Testing tab', async () => {
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.waitForTimeout(400);
  const tabs = await page.evaluate(() => [...document.querySelectorAll('.s-tab, select option')].map((e) => e.textContent.trim()));
  expect(tabs.length > 0 && !tabs.includes('Testing'), `tabs: ${tabs.join(', ')}`);
  await page.locator('.panel.settings').getByRole('button', { name: 'Done', exact: true }).click();   // (Settings has its own way out in the neon menu, 2026-12-22)
  return tabs.filter((t, i, a) => a.indexOf(t) === i).join(', ');
});
await check('the store sells nothing and says where it is sold: no Buy, no card form, no test sign-in', async () => {
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: 'Store', exact: true }).click();
  await page.waitForSelector('.store-panel');
  const r = await page.evaluate(() => {
    const p = document.querySelector('.store-panel'), t = p.innerText;
    return { mode: p.querySelector('.store-mode')?.innerText.replace(/\s+/g, ' ') ?? '', buy: [...p.querySelectorAll('button')].filter((b) => /^(Buy|Join|Choose an amount)/.test(b.textContent.trim())).length,
      soon: p.querySelectorAll('.store-soon').length, test: /4242|test (mode|pack|card)|sandbox/i.test(t), card: !!document.querySelector('input[autocomplete="cc-number"], input[placeholder*="4242"]') };
  });
  expect(/sold in the iPhone app/i.test(r.mode) && /isn.t out yet/.test(r.mode) && r.buy === 0 && r.soon > 0 && !r.test && !r.card, JSON.stringify(r));
  await page.locator('.store-panel').getByRole('button', { name: /^Back to / }).click();
  await page.waitForSelector('.store-panel', { state: 'detached' });
  return `${r.soon} items with where they are sold, 0 Buy buttons`;
});
await check('no TEST switch or TEST unlock for the character pack', async () => {
  const r = await page.evaluate(() => ({ packTest: window.__game.settings.packTest === true }));
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.locator('.mp-more .cast-pick-btn').click();
  await page.waitForSelector('.cast-pack');
  const ui = await page.evaluate(() => ({ btn: !!document.getElementById('cast-pack-test'), state: document.getElementById('cast-pack-state')?.textContent ?? '', test: !!document.querySelector('.cast-card .test') }));
  expect(!ui.btn && !ui.test && !/TEST/.test(ui.state), JSON.stringify({ ...ui, ...r }));
  return ui.state;
});
await check('no page errors', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); });
console.log(results.join('\n'));
console.log(`${results.length - failed}/${results.length} passed`);
await browser.close();
process.exit(failed ? 1 : 0);
