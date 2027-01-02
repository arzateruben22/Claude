// Original parametric master. Linear dimensions in millimetres, +X to the wearer's left.
// Both resolutions use the same functions for the skull and face. The map follows
// skull height rather than deformed height to keep pigment locked to the surface.
export type Point = [number,number,number];
export const tau = 2*Math.PI;
export const sq=(x:number)=>x*x;
export const g=(x:number,w:number)=>Math.exp(-sq(x/w));
export function step(lo:number,hi:number,x:number) {
  const v=Math.max(0,Math.min(1,(x-lo)/(hi-lo)));
  return v*v*(3-2*v);
}
export function spline(table:number[][],v:number,k:number) {
  let i=0;
  while(i<table.length-2&&table[i+1][0]<v)i++;
  const a=table[i], b=table[i+1], l=table[Math.max(0,i-1)], r=table[Math.min(i+2,table.length-1)];
  const h=b[0]-a[0], t=Math.max(0,Math.min(1,(v-a[0])/h)),s=1-t;
  const m0=(b[k]-l[k])*h/(b[0]-l[0]),m1=(r[k]-a[k])*h/(r[0]-a[0]);
  return (1+2*t)*s*s*a[k]+(1+2*s)*t*t*b[k]+s*t*(s*m0-t*m1);
}
// Horizontal station, half breadth, facial plane, occiput, side plane, squareness.
export const skull=[
  [0,15.5,73.6,53,63,2.14],[3,30,82.4,26,44,2.26],[9,41.5,86.25,1,19,2.38],
  [18,51.6,88.05,-16,0,2.56],[25,58.6,87.5,-27,-2,2.69],[35,65.32,88.5,-36,-3,2.77],
  [43,67.43,89.65,-45,0,2.77],[58,68.5,89.18,-62,2,2.69],[72,69.76,86.68,-78,1,2.63],
  [88,72.36,84,-92,0,2.70],[99,73.43,83,-98,-2,2.76],[110,73,82,-102,-3,2.7],
  [122,73,85,-105,-4,2.64],[136,74,87,-106,-5,2.58],[154,75,85,-107,-6,2.48],
  [166,74,82,-103,-6,2.37],[177,72,78,-96,-6,2.24],[191,66,69,-86,-6,2.15],
  [202,58,57,-74,-7,2.08],[212,46,42,-59,-7,2.04],[220,32,26,-41,-7,2],
  [224,18,11,-26,-7,2],[225.6,8,1,-15,-7,2],[226,0,-7,-7,-7,2]
];
const dorsum=[[59,0,11],[65,6.8,6.8],[68,12.3,8.3],[71,17.2,10.6],[76,21,11.8],[80,20.2,11.4],
  [88,17.2,10.4],[99,12.2,9.6],[110,8,9],[119,4,9],[129,0,9]];
