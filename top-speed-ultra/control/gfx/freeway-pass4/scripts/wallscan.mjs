// Freeway pass 4, item 2: every main road's right-hand wall rows (where a sound wall can stand) with a deck over them
// lower than a sound wall and its deck need: another road's surface 0.9 to 5.5 m over the wall's foot (the old test,
// where the wall already gave way), 5.5 to 6.4 m (item 2's wider test: a 1.5 m deep deck over a 4.7 m wall), and a
// street bridge (net.overpasses) whose deck, 1.6 m under its surface to 1.1 m over it, comes within 0.9 to 5.0 m.
//   node control/gfx/freeway-pass4/scripts/wallscan.mjs <game.html>
import { open, close } from './lib.mjs';
const [game] = process.argv.slice(2);
const { page } = await open({ game });
const r = await page.evaluate(() => {
  const net = window.__game.net, n = { rows: 0, pathOld: 0, pathNew: 0, bridge: 0 }, newAt = [], bridgeAt = [];
  for (const p of net.mains) {
    for (let i = 0; i < p.n; i++) {
      if (!net.hasWall(p, i, 'R')) continue;
      n.rows++;
      const s = Math.min(p.len, i * 2), a = p.at(s, p.wallR + 0.3), y = p.height(s);
      let lo = Infinity;
      for (const h of net.near(a.x, a.z, 2, [])) {
        const q = h.path; if (q === p || h.s < -0.3 || h.s > q.len + 0.3 || h.d < q.paveL - 0.3 || h.d > q.paveR + 0.3) continue;
        const dh = q.height(Math.max(0, Math.min(q.len, h.s))) - y; if (dh > 0.9 && dh < lo) lo = dh;
      }
      if (lo <= 5.5) n.pathOld++; else if (lo <= 6.4) { n.pathNew++; newAt.push(`${p.label}#${p.id} s ${s} +${lo.toFixed(2)}`); }
      const o = net.overpassAt(a.x, a.z, y + 0.9, y + 5.0, 0.6);
      if (o) { n.bridge++; bridgeAt.push(`${p.label}#${p.id} s ${s} ${o.name || o.id} deck +${(o.y - y).toFixed(2)}`); }
    }
  }
  return { n, newAt, bridgeAt };
});
console.log(JSON.stringify(r.n));
console.log('path decks 5.5 to 6.4 m over a wall row:'); for (const l of r.newAt) console.log('  ' + l);
console.log('street bridges low over a wall row:'); for (const l of r.bridgeAt) console.log('  ' + l);
await close();
