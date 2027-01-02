// Rooftop portrait. Swept groups follow the skull in three dimensions.
// Each path tapers to a point at both ends, including the single loose curl.
import {CatmullRomCurve3,Vector3} from 'three';
import {budget,type Level,type Surface} from './mesh';
import {type Point,tau,step} from './sculpt';
type Wave=[number,number, ...Point[]];
const waves:Wave[]=[
  // Broad curves through the crown. Keep all roots inside the combed base.
  [12.3,10.2,[9,163,76],[12,185,89],[1,199,94],[-17,202,89],[-42,195,85],[-66,190,74],[-83,196,52],[-85,211,24]],
  [12.1,10.7,[31,185,62],[24,212,78],[9,224,69],[-10,224,65],[-39,211,63],[-64,211,49],[-73,216,28],[-71,225,10]],
  [12,9.8,[31,203,42],[24,221,49],[7,231,33],[-20,221,35],[-53,219,22],[-65,200,-26]],
  [13,10,[20,212,16],[2,232,14],[-16,231,5],[-35,224,-14],[-52,210,-29],[-65,186,-43]],
  [13,11,[18,215,-16],[-5,226,-18],[-31,211,-43],[-44,201,-58],[-58,178,-43]],
  [9.8,8.1,[1,161,78],[-11,179,95],[-34,182,93],[-54,171,81],[-77,169,60],[-94,183,42]],
  [10.1,7.6,[-21,176,77],[-45,165,82],[-65,145,67],[-81,142,52],[-92,150,27],[-94,159,11]],
  // The shorter side turns out above his ear before sweeping back.
  [12.2,9.4,[33,170,65],[49,185,76],[64,179,63],[79,163,48],[92,161,28],[98,172,4]],
  [11.6,10,[36,181,58],[45,206,69],[63,204,51],[78,187,26],[83,179,1],[81,182,-18],[69,185,-38]],
  [13.4,11.6,[24,199,37],[38,221,44],[58,214,27],[70,194,-12],[61,175,-47]],
  [8.8,7.9,[37,164,64],[55,165,71],[69,154,62],[80,146,44],[94,150,24],[96,160,7]],
  // The forelock lands outside the brow. Offset wisps follow its inside edge.
  [6.15,4.5,[-4,175,77],[-22,185,96],[-39,177,89],[-46,162,82],[-43,151,84],[-39,144,86],[-41,136,84],[-51,131,78],[-63,134,65]],
  // Secondary sweeps and fine breaks in the silhouette.
  [6.1,4.6,[3,178,78],[-17,199,98],[-37,202,95],[-57,187,85],[-77,183,62],[-91,192,32]],
  [5.8,5.1,[6,213,44],[20,226,39],[38,221,31],[48,206,19],[43,202,-9]],
  [8.2,7.1,[2,161,72],[14,174,94],[29,182,87],[45,173,80],[63,165,53]],
  [6.4,5.7,[-2,162,78],[-21,175,96],[-34,174,94],[-46,163,83],[-54,151,78],[-62,154,68]],
  [5.4,4.4,[41,178,60],[58,190,71],[75,184,58],[90,179,38],[95,190,18],[92,198,6]],
  [4.5,3.4,[-35,171,75],[-58,168,78],[-78,153,57],[-91,155,35],[-96,165,15]],
  [4.2,3.7,[-22,207,71],[-40,215,72],[-55,216,56],[-60,225,41],[-58,230,25]],
  [1.1,.88,[-27,176,87],[-45,174,86],[-49,161,85],[-43,145,86],[-46,136,81],[-61,132,68]],
  [3.2,2.7,[33,192,59],[46,212,64],[66,212,46],[73,200,22],[77,191,9]],
  [1.31,1.21,[58,148,46],[77,138,49],[88,137,31],[96,148,14]],
  [1.14,1.01,[-12,194,89],[-23,213,93],[-44,216,79],[-62,211,65],[-77,213,49]],
  [1.35,1.2,[-48,158,65],[-68,144,68],[-83,141,51],[-93,149,38]],
  [7.4,5.7,[2,174,82],[-12,194,94],[-35,191,93],[-53,181,86],[-71,174,55]],
  [7.2,5.9,[12,170,75],[20,183,89],[41,196,83],[56,194,70],[72,184,44]],
  [6.1,5.4,[-4,190,78],[21,210,85],[16,226,76],[-7,232,60],[-32,217,41]],
  [4.5,3.8,[-53,187,78],[-31,204,91],[-7,210,99],[12,201,93],[18,181,76]],
  [1.18,1.1,[-2,182,89],[-19,194,101],[-39,191,97],[-56,181,84],[-75,180,57]],
  [3.9,2.8,[-14,178,92],[-34,186,99],[-56,174,85],[-79,173,71],[-93,184,54]],
  [2.2,1.6,[50,163,57],[66,158,65],[82,149,54],[96,153,37],[98,163,23]],
  [2.7,2.1,[20,172,77],[40,182,86],[59,167,74],[76,157,58],[87,161,37]],
  [3.8,3.3,[-24,178,88],[-41,183,96],[-54,172,87],[-69,151,67],[-84,149,49]],
  [6.3,5.5,[-9,196,80],[14,212,81],[40,216,66],[57,207,51],[78,193,37]],
  [7.6,6.3,[6,160,76],[-6,179,94],[-19,184,99],[-40,183,88],[-55,174,57]],
  [1.74,1.33,[1,181,83],[18,194,91],[38,194,86],[52,183,79],[53,170,62]],
  [.81,.71,[-41,173,84],[-45,161,88],[-37,147,89],[-38,138,88],[-43,133,82],[-55,131,75]],
  // Finer independent tips breaking the upper silhouette.
  [4.6,4.3,[-7,213,69],[-34,215,80],[-54,207,74],[-69,210,47],[-69,219,28]],
  [1.18,.96,[-36,203,64],[-52,213,64],[-66,206,52],[-76,210,24],[-76,218,9]],
  [3.7,3.4,[23,193,69],[40,211,74],[63,203,56],[79,191,34],[85,198,11]],
  [1.25,.96,[12,217,53],[21,237,50],[32,241,46],[43,234,43],[42,215,41]],
  [3.3,2.9,[-36,184,74],[-54,185,84],[-74,174,71],[-93,176,50],[-98,184,32]],
  [3.2,2.6,[38,168,65],[52,159,77],[67,151,67],[81,143,52],[96,149,21]],
  // The heavier temple waves start inside the raised fringe and turn
  // back into the combed base, just above the ear.
  [11,6.1,[-58,163,51],[-76,152,45],[-87,148,30],[-91,151,9],[-90,161,-13],[-85,170,-29],[-68,182,-37]],
  [11.4,6,[52,164,57],[74,153,47],[86,148,28],[89,152,9],[87,163,-5],[79,177,-23],[67,180,-39]],
  [12,7.1,[-50,186,64],[-72,174,58],[-88,163,37],[-92,163,15],[-90,172,-11],[-82,183,-29],[-63,194,-42]],
  [12,7.3,[52,182,58],[72,166,51],[86,161,30],[91,164,10],[88,174,-6],[76,188,-24],[62,189,-42]],
  [10,6.3,[-55,198,57],[-74,185,45],[-84,178,28],[-88,175,7],[-82,188,-12],[-64,199,-29]],
  [9.4,6,[49,195,54],[71,184,42],[84,177,25],[89,177,3],[81,187,-13],[65,195,-32]],
];
export function wavesOfHair(s:Surface,q:Level){
  // On the sides and at the nape cut the relief into the existing
  // scalp. Each comb lane follows the surface from crown to taper, with
  // no separate tips piercing the skull at a grazing angle.
  const scalp=s.ranges.find(r=>r.part==='skin')!;
  for(let j=scalp.start;j<scalp.end;j++){
    const a=tau*(s.uv[2*j]-.5),b=Math.abs(a),y=226*s.uv[2*j+1];
    const side=step(1.02,1.59,b),nape=step(1.65,2.53,b);
    const weight=side*step(113-32*nape,147-28*nape,y)*step(219,191,y);
    if(!weight)continue;
    const lane=16*b+.044*y+1.18*Math.sin(2.5*b-.031*y)+.62*Math.sin(5*a);
    const ripple=Math.cos(lane)+.48*Math.cos(1.5*lane+.39*Math.sin(.048*y));
    const crest=y+14*Math.cos((b-1.45)*3)-2*Math.sin(a*7);
    const turn=step(1.1,1.38,b)*step(2.54,1.81,b)*step(115,143,y)*step(210,182,y);
    const ridge=Math.cos(.221*crest)+.39*Math.sin(.43*crest+.72);
    const d=.001*(weight*(1.2+1.24*ripple)+turn*(2.5+1.8*ridge));
    s.p[3*j]+=Math.sin(a)*d;
    s.p[3*j+2]+=Math.cos(a)*d;
  }
  const fringeCount=12,templesStart=waves.length-6;
  const count=budget(q,waves.length,fringeCount+4,fringeCount+4,3);
  for(let i=0;i<count;i++){
    const index=q==='far'?[0,7,11][i]:q!=='ultra'&&i>=fringeCount?templesStart+i-fringeCount:i;
    const [w,h,...ctrl]=waves[index];
    if(q==='far'&&i===0)ctrl.splice(0,ctrl.length,[25,194,66],[8,214,72],[-34,210,67],[-64,193,40],[-77,181,15]);
    const curve=new CatmullRomCurve3(ctrl.map(p=>new Vector3(...p)));
    // Spend the longitudinal samples on the front silhouette. Keep the
    // secondary flyaways light and tuck their roots under the wider waves.
    const temple=index>=templesStart;
    const n=budget(q,i<12?7:temple||i<14?6:4,5,5,4);
    const m=budget(q,i===11?26:i<5?19:i<12?18:temple?16:i<14?12:i===40||i===38?14:i>=35?9:i>=24?10:11,i===11?19:10,i===11?16:9,7);
    const path=curve.getSpacedPoints(m);
    const axis=curve.computeFrenetFrames(m,false);
    // Keep the inside edge of a tight curl within its radius of curvature.
    const br=path.map((v,k)=>{
      if(k===0||k===m)return 0;
      const a=path[k+1].clone().sub(v),b=v.clone().sub(path[k-1]);
      const bend=a.angleTo(b);
      return .81*Math.min(a.length(),b.length())/Math.max(.02,2*Math.sin(.5*bend));
    });
    const col=[0xfff8f1,0xe7e4e4,0xfff8f0,0xfaf5ed,0xddd8df,0xfbf4ef][i%6];
    // Each strip samples the separate strand island along its own tangent.
    // Use one continuous run of the texture and bury the seam in the flow.
    const lane=.034+.008*(i%5);
    const uv=(u:number,t:number):[number,number]=>[
      (lane+(.016+.099*step(1,13,w))*u+.0031*Math.sin(t*5+u*tau*2+i)+.007*Math.sin(6*t+i))*.5,
      .447+.28*t+.012*Math.sin(3.74*i+.48*t)
    ];
    s.patch('wave',n,m,(u,t)=>{
      const k=Math.round(t*m);
      const f=Math.pow(Math.max(0,Math.sin(Math.PI*t)),i===11?.96:.68)*(1.24-.56*t);
      const spread=q==='far'?.88:i>=11?1:1.28;
      const r=(k===0||k===m)?0:f*(1+.096*Math.sin(3*tau*u+4*t+i));
      const center=path[k].clone();
      if(temple||i<11){
        center.x*=.985;center.y=175+.99*(center.y-175);center.z*=.983;
        // Pull the roots into the scalp. Keep a fine lift at the ends
        // where the crown turns out above the temples.
        const tuck=(temple?1:.48)*Math.exp(-((1-t)**2)*25)+Math.exp(-(t*t)*43);
        center.x*=1-.076*tuck;
        if(temple)center.x*=1-(index%2?.027*step(.53,.88,t):.052*step(.41,.74,t));
        center.z*=1-.087*tuck;
      }
      return center.addScaledVector(axis.normals[k],Math.min(br[k],r*w*spread)*Math.cos(u*tau))
        .addScaledVector(axis.binormals[k],Math.min(br[k],r*h*Math.sqrt(spread))*Math.sin(u*tau)).toArray() as Point;
    },temple?0x86848d:col,false,true,uv);
  }
}
