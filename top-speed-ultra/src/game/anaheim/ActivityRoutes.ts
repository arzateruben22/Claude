import { BAR_NAME } from '../../onfoot/venues/sportsbar/brand';
import { LOT57_NAME } from '../venue-names';
import { STREETS_CLOSED } from '../streets-open';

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

export const ACTIVITY_ROUTES: ActivityRoute[] = STREETS_CLOSED ? [] : [
  {
    id:'harbor', kind:'sprint', name:'Harbor Rush', metres:976,
    points:[
      gate('Katella Ave',-7891.255,-9247.100,-3.1387),
      gate('Harbor Blvd north',-7892.748,-9657.700,3.1500),
      gate('Manchester Ave',-7891.720,-10222.900,3.1187),
    ],
  },
  {
    id:'katella', kind:'sprint', name:'Katella Bend', metres:577,
    points:[
      gate('State College Blvd',-5450.400,-9207.285,1.5850),
      gate('Katella Ave east',-5151.980,-9284.940,2.2546),
      gate('Howell Ave',-4953.519,-9453.189,2.1518),
    ],
  },
  {
    // The Claudina Way bar is Vega & Vinnie's. Leave the Lot 57 aisle
    // westbound and follow the one-way Anaheim Way approach to its door.
    id:'valet', kind:'delivery', name:'Claudina Valet', metres:2079,
    points:[
      gate(LOT57_NAME,-5102.950,-8324.800,-1.5708),
      gate(`${LOT57_NAME} exit`,-5157.745,-8319.669,-1.6137),
      gate('Right · Dupont Dr',-5160.563,-8366.120,-3.1311),
      gate('Left · Orangewood',-5181.802,-8422.159,-2.3411),
      gate('Cross State College',-5481.270,-8421.736,-1.5847),
      gate('Right · Anaheim Way',-5938.274,-8445.809,-2.4214),
      gate('Stay on Anaheim Way',-6239.004,-8802.636,-2.6032),
      gate('Right · Claudina Way',-6601.321,-9276.340,-2.8789),
      gate(BAR_NAME,-6593.596,-9335.810,-3.0473),
    ],
  },
  {
    id:'photo-resort', kind:'photo', name:'Resort Palms', metres:180,
    points:[
      gate('Resort approach',-7608.710,-9625.062,-1.5644),
      gate('Palm median',-7788.700,-9624.598,-1.5695),
    ],
    photoLook:{x:-7959.2,z:-9650.1},
  },
  {
    id:'photo-stadium', kind:'photo', name:'Stadium Skyline', metres:190,
    points:[
      gate('Gene Autry Way',-5727.800,-8812.430,1.5686),
      gate('Stadium view',-5537.790,-8812.411,1.5747),
    ],
    photoLook:{x:-4866.85,z:-8874.55},
  },
  {
    id:'photo-claudina', kind:'photo', name:'Cantina Lights', metres:134,
    points:[
      gate('Claudina Way',-6599.290,-9524.280,0.0118),
      gate(BAR_NAME,-6597.738,-9390.290,0.0125),
    ],
    photoLook:{x:-6616,z:-9343},
  },
];
