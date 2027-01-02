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
  [0,16,75,54,64,2.1],[3,31.5,85,28,49,2.3],[9,43,89,7,34,2.5],
  [18,51,90,-11,18,2.76],[25,57,90,-23,13,2.91],[35,62.7,89,-35,9,2.9],
  [43,64.3,89,-45,6,2.76],[58,65.2,88,-62,5,2.57],[72,69,85,-80,2,2.61],
  [88,73,84,-96,0,2.68],[99,74,83,-102,-2,2.75],[110,73,82,-106,-3,2.7],
  [122,73,86,-109,-4,2.64],[136,74,88,-110,-5,2.58],[154,75,85,-107,-6,2.48],
  [166,74,82,-103,-6,2.37],[177,72,78,-96,-6,2.24],[191,66,69,-86,-6,2.15],
  [202,58,57,-74,-7,2.08],[212,46,42,-59,-7,2.04],[220,32,26,-41,-7,2],
  [224,18,11,-26,-7,2],[225.6,8,1,-15,-7,2],[226,0,-7,-7,-7,2]
];
const dorsum=[[59,0,11],[65,6.45,5.8],[68,10.8,7.4],[71,15,10],[76,21.4,11],[80,22,10.6],
  [88,17,9.5],[99,12,8.4],[110,8,8],[119,4,9],[129,0,9]];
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
  y+=((8.5*(1-cos)+6*step(.52,1.5,a)+19*step(1.72,2.9,a))*step(-3,15,h))*step(88,0,h);
  if(face>0){
    const eye=110+.052*(x-31)+sin*1.2;
    const corner=lipSeam(X);
    z+=face*(
      5.12*g(x-42,18.5)*g(h-90,15.5) - 1.34*g(x-52,13)*g(h-62,17)
      -6.3*g(x-31,19)*g(h-eye,9.6) - 1.12*g(x-35,16)*g(h-101,4.9)
      +1.13*g(x-31,15)*g(h-eye+5,2.3) - .83*g(x-31,16)*g(h-eye-7.3,1.9)
      +6.11*g(x-27,20)*g(h-121-.095*x,6.7)+2*g(x,12)*g(h-125,14)
      +spline(dorsum,h,1)*g(x,spline(dorsum,h,2))
      +9.44*g(x-13.87,5.54)*g(h-72.6,6.95)+1.02*g(x-4,5)*g(h-75,6)-1.87*g(x-19.6,3.11)*g(h-74,5)
      -1.73*g(x-10,3.88)*g(h-68.45-.31*(x-10)+.051*sq(x-10),1.9)
      +1.33*g(x,3.71)*g(h-66.2,4)-1.35*g(x,2.8)*g(h-60,6)+1.66*g(x-4.3,2.6)*g(h-57,6.8)
      -1.9*g(x-18-(68-h)*.44,3.4)*g(h-56,16)
      +(3.94*g(h-corner-2.9,3.84)+3.84*g(h-corner+3.5,4.3)-1.27*g(h-corner,1.12))*g(x,21)
      -2.34*g(x-27,4.8)*g(h-corner-.8,4.4)-2.74*g(x,15)*g(h-31,4.9)
      +3.29*g(x,21)*g(h-17,10) - .86*g(x,4)*g(h-17,5)
      +.86*sin*g(h-70,61));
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
  const height=11.9+comb+4.8*g(u+.22,.62)*g(v-.54,.33)-4.5*step(.0,.6,u);
  const extra=lift*step(225.99,209,h)*(3.9+5.35*g(u+.32,.6)*g(v-.73,.57));
  y+=lift*step(127,215,h)*height;
  // Combed underlayer. The volume under the moving tips keeps the
  // silhouette continuous as the temple turns past the key light.
  const temple=loft*step(.59,1.17,a)*step(2.08,1.58,a);
  const body=temple*step(107,155,h)*step(218,188,h);
  X+=(extra+11.4*body)*sin-3.2*lift*step(190,226,h);
  z+=8.3*body*cos+lift*step(.45,.98,v)*step(162,188,h)*step(224,195,h)*7.1;
  z+=extra*cos;
  return [X,y,z];
}

// Measured from the medial corner to the temple. A single contour
// governs both eye surfaces and both moving lid margins in every pose.
export function lidHeight(t:number,v:number) {
  const opening=1-t*t;
  return 110+1.43*t+opening*((v-.47)*8.23 - 1.38*t + v*1.28*t*t-.58*t*t);
}
