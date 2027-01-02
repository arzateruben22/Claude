import {Surface,budget,type Level} from './mesh';
import {g,step,spline,tau,type Point} from './sculpt';

import {wool,white} from './palette';
const seam=0x13141c, black=0x17181e, satin=0x303446;
const edge=0xd7d9df;
// Very restrained changes in the dye. The key light still supplies the folds.
function shade(tint:number,k:number){
  return [16,8,0].reduce((v,b)=>v+(Math.max(0,Math.min(255,Math.round(((tint>>b)&255)*k)))<<b),0);
}
const mix=(t:number[][],h:number,k:number)=>spline(t,h,k);
const coat=[
  [901,199,139,141],[904,200,140,141],[945,200,139,142],[990,197,135,141],
  [1050,186,126,129],[1110,178,119,113],[1160,167,116,108],[1190,166,116,106],
  [1250,173,124,108],[1320,188,139,120],[1390,207,149,127],[1440,213,147,127],
  [1490,222,128,118],[1513,222,114,111],[1536,218,105,105],[1550,191,93,102],
  [1567,138,78,94],[1583,78,62,79]
];
function tailor(x:number,y:number) {
  return 7.4*g(Math.abs(x)-102,69)*g(y-1402,69)
      -2.7*g(y-1348+.095*Math.abs(x),13)*g(Math.abs(x)-118,70)
      +2.1*g(y-1326+.126*Math.abs(x),20)*g(Math.abs(x)-117,81)
      +3.6*g(x,175)*g(y-1115-.36*x,10)-2.4*g(x,160)*g(y-1129-.36*x,9)
      -3.1*g(y-1183+.23*x,7)*g(x+65,58)
      +3.1*g(y-1194+.23*x,8)*g(x+65,80)
      +4.8*g(Math.abs(x)-176,24)*g(y-1415+.65*(Math.abs(x)-170),12)
      +1.8*Math.cos(.048*x)*step(1080,910,y);
}
function section(sn:number,y:number){
  const p=2+.99*step(1150,985,y);
  return Math.pow(Math.max(0,1-Math.pow(Math.abs(sn),p)),1/p);
}
export const front=(x:number,y:number)=>mix(coat,y,2)*section(x/mix(coat,y,1),y)+tailor(x,y);
// One continuous neck and breast. The shirt has an actual opening, so
// there is no separate patch or change of material across the throat.
const throat=[
  // height, breadth radius, depth radius, centre
  [1435,83,75,39],[1490,89,80,12],[1530,87,86,0],[1550,82,84,-2],
  [1574,72,76,-5],[1597,62.4,68.8,-8.7],[1617,55.7,61.93,-7.65],[1638,52.4,59.45,-5.35],
  [1660,50.3,56.36,-3.92],[1690,49.1,56.4,-3.76],[1720,46,53,-1.8]
];
function neckline(s:Surface,q:Level,closed=false){
  const az=budget(q,44,24,18,10);
  const rows=q==='ultra'?[1435,1451,1472,1492,1510,1527,1535,1543,1550,1558,1567,1577,1588,1599,1612,1622,1633,1645,1667,1690,1720]:
    q==='retro'?[1435,1451,1485,1512,1535,1548,1561,1576,1597,1612,1632,1660,1720]:
    q==='mid'?[1435,1460,1490,1520,1543,1569,1596,1615,1644,1720]:
    [1435,1508,1571,1628,1720];
  // Concentrate meridians on the hyoid and the paired sternomastoids.
  const point=(u:number,v:number)=>{
    const a=tau*(u-.5)+.38*Math.sin(tau*u),cs=Math.cos(a),y=rows[Math.round(v*(rows.length-1))];
    // A shallow groove behind the sternomastoid runs from the
    // mastoid process down and forward towards the clavicle.
    const rise=step(1579,1611,y)*step(1718,1685,y);
    const cord=cs-.538+.00963*(y-1628);
    const muscle=rise*(5.28*g(cord,.239)-1.32*g(cord+.27,.218)+1.34*g(cord+.79,.37));
    const mastoid=step(1641,1692,y)*step(1721,1704,y)*g(cs+.144,.62);
    const x=(mix(throat,y,1)+muscle+4.58*mastoid)*Math.sin(a),r=Math.abs(x);
    const ridge=r-12-.286*(y-1540);
    const window=step(1523,1563,y)*step(1682,1647,y)*step(.18,.76,cs);
    const tendon=(5.61*g(ridge,11.1)-2.04*g(ridge+12.2,7.4))*window;
    const clavicle=(3*g(y-1541-.26*r,6.4)-1.3*g(y-1552-.26*r,7))*step(1,15,r)*step(60,38,r);
    const hollow=-2.9*g(x,13)*g(y-1540,9)-.9*g(x,5.6)*g(y-1504,39);
    const larynx=4.23*g(x,11.34)*g(y-1614,14.65)-.76*g(x,10)*g(y-1596,11);
    const w=closed?0:step(.14,.8,cs)*step(1596,1542,y);
    // Curve the soft throat into the jaw while leaving the chin clear.
    // Keep the nape behind it as the wearer tips his head.
    // The hyoid sits behind the chin. Let the underside of the jaw
    // rise out of the throat, with a separate hollow below the ear.
    const underJaw=(10.8*step(1607,1647,y)+13.4*step(1618,1656,y))
      *step(1698,1670,y)*step(.02,.93,cs);
    // Use one continuous profile from the collar to the occiput.
    // Carry the rear contour through the skull even as the head turns.
    const base=mix(throat,y,3),radius=mix(throat,y,2);
    const nape=-61.74-.03*(1690-y)-.00147*(1690-y)**2;
    const nucha=step(1578,1617,y)*step(-.26,-1,cs)*(nape-(base-radius));
    const neck=base+(radius+muscle*step(-1,-.56,cs))*cs+underJaw+nucha;
    const z=neck*(1-w)+(front(x,y)+3.3)*w+tendon+(hollow+larynx+clavicle)*step(.46,.91,cs);
    return {x,y,z,cs,ridge,window,muscle,rise};
  };
  s.patch('neck',az,rows.length-1,(u,v)=>{
    const {x,y,z}=point(u,v);return [x,y,z];
  },(u,v)=>{
    const {y,z,cs,ridge,window,muscle,rise}=point(u,v);
    // The shadow follows the ascending mandible toward the ear. A dark
    // horizontal band would separate the chin from the neck in profile.
    const contact=Math.max(1637,Math.min(1696,1660-.51*z));
    const shadeAtJaw=(.092+.209*step(-48,41,z))*step(contact-29,contact+7,y);
    const hinge=step(1635,1688,y)*step(27,-1,z);
    const tone=.963+.037*cs-.032*step(1618,1671,y)+.064*hinge-.072*g(y-1543,14)-shadeAtJaw+.013*muscle-.048*rise*g(cs+.54,.31)+.163*step(-.21,-.83,cs)*step(1652,1716,y)
      +window*(.033*g(ridge,8)-.052*g(ridge+12,7))-.095*step(1506,1440,y)
      -.113*step(.87,.14,cs)*g(y-1592+14*cs,23);
    // The short hair underneath the occiput tapers into the neck.
    const nape=step(-.54,-.96,cs)*step(1698,1728,y);
    return shade(0xffffff,tone*(1-.21*nape));
  },false,true,(u,v)=>{
    // Inverse of neck_texture in bake.py. Reserve the highest texel
    // density for the visible strip above the shirt.
    const height=rows[Math.round(v*(rows.length-1))];
    const px=height<1560?9+47*(height-1435)/125:56+159*(height-1560)/160;
    const phi=u+.38*Math.sin(tau*u)/tau;
    return [(1824+px)/2048,(12+1000*phi)/1024];
  });
}

