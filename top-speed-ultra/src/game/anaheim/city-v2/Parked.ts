import type { Batch } from '../StreetMesh';

// Original parked cars on the motel apron. The road kit's far proxy still
// handles the back row. Both face directions use the same winding and bay.
export function parked(b:Batch,x:number,z:number,color:number,seed:number) {
  const sign=seed%2?1:-1, wagon=(seed%5)<2;
  const point=(w:number,y:number,d:number)=>[x+sign*w,y,z+sign*d];
  const glass=0x223544, rubber=0x201f21, steel=0xa5a3a1;
  const belt=wagon?.982:.859;
  // Six cross sections from tail to nose. Share vertices along each curved
  // face but keep the rocker, shoulder and belt creases separate.
  const sections=[
    [-2.13,.746,belt-.074],[-1.948,.896,belt-.013],[-1.43,.91,belt],
    [.872,.918,belt],[1.746,.893,belt-.109],[2.13,.735,belt-.243]
  ];
  const indices:number[]=[];
  for(let i=0;i<sections.length*2-2;i+=2)indices.push(i,i+1,i+2,i+2,i+1,i+3);
  const band=(start:number,end:number)=>{
    const vertices:number[]=[], shades:number[]=[];
    for(const [d,w,y] of sections){
      const widths=[-.83,-1,-.89,.89,1,.83], heights=[.207,y-.198,y,y,y-.198,.207];
      for(const i of [start,end]){
        vertices.push(...point(w*widths[i],heights[i],d));
        shades.push([.32,.91,1.1,1.1,.91,.32][i]);
      }
    }
    b.patch(color,indices,vertices,shades);
  };
  for(let k=0;k<5;k++)band(k,k+1);
  const roof=wagon?1.505:1.329, back=wagon?-1.768:-1.43, trail=wagon?-1.37:-.799;
  const end=.176, half=wagon?.68:.623;
  const axles=[-1.366,1.347], sides=[-1,1];
  const foot=(s:number,d:number)=>point(s*.8,belt-.004,d);
  const top=(s:number,d:number)=>point(s*half,roof,d);
  for(const s of sides) {
    const i=s>0?5:0,[d,w,y]=sections[i];
    b.quad(color,...point(-.83*w,.207,d),...point(.83*w,.207,d),...point(w,y-.198,d),...point(-w,y-.198,d));
    b.quad(color,...point(-w,y-.198,d),...point(w,y-.198,d),...point(.89*w,y,d),...point(-.89*w,y,d));
    b.quad(rubber,...point(-.555,.26,d+s*.006),...point(.555,.26,d+s*.006),
      ...point(.489,.384,d+s*.006),...point(-.489,.384,d+s*.006));
    b.quad(glass,...foot(s,back),...foot(s,.874),...top(s,end),...top(s,trail));
    b.tone(.35,.51,2.49,2.11);
    // Upper daylight moulding follows the glass rake. The warm paint
    // catches the light a little above the dark rocker panel.
    const cut=(d:number,t:number)=>point(s*(.803+(half-.8)*t),belt+(roof-belt)*t,d);
    b.quad(steel,...cut(back,0),...cut(.874,0),...cut(.85,.046),...cut(back+.033,.046));
    b.quad(rubber,...point(.783*s,.201,-1.04),...point(.783*s,.201,1.03),
      ...point(.832*s,.305,1.03),...point(.832*s,.305,-1.04));
    // Side mirror stalk at the A pillar, and the two flush door pulls.
    b.quad(rubber,...cut(.59,.054),...cut(.74,.054),...point(.995*s,belt+.1,.59),...point(.995*s,belt+.1,.48));
    b.quad(color,...point(.89*s,belt+.065,.535),...point(1.052*s,belt+.065,.535),
      ...point(1.018*s,belt+.153,.553),...point(.879*s,belt+.14,.548));
    for(const h of wagon?[-1.095,-.334]:[-.595]){
      const pull=(d:number,t:number)=>point((.818+.104*t)*s,belt-.198*t,d);
      b.quad(steel,...pull(h,.41),...pull(h+.166,.41),...pull(h+.155,.568),...pull(h+.01,.568));
    }
    for(const [lo,hi,width] of [[back,trail,.112],[-.461,-.458,.054],[.874,end,-.074]]) {
      b.quad(color,...point(.803*s,belt,lo),...point(.803*s,belt,lo+width),
        ...point((half+.006)*s,roof,hi+width),...point((half+.006)*s,roof,hi));
    }
    for(const j of sides){
      b.quad(s>0?0xcbdce0:0x9b1e16,...point(j*.687,y-.14,d+s*.008),...point(j*.308,y-.16,d+s*.008),
        ...point(j*.385,y-.067,d+s*.008),...point(j*.658,y-.045,d+s*.008));
    }
    for(const axle of axles){
      // Two shared ten-sided rims bound a tread. Face the polished hub
      // toward the aisle. The two lowest vertices meet the court.
      const vertices:number[]=[], tyre:number[]=[], disc:number[]=[],rim:number[]=[];
      for(let j=0;j<10;j++){
        const a=(j+.5)*Math.PI/5,u=-Math.cos(a),v=Math.sin(a),k=j*2,l=(k+2)%20;
        for(const side of [.694,.943])vertices.push(...point(s*side,.326+u*.342,axle+.342*v));
        tyre.push(k,k+1,l,l,k+1,l+1);
        disc.push(...point(s*.944,.326+u*.342,axle+.342*v));
        rim.push(...point(s*.947,.326+u*.197,axle+.197*v));
      }
      const fan:number[]=[];
      for(let j=1;j<9;j++)fan.push(0,j,j+1);
      b.patch(rubber,tyre,vertices);
      b.patch(rubber,fan,disc);
      b.patch(steel,fan,rim,[.8,.5,.6,1,1.16,1.3,1.17,.82,.74,.49]);
      // Five graphite cutouts leave a single bright machined rim.
      const holes:number[]=[],ind:number[]=[];
      for(let j=0;j<5;j++){
        const a=j*2*Math.PI/5;
        for(const u of [-.43,0,.43]) {
          const r=u===0?.047:.158;
          holes.push(...point(s*.95,.326-r*Math.cos(a+u),axle+r*Math.sin(a+u)));
        }
        ind.push(3*j,3*j+1,3*j+2);
      }
      b.patch(0x383c40,ind,holes);
    }
  }
  for(const [base,tip] of [[back,trail],[.874,end]]){
    b.quad(glass,...foot(-1,base),...foot(1,base),...top(1,tip),...top(-1,tip));
    b.tone(.48,.59,1.94,1.22);
  }
  b.quad(color,...top(-1,trail),...top(1,trail),...top(1,end),...top(-1,end));
}
