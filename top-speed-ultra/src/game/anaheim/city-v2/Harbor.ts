import { dinerWalk,motelCourt } from './Forecourt';
import { ShapeUtils, Vector2 } from 'three';
import survey from '../../../data/anaheim/harbor-v2.json';
import type { Batch } from '../StreetMesh';
import type { StreetGraph } from '../StreetGraph';
import { edge, type Lot, Wall } from './Wall';
import { diner } from './Diner';
import { motelParts } from './Motel';
import { produce } from './Market';
import { miramar,miramarGuests } from './Miramar';
import { retroFront } from './RetroFront';
import { letters } from './Lettering';

// The name is an internal lot description unless a public legend is given.
// All elevations, bearings and contours come from the survey, in decimetres.
type Palette = [string,string,number,number,string,string?];
const finishes:Record<number,Palette> = {
  3869:['Cometa Diner','diner',0xf1d6a3,0xc84428,'folded'],
  3868:['Sol Nuevo Motel','motel',0xe7a481,0x1b6668,'clay'],
  3867:['Miramar Inn','hotel',0xe2bca1,0x32666c,'stacked','MIRAMAR INN'],
  5640:['Tacos El Faro','taqueria',0xe6a756,0xa43822,'tile','TACOS EL FARO'],
  5641:['Moonrise Donuts','bakery',0xf6d7ac,0xce6261,'visor','MOONRISE DONUTS'],
  5642:['corner counter','kiosk',0xddb798,0x227578,'parapet'],
  5639:['Naranja Market','market',0xffcd85,0x405e3a,'visor','NARANJA MARKET'],
  5638:['arcade offices','offices',0xcbbeb5,0x7c5242,'stacked'],
  5637:['courtyard studio','studio',0xdbc8a5,0x5c6844,'tile'],
  5636:['glazed workshop','workshop',0xde9571,0x553838,'parapet'],
  5635:['blue courtyard','balcony',0xd8cdab,0x316779,'tile'],
  5634:['sage courtyard','stucco',0xc0bd96,0x735b3f,'visor'],
  3883:['Pixel Pier Arcade','arcade',0xadcac3,0x365573,'zigzag','PIXEL PIER ARCADE'],
  3873:['garden rooms','residence',0xedc891,0x995a42,'tile'],
  3872:['pale terrace','studio',0xd2c4b9,0x556866,'parapet'],
  3871:['sea green rooms','residence',0xb9c8aa,0x567368,'visor'],
  3870:['peach terrace','balcony',0xe2ad8d,0x99411f,'tile'],
  3842:['sun court','stucco',0xcfc59b,0x7e5027,'tile'],
  2546:['service bays','workshop',0xc8bcaa,0x524436,'visor'],
  2545:['passage shops','porte cochere',0xf4c486,0xb85430,'tile'],
  2544:['tire bays','service',0xd4ccba,0x983c26,'visor'],
  2543:['arcade court','offices',0xd2ba96,0x3c5255,'parapet'],
  2542:['palm kiosk','kiosk',0xd9c780,0x855a3a,'tile'],
  2541:['Harbor Plaza','shops',0xe6c8a5,0x335e51,'stepped','HARBOR PLAZA'],
};
export function finishOf(lot:Lot) {
  const [name,kind,paint,trim,top,legend]=finishes[lot.id];
  return {name,kind,paint,trim,top,legend};
}
type Style=ReturnType<typeof finishOf>;
const lots=new Map(survey.lots.map(l=>[l.x*1e6+l.z,l]));
const roofIndex=new Map<number,number[]>();
function roofDeck(b:Batch,lot:Lot,h:number) {
  const p=lot.p;
  let index=roofIndex.get(lot.id);
  if(!index) {
    const contour=Array.from({length:p.length/2},(_,i)=>new Vector2(p[2*i],p[2*i+1]));
    index=ShapeUtils.triangulateShape(contour,[]).flatMap(([i,j,k])=>[k,j,i]);
    roofIndex.set(lot.id,index);
  }
  const v=[];
  for(let i=0;i<p.length;i+=2)v.push((lot.x+p[i])/10,h,(lot.z+p[i+1])/10);
  b.patch(0x938779,index,v);
}