// Height, opening half width, extension tucked beneath the lapel.
const shirt=[[1293,0,6],[1330,0,27],[1350,0,41],[1380,0,61],[1407,0,76],[1446,0,90],[1453,2.4,91],
  [1476,12.4,93],[1520,24.8,95],[1553,32,87],[1577,36,71],[1594,41,59]];
function shirting(s:Surface,q:Level,d:number){
  const selected=q==='ultra'?[1293,1320,1356,1390,1422,1446,1453,1463,1483,1505,1526,1547,1562,1577,1590]:
    q==='retro'?[1293,1350,1404,1446,1460,1492,1523,1555,1577,1590]:
    q==='mid'?[1293,1378,1446,1467,1500,1542,1574,1590]:[1293,1390,1446,1517,1580];
  const n=budget(q,7,5,3,1);
  const along=(u:number)=>Math.round(u*n);
  s.patch('shirt',n,selected.length-1,(u,v)=>{
    const h=selected[Math.round(v*(selected.length-1))],i=along(u);
    const edgeX=Math.max(0,mix(shirt,h,1)),cover=budget(q,93,86,78,69)-step(1510,1575,h)*10;
    const width=Math.min(cover,mix(shirt,h,2))-edgeX;
    // Taper the trim with the placket so its two creases never cross at the narrow hem.
    const fold=Math.min(15,width*.35),trim=Math.min(1,width/12);
    const dx=n<5?width*u:i===0?0:i===1?2*trim:i===2?fold-trim:i===3?fold+trim:fold+(width-fold)*(i-3)/(n-3);
    const x=d*(edgeX+dx),roll=trim*(n<5?0:i===0?0:i<3?1.65:i===3?-.45:0);
    const fabric=1.55*g(h-1500+dx*.58,14)*step(6,43,dx)-1.25*g(h-1483+dx*.52,7)*step(6,35,dx);
    return [x,h,front(x,h)+7.8+roll+fabric];
  },(u,v)=>{
    const i=along(u);
    const tint=n>=5?(i===0?edge:i===3?0xcdd0d9:white):white;
    const h=selected[Math.round(v*(selected.length-1))];
    return shade(tint,1-.095*step(.35,.95,u)-.10*step(1455,1502,h)*step(.05,.4,u));
  },d<0,false);
}

