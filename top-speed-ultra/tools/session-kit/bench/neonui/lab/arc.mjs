// the three gauge geometries, as an HTML string + css, set inside .hud-speed
const P = (cx, cy, r, a) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
export const V = {
  A: { w: 166, h: 66, cx: 83, cy: 166, r: 158, a0: -119.5, a1: -60.5 },              // horizon: a shallow sweep over the number
  B: { w: 130, h: 72, cx: 0, cy: 0, r: 0, a0: 0, a1: 0 },
  C: { w: 96, h: 96, cx: 48, cy: 48, r: 44, a0: 135, a1: 405 },             // dial: 270 degrees, twin of the map
};
export function arcs(v, f, min) {
  const g = V[v]; if (v !== 'C') return '';
  const arc = (a0, a1) => { const [x0, y0] = P(g.cx, g.cy, g.r, a0), [x1, y1] = P(g.cx, g.cy, g.r, a1); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${g.r} ${g.r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };
  const full = arc(g.a0, g.a1), lit = arc(g.a0, g.a0 + (g.a1 - g.a0) * Math.max(0.004, f));
  const grad = v === 'A' ? 'x1="0" x2="1"' : 'x1="0" y1="1" x2="1" y2="1"';
  const m = min ? P(g.cx, g.cy, g.r, g.a0 + (g.a1 - g.a0) * min) : null, tip = P(g.cx, g.cy, g.r, g.a0 + (g.a1 - g.a0) * f);
  return `<svg class="lab-arc" width="${g.w}" height="${g.h}" viewBox="0 0 ${g.w} ${g.h}" fill="none" stroke-linecap="round" style="overflow:visible"><defs><linearGradient id="lg" gradientUnits="userSpaceOnUse" x1="${v === 'A' ? 0 : 6}" y1="0" x2="${g.w}" y2="0"><stop offset="0" stop-color="#2fe6ff"/><stop offset=".42" stop-color="#8a63ff"/><stop offset=".66" stop-color="#ff3fd0"/><stop offset=".88" stop-color="#ff2d46"/></linearGradient></defs>
  <path d="${full}" stroke="rgba(255,255,255,.2)" stroke-width="4"/><path d="${lit}" stroke="url(#lg)" stroke-width="13" opacity=".18"/><path d="${lit}" stroke="url(#lg)" stroke-width="8" opacity=".3"/><path d="${lit}" stroke="url(#lg)" stroke-width="4.5"/>
  <circle cx="${tip[0]}" cy="${tip[1]}" r="3.4" fill="#fff"/>${m ? `<circle cx="${m[0]}" cy="${m[1]}" r="4" fill="#fff" stroke="#ff2d46" stroke-width="2"/>` : ''}</svg>`;
}