// Walk an entire edge. Cut the actual opening out of the solid wall, then
// join the four reveals to its glass. Darken the head and both inner jambs.
function opening(w:Wall,l:number,r:number,y:number,h:number,seed:number,shop:boolean,detail:boolean){
  w.pane(l,r,y,h,0,seed,shop||seed%5<2,shop);
  const joint=(u:number,v:number,a:number,c:number,d:number,t:number,color:number)=>
    w.b.quad(color,w.X(u,d),a,w.Z(u,d),w.X(v,d),c,w.Z(v,d),w.X(v,t),c,w.Z(v,t),w.X(u,t),a,w.Z(u,t));
  joint(l,l,y,h,0,-.12,0x75604d);
  joint(r,r,h,y,0,-.12,0x76604e);
  joint(l,r,y,y,0,-.12,0xdeceb0);
  joint(r,l,h,h,0,-.12,0x54453b);
  if(!detail)return;
  w.b.near(()=>{
    w.face(l,r,y-.062,y+.055,.018,0xcdbaa0);
    w.face(l,r,h-.065,h+.03,.015,0x655342);
    for(const u of [l,r,(l+r)*.5])w.face(u-.031,u+.031,y,h,-.05,0x493c31);
    if(shop)w.face(l,r,h-.43,h-.37,-.052,0x57493a);
  });
}

function canopy(w:Wall,y:number,trim:number,tile:boolean,detail:boolean,reach:number) {
  const s=.14, e=w.width-s, lip=y-.26;
  w.b.quad(trim,w.X(s,0),y,w.Z(s,0),w.X(s,reach),lip,w.Z(s,reach),
    w.X(e,reach),lip,w.Z(e,reach),w.X(e,0),y,w.Z(e,0));
  w.face(s,e,lip-.14,lip,reach,trim);
  for(const u of [s,e]) w.b.triangle(0x89654b,w.X(u,0),y,w.Z(u,0),w.X(u,0),lip-.14,w.Z(u,0),
    w.X(u,reach),lip-.14,w.Z(u,reach));
  if(!detail)return;
  const n=Math.ceil((e-s)/(tile?.31:.57)), dx=(e-s)/n;
  w.b.near(()=>{
    for(let i=0;i<n;i++){
      const left=s+i*dx;
      if(tile) {
        w.b.triangle(i%3?0xc05730:0xd7784c,w.X(left,reach),lip,w.Z(left,reach),
          w.X(left+dx*.5,reach+.02),lip+.096,w.Z(left+dx*.5,reach+.02),w.X(left+dx,reach),lip,w.Z(left+dx,reach));
      }else if(i%2){
        w.face(left,left+dx,lip, y,reach+.005,0xeddbb4,.005);
        w.face(left,left+dx,lip-.14,lip,reach+.009,0xe0c798);
      }
    }
  });
}