// A turned white stand, then a rolled leaf returning to that exact edge.
// The outer seam of the leaf and its underside enclose the fold in profile.
const band=(a:number,v:number):Point=>{
  const cs=Math.cos(a), roll=Math.sin(Math.PI*v);
  return [(90-21*v+1.7*roll)*Math.sin(a),1554+56*v-12*cs-5.42*step(.22,-.88,cs)*v-9.6*(1-v)*step(-.24,-.68,cs),
    -6+(103-(13+12.8*step(.6,-.84,cs))*v-13*step(.04,-.66,cs)*(1-v)+1.5*roll)*cs];
};
function collar(s:Surface,q:Level,d:number){
  const n=budget(q,8,5,4,2),m=budget(q,10,6,5,3);
  const leaf=[[0,48,52,1471,1473],[.14,44,60,1489,1492],[.43,37,73,1523,1528],
    [.72,32,84,1557,1561],[.9,33,75,1581,1584],[1,34,65,1597,1600]];
  const P=(u:number,v:number):Point=>{
    const t=step(.71,1,v),arc=band(.45+.53*u,1);
    const h=mix(leaf,v,3)*(1-u)+mix(leaf,v,4)*u;
    const x=mix(leaf,v,1)*(1-u)+mix(leaf,v,2)*u;
    const crown=(4.9+2.8*v)*Math.sin(Math.PI*u)*step(0,.19,v);
    // The leaves pass outside both lapels, including the diagonal peak.
    const z=front(x*d,h)+13.4+10*step(0,.34,v)+crown+1.7*(1-u);
    return [d*(x+(arc[0]-x)*t),h+(arc[1]-h)*t,z+(arc[2]-z)*t];
  };
  s.patch('collar',n,m,P,(u,v)=>shade(white,.896+.1*Math.sin(Math.PI*u)+.036*(1-v)),d<0,false);
  if(q==='far')return;
  for(const side of [0,1]){
    s.patch('collar',1,m,(u,v)=>{
      const [x,y,z]=P(side,v);
      return [x+d*(side?-.8:.8)*u,y-.78*u,z-u*(3.3+6.2*step(1,.65,v))];
    },(u)=>u?0x999eac:edge,(d>0)===(side===0),false);
  }
  s.patch('collar',n,1,(u,v)=>{
    const [x,y,z]=P(u,0);
    return [x,y-.8*v,z-9.5*v];
  },edge,d>0,false);
}

