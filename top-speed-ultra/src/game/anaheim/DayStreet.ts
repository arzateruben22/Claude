import { STREETS_CLOSED } from '../streets-open';

// Ultra leap 4 (owner, 2026-12-22): Anaheim's streets by day on High and Ultra. The street shader's own materials:
// asphalt with patches, cracks and tyre polish, gutters and scored concrete, brick, stucco and stone fronts with
// recessed windows, shop interiors, awnings, and the sun's own shade in the reveals (worked out, no shadow pass).
// Everything is mixed in by urbanDay: 0 at dusk, at night and in Retro, where the old street is drawn untouched.
//
// citySkin, one byte a corner (Batch.skin). On paving: the walk's half road width in eighths of a metre, or the road's
// lanes * 32 + the margin outside them. Else 0 plain, 1 old crown, 2 palm trunk, 4 hedge, 6 planted bed, and from 16 a
// building: 16 + seed (0..59) + 60 * role (wall, trim, awning, metal; on glass: window, -, door, shop window).
export const DAY_GLSL = /* glsl */ `
  uniform float urbanDay; uniform vec3 urbanSun; uniform sampler2D urbanGrain; varying float citySkin;
  float citySun = 1., cityOpen = 1.; vec3 dayGlow = vec3(0.);
  float dHash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float dBand(float d, float w, float aa) { return (1. - smoothstep(w, w + aa, d)) * min(1., 2.5 * w / max(aa, 1e-5)); }
  // (neon pass 4, step 4) the film on a building's glass: two colours, turning from one to the other as you pass
  vec3 dayFilm(float s, float turn) {
    vec3 a = s < 0.26 ? vec3(0.16, 0.92, 1.18) : s < 0.46 ? vec3(0.14, 1.02, 0.74) : s < 0.66 ? vec3(1.32, 0.40, 0.86) : s < 0.82 ? vec3(1.42, 0.80, 0.26) : vec3(0.26, 0.46, 1.42);
    vec3 b = s < 0.26 ? vec3(0.66, 0.42, 1.36) : s < 0.46 ? vec3(0.20, 0.72, 1.30) : s < 0.66 ? vec3(1.44, 0.74, 0.34) : s < 0.82 ? vec3(1.36, 0.42, 0.62) : vec3(0.24, 1.04, 1.16);
    return mix(a, b, clamp(turn, 0., 1.));
  }
  // what a pane or a shop window mirrors: the sky down to the roofs across the street, then their sunlit fronts
  vec3 dayMirror(vec3 r) {
    float roofs = 0.16 + 0.14 * dHash(floor(vec2(atan(r.x, r.z) * 7., 3.)));
    vec3 sky = mix(urbanSky * 1.05, vec3(0.10, 0.23, 0.52), clamp(r.y * 1.7, 0., 1.));
    float fc = dHash(floor(vec2(atan(r.x, r.z) * 9., 5.)));
    vec3 street = r.y > 0. ? (fc < 0.3 ? vec3(0.44, 0.22, 0.15) : fc < 0.55 ? vec3(0.13, 0.33, 0.36) : fc < 0.8 ? vec3(0.44, 0.37, 0.26) : vec3(0.33, 0.19, 0.39)) : vec3(0.13, 0.13, 0.13);
    return mix(street, sky, smoothstep(roofs - 0.02, roofs + 0.02, r.y));
  }
  // leaves blown down along the kerb: one to a hand's square, thinning out by k
  vec4 dLeaf(vec2 q, float k) {
    vec2 c = q * 4.6, i = floor(c); float h = dHash(i + 0.5);
    vec2 p = fract(c) - 0.3 - 0.4 * vec2(fract(h * 31.), fract(h * 57.)); float a = h * 90.;
    p = vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a));
    float on = step(1. - 0.34 * k, h) * step(abs(p.y), 0.10 - 1.7 * p.x * p.x);
    return vec4(mix(vec3(0.42, 0.27, 0.05), vec3(0.17, 0.085, 0.035), fract(h * 77.)), on);
  }
  // a building's wall, by its seed: brick in running bond, stucco, or cut stone. q in metres.
  vec3 dayWall(vec2 q, vec2 f, float sd, vec4 t1, vec4 t2) {
    float pick = fract(sd * 7.77), tone = 0.86 + 0.28 * t2.g;
    if (sd < 0.22) {
      // (step 4) glazed tile, stacked: one strong colour a building, each tile its own firing, the glaze's shine on it
      vec3 c = pick < 0.24 ? vec3(0.030, 0.23, 0.25) : pick < 0.44 ? vec3(0.50, 0.135, 0.095) : pick < 0.62 ? vec3(0.055, 0.105, 0.33) : pick < 0.80 ? vec3(0.54, 0.29, 0.045) : vec3(0.27, 0.075, 0.27);
      vec2 b = q / vec2(0.15, 0.30), g = fract(b); float near = 1. - smoothstep(0.04, 0.14, f.y), h = dHash(floor(b));
      float joint = max(dBand(min(g.x, 1. - g.x) * 0.15, 0.004, f.x), dBand(min(g.y, 1. - g.y) * 0.30, 0.004, f.y));
      c *= (1. + near * 0.55 * (h - 0.5)) * (1. + near * 0.35 * smoothstep(0.75, 0.95, g.y));
      return mix(c, vec3(0.42, 0.40, 0.37), joint * near * 0.7) * tone;
    }
    if (sd >= 0.40 && sd < 0.62) {
      // pale ceramic panels, 1.2 by 2.4 m, one in seven in the building's second colour
      vec3 c = pick < 0.35 ? vec3(0.76, 0.75, 0.73) : pick < 0.55 ? vec3(0.74, 0.58, 0.55) : pick < 0.78 ? vec3(0.52, 0.68, 0.70) : vec3(0.73, 0.66, 0.50);
      vec3 c2 = pick < 0.35 ? vec3(0.06, 0.40, 0.44) : pick < 0.55 ? vec3(0.62, 0.13, 0.20) : pick < 0.78 ? vec3(0.10, 0.20, 0.46) : vec3(0.60, 0.26, 0.07);
      vec2 b = q / vec2(1.2, 2.4), g = fract(b); float h = dHash(floor(b) + sd * 40.);
      float joint = max(dBand(min(g.x, 1. - g.x) * 1.2, 0.010, f.x), dBand(min(g.y, 1. - g.y) * 2.4, 0.010, f.y));
      return mix(c, c2, step(0.86, h)) * (0.93 + 0.14 * fract(h * 7.)) * (0.94 + 0.12 * t1.r) * (1. - 0.6 * joint);
    }
    if (sd >= 0.80 && sd < 0.92) {
      // ribbed metal, anodised
      vec3 c = pick < 0.34 ? vec3(0.10, 0.27, 0.33) : pick < 0.62 ? vec3(0.42, 0.20, 0.13) : pick < 0.82 ? vec3(0.21, 0.17, 0.36) : vec3(0.40, 0.42, 0.44);
      float rib = abs(fract(q.x / 0.20) - 0.5) * 2., near = 1. - smoothstep(0.06, 0.16, f.x);
      return c * mix(1., 0.62 + 0.75 * rib, near) * (0.92 + 0.16 * t2.g) * (1. - 0.45 * dBand(abs(fract(q.y / 3.6) - 0.5) * 3.6, 0.012, f.y));
    }
    if (sd < 0.40) {
      vec3 c = pick < 0.40 ? vec3(0.30, 0.105, 0.065) : pick < 0.62 ? vec3(0.21, 0.085, 0.065) : pick < 0.84 ? vec3(0.42, 0.24, 0.145) : vec3(0.52, 0.47, 0.40);
      vec2 b = q / vec2(0.235, 0.082); b.x += 0.5 * mod(floor(b.y), 2.);
      vec2 g = fract(b); float near = 1. - smoothstep(0.03, 0.11, f.y);
      float joint = max(dBand(min(g.x, 1. - g.x) * 0.235, 0.004, f.x), dBand(min(g.y, 1. - g.y) * 0.082, 0.004, f.y));
      float h = dHash(floor(b));
      c *= 1. + near * (0.75 * (h - 0.5) - 0.35 * step(0.93, h));
      // (the lit top edge of each course, the dark under it)
      c *= 1. + near * 0.22 * (smoothstep(0.6, 0.95, g.y) - (1. - smoothstep(0.05, 0.35, g.y)));
      return mix(c, vec3(0.36, 0.32, 0.27) * (pick < 0.62 ? 0.8 : 1.), joint * near * 0.75) * tone * (0.86 + 0.28 * t1.r);
    }
    if (sd < 0.80) {
      vec3 c = pick < 0.28 ? vec3(0.66, 0.56, 0.41) : pick < 0.48 ? vec3(0.62, 0.41, 0.25) : pick < 0.66 ? vec3(0.55, 0.30, 0.20) : pick < 0.84 ? vec3(0.68, 0.64, 0.56) : vec3(0.40, 0.44, 0.40);
      float lift = min(abs(fract(q.y / 3.8) - 0.5) * 3.8, abs(fract(q.x / 7.6) - 0.5) * 7.6);
      return c * tone * (0.90 + 0.20 * t1.r) * (1. - 0.35 * dBand(lift, 0.008, max(f.x, f.y))) * (1. - 0.25 * t2.b * step(0.6, t2.a));
    }
    vec3 c = pick < 0.6 ? vec3(0.56, 0.49, 0.38) : vec3(0.44, 0.43, 0.41);
    vec2 b = q / vec2(1.2, 0.6); b.x += 0.5 * mod(floor(b.y), 2.); vec2 g = fract(b);
    float joint = max(dBand(min(g.x, 1. - g.x) * 1.2, 0.006, f.x), dBand(min(g.y, 1. - g.y) * 0.6, 0.006, f.y));
    return c * tone * (0.88 + 0.24 * dHash(floor(b) + 3.)) * (0.86 + 0.28 * t1.r) * (1. - 0.5 * joint);
  }
`;
export const DAY_SURFACE = /* glsl */ `
      if (urbanDay > 0.001 && tube < 0.5 && street.x > -4095.) {
        vec3 wn = normalize(cityNor); if (dot(wn, vViewPosition * mat3(viewMatrix)) < 0.) wn = -wn;
        float skin = floor(citySkin + 0.5), flat_ = step(0.97, abs(wn.y)), glassy_ = max(step(0.5, cyber), step(0.001, curtain));
        vec2 tg = normalize(vec2(-wn.z, wn.x) + vec2(1e-5, 0.));
        vec2 q = flat_ > 0.5 ? cityPos.xz : vec2(dot(cityPos.xz, tg), cityPos.y);${STREETS_CLOSED ? '' : /* glsl */ `
        // Smooth shaft normals rotate around the trunk. A fixed local
        // projection keeps the existing grain from averaging to a blur.
        bool palmBark = urbanDetail && skin == 2. && street.x == 0.;
        if (palmBark) q.x = dot(cityPos.xz + vec2(7879.2,8413.75),vec2(.8,-.6));`}
        vec2 qx = dFdx(q), qy = dFdy(q);
        // (v120: up a wall the slopes are measured from the eye, not off the map's own large numbers: StreetMesh.ts, the shop windows)
        if (flat_ < 0.5) { vec3 ex = -dFdx(vViewPosition) * mat3(viewMatrix), ey = -dFdy(vViewPosition) * mat3(viewMatrix);
          qx = vec2(dot(ex.xz, tg), ex.y); qy = vec2(dot(ey.xz, tg), ey.y); }
        vec2 f = abs(qx) + abs(qy);
        // (the panel's own slopes, for metres along a window bay and up it)
        vec4 pg = vec4(dFdx(street.y), dFdy(street.y), dFdx(street.w), dFdy(street.w));
        vec4 t1 = texture2D(urbanGrain, q * 0.62), t2 = texture2D(urbanGrain, q * 0.043);
        float far = length(vViewPosition), fw = max(f.x, f.y);
        vec3 raw = vColor.rgb, day = diffuseColor.rgb;
        if (street.x > 0.95) {
          // ---- asphalt
          vec4 t3 = vec4(0.5, 0.5, 0., 0.5); if (far < 60.) t3 = texture2D(urbanGrain, q.yx * 0.17);
          float lanes = floor(skin / 32.), margin = (skin - lanes * 32.) * 0.125, lane = street.y, st = street.x;
          if (lanes == 0. && skin > 0.5) lanes = 8.; // StreetMesh packs 8 into the unused asphalt code.
          vec3 road = vec3(0.066, 0.073, 0.086) * (0.52 + 0.96 * t1.r) * (0.72 + 0.56 * t2.g);
          float wheel = abs(abs(fract(lane) - 0.5) - 0.235);
          road *= 1. + 0.17 * (1. - smoothstep(0.03, 0.17, wheel)) * (0.5 + t3.g);           // tyres polish two paths pale
          road *= 1. - 0.15 * (1. - smoothstep(0.02, 0.13, abs(fract(lane) - 0.5))) * (0.3 + t3.a);  // and drips darken the middle
          // a repair: a darker square of new mix with a sealed edge
          vec2 pc = vec2(st / 13., lane), pi2 = floor(pc), pf = fract(pc); float ph = dHash(pi2 + 5.);
          vec2 half_ = vec2(0.10 + 0.24 * fract(ph * 37.), 0.22 + 0.24 * fract(ph * 91.));
          vec2 pd = (abs(pf - 0.5) - half_) * vec2(13., 3.66); float pe = max(pd.x, pd.y) + 0.03 * (t3.a - 0.5);
          float patch_ = step(0.80, ph) * step(0., lane) * step(lane, max(lanes, 1.));
          road *= 1. - patch_ * (1. - smoothstep(0., f.x + f.y + 0.01, pe)) * (0.25 - 0.2 * fract(ph * 17.));
          road *= 1. - 0.34 * patch_ * dBand(abs(pe), 0.022, f.x + f.y);
          // cracks where the road is oldest, some filled with tar
          float old = smoothstep(0.50, 0.78, t2.a);
          road *= 1. - 0.46 * smoothstep(0.62, 0.93, t3.b - 0.12 * t1.r) * old;
          // an iron cover now and then
          vec2 mc = vec2(st / 41., lane), mf = (fract(mc) - vec2(0.5, 0.5)) * vec2(41., 3.66); float mr = length(mf);
          if (${STREETS_CLOSED ? '' : '!hbPaving && '}mr < 0.6 && dHash(floor(mc) + 9.) > 0.66) {
            float lid = 1. - smoothstep(0.36, 0.36 + fw, mr);
            road = mix(road, vec3(0.085, 0.078, 0.072) * (0.75 + 0.5 * step(0.5, fract(mf.x * 9.)) * step(0.5, fract(mf.y * 9.))), lid) * (1. - 0.6 * dBand(abs(mr - 0.38), 0.02, fw));
          }
          // the concrete gutter pan along the kerb, its joint, the grit and the leaves the wind leaves there
          if (skin > 0.5 && street.y < 12.) {
            float edge = margin + min(lane, lanes - lane) * 3.66;
            float pan = 1. - smoothstep(0.46, 0.46 + f.x + f.y, edge);
            vec3 conc = vec3(0.31, 0.295, 0.265) * (0.72 + 0.5 * t1.r) * (0.75 + 0.5 * t3.g) * (1. - 0.4 * dBand(abs(fract(st / 3.) - 0.5) * 3., 0.01, fw));
            road = mix(road, conc, pan) * (1. - 0.45 * dBand(abs(edge - 0.46), 0.012, fw));
            if (far < 40. && edge < 1.1) { vec4 lf = dLeaf(q, exp(-max(edge, 0.) * 2.4)); road = mix(road, lf.rgb, lf.a); }
            road *= 1. - 0.42 * exp(-max(edge, 0.) * 7.) - 0.16 * exp(-max(edge - 0.46, 0.) * 2.2);
          }
          // (the step out of the car: the plain tone the walking page's asphalt wears at the swap too, CabinStep.bare)
          day = mix(road, diffuseColor.rgb, urbanBare);
          // (step 4) a little sheen on the polished paths: the sky, low toward the horizon
          vec3 er = normalize(-vViewPosition * mat3(viewMatrix)); float gz = pow(1. - clamp(-er.y, 0., 1.), 6.);
          dayGlow = urbanSky * gz * (0.10 + 0.16 * (1. - smoothstep(0.03, 0.17, wheel))) * (0.6 + 0.8 * t2.g) * (1. - urbanBare);
        } else if (street.x < 0. && abs(street.y) > 0.01) {
          // ---- the walk: scored squares, each its own pour, stains, spots of gum; darker at the kerb and the walls
          float w = skin * 0.125, d = abs(street.y) * (w + 2.8) - w, st = -street.x;
          vec2 sq = vec2(st / 1.6, d / 1.4), sf = abs(fract(sq) - 0.5), id = floor(sq);
          vec3 c = vec3(0.41, 0.385, 0.34) * (0.80 + 0.36 * t1.r) * (0.80 + 0.36 * t2.g) * (0.88 + 0.22 * dHash(id));
          float jx = (0.5 - sf.x) * 1.6, jy = (0.5 - sf.y) * 1.4, joint = max(dBand(jx, 0.011, fw), dBand(jy, 0.009, fw));
          c *= (1. + 0.10 * (1. - smoothstep(0.03, 0.06, min(jx, jy)))) * (1. - 0.52 * joint);
          c *= 1. - 0.30 * smoothstep(0.62, 0.85, t2.a) - 0.38 * smoothstep(0.5, 0.9, texture2D(urbanGrain, q * 0.21).b) * step(0.7, dHash(id + 7.));
          vec2 gc = q * 2.3, gi = floor(gc); float gh = dHash(gi);
          c *= 1. - 0.35 * step(0.86, gh) * (1. - smoothstep(0.03, 0.06, length(fract(gc) - 0.2 - 0.6 * vec2(fract(gh * 31.), fract(gh * 57.)))));
          c *= 1. - 0.30 * exp(-max(2.8 - d, 0.) * 3.);
          if (far < 40.) { vec4 lf = dLeaf(q + 3.1, 0.75 * exp(-max(d - 0.2, 0.) * 1.7) + 0.35 * exp(-max(2.8 - d, 0.) * 3.)); c = mix(c, lf.rgb, lf.a); }
          day = c;
        } else if (street.x < 0. || skin == 2.) {
          // a palm's trunk: old leaf scars, a fibrous grain
          float ring = fract(cityPos.y * 5.5 + 0.35 * t1.g);
          day = vec3(0.25, 0.195, 0.145) * (0.55 + 0.75 * t1.a) * (0.68 + 0.42 * smoothstep(0.05, 0.4, ring)) * smoothstep(-0.8, 1.2, cityPos.y);${STREETS_CLOSED ? '' : '\n          if (palmBark) day = mix(day,raw,.52);'}
        } else if (skin == 4. || skin == 6.) {
          // a hedge: leaves over a dark inside; a bed: bark mulch and ground cover
          vec4 t4 = texture2D(urbanGrain, q * 1.7);
          float lf = 0.5 * t4.a + 0.35 * t1.a + 0.25 * t1.r;
          day = skin == 4. ? mix(vec3(0.018, 0.040, 0.012), vec3(0.13, 0.20, 0.055), smoothstep(0.25, 0.85, lf)) * mix(1., smoothstep(-0.1, 0.9, cityPos.y), 1. - flat_)
            : mix(vec3(0.10, 0.062, 0.038) * (0.4 + 1.2 * t4.r), vec3(0.09, 0.15, 0.04) * (0.5 + t1.a), smoothstep(0.42, 0.62, t2.a * 0.5 + t1.a * 0.5));
        } else if (skin >= 16.) {
          // ---- a building
          float role = floor((skin - 16.) / 60.), sd = fract((skin - 16. - role * 60.) * 0.61803 + 0.137), glassy = step(0.5, cyber);
          vec3 ls = vec3(dot(urbanSun.xz, tg), urbanSun.y, max(dot(urbanSun, wn), 0.001));
          vec3 ray = normalize(-vViewPosition * mat3(viewMatrix)), rt = vec3(dot(ray.xz, tg), ray.y, max(-dot(ray, wn), 0.06));
          vec3 stone = sd < 0.4 ? vec3(0.53, 0.465, 0.36) : fract(sd * 5.3) < 0.6 ? vec3(0.57, 0.53, 0.46) : vec3(0.34, 0.27, 0.21);
          stone *= (0.88 + 0.2 * t1.r) * (0.86 + 0.24 * t2.g);
          vec3 paintC = fract(sd * 3.1) < 0.3 ? vec3(0.030, 0.055, 0.075) : fract(sd * 3.1) < 0.55 ? vec3(0.035, 0.065, 0.045) : fract(sd * 3.1) < 0.8 ? vec3(0.055, 0.042, 0.035) : vec3(0.22, 0.035, 0.03);
          float grime = (1. - 0.42 * exp(-max(q.y, 0.) * 2.6)) * (1. - 0.16 * smoothstep(0.5, 0.8, t2.a));
          if (curtain > 0.) {
            // a curtain wall: deep glass with the sky in it, bright only where the sun is
            float fr = 0.10 + 0.90 * pow(1. - clamp(rt.z, 0., 1.), 4.);
            vec3 film = dayFilm(fract(sd * 3.3), 1. - rt.z + 0.12 * (curtain - 1.));
            day = film * 0.045; dayGlow = dayMirror(reflect(ray, wn)) * mix(film, vec3(1.), 0.75 * fr) * (0.42 + 0.7 * fr) * (0.55 + 0.45 * curtain);
          } else if (glassy < 0.5) {
            if (flat_ > 0.5) day = vec3(0.30, 0.285, 0.26) * (0.8 + 0.35 * t1.r) * (0.75 + 0.5 * t2.g);
            else if (role < 0.5) { day = dayWall(q, f, sd, t1, t2) * grime; cityOpen = 0.75 + 0.25 * smoothstep(0., 1.6, q.y); }
            else if (role < 1.5) day = stone * (1. - 0.35 * dBand(abs(fract(q.x / 1.5) - 0.5) * 1.5, 0.006, f.x));
            else if (role < 2.5) {
              float stripe = fract(sd * 11.) < 0.55 ? step(0.5, fract(q.x / 0.62)) : 0.;
              day = mix(paintC * 1.5 + 0.02, vec3(0.62, 0.57, 0.47), stripe) * (0.86 + 0.25 * t1.r);
              cityOpen = 0.9;
            } else day = mix(raw, vec3(dot(raw, vec3(0.33))), 0.5) * (0.85 + 0.3 * t1.r);
          } else {
            // ---- a bay of glass: the wall runs on round an opening, and the window sits back in it
            float slope = max(length(pg.xy), 1e-7), sg = sign(dot(pg.xy, vec2(qx.x, qy.x)) + 1e-9);
            float gb = street.w * 255., tv = clamp(gb > 60. ? (gb - 81.) / 139. : (gb - 4.) / 12., 0., 1.);
            float bw = clamp(length(vec2(qx.x, qy.x)) / slope, 0.7, 7.), wh = clamp(length(vec2(qx.y, qy.y)) / max(length(pg.zw) * 255. / (gb > 60. ? 139. : 12.), 1e-7), 0.4, 6.);
            vec2 p = vec2(fract(street.y) * bw, tv * wh); float bay = floor(street.y), bh = dHash(vec2(bay, floor(cityPos.y / 3.) + sd * 60.));
            if (sg < 0.) { p.x = bw - p.x; }
            bool shop = role > 2.5, door = role > 1.5 && !shop;
            float side = shop ? 0.10 : door ? 0.05 : bw < 1.9 ? 0.10 : 0.5 * (bw - clamp(bw - 1.05, 1.1, 2.3));
            vec2 lo = vec2(side, shop ? 0.42 : door ? 0.02 : wh > 1.3 ? 0.17 : 0.05), hi = vec2(bw - side, wh - (shop ? 0.10 : door ? 0.03 : wh > 1.3 ? 0.20 : 0.05));
            vec2 out_ = max(lo - p, p - hi); float e = max(out_.x, out_.y), aw = fw + 0.002;
            // the awning's shade down the front, from its lip at 2.5 m
            float under = shop || door ? smoothstep(2.5 - 0.98 * ls.y / ls.z - 0.03, 2.5 - 0.98 * ls.y / ls.z + 0.03, q.y) : 0.;
            citySun = 1. - under; cityOpen = shop || door ? 1. - 0.45 * smoothstep(0.6, 2.5, q.y) : 1.;
            if (e > 0.) {
              day = shop || door ? paintC * (1. + 0.35 * dBand(abs(out_.y - 0.10), 0.012, aw)) : dayWall(q, f, sd, t1, t2) * grime;
              if (!shop && !door) {
                // a stone sill, proud of the wall, with its shade under it; a lintel over
                float sill = step(p.y, lo.y) * step(lo.y - 0.12, p.y) * step(out_.x, 0.09), head = step(hi.y, p.y) * step(out_.x, 0.12) * step(p.y, hi.y + 0.17);
                float cast_ = step(p.y, lo.y - 0.12) * step(out_.x, 0.09);
                day = mix(day, stone * 1.08, max(sill, head * step(fract(sd * 9.), 0.7)));
                citySun *= 1. - 0.75 * cast_;
                day *= 1. - 0.4 * dBand(abs(e), 0.008, aw);
              }
            } else {
              float deep = shop ? 0.16 : door ? 0.10 : 0.20;
              vec2 g = p + rt.xy / rt.z * deep;                                     // where the eye's ray meets the glass
              vec2 go = max(lo - g, g - hi); float fine = 1. - smoothstep(0.08, 0.35, fw);
              vec2 sp = g + ls.xy / ls.z * deep; vec2 so = max(lo - sp, sp - hi);   // and where the sun's came in
              if (max(go.x, go.y) > 0. && fine > 0.) {
                // the reveal: the lintel's soffit dark, the sill bright, the jambs by the sun's side
                day = (shop || door ? paintC : go.y > go.x ? stone : dayWall(q, f, sd, t1, t2)) * (go.y > go.x ? (g.y > hi.y ? 0.35 : 1.) : 0.72);
                citySun *= go.y > go.x ? (g.y > hi.y ? 0. : 1.) : (g.x > hi.x ? step(ls.x, 0.) : step(0., ls.x)); cityOpen *= 0.6;
              } else {
                citySun *= mix(0.6, 1. - smoothstep(-0.015, 0.015, max(so.x, so.y)), fine);
                float ge = -max(go.x, go.y), ow = hi.x - lo.x, oh = hi.y - lo.y;
                vec2 gq = g - lo;
                float bars = 1. - smoothstep(0.045, 0.045 + aw, ge);
                bars = max(bars, dBand(abs(gq.x - ow * 0.5), shop ? 0.018 : 0.03, aw) * step(1.2, ow));
                if (shop) bars = max(bars, dBand(abs(g.y - 2.02), 0.022, aw)); else if (!door && oh > 1.) bars = max(bars, dBand(abs(gq.y - oh * 0.52), 0.026, aw));
                vec3 frameC = shop || door ? paintC : fract(sd * 13.) < 0.5 ? vec3(0.58, 0.55, 0.50) : paintC;
                float fr = 0.07 + 0.93 * pow(1. - clamp(rt.z, 0., 1.), 5.);
                vec3 mir = dayMirror(reflect(ray, wn)) * fr * (shop ? 1.3 : 1.9) * (1. - 0.5 * under), room = vec3(0.012, 0.014, 0.016);
                // (step 4) the upper windows wear the building's film: its colour in the pane, more of the sky in it
                if (!shop && !door) { vec3 film = dayFilm(fract(sd * 3.3), 1. - rt.z + 0.2 * (bh - 0.5));
${STREETS_CLOSED ? '' : /* glsl */ `
                  // Hotel glazing uses a single low-iron tint. Keep the
                  // original per-room value to suggest half-drawn shades.
                  if (urbanHarbor && cityPos.y > 3.2 && cityPos.x > -8010. && cityPos.x < -7909. &&
                      cityPos.z > -8518. && cityPos.z < -8435.) {
                    film = mix(vec3(.56,.67,.69),film,.24);
                    frameC = mix(vec3(.17,.116,.084),frameC,.28);
                  }`}
                  mir = dayMirror(reflect(ray, wn)) * mix(film, vec3(1.), 0.7 * fr) * (0.34 + 0.8 * fr) * (0.8 + 0.4 * bh); room = film * (0.020 + 0.055 * citySun); }
                #ifndef CITY_HIGH
                ${STREETS_CLOSED ? '' : 'if (harborRoom.x >= 0.) room = harborRoom;\n                else '}if ((shop || door) && far < 70.) {
                  // a lit shop behind the glass: one box a bay, 3.2 m high and 4 m deep (the ray meets its walls once)
                  vec3 box_ = vec3(bw, 2.95, 3.0 + 1.6 * bh), dir = vec3(rt.xy, rt.z);
                  vec3 at = vec3(g, 0.); vec3 tm = (mix(vec3(0.), box_, step(0., dir)) - at) / (dir + vec3(1e-4) * sign(dir + 1e-6));
                  float t = min(min(tm.x, tm.y), tm.z); vec3 h = at + dir * t;
                  vec3 lamp = mix(vec3(1.0, 0.76, 0.48), vec3(1.0, 0.90, 0.76), bh), wallC = mix(vec3(0.25, 0.185, 0.125), vec3(0.12, 0.17, 0.165), step(0.5, fract(sd * 21.)));
                  float haze_ = 1. - smoothstep(18., 70., far);
                  if (t == tm.y) {
                    room = dir.y > 0. ? vec3(0.34) + 2.6 * (1. - smoothstep(0.10, 0.16, length(fract(h.xz * vec2(1.1, 0.9)) - 0.5)))
                      : vec3(0.20, 0.12, 0.07) * (0.7 + 0.5 * dHash(floor(vec2(h.x * 7., h.z * 0.8))));
                  } else {
                    // shelves of goods in rows on the back wall and the sides, a lit cornice over them
                    vec2 s = t == tm.z ? h.xy : h.zy; vec2 sg = vec2(s.x * 8.5, s.y * 2.7), si = floor(sg), sf = fract(sg);
                    float ih = dHash(si + bay * 7. + sd * 90.), on = step(0.35, s.y) * step(s.y, 2.35);
                    float item = on * step(0.1, sf.x) * step(sf.x, 0.6 + 0.4 * ih) * step(0.10, sf.y) * step(sf.y, 0.35 + 0.5 * fract(ih * 7.));
                    vec3 goods = mix(vec3(0.42, 0.25, 0.12), vec3(fract(ih * 13.), fract(ih * 29.), fract(ih * 43.)), 0.34);
                    goods *= mix(vec3(1.25, 0.95, 0.7), vec3(0.75, 1., 1.05), step(0.5, dHash(vec2(floor(si.x / 4.), si.y)))) * (0.45 + 0.9 * fract(ih * 19.));
                    room = mix(wallC * (1. - 0.5 * on * step(sf.y, 0.08)), goods, item * haze_) * (0.75 + 0.6 * smoothstep(1.0, 2.7, s.y)) + 0.9 * step(abs(s.y - 2.52), 0.035);
                  }
                  room *= lamp * (1.15 - 0.14 * h.z);
                  // a table in the window with things on it
                  float tz = 0.7 / dir.z; vec2 m = g + dir.xy * tz;
                  if (tz < t && !door) {
                    float mh = dHash(vec2(floor(m.x * 3.2), bay)), top_ = 0.86 + 0.42 * mh;
                    float obj = step(abs(fract(m.x * 3.2) - 0.5), 0.18 + 0.22 * fract(mh * 9.)) * step(m.y, top_) * step(0.3, mh);
                    room = mix(room, m.y < 0.86 ? vec3(0.16, 0.10, 0.06) : mix(vec3(0.5, 0.36, 0.2), vec3(fract(mh * 17.), fract(mh * 31.), fract(mh * 5.)), 0.5) * 0.8, max(obj, step(m.y, 0.86) * step(0.76, m.y)) * haze_);
                  }
                  room = room * 1.25 + 0.01;
                } else
                #endif
                if (shop) room = vec3(0.42, 0.31, 0.20) * (0.5 + 0.9 * tv);
                else if (!door) {
                  // blinds drawn part way, a curtain, or the dark of the room
                  float fall = hi.y - oh * (bh < 0.5 ? 0.15 + 1.1 * bh : 0.);
                  room = mix(room, vec3(0.34, 0.31, 0.26) * (0.8 + 0.2 * step(0.5, fract(g.y * 16.)) * fine), step(fall, g.y) * (0.30 + 0.7 * citySun) * 0.6);
                  room += vec3(0.20, 0.18, 0.15) * step(0.78, bh) * step(ow * 0.36, abs(gq.x - ow * 0.5)) * (0.4 + 0.5 * citySun);
                }
                day = mix(vec3(0.008), frameC, bars);
                dayGlow = (room + mir) * (1. - bars);
              }
            }
          }
          if (dot(urbanSun, wn) <= 0.) citySun = 0.;
        } else if (skin < 0.5 && street.x == 0. && street.y <= 0. && flat_ > 0.5 && cityPos.y < 0.4) {
          // ---- open ground: turf with dry patches, or a lot's asphalt and concrete in their own colour; worn paint
          float l = dot(raw, vec3(0.3333));
          if (raw.g > raw.b * 1.25 && raw.g >= raw.r * 0.92 && l < 0.35) {
            vec4 t4 = texture2D(urbanGrain, q * 0.19);
            day = mix(vec3(0.075, 0.125, 0.030), vec3(0.27, 0.235, 0.115), smoothstep(0.38, 0.85, 0.6 * t2.g + 0.5 * t4.a + 0.5 * (raw.r - raw.g))) * (0.45 + 0.65 * t1.r + 0.35 * t1.a);
          } else if (cityPos.y > 0.01 && cityPos.y < 0.03) day = mix(raw * (0.80 + 0.25 * t1.r), vec3(0.10), 0.75 * smoothstep(0.55, 0.8, 0.55 * t1.r + 0.65 * t2.a) * (1. - urbanBare));
          else day = raw * (0.62 + 0.62 * t1.r) * (0.72 + 0.56 * t2.g) * (1. - 0.4 * t2.b * step(0.5, t2.a));
        } else day = (raw + 0.09 * step(cityPos.y, 0.3) * step(0.15, raw.g) * (1. - flat_)) * (0.80 + 0.4 * t1.r) * (0.84 + 0.32 * t2.g);
        // (a front in the shade still has the sunlit street before it: its warm bounce)
        if (glassy_ < 0.5) dayGlow += day * vec3(0.17, 0.145, 0.115) * urbanSun.y * (1. - flat_) * exp(-max(cityPos.y, 0.) * 0.06);
        diffuseColor.rgb = mix(diffuseColor.rgb, day, urbanDay);
      }
`;
