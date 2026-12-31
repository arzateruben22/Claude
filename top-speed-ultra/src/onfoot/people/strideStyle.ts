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
// These are properties of the character. Recasting an outfit or choosing a
// different table must not choose a new walk. Use just the regular's name,
// not the venue, costume code or the order the crowd was constructed in.
export function regularSeed(key:string,fallback:number) {
  if(typeof key!=='string'||!key.startsWith('guest:'))return fallback;
  let h=5381;
  for(let i=6;i<key.length&&key.charCodeAt(i)!==58;i++)h=Math.imul(h,33)^key.charCodeAt(i);
  h=Math.imul(h^(h>>>16),0x45d9f3b);return (h^(h>>>16))>>>0;
}
const captain=profile(1.012,.99,.96,.93,-2.0,-1,6);
const host=profile(1.034,.77,.97,.96,-2.4,-1.5,6);
const doorman=profile(1.015,1.07,.94,1.04,-1.9,-1.3,4);
export function strideStyle(id: string, seed: number): Walk {
  if(typeof id==='string'&&id.startsWith('guest:')){
    if(id.startsWith('guest:Vega:'))return host;
    if(id.startsWith('guest:Vinnie:'))return doorman;
    const h=regularSeed(id,seed),base=guests[h&7];
    // Keep the knee and arm style recognizable, with an individual
    // timing, arm amplitude and head carriage. Computed once at spawn.
    const stride=((h>>>3)&255)/255-.5,swing=((h>>>11)&255)/255-.5;
    const posture=((h>>>19)&255)/255-.5,roll=(h>>>27)/31-.5;
    return profile(base.period+.022*stride,base.swing+.085*swing,base.lift+.04*stride,
      base.roll+.07*roll,base.chin+1.3*posture,base.chest+.7*posture,base.elbow+1.7*swing);
  }
  switch(id) {
    case 'mateo-reyes': return relaxed;
    case 'danny-tran': return quick;
    case 'marcus-bell': return loose;
    case 'leila-farahani': return cool;
    case 'jas-cruz': return late;
    case 'kate-morgan': return captain;
    case 'chadaline': case 'luna': return heels;
    case 'chad': return confident;
    case 'vega': return host;
    case 'vinnie': return doorman;
    default: return guests[Math.abs(seed|0)%guests.length];
  }
}
