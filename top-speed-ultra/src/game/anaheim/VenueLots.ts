// A local Free Drive visit carries these objects into the walking renderer.
// Metres in the driving projection. Car faces are THREE yaw (nose at -Z).
// Direct venue starts and automatic freeway visits keep the hourly lot simulation.
import { ORIGIN, PARKING, PLAN } from '../../onfoot/lot57/coords';
import { frameFromRing, makeFrame, type P2 } from '../../onfoot/engine/frame';

export type Court = 'lot57' | 'stoppage';
export interface LotCar {
  id: string; row: number; bay: number; x: number; z: number; face: number;
  kind: 'sedan' | 'suv' | 'coupe'; paint: number;
}
export interface LotArrival {
  site: Court; x: number; z: number; face: number;
  time: number; count: number; elapsed: number;
}

// Building 61, in game metres. This small ring avoids importing the entire
// standalone slice at drive boot. The alignment test checks every corner.
export const BAR_RING: P2[] = [
  [-6607.6,-9404.2],[-6665.7,-9404.7],[-6665.2,-9373.5],[-6615.5,-9351.5],
  [-6616.5,-9333.8],[-6684.6,-9365.8],[-6684.1,-9420],[-6607.4,-9421.9],
];
export const BAR_POINT: P2 = [-6621.5,-9342.6];
const frame = frameFromRing(BAR_RING, BAR_POINT);
export const BAR_FRAME = makeFrame(frame.origin, frame.A, frame.B);
export const barGame = (u:number,v:number) => BAR_FRAME.toGame(...BAR_FRAME.fromFrame(u,v));
export const PYLON_AT: P2 = [4, -16.3];
export const BAR_POLES: P2[] = [
  [-6605.75,-9383.5],[-6619.5,-9383.5],[-6630.5,-9383.5],
  [-6632.6,-9363.5],[-6637,-9369],[-6620.5,-9328.8],
];
export const MEDIAN_POLES = [-38,-13,12,37];
export const BAR_ROWS = [-9400.55,-9389.05,-9380-7/12,-9369-1/12];
export const barX = (bay:number) => -6604.375 - 2.75*bay;

function cars(site:Court, rows:number[][]) {
  const paints=[0xf2f2f0,0x2f4a78,0x962e22,0x52636c,0xe8e5de,0x253635,0x31323d,0xb7a68c];
  const kinds = ['sedan','coupe','suv'] as const;
  return rows.flatMap((bays,row) => bays.map((bay):LotCar => {
    const lot = site === 'lot57', r = PARKING.rows[row];
    const variant = bay + row * (lot ? 1 : 3);
    return {
      id: site+'-bay-'+row+'-'+bay, row, bay,
      x: lot ? ORIGIN.x + PARKING.x0 + (bay+.5)*PLAN.lot.stallW : barX(bay),
      z: lot ? ORIGIN.z + (r.z0+r.z1)/2 : BAR_ROWS[row],
      face: r.face, kind: kinds[variant%3], paint: paints[variant%paints.length],
    };
  }));
}

// Keep the existing driving bays, leaving the striped approach and both default driver bays clear.
export const COURT_CARS = {
  lot57: cars('lot57', [[24,27,30,34],[25,28,33],[5,11,18],[8,17]]),
  stoppage: cars('stoppage', [[2,5],[1,4,7],[0,5],[1,6]]),
};
export const carAt = (site:Court,row:number,bay:number) =>
  COURT_CARS[site].find(c=>c.row===row && c.bay===bay);

const COATS=[0xf1bd62,0x5c97ac,0xd56651,0xd8cec3,0x688f83,0x9577ae];
export function visitor(site:Court, i:number, time:number) {
  const lot=site==='lot57', lane=i%2;
  const skin = i>=2 ? (lane ? 0x905739 : 0xd99b72) : (lane ? 0xd99b72 : 0x905739);
  const identity={id:site+'-visitor-'+i, skin, shirt:COATS[i]};
  if (i>=2) {
    const pair=i<4 ? -1 : 1, side=lane ? -1 : 1;
    return {...identity,
      x:lot ? -5135+pair*4.5+side*0.64 : -6615.01-pair*0.13+side*0.46,
      z:lot ? -8395.8 : -9338.7+pair*2.38,
      h:-side*Math.PI/2+0.1*Math.sin(time+i), ground:lot ? 0.105 : 0.14, swing:0, walking:false,
    };
  }
  // Turn with a two metre arc from the patio door to the striped gate walk.
  const radius=4/Math.PI, straight=PARKING.crossX+37.5-radius;
  const length=lane?27:lot?straight+10:3.2;
  const duration=length/1.27, half=duration+2.5;
  const clock=(time+lane*4.7)%(2*half);
  const t=clock%half, forward=clock<half;
  const along=Math.min(1,t/duration), d=length*(forward ? along : 1-along);
  const swing=t<duration ? Math.sin(Math.round(length/1.32)*2*Math.PI*along) : 0;
  let x,z,h;
  if (lot && !lane) {
    const turn=Math.min(Math.PI/2,Math.max(0,(d-straight)*Math.PI/4));
    x=ORIGIN.x-37.5+Math.min(straight,d)+radius*Math.sin(turn);
    z=-8340.56+radius*(1-Math.cos(turn))+Math.max(0,d-straight-2);
    h=Math.PI/2-turn;
  }
  else if (lot) { x=-5145+d; z=-8397.05; h=Math.PI/2; }
  else if (lane) { x=-6633+d; z=-9384.8; h=Math.PI/2; }
  else { x=-6614.1+0.0564*d; z=-9345.35-0.9984*d; h=Math.PI-0.0565; }
  return {...identity,x,z,h:h+(forward ? 0 : Math.PI),swing,ground:lot ? 0.105 : lane ? 0.08 : 0.095,walking:t<duration};
}
