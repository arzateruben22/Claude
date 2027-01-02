// Rooftop portrait. Swept groups follow the skull in three dimensions.
// Each path tapers to a point at both ends, including the single loose curl.
import {CatmullRomCurve3,Vector3} from 'three';
import {budget,type Level,type Surface} from './mesh';
import {type Point,tau,step} from './sculpt';
type Wave=[number,number, ...Point[]];
const waves:Wave[]=[
  // Broad curves through the crown. Keep all roots inside the combed base.
  [12.2,9.9,[9,161,72],[7,187,91],[-8,203,98],[-24,202,96],[-44,190,90],[-62,186,80],[-82,190,63],[-86,203,48],[-80,215,37]],
  [11.72,9.3,[30,184,64],[21,210,79],[6,222,74],[-13,225,69],[-39,214,69],[-64,207,53],[-71,216,42],[-66,221,26]],
  [11.78,9.62,[29,209,56],[20,225,62],[2,232,51],[-20,230,48],[-41,218,43],[-56,209,26],[-63,201,-8],[-67,181,-34]],
  [11.7,9.4,[22,208,49],[6,228,46],[-10,233,31],[-30,227,21],[-47,214,14],[-59,195,-9],[-58,180,-43]],
  [11,9.7,[18,215,-16],[-5,225,-12],[-31,218,-33],[-48,202,-54],[-60,179,-58]],
  [10.6,8.3,[12,165,72],[-7,181,95],[-28,187,101],[-55,168,85],[-77,168,63],[-87,177,44],[-86,188,27],[-72,196,2]],
  [10.8,8.4,[-18,176,78],[-44,164,86],[-64,147,75],[-81,141,57],[-95,150,33],[-90,166,13],[-72,178,-8]],
  // The shorter side turns out above his ear before sweeping back.
  [12.4,9.4,[22,165,66],[42,189,80],[60,184,69],[78,169,52],[89,167,35],[91,182,18],[79,189,-6]],
  [10.9,8.93,[36,181,58],[45,205,65],[61,203,48],[75,190,31],[80,181,12],[73,186,-11],[55,193,-40]],
  [11.4,9.42,[23,200,44],[40,219,53],[57,214,32],[63,199,2],[58,184,-25]],
  [8.8,7.9,[35,166,61],[54,170,73],[68,156,64],[83,148,47],[95,155,30],[95,169,16],[91,173,11]],
  // The forelock lands outside the brow. Offset wisps follow its inside edge.
  [4.64,3.44,[4,174,78],[-20,185,97],[-38,178,92],[-45,164,86],[-43,155,88],[-41,145,90],[-46,134,86],[-54,132,80],[-63,136,68]],
  // Secondary sweeps and fine breaks in the silhouette.
  [5.3,4.1,[3,178,78],[-17,203,100],[-38,202,95],[-57,186,85],[-77,183,60],[-82,198,36]],
  [4.46,3.52,[6,209,41],[21,223,39],[37,219,30],[43,210,11],[42,203,-12]],
  [8.2,7.1,[1,155,70],[14,176,89],[31,182,87],[46,177,79],[63,165,53]],
  [8.96,7.67,[1,166,72],[-21,175,93],[-34,174,94],[-47,164,84],[-55,158,79],[-65,155,73],[-71,156,62],[-77,162,54]],
  [4.76,4.15,[41,178,60],[58,190,71],[74,184,59],[88,179,40],[91,187,23],[79,190,5]],
  [3.2,2.4,[-35,171,75],[-58,168,78],[-78,149,59],[-91,150,44],[-94,159,32],[-82,170,12]],
  [4.2,3.7,[-22,207,71],[-40,215,72],[-55,216,56],[-59,221,41],[-53,223,25]],
  [1.1,.88,[-27,176,87],[-44,174,86],[-48,161,85],[-42,146,87],[-45,137,81],[-60,132,68]],
  [3.2,2.7,[33,192,59],[46,214,65],[66,214,46],[75,201,22],[72,190,-11]],
  [1.26,1.21,[58,148,46],[77,138,49],[88,138,31],[94,147,19],[87,157,9]],
  [1.04,.96,[-12,194,89],[-23,213,93],[-44,216,79],[-62,211,65],[-77,213,49]],
  [1.35,1.2,[-48,158,65],[-67,142,69],[-84,137,51],[-98,147,39]],
  [7.4,5.7,[2,174,82],[-12,194,94],[-35,191,93],[-53,181,86],[-71,174,55]],
  [7.2,5.9,[12,170,75],[20,183,89],[41,196,83],[56,194,70],[72,184,44]],
  [4.57,3.58,[-3,190,78],[17,208,83],[12,222,73],[-5,230,55],[-31,221,40],[-46,206,24]],
  [4.6,3.9,[-58,186,74],[-31,203,93],[-7,211,98],[15,201,93],[21,181,75]],
  [1.18,1.1,[-2,182,89],[-19,194,101],[-39,191,97],[-56,181,84],[-75,180,57]],
  [3.84,2.77,[-14,178,92],[-34,187,99],[-56,171,85],[-78,171,71],[-89,189,57]],
  [2.2,1.6,[50,163,57],[66,158,65],[82,149,54],[94,152,37],[96,161,20]],
  [2.7,2.1,[14,170,73],[40,182,82],[59,167,74],[76,157,58],[85,161,34]],
  [3.8,3.3,[-24,178,88],[-41,183,96],[-54,172,87],[-69,151,67],[-84,149,49]],
  [6.3,5.5,[-9,196,80],[14,212,81],[40,216,66],[57,207,51],[78,193,37]],
  [7.85,6.33,[13,162,76],[-4,178,94],[-21,182,98],[-42,178,92],[-59,172,62]],
  [1.74,1.33,[1,181,83],[18,194,91],[38,194,86],[52,183,79],[53,170,62]],
  [.81,.71,[-40,177,84],[-46,162,91],[-41,149,93],[-43,138,90],[-50,132,86],[-57,132,80]],
  // Finer independent tips breaking the upper silhouette.
  [4.6,4.3,[-7,213,69],[-34,215,80],[-54,207,74],[-69,208,47],[-72,214,30],[-65,221,19]],
  [1.18,.96,[-36,203,64],[-52,213,64],[-66,206,52],[-74,210,34],[-73,217,23]],
  [3.33,2.86,[28,193,67],[43,215,72],[63,211,58],[76,198,34],[80,196,16],[70,198,6]],
  [1.18,.96,[4,211,50],[6,231,53],[16,241,53],[29,238,48],[34,227,41],[33,214,38]],
  [3.3,2.9,[-36,184,74],[-54,185,84],[-74,174,71],[-89,176,50],[-92,183,32],[-76,190,12]],
  [3.2,2.6,[38,168,61],[54,161,72],[68,153,65],[81,144,52],[92,148,31],[88,158,9]],
  // Fine overlapping locks follow the silhouette, with a few
  // deliberately broken ends like the loose hairs above his brow.
  [.76,.64,[7,166,73],[-4,176,97],[-24,179,99],[-39,167,91],[-42,155,90],[-39,145,91],[-42,136,89]],
  [1.13,.87,[14,164,76],[22,186,96],[14,204,92],[-6,209,100],[-26,206,94],[-44,194,89]],
  [.72,.6,[-17,188,94],[-41,182,95],[-54,170,84],[-74,151,70],[-94,152,55],[-92,165,39]],
  [1.26,1.12,[-9,182,91],[-34,185,98],[-55,183,90],[-80,188,72],[-88,198,59],[-84,206,47]],
  [.69,.54,[-57,160,75],[-65,143,72],[-82,136,54],[-98,143,39],[-99,158,31]],
  [.78,.51,[12,199,80],[9,218,83],[-5,230,73],[-26,223,68],[-54,215,61],[-65,221,54]],
  [1.02,.89,[36,181,73],[49,194,75],[66,181,68],[85,168,49],[94,174,30],[89,183,14]],
  [.64,.49,[52,162,68],[63,150,64],[78,142,53],[96,144,40],[101,155,32]],
  [1.14,.95,[15,161,78],[29,178,85],[48,182,81],[67,173,69],[81,156,53],[90,157,38]],
  [.79,.66,[-13,188,95],[-29,192,104],[-54,174,91],[-71,169,79],[-85,174,69],[-92,187,54]],
  [.54,.42,[5,215,55],[10,231,61],[23,237,57],[35,230,50],[33,214,45]],
  [.94,.62,[-46,169,74],[-60,164,80],[-80,156,62],[-94,165,44],[-94,180,31],[-83,189,23]],
  // The heavier temple waves start inside the raised fringe and turn
  // back into the combed base, just above the ear.
  [9.4,5.4,[-58,163,51],[-76,152,45],[-85,146,30],[-86,155,9],[-83,167,-10],[-78,167,-31],[-62,176,-45]],
  [10.24,5.33,[52,164,57],[74,153,47],[84,150,28],[85,156,9],[83,164,-7],[74,172,-26],[62,177,-43]],
  [11.37,6.46,[-50,186,64],[-72,174,58],[-87,162,39],[-88,166,17],[-85,174,-8],[-80,178,-26],[-63,188,-42]],
  [10.5,6.4,[52,182,58],[72,166,51],[86,161,30],[89,164,10],[83,174,-6],[75,184,-24],[61,189,-42]],
  [9.33,5.94,[-55,198,57],[-74,185,45],[-84,178,28],[-87,175,7],[-82,188,-12],[-64,199,-29]],
  [9.1,5.7,[49,195,54],[71,184,42],[83,179,25],[85,184,3],[79,187,-13],[65,195,-32]],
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
    const crown=nape*step(148,201,y)*step(221,208,y);
    // Shorter comb channels around the occiput. Tall grooves split a
    // single grazing reflection into disconnected vertical bars.
    const d=.001*(weight*(1.69+(.87-.71*nape)*ripple)+turn*(3.06+1.31*ridge)+crown*2.56);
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
    const fine=w<2.28;
    const n=budget(q,i<12?7:fine?3:temple?5:i<14?6:4,5,5,4);
    const under=i===2||i===3||i===4||i===8||i===9;
    const loop=i===40||i===53;
    const m=budget(q,i===11?28:under?14:i===0||i===5||i===6||i===7?23:i<12?20:temple?12:loop||i===38||i===36?15:i>=24?11:12,
      i===11?19:10,i===11?16:9,7);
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
      (lane+(.025+.096*step(1,13,w))*u+.0019*Math.sin(t*5+u*tau*2+i)+.004*Math.sin(5*t+i))*.5,
      .445+.289*t+.024*Math.sin(3.74*i+.48*t)
    ];
    // Let the reflection die away where each temple sweep sinks
    // into the matte underlayer instead of drawing a hard shiny edge.
    const tones=path.map((p,j)=>{
      const tail=step(72,12,p.z)*step(37,74,Math.abs(p.x));
      const undercoat=step(78,26,p.z)*step(189,214,p.y);
      // Match the darker roots at the part and let the highlight
      // develop progressively. This softens clipped ends seen head on.
      const reach=step(0,.24,j/m)*step(1,.75,j/m);
      const k=(.48+.52*reach)*(1-.26*undercoat)*(temple?.93:1)*(1-.43*tail)*(fine?1:.92+.06*Math.sin(i*13+1.4));
      const tint=temple?0xd7d6df:col;
      return (Math.round((tint>>16)*k)<<16)+(Math.round((tint>>8&255)*k)<<8)+Math.round((tint&255)*k);
    });
    s.patch('wave',n,m,(u,t)=>{
      const k=Math.round(t*m);
      const f=Math.pow(Math.max(0,Math.sin(Math.PI*t)),i===11?1.07:.821)*(1.28-.57*t);
      // Keep the widest point off centre so adjacent curls separate
      // gradually at the bend, without a slab across the brow.
      const fan=1+.074*Math.sin(9*t+i*3.81)*Math.sin(Math.PI*t);
      const spread=(q==='far'?.88:i>=11?1:1.18)*(fine?1:fan);
      const r=(k===0||k===m)?0:f*(1+(fine?.014:.056)*Math.sin(3*tau*u+4*t+i));
      const center=path[k].clone();
      if(temple||i<11){
        center.x*=.985;center.y=175+.99*(center.y-175);center.z*=.983;
        // Pull the roots into the scalp. Keep a fine lift at the ends
        // where the crown turns out above the temples.
        const tuck=(temple?1:.35)*Math.exp(-((1-t)**2)*25)+Math.exp(-(t*t)*43);
        center.x*=1-.076*tuck;
        if(temple){
          center.x*=1-.042*step(.41,.79,t);
          center.y-=3.42*Math.sin(Math.PI*t)*step(-29,31,center.z)*step(198,155,center.y);
        }
        center.z*=1-.087*tuck;
      }
      // Curve the ends into the scalp at a grazing angle. Preserve
      // the two off-axis flicks that break the front silhouette.
      const fold=step(68,11,center.z)*step(46,78,Math.abs(center.x));
      const sink=step(.61,1,t)*step(58,20,center.z);
      // Bury secondary tips in the swept mass above the ear. Leave the
      // separated crown curls exposed to the rim light.
      const blend=step(184,152,center.y)*step(56,18,center.z)*step(.61,.98,t);
      center.x*=1-(temple?.027:.032)*fold-(fine?.067:.124)*sink-.05*blend;
      center.y-=fold*step(.64,.96,t)*(temple?1.8:3.8);
      // Soften the cliff between the quiff and the combed crown.
      const crown=step(195,222,center.y)*step(84,22,center.z);
      if(!loop){
        const dip=i===2||i===3?1.21:3.53+1.25*Math.sin(1.47*i);
        center.y-=crown*dip;
      }
      if(i<11){
        const shoulder=step(44,78,Math.abs(center.x))*step(77,24,center.z);
        center.y+=shoulder*(3.1+2.5*Math.sin(i*2.67));
        center.x*=1-.021*shoulder;
      }
      // Vary the lift between roots growing out of the same division.
      // Tight tips pass below the next group before the tapered end.
      if(i<11||temple)center.z-=step(.73,1,t)*fold*6.8;
      // Rotate the outer third back along the growth over the temple.
      // At a side view the taper must merge before it crosses the ear.
      const sweep=step(58,19,center.z)*step(38,83,Math.abs(center.x))*step(204,171,center.y);
      const lift=step(.28,.79,t)*sweep;
      center.x*=1-(fine?.027:temple?.076:.094)*lift;
      center.y+=lift*(temple?4.5:6.7);
      center.z-=lift*(fine?4.1:8.6);
      // Avoid a stack of isolated wedges when viewed along the part.
      if(t<.4&&i!==11){
        const root=step(.4,.04,t)*step(217,170,center.y);
        center.z-=root*(fine?2.1:4.2);
      }
      return center.addScaledVector(axis.normals[k],Math.min(br[k],r*w*spread)*Math.cos(u*tau))
        .addScaledVector(axis.binormals[k],Math.min(br[k],r*h*Math.sqrt(spread))*Math.sin(u*tau)).toArray() as Point;
    },(_,t)=>tones[Math.round(t*m)],false,true,uv);
  }
}
