// The walk cycle's numbers from a run of your avatar's joints (the bar page's avatarLegs()/gaitSample() hooks, world
// metres, +x the body's left in the rest pose): read in the drawn body's own frame (bodyFrame: across the hips, from the
// right hip to the left, and forward square to that; the body is drawn turning toward a new facing over a few frames,
// so the caller's facing isn't the drawn body's on a corner).
//   - inward: how far each foot sits toward the middle of its hip (m, the most over the run): a leg slanting in;
//   - cross: the least gap between the two feet across the body (m; under 0 the feet cross);
//   - back/fwd: the thigh-to-ankle line's angle behind and ahead of straight down (degrees, the most);
//   - asym: back minus fwd (degrees): a stride hung off behind the body;
//   - slide: the most a planted foot moves over the floor in one 1/60 s step (m);
//   - kneeBack: the most a knee bends backward (m behind the hip-ankle line; a knee points forward);
//   - armLeg: the correlation of each hand's reach with its own side's foot (under 0: opposite arm and leg);
//   - cadence (steps a second) and stride (m) from the planted feet; speed (m/s).
/** a joint p of sample s in the drawn body's frame: f forward, l to the left (m, from the hips' middle), y over the floor */
export function bodyFrame(s, p) {
  const L = s.j.thighL, R = s.j.thighR, ax = L[0] - R[0], az = L[2] - R[2], al = Math.hypot(ax, az) || 1, lx = ax / al, lz = az / al, fx = -lz, fz = lx;
  const dx = p[0] - (L[0] + R[0]) / 2, dz = p[2] - (L[2] + R[2]) / 2;
  return { f: dx * fx + dz * fz, l: dx * lx + dz * lz, y: p[1] - s.y };
}
export function gaitMetrics(steps, dt = 1 / 60) {
  const S = steps.filter(Boolean);
  let inward = 0, cross = Infinity, back = 0, fwd = 0, slide = 0, kneeBack = 0;
  const hL = [], fL = [], hR = [], fR = [], plants = [];
  const loc = bodyFrame;
  let prev = null, down = [false, false], last = [null, null];
  // a foot is planted while its ankle is within 1 cm of its lowest over the run and not rising or falling
  const lowest = ['footL', 'footR'].map((k) => Math.min(...S.map((s) => s.j[k][1] - s.y)));
  for (const s of S) {
    const j = s.j, out = {};
    for (const [k, side] of [['L', 1], ['R', -1]]) {
      const T = loc(s, j['thigh' + k]), K = loc(s, j['shin' + k]), A = loc(s, j['foot' + k]);
      inward = Math.max(inward, side * (T.l - A.l));
      const len = Math.hypot(T.y - A.y, T.f - A.f) || 1, ang = (Math.atan2(A.f - T.f, T.y - A.y) * 180) / Math.PI;
      back = Math.max(back, -ang); fwd = Math.max(fwd, ang);
      // the knee off the hip-ankle line, forward positive
      const t = ((K.f - T.f) * (A.f - T.f) + (K.y - T.y) * (A.y - T.y)) / (len * len), mf = T.f + (A.f - T.f) * t;
      kneeBack = Math.max(kneeBack, mf - K.f);
      out[k] = A;
    }
    cross = Math.min(cross, out.L.l - out.R.l);
    hL.push(loc(s, j.handL).f); hR.push(loc(s, j.handR).f); fL.push(out.L.f); fR.push(out.R.f);
    if (prev) for (const [i, k] of [[0, 'footL'], [1, 'footR']]) {
      const a = s.j[k], b = prev.j[k], mv = Math.hypot(a[0] - b[0], a[2] - b[2]), lowNow = a[1] - s.y, lowThen = b[1] - prev.y;
      const isDown = lowNow < lowest[i] + 0.01 && lowThen < lowest[i] + 0.01 && Math.abs(lowNow - lowThen) < 0.004;
      if (isDown && down[i]) slide = Math.max(slide, mv);
      if (isDown && !down[i] && last[i]) plants.push({ i, at: S.indexOf(s), x: a[0], z: a[2], from: last[i] });
      if (isDown) last[i] = [a[0], a[2]];
      down[i] = isDown;
    }
    prev = s;
  }
  const corr = (a, b) => { const n = a.length, ma = a.reduce((x, y) => x + y, 0) / n, mb = b.reduce((x, y) => x + y, 0) / n; let c = 0, va = 0, vb = 0; for (let i = 0; i < n; i++) { c += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; } return va > 1e-9 && vb > 1e-9 ? c / Math.sqrt(va * vb) : 0; };
  const span = S.length > 1 ? (S.length - 1) * dt : 1, dist = S.length > 1 ? Math.hypot(S.at(-1).x - S[0].x, S.at(-1).z - S[0].z) : 0;
  const strides = plants.map((p) => Math.hypot(p.x - p.from[0], p.z - p.from[1])).filter((d) => d > 0.05);
  const r = (v, k = 3) => +v.toFixed(k);
  return { n: S.length, speed: r(dist / span, 2), inward: r(inward), cross: r(cross), back: r(back, 1), fwd: r(fwd, 1), asym: r(back - fwd, 1), slide: r(slide, 4), kneeBack: r(kneeBack), armLeg: r((corr(hL, fL) + corr(hR, fR)) / 2, 2), cadence: r(plants.length / span, 2), stride: strides.length ? r(strides.reduce((a, b) => a + b, 0) / strides.length, 2) : 0 };
}
