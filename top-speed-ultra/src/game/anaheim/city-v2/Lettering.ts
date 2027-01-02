// Original single-stroke shop capitals on a 6 by 9 grid. Their corners live in
// the sign board's own tile, including the rear face of a two-sided blade.
import type { Batch } from '../StreetMesh';

const type:Record<string,string> = {
  A:'003960 1545', B:'00094968564303 4353624100', C:'68190900006061',
  D:'00094967624000', E:'69090060 0464', F:'000969 0454', G:'68190702002060555434',
  H:'0009 6069 0464', I:'0959 3930 1050', J:'196962411002', K:'0009 690360',
  L:'090060', M:'0009346960', N:'00096069', O:'2050616819080120', P:'00094968654303',
  Q:'2050616819080120 3360', R:'00094968654303 3360', S:'68190806055463611001',
  T:'0969 3930', U:'090210506269', V:'093069', W:'0910345069', X:'0960 0069',
  Y:'093569 3530', Z:'09690060',
};

export function stroke(b:Batch,x:number,y:number,z:number,a:number,from:number,up:number,to:number,high:number,
                       thickness:number,color:number,strength=1) {
  const u=to-from,v=high-up, f=.5*thickness/Math.hypot(u,v);
  if (!Number.isFinite(f)) return;
  const c=Math.cos(a),s=Math.sin(a), dx=v*f,dy=u*f;
  const l=from-.68*dy,r=to+.68*dy,h=up-.68*dx,k=high+.68*dx;
  b.quad(color,x+c*(l+dx),y+h-dy,z-s*(l+dx), x+c*(r+dx),y+k-dy,z-s*(r+dx),
    x+c*(r-dx),y+k+dy,z-s*(r-dx), x+c*(l-dx),y+h+dy,z-s*(l-dx));
  b.code(1,8192+Math.round(1024*strength));
}

export function letters(b:Batch,text:string,x:number,y:number,z:number,angle:number,width:number,height:number,color:number) {
  const pitch=width/(text.length*8.8-2.8), dy=height/9, w=Math.min(pitch*1.52,dy*1.42);
  for(let i=0;i<text.length;i++) {
    const glyph=type[text[i]];
    if(!glyph) continue;
    const ox=i*8.8*pitch-width/2;
    for(const d of glyph.split(' ')) for(let j=2;j<d.length;j+=2)
      stroke(b,x,y,z,angle,ox+(+d[j-2])*pitch,(+d[j-1]-4.5)*dy,ox+(+d[j])*pitch,(+d[j+1]-4.5)*dy,w,color);
  }
}