function lapel(s:Surface,q:Level,d:number){
  const n=budget(q,9,6,5,2),m=budget(q,10,7,5,3);
  const hem=d<0?9:-46,low=d<0?1288:1204;
  const lines=[[0,hem,hem+4,low,low+3],[.25,hem*.62+10,48,low+.25*(1476-low),low+.25*(1508-low)],
    [.5,32,98,low+.5*(1476-low),low+.5*(1508-low)],[.77,53,133,low+.77*(1476-low),low+.77*(1508-low)],
    [1,67,169,1476,1508]];
  const roll=(u:number,v:number):Point=>{
    const x=d*(mix(lines,v,1)*(1-u)+mix(lines,v,2)*u);
    const h=mix(lines,v,3)*(1-u)+mix(lines,v,4)*u;
    const facing=budget(q,12.5,12.5,13.5,20)+(d>0?4.1:0)*step(.83,.18,v);
    return [x,h,front(x,h)+facing+4.4*Math.sin(Math.PI*u)*step(0,.3,v)];
  };
  const finish=(u:number)=>shade(satin,.81+.19*Math.sin(Math.PI*u)+.075*u);
  s.patch('lapel',n,m,roll,finish,d<0,false);
  // The gorge is a real cut. A second facing returns under the collar.
  const gorge=(u:number,v:number):Point=>{
    const x=d*((65+56*u)*(1-v)+(66+33*u)*v),h=(1469+16.62*u)*(1-v)+(1578-8*u)*v;
    return [x,h,front(x,h)+budget(q,10.6,11.4,13.4,19)+3.2*Math.sin(Math.PI*u)+3*step(0,.4,v)];
  };
  s.patch('lapel',budget(q,6,4,3,1),budget(q,5,3,2,1),gorge,finish,d<0,false);
  if(q==='ultra'){
    for(const side of [0,1]){
      const border:Point[]=[];
      for(let i=0;i<=m;i++)border.push(roll(side,i/m));
      s.cord('lapel',border,.83,1.07,side?0x474952:0x4b4c57,4);
    }
    s.patch('lapel',n,1,(u,v)=>{
      const [x,y,z]=roll(u,1);
      return [x,y-.7*v,z-4*v];
    },u=>u>.8?0x4b4b55:seam,d<0,false);
  }
}
function button(s:Surface,q:Level,x:number,y:number,r:number){
  const n=budget(q,12,8,6,4), depth=front(x,y)+4;
  const profile=[[0,.1],[0,1],[2.7,1],[4,.9],[4,.6],[3.4,.4]];
  const m=q==='ultra'?5:q==='far'?1:2;
  const first=s.patch('silver',n,m,(u,v)=>{
    const [z,a]=profile[m===5?Math.round(v*m):v===0?1:3];
    return [x+a*r*Math.cos(tau*u),y+a*r*Math.sin(tau*u),depth+z];
  },(_,v)=>v<.5?0x676c77:0xe2e5ec);
  s.cap(first+m*(n+1),n,[x,y,depth+3.2],0xb3b7bf);
  if(q==='ultra')s.cord('welt',[[x-17,y,depth-1],[x+15,y,depth-1]],1.1,1.4,seam,5);
}

