// Connected shoots for the hedge beds. The stock grass quadrant has no
// consumers in the city shader. Reuse it on the open map without another
// texture, sampler, instance or pass. Draw under the original leaf shapes.
export function shoots(c:CanvasRenderingContext2D,
    leaf:(x:number,y:number,a:number,l:number,w:number,s:number)=>void) {
  c.clearRect(0,0,128,128);
  c.lineCap='round';
  const twig=(x:number,y:number,u:number,v:number,width:number)=>{
    c.lineWidth=width;
    c.strokeStyle='rgb(93,93,93)';
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  };
  // The outer leaflets overlap the twig at the petiole. The low central
  // stems of all sprays meet behind the first two pairs of leaves.
  for(let k=0;k<13;k++) {
    const t=k*2.39996+.2, l=29+16*Math.sin(3.5*k)**2;
    const x=Math.cos(t),y=Math.sin(t);
    const a=64+x*l,b=62+y*l;
    twig(64,62,a,b,2.15);
    for(let j=0;j<4;j++){
      const d=l*(.22+.25*j);
      for(const side of [-1,1]){
        const u=64+x*d,v=62+y*d;
        const angle=t+side*(1.04-.085*j);
        leaf(u-x,v-y,angle,12.6+1.65*Math.cos(k*3+j),4.15+.31*j,.42+.30*j/3+.13*side*Math.sin(t));
      }
    }
    leaf(a-x,b-y,t,14,4.6,.74+.16*Math.sin(k));
  }
}
