// Fit the player's existing Classic pieces to Chad's actual measurements.
// Nothing is written back to the catalog, wardrobe or shared cast look.
import {Color} from 'three';
import type {Look} from '../blocky/spec';
import {budget,type Level,type Surface} from './mesh';
import {tau,step,type Point} from './sculpt';
import {front} from './tailoring';
import {tan} from './palette';

const detail:Record<string,number>={
  ivory_tee_steel_wave:0x5c94ae,orange_grove_tee:0xe78424,
  navy_bomber_cobalt_wave:0x407df2,pier_club_jacket:0xf1e3bf,prism_moto:0xbf93ff,
  black_crown_bomber:0xe9cf91,santa_ana_coat:0xbb3930,high_tide_coat:0x179ea2,silver_race_jacket:0x2c3542
};
export function cut(s:Surface,q:Level,look:Look){
  const top=look.pieces?.top;
  if(!top||top==='plum_double_breasted'||q==='far')return;
  const accent=detail[top],coat=look.outer;
  const n=budget(q,26,18,14,8);
  const band=coat?.rib??coat?.cuff??coat?.edge??accent;
  // Ribbing attached to the neckline, not the head. Its inner edge is
  // below the nape. Shoulders and collar lift together later.
  s.patch('rib',n,4,(u,v)=>{
    const a=tau*u,b=tau*v;
    return [(83+10*Math.sin(b))*Math.sin(a),1586+11*Math.cos(b)-10*Math.cos(a),
      (86+10*Math.sin(b))*Math.cos(a)-3];
  },band,false);
  const trim=(name:string,points:number[][],width:number,color:number,raise=7)=>{
    const pts:Point[]=points.map(([x,y])=>[x,y,front(x,y)+raise]);
    s.cord(name,pts,width,2.3,color,5);
  };
  const row=(t:number,offset:number=0)=>Array.from({length:13},(_,i)=>{
    const x=(i-6)*23;return [x,t+offset+19*Math.sin(x*.029+.22)];
  });
  if(coat){
    trim('zip', [940,1030,1100,1140,1200,1250,1300,1370,1420,1470,1510,1566].map(y=>[0,y]),3.45,band);
    for(const d of [-1,1]){
      trim('pocket',[[d*84,1042],[d*116,1078],[d*148,1114]],5,band);
      const path=[[d*6,1320],[d*42,1334],[d*84,1353],[d*119,1378],[d*147,1404]];
      trim('yoke',path,top==='prism_moto'?12:6,d===1&&top==='prism_moto'?0x83ccff:accent);
    }
  }
  if(top==='ivory_tee_steel_wave'||top==='navy_bomber_cobalt_wave'){
    for(const [dy,col] of [[0,accent],[-24,0x90d0dc],[-42,0x345274]])trim('wave piping',row(1292,dy),dy===0?8:4,col,10);
  }else if(top==='orange_grove_tee'){
    s.oval('grove fruit',[73,1373,front(73,1373)+6],[37,37,9],accent,14,8);
    trim('leaf',[[70,1405],[78,1419],[103,1424]],7,0x507649);
  }else if(top==='high_tide_coat'){
    for(let i=0;i<3;i++)trim('swell',row(1177,-42*i),9,[accent,0x488793,0x104555][i]);
  }else if(top==='santa_ana_coat'){
    trim('scarf',[[-102,1491],[-66,1459],[-15,1444],[34,1450],[85,1474]],24,0xbf382a,13);
  }else if(top==='black_crown_bomber'){
    for(const d of [-1,1])for(let j=0;j<4;j++)
      trim('leaves',[[d*28,1350+34*j],[d*58,1373+34*j],[d*67,1394+34*j]],5,0xc9c9c4,12);
  }
}

