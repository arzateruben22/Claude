// The Rovente's transom. Coordinates are in the unwarped car frame. The
// lower shell, diffuser and fins all receive the same tuck as the haunch.
import * as THREE from 'three';
import { curve, gridGeo, lerp, sstep, v3, type Kit, type V3 } from './car-kit';
import type { ShapeParams } from './car-shape';

type Strip = (path: V3[], normal: (i: number) => V3, width: number, lift?: number, key?: string) => void;
const back = () => v3(0, 0, 1);

export function roventeTail(kit: Kit, P: ShapeParams, section: V3[], high: boolean, led: Strip) {
  const z = P.ZR, mid = (section.length - 1) / 2;
  const c = P.chevrons!, n = high ? 48 : 32;
  // Clockwise along the perimeter from the deck's centre to the sill.
  const edge = section.slice(0, mid + 1).reverse();
  const shoulder = mid + 1 - P.skinS![high ? 0 : 1];
  const rim = edge.slice(0, shoulder + 1);
  const wall = edge.slice(shoulder);
  const xEnd = rim[shoulder].x;
  const arch = curve([[0,.462],[.23,.472],[.47,.50],[.72,.523],[.83,.518],[.92,.482],[1,.39]]);
  const gold = curve([[0,.366],[.22,.392],[.5,.413],[.62,.409],[.70,.382],[.79,.309],[.89,.172],[.95,.075]]);
  // A recessed black liner closes the shell even looking up the ducts.
  const liner = new THREE.ShapeGeometry(new THREE.Shape(section.map(p => new THREE.Vector2(p.x,p.y))));
  kit.add('dark', liner.translate(0,0,z-.145), null, .14);
  for (const sd of [-1,1]) {
    const p = (x:number,y:number,d:number) => v3(sd*x, y, z+d);
    const row = (f:(u:number)=>V3, count=n) => Array.from({length:count+1},(_,i)=>f(i/count));
    const sheet = (key:string, rows:V3[][], uv=.24, reverse=false) =>
      kit.add(key, gridGeo(rows, {flip:(sd<0)!==reverse}), null, uv);
    // Fold the actual last station of the skin over the top of the dark
    // opening. Its return runs forward, casting a deep shadow above the lamps.
    const roll = (dy:number, d:number, k=1) => rim.map(v => p(v.x*k,v.y-dy,d-.055*(v.x/xEnd)**2));
    sheet('paint',[rim.map(v=>p(v.x,v.y,0)),roll(.009,.046),roll(.024,.066),roll(.039,.062),roll(.048,.042)]);
    sheet('carbon',[roll(.048,.042),roll(.065,-.035,.99),roll(.09,-.15,.97)]);
    const jamb = (inset:number, d:number) => wall.map(v=>{
      const w=sstep(.30,.56,v.y)*(1-sstep(.62,.82,v.y));
      return p(v.x-inset*(.5+.5*w),v.y,d-.016*w);
    });
    sheet('paint',[jamb(0,0),jamb(.022,.018),jamb(.045,.013),jamb(.063,-.014)]);
    sheet('carbon',[jamb(.063,-.014),jamb(.086,-.14)]);
    // The central honeycomb flares downwards behind the two exhausts.
    const grille=(t:number) => row(u=>{
      const x=u*(.30+.49*t), y=lerp(.742-.058*u,.452+.05*u,t);
      return p(x,y,-.11+.031*u);
    });
    sheet('scoopMesh',[grille(0),grille(.52),grille(1)],1);
    // The underside of the bonnet lip splits into two long, tapered blades.
    const blade=(v:number,d:number) => row(u=>{
      const x=.278+.681*u, r=Math.pow(u,.58);
      return p(x,.655+.096*u**1.8+v*(.01+.09*r),d-.018*u);
    });
    sheet('paint',[blade(.83,-.115),blade(.54,-.043),blade(.13,.018),blade(.025,.027),blade(-.045,.022)]);
    sheet('carbon',[blade(-.045,.022),blade(-.11,-.022),blade(-.18,-.14)]);
    const slot=(v:number,d:number) => row(u=>{
      const x=.31+.66*u;
      return p(x,lerp(.646+.115*u**2,arch(x)-.016,v),d-.017*u);
    });
    sheet('scoop',[slot(0,-.074),slot(1,-.074)]);
    // A deep return under the lamp slot rolls over into the painted bridge.
    const bridge=(v:number,d:number) => row(u=>{
      const x=.947*u;
      return p(x,lerp(arch(x),gold(x),v),d-.039*u*u);
    });
    sheet('paint',[bridge(-.04,-.12),bridge(-.04,-.022),bridge(0,.038),bridge(.10,.058),
      bridge(.27,.061),bridge(.54,.047),bridge(.96,.021)]);
    sheet('carbon',[bridge(.96,.021),bridge(1,.039),bridge(1.11,.043)]);
    const border = row(u=>{const x=.94*u;return p(x,gold(x),.045-.039*u*u)});
    led(border,back,.008,.002);
    // Tunnel roof and swept-out end plates. The three keels are separate
    // solids, so their open channels survive a low three-quarter camera.
    const channel=(t:number)=>row(u=>{
      const x=.947*u;return p(x*(1-.16*t),lerp(gold(x),.075,t),.047-.039*u*u-.385*t);
    });
    sheet('carbon',[channel(0),channel(.24),channel(1)]);
    const under=row(u=>p(u*.947,.066,-.03));
    sheet('dark',[channel(1),under]);
    // Each arrow uses the existing distance-correct LED profile. The signal
    // and white reverse strokes follow the lens instead of a bumper lamp.
    for(let j=0;j<c.n;j++){
      const u=j/(c.n-1), x=c.x1-u*(c.x1-c.x0), y=c.y-.009*u;
      const h=c.h*(1-.43*u)/2, dx=.088-.018*u, depth=-.023+.014*u;
      const stroke=(from:V3,to:V3,key:string,w:number,offset:number)=>{
        const pts=row(t=>from.clone().lerp(to,t).addScaledVector(back(),offset),4);
        led(pts,back,w,.001,key);
      };
      const elbow=p(x-dx,y,depth), tip=p(x-dx-.072,y,depth);
      for(const a of [-1,1]){
        const end=p(x,y+a*h,depth-.006);
        stroke(end,elbow,'tail',.021,0);
        stroke(end,elbow,sd<0?'sigL':'sigR',.024,.003);
      }
      stroke(elbow,tip,'tail',.019,0);
      stroke(elbow,tip,'reverse',.022,.004);
    }
    const glow=new THREE.PlaneGeometry(.61,.25);
    kit.add('brakeGlow',glow.translate(sd*.673,c.y,z+.018));
    // Flattened hexagon, with a rolled machined rim and a deep black bore.
    const hex=(r:number,d:number)=>Array.from({length:7},(_,i)=>{
      const a=i*Math.PI/3;
      return p(.12+.113*r*Math.cos(a),.615+.087*r*Math.sin(a),d);
    });
    sheet('aero',[hex(1.15,-.133),hex(1.09,.019)],.12,true);
    sheet('machined',[hex(1.09,.019),hex(1,.079),hex(.95,.084),hex(.86,.082)],.11,true);
    sheet('chrome',[hex(.86,.082),hex(.84,.076)],.1,true);
    sheet('dark',[hex(.84,.076),hex(.70,-.064),hex(0,-.068)],.1,true);
  }
  for (const x of P.diffuser.fins) {
    const spine=x*.77;
    const rib=(side:number, t:number)=> {
      const w=lerp(.052,.006,t);
      const y=lerp(gold(Math.abs(spine))+.007,.048,t);
      const axis=lerp(spine,x,t);
      return [v3(axis+side*w,y,z-.28*(1-t)+.008),
        v3(axis+side*w,y,z+.036+.091*t),v3(axis,y,z+.064+.085*t)];
    };
    for (const sd of [-1,1]) kit.add('carbon',gridGeo([rib(sd,0),rib(sd,.32),rib(sd,1)],{flip:sd>0}),null,.32);
  }
}
