// node night3x.mjs <page.html> <out dir> <quality> <dsf> [venue] [car] [w] [h] : on foot at the venue at night, first and third person
import { mkdirSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import { createRequire } from 'node:module'; import { resolve } from 'node:path';
const { chromium } = createRequire('/home/user/Claude/top-speed-ultra/package.json')('playwright');
const [html, out, quality, dsf, venue = 'stoppage', car = 'vela-e', w = '430', h = '932', time = 'night'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const SPOT = { lot57: [880, 58, 1], stoppage: [745, 152, 1] }[venue];
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: +dsf, isMobile: true, hasTouch: true });
const T = Date.now(), say = (s) => console.log(((Date.now() - T) / 1000).toFixed(0) + ' s', s);
p.setDefaultTimeout(900000); p.on('pageerror', (e) => say('page error ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') say('console error ' + m.text().slice(0, 200)); });
await p.addInitScript(({ car, quality, time }) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality, style: quality === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, graphicsCheck: 'done', start: 'Anaheim: Harbor Blvd', density: 'moderate', time, weather: 'clear' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  localStorage.setItem('tsu.ownerCar', car);
}, { car, quality, time });
await p.goto(pathToFileURL(resolve(html)).href);
await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 }); say('menu');
await p.getByRole('radio', { name: /Free Drive/ }).click();
await p.getByRole('button', { name: 'Start run', exact: true }).click();
await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'), null, { timeout: 900000 }); say('driving');
await p.evaluate(async ({ link, s, lane }) => {
  const g = window.__game; await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
  g.placeCar(g.city.graph.links[link].path(), s, lane, 3); g.stream(300); g.fastForward(.55, { steer: .22 }); g.input.clear(); g.stream(300);
  for (let i = 0; i < 60 && g.phys.vx > 1.95; i++) g.fastForward(.02, { brake: .5 }); g.input.clear();
}, { link: SPOT[0], s: SPOT[1], lane: SPOT[2] });
await p.waitForSelector('.venue-prompt:not(.street-prompt)'); await p.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
await p.waitForSelector('.venue-park .getout'); await p.waitForFunction(() => window.__onfoot, null, { timeout: 900000, polling: 1000 }); say('parked');
await p.evaluate(() => document.querySelector('.venue-park .getout').click());
await p.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase === 'foot', null, { polling: 500 }); say('on foot ' + await p.evaluate(() => String(window.__onfootError ?? '')));
await p.waitForTimeout(6000);
const name = `${venue}-${quality}-${dsf}`;
await p.screenshot({ path: `${out}/${name}-1st.png` }); say('first');
await p.evaluate(() => window.__onfoot.view('third')); await p.waitForTimeout(7000);
await p.screenshot({ path: `${out}/${name}-3rd.png` }); say('third');
say(JSON.stringify(await p.evaluate(() => { const i = window.__onfoot.stats?.() ?? window.__onfoot.info?.() ?? {}; return { pr: i.pixelRatio, gtao: i.gtao, q: i.quality, keys: Object.keys(window.__onfoot).slice(0, 60).join(' ') }; })));
await b.close();
