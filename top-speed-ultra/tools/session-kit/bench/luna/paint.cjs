// ../../../../../../../home/user/Claude/.claude/worktrees/luna/top-speed-ultra/src/onfoot/people/math.ts
var DEG = Math.PI / 180;

// ../../../../../../../home/user/Claude/.claude/worktrees/luna/top-speed-ultra/src/onfoot/people/body.ts
var BONES = [
  "root",
  "hips",
  "spine",
  "chest",
  "neck",
  "head",
  "clavL",
  "armL",
  "foreL",
  "handL",
  "fingL",
  "thumbL",
  "clavR",
  "armR",
  "foreR",
  "handR",
  "fingR",
  "thumbR",
  "thighL",
  "shinL",
  "footL",
  "toeL",
  "thighR",
  "shinR",
  "footR",
  "toeR"
];
var B = Object.fromEntries(BONES.map((n, i) => [n, i]));

// ../../../../../../../home/user/Claude/.claude/worktrees/luna/top-speed-ultra/src/onfoot/blocky/sculpt-skin.ts
var COLS = 8;
var CELL = 256;
var ROWS = 6;
var AW = COLS * CELL;
var AH = ROWS * CELL;
var PAD = 8;
var Y0 = (ROWS - 1) * CELL;
var inset = (x, y, w, h) => ({ x: x + PAD, y: Y0 + y + PAD, w: w - 2 * PAD, h: h - 2 * PAD });
var SKIN_CELL = { mouth: inset(0, 0, 256, 128), open: inset(0, 128, 256, 128), front: inset(256, 0, 256, 256), side: inset(1280, 0, 512, 256), strand: inset(1792, 0, 256, 256) };
var MOUTH_V = 128 / AH;

// ../../../../../../../home/user/Claude/.claude/worktrees/luna/top-speed-ultra/src/onfoot/blocky/sculpt.ts
var HEAD_SHARE = 0.4 / 1.88;
var clamp2 = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
var lerp2 = (a, b, f) => a + (b - a) * f;
var smooth = (a, b, v) => {
  const t2 = clamp2((v - a) / (b - a));
  return t2 * t2 * (3 - 2 * t2);
};
function at(T, y, k) {
  let i = 0;
  while (i < T.length - 2 && T[i + 1][0] < y) i++;
  const a = T[i], b = T[i + 1], t2 = clamp2((y - a[0]) / (b[0] - a[0])), m = (p2, q2, h2) => (q2[k] - p2[k]) / (q2[0] - p2[0]) * h2;
  const h = b[0] - a[0], p = T[Math.max(0, i - 1)], q = T[Math.min(T.length - 1, i + 2)], m0 = i ? m(p, b, h) : m(a, b, h), m1 = i < T.length - 2 ? m(a, q, h) : m(a, b, h);
  const t22 = t2 * t2, t3 = t22 * t2;
  return (2 * t3 - 3 * t22 + 1) * a[k] + (t3 - 2 * t22 + t2) * m0 + (3 * t22 - 2 * t3) * b[k] + (t3 - t22) * m1;
}

