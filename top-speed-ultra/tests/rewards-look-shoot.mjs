// Pictures of Rewards as phones show it, in the built game: every part of it, top and scrolled, new, seven levels in with the pass, with
// things owned, and signed out; upright 390 x 844 and 375 x 667, sideways 844 x 390 and a desktop window. On each one it also checks the layout:
// nothing wider than the panel, five tabs in full view, no text under 12 px, no tap target under 44 px; and, against rules.ts, the
// pass's counts and days, all thirty levels, which pack says "Most gems per dollar", and that the first-pack line goes once it is used.
//   node tests/rewards-look-shoot.mjs [game.html] [--only=pass,cases,wallet,tonight,projects] [--out=dir]     (after npm run build)
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { venueBrowser } from './venue-browser.mjs';
import { GOALS, ODDS, PASS, POOL, PRODUCTS, SEASON, SEASON_END, SEASON_START, calendar, fresh } from '../src/ultra/rules.ts';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const out = resolve(arg('out') ?? 'control/ui/rewards-look-2026-12-23'), pages = (arg('only') ?? 'pass,cases,wallet,tonight,projects').split(',');
const url = pathToFileURL(resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html')).href;
mkdirSync(out, { recursive: true });
const now = Date.now(), inSeason = now >= SEASON_START && now < SEASON_END;
const at = inSeason ? now : SEASON_START + 9 * 86400000;                    // (after the season: a day inside it, so the open pass is what is checked)
const cases = Array.from({ length: 2 }, (_, i) => ({ id: 'shot/' + i, version: 1, cost: 0, source: 'earned', pool: POOL, odds: ODDS }));
const level7 = PASS.slice(0, 7), goals = Object.keys(GOALS);
const STATES = {
  new: {},
  seven: { seasons: { [SEASON]: { level: 7, premium: true } }, owned: level7.flatMap((l) => [l.free.id, l.premium.id]), goals: { [calendar(at).week]: goals.slice(0, 7) }, gems: 125, earned: 125, firstPack: true },
  owned: { cases, gems: 2400, earned: 2400, styleCredits: 135, owned: ['coastline_tee', 'nightwave_bomber', 'tempesta', 'aurora_wrap', 'midnight_chrome', ...POOL.common], equipped: { paint: 'midnight_chrome' }, starter: true, firstPack: true, goals: { [calendar(at).week]: goals.slice(0, 4) }, seasons: { [SEASON]: { level: 4, premium: false } } },
  guest: { signedOut: true, cases: cases.slice(1) },
};
STATES.owned.owned = [...new Set([...STATES.owned.owned, ...PASS.slice(0, 4).map((l) => l.free.id)])];
const browser = await venueBrowser(), took = [];
const settle = (p) => p.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))));
try {
  for (const [name, { signedOut, ...ledger }] of Object.entries(STATES)) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce' }), p = await ctx.newPage(), errors = [];
    p.setDefaultTimeout(240000); p.on('pageerror', (e) => errors.push(e.message));
    if (!inSeason) await p.clock.setFixedTime(at);
    await p.addInitScript(({ l, signedOut }) => {
      localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true }));
      if (!signedOut) localStorage.setItem('ocu.store.age', JSON.stringify({ ok13: true, at: Date.now() }));
      if (!signedOut) localStorage.setItem('oc.ultra.sandbox.v1.eligibility', JSON.stringify({ age: 18, country: 'US' }));
      if (!signedOut) localStorage.setItem('ocu.store.session', JSON.stringify({ test: true, userId: 'shots', email: '', since: Date.now() }));
      localStorage.setItem('oc.ultra.sandbox.v1' + (signedOut ? '' : '.shots'), JSON.stringify(l));
    }, { l: { ...fresh(at - 1000), claims: ['tutorial', 'career', 'achievement'], ...ledger }, signedOut });
    await p.goto(url); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
    await p.evaluate(() => cancelAnimationFrame(window.__game.raf));        // (only the road behind the page stops)
    await p.locator('.nx-t [data-tab="rewards"]').first().evaluate((b) => b.click()); await p.waitForSelector('.ur nav');
    const checks = async (what) => {
      const r = await p.evaluate(() => {
        const ur = document.querySelector('.ur'), sc = ur.querySelector('.ur-scroll'), box = ur.getBoundingClientRect(), bad = [];
        const seen = (e) => e.checkVisibility() && !e.closest('.ur-sr, details:not([open]) > :not(summary)');
        if (sc.scrollWidth > sc.clientWidth + 1 || ur.scrollWidth > ur.clientWidth + 1) bad.push('wider than the panel');
        for (const e of sc.querySelectorAll('*')) { const b = e.getBoundingClientRect(); if (b.width && seen(e) && !e.closest('svg') && !e.closest('.ur-wallet-hero, .ur-hero, .ra') && (b.right > box.right + 1 || b.left < box.left - 1)) bad.push('sticks out: ' + (e.className || e.tagName)); }
        const tabs = [...ur.querySelectorAll('nav button')];
        for (const t of tabs) { const b = t.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(t); const w = g.getBoundingClientRect(); if (b.left < box.left || b.right > box.right || w.left < b.left - 0.5 || w.right > b.right + 0.5) bad.push('tab cut: ' + t.textContent); }
        if (tabs.length !== 5) bad.push(tabs.length + ' tabs');
        const walk = document.createTreeWalker(ur, NodeFilter.SHOW_TEXT);
        for (let n; (n = walk.nextNode());) if (n.nodeValue.trim() && seen(n.parentElement) && parseFloat(getComputedStyle(n.parentElement).fontSize) < 12) bad.push('small text: ' + n.nodeValue.trim().slice(0, 30));
        for (const e of ur.querySelectorAll('button, summary, a, input, select')) { const b = e.getBoundingClientRect(); if (seen(e) && (b.width < 43.9 || b.height < 43.9)) bad.push(`tap ${Math.round(b.width)}x${Math.round(b.height)}: ` + e.textContent.slice(0, 30)); }
        for (const e of ur.querySelectorAll('.ur-main, .up-card > b, .ur-tile b, .uw-pack h4, .ur-count > *, .ur-item, .up-gives li > *')) if (seen(e) && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push('words cut: ' + e.textContent.slice(0, 30));
        // (a word broken in the middle: one word standing on two lines)
        for (const e of ur.querySelectorAll('.up-card > b, .up-card > small, .up-bar li, .ur-tile b, .ur-item, .uw-pack h4, .uw-top h4, .up-gives li > span, .ur-stops li')) for (const n of e.childNodes) if (n.nodeType === 3 && seen(e)) for (const m of n.nodeValue.matchAll(/\S+/g)) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); if (new Set([...g.getClientRects()].map((b) => Math.round(b.top))).size > 1 && !m[0].includes('-')) bad.push('word broken: ' + m[0]); }
        return [...new Set(bad)];
      });
      assert.deepEqual(r, [], what);
    };
    const shot = async (file) => { await settle(p); await p.screenshot({ path: `${out}/${file}.jpg`, type: 'jpeg', quality: 72 }); took.push(file); };
    const by = (n) => p.evaluate((n) => { const s = document.querySelector('.ur-scroll'); s.scrollTop = n; }, n);
    const to = (sel) => p.evaluate((sel) => { const s = document.querySelector('.ur-scroll'), e = document.querySelector(sel); s.scrollTop += e.getBoundingClientRect().top - s.getBoundingClientRect().top - 8; }, sel);
    for (const page of pages) {
      const tab = page[0].toUpperCase() + page.slice(1);
      await p.setViewportSize({ width: 390, height: 844 });
      await p.locator('.ur nav button').filter({ hasText: tab }).evaluate((b) => b.click());
      await p.waitForFunction((t) => document.querySelector('.ur nav [aria-current]')?.textContent === t, tab);
      await by(0); await checks(`${name} ${page} 390`); await shot(`${page}-${name}-1`);
      const stops = { pass: [name === 'seven' ? '.ur-level[data-at="done"]' : '.up-track', '.ur-level:nth-child(8)', '.up-stone:nth-child(13)'], cases: ['.ur-tempesta', '.ur-odds', '.ur-odds > div:nth-of-type(3)', 'h3.ur-head'], wallet: ['.uw-packs', '.uw-tops', '.ur-specials'], tonight: ['.ur-columns'], projects: ['.ur-grid + .ur-head'] }[page];
      for (const [i, sel] of (name === 'new' || name === 'seven' && page === 'pass' || name === 'owned' ? stops : stops.slice(0, 1)).entries()) { await to(sel); await shot(`${page}-${name}-${i + 2}`); }
      if (page === 'pass') {
        const r = await p.evaluate(() => ({ n: Object.fromEntries([...document.querySelectorAll('.up-gives [data-count]')].map((e) => [e.dataset.count, Number(e.querySelector('b').textContent)])), rows: document.querySelectorAll('.ur-level').length, days: document.querySelector('.up-days').textContent, buy: document.querySelector('.up-buy')?.getAttribute('aria-label') ?? null, sticky: (() => { const s = document.querySelector('.ur-scroll'), h = document.querySelector('.up-head').getBoundingClientRect().top - s.getBoundingClientRect().top; return s.scrollTop > 400 ? Math.abs(h) < 8 : null; })(), stones: document.querySelectorAll('.up-stone').length, earned: document.querySelectorAll('.up-card[data-state="earned"]').length }));
        const prem = PASS.map((l) => l.premium);
        assert.deepEqual(r.n, { wraps: prem.filter((i) => i.slot === 'paint').length, badges: prem.filter((i) => i.slot === 'award').length, gems: PASS.reduce((n, l) => n + l.gems, 0) });
        assert.equal(r.rows, PASS.length + 1); assert.equal(r.stones, PASS.filter((l) => l.gems).length); assert.notEqual(r.sticky, false, 'the Free / Premium row stays up');
        const left = Math.ceil((SEASON_END - at) / 86400000);
        assert.match(r.days, new RegExp(`^${left === 1 ? 'Last day' : left + ' days left'}\\s+through Jan 10, 2027 PT$`));
        assert.equal(r.buy, name === 'seven' ? null : 'Get Premium $9.99. Opens a review first'); assert.equal(r.earned, { seven: 14, owned: 4 }[name] ?? 0);
      }
      if (page === 'wallet') {
        const packs = PRODUCTS.filter((x) => x.kind === 'pack'), best = packs.reduce((a, b) => (b.gems / b.cents > a.gems / a.cents ? b : a));
        assert.deepEqual(await p.locator('[data-best]').evaluateAll((l) => l.map((e) => e.closest('[data-pack]').dataset.pack)), [best.id]);
        assert.equal(await p.locator('[data-pack] [data-offer]').count(), packs.length);
        assert.equal(await p.locator('[data-first-pack]').count(), ledger.firstPack ? 0 : 1); assert.equal(await p.locator('[data-pack] em').count(), ledger.firstPack ? 0 : packs.length);
      }
      if (page === 'cases') { assert.equal(await p.locator('.ur-dot').count(), ledger.cases?.length ? 1 : 0); assert.equal(await p.locator('.ur-odds>div').count(), 4); }
      for (const [w, h] of name === 'new' || name === 'owned' ? [[375, 667], [844, 390], [1440, 900]] : [[375, 667], [844, 390]]) {
        await p.setViewportSize({ width: w, height: h }); await settle(p); await by(0); await checks(`${name} ${page} ${w}x${h}`);
        if (name === 'new' || name === 'owned' && w !== 375) { await shot(`${page}-${name}-${w}x${h}`); if (w !== 375) { await to({ pass: '.up-track', cases: '.ur-odds', wallet: '.uw-packs', tonight: '.ur-columns', projects: 'h3.ur-head' }[page]); await shot(`${page}-${name}-${w}x${h}-2`); } }
      }
    }
    assert.deepEqual(errors, []); await ctx.close(); console.log('checked', name);
  }
  console.log(`PASS ${took.length} pictures in ${out}: nothing too wide, five tabs in view, no text under 12 px, no tap target under 44 px, counts and days as in rules.ts`);
} finally { await browser.close(); }