function frontage(w:Wall,lot:Lot,i:number,style:Style,ultra:boolean,from=0,to=lot.n){
  const W=w.width,front=i===lot.front,shutter=style.kind==='workshop'||style.kind==='service';
  const pass=lot.id===2545&&i>=10&&i<=12;
  const top=lot.h*.1,deck=top-.64,first=deck-3.16*(lot.n-1);
  const base=pass?3.62:-.12;
  // Guests see the hotel from the south and east. Keep the service
  // elevations recessed, but omit the extra reveals on those two sides.
  const rich=front||style.kind==='hotel'&&W>13&&(w.s>.7||w.c>.7);
  const {paint,trim}=style;
  const exposed=front||W>5.6;
  if(!from){
    if(lot.id===3883&&i===31){
      w.face(0,W,base,top,-.038,paint);
      return;
    }
    w.face(0,W,deck,top,0,paint);
    w.b.quad(0xc2ac91,w.X(0,0),top,w.Z(0,0),w.X(W,0),top,w.Z(W,0),
      w.X(W,-.13),top,w.Z(W,-.13),w.X(0,-.13),top,w.Z(0,-.13));
    w.face(0,W,top-.14,top+.012,.018,style.top==='tile'?0xad5534:trim);
    if(ultra&&exposed){
      w.box(W/2,top-.052,-.036,W,.13,.21,style.top==='tile'?0xbd5833:0xd7c5a9);
      if(front&&W>=7&&deck>4){
        w.box(2,deck+.49,-2.6,2.66,.94,1.38,0x9e9887);
        for(let k=0;k<5;k++)w.face(.87,3.13,deck+.29+k*.103,deck+.34+k*.103,-1.88,0x645b53);
      }
    }
    if(!exposed) {w.face(0,W,base,deck,0,paint);return;}
    if(!pass)w.face(0,W,base,.12,0,0x846751);
  }
  const count=Math.max(1,Math.round(W/(rich?3.84:ultra?5.1:7.9))),pitch=W/count;
  const door=front&&!pass&&pitch>2.17?Math.floor((count-1)*.5):-1;
  const awning=front&&!pass&&first>=3.25&&![5637,2541,3873,2544].includes(lot.id);
  for(let floor=from;floor<to;floor++){
    const low=floor?first+(floor-1)*3.16:pass?base:.12,high=floor?low+3.16:first;
    const sill=pass?base+.16:floor?low+.74:low+.40;
    const head=pass?deck-.21:floor?high-.36:Math.min(3.07,first-.45);
    if(head<=sill+.12){w.face(0,W,low,high,0,paint);continue;}
    w.face(0,W,head,high,0,paint);
    w.b.tone(.81,.81,awning?.52:.91,awning?.52:.91);
    // A single pier spans the previous right jamb and this left jamb.
    let pier=0;
    for(let k=0;k<count;k++){
      const a=k*pitch,c=(k+1)*pitch,m=(a+c)/2,entry=k===door&&!floor;
      const half=entry?.90:pitch*(rich?.386:.297),l=m-half,r=m+half;
      const seed=lot.id+floor*13+i*7+k;
      w.face(pier,l,low,head,0,paint);
      pier=r;
      if(k===count-1)w.face(r,W,low,head,0,paint);
      if(entry){
        w.doors(m,0,seed,ultra);
        w.face(l,r,2.2,head,0,trim);
      }else {
        w.face(l,r,low,sill,0,shutter&&!floor?trim:paint);
        const lobby=lot.id===3867&&(i===8||i===9);
        opening(w,l,r,sill,head,seed,(front||lobby)&&!floor,ultra&&rich);
      }
      if(ultra&&rich&&k)w.face(a-.011,a+.011,low,high,.01,0x9a876d);
      if(ultra&&floor&&rich&&k%4!==3) {
        w.box(m,low,.41,pitch-.32,.14,.87,0xcbb998);
        w.face(a+.18,c-.18,low+.17,low+.91,.83,trim);
        w.box(m,low+.94,.83,pitch-.30,.055,.07,0x5b4a3e);
        for(const u of [a+.2,c-.2])w.face(u-.025,u+.025,low,low+.94,.824,0x625749);
      }
    }
  }
  if(!front || to<lot.n)return;
  if(ultra&&style.kind==='market')produce(w);
  if(awning)canopy(w,3.04,style.top==='tile'?0xb94c2c:trim,style.top==='tile',ultra,style.kind==='hotel'?3.2:.97);
  if(pass)return;
  if(style.legend){
    const y=Math.min(first-.13,3.91),span=Math.min(W-.3,style.legend.length*.61+.92);
    w.box(W*.5,y,.08,span,.87,.16,trim);
    letters(w.b,style.legend,w.X(W*.5,.172),y,w.Z(W*.5,.172),w.a,span-.61,.54,0xffdb95);
    w.b.lamps.push({x:w.X(W*.5,1.4),z:w.Z(W*.5,1.4)});
  }
  if(ultra&&W>=7&&![5637,2541,2544].includes(lot.id)){
    w.b.near(()=>{
      w.box(.15,first*.5,.075,.11,first,.12,0x978375);
      for(let y=.4;y<first;y+=1.6)w.box(.15,y,.085,.142,.055,.16,0x70614e);
      if(awning)for(let k=0;k<count;k++){
        const x=(k+.5)*pitch;
        w.box(x,2.87,.37,.34,.039,.18,-0xfac881);
      }
    });
  }
}