// ../../../../../../../home/user/Claude/.claude/worktrees/luna/top-speed-ultra/src/onfoot/blocky/luna-paint.ts
var PAGE = { w: 1024, h: 512 };
var TILE = 256;
var PAD2 = 5;
var cell = (x, y, w, h, x0, x1, y0, y1) => ({ x: x + PAD2, y: y + PAD2, w: w - 2 * PAD2, h: h - 2 * PAD2, x0, x1, y0, y1 });
var EYE_BOX = [4, 57, 53, 100];
var MOUTH_BOX = [0, 29, 10, 42];
var CELLS = {
  open: cell(0, 0, 341, 300, ...EYE_BOX),
  shut: cell(341, 0, 341, 300, ...EYE_BOX),
  heart: cell(682, 0, 341, 300, ...EYE_BOX),
  front: cell(0, 300, 340, 212, 0, 62, -8, 158),
  mouth: cell(340, 300, 200, 212, ...MOUTH_BOX),
  talk: cell(540, 300, 200, 212, ...MOUTH_BOX),
  nose: cell(740, 300, 284, 212, 0, 20, 36, 66)
};
var KIND = { page: 0, lace: 64, hair: 128, border: 192, plain: 256, lined: 320 };
var PLAIN_UV = [KIND.plain + 0.5, 0.5];
var uvIn = (r) => (x, y) => {
  const a = Math.max(0, Math.min(1, (Math.abs(x) - r.x0) / (r.x1 - r.x0))), b = Math.max(0, Math.min(1, (y - r.y0) / (r.y1 - r.y0)));
  return [(r.x + a * r.w) / PAGE.w, (r.y + (1 - b) * r.h) / PAGE.h];
};
var faceUV = { front: uvIn(CELLS.front), eye: uvIn(CELLS.open), mouth: uvIn(CELLS.mouth), nose: uvIn(CELLS.nose) };
var SHIFT = { eye: 341 / PAGE.w, mouth: 200 / PAGE.w };
var EYE = [[11.6, 63.2, 63.5], [13.4, 62.6, 66.6], [16.4, 62, 70], [20, 61.7, 72.6], [24.5, 61.7, 73.9], [29, 62.5, 73.9], [33, 64.3, 73.2], [37, 67.2, 72.3], [40, 70, 71.6], [41.4, 71.4, 71.6]];
var BROW = [[10.8, 83.6, 85.6], [12.4, 82.8, 88.6], [18, 84.8, 91.2], [25, 87.8, 93.9], [31, 90.4, 95.8], [36, 91.7, 96], [41, 91, 94], [45.2, 88.8, 89.6], [47, 87.4, 87.5]];
var LIPS = [[0, 34, 28.9, 18.6], [2.2, 34.6, 29, 18.6], [4.6, 35.5, 29.3, 18.8], [8, 34.9, 29.5, 19.6], [12, 33.8, 29.7, 21.4], [16, 33, 30.5, 24.5], [19.4, 32.7, 31.5, 28.4], [21.8, 32.8, 32.6, 32]];
var IRIS = { x: 25.4, y: 68.1, r: 7.1 };
var mix = (a, b, f) => {
  const t2 = Math.max(0, Math.min(1, f));
  return [lerp2(a[0], b[0], t2), lerp2(a[1], b[1], t2), lerp2(a[2], b[2], t2)];
};
var G = (v, s) => Math.exp(-((v / s) ** 2));
var hash = (x, y) => {
  let h = x * 374761393 + y * 668265263 | 0;
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
};
var wrap = (v, n) => (v % n + n) % n;
var noise = (x, y, nx = 1e6, ny = 1e6) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a, b) => hash(wrap(a, nx), wrap(b, ny));
  return lerp2(lerp2(h(i, j), h(i + 1, j), u), lerp2(h(i, j + 1), h(i + 1, j + 1), u), v);
};
var hexC = (h) => [h >> 16 & 255, h >> 8 & 255, h & 255];
var band = (d2, w, s = 0.35) => smooth(w + s, w - s, Math.abs(d2));
function painter(skinHex) {
  const skin = hexC(skinHex), INK = [17, 12, 13], brown = [118, 64, 42];
  const base = (x, y) => {
    let c = skin;
    c = mix(c, [222, 122, 98], 0.42 * G(x - 37, 12) * G(y - 47 - (x - 37) * 0.35, 9.5));
    c = mix(c, [226, 138, 108], 0.2 * G(x, 6) * G(y - 43, 5) + 0.1 * G(x, 12) * G(y - 6, 7));
    c = mix(c, [186, 118, 84], 0.34 * smooth(36, 52, x) * smooth(6, 30, y) * (1 - 0.7 * smooth(52, 78, y)) + 0.22 * smooth(108, 126, y));
    c = mix(c, [255, 224, 196], 0.3 * G(x, 15) * G(y - 104, 13) + 0.34 * G(x, 2.6) * G(y - 57, 13) + 0.26 * G(x - 34, 8) * G(y - 57 - (x - 34) * 0.3, 3.6) + 0.18 * G(x, 7) * G(y - 9, 4));
    c = mix(c, [168, 100, 72], 0.3 * G(x - 7.2, 2.6) * smooth(44, 54, y) * smooth(80, 60, y) + 0.36 * G(Math.hypot(x - 7, (y - 43) * 0.95) - 3.6, 0.9) * smooth(6.2, 9, x) * smooth(38.6, 41, y));
    c = mix(c, [92, 42, 32], 0.85 * smooth(1.05, 0.65, Math.hypot((x - 4.5 - (y - 40) * 0.35) / 2.1, (y - 40) / 0.95)));
    c = mix(c, [176, 104, 78], 0.34 * G(x, 9) * G(y - 37.6, 1.7) + 0.14 * G(x, 1.3) * smooth(35, 36.5, y) * smooth(39, 37.6, y));
    c = mix(c, [168, 98, 74], 0.36 * G(x, 11) * G(y - 15.4, 1.9));
    return c;
  };
  const lids = (x) => {
    const k = Math.max(11.6, Math.min(41.4, x));
    return [at(EYE, k, 1), at(EYE, k, 2)];
  };
  const brow = (x, y, c) => {
    if (x < 9 || x > 48) return c;
    const k = Math.max(10.8, Math.min(47, x)), b = at(BROW, k, 1), t2 = at(BROW, k, 2), u = (y - b) / Math.max(0.2, t2 - b);
    const lean = lerp2(1.6, -0.5, smooth(12, 42, x)), hair = noise((x * lerp2(0.9, 0.25, smooth(11, 20, x)) + 50) * 2.4 - (y - b) * lean * 0.5, (y - b) * 2.1 - x * 0.45), edge = 0.14 + 0.1 * smooth(18, 11, x);
    const inside = smooth(-edge, edge, u + (hair - 0.5) * 0.3) * smooth(1 + edge, 1 - edge, u + (hair - 0.5) * 0.3) * smooth(10.2, 12.8, x + (hair - 0.5) * 1.6) * smooth(47.4, 44.8, x);
    return mix(c, mix([58, 38, 32], [26, 18, 18], hair), inside * lerp2(0.8, 0.97, smooth(11, 20, x)));
  };
  const eye = (x, y, st) => {
    let c = base(x, y);
    const [lo, up] = lids(x), out = smooth(12, 41, x);
    const crease = up + lerp2(3.4, 5.2, smooth(12, 30, x)) - 1.2 * smooth(34, 46, x);
    const over = x > 9 && x < 50 ? smooth(11, 15, x) * smooth(50, 42, x) : 0;
    c = mix(c, brown, over * (0.66 * smooth(up + 11, up + 1, y) * smooth(lo - 1, lo + 1, y) * (0.5 + 0.5 * out) + 0.42 * G(y - crease, 1)));
    c = mix(c, [246, 200, 164], over * 0.34 * G(x - 25, 9) * G(y - up - 2.6, 1.2) + 0.3 * G(x - 36, 8) * G(y - 87.5, 1.8));
    c = mix(c, [150, 86, 62], 0.3 * G(x - 8.6, 3.4) * G(y - 72, 7));
    c = mix(c, [176, 104, 78], 0.26 * G(y - lo + 2.4, 1.6) * smooth(12, 16, x) * smooth(42, 36, x));
    const wing = () => {
      const th = lerp2(0.7, 1.5, smooth(12, 24, x)) + 1.1 * smooth(26, 40, x);
      let k = x > 11 && x < 42 ? smooth(up - 0.5, up - 0.1, y) * smooth(up + th + 0.3, up + th - 0.2, y) * smooth(11, 12, x) * smooth(42, 41, x) : 0;
      if (x > 36.5) {
        const w = (x - 38.6) * 0.74 + 71.8 + 0.018 * (x - 38.6) ** 2, h = lerp2(2.4, 0.12, smooth(39, 50.4, x));
        k = Math.max(k, band(y - w - 0.3, h, 0.3) * smooth(50.8, 50, x) * smooth(36.5, 39, x));
      }
      return k;
    };
    if (st === "shut") {
      const l2 = lo + 1.2 + 1.2 * smooth(30, 41, x), w = lerp2(0.9, 1.7, out);
      if (x > 11 && x < 43) c = mix(c, [214, 148, 112], 0.3 * smooth(l2, l2 + 1, y) * smooth(up + 1, up - 2, y));
      c = mix(c, INK, Math.max(x > 11.4 && x < 42 ? band(y - l2, w) : 0, wing() * smooth(40, 42, x)));
      return brow(x, y, c);
    }
    if (st === "heart") {
      const hx = Math.abs(x - 25.6) / 10.4, hy = (y - 66.6) / 9.6, h = Math.hypot(hx, hy - 0.72 * Math.sqrt(hx + 0.02) + 0.06) - 0.92, k = smooth(0.02, -0.04, h);
      c = mix(c, INK, wing() * 0.9);
      c = mix(c, [120, 12, 36], smooth(0.13, 0.07, h));
      c = mix(c, mix([214, 26, 66], [255, 92, 122], smooth(-0.6, 0.8, hy)), k);
      c = mix(c, [255, 255, 255], 0.92 * smooth(1.2, 0.8, Math.hypot((x - 21) / 1.9, (y - 72.4) / 1.2)));
      return brow(x, y, c);
    }
    if (x > 11.4 && x < 41.6) {
      const inside = smooth(lo - 0.25, lo + 0.25, y) * smooth(up + 0.25, up - 0.25, y);
      if (inside > 0) {
        let e = mix([238, 228, 222], [206, 186, 176], 0.8 * G(x - 12.6, 3) + 0.55 * smooth(33, 41, x));
        e = mix(e, [196, 112, 100], 0.75 * smooth(14.4, 12, x));
        const dx = x - IRIS.x, dy = y - IRIS.y, r = Math.hypot(dx, dy) / IRIS.r, an = Math.atan2(dy, dx);
        if (r < 1.12) {
          const ray = noise(an * 7 + 40, r * 2.2) * 0.6 + noise(an * 17 + 90, r * 3) * 0.4;
          let i = mix([48, 24, 12], [118, 66, 32], smooth(0.35, 0.8, r) * (0.55 + 0.7 * ray) * (1 - 0.55 * smooth(-0.2, 0.9, dy / IRIS.r)));
          i = mix(i, [156, 94, 46], 0.55 * smooth(0.2, -0.8, dy / IRIS.r) * smooth(0.4, 0.75, r) * smooth(1, 0.8, r) * (0.5 + 0.6 * ray));
          i = mix(i, [24, 13, 9], smooth(0.8, 1, r));
          i = mix(i, [8, 5, 5], smooth(0.47, 0.4, r));
          e = mix(e, i, smooth(1.05, 0.96, r));
        }
        e = mix(e, [40, 20, 16], 0.62 * smooth(up - 3.8, up - 0.2, y));
        e = mix(e, [255, 255, 255], 0.98 * smooth(1.25, 0.75, Math.hypot((x - IRIS.x + 2.3) / 1.45, (y - IRIS.y - 2.5) / 1.35)) + 0.35 * smooth(1.3, 0.6, Math.hypot((x - IRIS.x - 2.4) / 1.2, (y - IRIS.y + 2.9) / 0.9)));
        e = mix(e, [226, 178, 160], 0.7 * smooth(lo + 0.75, lo + 0.1, y));
        c = mix(c, e, inside);
      }
      c = mix(c, INK, (0.25 + 0.65 * smooth(22, 38, x)) * band(y - lo + 0.25, 0.32, 0.4) * smooth(13, 17, x));
      const q = (x + 0.35 * (lo - y)) * 0.62, f = Math.abs(q - Math.round(q)) / 0.62, d2 = lo - y;
      if (d2 > 0 && d2 < 3 && x > 19) c = mix(c, INK, 0.62 * smooth(0.34, 0.12, f) * smooth(2.7, 1.2, d2) * smooth(19, 25, x));
    }
    c = mix(c, INK, wing());
    return brow(x, y, c);
  };
  const mouth = (x, y, st) => {
    let c = base(x, y);
    const k = Math.min(21.8, x), talk = st === "talk";
    let top = at(LIPS, k, 1), m = at(LIPS, k, 2), bot = at(LIPS, k, 3);
    const e = Math.max(0, 1 - (k / 21.8) ** 2.2);
    const gap = talk ? 6.2 * Math.sqrt(e) : 0, u0 = m + gap * 0.12, l0 = m - gap;
    if (talk) {
      top += 0.5 * e;
      bot -= 2.6 * e;
    }
    c = mix(c, [146, 76, 58], 0.4 * G(x - 22.6, 1.5) * G(y - 32.6 - (x - 21.8) * 0.8, 1.2) + 0.1 * G(Math.hypot(x - 14, y - 34) - 13.4, 1.4) * smooth(24, 26, x) * smooth(33, 37, y));
    const deep = [100, 24, 28], up = [142, 40, 42], low = [160, 48, 48], wide = smooth(22.1, 21.3, x);
    const inUp = smooth(top + 0.3, top - 0.35, y) * smooth(u0 - 0.2, u0 + 0.2, y) * wide, inLow = smooth(bot - 0.35, bot + 0.3, y) * smooth(l0 + 0.2, l0 - 0.2, y) * wide;
    const fine = 0.5 + 0.5 * noise(x * 1.5, y * 0.16 + 9);
    c = mix(c, mix(mix(up, deep, 0.55 * smooth(u0 + 1.8, u0, y) + 0.3 * smooth(15, 21, x)), [214, 104, 104], 0.3 * G(y - top + 1.1, 0.8) * G(x - 5, 5)), inUp);
    const lm = (l0 + bot) / 2;
    let lc = mix(mix(low, [182, 66, 64], 0.55 * G(y - lm, 2.8) * G(x, 13)), deep, 0.5 * smooth(l0 - 1.8, l0, y) + 0.4 * smooth(bot + 2.6, bot, y) + 0.3 * smooth(14, 21, x) + 0.12 * fine);
    lc = mix(lc, [255, 206, 200], 0.42 * G(y - lm - 1.1, 1) * G(x - 3.4, 3.4) + 0.16 * G(y - lm - 0.6, 1.8) * G(x, 9));
    c = mix(c, lc, inLow);
    if (talk) {
      const ins = smooth(l0 - 0.1, l0 + 0.4, y) * smooth(u0 + 0.1, u0 - 0.4, y) * smooth(21.4, 19.5, x);
      c = mix(c, mix(mix([46, 14, 16], [168, 76, 74], 0.8 * G(x, 10) * G(y - l0 - 0.6, 1.9)), [242, 236, 226], smooth(u0 - 2.7, u0 - 2.2, y) * smooth(16.4, 14.6, x)), ins);
    } else c = mix(c, [58, 10, 16], 0.92 * band(y - m, 0.42 + 0.12 * G(x, 5), 0.42) * smooth(23.4, 21, x));
    return c;
  };
  return { base, eye, mouth };
}
function* pagePaint(out, skinHex, step = 1) {
  const P = painter(skinHex), px = (v) => v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
  const jobs = [[CELLS.front, (x, y) => P.base(x, y)], [CELLS.open, (x, y) => P.eye(x, y, "open")], [CELLS.mouth, (x, y) => P.mouth(x, y, "open")], [CELLS.nose, (x, y) => P.base(x, y)], [CELLS.shut, (x, y) => P.eye(x, y, "shut")], [CELLS.talk, (x, y) => P.mouth(x, y, "talk")], [CELLS.heart, (x, y) => P.eye(x, y, "heart")]];
  for (const [r, f] of jobs) for (let j = r.y - PAD2; j < r.y + r.h + PAD2; j += step) {
    if (step === 1 && j % 6 === 5) yield null;
    for (let i = r.x - PAD2; i < r.x + r.w + PAD2; i += step) {
      const c = f(Math.max(0, r.x0 + (i + step / 2 - r.x) / r.w * (r.x1 - r.x0)), r.y1 - (j + step / 2 - r.y) / r.h * (r.y1 - r.y0));
      for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) {
        const k = ((j + b) * PAGE.w + i + a) * 4;
        if (i + a < PAGE.w && j + b < PAGE.h) {
          out[k] = px(c[0]);
          out[k + 1] = px(c[1]);
          out[k + 2] = px(c[2]);
          out[k + 3] = 255;
        }
      }
    }
  }
}
function tilePaint() {
  const n = TILE, out = new Uint8Array(n * n * 4), dl = (a, b) => {
    const d2 = Math.abs(a - b);
    return d2 > n / 2 ? n - d2 : d2;
  }, sg = (a, b) => {
    let d2 = a - b;
    if (d2 > n / 2) d2 -= n;
    if (d2 < -n / 2) d2 += n;
    return d2;
  };
  const F = [[44, 40, 31, 0.2, 5], [150, 26, 25, 0.9, 6], [220, 74, 32, 0.5, 5], [106, 100, 33, 1.3, 6], [30, 140, 26, 0.1, 5], [180, 152, 34, 0.7, 5], [92, 188, 26, 0.4, 5], [30, 222, 28, 1.1, 6], [150, 226, 25, 0.2, 5], [236, 208, 25, 1.6, 6]];
  const L = [[86, 60, 0.7], [190, 40, 2.3], [70, 118, 2.5], [152, 78, 1], [140, 134, 0.3], [226, 120, 2], [60, 178, 1.2], [130, 184, 2.2], [200, 194, 0.6], [84, 232, 0.2], [190, 252, 1.4], [98, 16, 2], [4, 92, 1.5], [246, 24, 0.9], [2, 186, 0.6], [116, 250, 1]];
  const S = [];
  let k = 0;
  while (S.length < 230 && k < 6e3) {
    k++;
    const x = hash(k, 11) * n, y = hash(k, 29) * n;
    if (F.some((f) => Math.hypot(dl(x, f[0]), dl(y, f[1])) < f[2] * 0.62) || S.some((s) => Math.hypot(dl(x, s[0]), dl(y, s[1])) < 11.8)) continue;
    S.push([x, y]);
  }
  const st = new Float32Array(n), row = new Float32Array(n);
  for (let x = 0; x < n; x++) st[x] = 0.5 * noise(x / 4, 3, n / 4) + 0.3 * noise(x / 10.6667, 7, 24) + 0.2 * noise(x / 1.6, 5, 160);
  const near = Array.from({ length: 64 }, () => []);
  S.forEach((s, i) => {
    for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) if (dl(s[0], a * 32 + 16) < 48 && dl(s[1], b * 32 + 16) < 48) near[b * 8 + a].push(i);
  });
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let d1 = 1e9, d2 = 1e9;
      for (const i of near[(y >> 5) * 8 + (x >> 5)]) {
        const s = S[i], d3 = Math.hypot(dl(x, s[0]), dl(y, s[1]));
        if (d3 < d1) {
          d2 = d1;
          d1 = d3;
        } else if (d3 < d2) d2 = d3;
      }
      const w = 2.1 + 1.9 * noise(x / 32, y / 32, 8, 8), net = smooth(w + 1.3, w - 0.7, d2 - d1);
      let m = net, h = net * 0.5 * smooth(w + 1, 0, d2 - d1) + 0.1 * net;
      for (const [fx, fy, r, tn, pn] of F) {
        const dx = sg(x, fx), dy = sg(y, fy), d3 = Math.hypot(dx, dy);
        if (d3 > r + 3) continue;
        const q = (Math.atan2(dy, dx) + tn) * pn / (2 * Math.PI), f = (q - Math.round(q)) * 2, edge = r * (0.72 + 0.28 * Math.sqrt(Math.max(0, 1 - f * f))) * (1 - 0.34 * Math.abs(f) ** 5), t2 = d3 / edge;
        if (t2 > 1.09) continue;
        const cord = G(t2 - 0.93, 0.085), eyeR = d3 / r, gapq = smooth(0.8, 0.97, Math.abs(f)) * smooth(0.3, 0.5, t2) * smooth(0.98, 0.84, t2), body = smooth(1.05, 0.98, t2);
        const slot = smooth(0.55, 0.95, Math.cos(f * Math.PI * 2.5 + 1.2 * Math.sin(t2 * 5))) * smooth(0.36, 0.46, t2) * smooth(0.86, 0.76, t2) * (r > 27 ? 1 : 0.4);
        const mm = body * (1 - 0.95 * gapq) * (1 - 0.8 * G(eyeR - 0.27, 0.035)) * (1 - 0.9 * slot), hh = body * (0.42 + 0.5 * cord + 0.16 * Math.sqrt(Math.max(0, 1 - f * f)) + 0.14 * Math.cos(f * 9) * smooth(0.35, 0.6, t2) * smooth(0.95, 0.7, t2) + 0.45 * smooth(0.25, 0.1, eyeR)) * (1 - 0.7 * gapq);
        m = Math.max(mm, m * (1 - body));
        h = hh + h * (1 - body);
      }
      for (const [lx, ly, an] of L) {
        const dx = sg(x, lx), dy = sg(y, ly), c = Math.cos(an), s = Math.sin(an), a = (dx * c + dy * s) / 15, b = (-dx * s + dy * c) / (6.6 * Math.sqrt(Math.max(0.02, 1 - Math.min(1, a * a))));
        if (Math.abs(a) > 1.02 || Math.abs(b) > 1.15) continue;
        const body = smooth(1.12, 0.96, Math.abs(b)) * smooth(1.02, 0.95, Math.abs(a));
        m = Math.max(m, body);
        h = Math.max(h, body * (0.45 + 0.4 * G(Math.abs(b) - 0.85, 0.2) + 0.3 * G(b, 0.16)));
      }
      const o = (y * n + x) * 4;
      out[o] = 255 * Math.min(1, m);
      out[o + 1] = 255 * Math.min(1, h);
      row[x] = st[x];
      const v = 0.72 * row[x] + 0.28 * noise(x / 3.2, y / 42.6667, 80, 6);
      out[o + 2] = 255 * Math.min(1, Math.max(0, (v - 0.22) / 0.56));
      const u = (x % 64 - 32) / 32, vv = 1 - y / n, foot = 0.02 + 0.26 * (1 - Math.sqrt(Math.max(0, 1 - (u * 0.98) ** 2)));
      const e = (cx, cy, r) => {
        const d3 = Math.hypot((u - cx) * 1, (vv - cy) * 1.7) / r;
        return [smooth(1, 0.86, d3), G(d3 - 1.18, 0.16)];
      }, E = [e(0, 0.36, 0.25), e(-0.55, 0.56, 0.15), e(0.55, 0.56, 0.15), e(-0.98, 0.42, 0.13), e(0.98, 0.42, 0.13), e(0, 0.7, 0.13)];
      let bm = 1, bh = 0.35 + 0.5 * G(vv - foot - 0.07, 0.05) + 0.55 * G(vv - 0.88, 0.05);
      for (const [hole, rim] of E) {
        bm *= 1 - hole;
        bh += 0.4 * rim;
      }
      out[o + 3] = 255 * Math.min(1, bm * (0.45 + 0.55 * Math.min(1, bh)));
    }
  }
  return out;
}
var done = Promise.resolve();

// ../../../../../../../home/user/Claude/.claude/worktrees/luna/top-speed-ultra/src/onfoot/blocky/luna-body.ts
var TONES = { skin: 14194032, lace: 15720911, lining: 13214335, satin: 15259588, pearl: 14732987, sole: 10512442, gold: 14263361, nails: 15778736 };
var TAU = Math.PI * 2;

// paint.ts
var import_node_fs = require("fs");
var d = new Uint8Array(PAGE.w * PAGE.h * 4);
var t = performance.now();
for (const _ of pagePaint(d, TONES.skin)) ;
console.log("page", Math.round(performance.now() - t));
t = performance.now();
var l = tilePaint();
console.log("tile", Math.round(performance.now() - t));
(0, import_node_fs.writeFileSync)(process.argv[2] + "page.raw", d);
(0, import_node_fs.writeFileSync)(process.argv[2] + "tile.raw", l);
