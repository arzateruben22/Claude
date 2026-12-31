import { STREETS_CLOSED } from '../../streets-open';

// Distances in metres from Harbor at Orangewood, before the floating
// origin shift. The contacts are baked from the layout, not the camera.
// Apply inside lights_fragment_end. Leave lamps, glass and wet reflections
// to the later pass in the same street material.
export const HARBOR_SHADE = STREETS_CLOSED ? '' : /* glsl */ `
      if (urbanHarbor && urbanDetail && urbanRetro < .5 && urbanBare < 1. && urbanNight < .49 && cityPos.y < 3.13) {
        vec2 p = cityPos.xz + vec2(7879.2,8413.75);
        float range2 = dot(vViewPosition,vViewPosition);
        if (range2 < 3600. && p.x > -33. && p.x < 40. && p.y > -81. && p.y < 26.) {
          float occlusion = 0., castK = 0.;
          if (cityPos.y < .06 && abs(cityNor.y) > .84) {
            // Only one candidate per pixel. The six soft footprints end
            // before the nearest boundary of their respective cells.
            vec2 root = p.x < -1.
              ? (p.y < -40. ? vec2(-18.037,-62.234) : p.y < -4. ? vec2(-15.923,-24.337) : vec2(-15.118,16.780))
              : (p.y < -32. ? vec2(13.980,-55.019) : p.y < 0. ? vec2(24.644,-9.386) : vec2(24.355,9.812));
            vec2 q = p - root;
            occlusion = .65 * (1. - smoothstep(.06,1.12,dot(q,q)));
            // Planting already draws the full tree during the day. As it
            // fades out near sunset, retain only the base of the shaft.
            float r = dot(q*q,vec2(.0052,.013));
            if (urbanDay < 1. && r < 1.) {
              vec2 sun = urbanSun.xz;
              float t = clamp(-dot(q,sun)/max(.001,dot(sun,sun)),0.,6.5/max(.02,urbanSun.y));
              vec2 side = q + t*sun;
              float penumbra = 1. - smoothstep(.012,.067+.009*t,dot(side,side));
              castK = penumbra * (1. - smoothstep(.4,1.,r)) * (1. - urbanDay);
            }
          }
          if (p.x > 19. && p.y < -13.5 && p.y > -59. && cityPos.y < .09 && abs(cityNor.y) > .84) {
            // Narrow rim and soft skirt at the sign footings and planters.
            bool diner = p.y > -42.;
            vec4 foot = diner ? vec4(23.50,-25.57,2.40,.82) : vec4(33.66,-51.67,1.325,.41);
            vec2 local = p - foot.xy;
            vec2 edge = abs(mat2(.721,-.693,.693,.721)*local) - foot.zw;
            vec4 bed = diner
              ? (p.y < -26. ? vec4(26.55,-34.12,.60,2.435) : vec4(26.55,-19.08,.60,1.88))
              : (p.x < 30. ? vec4(26.04,-56.01,.51,1.945) : vec4(35.95,-50.13,2.71,.55));
            vec2 rim = abs(p - bed.xy) - bed.zw;
            float gap = max(0.,min(max(edge.x,edge.y),max(rim.x,rim.y)));
            // The V feet sit on an already tinted terrace. Shade only
            // their contacts and leave the existing terrace tone alone.
            if (diner && abs(p.x-30.4) < 1.) {
              float dz = min(abs(p.y+37.25),min(abs(p.y+24.15),abs(p.y+14.61)));
              gap = min(gap,max(0.,max(abs(p.x-30.4)-.094,dz-.105)));
            }
            occlusion = max(occlusion,.63/(1.+28.*gap*gap) * (1.-smoothstep(.35,.85,gap)));
          }
          // The motel gallery projects 1.51 m from each offset wall. The
          // first two spans include the open passage under the upper floor.
          // Intersect the ray to the actual sun with the deck and portico.
          if (p.x > 22. && p.y < -53. && (abs(cityNor.y) > .84 || glass < .5)) {
            vec2 hit = p + urbanSun.xz * ((3.13-cityPos.y) / max(urbanSun.y,.02));
            float lip = hit.y < -64.95 ? 27.5 + .02439*(hit.y+64.95) : 28. + .01695*(hit.y+59.05);
            float deck = max(abs(hit.y+68.15)-9.10, max(lip-1.51-hit.x,hit.x-36.));
            vec2 porch = abs(hit - vec2(32.54,-57.78)) - vec2(4.54,1.315);
            float cover = 1. - smoothstep(-.07,.10,min(deck,max(porch.x,porch.y)));
            float mask = clamp(min(9.-abs(p.x-31.),14.-abs(p.y+67.)),0.,1.);
            castK = max(castK,cover*mask);
            // Diffuse skylight still reaches the outer lip and both ends.
            vec2 screen = abs(p - vec2(31.95,-58.98)) - vec2(3.95,.18);
            float office = max(screen.x,screen.y);
            float walk = max(max(27.65-p.x,p.x-36.),abs(p.y+68.15)-9.1);
            float shade = 1. - smoothstep(.05,2.2,min(office,walk));
            occlusion = max(occlusion,shade*mask*(.23+.22*smoothstep(1.,3.13,cityPos.y)));
          }
          float amount = (1.-smoothstep(900.,3600.,range2)) * (1.-urbanBare) * (1.-smoothstep(.27,.49,urbanNight));
          float sunK = castK * smoothstep(.025,.09,urbanSun.y) * (1.-.86*urbanWet);
          reflectedLight.directDiffuse *= 1. - amount * max(.92*sunK,occlusion);
          reflectedLight.indirectDiffuse *= 1. - amount * occlusion * vec3(1.,.94,.79);
        }
      }
`;