export const partAt=(z:number)=>.555-.25*(.81-z)+.045*Math.sin((.81-z)*3);
const fringe=[[0,163],[.18,166],[.37,169],[.60,170],[.79,164],[.96,146],[1.09,129],[1.14,113],[1.21,93],[1.31,81],[1.42,84],[1.59,93],[1.75,88],[1.9,76],[2.1,67],[2.45,59],[Math.PI,56]];
export function lipSeam(x:number){return 44.2+1.05*sq(x/27)+.021*x+.38*Math.cos(x/4)-.33*g(Math.abs(x)-15,5)}
export function portrait(theta:number,h:number):Point {
  const sin=Math.sin(theta),cos=Math.cos(theta),a=Math.abs(theta),face=step(1.55,1.24,a);
  const w=spline(skull,h,1),front=spline(skull,h,2),back=spline(skull,h,3),side=spline(skull,h,4);
  const power=spline(skull,h,5);
  let X=w*sin,y=h,z=cos>0?side+(front-side)*Math.pow(Math.max(0,1-Math.pow(Math.abs(sin),power)),1/power):side-(back-side)*cos;
  const x=Math.abs(X);
  // Under the mandible the rings climb towards the mastoid.
  y+=(4.1*(1-cos)+3.6*step(.48,1.58,a)+25*step(1.6,2.93,a))*step(-4,18,h)*step(84,3,h);
  if(face>0){
    const eye=110+.052*(x-31)+sin*1.2;
    const corner=lipSeam(X);
    z+=face*(
      // A higher cheek ridge, a shallow plane underneath and a distinct
      // masseter. Leave a soft transition into the mouth and the temple.
      4.93*g(x-43,19.1)*g(h-90-.24*(x-43),15.7)
      -.45*g(x-48,15.9)*g(h-67-.38*(x-43),14.6)
      +1.13*g(x-55,13.6)*g(h-46,16.3)
      -4.85*g(x-31,20)*g(h-eye,11.4) - .36*g(x-35,16)*g(h-100,5.6)
      +1.35*g(x-31,16)*g(h-eye+5.7,3.2) - .51*g(x-31,16)*g(h-eye-7.3,1.9)
      +5.59*g(x-27,21)*g(h-118.28-.135*x,7.32)+2*g(x,12)*g(h-125,14)
      +spline(dorsum,h,1)*g(x,spline(dorsum,h,2))
      +9.22*g(x-13.74,5.85)*g(h-72.5,6.73)+1.02*g(x-4,5)*g(h-75,6)-1.06*g(x-19.6,3.26)*g(h-74,5)
      -1.73*g(x-10,3.88)*g(h-68.45-.31*(x-10)+.051*sq(x-10),1.9)
      +1.33*g(x,3.71)*g(h-66.2,4)-.58*g(x,3.1)*g(h-60,6)+1.13*g(x-4.3,3.4)*g(h-57,7.3)
      -.93*g(x-18-(68-h)*.44,4.7)*g(h-56,16)+1.14*g(x,22)*g(h-54,13)
      +(3.43*g(h-corner-3.2,4.47)+4.43*g(h-corner+4.26,5.12)-.99*g(h-corner,1.15))*g(x,22.7)
      -1.57*g(x-27,5.4)*g(h-corner-.8,4.4)-2.05*g(x,17)*g(h-30,5.4)
      +3.88*g(x,25.8)*g(h-15.4,10.65) - .87*g(x,4.65)*g(h-17,6.1)
      +.86*sin*g(h-70,61));
    // Roll the centre of each lip out from the closed seam. The falloff
    // stops before the corners, the base of the nose and the chin.
    const lip=h-corner;
    if(x<22.5&&Math.abs(lip)<12){
      const fullness=step(22.5,6,x)*step(12,8,Math.abs(lip));
      y+=fullness*lip*(lip>0?.14:.165);
      z+=fullness*(.59*g(lip-3.4,3.1)+.76*g(lip+4.6,3.8));
    }
    // Carry the mandibular edge up towards the ear instead of swelling
    // the entire lower cheek. Soften the point between the two chin pads.
    const jawLine=9+.56*(x-18);
    z+=1.07*g(h-jawLine,6.1)*step(17,35,x)*step(68,57,x)*face;
    y-=1.94*g(h-73,17.8)*g(x,18.5)*face;
    X+=.7*g(h-75,21)*g(x,13)*face;
    y+=.26*sin*g(h-99,40)+0.62*g(X-26,13)*g(h-46,11);
  }
  const R=Math.sqrt((226-h)/50),u=R*sin,v=R*cos,d=u-partAt(v);
  const fall=step(-.28,-.10,v);
  const loft=step(-3,12+28*step(.85,1.6,a),h-spline(fringe,a,1));
  const lift=loft*(.65+.35*step(124,191,h))*(1-.32*g(d,.043)*fall);
  const reach=Math.max(-d,0);
  const sweep=d<0?(v-.225*reach+.57*reach*reach)/(1+.47*reach):v+.72*d+.35*d*d;
  const comb=step(0,.05,Math.abs(d))*step(1.36,.84,R)*(.34*Math.sin(sweep*46+.82*Math.sin(sweep*15))+.21*Math.cos(sweep*28+.5*u));
  const height=11.9+comb+5.2*g(u+.22,.62)*g(v-.54,.33)-2.4*step(.0,.6,u);
  const extra=lift*step(225.99,209,h)*(4.55+6*g(u+.32,.67)*g(v-.73,.57)+3.3*g(u-.53,.36)*g(v-.58,.59));
  y+=lift*step(127,215,h)*height;
  // Combed underlayer. The volume under the moving tips keeps the
  // silhouette continuous as the temple turns past the key light.
  const temple=loft*step(.59,1.17,a)*step(2.08,1.58,a);
  const body=temple*step(107,155,h)*step(218,188,h);
  X+=(extra+11.4*body)*sin-3.2*lift*step(190,226,h);
  z+=8.3*body*cos+lift*step(.45,.98,v)*step(162,188,h)*step(224,195,h)*7.1;
  // Fill the undersides of the front waves, leaving the part exposed.
  const base=loft*step(172,203,h)*step(225.9,214,h)*step(1.7,.5,a);
  z+=extra*cos+base*(6.7-3.7*g(d,.067));
  X+=base*3.5*sin;
  // Keep the occipital curve, then cut in behind the ears toward the nape.
  const nape=step(1.47,2.87,a)*step(60,95,h)*step(182,107,h);
  z+=10.4*nape;
  X*=1-.054*nape;
  return [X,y,z];
}

// Measured from the medial corner to the temple. A single contour
// governs both eye surfaces and both moving lid margins in every pose.
export const eyeAxis=(t:number)=>110+1.41*t;
export function lidHeight(t:number,v:number) {
  const opening=1-t*t;
  return eyeAxis(t)+opening*((v-.558)*7.96*(1+.51*t*t)-.99*t+.69*t*t);
}

// Atlas coordinates in master pixels. The same normalized island is baked
// at both resolutions. Its padding accommodates the full gaze and blink.
export const irisU=(dx:number)=>(128+3.78*dx)/2048;
export const irisV=(dy:number)=>(50+3.78*dy)/1024;
