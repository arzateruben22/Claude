// Shop names and front windows occupy the two gaps between the street banners,
// signal faces and venue signs. Both surfaces share the street-name draw.
import type { Banner } from './Banners';
import type { Batch } from './StreetMesh';

const stores = [
  ['BOXKITE 86', '#a03622', '#ffba60'],
  ['COPPER LARK', '#095356', '#ffd079'],
  ['MALLOW FINCH', '#28395c', '#ff9469'],
  ['RALLY REED', '#8c3640', '#ffdfa9'],
];
export interface Shop { width:number; pane:number; index:number; bottom:number; top:number }

export function paintStores(c:CanvasRenderingContext2D) {
  c.save();
  c.textAlign='center'; c.textBaseline='middle';
  for (let i=0;i<stores.length;i++) {
    const [name,paint,gold]=stores[i];
    c.save();c.translate(512+i*128,880);
    c.fillStyle=paint;c.fillRect(0,0,128,40);
    c.fillStyle=gold;c.fillRect(0,3,128,2);c.fillRect(0,35,128,2);
    c.fillStyle='#fff1cd';c.font='900 19px sans-serif';c.fillText(name,64,21,114);
    c.restore();

    // Shelves, hanging lights and a pair of doors behind a graduated reflection.
    c.save();c.translate(160+88*i,960);
    c.fillStyle='#15262c';c.fillRect(0,0,88,64);
    for (const x of [3,23,45,65]) {
      const glass=c.createLinearGradient(0,0,0,61);
      glass.addColorStop(0,'#65939c');glass.addColorStop(.38,'#243940');
      glass.addColorStop(.75,i%2?'#835a39':'#866443');glass.addColorStop(1,'#20282b');
      c.fillStyle=glass;c.fillRect(x,3,18,58);
      c.fillStyle='#1c292f';c.fillRect(x,13,18,2);
      if(x===3 || x===65) {
        c.fillRect(x+8,15,1,6);c.fillStyle='#ffdc90';c.fillRect(x+4,21,10,4);
        c.fillStyle='#472d21';c.fillRect(x,42,18,3);c.fillRect(x,52,18,3);
        for(let j=0;j<4;j++) {
          c.fillStyle=j%2?gold:'#ca7c49';
          c.fillRect(x+1+j*4,34+((i+j)%4),3,8-((i+j)%4));
        }
      } else {
        c.fillStyle='#cedbd2';c.fillRect(x+(x===23?14:2),33,2,10);
      }
      c.fillStyle='rgba(198,233,249,0.15)';
      c.beginPath();c.moveTo(x,11);c.lineTo(x+18,24);c.lineTo(x+18,36);c.lineTo(x,23);c.fill();
    }
    c.restore();
  }
  c.restore();
}

// The shop's name board: centred on the facade, `half` either side of it, from `bottom` to `top` (null: no board).
export function fascia(span:number,h:number) {
  if(span<2.2 || h<4.25) return null;
  const width=Math.min(10.4,span*1.65), bottom=3.13;
  return {width,half:width/2,bottom,top:Math.min(h-.14,bottom+width*.198)};
}
export function storefront(out:Banner[],x:number,z:number,nx:number,nz:number,span:number,h:number,seed:number) {
  const f=fascia(span,h);
  if(!f) return;
  out.push({x,z,h:Math.atan2(nx,nz),ballpark:false,shop:{
    index:seed%4,pane:Math.min(7.2,span*1.65),width:f.width,bottom:f.bottom,top:f.top
  }});
}

export function storePanels(b:Banner,shop:Shop,pos:number[],uv:number[]) {
  const nx=Math.sin(b.h),nz=Math.cos(b.h);
  function face(width:number,bottom:number,top:number,offset:number,x:number,y:number,w:number,h:number) {
    for(const i of [0,1,2,0,2,3]) {
      const right=i===1||i===2, high=i>1, u=(right?.5:-.5)*width;
      pos.push(b.x+offset*nx+u*nz,high?top:bottom,b.z+offset*nz-u*nx);
      uv.push((x+(right?w-1:1))/1024,1-(y+(high?1:h-1))/1024);
    }
  }
  face(shop.width,shop.bottom,shop.top,.24,512+128*shop.index,880,128,40);
  face(shop.pane,.06,2.59,.19,160+88*shop.index,960,88,64);
}

// A parapet with a return and an inset, stepped coping. Recess the rear
// side, short of the neighbouring bay. Eight shared corners include the lid.
export function parapet(b:Batch,x:number,z:number,nx:number,nz:number,span:number,h:number,top:number,seed:number,trim:number) {
  const half=Math.min(7.5,span*.64), offset=(span-half)*(.68-(seed%3)*.68);
  const p=(u:number,v:number,y:number)=>[x+(u+offset)*nz-v*nx,y,z-(u+offset)*nx-v*nz];
  const row=(y:number,d:number)=>[...p(-half,d,y),...p(half,d,y),...p(half,1.85,y),...p(-half,1.85,y)];
  b.patch(trim,[0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7,4,5,6,4,6,7],
    [...row(h-.03,.16),...row(top,.38)],[.47,.47,.36,.36,1.2,1.2,.86,.86]);
}
