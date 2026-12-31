import {Surface,budget,type Level} from './mesh';
import {g,step,spline,tau,type Point} from './sculpt';

const wool=0x262730, seam=0x13141c, black=0x17181e, satin=0x35353e;
const white=0xeeeef2, edge=0xd7dae6;
const mix=(t:number[][],h:number,k:number)=>spline(t,h,k);
const coat=[
  [901,199,139,141],[904,200,140,141],[945,200,139,142],[990,197,135,141],
  [1050,186,126,129],[1110,178,119,113],[1160,167,116,108],[1190,166,116,106],
  [1250,173,124,108],[1320,188,139,120],[1390,207,149,127],[1440,213,147,127],
  [1490,222,128,118],[1513,222,113,111],[1536,213,105,105],[1550,181,92,102],
  [1567,138,78,94],[1583,78,62,79]
];
function tailor(x:number,y:number) {
  return 6*g(Math.abs(x)-105,75)*g(y-1406,67)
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
const front=(x:number,y:number)=>mix(coat,y,2)*section(x/mix(coat,y,1),y)+tailor(x,y);
function panel(s:Surface,part:string,q:Level,left:number[][],right:number[][],tint:number,depth:number,bulge=0){
  const n=budget(q,8,5,3,1),m=budget(q,12,7,5,3);
  const pos=(u:number,v:number):Point=>{
    const x=mix(left,v,1)*(1-u)+mix(right,v,1)*u;
    const h=mix(left,v,2)*(1-u)+mix(right,v,2)*u;
    return [x,h,front(x,h)+depth*(.18+.82*step(0,.34,v))+bulge*Math.sin(Math.PI*u)*step(0,.23,v)];
  };
  s.patch(part,n,m,pos,tint,false,false);
  if(q==='ultra'&&bulge>1)for(const u of [0,1]){
    const p:Point[]=[];
    for(let i=0;i<=m;i++)p.push(pos(u,i/m));
    s.cord(part,p,1.4,1.5,tint===satin?0x484950:edge,4);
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

export function jacket(s:Surface,q:Level) {
  const n=budget(q,40,26,20,10);
  const heights=[901,904,918,946,978,1012,1054,1082,1096,1110,1124,1138,1156,1171,1186,1196,1214,1240,1290,1330,1370,1400,1420,1440,1480,1510,1531,1545,1557,1571,1583];
  const ys=heights.filter((_,i)=>i===heights.length-1||i%budget(q,1,2,2,6)===0);
  const start=s.patch('jacket',n,ys.length-1,(u,v)=>{
    const y=ys[Math.round(v*(ys.length-1))],t=(u-.5)*tau,cs=Math.cos(t),x=mix(coat,y,1)*Math.sin(t);
    const z=Math.sign(cs)*section(Math.sin(t),y)*mix(coat,y,cs>0?2:3)+(cs>0?tailor(x,y)*step(0,.48,cs):3.2*g(x,6)+3.6*step(1230,960,y)*Math.cos(x*.046));
    return [x,y+5*g(x+41,16)*step(960,900,y),z];
  },wool);
  s.cap(start,n,[0,905,0],seam,true);
  s.cap(start+(ys.length-1)*(n+1),n,[0,1585,0],black);
  // The collar is open down to the sternum. The shirt and exposed skin
  // follow the chest profile instead of lying on a plane.
  panel(s,'shirt',q,[[0,-12,1295],[.54,-81,1430],[1,-82,1572]],[[0,-10,1295],[.54,72,1430],[1,82,1572]],white,4);
  panel(s,'sternum',q,[[0,0,1445],[.46,-29,1514],[1,-54,1584]],[[0,1,1445],[.46,30,1514],[1,54,1584]],0xd59170,7,1.5);
  // Quadrilateral roll line on each of the overlapping peak lapels.
  for(const d of [-1,1]){
    const mirror=(arr:number[][])=>arr.map(([v,x,y])=>[v,x*d,y]);
    const cloth=(a:number[][],b:number[][],c:number,depth:number,bend:number)=>{
      panel(s,c===satin?'lapel':'collar',q,mirror(d<0?b:a),mirror(d<0?a:b),c,depth,bend);
    };
    cloth([[0,58,1463],[.53,24,1532],[1,51,1592]],[[0,61,1466],[.53,91,1538],[1,78,1584]],white,11,6);
    const hem=d<0?9:-46,low=d<0?1288:1204;
    cloth([[0,hem,low],[.48,46,1384],[.82,77,1501],[1,64,1581]],
      [[0,hem+5,low+3],[.45,96,1366],[.8,171,1500],[.85,127,1491],[1,100,1571]],satin,d<0?7:10,6);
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
      const k=s.point(pocket(x-14,1403),white);
      s.point(pocket(x+12,1408),edge);s.point(pocket(x+6,y),white);s.i.push(k,k+1,k+2);
    }
    s.cord('welt',[pocket(98,1401),pocket(129,1405),pocket(167,1411)],3,3.8,satin,6);
    const hem:Point[]=[];
    for(let j=0;j<=8;j++){const y=907+34*j;hem.push([-47,y,front(-47,y)+1.7])}
    s.cord('vent',hem,1.8,1.8,black,4);
    s.cord('vent',[[0,910,-141],[0,996,-141],[0,1090,-119]],2,2,black,4);
  }
  for(const h of [1028,1123,1218])for(const d of [-1,1])button(s,q,d*(h===1218?58:54),h,9);
  const neck=[[1500,85,75,0],[1540,86,83,-5],[1573,78,80,-8],[1600,66,70,-8],[1628,58,64,-6],[1660,55,55,3],[1690,51,50,11],[1720,45,42,20]];
  // Turned back collar wraps behind the neck and tucks beneath the peaks.
  s.patch('collar',budget(q,30,18,12,8),3,(u,v)=>{
    const a=.47+(tau-.94)*u;
    return [(88-9*v)*Math.sin(a),1551+53*v-13*Math.cos(a),-5+(91-5*v)*Math.cos(a)];
  },(_,v)=>v<.6?0x262730:white,false,false);
  s.patch('neck',budget(q,32,20,16,8),budget(q,12,7,6,3),(u,v)=>{
    const a=tau*(u-.5),y=1500+220*v,x=mix(neck,y,1)*Math.sin(a);
    const relief=(4.3*g(Math.abs(x)-15-.31*(y-1540),7.1)+4.8*g(x,12)*g(y-1604,14))*step(0,.7,Math.cos(a));
    return [x,y,mix(neck,y,3)+mix(neck,y,2)*Math.cos(a)+relief];
  },(_,v)=>v<.35?0xd49170:v<.7?0xd09374:0xb8785b);
}
const sleeve=[
  [929,254,43,43,49],[933,254,42,44,50],[948,254,39,45,51],
  [990,255,31,48,55],[1060,256,15,54,60],[1130,256,-5,56,65],
  [1170,255,-14,56,64],[1190,255,-16,55,63],[1205,254,-17,58,67],
  [1234,253,-16,60,68],[1305,251,-11,65,73],[1383,243,-6,70,80],
  [1434,231,-6,70,84],[1470,223,-8,70,86],[1501,213,-9,68,83],
  [1526,201,-8,58,69],[1543,182,-7,47,51],[1552,160,-8,24,21]];
export function sleeves(s:Surface,q:Level,d:number){
  const n=budget(q,20,12,10,6), name=d>0?'sleeveL':'sleeveR';
  const ys=[929,933,962,1006,1063,1102,1130,1150,1164,1176,1188,1204,1216,1237,1270,1312,1362,1404,1440,1472,1499,1519,1536,1546,1552]
    .filter((_,i)=>i===24||i%budget(q,1,2,2,5)===0);
  const k=s.patch(name,n,ys.length-1,(u,v)=>{
    const a=tau*u,y=ys[Math.round(v*(ys.length-1))];
    const fold=(4.3*Math.cos((y-1158)*.15+d*2*Math.sin(a))*g(y-1179,50)+2.9*g(y-1390,38)*Math.sin((y-1370)*.074+2*a))*step(-1,.5,Math.cos(a));
    return [d*mix(sleeve,y,1)+(mix(sleeve,y,3)+fold)*Math.sin(a),y,mix(sleeve,y,2)+(mix(sleeve,y,4)+fold)*Math.cos(a)];
  },wool);
  s.cap(k,n,[254*d,930,43],seam,true);s.cap(k+(ys.length-1)*(n+1),n,[d*155,1553,-8],wool);
  const cuff=s.patch('cuff'+name.slice(-1),n,2,(u,v)=>[d*254+39*Math.sin(tau*u),914+19*v,43+44*Math.cos(tau*u)],white);
  s.cap(cuff,n,[d*254,914,43],edge,true);
  if(q==='ultra'||q==='retro'){
    for(let i=0;i<4;i++)s.oval(name,[d*(297+1.1*i),944+13*i,27-1.4*i],[3.4,5.4,5.4],0x535461,q==='ultra'?7:4,4);
  }
}
