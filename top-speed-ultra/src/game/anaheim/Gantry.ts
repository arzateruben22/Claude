import type { Vector3 } from 'three';
import { ORIGIN } from '../world/Path';
import type { District } from './District';
import { EAST, SOUTH } from './StreetGraph';

// Start steering before impact and fully clear the near plane even when
// one long frame consumes the whole approach.
function weight(gap:number,dt:number) {
  return gap<=0 ? 1 : gap>=1.2 ? 0 : 1-Math.exp(-13*dt*(1.2/gap-1));
}

// Test the drawn chase boom, after camera blending and shake. Never feed
// these offsets into chasePos or an obstruction can ratchet the camera in.
export class GantryGuard {
  private dx=0;
  private dy=0;
  private dz=0;
  private readonly point={x:0,y:0,z:0,h:0,slope:0,k:0};

  apply(city:District|null, car:Vector3, eye:Vector3, dt:number) {
    if (!city) { this.dx=this.dy=this.dz=0; return; }
    const x=car.x+ORIGIN.x, z=car.z+ORIGIN.z;
    const eyeX=eye.x, eyeY=eye.y, eyeZ=eye.z;
    // Release towards the original camera after the support clears.
    const keep=Math.exp(-13*dt);
    eye.x+=this.dx*keep; eye.z+=this.dz*keep;
    // If the chase spring also settles down, don't double its drop.
    if (this.dy<0 && eye.y>car.y+2.1) eye.y=Math.max(car.y+2.1,eye.y+this.dy*keep);
    const base=city.graph.base+city.lift+EAST*x+SOUTH*z;
    const height=car.y+0.8-base; // target on the car, relative to the street
    for (const link of city.graph.near(x,z)) {
      if (!link.departure) continue;
      // The newer graph can omit a gantry entirely. The original mesh
      // always had a board at station 29 and the right shoulder post.
      const sign=(link as {sign?:{s:number;offset:number}}).sign;
      if (!sign && ('sign' in link || 'gap' in link)) continue;
      const offset=sign?.offset ?? link.width+1;
      const q=link.path().sample(sign?.s ?? 29,this.point);
      const ax=q.x-x, az=q.z-z;
      if (Math.abs(ax)>20 || Math.abs(az)>20) continue;
      const s=Math.sin(q.h), c=Math.cos(q.h);
      const vx=eye.x-car.x, vz=eye.z-car.z;
      const lens=eye.y-base-EAST*vx-SOUTH*vz;
      // A 20 cm square post plus the 15 cm near plane, rounded out to
      // 32 cm. Steer to the nearest tangent while retaining boom length.
      const px=ax-c*offset, pz=az+s*offset, d=Math.hypot(px,pz);
      if (d>0.32 && Math.min(height,lens)<6.28 && Math.max(height,lens)>-0.28) {
        const along=(vx*px+vz*pz)/d, side=(vx*pz-vz*px)/d;
        const boom=Math.hypot(vx,vz), tangent=boom*0.32/d;
        if (along>0 && Math.abs(side)<tangent) {
          const advance=Math.sqrt(boom*boom-tangent*tangent)-along;
          const bend=(side<0 ? -tangent : tangent)-side;
          const w=weight(d-along-0.32,dt);
          eye.x+=w*(advance*px+bend*pz)/d;
          eye.z+=w*(advance*pz-bend*px)/d;
        }
      }
      // Intersect the segment with the board's horizontal rectangle. The
      // lettering stands proud of the backing. Include the newer downlight.
      const ex=eye.x-car.x, ez=eye.z-car.z;
      const ground=base+EAST*ex+SOUTH*ez;
      const ceiling=(sign ? 4.955 : 5.015)-0.18;
      if (eye.y-ground<=ceiling || height>=ceiling) continue;
      const u=ax*c-az*s, v=-ax*s-az*c;
      const du=-ex*c+ez*s || 1e-9, dv=ex*s+ez*c || 1e-9;
      const width=(sign ? Math.abs(offset) : 3.64)+0.18;
      const a=(-width-u)/du, b=(width-u)/du;
      const l=(-0.35-v)/dv, r=(0.28-v)/dv;
      const start=Math.max(0,Math.min(a,b),Math.min(l,r));
      const end=Math.min(1,Math.max(a,b),Math.max(l,r));
      if (end>0 && start<=end && height+start*(eye.y-ground-height)<6.76) {
        eye.y=Math.min(eye.y,ground+height+(ceiling-height)/end);
      } else if (eye.y-ground<6.76) {
        const gap=Math.max(Math.abs(u+du)-width,-0.35-v-dv,v+dv-0.28);
        eye.y-=(eye.y-ground-ceiling)*weight(gap,dt);
      }
    }
    this.dx=eye.x-eyeX; this.dy=eye.y-eyeY; this.dz=eye.z-eyeZ;
  }
}
