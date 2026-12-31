import { STREETS_CLOSED } from '../../streets-open';

// ESTIMATED. Each row follows the forward path of one link in StreetGraph.
// Positions are in metres (station, offset right). Place iron only on the
// existing surface. Slots sit between the edge stripe and a raised kerb.
// Stop positions are the four calibrated bar centres in SURVEY.md.
//             cover      inlet      studs from/to   stop
export const pavingRuns = {
   6: [211.4,  5.16, 209.9, 11.24, 205, 215,   0],
   7: [ 29.6, -5.63,  20.2,-11.24,  12,  32,   0],
  10: [ 26.7, -5.03,  18.9, -7.64,  18, 137,  12.195],
  11: [277.2,  3.81, 301.6,  5.84, 262, 316,   0],
  12: [ 47.1,  3.41,  55.1,  5.84,  12,  59,  62.395],
  13: [ 27.1,  0.23,  20.6,  5.84,  18, 141,   0],
  15: [ 38.6,  0.31,  48.75, 5.84,  25,  48,  52.655],
  16: [ 26.3,  3.47,  20.9,  5.84,  18,  42,   0],
  18: [121.1,  1.94, 133.1,  7.64,  17, 134, 138.225],
} as const;

// Disambiguate adjoining links by quadrant, width and station. No new
// vertex attributes or texture reads. Station resets at each link, so a
// new survey must pass city-v2-paving-detail against the generated strips.
function run(id:keyof typeof pavingRuns) {
  const [s,d,u,v,a,b,bar]=pavingRuns[id];
  return `{ iron=vec4(${s},${d},${u},${v}); span=vec3(${a}.,${b}.,${bar.toFixed(3)}); }`;
}

export const HARBOR_GATE = STREETS_CLOSED ? 'const bool hbPaving = false;' : /* glsl */ `
      bool hbPaving = false;
      vec2 hbBlock = vec2(0.);
      if (urbanHarbor && urbanDetail && urbanRetro < .5 && urbanBare < 1. && street.x > .95 && street.y < 12.) {
        hbBlock = cityPos.xz + vec2(7879.2,8413.75);
        vec2 a = abs(hbBlock);
        hbPaving = (a.x < 21. && a.y > 10. && a.y < 150. && (citySkin < 128. || citySkin >= 192.))
          || (a.y < 10. && a.x > 9. && a.x < 150. && citySkin >= 128. && citySkin < 160.);
      }
`;

