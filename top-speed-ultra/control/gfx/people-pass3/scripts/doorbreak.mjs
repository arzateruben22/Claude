// (people pass 3) The budgets check's Low door pose (tests/sportsbar-s4.mjs: 844x390, Saturday 21:00, week 43, seed 1,
// 30 minutes on, the caps reached, the guests' games in play), with the frame's draw breakdown by group and the people
// drawn as meshes (who, at which level, their triangles). For finding where the Low frame's triangles go.
//   node doorbreak.mjs --page=<sportsbar.html> [--pose=door] [--size=844x390] [--q=low]
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
const require = createRequire(ROOT + '/');
const { chromium } = require('playwright');
const A = Object.fromEntries(process.argv.slice(2).map((s) => { const m = s.match(/^--([^=]+)=?(.*)$/); return m ? [m[1], m[2]] : [s, '']; }));
const [W, H] = (A.size ?? '844x390').split('x').map(Number), Q = A.q ?? 'low', POSE = A.pose ?? 'door';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(900000);
  await page.goto(pathToFileURL(path.resolve(A.page)).href + `?quality=${Q}&ultra=1&day=Sat&hour=21&hint=0`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 900000, polling: 500 });
  const r = await page.evaluate(async ([pose]) => {
    const o = window.__onfoot;
    o.setWeek(43); o.seed(1); o.fastForward(30);
    o.buildAll();
    const st = o.pose(pose);
    const ms = o.matches();
    const ids = o.npcs().filter((n) => n.kind === 'guest' && n.mode === 'live' && n.indoor && !n.walking && n.action !== 'game' && n.action !== 'interact').slice(0, 8).map((n) => n.id);
    let k = 0;
    for (const spot of ['pool-2', 'darts-2']) if (!ms.some((m) => m.spot === spot)) o.npcMatch(spot, ids[k++], ids[k++]);
    await new Promise((res) => setTimeout(res, 300));
    o.freeze(true); o.itemsAtCap(true); o.render();
    const s = o.stats(), b = o.breakdown(), c = o.cast();
    o.itemsAtCap(false); o.freeze(false);
    const people = b.rows.filter((x) => /^lod[012]$/.test(x.name) || x.group === 'avatar');
    return { state: st.state, pass: s.pass, frame: s.frame, groups: b.groups, people: people.map((x) => `${x.name}:${x.tris}`).join(' '), lod1: people.filter((x) => x.name === 'lod1').reduce((a, x) => a + x.tris, 0), lod2: people.filter((x) => x.name === 'lod2').reduce((a, x) => a + x.tris, 0), drawnCast: c.where.filter((w) => w.draw !== 'card').map((w) => `${w.cast}@${w.lod}`).join(' ') };
  }, [POSE]);
  console.log(JSON.stringify(r, null, 1));
  await ctx.close();
} finally { await browser.close(); }
