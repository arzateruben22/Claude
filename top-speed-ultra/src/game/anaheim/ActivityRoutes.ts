import { BAR_NAME } from '../../onfoot/venues/sportsbar/brand';
import { LOT57_NAME } from '../venue-names';

export interface ActivityPoint { x:number; z:number; h:number; label:string }
export interface ActivityRoute {
  id:string;
  kind:'sprint'|'delivery'|'photo';
  name:string;
  metres:number;
  points:ActivityPoint[];
  photoLook?:{ x:number; z:number };
}

// Lane centres on the baked drive graph, in metres and radians. Keep this
// little list independent of the full district, which loads on first use.
// tests/anaheim-routes.mjs checks the directed links and drives the courses.
const gate = (label:string,x:number,z:number,h:number):ActivityPoint => ({label,x,z,h});

export const ACTIVITY_ROUTES: ActivityRoute[] = [
  {
    id:'harbor', kind:'sprint', name:'Harbor Rush', metres:976,
    points:[
      gate('Katella Ave',-7891.26,-9247.10,-3.1387),
      gate('Harbor Blvd north',-7892.75,-9657.70,3.1500),
      gate('Manchester Ave',-7891.72,-10222.90,3.1187),
    ],
  },
  {
    id:'katella', kind:'sprint', name:'Katella Bend', metres:577,
    points:[
      gate('State College Blvd',-5450.40,-9207.29,1.5850),
      gate('Katella Ave east',-5151.98,-9284.94,2.2546),
      gate('Howell Ave',-4953.52,-9453.19,2.1518),
    ],
  },
  {
    // The Claudina Way bar is Vega & Vinnie's. Leave the Lot 57 aisle
    // southbound and follow the one-way Anaheim Way approach to its door.
    id:'valet', kind:'delivery', name:'Claudina Valet', metres:2085,
    points:[
      gate(LOT57_NAME,-5141.97,-8361.79,0.0830),
      gate(`Right · ${LOT57_NAME} exit`,-5157.78,-8319.88,-1.5838),
      gate('Right · Dupont Dr',-5160.53,-8366.12,-3.1311),
      gate('Left · Orangewood',-5180.53,-8423.47,-2.3411),
      gate('Cross State College',-5481.27,-8421.77,-1.5847),
      gate('Right · Anaheim Way',-5938.25,-8445.83,-2.4214),
      gate('Stay on Anaheim Way',-6238.98,-8802.65,-2.6032),
      gate('Right · Claudina Way',-6601.32,-9276.34,-2.8789),
      gate(BAR_NAME,-6593.60,-9335.81,-3.0473),
    ],
  },
  {
    id:'photo-resort', kind:'photo', name:'Resort Palms', metres:180,
    points:[
      gate('Resort approach',-7608.71,-9625.09,-1.5644),
      gate('Palm median',-7788.70,-9624.63,-1.5695),
    ],
    photoLook:{x:-7959.2,z:-9650.1},
  },
  {
    id:'photo-stadium', kind:'photo', name:'Stadium Skyline', metres:190,
    points:[
      gate('Gene Autry Way',-5727.80,-8812.40,1.5686),
      gate('Stadium view',-5537.79,-8812.38,1.5747),
    ],
    photoLook:{x:-4866.85,z:-8874.55},
  },
  {
    id:'photo-claudina', kind:'photo', name:'Cantina Lights', metres:134,
    points:[
      gate('Claudina Way',-6599.32,-9524.28,0.0118),
      gate(BAR_NAME,-6597.77,-9390.29,0.0125),
    ],
    photoLook:{x:-6616,z:-9343},
  },
];