export const HARBOR_PAVING = STREETS_CLOSED ? '' : /* glsl */ `
      if (hbPaving && dot(vViewPosition,vViewPosition) < 2500.) {
        float s = street.x - 1., lanes = floor(citySkin / 32.), lane = street.y;
        float d = (lane - .5 * lanes) * 3.6;
        vec2 p = vec2(s,d), px = clamp(fwidth(p),.001,2.);
        float fw = max(px.x,px.y);
        float fade = (1. - smoothstep(24.,50.,length(vViewPosition))) * (1. - urbanBare);
        float trim = fade * (1. - smoothstep(.14,.48,fw));
        vec2 sun = lanes == 4. ? urbanSun.xz : vec2(-urbanSun.z, urbanSun.x)
          * (hbBlock.x > 0. || lanes == 6. ? 1. : -1.);
        vec4 iron;
        vec3 span;
        if (lanes == 4.) {
          if (hbBlock.x < 0.) ${run(18)} else ${run(10)}
        } else if (lanes == 6.) {
          if (s > 100.) ${run(6)} else ${run(7)}
        } else if (hbBlock.y > 0.) {
          if (hbBlock.x < 0.) ${run(16)} else ${run(15)}
        } else if (hbBlock.x > 0.) ${run(13)}
        else if (s > 200.) ${run(11)} else ${run(12)}

        // Brake dust and the first car's sump drips upstream of each
        // stop bar. The opposite lanes have no stop on this approach.
        if (span.z > 0. && abs(span.z-s) < 13. && (lanes != 4. || d * hbBlock.x < 0.)) {
          float back = (span.z - s) * (span.z < 15. ? -1. : 1.);
          float off = abs(fract(lane) - .5) * 3.6;
          float halt = smoothstep(.2,1.8,back) * (1. - smoothstep(3.,13.,back));
          float oil = (1. - smoothstep(.06,.62,off)) * (.08 + .29 * cNoise(p*2.8));
          float rub = .14 * (1. - smoothstep(.08,.4,abs(off - .83)));
          diffuseColor.rgb *= 1. - (rub + oil) * halt * fade;
        }

        vec2 lid = p - iron.xy, inlet = abs(p - iron.zw);
        if (trim > 0. && abs(lid.x) < 1.85 && abs(lid.y) < 1.3) {
          // An old sawcut with a thin irregular strip of bitumen. Keep
          // the pressed iron warm in the recesses and cool at worn edges.
          bool valve = lanes == 6. || iron.x > 200.;
          float k = valve ? .31 : 1., r = length(lid) / k;
          float aa = min(fw / k,.25);
          float grain = cNoise(lid*15.);
          vec2 cut = abs(lid + k * vec2(.086,-.104)) - k * vec2(.89 + .27*fract(iron.x),.68);
          float edge = max(cut.x,cut.y) + .036*(grain - .5);
          float seam = dBand(abs(edge),.01,fw);
          float fill = 1. - smoothstep(-.015,.015+fw,edge);
          diffuseColor.rgb *= 1. - trim * (.41 * seam + fill * (.09 + .13 * grain));
          float disk = 1. - smoothstep(.362-.5*aa,.37+.5*aa,r);
          float rim = dot(lid,sun)/max(.001,length(lid));
          float ring = dBand(abs(r - .352),.008,aa) + .62 * dBand(abs(r - .259),.004,aa);
          mat2 turn = mat2(.8,.6,-.6,.8);
          vec2 cell = fract(turn * lid * (21./k)) - .5;
          float rib = abs(cell.x) < abs(cell.y) ? cell.x : cell.y;
          float light = dot(turn*sun,abs(cell.x)<abs(cell.y) ? vec2(1.,0.) : vec2(0.,1.));
          float ribs = (1. - smoothstep(.06,.15,abs(rib))) * (1. - smoothstep(.01,.043,aa));
          float lug = 1. - smoothstep(.011,.017+aa,length(abs(lid/k) - vec2(0.,.215)));
          float band = 1. - smoothstep(.244,.254+aa,r);
          float fine = (cNoise(lid*154.)-.5) * (1. - smoothstep(.002,.012,fw));
          float metal = .041 + (.083+.043*rim) * ring + .049 * grain + .06*fine;
          metal += (.046+.088*light*sign(rib)) * ribs * band;
          metal *= 1. - .77 * max(lug,dBand(abs(r - .318),.004,aa));
          float mask = disk * trim;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.04,.97,.89)*metal,mask);
          dayGlow *= 1. - .5 * mask;
          glow *= 1. - .46 * mask;
        }

        // Flush 0.91 x 0.26 m frame. Transverse slots in two rows, a
        // centre rail and a fine polished rim. Average out the slot pitch
        // before it aliases. Grit collects on the shallow upstream apron.
        if (trim > 0. && inlet.x < 1.15 && inlet.y < .42) {
          float edge = max(inlet.x - .455,inlet.y - .13);
          float grate = 1. - smoothstep(-.003-.5*fw,.003+.5*fw,edge);
          float wear = 1. - smoothstep(0.,.23,edge);
          float lip = dBand(abs(edge+.018),.006,fw);
          float gap = fract((s - iron.z)*20.)-.5;
          float slot = 1. - smoothstep(.18,.26,abs(gap));
          float bevel = (1. - smoothstep(.034,.135,abs(abs(gap)-.29))) * (.48+sign(gap)*sun.x);
          float rail = (1. - smoothstep(.392,.413, inlet.x)) * (1. - smoothstep(.033,.041,abs(inlet.y-.052)));
          float coarse = smoothstep(.012,.05,px.x);
          float grit = (cNoise(p*92.)-.5) * (1. - smoothstep(.003,.017,fw));
          float ironK = (.081+.073*grit+.083*lip) * (1. - .84 * rail * mix(slot,.44,coarse));
          ironK += .11 * bevel * rail * (1. - coarse);
          float mask = grate * trim;
          diffuseColor.rgb *= 1. - .38 * wear * trim;
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(1.08,.98,.84) * ironK,mask);
          dayGlow *= 1. - .84 * mask;
          glow *= 1. - .68 * mask;
        }

        // Centre a 4 inch reflector in the gap of each 8 m skip. Omit
        // extended pocket lines. Amber sits inside the double yellow.
        if (s > span.x && s < span.y) {
          float index = floor(lane+.5);
          vec2 gap = abs(vec2(mod(s-1.5,8.) - 4., (lane-index) * 3.6));
          if (index > .5 && index < lanes-.5 && gap.x < 1. && gap.y < .36
              && !(lanes == 3. && index == 1. && span.z > 0. && s > span.z - 29.)) {
            vec2 fw2 = min(px,vec2(1.6,.4));
            vec2 stud = clamp((.051 + .5*fw2 - gap)/fw2,vec2(0.),min(vec2(1.),.102/fw2));
            float face = stud.x * stud.y * fade;
            bool amber = lanes != 3. && index * 2. == lanes;
            vec3 tint = amber ? vec3(.82,.49,.075) : vec3(.74,.73,.65);
            float lens = (1. - smoothstep(.009,.013,abs(gap.x-.029))) * (1. - smoothstep(.031,.039,gap.y));
            float bevel = smoothstep(.036,.05,max(gap.x,gap.y));
            float closeUp = 1. - smoothstep(.006,.041,fw);
            diffuseColor.rgb = mix(diffuseColor.rgb,tint * (.92 - closeUp * (.63 * bevel + .53 * lens)),face);
            vec2 car = cityPos.xz - urbanCar.xy;
            float ahead = dot(car,urbanCar.zw), side = dot(car,vec2(-urbanCar.w,urbanCar.z));
            float beam = smoothstep(1.5,5.,ahead) * (1. - smoothstep(24.,47.,ahead));
            beam *= exp(-side*side/(4.+max(0.,ahead)*.66));
            wallGlow += tint * face * beam * smoothstep(.03,.45,urbanNight) * mix(2.,.045+3.2*lens,closeUp);
          }
        }
      }
`;