// Shape the upper trapezius beneath the suit. Raise all matching layers
// together, easing out before the sleeve crown, clavicle and upper neck.
export function shoulderSlope(s:Surface){
  for(let j=0;j<s.p.length;j+=3){
    const y=s.p[j+1];
    if(y<1.445||y>1.641)continue;
    const r=Math.abs(s.p[j]),z=s.p[j+2];
    const slope=step(.032,.092,r)*step(.256,.109,r)*step(1.445,1.564,y)*step(1.641,1.592,y);
    s.p[j+1]+=.013*slope*(1-.49*step(.032,.106,z));
    s.p[j+2]-=.004*slope*step(.01,-.078,z);
  }
}
export function jacket(s:Surface,q:Level,closed=false) {
  const n=budget(q,40,26,20,10);
  const heights=[901,904,918,946,978,1012,1054,1082,1096,1110,1124,1138,1156,1171,1186,1196,1214,1240,1290,1330,1370,1400,1420,1440,1480,1510,1531,1545,1557,1571,1583];
  const ys=heights.filter((h,i)=>i===heights.length-1||i%budget(q,1,2,2,6)===0||(q==='far'&&h===1531));
  const start=s.patch('jacket',n,ys.length-1,(u,v)=>{
    const y=ys[Math.round(v*(ys.length-1))],t=(u-.5)*tau,cs=Math.cos(t),x=mix(coat,y,1)*Math.sin(t);
    const z=Math.sign(cs)*section(Math.sin(t),y)*mix(coat,y,cs>0?2:3)+(cs>0?tailor(x,y)*step(0,.48,cs):3.2*g(x,6)+3.6*step(1230,960,y)*Math.cos(x*.046));
    const channel=closed?0:13*step(120,44,Math.abs(x))*step(1415,1520,y)*step(.14,.7,cs);
    const hem=step(970,901,y)*(4.2*g(x+46,16)+1.3*Math.sin(.031*x));
    // The wool rises behind the shirt band. Keep the open lapels
    // independent so the back of the shirt cannot overhang the coat.
    const stand=step(1513,1583,y)*step(.45,-.55,cs);
    return [x,y+hem+13.8*stand,z-channel-12.1*stand];
  },(u,v)=>{
    const y=ys[Math.round(v*(ys.length-1))],t=(u-.5)*tau;
    return shade(wool,.96+.045*Math.cos(5*t)-.1*step(923,900,y)+.04*g(y-1435,83));
  });
  s.cap(start,n,[0,905,0],seam,true);
  s.cap(start+(ys.length-1)*(n+1),n,[0,1585,0],black);
  neckline(s,q,closed);
  if(closed)return;
  s.patch('collar',budget(q,34,20,14,8),budget(q,4,3,3,2),(u,v)=>band(.45+(tau-.9)*u,v),
    (_,v)=>shade(white,.75+.25*step(.13,.93,v)),false,false);
  if(q!=='far')s.patch('collar',budget(q,34,20,14,8),q==='ultra'?2:1,(u,v)=>{
    const a=.45+(tau-.9)*u,[x,y,z]=band(a,1);
    return [x-8*v*Math.sin(a),y+.96*Math.sin(Math.PI*v)-1.5*v,z-(13+4*Math.cos(a))*v*Math.cos(a)];
  },(_,v)=>shade(white,1-.45*v*v),false,false);
  if(q==='ultra'||q==='retro'){
    for(const y of [1388,1433]){
      s.oval('placket',[0,y,front(0,y)+10.6],[4.6,4.6,1.35],0xe3e0d9,q==='ultra'?10:6,4);
    }
  }
  for(const d of [-1,1]){
    shirting(s,q,d);
    collar(s,q,d);
    lapel(s,q,d);
    if(q!=='far'){
      const tape=(x1:number,y1:number,x2:number,y2:number,dz:number,r:number,color:number)=>{
        const pts:Point[]=[];
        for(let j=0;j<=4;j++){
          const x=d*(x1+(x2-x1)*j/4),y=y1+(y2-y1)*j/4;
          pts.push([x,y,front(x,y)+dz]);
        }
        s.cord('welt',pts,r,r,color,4);
      };
      tape(79,1067,175,1087,3,2.1,black);
      tape(79,1063,175,1083,4,2.8,0x353540);
      if(q==='ultra')tape(99,1428,120,1449,19,1.2,black);
    }
  }
  const pocket=(x:number,y:number):Point=>[x,y,front(x,y)+9];
  if(q!=='far'){
    for(const [x,y] of [[116,1425],[135,1432],[150,1426]]){
      const k=s.point(pocket(x-14,1403),0x5f151f);
      s.point(pocket(x+12,1408),0x310c14);s.point(pocket(x+6,y),0x942c39);s.i.push(k,k+1,k+2);s.mark('square',k);
    }
    s.cord('welt',[pocket(98,1401),pocket(129,1405),pocket(167,1411)],3,3.8,satin,6);
    const hem:Point[]=[];
    for(let j=0;j<=8;j++){const y=907+37.5*j;hem.push([-47,y,front(-47,y)+1.7])}
    s.cord('vent',hem,1.8,1.8,black,4);
    s.cord('vent',[[0,910,-141],[0,996,-141],[0,1090,-119]],2,2,black,4);
  }
  for(const h of [1028,1123,1218])for(const d of [-1,1])button(s,q,d*(h===1218?58:54),h,9);

}
const sleeve=[
  [929,254,43,43,49],[933,254,42,44,50],[948,254,39,45,51],
  [990,255,31,48,55],[1060,256,15,54,60],[1130,256,-5,56,65],
  [1170,255,-14,56,64],[1190,255,-16,55,63],[1205,254,-17,58,67],
  [1234,253,-16,60,68],[1305,251,-11,65,73],[1383,243,-6,70,80],
  [1434,231,-6,69,83],[1470,223,-8,68,83],[1501,213,-9,65,78],
  [1526,200,-8,55,65],[1543,182,-7,43,48],[1552,160,-8,24,21]];
