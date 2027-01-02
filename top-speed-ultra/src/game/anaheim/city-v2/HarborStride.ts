import { STREETS_CLOSED } from '../../streets-open';

// Both passes (colour, including the mirror, and depth) use the same rig.
// The segment is in district coordinates even after a floating origin move.
export const HARBOR_WALKER = STREETS_CLOSED ? 'false' : /* glsl */ `
      anim < 0.5 && all(lessThanEqual(abs(instanceMatrix[3].xz + vec2(7879.2,8413.75)),vec2(183.)))`;

// Keep both 1.2s turns and the original timetable. Integrate a smoothstep
// at each end of each leg. The integral over the whole trip is travel-ramp.
// The phase advances towards the walker's toes on BOTH halves of the route.
export const HARBOR_TRAVEL = STREETS_CLOSED ? '' : /* glsl */ `
        bool back = tau >= T;
        float halfTime = back ? tau - T : tau, travel = L/v;
        float ramp = min(0.22,travel*0.25), age = max(0.,halfTime-1.2);
        float edge = max(0.,min(age,travel-age)), k = min(1.,edge/ramp);
        float run = edge < ramp ? ramp*k*k*k*(1.-0.5*k) : edge-0.5*ramp;
        float dist = L*(run/(travel-ramp));
        if (age > travel*0.5) dist = L-dist;
        walkS = back ? L-dist : dist;
        heading = 3.14159265 * abs((back ? 0. : 1.) - smoothstep(0.16,1.04,halfTime));
        moving = k*k*(3.-2.*k);
        pace = L/max(1.,floor(L/0.56 + 0.5));
        stride = dist/pace;
`;

// A short, level plant, then a quick folded return. At mid-stance the
// ankle travels about 56 cm back per step in local space, cancelling the root.
// The shoe has its own pitch about the ankle so the sole can stay flat.
export const HARBOR_POSE = STREETS_CLOSED ? '' : /* glsl */ `
      float q = mod(stride + (side > 0. ? 1. : 0.) + 0.5,2.);
      float a = fract(q), beat = cos(3.14159265*q);
      float end = max(0.,abs(a-0.5)-0.4);
      float plant = pace*(0.5-a+sign(a-0.5)*5.*end*end);
      float reach = q<1. ? plant : 0.45*pace*beat;
      float lift = q<1. ? 0. : moving*16.*a*a*(1.-a)*(1.-a);
      float z = reach/0.6;
      knee = 0.075*moving + 0.70*lift;
      hip = -z*(1.+0.167*z*z) - 0.66*knee;
      float swing = beat*moving;
      up = mix(0.04*idle*side,0.055 + 0.46*beat,moving);
      el = -0.16 - 0.20*moving + 0.15*swing - 0.10*lift;
      headY = 0.22*sin(t*0.35+ph*9.)*(1.-moving);
      hemY = -0.055*swing*swing;
      if (bone > 5.5 && bone < 9.5) {
        bounce = 0.205*cos(hip)+0.395*cos(hip+knee)-0.60+0.089*lift;
        if (part > 9.5 && part < 10.5) {
          rx = -hip-knee;
          rotX(p, vec2(0.06, 0.), rx);
        }
      } else {
        bounce = hemY;
      }
`;

// Let the skirt fall away from the waist. Hide the covered part of the
// knee inside its fabric. A shoe or exposed calf can still swing freely.
export const HARBOR_HEM = STREETS_CLOSED ? '' : /* glsl */ `
    if (harborWalker && garment > 3.5 && garment < 4.5) {
      float flare = 0.03 + 0.047*moving;
      if (part > 4.5 && part < 5.5) {
        p.z += sign(p.z)*flare*max(0.,(0.81-p.y)/0.37);
      } else if (part > 7.5 && part < 9.5) {
        float depth = (0.81-p.y-bounce+hemY)/0.37;
        float room = 0.159+flare*depth+max(0.,depth-1.)*0.40;
        p.z = clamp(p.z,-room,room);
      }
    }
`;
