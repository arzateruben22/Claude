// Part G's driver: a line down real Anaheim streets (link after link, straight on), held by pure pursuit, with smooth lane changes and room kept
// to the cars ahead. Runs in the page over window.__game; nothing of the game is changed.
export const install = (page) => page.evaluate(() => {
  const D = (window.__drv = {});
  const g = () => window.__game, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), cl = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (t) => { t = cl(t, 0, 1); return t * t * (3 - 2 * t); };
  // points every metre from (x, z) heading h for `len` m; lanes: [[metres, lane from the kerb (0 = kerb)], ...]; turns: labels to take when met
  D.line = (x, z, h, len, lanes, turns = []) => {
    const G = g().city.graph, q = G.locate(x, z, h); let path = q.path, s = q.s, link = G.links[Math.floor((-path.id - 1) / 2)], n = 0; const pts = [], log = [];
    turns = [...turns];
    const kAt = (m) => { let k = lanes[0][1]; for (let i = 1; i < lanes.length; i++) k += (lanes[i][1] - lanes[i - 1][1]) * sm((m - lanes[i][0]) / 60); return k; };
    while (n < len && log.length < 80) {
      log.push([Math.round(n), link.label, link.id, path.lanes, link.twoWay, Math.round(path.len)]);
      for (; s <= path.len && n < len; s++, n++) { const k = Math.max(0, Math.min(kAt(n), (link.twoWay ? path.lanes / 2 : path.lanes) - 1)), d = path.laneCenter(path.lanes - 1) - k * 3.6, p = path.at(s, d); pts.push([p.x, p.z]); }
      const back = path === link.path(true) && link.twoWay, node = back ? link.from : link.to, hh = path.heading(path.len); let best = null, bs = -9;
      for (const b of G.nodes.get(node) ?? []) { if (b === link || b.departure || b.arrival) continue; const rev = node !== b.from; if (rev && !b.twoWay) continue; const p = b.path(rev), c = Math.cos(wrap(p.heading(0) - hh)), sc = (turns[0] && b.label === turns[0] && link.label !== turns[0] ? 5 : 0) + c + (b.label === link.label ? 0.3 : 0); if (sc > bs) { bs = sc; best = [b, p]; } }
      if (!best) break; if (turns[0] && best[0].label === turns[0]) turns.shift();
      s = Math.max(0, s - path.len); link = best[0]; path = best[1];
    }
    for (let r = 0; r < 3; r++) { const o = pts.map((p) => [...p]), w = D.soft ?? 9; for (let i = w; i < pts.length - w; i++) { let a = 0, b = 0; for (let j = -w; j <= w; j++) { a += o[i + j][0]; b += o[i + j][1]; } pts[i] = [a / (2 * w + 1), b / (2 * w + 1)]; } }
    if (D.beyond) { const n = pts.length, a = pts[n - 6], b = pts[n - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let i = 1; i <= D.beyond; i++) pts.push([b[0] + (b[0] - a[0]) / l * i, b[1] + (b[1] - a[1]) / l * i]); }
    D.pts = pts; D.i = 0; return log;
  };
  // put the car on the line, `m` metres along it, at v m/s
  D.put = (m, v, cam) => { const G = g(), a = D.pts[m], b = D.pts[m + 2], q = G.city.graph.locate(a[0], a[1], Math.atan2(b[0] - a[0], b[1] - a[1])); G.traffic.cars.length = 0; G.placeCar(q.path, q.s, q.path.laneOf(q.d), v); D.i = m; G.stream(300); if (cam) G.setCam(cam, true); G.camBlend = 1; G.glideFrom = null; };
  D.want = 28; D.stick = 0; D.hold = false; D.gap = 1e9;
  D.drive = () => {
    const G = g(), p = G.phys, c = G.input.c, P = D.pts; c.handbrake = false; c.noLine = true; c.lookBack = false;
    let bi = D.i, bd = 1e9; for (let i = Math.max(0, D.i - 5); i < Math.min(P.length, D.i + 60); i++) { const d = Math.hypot(P[i][0] - p.x, P[i][1] - p.z); if (d < bd) { bd = d; bi = i; } } D.i = bi; D.off = bd;
    const v = Math.max(2, p.vx), look = cl(5 + v * 0.62, 6, 40), T = P[Math.min(P.length - 1, Math.round(bi + look))], dx = T[0] - p.x, dz = T[1] - p.z;
    const f = dx * Math.sin(p.psi) + dz * Math.cos(p.psi), l = dx * Math.cos(p.psi) - dz * Math.sin(p.psi), k = 2 * l / Math.max(1, l * l + f * f);
    const u = cl(-(Math.atan(2.7 * k) + 0.3 * (k * v - p.r) * (2.7 / v)) / p.maxDelta(), -1, 1); D.stick += cl(u - D.stick, -0.07, 0.07); c.steer = D.stick;
    // the nearest car standing or moving on my line ahead
    let gap = 1e9, gv = 0; for (const t of G.traffic.cars) { const ax = t.x - p.x, az = t.z - p.z, r = Math.hypot(ax, az); if (r > 130 || ax * Math.sin(p.psi) + az * Math.cos(p.psi) < 0) continue; for (let j = bi; j < Math.min(P.length, bi + 130); j += 2) if (Math.hypot(P[j][0] - t.x, P[j][1] - t.z) < 1.9) { if (j - bi < gap) { gap = j - bi; const e = P[Math.min(P.length - 1, j + 3)], ln = Math.hypot(e[0] - P[j][0], e[1] - P[j][1]) || 1; gv = Math.max(0, (t.v ?? 0) * (((e[0] - P[j][0]) * Math.sin(t.psi ?? p.psi) + (e[1] - P[j][1]) * Math.cos(t.psi ?? p.psi)) / ln)); } break; } }
    D.gap = gap; let want = typeof D.want === 'function' ? D.want(bi) : D.want;
    let km = 0; for (let j = bi; j < Math.min(P.length - 9, bi + v * 2.5); j += 3) { const a = P[j], b = P[j + 4], e = P[j + 8]; km = Math.max(km, Math.abs(wrap(Math.atan2(e[0] - b[0], e[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]))) / 4); } want = Math.min(want, Math.sqrt(6 / Math.max(km, 1e-4)));
    if (gap < 1e8) want = Math.min(want, gv + Math.max(0, gap - 9) * 0.45);
    const e = want - p.vx; c.throttle = e > 0 ? cl(0.12 + e * 0.35, 0, 0.9) : e > -1.5 ? 0.06 : 0; c.brake = e < -1.5 ? cl((-e - 1.5) * 0.12, 0.05, 0.8) : 0; if (want < 0.4 && p.vx < 2) { c.throttle = 0; c.brake = p.vx > 0.15 ? 0.25 : 0; } D.w = want;
  };
  // seconds of the game, driven, not drawn
  D.run = (sec) => { const G = g(); for (let n = Math.round(sec * 60); n > 0; n--) { D.drive(); G.fastForward(1 / 60 - 1e-7); if (n % 6 === 0) G.stream(4); } };
  // the last seconds before the picture: the page's own frames on our clock, drawn by nobody (messages from the start go, the camera settles)
  D.lead = async (sec) => { const G = g(), dr = G.draw; D.take(); G.draw = () => {}; for (let n = Math.round(sec * 60); n > 0; n--) await window.__tick(1000 / 60); G.draw = dr; };
  D.take = () => { g().input.update = () => D.drive(); };
  D.say = () => { const G = g(), p = G.phys; return JSON.stringify({ i: D.i, off: +D.off?.toFixed(2), mph: Math.round(p.vx * 2.237), want: +(D.w ?? 0).toFixed(1), gap: D.gap > 1e8 ? '-' : D.gap, x: Math.round(p.x), z: Math.round(p.z), d: +p.d.toFixed(1), road: G.path.label, cars: G.traffic.cars.length, hits: G.collisions, t: +G.time.toFixed(1), ct: +(G.city?.time ?? 0).toFixed(1), wall: p.grinding }); };
});
