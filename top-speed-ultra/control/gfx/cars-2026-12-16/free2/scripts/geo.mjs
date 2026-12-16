// (free cars round 2: a copy of ../../audit/garage/scripts/geo.mjs that also lists each mesh name with its triangles)
// The cars 2026-12-16 audit: each car's own geometry as the game builds it on the START build, on Retro Low (the car's
// phone quality) and Ultra (high): the exterior (PlayerCar.exterior) and the cabin (PlayerCar.interior.group), meshes
// (draw calls if all in view), triangles, and the materials' names. No frame is rendered for this; the counts are the
// geometry's own (index count / 3, or position count / 3).
//   node geo.mjs <game html> [--car=a,b] [--looks=retro,ultra]
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire(new URL('../../../../../package.json', import.meta.url))('playwright');
const args = process.argv.slice(2), html = args.find((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const CARS = opt('car', 'rossini-gt,rossini-brio,rossini-corsa,vela-e,oc-hyper,rossini-scarlatta').split(','), LOOKS = opt('looks', 'retro,ultra').split(',');
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const out = {};
for (const look of LOOKS) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const q = look === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style: 'retro' };
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time: 'day', weather: 'clear', packTest: true, owner: true, qualityChosen: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  await page.goto(pathToFileURL(path.resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  for (const id of CARS) {
    out[`${id}-${look}`] = await page.evaluate((id) => {
      const g = window.__game; g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
      const count = (o) => { let meshes = 0, tris = 0; const mats = new Set(); if (!o) return null; o.traverse((c) => { if (!c.isMesh && !c.isInstancedMesh) return; meshes++; const gm = c.geometry; const n = gm.index ? gm.index.count : gm.attributes.position.count; tris += (n / 3) * (c.isInstancedMesh ? c.count : 1); (Array.isArray(c.material) ? c.material : [c.material]).forEach((m) => mats.add(m.name || m.type)); }); return { meshes, tris: Math.round(tris), mats: mats.size, names: (() => { const n = {}; o.traverse((c) => { if (c.isMesh) { const gm = c.geometry; n[c.name] = (n[c.name] ?? 0) + Math.round((gm.index ? gm.index.count : gm.attributes.position.count) / 3); } }); return n; })() }; };
      // (free cars round 2: and the four wheels, each wheel's steer group with its spinning parts and calipers)
      const wheels = (() => { let meshes = 0, tris = 0; for (const w of g.car.wheels ?? []) { const r = count(w.steer); if (r) { meshes += r.meshes; tris += r.tris; } } return { meshes, tris }; })();
      return { q: g.car.config?.quality, exterior: count(g.car.exterior), cabin: count(g.car.interior?.group), wheels };
    }, id);
    console.log(id, look, JSON.stringify(out[`${id}-${look}`]));
  }
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(out));
