import { PNG } from 'playwright-core/lib/utilsBundle';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

// Compare the requested foreground to the actual background where the glyph sits.
// Use two aligned screenshots to find ink and disregard shadows and antialiasing.
// Never compute the ratio from a partially blended edge pixel.
const dir='tests/out/second/', tag=process.argv[2], report=[];
function luma(p) {
  return p.reduce((total,c,i)=>{
    const value=c/255;
    return total+[.2126,.7152,.0722][i]*(value<=.04045 ? value/12.92 : ((value+.055)/1.055)**2.4);
  },0);
}
function ratio(p,q) {
  const a=luma(p),b=luma(q);
  return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
}
function sample(text,ink,paper) {
  const [,name,colour,size,left,top,width,height,opacity]=text;
  const [red,green,blue,alpha=1]=colour.match(/[\d.]+/g).map(Number);
  const fg=[red,green,blue], scores=[];
  for(let y=Math.max(0,Math.floor(top));y<Math.min(ink.height,top+height);y++) {
    for(let x=Math.max(0,Math.floor(left));x<Math.min(ink.width,left+width);x++) {
      const i=(ink.width*y+x)*4;
      const bg=fg.map((_,c)=>paper.data[i+c]);
      const rgb=fg.map((v,c)=>bg[c]+(v-bg[c])*alpha*opacity);
      const delta=rgb.map((v,c)=>v-bg[c]);
      const actual=fg.map((_,c)=>ink.data[i+c]-bg[c]);
      const dot=(v,w)=>v.reduce((sum,n,c)=>sum+n*w[c],0);
      const coverage=dot(actual,delta)/dot(delta,delta);
      if(!(coverage>=.5 && coverage<=1.1))continue;
      if(actual.some((v,c)=>Math.abs(v-coverage*delta[c])>12))continue;
      scores.push(ratio(rgb,bg));
    }
  }
  scores.sort((a,b)=>a-b);
  return {name,size,colour,n:scores.length,min:scores[0]??null,p01:scores[Math.floor(scores.length*.01)]??null};
}
for(const orientation of ['portrait','landscape']) for(const theme of ['dark','light']) for(const suffix of ['','-120','-120-end']) {
  const name='home-'+orientation+'-'+theme+suffix;
  const prefix=dir+tag+'-'+name;
  const data=JSON.parse(readFileSync(prefix+'.json'));
  const ink=PNG.sync.read(readFileSync(prefix+'.png')), paper=PNG.sync.read(readFileSync(prefix+'-paper.png'));
  assert.equal(data.theme,theme);
  const all=data.text.map(t=>sample(t,ink,paper));
  const measured=all.filter(t=>t.n).sort((a,b)=>a.min-b.min);
  const result={name,theme,startOverlap:data.startOverlap,tabGap:data.tabGap,targets:data.targets.length,small:data.small,insets:data.inset,clips:data.clips.map(t=>t[1]),
    count:measured.length,unmeasured:all.filter(t=>!t.n).map(t=>t.name),lowest:measured[0],low:measured.filter(t=>t.min<4.5)};
  console.log(name,'overlap',result.startOverlap,'gap',result.tabGap,'targets',result.targets,'small',JSON.stringify(result.small),'insets',JSON.stringify(result.insets),
    'clips',JSON.stringify(result.clips),'contrast',measured.length,measured[0]?.min.toFixed(2),
    'low',result.low.map(t=>t.name+' '+t.min.toFixed(2)).join(' / '),'unmeasured',result.unmeasured.join(' / '));
  report.push(result);
}
writeFileSync(dir+tag+'-report.json',JSON.stringify(report,null,2)+'\n');
if(process.argv.includes('--check')) {
  for(const result of report) {
    for(const key of ['small','insets','clips','low']) assert.deepEqual(result[key],[],result.name+' '+key);
    assert.equal(result.startOverlap,0,result.name+' Start overlap');
    if (result.tabGap!==null)assert.ok(result.tabGap>=4,result.name+' Start touches tabs');
    assert.ok(result.count>0,result.name+' no measurable text');
  }
}
