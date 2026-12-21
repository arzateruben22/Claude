import {open} from './common.mjs';
const {browser,page}=await open(process.argv[2]);
const r=await page.evaluate(()=>{
  const g=window.__game, G=g.city.graph;
  const out=[];
  G.links.forEach((l,i)=>{
    const d=l.data; let near=false;
    for(let j=2;j<d.length;j+=2){const x=d[j]/10,z=d[j+1]/10; if((x>-5230&&x<-4990&&z>-8420&&z<-8250)||(x>-6720&&x<-6560&&z>-9460&&z<-9290)) near=true;}
    if(near) out.push({i,label:l.label,lanes:l.lanes,twoWay:l.twoWay,width:+l.width.toFixed(2),pts:Array.from({length:(d.length-2)/2},(_,k)=>[d[2+2*k]/10,d[3+2*k]/10])});
  });
  return out;
});
for(const l of r) console.log(JSON.stringify(l));
await browser.close();
