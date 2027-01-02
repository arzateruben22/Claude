import type { Batch } from '../StreetMesh';

export interface Lot {
  id:number; x:number; z:number; h:number; p:number[]; front:number; n:number; roof:string; clear:boolean
}

// Survey rings have positive area in x,z. Walk each edge backwards so its
// front faces out and its local u axis goes to the viewer's right.
export function edge(b:Batch,lot:Lot,i:number) {
  const p=lot.p,k=2*i,j=(k+2)%p.length;
  return new Wall(b,(lot.x+p[j])*.1,(lot.z+p[j+1])*.1,(lot.x+p[k])*.1,(lot.z+p[k+1])*.1);
}

export class Wall {
  readonly c:number;
  readonly s:number;
  readonly width:number;
  readonly a:number;
  constructor(readonly b:Batch,readonly x:number,readonly z:number,x1:number,z1:number) {
    this.width=Math.hypot(x1-x,z1-z);
    this.c=(x1-x)/this.width; this.s=(z-z1)/this.width;
    this.a=Math.atan2(this.s,this.c);
  }
  X(u:number,d:number) {return this.x+this.c*u+this.s*d;}
  Z(u:number,d:number) {return this.z-this.s*u+this.c*d;}
  box(u:number,y:number,d:number,w:number,h:number,depth:number,color:number) {
    this.b.box(this.X(u,d),y,this.Z(u,d),w,h,depth,this.a,color);
  }
  face(u:number,r:number,lo:number,hi:number,d:number,color:number,top=d) {
    this.b.quad(color,this.X(u,d),lo,this.Z(u,d), this.X(r,d),lo,this.Z(r,d),
      this.X(r,top),hi,this.Z(r,top),this.X(u,top),hi,this.Z(u,top));
  }
  // The jamb has a real return. A window built here has no wall behind it.
  pane(l:number,r:number,lo:number,hi:number,out:number,seed:number,lit:boolean,shop=false,tilt=0) {
    const b=this.b;
    b.skin=16+Math.abs(seed)%60;
    this.face(l,r,lo,hi,out-.12,lit?-0xa4734e:0x4c6973,out-.12+tilt);
    b.glazing(r-l,seed,true);
    if(shop) b.pane(3);
    b.skin=0;
  }
  doors(u:number,d:number,seed:number,ultra:boolean) {
    for(const side of [-1,1]) {
      const j=u+side*.45;
      this.pane(j-.45,j+.45,.1,2.2,d,seed,true,true);
      this.box(j,.18,d-.074,.9,.21,.04,0x776454);
      this.box(j+side*.43,1.15,d-.04,.06,2.1,.16,0x604f41);
      if(ultra){
        this.box(j-side*.32,1.09,d+.025,.036,.67,.05,0xf6cc87);
        for(const y of [.8,1.37]) this.box(j-side*.32,y,d-.04,.032,.035,.12,0xc29e7b);
        this.box(j+side*.24,2.13,d-.045,.29,.065,.09,0x9f8d76);
      }
    }
    this.box(u,1.15,d-.05,.074,2.1,.14,0xb5a48e);
    this.box(u,2.25,d-.04,1.92,.1,.2,0x504641);
    this.box(u,.046,d+.03,1.96,.11,.52,0xafa79b);
  }
}