// A second skin on the same set of loops would intersect in deep bends.
// Dye and tailor the continuous pieces instead. The glove includes nails.
export function dye(s:Surface,l:Look){
  const slots=l.pieces!,outer=l.outer,top=slots.top;
  const tone=new Color();
  for(let k=0;k<s.ranges.length;k++){
    const {part,start}=s.ranges[k],end=s.ranges[k+1]?.start??s.p.length/3;
    for(let i=start;i<end;i++){
      const j=i*3,x=Math.abs(s.p[j]),y=s.p[j+1],z=s.p[j+2];
      let c:number|undefined,gain=1;
      if(slots.bottom&&part.startsWith('trouser')){
        c=x>.155&&z<.046&&z>-.022?l.bottom?.edge:l.bottom?.color;
        if(slots.bottom==='prism_cargo'&&y>.59&&y<.78&&x>.15)s.p[j]*=1.073;
      }else if(slots.shoes&&part.startsWith('shoe')){
        c=y<.025?l.shoes.sole:end-start<24?l.shoes.laces??l.shoes.edge:l.shoes.color;
        if(l.shoes.kind!=='oxfords'){
          s.p[j]+=.05*(s.p[j]-Math.sign(s.p[j])*.103);
          s.p[j+1]+=.006*Math.min(1,y/.019);
        }
      }else if(slots.gloves&&part.startsWith('hand')){
        c=l.gloves;
        gain=.84+.4*Math.abs(Math.cos(y*68));
      }else if(top){
        const trim=detail[top]??outer?.edge;
        if(part==='jacket'){
          c=outer?.color??l.top.color;
          gain=.88+.1*Math.cos(x*26);
          if(!outer)s.p[j+1]+=.073*step(1.106,.9,y);
          if(y<.94&&outer)c=outer.rib??outer.edge;
          if(top==='silver_race_jacket'&&x>.14)c=0x34323f;
          if(top==='high_tide_coat'&&z<-.059)c=y>1.35?0x0b5261:0x207e8a;
        }else if(part.startsWith('sleeve')){
          c=outer?.sleeves??outer?.color??l.top.color;
          gain=.89+Math.min(.2,Math.max(0,x-.236)*2);
          if(!outer&&y<1.30){c=tan;gain=.989+.022*Math.cos(28*x)}
          else if(!outer&&y<1.318)c=trim;
          else if(outer&&((y>1.355&&y<1.385)||y<.978))c=outer?.rib??trim;
        }else if(part.startsWith('cuff'))c=outer?.cuff??outer?.rib??outer?.color;
        else if(part==='lapel')c=outer?.edge;
        else if(part==='shirt'||part==='collar')c=l.top.color;
        else if(part==='square')c=0xb5809b;
      }
      if(c!==undefined&&c!==null){
        tone.setHex(c).multiplyScalar(gain);
        s.c[j]=tone.r;s.c[j+1]=tone.g;s.c[j+2]=tone.b;
      }
    }
  }
}

// Closed rings anchored to the head bone. The Santa Ana goggles sit above
// his glasses, with the bridge clear of the locks. No transparent layers.
export function headwear(s:Surface,q:Level,top?:string){
  const goggles=top==='santa_ana_coat',tide=top==='high_tide_coat';
  if(!goggles&&!tide&&top!=='black_crown_bomber'||q==='far')return;
  const n=budget(q,48,32,24,8);
  const color=goggles?0x46261d:tide?0xf2bc53:0xf4daa3;
  s.patch('diadem',n,4,(u,v)=>{
    const a=tau*u,r=v===0||v===.25?1:.93;
    const h=goggles?23:19+33*Math.pow(Math.cos(4*a),6);
    return [r*(goggles?99:89)*Math.sin(a), (goggles?178:203)+(v===.25||v===.5?h:0),r*(goggles?110:100)*Math.cos(a)-5];
  },(_u,v)=>v===.25||v===0?color:0x503e32);
  if(goggles){
    for(const d of [-1,1]){
      s.oval('goggle trim',[d*42,189,94],[45,25,15],0xc88940,10,5);
      s.oval('goggle',[d*42,189,101],[39,20,12],0x342533,10,5);
    }
  }else{
    for(let i=0;i<8;i++){
      const a=tau*i/8;
      s.oval('stone',[87*Math.sin(a),226,98*Math.cos(a)-5],[7,10,7],tide?0x138a95:0x202334,5,3);
    }
  }
}