export function sleeves(s:Surface,q:Level,d:number,bare=false){
  const n=budget(q,20,12,10,6), name=d>0?'sleeveL':'sleeveR';
  const ys=[929,933,962,1006,1063,1102,1130,1150,1164,1176,1188,1204,1216,1237,1270,1312,1362,1404,1440,1472,1499,1519,1536,1546,1552]
    .filter((_,i)=>i===24||i%budget(q,1,2,2,5)===0);
  if(bare){
    // Extra close rings make a folded sleeve edge, stopping the shirt
    // colour at the opening even on low-detail arms.
    const rows=[929,948,986,1040,1093,1140,1172,1215,1260,1294,1298,1303,1306,1310,1322,1350,1400,1440,1480,1510,1536,1552];
    ys.splice(0,ys.length,...rows.filter((h,j)=>q!=='far'||j%3===0||h===1298||h===1303||h===1552));
  }
  const k=s.patch(name,n,ys.length-1,(u,v)=>{
    const a=tau*u,y=ys[Math.round(v*(ys.length-1))];
    const fold=(4.3*Math.cos((y-1158)*.15+d*2*Math.sin(a))*g(y-1179,50)+2.9*g(y-1390,38)*Math.sin((y-1370)*.074+2*a))*step(-1,.5,Math.cos(a));
    // Taper the outer upper sleeve into the armhole and the elbow.
    // Leave the inner seam, front creases and shoulder support in place.
    const taper=13.5*step(1190,1310,y)*step(1490,1366,y)*step(-.82,1,d*Math.sin(a));
    return [d*(mix(sleeve,y,1)-taper)+(mix(sleeve,y,3)+fold)*Math.sin(a),y,mix(sleeve,y,2)+(mix(sleeve,y,4)+fold)*Math.cos(a)];
  },(u,v)=>{
    const a=tau*u,y=ys[Math.round(v*(ys.length-1))];
    const crease=Math.cos((y-1158)*.15+2*d*Math.sin(a))*g(y-1179,50);
    const outer=d*Math.sin(a);
    return shade(wool,.965+.062*outer+.093*crease-.084*g(y-1490,22)*step(0,-.8,outer)
      -.12*step(951,929,y)+.034*Math.sin(3*a+.014*y));
  });
  s.cap(k,n,[254*d,930,43],seam,true);s.cap(k+(ys.length-1)*(n+1),n,[d*155,1553,-8],wool);
  // The rolled hems and bare forearms meet around a common ring.
  if(bare){
    const end=s.p.length/3;
    for(let i=k;i<end;i++){
      const j=i*3,y=s.p[j+1]*1000;
      if(y>1299)continue;
      const center=d*mix(sleeve,y,1)*.001,z=mix(sleeve,y,2)*.001;
      const r=.564+.157*step(929,976,y)+.128*g(y-1112,83)+.087*g(y-1250,82);
      s.p[j]=center+(s.p[j]-center)*r;s.p[j+2]=z+(s.p[j+2]-z)*r;
      s.p[j+1]-=.037*step(1000,929,y);
    }
    return;
  }
  const cuff=s.patch('cuff'+name.slice(-1),n,2,(u,v)=>[d*254+39*Math.sin(tau*u),914+19*v,43+44*Math.cos(tau*u)],white);
  s.cap(cuff,n,[d*254,914,43],edge,true);
  if(q==='ultra'||q==='retro'){
    for(let i=0;i<4;i++)s.oval(name,[d*(297+1.1*i),944+13*i,27-1.4*i],[3.4,5.4,5.4],0x535461,q==='ultra'?7:4,4);
  }
}
