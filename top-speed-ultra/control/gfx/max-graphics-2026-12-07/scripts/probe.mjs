// The max-graphics pass: every main road's length, lanes, heights, steepest and tightest places and its junctions,
// read from the running game, to choose the audit's cameras across the whole network.
//   node control/gfx/max-graphics-2026-12-07/scripts/probe.mjs <game.html> > probe.json
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
const { page } = await open({ game: process.argv[2] });
const r = await page.evaluate(() => {
  const g = window.__game; const out = [];
  for (const m of g.net.mains) {
    let maxY = -1e9, minY = 1e9, sMax = 0, sSteep = 0, steep = 0, sCurve = 0, curve = 0;
    for (let s = 0; s < m.len; s += 20) { const p = m.sample(s); if (p.y > maxY) { maxY = p.y; sMax = s; } if (p.y < minY) minY = p.y; if (Math.abs(p.slope) > steep) { steep = Math.abs(p.slope); sSteep = s; } if (Math.abs(p.k) > curve) { curve = Math.abs(p.k); sCurve = s; } }
    out.push({ label: m.label, len: Math.round(m.len), lanes: m.lanes, minY: +minY.toFixed(0), maxY: +maxY.toFixed(0), sMax, steep: +steep.toFixed(3), sSteep, curve: +curve.toFixed(4), sCurve,
      outs: m.out.slice(0, 40).map((j) => [Math.round(j.s), j.kind, j.to.label, j.to.main ? 1 : 0, j.to.lanes, Math.round(j.to.len)]), ramps: m.out.length });
  }
  return { mains: out, over: (g.net.overpasses || []).length };
});
console.log(JSON.stringify(r));
await close();
