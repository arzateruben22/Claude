// Rooftop portrait. Swept groups follow the skull in three dimensions.
// Each path tapers to a point at both ends, including the single loose curl.
import {CatmullRomCurve3,Vector3} from 'three';
import {budget,type Level,type Surface} from './mesh';
import {type Point,tau} from './sculpt';
type Wave=[number,number, ...Point[]];
const waves:Wave[]=[
  // The comb moves across to his right. Offset the ridges behind one another
  // so that the raised edges cast a soft shadow across the next lock.
  [14,12,[23,173,69],[18,198,83],[2,219,75],[-27,208,81],[-56,192,68],[-80,192,37],[-82,196,21]],
  [15,13,[36,184,58],[29,211,70],[8,227,60],[-22,222,61],[-50,210,55],[-72,207,25],[-72,222,9]],
  [14,12,[31,205,40],[21,221,49],[-1,232,33],[-40,222,32],[-66,214,11],[-65,212,-25]],
  [15,10,[22,214,15],[6,232,15],[-11,232,5],[-30,228,-14],[-58,212,-29],[-67,198,-47]],
  [13,11,[18,215,-16],[-5,227,-18],[-34,217,-46],[-57,202,-59],[-70,179,-47]],
  [13,10,[10,178,77],[-6,189,91],[-32,188,84],[-51,176,76],[-77,170,51],[-87,180,32]],
  [11,9,[-19,174,77],[-42,186,79],[-58,163,72],[-77,151,53],[-83,157,23]],
  // Shorter comb behind the left part.
  [13,12,[36,174,60],[42,197,68],[61,188,54],[74,170,27],[83,168,3],[79,171,-18]],
  [13,12,[29,188,52],[44,205,59],[61,203,36],[74,184,9],[75,177,-21],[69,179,-45]],
  [13,12,[16,211,21],[33,217,31],[59,201,4],[69,186,-32],[64,172,-64]],
  [10,9,[42,172,63],[51,182,66],[67,159,51],[79,148,24],[78,143,-11]],
  // Long lock draped over the right temple, curling outward above the brow.
  [7.1,5.5,[3,183,83],[-17,198,90],[-35,183,90],[-40,166,88],[-35,147,89],[-35.6,137,91],[-41.5,131.5,89],[-48,130.6,85],[-52,132.7,79]],
  [8,7,[-61,166,51],[-75,141,45],[-80,123,20],[-79,138,0]],
  [9,7,[55,163,56],[72,141,40],[77,125,20],[78,134,-8]],
  [8,8,[-60,184,32],[-75,178,25],[-84,164,-11],[-78,155,-45],[-76,169,-53]],
  [9,8,[60,180,26],[73,172,-3],[79,153,-30],[74,138,-54],[65,143,-76]],
  [8,8,[-56,153,-56],[-71,141,-49],[-74,115,-41],[-68,87,-42],[-52,75,-54]],
  [9,7,[57,151,-55],[72,132,-50],[71,105,-48],[68,86,-47],[52,77,-54]],
  [5,4,[5,182,78],[-16,201,93],[-46,209,77],[-65,183,65],[-85,181,37],[-93,195,16]],
  [3.8,3.6,[6,218,47],[18,226,32],[33,224,31],[46,216,18],[43,210,-9]],
];
export function wavesOfHair(s:Surface,q:Level){
  const count=budget(q,waves.length,17,16,3);
  const n=budget(q,7,5,5,4);
  for(let i=0;i<count;i++){
    const [w,h,...ctrl]=waves[q==='far'?[0,7,11][i]:i];
    if(q==='far'&&i===0)ctrl.splice(0,ctrl.length,[25,194,66],[8,214,72],[-34,210,67],[-64,193,40],[-77,181,15]);
    const curve=new CatmullRomCurve3(ctrl.map(p=>new Vector3(...p)));
    // Preserve curvature at the eyebrow. Leave the less visible rear
    // locks at the original resolution on all four bodies.
    const m=budget(q,12,10,9,7)+(i===11?budget(q,13,9,7,4):0);
    const path=curve.getSpacedPoints(m);
    const axis=curve.computeFrenetFrames(m,false);
    // Keep the inside edge of a tight curl within its radius of curvature.
    const br=path.map((v,k)=>{
      if(k===0||k===m)return 0;
      const a=path[k+1].clone().sub(v),b=v.clone().sub(path[k-1]);
      const bend=a.angleTo(b);
      return (i===7||i===10?.5:.74)*Math.min(a.length(),b.length())/Math.max(.02,2*Math.sin(.5*bend));
    });
    const col=[0xfff8f1,0xf1eeeb,0xfff8f0,0xfaf5ed,0xeadfe1,0xfbf4ef][i%6];
    // Run the grain along the lock using the nape's baked hair. The UV
    // drift follows the same local direction field as the tiny dark hairs.
    const uv=(u:number,t:number):[number,number]=>[
      .057+.032*(i%4)+.091*u+.016*t+.0018*Math.sin(t*5+u*tau*2),
      .488+.23*t+.012*(i%3)
    ];
    s.patch('wave',n,m,(u,t)=>{
      const k=Math.round(t*m);
      const f=Math.pow(Math.max(0,Math.sin(Math.PI*t)),.56)*(1.1-.36*t);
      const spread=q==='far'?.85:i===11||i>17?1:1.35;
      const r=(k===0||k===m)?0:f*(1+.065*Math.sin(3*tau*u+4*t+i));
      const center=path[k].clone();
      if(i!==11&&i<18){
        center.x*=.935;center.y=175+.96*(center.y-175);center.z*=.953;
        // Pull the roots into the scalp. Taper the ends into the hair
        // instead of leaving a bright point above each temple.
        const tuck=Math.exp(-((1-t)**2)*45)+Math.exp(-(t*t)*55);
        center.x*=1-.076*tuck;
        center.z*=1-.087*tuck;
      }
      return center.addScaledVector(axis.normals[k],Math.min(br[k],r*w*spread)*Math.cos(u*tau))
        .addScaledVector(axis.binormals[k],Math.min(br[k],r*h*Math.sqrt(spread))*Math.sin(u*tau)).toArray() as Point;
    },col,false,true,uv);
  }
}
