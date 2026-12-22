// (scratch) many rooftop pictures in one browser: node roofshoot.mjs <quality> <WxH> <name:hour:view,...>
import { createRequire } from 'node:module';
const W = '/home/user/Claude/.claude/worktrees/schefin/top-speed-ultra', S = '/tmp/claude-0/s/578810119474/scratchpad/schefin';
const { chromium } = createRequire(W + '/package.json')('playwright');
const [q, size, list] = process.argv.slice(2), [w, h] = size.split('x').map(Number);
const O = [-5100, -8350], look = (x, y, z, b, p = -0.12) => { const a = b * Math.PI / 180; return { at: [x, z], cam: [x + O[0], 17.6 + y, z + O[1], x + O[0] + Math.sin(a) * 10, 17.6 + y + p * 10, z + O[1] - Math.cos(a) * 10] }; };
const V = { overlook: look(-26.5, 6.5, -100.2, 37, -0.32), south: look(-17, 1.65, -128, 184, -0.12), southwest: look(-1, 1.65, -117, 222, -0.14), jac: look(3.6, 2.2, -112.5, 300, -0.28), east: look(-22, 1.65, -99.5, 40, -0.1), water: look(-16.5, 0.45, -112, 200, 0.02), bar: look(-20, 1.65, -128.5, 340, -0.05), ball: look(4, 1.65, -119, 31, 0), gym: look(-21, 1.65, -112, 280, -0.03), lift: look(-4.6, 1.65, -99, 350, -0.05), high: look(10, 16, -94, 320, -0.6), core: look(-4, 1.65, -110, 175, -0.03), lawn: look(-24.5, 2.4, -125.5, 305, -0.2), mural: look(-7.5, 1.7, -127, 0, 0) };
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await (await br.newContext({ viewport: { width: w, height: h } })).newPage(); pg.setDefaultTimeout(1500e3);
pg.on('pageerror', (e) => console.log('pageerror', e.message)); pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 1500)); });
await pg.goto(`file://${S}/roofpage/index.html?quality=${q}&day=Sat&hour=13`);
await pg.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
console.log('error', await pg.evaluate(() => window.__onfootError ?? null));
await pg.addStyleTag({ content: '#view ~ *, #hud, .hud { visibility: hidden !important }' });
for (const item of list.split(',')) {
  const [name, hour, view] = item.split(':'), v = V[view];
  const st = await pg.evaluate(async ([hr, at, cam]) => { const o = window.__onfoot; o.freeze(true); o.setClock('Sat', hr); const p = o.roofOn(...at); o.camera(cam); const f = o.frames; o.freeze(false); await new Promise((r) => { const t = () => (o.frames >= f + 3 ? r() : requestAnimationFrame(t)); t(); }); o.freeze(true); const s = o.render(); return { p, ...s, roof: o.roof.stats() }; }, [Number(hour), v.at, v.cam]);
  await pg.screenshot({ path: `${S}/roofshots/${name}.png`, timeout: 600000 }); console.log(name, JSON.stringify(st));
}
await br.close();
