// The clean-edges pass: the network's inventory (every carriageway, where each starts and ends, every road that just stops).
//   node probe.mjs <game.html> <out.json>
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
import { writeFileSync } from 'node:fs';
const [game, out] = process.argv.slice(2);
const { page } = await open({ game });
const r = await page.evaluate(() => {
  const g = window.__game, net = g.net;
  const paths = net.paths;
  const info = (p) => ({ id: p.id, label: p.label, main: !!p.main, route: p.route, lanes: p.lanes, len: +p.len.toFixed(0), end: +p.end.toFixed(0), next: p.next ? p.next.id ?? true : null, prev: p.prev ? p.prev.id ?? true : null,
    outs: p.out.length, endMerge: p.out.some((o) => o.kind === 'merge'), span: !p.next ? net.endSpan(p) : null,
    x0: +p.xs[0].toFixed(0), z0: +p.zs[0].toFixed(0), x1: +p.xs[p.n - 1].toFixed(0), z1: +p.zs[p.n - 1].toFixed(0), lift1: +(p.ys[p.n - 1] - net.ground(p.xs[p.n - 1], p.zs[p.n - 1])).toFixed(1), lift0: +(p.ys[0] - net.ground(p.xs[0], p.zs[0])).toFixed(1) });
  return { n: paths.length, keys: Object.keys(paths[0]).slice(0, 60), mains: paths.filter((p) => p.main).map(info), ramps: paths.filter((p) => !p.main).map(info), gameKeys: Object.getOwnPropertyNames(Object.getPrototypeOf(g)).filter((k) => /cam|place|find|view|draw|render/i.test(k)) };
});
writeFileSync(out, JSON.stringify(r));
console.log(r.n, r.keys.join(' '), '\n', r.gameKeys.join(' '));
for (const m of r.mains) console.log(JSON.stringify(m));
const R = r.ramps; console.log('ramps', R.length, 'no next', R.filter((p) => !p.next).length, 'no next & no merge', R.filter((p) => !p.next && !p.endMerge).length, 'with end span', R.filter((p) => p.span).length, 'no prev', R.filter((p) => !p.prev).length);
await close();