// Build one edge at a time. On long walls finish one floor per step. A district
// owns at most one scratch shell. It owns no GPU resources. The
// complete shell is consumed once and never kept as a second copy.
type Work={shell:Batch,wall:number,floor:number};
const hotels=new WeakMap<StreetGraph,Work>();
const inn=survey.lots.find(lot=>lot.id===3867)!;
const palette=finishOf(inn);
function advance(work:Work){
  const {shell,wall}=work;
  if(wall===-1)roofDeck(shell,inn,inn.h*.1-.64);
  else if(wall<inn.p.length/2){
    const w=edge(shell,inn,wall);
    // Keep the same corner order and the short walls intact. The 65 m
    // front has 17 bays per floor. Its sign and canopy follow the rooms.
    const to=w.width>=32?work.floor+1:inn.n;
    frontage(w,inn,wall,palette,true,work.floor,to);
    if(to<inn.n){work.floor=to;return true;}
    work.floor=0;
  }
  else if(wall===inn.p.length/2)miramar(shell,inn,true);
  else return false;
  work.wall++;
  return true;
}

export function prepareHotel(graph:StreetGraph,ctor:typeof Batch,needed:boolean) {
  if(!needed){hotels.delete(graph);return;}
  let work=hotels.get(graph);
  if(!work){
    work={shell:new ctor(),wall:-1,floor:0};
    work.shell.harborDetail=true;
    hotels.set(graph,work);
  }
  return advance(work);
}

export function harborBuilding(b:Batch,data:number[],ultra:boolean,graph?:StreetGraph){
  const job=harborParts(b,data,ultra,graph,false);
  for(;;){const step=job.next();if(step.done)return step.value;}
}

export function* harborParts(b:Batch,data:number[],ultra:boolean,graph:StreetGraph|undefined,idle:boolean){

  const lot=lots.get(data[0]*1e6+data[1]);
  if(!lot)return false;
  if(lot.id===3867 && ultra)miramarGuests(b,lot);
  if(lot.id===3867 && graph){
    const work=hotels.get(graph);
    if(work){
      hotels.delete(graph);
      if(ultra){
        while(advance(work)){ /* direct relocation can consume a partial shell */ }
        if(idle)yield;
        b.hotelShell(work.shell);
        return true;
      }
    }
  }
  if(lot.id===3869){
    diner(b,lot,ultra);
    if(idle)yield;
    dinerWalk(b,ultra);
  }else if(lot.id===3868){
    yield* motelParts(b,lot,ultra,idle);
    if(idle)yield;
    yield* motelCourt(b,ultra,idle);
  }
  else {
    const style=finishOf(lot);
    if(!ultra){
      roofDeck(b,lot,lot.h*.1);
      retroFront(b,lot,style);
      return true;
    }
    roofDeck(b,lot,lot.h*.1-.64);
    for(let i=0;i<lot.p.length/2;i++){
      if(idle && i>0 && !(i&7))yield;
      let w=edge(b,lot,i);
      if(lot.id===5637&&(i===0||i===7)){
        // Chamfer the lower pier under the unbroken roof at the drive.
        const a=i===0?w.width-.65:.65,u=i===0?w.width:0;
        const x=w.X(u,0),z=w.Z(u,0),r=w.X(a,0),s=w.Z(a,0);
        const pier=new Wall(b,r,s,x,z+.158);
        pier.face(0,pier.width,-.12,3.18,0,0xb28053);
        w.face(Math.min(a,u),Math.max(a,u),3.18,lot.h/10,0,style.paint);
        b.triangle(0x866247,x,3.18,z,r,3.18,s,x,3.18,z+.158);
        w=i===0?new Wall(b,w.x,w.z,r,s):new Wall(b,r,s,w.X(w.width,0),w.Z(w.width,0));
      }
      frontage(w,lot,i,style,ultra);
    }
    if(lot.id===3867)miramar(b,lot,ultra);
    if(lot.id===2545) {
      // The passage over 3760 has no supports in the traffic lane.
      const pos=(i:number)=>[(lot.x+lot.p[2*i])*.1,3.62,(lot.z+lot.p[2*i+1])*.1];
      b.quad(0x9f7053,...pos(10),...pos(11),...pos(12),...pos(13));
      b.quad(0xb98460,...pos(10),...pos(13),...pos(13).map((n,i)=>i===1?5.36:n),...pos(10).map((n,i)=>i===1?5.36:n));
    }
  }
  return true;
}
