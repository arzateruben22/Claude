// Anaheim neon pass 4, step 3: what stands behind the glass and on the sign boxes after dark, shared by the street kit
// (Kit.ts) and the district's own shop windows (StreetMesh.ts). All worked out in the shader: the eye's ray is carried
// into one box a window (interior mapping: no march, no geometry), the signs' words are the neon atlas's own field, the
// pictures are drawn from circles and strokes of ours. No brand, no text but the atlas's.
export const ROOMS_GLSL = /* glsl */ `
  float rHash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float rBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
  float rSeg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
  // a shop behind its window. p: metres on the glass from the window's lower left corner (y 0 = the floor), r: the eye's
  // ray (along, up, in > 0), wide: the room's width, sd: its seed, pop: the shop's own colour, fine: 1 near, 0 far
  vec3 rShop(vec2 p, vec3 r, float wide, float sd, vec3 pop, float fine) {
    float D = 2.4 + 1.8 * fract(sd * 7.3), H = 2.9, type = floor(fract(sd * 3.77) * 4.);
    vec3 lamp = type < 1.5 ? vec3(1., 0.70, 0.40) : type < 2.5 ? mix(pop, vec3(0.75, 0.85, 1.), 0.45) : vec3(1., 0.86, 0.68);
    vec3 dir = vec3(r.xy, max(r.z, 0.05)), room = vec3(wide, H, D), at = vec3(p, 0.);
    vec3 tm = (mix(vec3(0.), room, step(0., dir)) - at) / (dir + vec3(1e-4) * sign(dir + 1e-6));
    float t = min(min(tm.x, tm.y), tm.z); vec3 h = at + dir * t, c;
    if (t == tm.y) {
      // the ceiling's lamps in a row; the floor with their shine
      vec2 q = vec2(fract(h.x / 1.1) - 0.5, h.z / D - 0.45);
      float l = 1. - smoothstep(0.10, 0.17, length(q * vec2(1.1, D)));
      c = dir.y > 0. ? vec3(0.10) + 2.4 * l : vec3(0.13, 0.09, 0.06) * (0.7 + 0.5 * rHash(floor(vec2(h.x * 6., h.z * 0.8)))) + 0.16 * smoothstep(0.7, 0., length(q));
    } else {
      vec2 s = t == tm.z ? h.xy : vec2(h.z, h.y);
      if (type < 0.5) {
        // a noodle bar: planks, a row of lit menu cards, bottles on a shelf, a counter
        c = vec3(0.30, 0.15, 0.07) * (0.7 + 0.45 * rHash(vec2(floor(s.x * 7.), 1.)));
        vec2 m = vec2(fract(s.x / 0.75) - 0.5, s.y - 2.12); float card = step(rBox(m, vec2(0.36, 0.22)), 0.);
        c = mix(c, vec3(1.15, 0.92, 0.62) * mix(0.75, 1. - 0.75 * step(0.55, fract(m.y * 11.)) * step(abs(m.x), 0.28), fine), card);
        vec2 b = vec2(fract(s.x * 6.5), s.y - 1.35); float bh = rHash(vec2(floor(s.x * 6.5), sd));
        c = mix(c, mix(vec3(0.5, 0.2, 0.06), vec3(0.1, 0.4, 0.2), bh) * 1.4, step(abs(b.x - 0.5), 0.26) * step(0., b.y) * step(b.y, 0.18 + 0.2 * bh));
        c = mix(c, vec3(0.10, 0.05, 0.03), step(s.y, 1.05));
      } else if (type < 1.5 || type > 2.5) {
        // shelves of goods to the ceiling, a lit strip over each
        vec2 g = vec2(s.x * 4.6, s.y * 2.1), i = floor(g), f = fract(g); float k = rHash(i + sd * 91.);
        float item = step(0.10, f.x) * step(f.x, 0.55 + 0.4 * k) * step(0.10, f.y) * step(f.y, 0.38 + 0.45 * fract(k * 7.));
        vec3 goods = mix(vec3(0.75, 0.55, 0.32), 0.25 + 0.75 * vec3(fract(k * 13.), fract(k * 29.), fract(k * 43.)), 0.6);
        c = mix(mix(vec3(0.24, 0.17, 0.11), mix(vec3(0.55, 0.42, 0.30), goods, 0.3), 0.45), mix(vec3(0.20, 0.14, 0.09), goods * 0.85, item), fine) * (0.5 + 0.55 * f.y) + lamp * mix(0.12, 0.6 * step(0.93, f.y), 0.4 + 0.6 * fine);
      } else {
        // an arcade: a dark hall of cabinets, each with its own picture, a tube round the top of the wall
        vec2 g = vec2(s.x / 0.85, s.y); float i = floor(g.x), f = fract(g.x) - 0.5, k = rHash(vec2(i, sd * 57.));
        c = vec3(0.045, 0.04, 0.075);
        float cab = step(abs(f), 0.40) * step(s.y, 1.85); c = mix(c, vec3(0.09, 0.08, 0.13), cab);
        vec3 pic = 0.2 + 0.8 * vec3(fract(k * 7.), fract(k * 17.), fract(k * 31.));
        c = mix(c, pic * (0.7 + 0.9 * step(0.5, fract(s.y * 9. + k * 5. + f * 3.))), step(rBox(vec2(f, s.y - 1.28), vec2(0.30, 0.22)), 0.));
        c = mix(c, pic.zxy * 1.5, step(rBox(vec2(f, s.y - 1.72), vec2(0.34, 0.08)), 0.));
        c += pop * 2. * (1. - smoothstep(0.015, 0.05, abs(s.y - 2.45)));
      }
      c *= t == tm.z ? 1. : 0.62;
    }
    // somebody at the counter, and a round table or a stool, on a plane part way in
    float zf = D * 0.42, tf = zf / dir.z;
    if (tf < t && fine > 0.1) {
      vec2 m = p + dir.xy * tf; float i = floor(m.x / 1.3), k = rHash(vec2(i, sd * 23.)), mx = (fract(m.x / 1.3) - 0.5) * 1.3 - 0.25 * (k - 0.5);
      float who = step(0.42, k) * max(step(length(vec2(mx, m.y - 1.56)), 0.125), step(rBox(vec2(mx, m.y - 1.02), vec2(0.19, 0.38)), 0.));
      c = mix(c, vec3(0.035, 0.03, 0.045) + 0.10 * lamp * step(1.38, m.y), who * fine);
      c = mix(c, vec3(0.16, 0.09, 0.05), step(abs(m.y - 0.92), 0.05) * (1. - who));
    }
    // a paper lantern or a bare bulb hangs in the window
    float tl = 0.35 / dir.z; vec2 l = p + dir.xy * tl; l = vec2((fract(l.x / 1.25) - 0.5) * 1.25, l.y - 2.30);
    if (tl < t) c += (type < 0.5 ? vec3(1.9, 0.42, 0.16) : lamp * 1.5) * (1. - smoothstep(0.085, 0.125, length(l * vec2(1., 1.25))));
    return c * mix(vec3(1.), lamp, 0.65) * (1.15 - 0.45 * h.z / D);
  }
  // an office or a flat behind an upper window, the same way: seen from the street it is mostly ceiling
  vec3 rFlat(vec2 p, vec3 r, vec2 room, float sd, vec3 lamp) {
    float D = 3.2; vec3 dir = vec3(r.xy, max(r.z, 0.05)), at = vec3(p, 0.), box = vec3(room, D);
    vec3 tm = (mix(vec3(0.), box, step(0., dir)) - at) / (dir + vec3(1e-4) * sign(dir + 1e-6));
    float t = min(min(tm.x, tm.y), tm.z); vec3 h = at + dir * t;
    float w = fract(sd * 5.31);
    vec3 paint = mix(vec3(0.52, 0.42, 0.34), vec3(0.26, 0.34, 0.42), step(0.5, w)), c = paint;
    if (t == tm.y && dir.y < 0.) c *= 0.5;
    else if (t == tm.z) {
      c *= 1. - 0.75 * step(rBox(h.xy - vec2(room.x * (0.3 + 0.4 * w), 0.7), vec2(0.42, 0.95)), 0.);
      c = mix(c, 1.2 * vec3(fract(sd * 11.), fract(sd * 17.), fract(sd * 23.)), step(rBox(h.xy - vec2(room.x * (0.72 - 0.4 * w), 1.75), vec2(0.30, 0.24)), 0.));
    } else if (t != tm.y) c *= 0.7;
    // one lamp hung in the middle of the room: a pool of light round it, the corners left dark
    vec3 L = h - vec3(room.x * (0.35 + 0.3 * w), room.y - 0.45, D * 0.5);
    c *= 0.16 + 1.9 * exp(-dot(L, L) * 0.55);
    // drapes at the window's sides, in folds
    float dr = min(p.x, room.x - p.x), dw = room.x * (0.13 + 0.12 * fract(sd * 29.));
    if (dr < dw) c = mix(vec3(0.42, 0.30, 0.24), vec3(0.30, 0.34, 0.40), step(0.6, fract(sd * 41.))) * (0.55 + 0.45 * sin(p.x * 46.)) * 0.55;
    return c * lamp;
  }
  // a word off the neon atlas (its field: 0.5 at the letters' edge). cell as Neon.ts numbers them; t: 0..1 across the
  // cell, up its height
  vec4 rCell(float id) {
    return id < 32. ? vec4(mod(id, 4.) * 256., floor(id / 4.) * 64., 256., 64.) : id < 48. ? vec4((id - 32.) * 64., 512., 64., 256.)
      : id < 56. ? vec4(mod(id - 48., 4.) * 256., 768. + floor((id - 48.) / 4.) * 128., 256., 128.) : vec4(mod(id - 56., 4.) * 256., 1024. + floor((id - 56.) / 4.) * 64., 256., 64.);
  }
  float rWord(sampler2D m, float id, vec2 t) {
    vec4 c = rCell(id); vec2 q = clamp(t, 0.004, 0.996);
    return texture2D(m, vec2(c.x + q.x * c.z, 1280. - c.y - c.w + q.y * c.w) / vec2(1024., 1280.)).r * step(abs(t.x - 0.5), 0.5) * step(abs(t.y - 0.5), 0.5);
  }
  // a picture for a sign box, -0.5..0.5 each way: how far outside its strokes (metres of the unit square)
  float rIcon(vec2 p, float k) {
    if (k < 1.) {        // a bowl, chopsticks, steam
      float d = max(length(p - vec2(0., 0.02)) - 0.31, p.y - 0.0);
      d = min(d, rSeg(p, vec2(-0.02, 0.05), vec2(0.30, 0.34)) - 0.018); d = min(d, rSeg(p, vec2(-0.12, 0.05), vec2(0.20, 0.38)) - 0.018);
      return min(d, min(abs(p.x + 0.20 - 0.03 * sin(p.y * 30.)) - 0.016, 9.) + 9. * step(0.35, abs(p.y - 0.19) * 2.2));
    }
    if (k < 2.) {        // a cup with a straw and its pearls
      float w = 0.19 + 0.12 * (p.y + 0.1), d = abs(max(abs(p.x) - w, abs(p.y + 0.10) - 0.26)) - 0.018;
      d = min(d, rSeg(p, vec2(0.02, 0.0), vec2(0.13, 0.42)) - 0.022);
      vec2 g = vec2(mod(p.x + 0.05, 0.1) - 0.05, mod(p.y + 0.05, 0.1) - 0.05); return min(d, max(length(g) - 0.032, max(abs(p.x) - 0.13, abs(p.y + 0.25) - 0.09)));
    }
    if (k < 3.) {        // a star
      float a = atan(p.x, p.y), m = abs(mod(a + 0.6283, 1.2566) - 0.6283); float r = length(p);
      return r * cos(m) - 0.16 + 0.42 * max(r * sin(m) - 0.0, 0.) - 0.02;
    }
    if (k < 4.) {        // a fish
      float d = length(p * vec2(1., 1.7) - vec2(-0.06, 0.)) - 0.25; vec2 t = p - vec2(0.17, 0.);
      d = min(d, max(abs(t.y) - t.x * 0.95, t.x - 0.18)); return max(d, 0.035 - length(p - vec2(-0.18, 0.03)));
    }
    if (k < 5.) return min(rBox(p, vec2(0.10, 0.31)), rBox(p, vec2(0.31, 0.10)));   // a chemist's cross
    if (k < 6.) return max(length(p) - 0.31, 0.27 - length(p - vec2(0.15, 0.09)));  // a moon
    if (k < 7.) {        // a note
      float d = min(length((p - vec2(-0.14, -0.22)) * vec2(1., 1.3)) - 0.10, length((p - vec2(0.18, -0.16)) * vec2(1., 1.3)) - 0.10);
      d = min(d, min(rSeg(p, vec2(-0.05, -0.2), vec2(-0.05, 0.26)), rSeg(p, vec2(0.27, -0.14), vec2(0.27, 0.32))) - 0.02); return min(d, rSeg(p, vec2(-0.05, 0.24), vec2(0.27, 0.30)) - 0.045);
    }
    p.y = abs(fract((p.y + 0.42) / 0.28) - 0.5) < 0.6 ? (fract((p.y + 0.42) / 0.28) - 0.5) * 0.28 + 9. * step(0.42, abs(p.y)) : 9.;   // chevrons pointing down to the door
    return abs(p.y - abs(p.x) * 0.55 + 0.07) - 0.035 + 9. * step(0.26, abs(p.x));
  }
`;
