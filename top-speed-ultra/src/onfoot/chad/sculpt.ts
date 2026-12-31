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
  [0,15,74,54,63,2.1],[3,32,85,28,49,2.3],[9,44,89,7,34,2.4],
  [18,55,90,-11,18,2.7],[25,60,90,-23,13,2.88],[35,63,89,-35,9,2.82],
  [43,65,89,-45,6,2.76],[58,67,88,-62,5,2.57],[72,69,85,-80,2,2.61],
  [88,73,84,-96,0,2.68],[99,74,83,-102,-2,2.75],[110,73,82,-106,-3,2.7],
  [122,73,86,-109,-4,2.64],[136,74,88,-110,-5,2.58],[154,75,85,-107,-6,2.48],
  [166,74,82,-103,-6,2.37],[177,72,78,-96,-6,2.24],[191,66,69,-86,-6,2.15],
  [202,58,57,-74,-7,2.08],[212,46,42,-59,-7,2.04],[220,32,26,-41,-7,2],
  [224,18,11,-26,-7,2],[225.6,8,1,-15,-7,2],[226,0,-7,-7,-7,2]
];
const dorsum=[[59,0,11],[65,5,6.8],[68,9,8.3],[71,15,9],[76,20,10],[80,22,10],
  [88,17,9.5],[99,12,8.4],[110,8,8],[119,4,9],[129,0,9]];
export const partAt=(z:number)=>.555-.25*(.81-z)+.045*Math.sin((.81-z)*3);
const fringe=[[0,170],[.18,172],[.37,173],[.60,170],[.79,160],[.96,145],[1.09,135],[1.14,116],[1.21,91],[1.31,82],[1.42,85],[1.59,93],[1.75,88],[1.9,76],[2.1,67],[2.45,59],[Math.PI,56]];
export function lipSeam(x:number){return 44.2+2.8*sq(x/27)+.044*x+.43*Math.cos(x/4)}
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
      4.8*g(x-42,18)*g(h-90,14.5) - 1.26*g(x-52,13)*g(h-62,17)
      -5.65*g(x-31,18)*g(h-eye,9.4) - 1.82*g(x-35,16)*g(h-101,4.9)
      +5.1*g(x-25,19)*g(h-124-.05*x,6)+2*g(x,12)*g(h-125,14)
      +spline(dorsum,h,1)*g(x,spline(dorsum,h,2))
      +8.7*g(x-12,6.7)*g(h-72,6.6)+1.3*g(x-4,5)*g(h-75,6)-2.9*g(x-18,3.1)*g(h-74,5)
      -1.8*g(x,2.8)*g(h-60,6)+2*g(x-4.3,2.6)*g(h-57,6.8)
      -1.9*g(x-18-(68-h)*.44,3.4)*g(h-56,16)
      +(4.55*g(h-corner-3.38,4.35)+5.55*g(h-corner+3.9,4.78)-2*g(h-corner,1.15))*g(x,19)
      -2*g(x-25,5)*g(h-corner,4)-2.2*g(x,15)*g(h-31,4.9)
      +1.3*g(x,19)*g(h-17,9) - .75*g(x,3.5)*g(h-17,5)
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
  X+=extra*sin-3.2*lift*step(190,226,h);
  z+=extra*cos;
  return [X,y,z];
}
