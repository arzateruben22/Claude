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

// Fixed cast contacts under the covered loading apron and occupied parking
// stalls. Apply after shop and lamp spill so the light cannot erase them.
// Keep the specular reflection on top. Positions use the same world grid
// as the car rows and the two surveyed walls meeting at the hotel corner.
export const HARBOR_CONTACT = STREETS_CLOSED ? '' : /* glsl */ `
      if (urbanHarbor && urbanDetail && urbanRetro < .5 && urbanBare < 1. &&
          cityPos.y < .09 && abs(cityNor.y) > .84 && dot(vViewPosition,vViewPosition) < 3600.) {
        vec2 apron = cityPos.xz + vec2(7910.,8436.5);
        float dim = 0.;
        if (apron.x > -17. && apron.x < 9. && apron.y > -15. && apron.y < 8.) {
          bool east = apron.y < apron.x;
          vec2 uvH = east ? vec2(-apron.y,apron.x-.00746*apron.y) : vec2(-apron.x,apron.y);
          float pitch = east ? 6.70 : 7.15;
          float anchor = clamp(floor(uvH.x/pitch),0.,1.)*pitch+.5*pitch;
          vec2 pier = max(abs(uvH-vec2(anchor,2.94))-vec2(.28,.27),vec2(0.));
          float root = .68/(1.+21.*dot(pier,pier));
          vec2 planter = east ? (uvH.x < 6. ? vec2(3.62,2.37) : vec2(7.96,1.88)) : vec2(2.78,1.9);
          vec2 rim = max(abs(uvH-vec2(planter.x,east?6.68:5.32))-vec2(planter.y,.55),vec2(0.));
          root = max(root,.63/(1.+15.*dot(rim,rim)));
          // Both long canopy sides shelter an unbroken pedestrian route.
          vec2 q = apron + urbanSun.xz * (3.2/max(.04,urbanSun.y));
          vec2 a = abs(q - vec2(-6.27,1.82))-vec2(7.91,1.82);
          vec2 c = abs(q - vec2(1.82,-5.81))-vec2(1.82,7.46);
          float awning = 1.-smoothstep(-.12,.12,min(max(a.x,a.y),max(c.x,c.y)));
          float wall = 1.-smoothstep(0.,1.14,max(apron.x,apron.y));
          dim = max(root,.29*wall + awning*.31*urbanDay);
        } else if (apron.x > -51. && apron.x < -42. && apron.y > 1. && apron.y < 6.) {
          vec2 gap = max(abs(vec2(abs(apron.x+46.8)-2.64,apron.y-2.82))-vec2(.62,.55),vec2(0.));
          dim = .65/(1.+16.*dot(gap,gap));
        } else if (apron.x > 71. && apron.x < 102. && apron.y < -20. && apron.y > -90.) {
          // The court has three rows. Keep the exact skips in parking().
          bool frontRow = apron.y > -31., backRow = apron.y < -63.;
          float first = frontRow ? 78.58 : backRow ? 72.85 : 77.89;
          float z = frontRow ? -24.69 : backRow ? -85.71 : -38.76;
          float k = floor((apron.x-first)/2.94+.5);
          float end = frontRow ? 7. : backRow ? 10. : 6.;
          float seed = frontRow ? 21. : backRow ? 102. : 34.;
          if (k >= 0. && k < end && mod(k+seed,3.) != 1. && abs(apron.y-z)<2.64) {
            vec2 bay = abs(apron-vec2(first+k*2.94,z));
            vec2 body = max(vec2(0.),bay-vec2(.69,1.52));
            vec2 tyre = max(vec2(0.),abs(bay-vec2(.821,1.357))-vec2(.119,.134));
            dim = max(.61/(1.+6.7*dot(body,body)),.87/(1.+53.*dot(tyre,tyre)));
            dim *= 1.-smoothstep(1.25,1.465,bay.x);
            dim *= 1.-smoothstep(2.23,2.63,bay.y);
          }
        }
        outgoingLight *= 1. - dim * (1.-urbanBare) *
          (1.-smoothstep(900.,3600.,dot(vViewPosition,vViewPosition))) * vec3(1.,.965,.816);
      }
`;
