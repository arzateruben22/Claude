import M from './_door-geom.mjs';
const T=M.THREE;
for(const car of ['rossini-scarlatta','rossini-gt','oc-hyper'])for(const kind of ['butterfly','swing']){
 const mats=new Proxy({},{get:()=>new T.MeshBasicMaterial()});const d=M.buildCarDoor(car,kind,mats,'phone');
 const mx=[];for(let f=0;f<=20;f++){const p=[...d.pointsAt(f/20),...d.mirrorAt(f/20)];mx.push((Math.max(...p.map(q=>-q.x))-1).toFixed(2));}
 console.log(car,kind,mx.join(' '),'| rows',(d.rows??''));
 const g=[];for(let gap=0.05;gap<1;gap+=.05){const l=M.bayLimit(d,(x,z)=>-x>1+gap);g.push(gap.toFixed(2)+':'+l+(d.pointsAt(l).some(q=>-q.x>1+gap)?'!':''));}
 console.log(g.join(' '));
}
