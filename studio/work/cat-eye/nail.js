/* The nails: gel lacquer drawn by the graphics chip, or by the 2D canvas when there is none.

     Nails.nailsOf(set, space)        a set of nails as plain numbers: where each one lies, how long, what is on it
     Nails.shadow(canvas, nails, o)   the soft shadows under them, on a 2D canvas of its own
     Nails.surface(canvas)            the moving one. .show(nails, ground, tilt). null without WebGL
     Nails.draw(canvas, set, o)       a finished still of any set, at any size -> Promise

   A set is what is written down about it and nothing else:
     { length: "own" | "short" | "medium" | "long", shape: "almond" | "oval" | "square" | "coffin",
       color: "Peacock", nails: { "l-ring": "pearls" }, colors: { "l-ring": "Black" }, grownMm: 2 } */
(function (root) {
  "use strict";

  const MOST = 10;                                   // nails in one drawing
  const KIND = { solid: 0, "cat-eye": 1, chrome: 2, sheer: 3 };
  const ART = { french: 1, line: 2, pearls: 3 };
  const FINGERS = ["pinky", "ring", "middle", "index", "thumb"];

  /* How a file leaves each shape: width left at the tip, where the sides start to come in, how deep the end is
     rounded (in half widths) and how round. */
  const SHAPES = { almond: [0.66, 0.16, 1.30, 1.95], oval: [0.86, 0.40, 1.05, 2.0], square: [0.95, 0.40, 0.20, 2.4], coffin: [0.50, 0.30, 0.13, 2.2],
    flat: [1, 0.5, 0.02, 2.2] };                      // flat is only for baking the pictures of the 2D version

  /* One hand as it lies on the table, 390 units wide: base of the nail x, y, how far it leans, half its width,
     and how long it is next to the middle one. */
  const HAND = [[43, 404, -0.15, 25.5, 0.79], [115, 352, -0.07, 32.5, 0.955], [192, 338, 0, 34.5, 1], [266, 353, 0.065, 32.5, 0.95], [337, 436, 0.21, 38, 0.82]];
  const REACH = { own: 84, short: 128, medium: 172, long: 216 };   // the middle nail. 44 units are a quarter inch, so the drawing and the millimeters agree
  const PER_MM = 6.9;

  const FRAGMENT = `
uniform int uMany;
uniform vec4 uNail[10];    // base x, y, lean, half width
uniform vec4 uForm[10];    // length, kind, art, grown out
uniform vec4 uShape[10];
uniform vec4 uLine[10];    // the metal: angle, offset, bend, strength
uniform vec3 uGel[10], uMetal[10];
uniform vec3 uGround;      // her skin, which every nail mirrors a little
uniform vec2 uTilt;

// half the width of nail i, v above its base
float halfWidth(float v, int i) {
  float w = uNail[i].w, L = uForm[i].x; vec4 f = uShape[i];
  if (v <= 0. || v >= L) return 0.;
  float base = .9 * w, a = 1.;
  if (v < base) a = pow(max(0., 1. - pow((base - v) / base, 2.2)), .4545);
  float s = clamp((v / L - f.y) / (1. - f.y), 0., 1.);
  float side = mix(1., f.x, pow(s, 1.55)) * mix(.955, 1., smoothstep(0., .42 * L, v));
  float cap = f.z * w, b = 1.;
  if (v > L - cap) b = pow(max(0., 1. - pow((v - L + cap) / cap, max(f.w, 2.15))), 1. / f.w);
  return w * a * side * b;
}
float edgeOf(vec2 q, int i) {                        // distance to the outline, negative inside
  float L = uForm[i].x, v = clamp(q.y, .3, L - .3);
  float a = halfWidth(v, i), g = (halfWidth(min(v + .35, L - .02), i) - halfWidth(max(v - .35, .02), i)) / .7;
  float over = max(-q.y, q.y - L);
  return over > 0. ? length(vec2(max(abs(q.x) - a, 0.), over)) : (abs(q.x) - a) / sqrt(1. + g * g);
}
float height(vec2 q, int i) {                        // a barrel across, a low arch along
  float w = uNail[i].w, L = uForm[i].x, a = halfWidth(clamp(q.y, .05, L - .05), i);
  if (a < .01) return 0.;
  float s = clamp(abs(q.x) / a, 0., 1.);
  return .56 * w * pow(a / w, .72) * pow(max(0., 1. - pow(s, 2.25)), .62) - .2 * w * pow(abs(q.y / L - .46) * 1.7, 2.2);
}

// The studio, by the slope of what mirrors it. x to the right, y up.
float strip(vec2 m) {                                // the long lamp on the left. The coat is never quite flat, so its edge wavers
  float x = m.x + .05 * sin(m.y * 2.3 + .6), w = mix(.115, .075, smoothstep(-.3, .6, m.y)), d = x + .56;
  float b = d > 0. ? 1. - smoothstep(w - .03, w + .03, d) : 1. - smoothstep(w - .05, w + .05, -d);
  return b * mix(1., .62, clamp((d + w) / (2. * w), 0., 1.)) * smoothstep(-.95, -.35, m.y) * (1. - smoothstep(.05, .95, m.y)) * (.62 + .38 * smoothstep(-.7, .1, m.y));
}
float window_(vec2 m) { return smoothstep(-.95, -.62, m.x) * (1. - smoothstep(-.5, .42, m.x)) * smoothstep(-1.1, -.1, m.y) * (1. - smoothstep(.5, 1.7, m.y)); }
float door(vec2 m) { return smoothstep(.62, .95, m.x) * (1. - smoothstep(1., 1.45, m.x)) * smoothstep(-.7, .1, m.y) * (1. - smoothstep(.15, .9, m.y)); }
float ceiling(vec2 m) {
  vec2 d = abs(m - vec2(-.1, 1.25)) - vec2(.26, .16);
  return (1. - smoothstep(-.1, .1, d.x)) * (1. - smoothstep(-.1, .1, d.y));
}
vec3 room(vec2 m) {
  float far = length(m * vec2(1., .9));
  vec3 wall = mix(vec3(.10, .095, .09), vec3(.95, .94, .92), smoothstep(-.25, .95, m.y + .16 * sin(m.x * 2.6 + .4)));
  wall += .55 * window_(m) + 5. * strip(m) + 1.6 * door(m) + 2. * ceiling(m);
  return mix(wall, uGround * .5 + .02, smoothstep(1.15, 2.1, far + .35 * smoothstep(.2, -1., m.y)));
}
vec3 mirror(vec2 m) {                                // chrome: the same room, sharp. Bright above, a dark horizon, her hand below
  float hz = m.y * .62 + m.x * .80 + .07 * sin(m.x * 3.1 + m.y * 2.);
  float sky = smoothstep(-.02, .05, hz);
  vec3 up = mix(vec3(.36, .37, .39), vec3(1.02, 1.01, .99), smoothstep(.02, .62, hz));
  vec3 down = mix(vec3(.018, .017, .018), mix(uGround, vec3(.5), .35) * 1.0 + .10, smoothstep(-.05, -.85, hz));
  vec3 c = mix(down, up, sky);
  c = mix(c, vec3(1.25), smoothstep(-.80, -.72, m.x) * (1. - smoothstep(-.47, -.42, m.x)) * smoothstep(-1.2, -.5, m.y));
  c *= 1. - .82 * smoothstep(.80, .92, m.x) * (1. - smoothstep(1.15, 1.5, m.x));
  c += .9 * smoothstep(1.35, 1.6, m.x) * (1. - smoothstep(1.9, 2.5, m.x)) * .4;
  return c;
}

vec3 lacquer(vec2 q, int i) {
  float w = uNail[i].w, L = uForm[i].x, grown = uForm[i].w, lean = uNail[i].z;
  int kind = int(uForm[i].y + .5), art = int(uForm[i].z + .5);
  float e = .55;
  vec3 n = normalize(vec3(height(q - vec2(e, 0.), i) - height(q + vec2(e, 0.), i), height(q - vec2(0., e), i) - height(q + vec2(0., e), i), 2. * e));
  // a hand laid this coat on: it is never perfectly flat
  float fi = float(i);
  vec2 hand = (vec2(noise(q * .045 + fi * 7.), noise(q * .045 + 31. + fi * 5.)) - .5) * .075 + (vec2(noise(q * .13 + 9.), noise(q * .13 + 3.)) - .5) * .018;
  n = normalize(vec3(n.xy + hand * n.z * (kind == 2 ? .55 : 1.), n.z));
  vec2 s = n.xy / max(n.z, .12);
  float c = cos(lean), sn = sin(lean);
  vec2 m = vec2(c * s.x + sn * s.y, c * s.y - sn * s.x) + uTilt;
  m += vec2(sin(fi * 2.9 + 1.), cos(fi * 1.7)) * vec2(.06, .08);      // no two lie quite level
  float edge = 1. - n.z, inside = clamp(-edgeOf(q, i) / (w * .34), 0., 1.);
  float key = clamp(dot(normalize(vec3(m, 1.)), vec3(-.453, .511, .741)), 0., 1.), lit = .30 + .86 * key, gloss = 1.;
  vec3 a = uGel[i], b = uMetal[i], col;
  vec2 k = vec2(q.x, q.y - L * .5) / w;

  if (kind == 1) {                                   // cat eye: the metal lies in a line under clear gel
    float th = uLine[i].x; vec2 along = vec2(cos(th), sin(th));
    vec2 kp = k * mix(1., .93, n.z);
    float al = dot(kp, along), d = dot(kp, vec2(-along.y, along.x)) - uLine[i].y + uLine[i].z * al * al + (noise(q * .1 + fi * 13.) - .5) * .05;
    float core = exp(-d * d / .0065), body = exp(-d * d / .085), wide = 1. / (1. + d * d * 3.4);
    float flakes = 0., glints = 0.;                  // three sizes of flake, each a tiny mirror with its own tilt
    for (int z = 0; z < 3; z++) {
      float size = z == 0 ? 1.05 : (z == 1 ? 1.75 : 2.9);
      vec2 g = mat2(.819, .574, -.574, .819) * q * size + float(z) * 17.3 + fi * 41., cell = floor(g);
      vec2 r = vec2(hash(cell), hash(cell + 37.)), r2 = vec2(hash(cell + 71.), hash(cell + 113.));
      float turn = .5 + .5 * sin(r.x * 6.283 + (uLine[i].y * 9. + th * 3.) * (r.y - .5) * 3.);
      float speck = 1. - smoothstep(.12, .52, length((fract(g) - .5 - (r2 - .5) * .5) * vec2(1., .75 + r.y * .6)));
      flakes += speck * turn * turn * (z == 0 ? .55 : (z == 1 ? .45 : .38));
      glints += speck * step(.955, r2.x) * turn * turn * turn;
    }
    float under = pow(n.z, 1.15), power = uLine[i].w;
    float amount = (1.75 * core * (.42 + 1.25 * flakes) + .8 * body * (.2 + 1.35 * flakes) + .34 * wide * wide * (.3 + 1.25 * flakes))
      * (1. - .42 * exp(-pow((abs(d) - .44) / .16, 2.))) * under * power;
    b = mix(b, vec3(dot(b, vec3(.25, .6, .15))), .22);
    col = a * (.38 + .85 * lit) * mix(.52, 1.05, inside) * mix(.72, 1.25, smoothstep(1.6, 0., abs(d)));
    col += b * amount * .92 * (.65 + .75 * key) + mix(b, vec3(1.), .62) * core * under * power * (.18 + .62 * flakes) * .75;
    col += mix(b, vec3(1.), .5) * glints * (.1 + 1.5 * body) * under * .55;
  } else if (kind == 2) {
    vec3 r = mirror(m * 1.02);
    col = r * mix(a, b, clamp(r.g * .95 - .05, 0., 1.)) + a * .012;
    gloss = .12;
  } else {
    col = pow(max(a, vec3(.0008)), vec3(1.16 + .42 * edge + .2 * (1. - inside))) * lit * mix(.92, 1., inside);
    col += a * .1 * smoothstep(.9, -.6, m.y) * vec3(1., .9, .8);
    if (kind == 3) {                                 // sheer: her own nail shows through
      vec3 bed = mix(uGround, vec3(.86, .60, .53), .55);
      bed = mix(bed, vec3(.93, .80, .76), .38 * (1. - smoothstep(.62, .70, length(vec2(k.x * .95, q.y / w)))));
      col = mix(bed * lit, col, b.x);
    }
  }

  if (art == 1) {                                    // French edge: a smile line painted by hand
    float smile = L - w * .95 + w * .62 * k.x * k.x;
    col = mix(col, vec3(.90, .86, .80) * lit, smoothstep(-.7, .7, q.y - smile)); gloss = 1.;
  }
  if (art == 2) {                                    // a fine line, two pulls of a striping brush
    float y = q.y / L, bend = 1. - .25 * y;
    float one = abs(k.x - .52 * sin(y * 5.2 + .5) * bend), two = abs(k.x - .52 * sin(y * 5.2 + .92) * bend + .1), thick = .052 + .03 * sin(y * 9. + 1.);
    float on = max(1. - smoothstep(thick - .018, thick + .018, one * .86), 1. - smoothstep(.022, .045, two * .86));
    col = mix(col, vec3(.93, .72, .42) * (.35 + 1.5 * pow(clamp(.5 + .5 * sin(y * 9. + m.x * 3.), 0., 1.), 2.)) + .5 * strip(m), on);
  }
  vec3 pearl = vec3(0.); float isPearl = 0.;
  if (art == 3) for (int z = 0; z < 5; z++) {        // five half pearls along the base
    float t = (float(z) - 2.) * .5, r = z == 2 ? .15 : (z == 1 || z == 3 ? .118 : .09);
    vec2 at = vec2(k.x, q.y / w) - vec2(sin(t) * .6, 1. - cos(t) * .58);
    col *= 1. - .55 * (1. - smoothstep(r * .7, r * 1.75, length(at - vec2(.035, -.05))));
    float on = 1. - smoothstep(r - 1. / w / uDpr, r + .6 / w / uDpr, length(at));
    if (on > 0.) {
      vec2 u = at / r; float zz = sqrt(max(0., 1. - dot(u, u)));
      float p = clamp(dot(vec3(u, zz), vec3(-.462, .554, .693)), 0., 1.), spark = 1. - smoothstep(.1, .34, length(u - vec2(-.34, .4)));
      vec3 lustre = mix(vec3(.40, .31, .27), vec3(.93, .87, .80), pow(p * .85 + .15, 1.1)) + vec3(.05, 0., .06) * pow(1. - zz, 1.5) + uGround * .18 * smoothstep(.2, -1., u.y);
      pearl = mix(pearl, lustre + 1.1 * spark * spark, on); isPearl = max(isPearl, on);
    }
  }
  if (grown > .1) {                                  // grown out: her own nail at the base, and the step up to the gel
    float gv = q.y - grown - (.8 * w - sqrt(max(0., .64 * w * w - pow(min(abs(q.x), .8 * w), 2.)))), bare = 1. - smoothstep(-.6, .6, gv);
    vec3 bed = mix(mix(uGround, vec3(.84, .56, .48), .55), vec3(.90, .76, .70), .45 * (1. - smoothstep(.44, .52, length(vec2(k.x * .9, q.y / w - .05))))) * lit;
    col = mix(col, bed, bare) * (1. - .35 * exp(-pow((gv + 1.4) / 1.3, 2.))) + exp(-pow((gv - .8) / 1.1, 2.)) * .1 * key;
    gloss = mix(gloss, .42, bare);
  }

  // the top coat
  float fr = .045 + .955 * pow(edge, 5.);
  vec3 shine = vec3(1., .985, .965) * fr * (30. * strip(m) + .2 * window_(m) + 1.1 * smoothstep(.34, 0., abs(m.x + .56)) * smoothstep(-.8, -.3, m.y) * (1. - smoothstep(.1, .9, m.y)));
  shine += mix(vec3(1.), uGround * 3., .45) * door(m) * 2.3 * fr + 14. * ceiling(m) * fr + (kind == 2 ? vec3(0.) : room(m) * fr * .55);
  col = (col + shine * gloss) * mix(.8, 1., clamp(-edgeOf(q, i) / 1.7, 0., 1.)) + uGround * .16 * edge * edge * smoothstep(.1, -.8, m.y);
  return max(mix(col, pearl, isPearl), 0.);
}

void main() {
  vec2 p = uv * uSize; o = vec4(0.);
  for (int i = 0; i < uMany; i++) {
    float w = uNail[i].w, L = uForm[i].x, c = cos(uNail[i].z), s = sin(uNail[i].z);
    vec2 r = p - uNail[i].xy, q = vec2(c * r.x + s * r.y, s * r.x - c * r.y);
    if (abs(q.x) > w + 2. || q.y < -2. || q.y > L + 2.) continue;
    float d = edgeOf(q, i), cover = clamp(.5 - d * uDpr, 0., 1.);
    if (cover <= 0.) continue;
    if (d > -.6) { float a = halfWidth(clamp(q.y, .6, L - .6), i); q = vec2(clamp(q.x, -a + .6, a - .6), clamp(q.y, .9, L - .9)); }
    vec3 l = lacquer(q, i) * 1.08;
    l = clamp(l * (1. + l * .42) / (1. + l * .72), 0., 1.);
    l = dither(mix(l * 12.92, 1.055 * pow(l, vec3(1. / 2.4)) - .055, step(.0031308, l)));
    o = vec4(l * cover + o.rgb * (1. - cover), cover + o.a * (1. - cover));
  }
}`;

  // ---- colors

  function linear(hex) {
    return [1, 3, 5].map(function (at) {
      const c = parseInt(hex.slice(at, at + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
  }
  let byName = null;
  function paint(name) {                             // a color of the rack, ready for the shader. An unknown name is drawn as the first one
    if (!byName) {
      byName = new Map();
      ((root.SHOP && root.SHOP.colors) || []).forEach(function (c, at) {
        byName.set(c.name, { name: c.name, at: at, kind: KIND[c.family], family: c.family, a: linear(c.gel), css: c.gel, light: c.light || c.gel,
          b: c.family === "sheer" ? [c.cover, 0, 0] : linear(c.light || c.gel) });
      });
    }
    return byName.get(name) || byName.values().next().value;
  }

  // ---- a set as numbers

  function reach(length) { return REACH[length] || REACH.medium; }

  /* space: { side: "l" | "r", x, y, unit, hand }. x, y: where unit 0, 0 of the hand goes. The right hand is the left one turned over. */
  function nailsOf(set, space) {
    const at = space || {}, unit = at.unit || 1, side = at.side || "l", flip = side === "r", wide = at.wide || 390;
    const L = reach(set.length), art = set.nails || {}, own = set.colors || {};
    return (at.hand || HAND).map(function (h, i) {
      const id = side + "-" + FINGERS[i];
      return {
        id: id, x: (at.x || 0) + (flip ? wide - h[0] : h[0]) * unit, y: (at.y || 0) + h[1] * unit, lean: flip ? -h[2] : h[2], w: h[3] * unit,
        L: L * h[4] * unit, shape: set.shape || "almond", paint: paint(own[id] || set.color), art: ART[art[id]] || 0,
        grown: (set.grownMm || 0) * PER_MM * unit, turn: 0.6, shift: (i % 3 - 1) * 0.06, bend: 0.08, power: 1.1
      };
    });
  }

  function uniforms(nails, ground, tilt) {
    const four = function (fn, n) {
      const out = new Float32Array(MOST * n);
      nails.forEach(function (nail, i) { out.set(fn(nail), i * n); });
      return out;
    };
    return {
      uMany: nails.length, uGround: linear(ground), uTilt: tilt || [0, 0],
      uNail: four(function (n) { return [n.x, n.y, n.lean, n.w]; }, 4),
      uForm: four(function (n) { return [n.L, n.paint.kind, n.art, n.grown || 0]; }, 4),
      uShape: four(function (n) { return SHAPES[n.shape] || SHAPES.almond; }, 4),
      uLine: four(function (n) { return [n.turn, n.shift, n.bend, n.power]; }, 4),
      uGel: four(function (n) { return n.paint.a; }, 3),
      uMetal: four(function (n) { return n.paint.b; }, 3)
    };
  }

  // ---- the outline again, for shadows, for touch and for the 2D version

  function halfWidth(n, v) {
    const f = SHAPES[n.shape] || SHAPES.almond, w = n.w, L = n.L;
    if (v <= 0 || v >= L) return 0;
    const base = 0.9 * w, cap = f[2] * w;
    const a = v < base ? Math.pow(1 - Math.pow((base - v) / base, 2.2), 1 / 2.2) : 1;
    const s = Math.min(1, Math.max(0, (v / L - f[1]) / (1 - f[1])));
    const t = Math.min(1, v / (0.42 * L));
    const b = v > L - cap ? Math.pow(Math.max(0, 1 - Math.pow((v - L + cap) / cap, Math.max(f[3], 2.15))), 1 / f[3]) : 1;
    return w * a * (1 + (f[0] - 1) * Math.pow(s, 1.55)) * (0.955 + 0.045 * t * t * (3 - 2 * t)) * b;
  }
  function trace(x, n) {                             // the outline as a path, base at 0, 0, tip up
    const steps = 48;
    x.beginPath();
    x.moveTo(0, 0);
    for (let i = 1; i < steps; i += 1) { const v = n.L * (0.5 - 0.5 * Math.cos(Math.PI * i / steps)); x.lineTo(halfWidth(n, v), -v); }
    x.lineTo(0, -n.L);
    for (let i = steps - 1; i > 0; i -= 1) { const v = n.L * (0.5 - 0.5 * Math.cos(Math.PI * i / steps)); x.lineTo(-halfWidth(n, v), -v); }
    x.closePath();
  }
  function hit(nails, px, py, slack) {
    return nails.find(function (n) {
      const dx = px - n.x, dy = py - n.y, c = Math.cos(n.lean), s = Math.sin(n.lean), u = c * dx + s * dy, v = s * dx - c * dy;
      return Math.abs(u) < n.w + slack && v > -slack && v < n.L + slack;
    }) || null;
  }

  function size(canvas, w, h, dpr) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const x = canvas.getContext("2d");
    x.setTransform(W / w, 0, 0, H / h, 0, 0);
    return x;
  }

  /* Three soft shadows for each nail: where it touches, where the tip stands off the hand, and the room's own.
     The shape itself is drawn far outside the canvas, so only its shadow lands. */
  function shade(x, nails, ground, dpr) {
    const g = linear(ground).map(function (c) { return Math.round(255 * Math.pow(c * 0.10, 1 / 2.4)); }).join(",");
    const FAR = 4000;
    x.save();
    x.fillStyle = "#000";
    nails.forEach(function (n) {
      const u = Math.min(1.6, n.w / 34);
      [[0.5, 1, 3, 0.55], [4, 6.5, 9, 0.34], [9, 15, 26, 0.30]].forEach(function (s) {
        x.save();
        x.shadowColor = "rgba(" + g + "," + s[3] + ")";
        x.shadowBlur = s[2] * u * dpr;
        x.shadowOffsetX = (FAR + s[0] * u) * dpr;
        x.shadowOffsetY = s[1] * u * dpr;
        x.translate(n.x - FAR, n.y);
        x.rotate(n.lean);
        trace(x, n);
        x.fill();
        x.restore();
      });
    });
    x.restore();
  }
  function shadow(canvas, nails, o) {
    const dpr = Math.min(1.5, root.devicePixelRatio || 1), x = size(canvas, o.w, o.h, dpr);
    x.clearRect(0, 0, o.w, o.h);
    shade(x, nails, o.ground, dpr);
  }

  // ---- the graphics chip

  function surface(canvas, dpr) {
    const kit = root.CoreKit && root.CoreKit.gl(canvas, { fragment: FRAGMENT, values: { uMany: 0 }, dpr: dpr || 2 });
    if (!kit) return null;
    return {
      show: function (nails, ground, tilt) { kit.set(uniforms(nails, ground, tilt)); },
      now: function () { kit.draw(); },
      destroy: function () { kit.destroy(); }
    };
  }

  /* Stills come off one hidden surface, which is let go a little after the last one. */
  const BENCH = [820, 620];
  let bench = null, away = 0;
  function still(nails, ground, w, h, tilt) {
    if (bench === null) {
      const c = root.document.createElement("canvas");
      c.width = BENCH[0]; c.height = BENCH[1];
      // it is never on the page, so it has no size of its own, and would be measured by its pixels, twice as many each time
      Object.defineProperties(c, { clientWidth: { value: BENCH[0] }, clientHeight: { value: BENCH[1] } });
      const s = surface(c);
      bench = s ? { canvas: c, surface: s } : false;
    }
    if (!bench) return null;
    root.clearTimeout(away);
    away = root.setTimeout(function () { if (bench) { bench.surface.destroy(); bench = null; } }, 6000);
    bench.surface.show(nails, ground, tilt);
    bench.surface.now();
    return bench.canvas;
  }

  // ---- without it: pictures of the lacquer, laid row by row into the same outline

  const SKINS = {};
  const CELL = [96, 300];
  function skinOf(family) {
    if (!SKINS[family]) {
      const img = new root.Image();
      img.src = "img/gel-" + family + ".webp";
      SKINS[family] = img.decode().then(function () { return img; });
    }
    return SKINS[family];
  }
  function flat(x, nails, ground) {
    const families = Array.from(new Set(nails.map(function (n) { return n.paint.family; })));
    return Promise.all(families.map(skinOf)).then(function (images) {
      nails.forEach(function (n) {
        const img = images[families.indexOf(n.paint.family)];
        const first = root.SHOP.colors.findIndex(function (c) { return c.family === n.paint.family; }), at = n.paint.at - first;
        const sx = (at % 12) * CELL[0], sy = Math.floor(at / 12) * CELL[1], step = 0.5;
        const round = 0.55 * n.w, low = halfWidth(n, round);          // under this the picture is cut round, not squeezed to a point
        x.save();
        x.translate(n.x, n.y);
        x.rotate(n.lean);
        x.save();
        trace(x, n);
        x.clip();
        for (let v = 0; v < n.L; v += step) {
          const a = Math.max(v < round ? low : 0, halfWidth(n, v + step / 2)) + 0.6;
          x.drawImage(img, sx + 1, sy + CELL[1] - 1 - (v / n.L) * (CELL[1] - 3), CELL[0] - 2, 1, -a, -v - step, a * 2, step + 0.4);
        }
        decorate(x, n, ground);
        x.restore();
        trace(x, n);
        x.strokeStyle = "rgba(20,8,4,.28)";
        x.lineWidth = 1;
        x.stroke();
        x.restore();
      });
    });
  }
  function decorate(x, n, ground) {
    const w = n.w, L = n.L;
    if (n.art === ART.french) {
      x.beginPath();
      x.moveTo(-w, -L + w * 0.33);
      x.quadraticCurveTo(0, -L + w * 1.57, w, -L + w * 0.33);
      x.lineTo(w, -L - 2); x.lineTo(-w, -L - 2);
      x.fillStyle = "rgba(246,240,230,.94)";
      x.fill();
    }
    if (n.art === ART.line) {
      [[0.5, 0, 0.10], [0.92, 0.1, 0.05]].forEach(function (s) {
        x.beginPath();
        for (let y = 0; y <= 1.001; y += 0.05) x.lineTo((0.52 * Math.sin(y * 5.2 + s[0]) * (1 - 0.25 * y) - s[1]) * w, -y * L);
        x.strokeStyle = "#e6c386"; x.lineWidth = s[2] * w; x.stroke();
      });
    }
    if (n.art === ART.pearls) {
      [0, 1, 2, 3, 4].forEach(function (z) {
        const t = (z - 2) * 0.5, r = [0.09, 0.118, 0.15, 0.118, 0.09][z] * w, px = Math.sin(t) * 0.6 * w, py = -(1 - Math.cos(t) * 0.58) * w;
        const g = x.createRadialGradient(px - r * 0.34, py - r * 0.4, r * 0.05, px, py, r);
        g.addColorStop(0, "#fff"); g.addColorStop(0.35, "#efe5da"); g.addColorStop(1, "#8d776c");
        x.beginPath(); x.arc(px, py, r, 0, 7); x.fillStyle = g; x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = r; x.shadowOffsetY = r * 0.4; x.fill();
      });
    }
    if (n.grown > 0.1) {
      x.beginPath();
      x.moveTo(-w, 2); x.lineTo(-w, -n.grown - 0.8 * w); x.quadraticCurveTo(0, -n.grown + 0.5 * w, w, -n.grown - 0.8 * w); x.lineTo(w, 2);
      const bed = linear(ground).map(function (c, i) { return Math.round(255 * Math.pow(c * 0.45 + [0.84, 0.56, 0.48][i] * 0.5, 1 / 2.4)); });
      x.fillStyle = "rgb(" + bed.join(",") + ")"; x.fill();
    }
  }

  /* Any set, at any size, as a finished still. The canvas keeps the size its style gives it.
       o: { ground, sides: ["l"], w, h, pad, turns: [five angles] } */
  function draw(canvas, set, o) {
    const opts = o || {}, ground = opts.ground || "#7b4730", sides = opts.sides || ["l"];
    const w = opts.w || canvas.clientWidth || 320, h = opts.h || canvas.clientHeight || 240, dpr = Math.min(2, root.devicePixelRatio || 1);
    const tall = 436 - 338 + reach(set.length) + 48, gap = 24, wide = 412 * sides.length + gap * (sides.length - 1);
    const unit = Math.min(w / wide, h / tall), left = (w - wide * unit) / 2, top = (h - tall * unit) / 2 - (338 - reach(set.length) - 8) * unit;
    const nails = [].concat.apply([], sides.map(function (side, i) {
      return nailsOf(set, { side: side, unit: unit, x: left + (4 + i * (412 + gap)) * unit, y: top });
    }));
    nails.forEach(function (n, i) { n.turn = opts.turns ? opts.turns[i % 5] : 0.5 + 0.18 * (i % 5); });
    return lay(canvas, nails, { w: w, h: h, ground: ground, dpr: dpr, tilt: [0.02, -0.02] });
  }
  /* A gift card: one nail lying on its side. */
  function card(canvas, name, ground) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const n = { x: w * 0.055, y: h * 0.48, lean: Math.PI / 2, w: h * 0.42, L: w * 0.88, shape: "almond", paint: paint(name), art: 0, grown: 0, turn: 1.25, shift: 0.1, bend: 0.03, power: 1.05, id: "card" };
    // the mirror of Champagne is tipped, so its dark horizon lies under the words
    return lay(canvas, [n], { w: w, h: h, ground: ground, dpr: Math.min(2, root.devicePixelRatio || 1), tilt: name === "Champagne" ? [0, 0.6] : [0, 0] });
  }
  function lay(canvas, nails, o) {                   // shadows, then nails, on one 2D canvas
    const scale = Math.min(1, BENCH[0] / o.w, BENCH[1] / o.h);
    const x = size(canvas, o.w, o.h, o.dpr);
    x.clearRect(0, 0, o.w, o.h);
    shade(x, nails, o.ground, o.dpr);
    const on = still(nails.map(function (n) {
      return scale === 1 ? n : Object.assign({}, n, { x: n.x * scale, y: n.y * scale, w: n.w * scale, L: n.L * scale, grown: (n.grown || 0) * scale });
    }), o.ground, o.w, o.h, o.tilt);
    if (!on) return flat(x, nails, o.ground);
    const k = on.width / BENCH[0] * scale;
    x.drawImage(on, 0, 0, o.w * k, o.h * k, 0, 0, o.w, o.h);
    return Promise.resolve();
  }

  // ---- the rack: eighty tips standing on edge, copied from one picture. The ones near the finger come up and turn to her

  const TIP = [88, 216], ACROSS = 20;
  /* at: where the finger is, 0 to the number of tips. o: { pad, spread, many } */
  function rack(canvas, picture, at, o) {
    const w = o.w || canvas.clientWidth, h = o.h || canvas.clientHeight, x = size(canvas, w, h, Math.min(2, root.devicePixelRatio || 1));
    x.clearRect(0, 0, w, h);
    const many = o.many, pad = o.pad, span = w - pad * 2, k = h / 136, turn = o.spread, px = pad + at / many * span;
    const room = function (i) { return 1 + (o.swell || 6.2) * Math.exp(-Math.pow((i + 0.5 - at) / turn, 2)); };
    const here = Math.min(many - 1, Math.floor(at)), part = at - here, place = [];
    let left = 0, right = 0;
    for (let i = here; i >= 0; i -= 1) { const g = room(i), use = i === here ? part : 1; place[i] = -(left + g * use / 2) + (i === here ? g * (1 - part) / 2 : 0); left += g * use; }
    right = room(here) * (1 - part);
    for (let i = here + 1; i < many; i += 1) { const g = room(i); place[i] = right + g / 2; right += g; }
    const leftUnit = left ? (px - pad) / left : 0, rightUnit = right ? (pad + span - px) / right : 0;
    Array.from({ length: many }, function (_, i) { return i; })
      .sort(function (a, b) { return Math.abs(b + 0.5 - at) - Math.abs(a + 0.5 - at); })
      .forEach(function (i) {
        const away = i + 0.5 - at, near = Math.exp(-Math.pow(away / (turn * 0.85), 2)), scale = (0.60 + 0.42 * near) * k;
        x.save();
        x.translate(px + place[i] * (i <= here ? leftUnit : rightUnit), h - (8 + 19 * near) * k);
        x.rotate(Math.max(-0.16, Math.min(0.16, away * 0.03)) * near * 0.9);
        x.scale(scale, scale);
        x.drawImage(picture, (i % ACROSS) * TIP[0], Math.floor(i / ACROSS) * TIP[1], TIP[0], TIP[1], -22, -100, 44, 108);
        x.restore();
      });
  }

  const TONES = ["#efcdb4", "#dcab86", "#bd8460", "#7b4730", "#5a3222", "#3c2118"];     // her skin, and the ground of every page

  root.Nails = { TONES: TONES, card: card, rack: rack, TIP: TIP, ACROSS: ACROSS, FINGERS: FINGERS, HAND: HAND, SHAPES: SHAPES, ART: ART, KIND: KIND, CELL: CELL, nailsOf: nailsOf, reach: reach, paint: paint,
    halfWidth: halfWidth, hit: hit, size: size, shadow: shadow, shade: shade, surface: surface, draw: draw, lay: lay, linear: linear };
})(window);
