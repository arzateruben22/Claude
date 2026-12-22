// the drive, Free Drive at night: a HUD-free frame and today's chat dock open (owner mode + chat, as tests/regression.mjs group chat)
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const { pathToFileURL } = require('url');
const GAME = '/tmp/claude-0/s/578810119474/scratchpad/glass/dist/top-speed-ultra.html';
const OUT = '/home/user/Claude/top-speed-ultra/control/ui/chat-glass-2026-12-21/assets';
const s = process.argv[2] || 'p';
const VP = { p: { width: 390, height: 844 }, l: { width: 844, height: 390 } }[s];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
(async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const ctx = await b.newContext({ viewport: VP, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await ctx.addInitScript((st) => localStorage.setItem('tsu.settings', JSON.stringify(st)), { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'night', weather: 'clear', handling: 0.35, owner: true, chat: true });
    const page = await ctx.newPage(); page.setDefaultTimeout(900000);
    page.on('pageerror', (e) => log('pageerror', e.message));
    await page.goto(pathToFileURL(GAME).href);
    await page.waitForFunction(() => window.__game && document.querySelector('.overlay.menu'), null, { timeout: 900000, polling: 1000 });
    log('menu');
    await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 1000 });
    await page.evaluate(() => window.__game.skipIntro?.());
    log('driving');
    await page.waitForFunction(() => !!window.__tsuChat?.state, null, { timeout: 300000, polling: 1000 });
    await page.waitForTimeout(4000);
    // unfold the dock and open the box; say a line so the dock has one
    const st = await page.evaluate(() => { const c = window.__tsuChat; c.send('Night drive on the 405, anyone near?'); return c.state(); });
    log('chat', JSON.stringify(st).slice(0, 300));
    const chatBtn = page.locator('.pc-dock .pc-btn.chat');
    await chatBtn.click(); await page.waitForTimeout(800);
    if (!(await page.locator('.pc-box').count())) { await page.locator('.pc-dock .pc-btn.chat').click(); await page.waitForTimeout(800); }
    if (await page.locator('.pc-box input').count()) await page.locator('.pc-box input').fill('on my way');
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.waitForTimeout(1500);
    const dock = await page.evaluate(() => { const d = document.querySelector('.pc-dock'); if (!d) return null; const r = d.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, pcTop: getComputedStyle(d).getPropertyValue('--pc-top'), html: d.outerHTML.slice(0, 1500) }; });
    log('dock', JSON.stringify(dock));
    await page.screenshot({ path: `${OUT}/today-drive-${s}.jpg`, type: 'jpeg', quality: 90 });
    const kept = await page.evaluate(() => { const c = window.__game.renderer?.domElement || [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; c.setAttribute('data-keep', ''); return c.className + ' ' + c.width + 'x' + c.height; });
    await page.addStyleTag({ content: '* { visibility: hidden !important; } [data-keep] { visibility: visible !important; }' });
    log('kept', kept);
    await page.screenshot({ path: `${OUT}/bg-drive-${s}.jpg`, type: 'jpeg', quality: 90 });
    log('done');
  } finally { await b.close(); }
})();
