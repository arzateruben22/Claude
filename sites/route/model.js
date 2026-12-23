/* The living model: the coast, the road and the week of the flat map, built small and lit by one evening sun.

   coast.js works out the two lines and hands them over, and everything here follows from them. Every point of the sea
   knows how far it is from the shore, so the waves bend with the beach. The houses stand in blocks between the side
   streets, and each day has a side street that leads to its name. The van drives to the day that was opened, and pulls
   into a driveway at the time that was picked.

   One canvas behind the words, WebGL 2, no library. Where that can't run the flat map stays. The things that stand on
   the coast are rendered once, by tools/town.py; tools/towebp.py writes the list of where each one is on the sheet. */
(function (root) {
  "use strict";

  /* sheet */ const SHEET = {"size":[2048,1224],"bridge":[0,0,159,447,53,149,14.5,64.5],"c0":[334,1088,88,53,22.0,13.25,11.0,6.62],"c1":[432,1088,88,54,22.69,13.92,11.34,6.96],"c2":[530,1088,88,53,22.0,13.25,11.0,6.62],"c3":[628,1088,88,56,19.25,12.25,9.62,6.12],"c4":[726,1088,88,54,22.69,13.92,11.34,6.96],"c5":[824,1088,88,56,19.25,12.25,9.62,6.12],"c6":[922,1088,88,56,19.25,12.25,9.62,6.12],"court":[1128,1002,72,54,24,18,10.5,7.5],"harbor":[159,0,249,294,83,98,73.5,47.5],"jet":[188,1088,136,125,41.29,37.95,20.64,18.97],"jetty":[0,1002,288,76,96,25.5,86.5,11.0],"light":[582,873,123,120,41,40,12.5,12.5],"lookout":[1200,1002,66,48,22,16,5.5,4.5],"m0":[1008,732,214,136,71.5,45.5,32.0,19.0],"m1":[1222,732,214,136,71.5,45.5,32.0,19.0],"m2":[1437,732,214,136,71.5,45.5,32.0,19.0],"mole":[705,873,603,102,201,34,90.5,9.5],"motor":[999,1002,129,57,43,19,32.5,9.5],"n0":[1899,0,126,141,42,47,16.5,19.5],"n1":[1320,447,126,141,42,47,16.5,19.5],"n10":[504,591,126,141,42,47,16.5,19.5],"n11":[630,591,126,141,42,47,16.5,19.5],"n12":[756,591,126,141,42,47,16.5,19.5],"n13":[882,591,126,141,42,47,16.5,19.5],"n14":[1008,591,126,141,42,47,16.5,19.5],"n2":[1446,447,126,141,42,47,16.5,19.5],"n3":[1572,447,126,141,42,47,16.5,19.5],"n4":[1698,447,126,141,42,47,16.5,19.5],"n5":[1824,447,126,141,42,47,16.5,19.5],"n6":[0,591,126,141,42,47,16.5,19.5],"n7":[126,591,126,141,42,47,16.5,19.5],"n8":[252,591,126,141,42,47,16.5,19.5],"n9":[378,591,126,141,42,47,16.5,19.5],"p0":[1635,873,88,86,29.5,28.5,8.0,8.0],"p1":[1724,873,88,86,29.5,28.5,8.0,8.0],"p2":[1812,873,88,86,29.5,28.5,8.0,8.0],"p3":[1900,873,88,86,29.5,28.5,8.0,8.0],"pier":[1308,873,327,96,109,32,99.5,14.5],"port":[408,0,429,282,143,94,64.5,48.5],"runways":[1134,0,765,195,255,65,3.5,34.5],"s0":[1134,591,126,141,42,47,16.5,19.5],"s1":[1260,591,126,141,42,47,16.5,19.5],"s10":[378,732,126,141,42,47,16.5,19.5],"s11":[504,732,126,141,42,47,16.5,19.5],"s12":[630,732,126,141,42,47,16.5,19.5],"s13":[756,732,126,141,42,47,16.5,19.5],"s14":[882,732,126,141,42,47,16.5,19.5],"s2":[1386,591,126,141,42,47,16.5,19.5],"s3":[1512,591,126,141,42,47,16.5,19.5],"s4":[1638,591,126,141,42,47,16.5,19.5],"s5":[1764,591,126,141,42,47,16.5,19.5],"s6":[1890,591,126,141,42,47,16.5,19.5],"s7":[0,732,126,141,42,47,16.5,19.5],"s8":[126,732,126,141,42,47,16.5,19.5],"s9":[252,732,126,141,42,47,16.5,19.5],"sail":[1950,447,96,96,32,32,9.5,9.5],"sail2":[1942,732,96,96,32,32,9.5,9.5],"shade0":[711,1002,96,64,32,21.5,13.5,9.0],"shade1":[807,1002,96,64,32,21.5,13.5,9.0],"shade2":[903,1002,96,64,32,21.5,13.5,9.0],"t0":[288,1002,70,68,23.5,22.5,8.0,8.0],"t1":[358,1002,70,68,23.5,22.5,8.0,8.0],"t2":[429,1002,70,68,23.5,22.5,8.0,8.0],"t3":[500,1002,70,68,23.5,22.5,8.0,8.0],"t4":[570,1002,70,68,23.5,22.5,8.0,8.0],"t5":[640,1002,70,68,23.5,22.5,8.0,8.0],"tanks":[837,0,297,234,99,78,46.5,35.5],"v0":[0,447,165,144,55,48,23.5,20.5],"v1":[165,447,165,144,55,48,23.5,20.5],"v2":[330,447,165,144,55,48,23.5,20.5],"v3":[495,447,165,144,55,48,23.5,20.5],"v4":[660,447,165,144,55,48,23.5,20.5],"v5":[825,447,165,144,55,48,23.5,20.5],"v6":[990,447,165,144,55,48,23.5,20.5],"v7":[1155,447,165,144,55,48,23.5,20.5],"van":[14,1088,164,85,30.46,15.79,15.23,7.89],"w0":[1652,732,146,129,48.5,43,20.0,16.5],"w1":[1797,732,146,129,48.5,43,20.0,16.5],"w2":[0,873,146,129,48.5,43,20.0,16.5],"w3":[146,873,146,129,48.5,43,20.0,16.5],"w4":[291,873,146,129,48.5,43,20.0,16.5],"w5":[436,873,146,129,48.5,43,20.0,16.5]}; /* end */

  const clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  const smooth = function (a, b, v) { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix = function (a, b, t) { return a + (b - a) * t; };
  /* The same number for the same name, every time: which house stands where, and which way a palm leans. */
  function chance(name) {
    let h = 2166136261;
    for (let i = 0; i < name.length; i += 1) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
  }

  /* What the shore is like along each day's stretch. How far along (0 to 1), then: sand in pixels, surf, cliff, kelp, quay. */
  const SHORE = {
    0: [[0, 18, 0.8, 0, 0, 0], [1, 25, 1, 0, 0, 0]],
    1: [[0, 26, 1, 0, 0, 0], [1, 32, 1, 0, 0, 0]],
    2: [[0, 32, 1, 0, 0, 0], [0.42, 30, 0.9, 0, 0, 0], [0.56, 6, 0.1, 0, 0, 0], [0.88, 6, 0.1, 0, 0, 0], [1, 22, 0.8, 0, 0, 0]],
    3: [[0, 22, 0.8, 0, 0, 0], [0.4, 28, 1, 0, 0, 0], [0.7, 9, 0.6, 0.6, 0.3, 0], [0.85, 0, 0.5, 1, 0.8, 0], [1, 0, 0.45, 1, 1, 0]],
    4: [[0, 0, 0.45, 1, 1, 0], [1, 0, 0.45, 1, 1, 0]],
    5: [[0, 0, 0.45, 1, 0.8, 0], [0.3, 2, 0.35, 0.7, 0.3, 0], [0.5, 13, 0.35, 0.1, 0, 0], [0.7, 8, 0.15, 0, 0, 0.2], [0.86, 0, 0, 0, 0, 1], [1, 0, 0, 0, 0, 1]],
    6: [[0, 9, 0.2, 0, 0, 0], [0.05, 15, 0.4, 0, 0, 0], [0.25, 24, 0.9, 0, 0, 0], [1, 26, 0.9, 0, 0, 0]]
  };
  const TYPICAL = { 1: 0.6, 2: 0.2, 3: 0.35, 4: 0.5, 5: 0.5, 6: 0.6 };        // a picked day shows a straight piece of that shore

  /* ---------- the shaders ---------- */

  const TOP = "#version 300 es\nprecision highp float;\n";
  const GROUND = [TOP + `
in vec2 at; in vec4 one, two; uniform vec2 size; out vec2 p; out vec4 a, b;
void main() { p = at; a = one; b = two; gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., 0., 1.); }`, TOP + `
// a: px from the shore (the sea counts up, the land down), sand in px, surf, cliff (or, below 0, quay)
// b: a name is written here, the hill, kelp, words stand on this water
in vec2 p; in vec4 a, b; uniform sampler2D sea; uniform float t, big, px; out vec4 colour;
vec4 tx(vec2 q) { return texture(sea, q); }                                          // ripples, foam, clouds, hills
vec4 ty(float s, vec2 by) { return textureGrad(sea, p / s + by, dFdx(p) / s, dFdy(p) / s); }              // the same, for a pattern that jumps from wave to wave
const vec3 C0 = vec3(.655, .855, .788), C1 = vec3(.435, .749, .753), C2 = vec3(.247, .608, .737), C3 = vec3(.153, .478, .710), C4 = vec3(.108, .384, .650), C5 = vec3(.086, .318, .573);
const vec3 SAND = vec3(.925, .867, .745), WET = vec3(.775, .690, .545), SPRAY = vec3(.985, .992, .985);
void main() {
  float cliff = max(a.w, 0.), quay = max(-a.w, 0.);
  float slow = tx(p / (760. * big)).b - .5, mid = tx(p / (215. * big) + .31).b - .5, grain = tx(p / (62. * big) + .7).r - .5;
  float d = a.x + cliff * (mid * 26. + grain * 8. + (tx(p / (105. * big) + .4).a - .5) * 9.) * big;                             // rock breaks up the line of the shore
  float band = max(a.y, cliff * (12. + slow * 12.) * big + quay * 3.5), e = d / big;
  vec3 c; float alpha = 1.;

  // ---- how deep, and the ripples on it
  float deep = e * (1. + slow * .8) + slow * 70. * smoothstep(20., 120., e) + mid * 26. * smoothstep(4., 40., e) + 200. * b.w;
  vec3 w = mix(C0, C1, smoothstep(0., 20., deep)); w = mix(w, C2, smoothstep(10., 58., deep)); w = mix(w, C3, smoothstep(42., 125., deep)); w = mix(w, C4, smoothstep(105., 225., deep)); w = mix(w, C5, smoothstep(210., 430., deep));
  vec2 q = p / (255. * big), go = vec2(.0060, .0042) * t, s1 = vec2(.0062, .0052), s2 = vec2(.0080, .0066);
  float r = tx(q - go).r - tx(q - go + s1).r + .65 * (tx(q * 2.3 + .4 - go * 1.7).r - tx(q * 2.3 + .4 - go * 1.7 + s2).r);
  float open = smoothstep(16., 150., e), hush = 1. - b.x;
  w *= 1. + r * mix(.26, .46, open) * (1. - .72 * b.w) * mix(.45, 1., hush);
  w += vec3(1., .97, .88) * pow(clamp(r * 2.8 - .50, 0., 1.), 2.) * .46 * open * hush * (1. - b.w);        // the sun on it
  float kelp = b.z * smoothstep(12., 26., e) * smoothstep(96., 46., e) * smoothstep(.47, .70, tx(p / (170. * big) + .2).b * .78 + tx(p / (70. * big)).r * .28);
  w = mix(w, vec3(.250, .365, .300) * (1. + r * .6), kelp * .46);

  // ---- the surf: rows of waves that come in, break in places and leave a lace of foam behind them
  float swell = a.z, bend = (tx(p / (560. * big) + 1.7).b - .5) * 2.4, ph = e / 37. + bend + t / 8.5, k = floor(ph), f = ph - k;
  float v = ty(290. * big, vec2(k * .37, k * .71)).b, zone = smoothstep(112., 24., e), fade = exp(-max(e, 0.) / 150.);
  float lace = ty(132. * big, vec2(k * .21, k * .13)).g, small = ty(61. * big, vec2(k * .33, .17)).g;
  w *= 1. - .22 * smoothstep(.76, .99, f) * swell * fade; w += vec3(.07, .10, .10) * exp(-f * 6.) * swell * fade;
  float broken = smoothstep(.70 - .48 * zone, .86 - .48 * zone, v) * smoothstep(104., 62., e) * swell;
  float crest = smoothstep(0., .02, f) * (1. - smoothstep(.05, .12 + .12 * v, f)), trail = (1. - smoothstep(.08, .92, f)) * smoothstep(.20 + .55 * f, .56 + .5 * f, lace * .9 + small * .35);
  float foam = broken * clamp(crest * (.70 + .55 * small) + trail * .80, 0., 1.);
  foam += swell * smoothstep(24., 1., e) * smoothstep(.26, .72, lace + .2 * small) * .55;
  float rocks = cliff * smoothstep(-2., 3., e) * smoothstep(17., 4., e);
  foam += rocks * smoothstep(.24, .62, small + .16 * sin(t * .74 + slow * 30.)) * .7;
  w = mix(w, vec3(.42, .37, .30) * (.8 + .8 * (grain + .5)), rocks * smoothstep(.60, .68, grain + .5 + .25 * mid) * .85);
  foam *= mix(.12, 1., hush); w = mix(w, mix(C4, C3, .35), b.x * .55 * smoothstep(0., 22., e));
  w = mix(w, SPRAY, clamp(foam, 0., 1.) * .94);

  if (d > 0.) {
    c = mix(w, mix(WET, w, .45), (1. - smoothstep(0., 9., e)) * .75 * step(4., a.y) * (1. - clamp(foam, 0., 1.)));
    c = mix(c, c * .62, quay * (1. - smoothstep(0., 5., d)));
  } else {
    // ---- the sand, and the last of the wave running up it
    float g = fract(bend + t / 8.5), run = (9.5 * smoothstep(0., .2, g) * (1. - smoothstep(.2, 1., g)) + 2.2 * mid) * swell;
    vec3 s = SAND * (1. + (tx(p / 41.).r - .5) * .16 + mid * .10 + slow * .05);
    s = mix(s, WET * (1. + grain * .10), smoothstep(-15., -4., e)); float over = smoothstep(-run - .9, -run + .9, e);
    s = mix(s, mix(C0, SPRAY, .35), over * .62); s = mix(s, SPRAY, clamp(exp(-pow((e + run) / 1.5, 2.)) * .85 + over * smoothstep(.3, .7, lace) * .7, 0., 1.) * step(.05, swell));
    float in_ = -d;
    float path = smoothstep(band - 5.4, band - 4.8, in_) * (1. - smoothstep(band - 2.2, band - 1.6, in_)) * step(15., a.y);                    // the Strand, for walking and bicycles
    s = mix(s, vec3(.868, .860, .815), path); s = mix(s, vec3(.70, .66, .55), smoothstep(band - 1.6, band - .9, in_) * step(15., a.y) * .8);
    // ---- or a cliff
    float up = clamp(in_ / max(band, 1.), 0., 1.), face = tx(p / (105. * big) + .4).a;
    vec3 rock = mix(vec3(.455, .400, .320), vec3(.770, .700, .570), smoothstep(-.1, .8, up * .55 + face * .75 + grain * .3)); rock = mix(rock, vec3(.845, .815, .680), smoothstep(.70, .95, up) * .75);
    c = mix(s, rock, smoothstep(.12, .5, cliff) * (1. - smoothstep(6., 13., a.y))); c = mix(c, vec3(.760, .755, .710), quay);
    alpha = 1. - smoothstep(band - .5 * px, band + .5 * px, in_);
    // ---- the hill behind the cliffs: canyons, dry grass on the light side, brush in the shade
    if (b.y > .004) {
      float lit = tx(p / (430. * big) + .13).a, dry = tx(p / (240. * big)).b;
      vec3 green = mix(vec3(.500, .605, .430), vec3(.690, .765, .545), smoothstep(.16, .58, lit)); green = mix(green, mix(vec3(.840, .870, .700), vec3(.880, .855, .690), dry), smoothstep(.55, .92, lit)); float k2 = b.y * (1. - alpha);
      c = (c * alpha + green * k2) / max(alpha + k2, .001); alpha += k2;
    }
  }
  colour = vec4(clamp(c, 0., 1.) * alpha, alpha);
}`];
  const STRIP = [TOP + `
in vec2 at; in vec4 way; in float show; uniform vec2 size; out vec4 w; out float s;
void main() { w = way; s = show; gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., 0., 1.); }`, TOP + `
// w: px across from the middle, px along, half the width in px, 1 for the coast road
in vec4 w; in float s; uniform sampler2D sea; uniform float px; out vec4 colour;
float line(float x, float at, float wide) { return clamp((wide * .5 - abs(x - at)) / px + .5, 0., 1.); }
void main() {
  float x = abs(w.x), kerb = w.w > .5 ? mix(1.4, 2.6, smoothstep(7., 11., w.z)) : 1.1, half_ = w.z - kerb, n = texture(sea, w.xy / 90.).r - .5, m = texture(sea, w.xy / vec2(60., 400.)).b - .5;
  vec3 tar = w.w > .5 ? vec3(.395, .420, .418) : vec3(.700, .716, .690); tar *= 1. + n * .10 + m * .14;
  if (w.w > .5) {
    tar *= 1. + .05 * line(x, half_ * .48, half_ * .5);
    tar = mix(tar, vec3(.945, .760, .270), line(w.x, 0., half_ > 7. ? 1.25 : 1.) * .92);
    tar = mix(tar, vec3(.93, .935, .92), line(x, half_ - 1.35, .8) * (half_ > 7. ? .75 : .5));
  }
  vec3 c = mix(w.w > .5 ? vec3(.880, .878, .838) : vec3(.905, .912, .862), tar, clamp((half_ - x) / px + .5, 0., 1.)); c *= 1. - (w.w > .5 ? .16 : .09) * line(x, half_ + .2, .9);
  float alpha = clamp((w.z - x) / px + .5, 0., 1.) * s; colour = vec4(c * alpha, alpha);
}`];
  const THING = [TOP + `
in vec2 corner; in vec4 place, cut, foot, look; uniform vec2 size, sheet; out vec2 uv; out vec4 l; out float x;
void main() {
  vec2 q = (corner * foot.xy - foot.zw) * place.z * vec2(look.z, 1.); float c = cos(place.w), s = sin(place.w); vec2 at = place.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  uv = (cut.xy + corner * cut.zw) / sheet; l = look; x = at.x; gl_Position = vec4(at.x / size.x * 2. - 1., 1. - at.y / size.y * 2., 0., 1.);
}`, TOP + `
in vec2 uv; in vec4 l; in float x; uniform sampler2D things; out vec4 colour;         // l: how much of it, 1 for a shadow, -, how soft a shadow, or where a thing that runs toward the words has to have ended
void main() { if (l.y > .5) { float a = texture(things, uv, l.w).a * l.x; colour = vec4(vec3(.040, .085, .100) * a, a); } else colour = texture(things, uv, -.35) * l.x * (l.w > .5 ? 1. - smoothstep(l.w - 80., l.w, x) : 1.); }`];

  function build(gl, pair, names) {
    const program = gl.createProgram();
    pair.forEach(function (text, i) {
      const shader = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
    });
    names.forEach(function (name, i) { gl.bindAttribLocation(program, i, name); });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error("The model could not be linked.");
    const at = {};
    for (let i = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i -= 1) { const name = gl.getActiveUniform(program, i).name; at[name] = gl.getUniformLocation(program, name); }
    return { program: program, at: at };
  }

  function picture(address) {
    return new Promise(function (done, fail) {
      const img = new Image();
      img.decoding = "async";
      img.onload = function () { (img.decode ? img.decode().catch(function () {}) : Promise.resolve()).then(function () { done(img); }); };
      img.onerror = fail;
      img.src = address;
    });
  }

  /* ---------- the model ---------- */

  function make(options) {
    const canvas = options.canvas, still = root.CoreKit.still();
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, powerPreference: "low-power" });
    if (!gl) return null;

    let ground, strip, thing, seaMap, sheetMap;
    const buffers = {};
    let shape = null, size = { w: 0, h: 0 }, ratio = 1, ready = 0, seen = false, frame = 0, last = 0, clock = 11, dirty = true, slow = 0;
    let coastAt, roadAt, sandAt, wild;                       // by height, every 2 px: the shore, the road, the sand, how much of a cliff
    let low = [], tall = [], growing = false;                 // what stands there: under the traffic, and over it
    let known = new Map(), before = new Map(), jumped = false;
    const count = { ground: 0, strip: 0 };

    /* ---- the lines, cut into short pieces ---- */
    function cut(parts, tagOf) {
      const x = [], y = [];
      parts.forEach(function (s, k) {
        const n = Math.max(1, Math.round(Math.hypot(s[3][0] - s[0][0], s[3][1] - s[0][1]) / 7));
        for (let i = k ? 1 : 0; i <= n; i += 1) {
          const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
          x.push(a * s[0][0] + b * s[1][0] + c * s[2][0] + d * s[3][0]); y.push(a * s[0][1] + b * s[1][1] + c * s[2][1] + d * s[3][1]);
        }
      });
      const line = { x: x, y: y, n: x.length };
      if (tagOf) line.tag = x.map(function (each, i) { return tagOf(x[i], y[i]); });
      return line;
    }
    function carry(line, toEnd) {                             // on to the edge of the picture, in steps as short as the rest
      const step = 7, end = size.w + 80;
      if (toEnd) for (let x = line.x[line.n - 1] + step, y = line.y[line.n - 1]; x < end; x += step) { line.x.push(x); line.y.push(y); line.tag.push(line.tag[line.n - 1]); }
      else for (let x = line.x[0] + step, y = line.y[0], tag = line.tag[0]; x < end; x += step) { line.x.unshift(x); line.y.unshift(y); line.tag.unshift(tag); }
      line.n = line.x.length;
      return line;
    }
    const at = function (table, y) { const i = clamp(y / 2 + 40, 0, table.length - 1.001), k = i | 0; return table[k] + (table[k + 1] - table[k]) * (i - k); };
    function table(line, pick, fill) {
      const out = new Float32Array(Math.ceil(size.h / 2) + 90).fill(fill);
      for (let i = 0; i < line.n - 1; i += 1) {
        const y0 = line.y[i], y1 = line.y[i + 1], a = Math.min(y0, y1), b = Math.max(y0, y1);
        for (let k = Math.max(0, Math.ceil(a / 2 + 40)); k <= Math.min(out.length - 1, b / 2 + 40); k += 1) {
          const t = b - a < 0.01 ? 0 : ((k - 40) * 2 - y0) / (y1 - y0), v = pick(line, i, t);
          if (out[k] === fill || v < out[k]) out[k] = v;
        }
      }
      for (let k = 1; k < out.length; k += 1) if (out[k] === fill) out[k] = out[k - 1];
      for (let k = out.length - 2; k >= 0; k -= 1) if (out[k] === fill) out[k] = out[k + 1];
      return out;
    }

    /* What the shore is like at one height: the day, and how far along its stretch. */
    function shoreAt(y) {
      const s = shape;
      let day = s.like || 0, f = s.like ? TYPICAL[s.like] : clamp(y / s.ask, 0, 1);
      for (let d = 1; d <= 6 && !s.like; d += 1) {
        const row = s.rows[d], low_ = row.top + row.high + (s.open === d ? s.block.high : 0);
        if (y >= row.top && y < low_) { day = d; f = s.open !== d ? (y - row.top) / row.high : s.mode === "day" ? TYPICAL[d] : clamp((y - s.block.top - s.block.dates) / (s.block.high - s.block.dates), 0, 1); }
      }
      if (day === 6 && s.open !== 6 && !s.like) day = 5, f = 1;
      const list = SHORE[day];
      let i = 0;
      while (i < list.length - 2 && f > list[i + 1][0]) i += 1;
      const a = list[i], b = list[i + 1], t = clamp((f - a[0]) / (b[0] - a[0]), 0, 1), out = [];
      for (let k = 1; k < 6; k += 1) out.push(mix(a[k], b[k], t));
      out[0] *= s.beach;
      return out;
    }

    const hit = { d: 0, i: 0, t: 0 };
    function nearest(line, px, py) {
      const X = line.x, Y = line.y;
      let best = 1e12, from = 0, side = 1;
      for (let i = 0; i < line.n; i += 4) { const dx = X[i] - px, dy = Y[i] - py, q = dx * dx + dy * dy; if (q < best) { best = q; from = i; } }
      best = 1e12;
      for (let i = Math.max(0, from - 4), to = Math.min(line.n - 2, from + 4); i <= to; i += 1) {
        const ex = X[i + 1] - X[i], ey = Y[i + 1] - Y[i], vx = px - X[i], vy = py - Y[i], t = clamp((vx * ex + vy * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = vx - ex * t, dy = vy - ey * t, q = dx * dx + dy * dy;
        if (q < best) { best = q; side = ex * vy - ey * vx; hit.i = i; hit.t = t; }
      }
      hit.d = Math.sqrt(best) * (side < 0 ? -1 : 1);
    }

    /* ---- the sea and the shore: a net of points, each with its distance to the water's edge ---- */
    let points = new Float32Array(0), faces = new Uint32Array(0), used = new Uint8Array(0);
    function net() {
      const s = shape, G = s.wide ? 8 : 6, cols = Math.ceil(size.w / G) + 1, rows = Math.ceil(size.h / G) + 1, n = cols * rows, big = s.big;
      if (points.length < n * 10) { points = new Float32Array(n * 10); faces = new Uint32Array(n * 6); used = new Uint8Array(n); }
      used.fill(0);
      for (let r = 0, k = 0; r < rows; r += 1) {
        const y = r * G, hill = at(wild, y), second = s.land2 && y > s.land2.top, reach = 95 + hill * 150 * big;
        const edge = second || y < s.shore - 14 ? at(coastAt, y) + reach : Infinity, inBand = smooth(s.shore - 2, s.shore + 14, y) * (s.land2 ? 1 - smooth(s.land2.top - 22, s.land2.top - 6, y) : 1);
        for (let c = 0; c < cols; c += 1, k += 1) {
          const x = c * G;
          if (x > edge) continue;
          let line = s.coast;
          nearest(line, x, y);
          let d = hit.d, i = hit.i, t = hit.t;
          if (s.land2) { nearest(s.land2.line, x, y); if (hit.d < d) { d = hit.d; i = hit.i; t = hit.t; line = s.land2.line; } }
          const a = line.tag[i], b = line.tag[i + 1] || a, o = k * 10, cliff = mix(a[2], b[2], t);
          let quiet = 0;
          if (d > -12) for (let m = 0; m < s.names.length; m += 1) {
            const w = s.names[m];
            if (w.land) continue;
            const gap = Math.hypot(Math.max(w.x0 - x, 0, x - w.x1), Math.max(w.y0 - y, 0, y - w.y1));
            if (gap < 13) quiet = Math.max(quiet, 1 - smooth(2, 13, gap));
          }
          used[k] = 1;
          points[o] = x; points[o + 1] = y; points[o + 2] = d; points[o + 3] = mix(a[0], b[0], t); points[o + 4] = mix(a[1], b[1], t); points[o + 5] = cliff - mix(a[4], b[4], t);
          points[o + 6] = quiet; points[o + 7] = d < 0 ? cliff * (1 - smooth(60 * big, 200 * big, -d)) * (1 - smooth(s.list - 60 * big, s.list - 8, x)) : cliff; points[o + 8] = mix(a[3], b[3], t); points[o + 9] = inBand * smooth(s.list - 90, s.list - 10, x);
        }
      }
      let f = 0;
      for (let r = 0; r < rows - 1; r += 1) for (let c = 0; c < cols - 1; c += 1) {
        const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
        if (!used[a] || !used[b] || !used[d] || !used[e]) continue;
        const wet = Math.max(points[a * 10 + 2], points[b * 10 + 2], points[d * 10 + 2], points[e * 10 + 2]), in_ = Math.max(points[a * 10 + 3], points[e * 10 + 3], 16) + 12;
        if (wet < -in_ && points[a * 10 + 7] + points[e * 10 + 7] < 0.01) continue;
        faces[f] = a; faces[f + 1] = d; faces[f + 2] = b; faces[f + 3] = b; faces[f + 4] = d; faces[f + 5] = e; f += 6;
      }
      gl.bindVertexArray(ground.array); gl.bindBuffer(gl.ARRAY_BUFFER, buffers.points); gl.bufferData(gl.ARRAY_BUFFER, points.subarray(0, n * 10), gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.faces); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, faces.subarray(0, f), gl.DYNAMIC_DRAW); count.ground = f;
    }

    /* ---- the roads ---- */
    function roads(streets) {
      const out = [], s = shape;
      function way(X, Y, half, coastRoad, show) {
        let along = 0;
        for (let i = 0; i < X.length - 1; i += 1) {
          const step = Math.hypot(X[i + 1] - X[i], Y[i + 1] - Y[i]) || 1, end = [];
          [i, i + 1].forEach(function (k) { const a = Math.max(0, k - 1), b = Math.min(X.length - 1, k + 1), tx = X[b] - X[a], ty = Y[b] - Y[a], l = Math.hypot(tx, ty) || 1; end.push([X[k], Y[k], -ty / l * (half + 1), tx / l * (half + 1), along + (k - i) * step, show(k)]); });
          const v = function (e, side) { out.push(e[0] + e[2] * side, e[1] + e[3] * side, side * (half + 1), e[4], half, coastRoad, e[5]); };
          v(end[0], 1); v(end[0], -1); v(end[1], 1); v(end[1], 1); v(end[0], -1); v(end[1], -1);
          along += step;
        }
      }
      streets.forEach(function (one) {
        const x = at(roadAt, one.y);
        if (one.right > x + 14) { const n = 6, X = [], Y = []; for (let i = 0; i <= n; i += 1) { X.push(mix(x, one.right, i / n)); Y.push(one.y); } way(X, Y, s.lane2, 0, function (i) { return one.day ? 1 : 1 - smooth(0.62, 1, i / n); }); }
        if (one.left < x - 14) { const n = 4, X = [], Y = []; for (let i = 0; i <= n; i += 1) { X.push(mix(x, one.left, i / n)); Y.push(one.y); } way(X, Y, s.lane2 * 0.86, 0, function () { return 1; }); }
      });
      way(s.road.x, s.road.y, s.half, 1, function () { return 1; });
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.strip); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(out), gl.DYNAMIC_DRAW); count.strip = out.length / 7;
    }

    /* ---- the town ---- */
    const most = function (table_, y0, y1) { let v = -1e9; for (let y = y0; y <= y1 + 1.9; y += 2) v = Math.max(v, at(table_, y)); return v; };
    const least = function (table_, y0, y1) { let v = 1e9; for (let y = y0; y <= y1 + 1.9; y += 2) v = Math.min(v, at(table_, y)); return v; };
    let taken = [];
    const free = function (x0, y0, x1, y1) { return !taken.some(function (r) { return x0 < r[2] && x1 > r[0] && y0 < r[3] && y1 > r[1]; }); };
    /* There is room for a thing or there isn't: nothing stands there half. "is" goes from 0 to 1 as it grows in, and back. */
    function put(list, key, name, x, y, scale, room, more) {
      const had = before.get(key), on = room >= 0.5;
      if (!on && !(had && had.is > 0.02 && !jumped && !still)) return;
      const first = Math.abs(x - at(roadAt, y));
      const one = Object.assign({ key: key, cut: SHEET[name], x: x, y: y, scale: scale, on: on, is: still ? 1 : had ? had.is : 0, wait: had ? had.wait : seen && ready > 1 ? 0.05 + first * 0.0012 : 0.10 + y * 0.0008 + first * 0.002, turn: 0, across: 1 }, more);
      known.set(key, one); list.push(one);
    }
    /* Where a place on the map is now: in its own row, or in the close-up of an open one. */
    function spot(day, share, near) {
      const s = shape;
      if (s.open !== day) return s.rows[day].top + s.rows[day].high * share;
      return s.mode === "day" ? null : s.block.top + s.block.dates + (s.block.high - s.block.dates) * near;
    }

    function plan() {
      const s = shape, wide = s.wide, streets = [], pitch = wide ? 80 : 76, name = function (d) { return s.rows[d].top + (wide ? s.rows[d].high / 2 : 25); };
      low = []; tall = []; taken = []; before = known; known = new Map();
      s.names.forEach(function (w) { if (w.land) taken.push([w.x0 - 3, w.y0 + 1, w.x1 + 4, w.y1 - 1, true]); });

      // The streets: one for each day, more in an open stretch, and on up the coast behind the question.
      const first = name(1);
      for (let k = Math.ceil((first + 60) / pitch); k > 0; k -= 1) streets.push({ y: first - k * pitch, key: "t" + k, day: 0, of: 0 });
      for (let d = 1; d <= 5; d += 1) {
        streets.push({ y: name(d), key: "d" + d, day: d, of: d });
        if (s.open === d) {
          const goal = d < 5 ? name(d + 1) : s.shore + (wide ? 34 : 20), gap = goal - name(d), n = Math.max(1, Math.round(gap / pitch));
          for (let k = 1; k < n; k += 1) streets.push({ y: name(d) + gap * k / n, key: "o" + d + s.mode + k, day: 0, of: d, inside: true });
        }
      }
      const ends = [];
      streets.forEach(function (one, i) { ends.push(i + 1 < streets.length ? streets[i + 1].y : s.shore - 5 + s.lane2); });
      if (s.land2) {
        const top = s.land2.top + (wide ? 34 : 24), gap = size.h + 30 - top, n = Math.round(gap / pitch);
        for (let k = 0; k <= n; k += 1) { streets.push({ y: top + gap * k / n, key: "o6" + s.mode + k, day: 0, of: 6, inside: true }); ends.push(top + gap * (k + 1) / n); }
      }

      const gutter = s.half + 2.5, wordsAt = function (y) {                                  // how far right things may stand before they reach the words
        if (y < s.rows[1].top - 6) return s.askLeft;
        const b = s.block;
        if (b && y > b.top - 4 && y < b.top + b.high) return s.mode === "day" ? (y < b.top + b.dates ? s.list : s.timesLeft) : y < b.top + b.dates + 8 ? s.list : s.nearLeft;
        return s.list;
      };

      // ---- the places people know
      const reach = s.pier, pierIn = function (y) { return at(coastAt, y) + Math.min(at(sandAt, y) * 0.55, 18); };
      let y = spot(1, 0.68, 0.62);
      if (y !== null) { const k = reach / 92; put(low, "pier", "pier", pierIn(y), y, k, 1); taken.push([0, y - 11 * k, pierIn(y) + 4, y + 12 * k]); }
      y = spot(2, 0.2, 0.26);
      if (y !== null) { const k = reach / 84; put(low, "jetty", "jetty", pierIn(y), y, k, 1); taken.push([0, y - 9 * k, pierIn(y) + 4, y + 10 * k]); }
      y = spot(2, 0.72, 0.74);
      if (y !== null) { const k = s.harbor; put(low, "harbor", "harbor", at(coastAt, y) + 3, y, k, 1); taken.push([0, y - 42 * k, at(coastAt, y) + 6 * k, y + 48 * k]); }
      y = spot(4, 0.5, 0.3);
      if (y !== null) { const k = wide ? 0.95 * s.lot : 0.66, x = least(coastAt, y - 14, y + 14) + (wide ? 27 : 17); put(tall, "light", "light", x, y, k, 1); taken.push([x - 13 * k, y - 12 * k, x + 16 * k, y + 13 * k]); }
      if (s.open !== 5) {
        const k = wide ? 0.78 : 0.4, x = s.list - (wide ? 14 : -4) - 62 * k; put(low, "port", "port", x, s.shore + (wide ? -1 : 0), k, 1); taken.push([x - 63 * k, s.shore - 48 * k, x + 64 * k, s.shore + 30]);
      }
      if (!s.land2) { const k = wide ? 0.82 : 0.5; put(low, "mole", "mole", wide ? s.list - 330 * k : 66, s.rows[6].top + s.rows[6].high * (wide ? 0.62 : 0.74), k, 1); }
      else { const over = s.rows[6].top + s.rows[6].high / 2, k = s.rows[6].high / 118; put(tall, "bridge", "bridge", at(roadAt, over), over, k, 1, { across: (s.half + 1.2) / 10.2 / k, turn: Math.atan2(at(roadAt, over - 20) - at(roadAt, over + 20), 40) * 0.9 }); }
      if (s.visit) {                                                                              // a page of its own: the one house the van is at
        const k = s.home, x = at(roadAt, s.visit) + s.half + 1;
        put(low, "visit", "w" + s.like % 6, x + 17.4 * k, s.visit + 9.5 * k, k, 1); taken.push([x - 2, s.visit - 9 * k, x + 33 * k, s.visit + 27 * k]);
      }
      if (wide && !s.like) {
        const line = streets.find(function (one) { return one.key === "t3"; }), oil = streets.find(function (one) { return one.key === "t1"; });
        if (line) { const x = most(roadAt, line.y + 6, line.y + 74) + gutter + 3; const end = Math.min(wordsAt(line.y + 2), wordsAt(line.y + 76)) - 8; s.runway = { x: x, y: line.y + 38, end: Math.min(end - 30, x + 150) }; put(low, "runways", "runways", x, line.y + 38, 1, 1, { end: end < x + 205 ? end : 0 }); taken.push([x - 3, line.y + 2, Math.min(end, x + 205), line.y + 77]); }
        if (oil) {                                                                                // the refinery's tanks, as large as there is room for them
          const x = most(roadAt, oil.y + 6, oil.y + 74) + gutter, k = Math.min(0.96, (Math.min(wordsAt(oil.y + 4), wordsAt(oil.y + 76)) - 5 - x) / 98);
          if (k > 0.6) { put(low, "tanks", "tanks", x + 50 * k, oil.y + 40, k, 1); taken.push([x + k, oil.y + 2, x + 97 * k, oil.y + 78]); }
        }
      }

      // ---- the blocks
      streets.forEach(function (one, i) {
        const y0 = one.y + s.lane2 + 0.8, y1 = ends[i] - s.lane2 - 0.8, h = y1 - y0, midY = (y0 + y1) / 2, sea = s.land2 && one.of !== 6 && one.y > s.shore;
        const bluff = at(wild, midY) > 0.5, cell = bluff ? [41, 33, 16.6] : [30.4, 35, 17.4], sides = h > cell[1] * 1.45 ? 2 : 1, k = clamp(h / (cell[1] * sides), 0.72, 1.12) * s.lot;
        one.right = Math.min(wordsAt(one.y) - (one.day ? (wide ? -14 : -6) : 4), size.w); one.left = Math.max(most(coastAt, one.y - 4, one.y + 4) + at(sandAt, one.y) + (bluff ? 34 * s.big : 0), 0); taken.forEach(function (r) { if (r[4] && one.y > r[1] - 3 && one.y < r[3] + 3) one.left = Math.max(one.left, r[2] + 4); });
        if (one.inside && s.mode === "day") one.right = 0;
        if (h < 24 || sea) return;
        for (let side = 0; side < sides; side += 1) {
          const cy = side ? y1 - cell[2] * k : y0 + cell[2] * k, a = cy - cell[1] * k / 2 + 1, b = cy + cell[1] * k / 2 - 1, kind = side ? "s" : "n";
          const right = most(roadAt, a, b) + gutter + 2, left = least(roadAt, a, b) - gutter - 2;
          // Toward the words: lots, thinner the nearer they come. Where one nearly fits it is built a little smaller.
          const stop = Math.min(wordsAt(a), wordsAt(b)) - 3, beach = most(coastAt, a, b) + most(sandAt, a, b) + (bluff ? 21 * s.big : 2.5);
          const snug = function (space, one_) { const n = space / one_; return n < k && n > k * 0.78 ? n : k; }, kr = snug(stop - right, 30.4), kl = snug(left - beach, cell[0]), wide_ = cell[0] * kl;
          if (!(one.inside && s.mode === "day")) for (let c = 0, x = right; c < 14; c += 1, x += 30.4 * kr) {
            const key = one.key + kind + "r" + c, w = 30.4 * kr, room = smooth(-5, 3, stop - x - w);
            if (stop - x < 9) break;
            const trees = chance(key + "g") < 0.07;
            if (!trees && free(x + 2, a, x + w - 2, b) && room > 0.02 && (c < 1 || chance(key) < smooth(-0.35, 2.4, (stop - x - w) / w) + 0.55)) put(low, key, kind + Math.floor(chance(key + "h") * 15), x + w / 2, cy, kr, room);
            else if (free(x + 2, a, x + 14, b) && chance(key + "t") < 0.8 && stop - x > 11) put(tall, key + "t", "t" + Math.floor(chance(key) * 6), x + 6 + chance(key + "x") * Math.max(0, Math.min(w, stop - x) - 12), mix(a + 6, b - 6, chance(key + "y")), 0.75 + 0.4 * chance(key + "z"), smooth(9, 14, stop - x));
          }
          // Toward the sea, as far as the sand. On the hill the houses stand apart, under their own trees.
          for (let c = 0, x = left - wide_; c < 14; c += 1, x -= wide_) {
            const key = one.key + kind + "l" + c, room = smooth(-3, 6, x - beach);
            if (x < beach - 4) {
              const rest = x + wide_ - beach;
              for (let n = 0, m = Math.min(4, Math.floor(rest / 7)); n < m; n += 1) put(tall, key + "t" + n, "t" + Math.floor(chance(key + n) * 6), beach + 3 + (rest - 6) * chance(key + "x" + n), mix(a + 4, b - 4, chance(key + "y" + n)), (0.36 + 0.5 * chance(key + "z" + n)) * clamp(rest / 16, 0.6, 1), smooth(6, 10, rest));
              break;
            }
            const jx = bluff ? (chance(key + "x") - 0.5) * 7 : 0, jy = bluff ? (chance(key + "y") - 0.5) * 3 : 0;
            if (free(x + 2, a, x + wide_ - 2, b) && chance(key + "g") > (bluff ? 0.16 : 0.06)) put(low, key, (bluff ? "v" : kind) + Math.floor(chance(key + "h") * (bluff ? 8 : 15)), x + wide_ / 2 + jx, cy + jy, kl * (bluff ? 0.97 : 1), room);
            else if (free(x + 6, a, x + wide_ - 6, b)) for (let n = 0; n < 3; n += 1) put(tall, key + "t" + n, "t" + Math.floor(chance(key + n) * 6), x + 8 + chance(key + "x" + n) * (wide_ - 16), mix(a + 5, b - 5, chance(key + "y" + n)), 0.7 + 0.6 * chance(key + "z" + n), room);
          }
        }

        // ---- palms along the coast road, umbrellas and lifeguards on the sand
        const gapY = wide ? 25 : 21, n = Math.max(1, Math.round((ends[i] - one.y - 14) / gapY));
        for (let p = 0; p < n; p += 1) {
          const key = one.key + "p" + p, py = one.y + 10 + (p + 0.5) * (ends[i] - one.y - 14) / n + (chance(key) - 0.5) * 6, x = at(roadAt, py), cliff = at(wild, py) > 0.4, big = wide ? 0.80 * s.lot : 0.60;
          const roomL = smooth(1, 8, x - gutter - at(coastAt, py) - at(sandAt, py)), roomR = smooth(2, 9, wordsAt(py) - x - gutter);
          if (chance(key + "l") < 0.86 && free(x - gutter - 6, py - 4, x - gutter, py + 4)) put(tall, key + "l", (cliff ? "t" : "p") + Math.floor(chance(key + "a") * (cliff ? 6 : 4)), x - gutter - (cliff ? 4 : 0.5), py, cliff ? big * 0.8 : big, roomL);
          if (chance(key + "r") < 0.55 && free(x + gutter, py - 4, x + gutter + 6, py + 4)) put(tall, key + "r", (cliff ? "t" : "p") + Math.floor(chance(key + "b") * (cliff ? 6 : 4)), x + gutter + (cliff ? 5 : 1), py + 7, cliff ? big * 0.8 : big, roomR);
        }
        const step = wide ? 27 : 30;
        for (let q = 0, m = Math.floor((ends[i] - one.y) / step); q < m; q += 1) {
          const key = one.key + "b" + q, py = one.y + (q + 0.5) * step, sand = at(sandAt, py), c = chance(key), x = at(coastAt, py), scale = clamp(sand / 27, 0.55, 1);
          if (sand < 15 || c > 0.84 || !free(x, py - 9, x + sand, py + 9)) continue;
          if (c < 0.20) put(tall, key, "lookout", x + sand * 0.42, py, scale, 1);
          else if (c < 0.36 && sand > 22) put(low, key, "court", x + sand * 0.58, py, scale * 0.86, 1);
          else put(tall, key, "shade" + Math.floor(chance(key + "k") * 3), x + sand * 0.52, py, scale * 0.92, 1);
        }
      });

      // ---- a picked day: one house for each arrival time, its driveway level with the time
      if (s.open && s.mode === "day" && !s.visit) {
        const k = s.home, front = function (yy) { return at(roadAt, yy) + s.half + 1; }, last_ = s.times.length ? s.times[s.times.length - 1].y : s.block.top + s.block.dates + 10, gap = s.times.length > 1 ? (last_ - s.times[0].y) / (s.times.length - 1) : 60;
        const spots = s.times.map(function (one) { return one.y; });
        for (let yy = last_ + gap; yy < s.block.top + s.block.high - 24; yy += gap) spots.push(yy);
        spots.forEach(function (yy, i) {
          put(low, "w" + s.open + i, "w" + (i + s.open) % 6, front(yy) + 17.4 * k, yy + 9.5 * k, k, smooth(-6, 6, s.timesLeft - front(yy) - 34 * k));
          if (gap > 33 * k) put(tall, "wt" + s.open + i, "t" + Math.floor(chance("wt" + i) * 6), front(yy) + (6 + 20 * chance("wx" + i)) * k, yy + 9.5 * k + 14.7 * k + (gap - 29.4 * k) / 2, 0.8 * k, smooth(-6, 6, s.timesLeft - front(yy) - 30 * k));
        });
      }
      const order = function (a, b) { return a.x + a.y * 1.4 - b.x - b.y * 1.4; };
      const base = low.filter(function (o) { return o.key === "runways" || o.key === "port"; }); low = base.concat(low.filter(function (o) { return base.indexOf(o) < 0; }).sort(order)); tall.sort(order);
      s.streets = streets;
      roads(streets);

      growing = !still;
    }

    /* ---- the van, the traffic, the boats ---- */
    const van = { stop: null, from: null, to: null, t0: 0, ms: 0, dir: 1, x: 0, y: 0, turn: 0, fresh: true, deep: 0 };
    const cars = [], boats = [];
    const lane = function () { return (shape.half - (shape.wide ? 2.6 : 1.4)) * 0.5; };
    function stopAt(id) {
      const s = shape, long = 26 * s.van;
      if (id[0] === "h") { const one = s.times[Number(id.slice(1))]; if (one) return { y: one.y, x: at(roadAt, one.y) + s.half + long * (s.wide ? 0.42 : 0.36) + 4 }; id = "d" + s.open; }
      const day = Number(id.slice(1)) || 1, row = s.rows[day], y = row.top + (s.wide ? row.high / 2 : 25);
      if (day === 6) { const yy = s.land2 ? Math.min(s.land2.top + 70, size.h - 30) : s.shore - 46; return { y: yy, x: at(roadAt, yy) + s.half * 0.4, road: true }; }
      return { y: y, x: Math.max(s.list - long / 2 - (s.wide ? 7 : 2), at(roadAt, y) + long * 0.36) };
    }
    const along = function (y, dir) { return { x: at(roadAt, y) - dir * lane(), y: y, turn: Math.atan2(dir, dir * (at(roadAt, y + 5) - at(roadAt, y - 5)) / 10) }; };
    /* From the lane of the coast road round the corner into a street or a driveway. q: how far in. */
    function corner(stop, q, dir) {
      const R = shape.wide ? 24 : 17, y0 = stop.y - dir * R, a = along(y0, dir), u = 1 - q;
      if (stop.road) return along(stop.y - dir * R * u, dir);
      const mx = at(roadAt, stop.y) + (stop.x - at(roadAt, stop.y)) * 0.12, my = stop.y, dx = 2 * u * (mx - a.x) + 2 * q * (stop.x - mx), dy = 2 * u * (my - a.y) + 2 * q * (stop.y - my);
      return { x: u * u * a.x + 2 * u * q * mx + q * q * stop.x, y: u * u * a.y + 2 * u * q * my + q * q * stop.y, turn: Math.atan2(dy, dx) };
    }
    const turning = function () { return shape.wide ? 40 : 30; };
    function send(id, quick) {
      if (id === van.to) return;
      const now = performance.now();
      if (!van.to || still || !ready || !seen) { van.to = van.from = id; van.t0 = -1e9; van.ms = 1; van.fresh = true; dirty = true; return; }
      const a = stopAt(van.to), b = stopAt(id);
      van.start = now < van.t0 + van.ms ? pose(now) : null;                        // still on the way somewhere: it goes on from there
      van.from = van.to; van.to = id; van.dir = b.y >= (van.start ? van.start.y : a.y) ? 1 : -1; van.t0 = now;
      const far = Math.abs(b.y - (van.start ? van.start.y : a.y)) + turning() * 2; van.ms = quick ? clamp(far * 3.2, 420, 900) : clamp(560 + far * 2.5, 800, 2300);
      wake();
    }
    const drive = root.CoreKit.curve(0.45, 0, 0.25, 1);
    function pose(now) {
      const b = stopAt(van.to), k = clamp((now - van.t0) / van.ms, 0, 1), dir = van.dir, bend = turning();
      if (k >= 1) return corner(b, 1, dir);
      const a = van.start ? { y: van.start.y, x: van.start.x, road: true } : stopAt(van.from), out = van.start ? 0 : bend, R = shape.wide ? 24 : 17, ya = van.start ? a.y : a.y - dir * R, yb = b.y - dir * R, far = Math.max(0, dir * (yb - ya)), gone = drive(k) * (out + far + bend);
      if (gone < out) return corner(a, 1 - gone / out, dir);
      return gone < out + far ? along(ya + dir * (gone - out), dir) : corner(b, (gone - out - far) / bend, dir);
    }

    const row = new Float32Array(16 * 900);
    let rows_ = 0;
    function write(cut_, x, y, scale, turn, much, shadow, across, soft) {
      const o = rows_ * 16;
      if (o + 16 > row.length) return;
      row[o] = x; row[o + 1] = y; row[o + 2] = scale; row[o + 3] = turn; row[o + 4] = cut_[0]; row[o + 5] = cut_[1]; row[o + 6] = cut_[2]; row[o + 7] = cut_[3]; row[o + 8] = cut_[4]; row[o + 9] = cut_[5]; row[o + 10] = cut_[6]; row[o + 11] = cut_[7];
      row[o + 12] = much; row[o + 13] = shadow; row[o + 14] = across; row[o + 15] = soft; rows_ += 1;
    }
    function standing(list, dt) {
      list.forEach(function (o) {
        if (o.wait > 0) { o.wait -= dt; growing = true; } else if (o.on ? o.is < 1 : o.is > 0) { o.is = clamp(o.is + (o.on ? dt / 0.42 : -dt / 0.2), 0, 1); growing = true; }
        const e = 1 - Math.pow(1 - o.is, 3);
        if (e > 0.01) write(o.cut, o.x, o.y, o.scale * mix(0.55, 1, e), o.turn, Math.min(1, e * 1.3), 0, o.across, o.end || 0);
      });
    }
    function driven(name, p, scale, much) {
      const c = SHEET[name], h = scale * 4.6;
      write(c, p.x + h * 0.30, p.y + h * 0.27, scale, p.turn, 0.30 * much, 1, 1, 1.2); write(c, p.x + h * 0.78, p.y + h * 0.70, scale, p.turn, 0.30 * much, 1, 1, 1.9); write(c, p.x, p.y, scale, p.turn, much, 0, 1, 0);
    }

    function traffic(dt) {
      const s = shape, end = s.road.y[s.road.n - 1], many = s.wide ? 6 : 3;
      while (cars.length < many) { const i = cars.length; cars.push({ y: end * (i + 0.4) / many, dir: i % 2 ? -1 : 1, speed: 15 + 7 * chance("v" + i), name: "c" + [1, 3, 5, 0, 6, 4][i] }); }
      cars.forEach(function (c) {
        c.y += c.dir * c.speed * dt;
        if (c.y > end - 4) c.y = -24; if (c.y < -30) c.y = end - 10;
        const gap = Math.hypot(at(roadAt, c.y) - c.dir * lane() - van.x, c.y - van.y);
        driven(c.name, along(c.y, c.dir), s.van * 0.92, smooth(0, 26, end - 8 - c.y) * smooth(15, 30, gap));
      });
    }
    function afloat(t) {
      const s = shape, y = function (f) { return s.shore * f; }, ok = function (x, yy) { return !s.names.some(function (w) { return x > w.x0 - 16 && x < w.x1 + 16 && yy > w.y0 - 16 && yy < w.y1 + 16; }); };
      if (!s.wide) return;
      [[0.13, 104, "sail2", 0], [0.42, 210, "sail", 2], [0.63, 262, "sail2", 4], [0.70, 118, "sail", 5]].forEach(function (b, i) {
        const span_ = 90, gone = ((t * 1.7 + i * 31) % span_), yy = y(b[0]) + (b[2] === "sail" ? 1 : -1) * (gone - span_ / 2) * -0.5, x = at(coastAt, y(b[0])) - b[1] + (b[2] === "sail" ? 1 : -1) * (gone - span_ / 2);
        if (x > 12 && ok(x, yy) && at(coastAt, yy) - x > 60) write(SHEET[b[2]], x, yy + Math.sin(t * 0.9 + i) * 0.6, 0.95, Math.sin(t * 0.7 + i * 2) * 0.03, smooth(0, 14, gone) * smooth(0, 14, span_ - gone), 0, 1, 0);
      });
      const k = (t % 46) / 26;                                                                   // a motorboat, now and then, going south
      if (k < 1) { const yy = mix(-30, s.shore * 0.72, k), off = 96, x = at(coastAt, yy) - off, x2 = at(coastAt, yy + 40) - off, a = (at(coastAt, yy - 40) + x + off + x2 + off) / 3 - off; if (ok(a, yy)) write(SHEET.motor, a, yy, 0.8, Math.atan2(40, x2 - x), smooth(0, 0.06, k) * smooth(0, 0.1, 1 - k), 0, 1, 0); }
    }
    function flying(t) {
      const s = shape;
      if (!s.wide || !s.runway) return;
      const c = SHEET.jet, k = (t + 38) % 52, x0 = s.runway.end, yy = s.runway.y - 20;                    // off the north runway, out over the water, every fifty seconds or so
      if (k > 17) return;
      const run = Math.max(0, k - 2), x = x0 - 3.2 * run * run, up = smooth(s.runway.x + 40, s.runway.x - 260, x), scale = 0.92 + up * 0.38;
      if (x < -60) return;
      write(c, x + 3 + up * 40, yy + 3 + up * 36, scale, 0, 0.34 * (1 - up * 0.45) * smooth(0, 1.2, k), 1, 1, 1.4 + up * 1.4); write(c, x, yy - up * 10, scale, up * 0.05, smooth(0, 1.2, k), 0, 1, 0);
    }

    /* ---- drawing ---- */
    function part(n) { return function (from, to) { gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, to - from); }; }
    function flush() {
      if (!rows_) return;
      gl.useProgram(thing.program); gl.bindVertexArray(thing.array); gl.bindBuffer(gl.ARRAY_BUFFER, buffers.things); gl.bufferData(gl.ARRAY_BUFFER, row.subarray(0, rows_ * 16), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, rows_); rows_ = 0;
    }
    function paint(now, dt) {
      if (!shape || !ready || gl.isContextLost()) return;
      clock += dt;
      const t = clock, W = canvas.width, H = canvas.height, px = 1 / ratio;
      gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      drawn = [0, size.h];
      if (moving()) {                                                                             // only what is on the screen, and some more for the next frames
        const top = -canvas.getBoundingClientRect().top; drawn = [clamp(top - 420, 0, size.h), clamp(top + root.innerHeight + 420, 0, size.h)];
        gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor((size.h - drawn[1]) * ratio), W, Math.ceil((drawn[1] - drawn[0]) * ratio));
      }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, seaMap); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sheetMap);
      gl.useProgram(ground.program); gl.bindVertexArray(ground.array); gl.uniform1i(ground.at.sea, 0); gl.uniform2f(ground.at.size, size.w, size.h); gl.uniform1f(ground.at.t, t); gl.uniform1f(ground.at.big, shape.big); gl.uniform1f(ground.at.px, px); gl.drawElements(gl.TRIANGLES, count.ground, gl.UNSIGNED_INT, 0);
      gl.useProgram(thing.program); gl.uniform1i(thing.at.things, 1); gl.uniform2f(thing.at.size, size.w, size.h); gl.uniform2f(thing.at.sheet, SHEET.size[0], SHEET.size[1]);
      const land = low.filter(function (o) { return o.key !== "mole" && o.key !== "harbor"; }), water = low.filter(function (o) { return o.key === "mole" || o.key === "harbor"; });
      growing = false; standing(water, dt); afloat(t); flush();
      gl.useProgram(strip.program); gl.bindVertexArray(strip.array); gl.uniform1i(strip.at.sea, 0); gl.uniform2f(strip.at.size, size.w, size.h); gl.uniform1f(strip.at.px, px); gl.drawArrays(gl.TRIANGLES, 0, count.strip);
      standing(land, dt);
      const goal = pose(now), pull = van.fresh ? 1 : 1 - Math.exp(-dt / 0.045);
      van.x = mix(van.x, goal.x, pull); van.y = mix(van.y, goal.y, pull); let turn = goal.turn - van.turn; while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI; van.turn += turn * pull; van.fresh = false;
      traffic(dt); driven("van", van, shape.van, 1);
      standing(tall, dt); flying(t); flush();
      gl.bindVertexArray(null);
    }

    function fit() {
      const most_ = Math.min(root.devicePixelRatio || 1, 2), area = size.w * size.h; ratio = Math.min(most_ * (slow > 1 ? 0.5 : slow ? 0.72 : 1), Math.sqrt(5.5e6 / area), 8000 / size.h);
      const w = Math.round(size.w * ratio), h = Math.round(size.h * ratio);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }

    const pace = [];
    let drawn = [0, 0];
    const moving = function () { return !still && slow < 3; };
    /* A quick scroll can get ahead of what was drawn. */
    root.addEventListener("scroll", function () {
      if (!ready || !shape) return;
      const top = -canvas.getBoundingClientRect().top;
      if (Math.max(0, top) < drawn[0] - 1 || Math.min(size.h, top + root.innerHeight) > drawn[1] + 1) { dirty = true; wake(); }
    }, { passive: true });
    function tick(now) {
      frame = 0;
      if (!seen || document.hidden || !ready) { last = 0; return; }
      const busy = growing || now < van.t0 + van.ms + 200 || dirty, gap = last ? now - last : 33;
      if (busy || gap >= 31) {
        paint(now, Math.min(gap, 80) / 1000); dirty = false;
        if (last && gap < 400) { pace.push(gap); if (pace.length > 24) pace.shift(); }
        last = now;
        // Too much for this device: fewer pixels first, then a still picture that only moves when something is pressed.
        if (pace.length === 24 && slow < 3) { const mean = pace.reduce(function (a, b) { return a + b; }) / 24; if (mean > 52) { slow += 1; pace.length = 0; fit(); dirty = true; } }
      }
      if (slow < 3 || busy || dirty) frame = root.requestAnimationFrame(tick); else last = 0;
    }
    function wake() { if (still) { if (ready) paint(performance.now(), 0); } else if (!frame && ready && seen) frame = root.requestAnimationFrame(tick); }

    /* coast.js calls this whenever the lines or the page have moved. */
    function follow(next) {
      const was = shape;
      size = { w: next.w, h: next.h };
      shape = next;
      shape.coast = carry(cut(next.coastParts, function (x, y) { return y > next.rows[5].top + next.rows[5].high * (next.open === 5 ? 1 : 0.9) && next.open !== 5 ? [0, 0, 0, 0, 1] : shoreAt(y); }), true);
      shape.road = cut(next.roadParts);
      const pickX = function (l, i, t) { return mix(l.x[i], l.x[i + 1], t); };
      roadAt = table(shape.road, pickX, -7777); coastAt = table(shape.coast, pickX, -7777);
      if (next.beachParts) {
        shape.land2 = { top: next.block.top + 2, line: carry(cut(next.beachParts, shoreAt), false) };
        const other = table(shape.land2.line, pickX, -7777);
        for (let k = Math.ceil((next.shore + 6) / 2) + 40; k < coastAt.length; k += 1) coastAt[k] = other[k];
      }
      sandAt = new Float32Array(coastAt.length); wild = new Float32Array(coastAt.length);
      for (let k = 0; k < coastAt.length; k += 1) { const y = (k - 40) * 2, tag = shoreAt(y); sandAt[k] = Math.min(tag[0], Math.max(0, (roadAt[k] - coastAt[k] - next.half - 3) * (next.wide ? 0.62 : 0.85))); wild[k] = tag[2]; }
      [shape.coast, shape.land2 && shape.land2.line].forEach(function (line) { if (line) line.tag.forEach(function (tag, i) { if (line.y[i] < next.shore - 10 || line !== shape.coast) tag[0] = Math.min(tag[0], at(sandAt, line.y[i])); }); });
      if (!ready) return;
      jumped = !was || was.open !== next.open || was.mode !== next.mode || Math.abs(was.h - next.h) > 1 || was.w !== next.w;
      if (jumped) van.fresh = true;
      fit(); net(); plan(); dirty = true;
      paint(performance.now(), 0); wake();
    }

    function start() {
      ground = build(gl, GROUND, ["at", "one", "two"]); strip = build(gl, STRIP, ["at", "way", "show"]); thing = build(gl, THING, ["corner", "place", "cut", "foot", "look"]);
      const lay = function (one, buffer, sizes, step) {
        one.array = gl.createVertexArray(); gl.bindVertexArray(one.array); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        let from = 0; const all = sizes.reduce(function (a, b) { return a + b; }) * 4;
        sizes.forEach(function (n, i) { gl.enableVertexAttribArray(i + step); gl.vertexAttribPointer(i + step, n, gl.FLOAT, false, all, from); if (step) gl.vertexAttribDivisor(i + step, 1); from += n * 4; });
      };
      ["points", "faces", "strip", "things", "corner"].forEach(function (name) { buffers[name] = gl.createBuffer(); });
      lay(ground, buffers.points, [2, 4, 4], 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.faces);
      lay(strip, buffers.strip, [2, 4, 1], 0); lay(thing, buffers.things, [4, 4, 4, 4], 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.corner); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
    }
    function load(pictures) {
      const sea = pictures[0], n = sea.width, flat = document.createElement("canvas"), g = flat.getContext("2d", { willReadFrequently: true });
      flat.width = n; flat.height = n * 4; g.drawImage(sea, 0, 0);
      const grey = g.getImageData(0, 0, n, n * 4).data, all = new Uint8Array(n * n * 4);
      for (let i = 0; i < n * n; i += 1) { all[i * 4] = grey[i * 4]; all[i * 4 + 1] = grey[(i + n * n) * 4]; all[i * 4 + 2] = grey[(i + n * n * 2) * 4]; all[i * 4 + 3] = grey[(i + n * n * 3) * 4]; }
      seaMap = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, seaMap); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, all); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      sheetMap = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, sheetMap); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pictures[1]); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    canvas.addEventListener("webglcontextlost", function () { ready = 0; options.lost(); });
    document.addEventListener("visibilitychange", wake);
    new IntersectionObserver(function (all) { seen = all[all.length - 1].isIntersecting; if (seen) wake(); }).observe(canvas);

    Promise.all([picture("img/sea.webp"), picture("img/town.webp")]).then(function (both) {
      start(); load(both);
      ready = 1; seen = true;
      if (shape) follow(shape);
      ready = 2;
      options.live();
      wake();
    }).catch(function (error) { ready = 0; options.lost(error); });

    return { follow: follow, send: send };
  }

  /* The pages that stand on their own keep the coast beside them: one long stretch of the same model, shaped like the shore
     of one day. A visit that is coming up has the van in its driveway, level with the words.
     words(): where the words begin. Returns { lay(), show(day, y) }: y is where the van stands, or null when nobody is expected. */
  function strip(options) {
    const canvas = options.canvas, model = make(options);
    let like = 1, visit = null;
    if (!model) return null;
    function lay() {
      const w = canvas.offsetWidth, h = canvas.offsetHeight, wide = w >= 1024, words = options.words(), pitch = wide ? 80 : 76, high = 80;
      if (!w || !h) return;
      const road = wide ? words - 86 : 44, coast = wide ? road * 0.62 : 20, step = 56;
      let top = visit === null ? 40 : visit - (wide ? 24 : 21);                                   // the streets keep clear of the house
      while (top < h + 70) top += pitch;
      const rows = [0, 1, 2, 3, 4, 5, 6].map(function (d) { return { top: top - (wide ? high / 2 : 25) + (d - 1) * 200, high: high }; });
      const line = function (x0, swing, k) {
        const x = function (y) { return x0 + swing * (0.66 * Math.sin(y / 210 * k + 0.4) + 0.34 * Math.sin(y / 88 * k + 2)); }, lean = function (y) { return (x(y + 1) - x(y - 1)) / 2 * step / 3; }, out = [];
        for (let y = -60; y < h + 500; y += step) out.push([[x(y), y], [x(y) + lean(y), y + step / 3], [x(y + step) - lean(y + step), y + step * 2 / 3], [x(y + step), y + step]]);
        return out;
      };
      model.follow({
        w: w, h: h, wide: wide, like: like, visit: visit, open: visit === null ? 0 : like, mode: visit === null ? "rest" : "day", ask: top, rows: rows, block: visit === null ? null : { top: -20, high: h + 40, dates: 0 }, shore: h + 480,
        list: words - (wide ? 0 : 7), askLeft: words - (wide ? 30 : 14), nearLeft: words - (wide ? 5 : 14), timesLeft: words - (wide ? 5 : 14), times: visit === null ? [] : [{ y: visit }], coastParts: line(coast, wide ? 20 : 2.4, 1), roadParts: line(road, wide ? 7 : 0.6, 0.8), beachParts: null, names: [],
        half: wide ? 10 : 5.5, lane2: wide ? 4.2 : 3, big: wide ? 0.9 : 0.55, beach: wide ? 1 : 0.4, pier: 0, harbor: 0, lot: wide ? 0.95 : 0.8, van: wide ? 0.95 : 0.74, home: wide ? 1.2 : 0.64
      });
      model.send(visit === null ? "d1" : "h0");
    }
    return { lay: lay, show: function (day, y) { like = day || 1; visit = y === undefined ? null : y; lay(); } };
  }

  root.Model = { make: make, strip: strip };
})(window);
