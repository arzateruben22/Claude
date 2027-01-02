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
  [0,10.23,76.15,60.91,68,2.08],[3,23.85,84.26,31,47,2.12],[9,36.42,88.19,2,23,2.26],
  [18,47.28,89.32,-21,7,2.41],[25,55.03,88.47,-34,-1,2.55],[35,61.09,88.8,-44,-2,2.62],
  [43,62.95,89.77,-52,0,2.64],[58,65.22,88.08,-65,2,2.63],[72,68.64,86.22,-79,1,2.64],
  [88,72.36,83.65,-93,0,2.74],[99,73.43,83.4,-98,-2,2.78],[110,73,83.1,-102,-3,2.74],
  [122,73,85.42,-105,-4,2.64],[136,74,86.13,-106,-5,2.58],[154,75,83.4,-107,-6,2.48],
  [166,74,82,-103,-6,2.37],[177,72,78,-96,-6,2.24],[191,66,69,-86,-6,2.15],
  [202,58,57,-74,-7,2.08],[212,46,42,-59,-7,2.04],[220,32,26,-41,-7,2],
  [224,18,11,-26,-7,2],[225.6,8,1,-15,-7,2],[226,0,-7,-7,-7,2]
];
const dorsum=[[60,0,8],[64,2.54,6.1],[67,7.76,6.9],[69,11.93,8.8],[72,16.75,11.34],
  [76,19.61,11.48],[79,19.82,11.48],[82,18.91,11.37],[88,16.34,10.82],
  [99,13.04,10.34],[110,7.96,9.57],[116,5.22,9.41],[123,3.91,11.5],[132,0,13]];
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
  y+=(3.9*(1-cos)+3.15*step(.58,1.52,a)+23*step(1.59,2.98,a))*step(-4,18,h)*step(84,3,h);
  if(face>0){
    const eye=110+.052*(x-31)+sin*1.2;
    const corner=lipSeam(X);
    z+=face*(
      // A higher cheek ridge, a shallow plane underneath and a distinct
      // masseter. Leave a soft transition into the mouth and the temple.
      4.31*g(x-43,19.75)*g(h-90-.28*(x-43),16.9)
      -1.19*g(x-48,16.7)*g(h-67-.38*(x-43),15.6)
      +2.12*g(x-55,13.6)*g(h-43,15.5)
      -5.89*g(x-31,18.9)*g(h-eye,10.08) - .25*g(x-35,16)*g(h-100,5.6)
      +1.57*g(x-32,16.7)*g(h-eye+5.96,4.17) - .77*g(x-31,16)*g(h-eye-6.7,1.8)
      +.49*g(x-17,5.3)*g(h-118+.33*(x-17),6.1)
      // Wrap the temporal corner into the orbit. The outer canthus
      // recedes behind the globe instead of lying on the cheek.
      -2.56*g(x-43.4,8.23)*g(h-eye,6.63)
      +2.17*g(x-30,9.41)*g(h-eye,5.89)
      +5.43*g(x-26,21)*g(h-118.78-.135*x,7.78)+2*g(x,12)*g(h-125,14)
      +spline(dorsum,h,1)*g(x,spline(dorsum,h,2))
      +7.32*g(x-13.35,6.39)*g(h-72.66,6.24)+1.09*g(x-4.1,4.51)*g(h-76.3,5.9)
      -.73*g(x-19.27,3.21)*g(h-73,4.98)
      -2.04*g(x-10.43,4.1)*g(h-68.45-.31*(x-10)+.051*sq(x-10),1.9)
      +1.61*g(x,3.93)*g(h-66.9,4.5)-.58*g(x,3.1)*g(h-60,6)+1.26*g(x-4.3,3.4)*g(h-57,7.3)
      -.93*g(x-18-(68-h)*.44,4.7)*g(h-56,16)+1.14*g(x,22)*g(h-54,13)
      +(3.42*g(h-corner-3.47,4.55)+3.93*g(h-corner+4.26,5.4)-.92*g(h-corner,1.22))*g(x,22.7)
      -1.39*g(x-27,5.9)*g(h-corner-.8,4.5)-1.12*g(x,17)*g(h-30,5.31)
      +3.91*g(x,25.5)*g(h-15.6,11.21) - .87*g(x,4.65)*g(h-17,6.1)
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
    z+=1.31*g(h-jawLine,5.84)*step(17,35,x)*step(68,57,x)*face;
    // Carry the jaw towards the angle below the ear. A separate
    // mental pad leads into a soft hollow behind the chin.
    y-=2.49*g(h-25,12.3)*g(x-57,12)*face;
    y+=.41*g(h-78,7)*g(x,10.4)*face-1.34*g(h-68,13)*g(x,18.9)*face;
    // Round the nasal wings into the cheek, separately from the tip.
    X+=Math.sign(X)*.81*g(x-14,5.13)*g(h-72.4,5.6)*face;
    X+=.7*g(h-75,21)*g(x,13)*face;
    y+=.26*sin*g(h-99,40)+.36*g(X-26,13)*g(h-46,11);
  }
  // Ease the underside continuously across the front and rear halves
  // of the jaw. The facial mask would leave a ledge at each side.
  y+=1.04*g(h,6.45)*g(x,25.5)+step(79,21,z)*step(19,2,h)*4.21*step(-25,15,z);
  // The ramus runs up in front of the ear. Cut back behind it so
  // that the neck muscle can rise into the mastoid, then round the
  // anterior corner of the jaw into the lower border.
  const angle=step(1.01,1.61,a)*step(2.88,2.23,a)*step(73,36,h)*step(5,24,h);
  const turn=step(1.34,2.27,a);
  X*=1+angle*(.005-.066*turn);
  y+=angle*(5.13*turn-.34*g(a-1.49,.45));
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
  X+=(extra+14.0*body)*sin-3.2*lift*step(190,226,h);
  z+=12.7*body*cos+lift*step(.45,.98,v)*step(162,188,h)*step(224,195,h)*7.1;
  // Fill the undersides of the front waves, leaving the part exposed.
  const base=loft*step(167,196,h)*step(225.9,214,h)*step(1.72,.5,a);
  // Carry the root volume beneath the wave all the way round each
  // temple. Keep a clear valley on the wearer's left.
  const roll=loft*step(1.2,.44,a)*step(154,180,h)*step(218,192,h)*(1-.47*g(d,.055));
  // Join the back of the high sweep to the crown. Localised
  // height keeps the part clear and lets short ends emerge sideways.
  const crest=lift*g(v-.68,.36)*g(u+.24,.79);
  y+=1.84*crest-3.25*lift*g(v-.57,.284)*g(u+.38,.54);
  z+=roll*6.4+crest*2.77;
  X+=(roll*3.5+crest*2.43)*sin;
  z+=extra*cos+base*(7.3-4.1*g(d,.067));
  X+=base*3.5*sin;
  // Keep the occipital curve, then cut in behind the ears toward the nape.
  const nape=step(1.47,2.87,a)*step(60,95,h)*step(182,107,h);
  z+=9.66*nape;
  X*=1-.061*nape;
  return [X,y,z];
}

// Measured from the medial corner to the temple. A single contour
// governs both eye surfaces and both moving lid margins in every pose.
export const eyeAxis=(t:number)=>109.86+1.21*t;
export function lidHeight(t:number,v:number) {
  const opening=1-t*t;
  return eyeAxis(t)+opening*((v-.591)*7.11*(1+.36*t*t-.23*step(.31,.96,t))-.61*t+.45*t*t-.62*g(t+.75,.29));
}

// Atlas coordinates in master pixels. The same normalized island is baked
// at both resolutions. Its padding accommodates the full gaze and blink.
export const irisU=(dx:number)=>(128+3.78*dx)/2048;
export const irisV=(dy:number)=>(50+3.78*dy)/1024;
