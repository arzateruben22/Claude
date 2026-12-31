// A gait changes timing and posture, never the caller's velocity or the reach
// of a held prop. Keep one set of constants shared across crowd and driver.
type Walk = {
  period: number; swing: number; lift: number; roll: number;
  chin: number; chest: number; elbow: number;
};
function profile(period: number, swing: number, lift: number, roll: number,
  chin: number, chest: number, elbow: number): Walk {
  return {period,swing,lift,roll,chin,chest,elbow};
}
const relaxed = profile(1,.94,.96,.9, 1,.5, 1);
const confident = profile(1.045,1.08,.92,1.1, -3,-1.8, 3);
const tired = profile(1.035,.64,.77,1.15, 4,4.8, -2);
const late = profile(.95,1.18,1.1,.89, 1,3.8, 14);
const cool = profile(1.025,.88,.92,1.20, -2,-1, 4);
const shy = profile(.967,.68,.87,.72, 5,2.7, 6);
const loose = profile(1.02,1.13,1.04,1, -1,-.5, 2);
const quick = profile(.935,.91,1.04,.78, .5,1.8, 9);
const heels = profile(.953,.73,.84,.7, -1,-2.0, 4);
const reading = profile(.961,.64,.95,.62, 12,3.1, 4);
export const walks = { relaxed, confident, tired, late, cool, shy, loose, quick, heels, reading };
export type WalkName = keyof typeof walks;
const guests = [relaxed,quick,tired,late,cool,shy,loose,confident];
export function strideStyle(id: string, seed: number): Walk {
  switch(id) {
    case 'mateo-reyes': return relaxed;
    case 'danny-tran': return quick;
    case 'marcus-bell': return loose;
    case 'leila-farahani': return cool;
    case 'jas-cruz': return late;
    case 'kate-morgan': return confident;
    case 'chadaline': case 'luna': return heels;
    case 'chad': return confident;
    case 'vega': return cool;
    case 'vinnie': return loose;
    default: return guests[Math.abs(seed|0)%guests.length];
  }
}
