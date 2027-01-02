// Rooftop portrait. Swept groups follow the skull in three dimensions.
// Each path tapers to a point at both ends, including the single loose curl.
import {CatmullRomCurve3,Vector3} from 'three';
import {budget,type Level,type Surface} from './mesh';
import {type Point,tau,step} from './sculpt';
type Wave=[number,number, ...Point[]];
const waves:Wave[]=[
  // Broad curves through the crown. Keep all roots inside the combed base.
  [12.2,9.9,[9,163,76],[11,185,89],[-1,200,96],[-17,203,92],[-39,195,86],[-66,188,74],[-81,195,54],[-81,206,30],[-77,212,19]],
  [11.72,9.3,[31,185,62],[24,206,73],[10,221,74],[-11,226,68],[-39,213,67],[-64,208,51],[-74,212,29],[-70,221,14]],
  [11.78,9.62,[31,203,42],[22,221,53],[4,230,42],[-19,225,37],[-49,214,21],[-60,205,-11],[-67,186,-34]],
  [11.7,9.4,[20,208,21],[0,229,24],[-19,231,14],[-40,220,7],[-53,209,-18],[-58,184,-43]],
  [11,9.7,[18,215,-16],[-5,227,-12],[-31,218,-33],[-48,202,-54],[-60,179,-58]],
  [9.86,8.01,[1,161,78],[-11,179,95],[-34,182,93],[-57,168,80],[-77,166,60],[-88,177,42],[-84,185,28]],
  [10.3,7.8,[-21,176,77],[-45,165,82],[-65,145,67],[-81,142,52],[-91,149,32],[-92,160,15],[-84,176,-3]],
  // The shorter side turns out above his ear before sweeping back.
  [12.2,9.4,[33,170,65],[49,188,76],[64,180,63],[79,164,48],[91,162,28],[95,169,11],[92,180,-3]],
  [10.9,8.93,[36,181,58],[45,205,65],[62,202,48],[76,189,31],[80,181,12],[73,186,-11],[55,193,-40]],
  [11.4,9.42,[24,199,37],[39,220,49],[55,215,24],[62,205,-7],[58,185,-38]],
  [8.8,7.9,[37,164,64],[55,165,71],[69,154,62],[80,146,44],[93,150,24],[94,159,10],[87,170,1]],
  // The forelock lands outside the brow. Offset wisps follow its inside edge.
  [5.43,4.13,[-4,175,77],[-21,185,96],[-39,177,89],[-45,162,82],[-43,153,83],[-40,144,86],[-43,136,85],[-52,132,79],[-61,135,68]],
  // Secondary sweeps and fine breaks in the silhouette.
  [5.3,4.1,[3,178,78],[-18,201,99],[-37,202,95],[-57,186,85],[-77,183,60],[-85,194,36]],
  [4.46,3.52,[6,209,41],[21,224,39],[37,221,30],[43,210,11],[42,203,-12]],
  [8.2,7.1,[2,161,72],[14,174,94],[29,182,87],[45,173,80],[63,165,53]],
  [8.96,7.67,[-2,162,78],[-21,175,96],[-34,174,94],[-47,164,84],[-55,158,79],[-65,155,73],[-71,156,62],[-77,162,54]],
  [4.76,4.15,[41,178,60],[58,190,71],[74,184,59],[88,179,40],[91,187,23],[85,193,9]],
  [3.2,2.4,[-35,171,75],[-58,168,78],[-78,149,59],[-91,150,44],[-94,159,32],[-82,170,12]],
  [4.2,3.7,[-22,207,71],[-40,215,72],[-55,216,56],[-60,225,41],[-58,230,25]],
  [1.1,.88,[-27,176,87],[-44,174,86],[-48,161,85],[-42,146,87],[-45,137,81],[-60,132,68]],
  [3.2,2.7,[33,192,59],[46,214,65],[66,214,46],[75,201,22],[72,190,-11]],
  [1.26,1.21,[58,148,46],[77,138,49],[88,138,31],[94,147,19],[87,157,9]],
  [1.04,.96,[-12,194,89],[-23,213,93],[-44,216,79],[-62,211,65],[-77,213,49]],
  [1.35,1.2,[-48,158,65],[-68,144,68],[-83,141,51],[-93,149,38]],
  [7.4,5.7,[2,174,82],[-12,194,94],[-35,191,93],[-53,181,86],[-71,174,55]],
  [7.2,5.9,[12,170,75],[20,183,89],[41,196,83],[56,194,70],[72,184,44]],
  [4.57,3.58,[-4,190,78],[15,208,78],[13,220,66],[-4,227,54],[-31,221,39],[-46,206,24]],
  [4.6,3.9,[-53,187,78],[-31,204,91],[-7,210,98],[12,201,93],[18,181,76]],
  [1.18,1.1,[-2,182,89],[-19,194,101],[-39,191,97],[-56,181,84],[-75,180,57]],
  [3.84,2.77,[-14,178,92],[-34,187,99],[-56,173,85],[-78,174,71],[-91,187,54]],
  [2.2,1.6,[50,163,57],[66,158,65],[82,149,54],[94,152,37],[96,161,20]],
  [2.7,2.1,[20,172,77],[40,182,86],[59,167,74],[76,157,58],[87,161,37]],
  [3.8,3.3,[-24,178,88],[-41,183,96],[-54,172,87],[-69,151,67],[-84,149,49]],
  [6.3,5.5,[-9,196,80],[14,212,81],[40,216,66],[57,207,51],[78,193,37]],
  [7.39,5.92,[6,160,76],[-6,178,93],[-19,183,98],[-40,183,88],[-55,174,57]],
  [1.74,1.33,[1,181,83],[18,194,91],[38,194,86],[52,183,79],[53,170,62]],
  [.81,.71,[-41,173,84],[-44,161,88],[-39,148,89],[-40,140,88],[-45,134,82],[-54,132,76]],
  // Finer independent tips breaking the upper silhouette.
  [4.6,4.3,[-7,213,69],[-34,215,80],[-54,207,74],[-69,208,47],[-72,214,30],[-65,221,19]],
  [1.18,.96,[-36,203,64],[-52,213,64],[-66,206,52],[-75,207,34],[-76,219,19]],
  [3.33,2.86,[23,193,69],[40,211,74],[63,203,56],[77,190,34],[81,191,16],[72,198,6]],
  [.91,.68,[12,217,53],[14,231,52],[23,239,48],[36,237,41],[40,221,35]],
  [3.3,2.9,[-36,184,74],[-54,185,84],[-74,174,71],[-92,176,50],[-95,184,32],[-85,190,13]],
  [3.2,2.6,[38,168,65],[52,159,77],[67,151,67],[81,143,52],[94,147,27],[94,157,11]],
  // The heavier temple waves start inside the raised fringe and turn
  // back into the combed base, just above the ear.
  [9.4,5.4,[-58,163,51],[-76,152,45],[-87,148,30],[-90,151,9],[-87,159,-10],[-78,167,-31],[-62,176,-45]],
  [10.24,5.33,[52,164,57],[74,153,47],[86,148,28],[89,152,9],[85,161,-7],[74,172,-26],[62,177,-43]],
  [11.37,6.46,[-50,186,64],[-72,174,58],[-87,162,39],[-91,159,17],[-87,167,-8],[-80,178,-26],[-63,188,-42]],
  [10.5,6.4,[52,182,58],[72,166,51],[86,161,30],[89,164,10],[83,174,-6],[75,184,-24],[61,189,-42]],
  [9.33,5.94,[-55,198,57],[-74,185,45],[-84,178,28],[-87,175,7],[-82,188,-12],[-64,199,-29]],
  [9.1,5.7,[49,195,54],[71,184,42],[84,177,25],[88,177,3],[79,187,-13],[65,195,-32]],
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
    // Let the swept relief carry around the parietal ridge. Flatten
    // the grooves towards the crown and blend them into the rear taper.
    const crown=nape*step(150,202,y)*step(221,208,y);
    // Shorter comb channels around the occiput. Tall grooves split a
    // single grazing reflection into disconnected vertical bars.
    const d=.001*(weight*(1.42+(1.33-1.10*nape)*ripple)+turn*(2.41+1.42*ridge)+crown*2.56);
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
    const m=budget(q,i===11?28:i<12?19:temple?16:i===40||i===38||i===36?15:i>=24?11:12,i===11?19:10,i===11?16:9,7);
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
    // Let the reflection die away where each temple sweep sinks
    // into the matte underlayer instead of drawing a hard shiny edge.
    const tones=path.map(p=>{
      const tail=step(72,12,p.z)*step(37,74,Math.abs(p.x));
      const k=(temple?.84:1)*(1-.45*tail);
      const tint=temple?0xc4c1ca:col;
      return (Math.round((tint>>16)*k)<<16)+(Math.round((tint>>8&255)*k)<<8)+Math.round((tint&255)*k);
    });
    s.patch('wave',n,m,(u,t)=>{
      const k=Math.round(t*m);
      const f=Math.pow(Math.max(0,Math.sin(Math.PI*t)),i===11?1.06:.765)*(1.24-.56*t);
      const spread=q==='far'?.88:i>=11?1:1.23;
      const r=(k===0||k===m)?0:f*(1+.071*Math.sin(3*tau*u+4*t+i));
      const center=path[k].clone();
      if(temple||i<11){
        center.x*=.985;center.y=175+.99*(center.y-175);center.z*=.983;
        // Pull the roots into the scalp. Keep a fine lift at the ends
        // where the crown turns out above the temples.
        const tuck=(temple?1:.48)*Math.exp(-((1-t)**2)*25)+Math.exp(-(t*t)*43);
        center.x*=1-.076*tuck;
        if(temple)center.x*=1-.041*step(.46,.78,t);
        center.z*=1-.087*tuck;
      }
      // Curve the ends into the scalp at a grazing angle. Preserve
      // the two off-axis flicks that break the front silhouette.
      const fold=step(68,8,center.z)*step(47,80,Math.abs(center.x));
      center.x*=1-(temple?.014:.029)*fold;
      return center.addScaledVector(axis.normals[k],Math.min(br[k],r*w*spread)*Math.cos(u*tau))
        .addScaledVector(axis.binormals[k],Math.min(br[k],r*h*Math.sqrt(spread))*Math.sin(u*tau)).toArray() as Point;
    },(_,t)=>tones[Math.round(t*m)],false,true,uv);
  }
}
